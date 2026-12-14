import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { URL_TESTE } from './preparar';

let cliente: Client | null = null;
export async function conexao() {
  if (!cliente) { cliente = new Client({ connectionString: URL_TESTE }); await cliente.connect(); }
  return cliente;
}
export async function fechar() { await cliente?.end(); cliente = null; }

/** Cria um usuário como o Supabase Auth faria (os gatilhos de convite e de perfil rodam). */
export async function novoUsuario(meta: Record<string, string> = { nome: 'Prof. Teste' }) {
  const c = await conexao();
  const r = await c.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [`${randomUUID()}@t.local`, meta]);
  return r.rows[0].id as string;
}

/** Executa como o papel "authenticated" com o JWT do usuário — exatamente como as requisições do navegador. */
export async function comoUsuario<T>(id: string | null, fn: (c: Client) => Promise<T>): Promise<T> {
  const c = await conexao();
  await c.query('begin');
  try {
    await c.query(`set local role ${id ? 'authenticated' : 'anon'}`);
    if (id) await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  }
}

export const PERIODOS_2026 = [
  { nome: '1º bimestre', inicio: '2026-02-01', fim: '2026-04-15' },
  { nome: '2º bimestre', inicio: '2026-04-16', fim: '2026-07-15' },
  { nome: '3º bimestre', inicio: '2026-07-16', fim: '2026-09-30' },
  { nome: '4º bimestre', inicio: '2026-10-01', fim: '2026-12-20' },
];

export async function criarTurma(c: Client, nome = '1º A', extra: Record<string, unknown> = {}) {
  const r = await c.query('select public.criar_turma($1, $2) as id', [
    JSON.stringify({ disciplina: 'Física', serie: '1º ano do Ensino Médio', nome, turno: 'manha', ano_letivo: 2026, calendario: 'bimestre', ...extra }),
    JSON.stringify(PERIODOS_2026),
  ]);
  return r.rows[0].id as string;
}
