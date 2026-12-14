/**
 * Servidor local SÓ PARA TESTES: imita o subconjunto da API do Supabase (PostgREST + Auth) que o site usa,
 * sobre um Postgres local com as mesmas migrações. Cada requisição roda com o papel "authenticated" ou "anon"
 * e as claims do JWT, então o RLS e os gatilhos são os mesmos do Supabase. Também serve a pasta dist/.
 * Não use em produção.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import pg from 'pg';

const PORTA = Number(process.env.PORTA ?? 54321);
const BANCO = process.env.PG_URL ?? 'postgres://postgres@localhost:5432/proxima_site_e2e';
const DIST = path.resolve(process.env.DIST ?? 'dist');
const SEGREDO = 'segredo-local-de-teste-com-mais-de-32-caracteres';

pg.types.setTypeParser(1700, (v) => (v == null ? null : Number(v))); // numeric → número (como o PostgREST)
pg.types.setTypeParser(20, (v) => (v == null ? null : Number(v))); // bigint
pg.types.setTypeParser(1082, (v) => v); // date → texto AAAA-MM-DD
const pool = new pg.Pool({ connectionString: BANCO, max: 5 });

// ------------------------------------------------------------------------------------------- JWT
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function assinar(payload) {
  const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}`;
  return `${corpo}.${createHmac('sha256', SEGREDO).update(corpo).digest('base64url')}`;
}
function verificar(token) {
  const [h, p, s] = String(token ?? '').split('.');
  if (!h || !p || !s) return null;
  const esperado = createHmac('sha256', SEGREDO).update(`${h}.${p}`).digest('base64url');
  if (esperado.length !== s.length || !timingSafeEqual(Buffer.from(esperado), Buffer.from(s))) return null;
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
  if (claims.exp && claims.exp < Date.now() / 1000) return null;
  return claims;
}

// ------------------------------------------------------------------------------------------- utilidades HTTP
const enviar = (res, status, corpo, extra = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...extra });
  res.end(corpo === undefined ? '' : JSON.stringify(corpo));
};
const lerCorpo = (req) => new Promise((ok) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => ok(d ? JSON.parse(d) : {})); });
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error('identificador inválido'), { code: 'PGRST100' }); return `"${s}"`; };

async function comPapel(claims, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`set local role ${claims?.role === 'authenticated' ? 'authenticated' : 'anon'}`);
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims ?? { role: 'anon' })]);
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

function erroPg(res, e, claims) {
  const status = e.code === '42501' ? (claims?.role === 'authenticated' ? 403 : 401) : e.code === '23505' ? 409 : e.code === 'PGRST116' ? 406 : 400;
  enviar(res, status, { code: e.code ?? 'PGRST000', message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
}

// ------------------------------------------------------------------------------------------- REST
function filtros(params) {
  const conds = [];
  const vals = [];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
    const col = ident(k);
    const i = v.indexOf('.');
    const op = v.slice(0, i);
    const val = v.slice(i + 1);
    const p = () => { vals.push(val); return `$${vals.length}`; };
    if (op === 'eq') conds.push(`${col} = ${p()}`);
    else if (op === 'neq') conds.push(`${col} <> ${p()}`);
    else if (op === 'gt') conds.push(`${col} > ${p()}`);
    else if (op === 'gte') conds.push(`${col} >= ${p()}`);
    else if (op === 'lt') conds.push(`${col} < ${p()}`);
    else if (op === 'lte') conds.push(`${col} <= ${p()}`);
    else if (op === 'is') conds.push(`${col} is ${val === 'null' ? 'null' : val === 'true' ? 'true' : 'false'}`);
    else if (op === 'in') {
      const itens = val.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''));
      vals.push(itens);
      conds.push(`${col}::text = any($${vals.length}::text[])`);
    } else throw Object.assign(new Error(`operador ${op} não suportado`), { code: 'PGRST100' });
  }
  return { where: conds.length ? `where ${conds.join(' and ')}` : '', vals };
}

function ordem(params) {
  const o = params.get('order');
  if (!o) return '';
  return 'order by ' + o.split(',').map((t) => {
    const [c, dir, nulls] = t.split('.');
    return `${ident(c)} ${dir === 'desc' ? 'desc' : 'asc'}${nulls === 'nullsfirst' ? ' nulls first' : nulls === 'nullslast' ? ' nulls last' : ''}`;
  }).join(', ');
}

function projetar(linhas, params) {
  const sel = params.get('select');
  if (!sel || sel === '*') return linhas;
  const cols = sel.split(',').map((c) => c.trim());
  return linhas.map((l) => Object.fromEntries(cols.map((c) => [c, l[c]])));
}

async function rest(req, res, url, claims) {
  const partes = url.pathname.replace(/^\/rest\/v1\//, '').split('/');
  const params = url.searchParams;
  const objeto = (req.headers.accept ?? '').includes('vnd.pgrst.object+json');
  const preferRep = (req.headers.prefer ?? '').includes('return=representation');
  if (partes[0] === 'rpc') {
    const fn = partes[1];
    const args = req.method === 'POST' ? await lerCorpo(req) : Object.fromEntries(params);
    const r = await comPapel(claims, async (c) => {
      const tipos = await c.query(
        `select a.nome, a.tipo from pg_proc p, unnest(p.proargnames, string_to_array(oidvectortypes(p.proargtypes), ', ')) as a(nome, tipo)
          where p.proname = $1 and p.pronamespace = 'public'::regnamespace`, [fn]);
      const mapa = new Map(tipos.rows.map((t) => [t.nome, t.tipo]));
      const nomes = Object.keys(args).filter((k) => mapa.has(k));
      const vals = nomes.map((k) => (typeof args[k] === 'object' && args[k] !== null ? JSON.stringify(args[k]) : args[k]));
      const chamada = nomes.map((k, i) => `${ident(k)} => $${i + 1}::${mapa.get(k)}`).join(', ');
      return c.query(`select public.${ident(fn)}(${chamada}) as r`, vals);
    });
    return enviar(res, 200, r.rows[0]?.r ?? null);
  }
  const tabela = `public.${ident(partes[0])}`;
  const { where, vals } = filtros(params);
  if (req.method === 'GET' || req.method === 'HEAD') {
    const limite = params.get('limit') ? `limit ${Number(params.get('limit'))}` : '';
    const r = await comPapel(claims, (c) => c.query(`select * from ${tabela} ${where} ${ordem(params)} ${limite}`, vals));
    const linhas = projetar(r.rows, params);
    if (objeto) {
      if (linhas.length !== 1) return enviar(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${linhas.length} rows`, hint: null });
      return enviar(res, 200, linhas[0]);
    }
    return enviar(res, 200, linhas);
  }
  let r;
  if (req.method === 'POST') {
    const corpo = await lerCorpo(req);
    const lista = Array.isArray(corpo) ? corpo : [corpo];
    const cols = [...new Set(lista.flatMap((o) => Object.keys(o)))].map(ident);
    r = await comPapel(claims, (c) => c.query(
      `insert into ${tabela} (${cols.join(', ')}) select ${cols.join(', ')} from json_populate_recordset(null::${tabela}, $1::json) returning *`, [JSON.stringify(lista)]));
  } else if (req.method === 'PATCH') {
    const corpo = await lerCorpo(req);
    const cols = Object.keys(corpo).map(ident);
    vals.push(JSON.stringify(corpo));
    r = await comPapel(claims, (c) => c.query(
      `update ${tabela} set (${cols.join(', ')}) = (select ${cols.join(', ')} from json_populate_record(null::${tabela}, $${vals.length}::json)) ${where} returning *`, vals));
  } else if (req.method === 'DELETE') {
    r = await comPapel(claims, (c) => c.query(`delete from ${tabela} ${where} returning *`, vals));
  } else return enviar(res, 405, { message: 'método não suportado' });
  if (!preferRep) return enviar(res, req.method === 'POST' ? 201 : 204, undefined);
  const linhas = projetar(r.rows, params);
  if (objeto) return linhas.length === 1 ? enviar(res, req.method === 'POST' ? 201 : 200, linhas[0]) : enviar(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
  return enviar(res, req.method === 'POST' ? 201 : 200, linhas);
}

// ------------------------------------------------------------------------------------------- Auth
const refresh = new Map();
const hash = (s) => { const sal = randomBytes(16); return `${sal.toString('hex')}:${scryptSync(s, sal, 32).toString('hex')}`; };
const confere = (s, h) => { const [sal, v] = String(h).split(':'); return v && timingSafeEqual(scryptSync(s, Buffer.from(sal, 'hex'), 32), Buffer.from(v, 'hex')); };
const usuarioJson = (u) => ({
  id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.created_at, phone: '',
  app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: u.raw_user_meta_data ?? {}, identities: [],
  created_at: u.created_at, updated_at: u.created_at,
});
function sessao(u) {
  const agora = Math.floor(Date.now() / 1000);
  const rt = randomBytes(24).toString('hex');
  refresh.set(rt, u.id);
  return {
    access_token: assinar({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email, iat: agora, exp: agora + 3600, session_id: randomUUID() }),
    token_type: 'bearer', expires_in: 3600, expires_at: agora + 3600, refresh_token: rt, user: usuarioJson(u),
  };
}
const buscar = async (campo, valor) => (await pool.query(`select * from auth.users where ${campo} = $1`, [valor])).rows[0];

async function auth(req, res, url, claims) {
  const rota = url.pathname.replace(/^\/auth\/v1/, '');
  if (rota === '/signup' && req.method === 'POST') {
    const b = await lerCorpo(req);
    if (!b.email || !b.password || b.password.length < 6) return enviar(res, 422, { code: 'weak_password', message: 'Password should be at least 6 characters.' });
    if (await buscar('lower(email)', String(b.email).toLowerCase())) return enviar(res, 422, { code: 'user_already_exists', message: 'User already registered' });
    try {
      const r = await pool.query('insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3) returning *', [String(b.email).toLowerCase(), hash(b.password), b.data ?? {}]);
      return enviar(res, 200, sessao(r.rows[0]));
    } catch {
      return enviar(res, 500, { code: 'unexpected_failure', message: 'Database error saving new user' });
    }
  }
  if (rota === '/token' && req.method === 'POST') {
    const b = await lerCorpo(req);
    if (url.searchParams.get('grant_type') === 'password') {
      const u = await buscar('lower(email)', String(b.email ?? '').toLowerCase());
      if (!u || !confere(b.password ?? '', u.encrypted_password)) return enviar(res, 400, { code: 'invalid_credentials', message: 'Invalid login credentials', error: 'invalid_grant', error_description: 'Invalid login credentials' });
      return enviar(res, 200, sessao(u));
    }
    const id = refresh.get(b.refresh_token);
    const u = id && (await buscar('id', id));
    if (!u) return enviar(res, 400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' });
    return enviar(res, 200, sessao(u));
  }
  if (rota === '/user' && req.method === 'GET') {
    const u = claims?.sub && (await buscar('id', claims.sub));
    return u ? enviar(res, 200, usuarioJson(u)) : enviar(res, 401, { code: 'bad_jwt', message: 'invalid JWT' });
  }
  if (rota === '/logout') return enviar(res, 204, undefined);
  return enviar(res, 404, { message: 'rota de auth não simulada' });
}

// ------------------------------------------------------------------------------------------- estáticos
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png' };
function estatico(res, url) {
  let arq = path.join(DIST, decodeURIComponent(url.pathname));
  if (!arq.startsWith(DIST) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) arq = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': TIPOS[path.extname(arq)] ?? 'application/octet-stream' });
  fs.createReadStream(arq).pipe(res);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORTA}`);
  const claims = verificar((req.headers.authorization ?? '').replace(/^Bearer /, ''));
  try {
    if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url, claims);
    if (url.pathname.startsWith('/auth/v1/')) return await auth(req, res, url, claims);
    return estatico(res, url);
  } catch (e) {
    return erroPg(res, e, claims);
  }
}).listen(PORTA, () => console.log(`servidor local de teste em http://localhost:${PORTA}`));
