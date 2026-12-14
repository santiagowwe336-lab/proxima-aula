import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

/** Recria o banco de testes: simulação do Supabase (auth) + migrações reais, na ordem. */
export const URL_ADMIN = process.env.TEST_PG_ADMIN ?? 'postgres://postgres@localhost:5432/postgres';
export const URL_TESTE = process.env.TEST_PG ?? 'postgres://postgres@localhost:5432/proxima_site_test';

export async function aplicarMigracoes(url: string) {
  const c = new Client({ connectionString: url });
  await c.connect();
  await c.query(fs.readFileSync(path.join(process.cwd(), 'tests/banco/stub-auth.sql'), 'utf8'));
  const dir = path.join(process.cwd(), 'supabase/migrations');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  await c.end();
}

export default async function preparar() {
  const admin = new Client({ connectionString: URL_ADMIN });
  try { await admin.connect(); } catch { console.warn('[testes] Postgres indisponível: testes de banco serão ignorados.'); return; }
  await admin.query('drop database if exists proxima_site_test with (force)');
  await admin.query('create database proxima_site_test');
  await admin.end();
  await aplicarMigracoes(URL_TESTE);
}
