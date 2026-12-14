// Prepara o ambiente local de teste de ponta a ponta: banco novo + simulação do Supabase + migrações + código de convite.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const ADMIN = process.env.PG_ADMIN ?? 'postgres://postgres@localhost:5432/postgres';
const URL_E2E = process.env.PG_URL ?? 'postgres://postgres@localhost:5432/proxima_site_e2e';
const a = new pg.Client({ connectionString: ADMIN });
await a.connect();
await a.query('drop database if exists proxima_site_e2e with (force)');
await a.query('create database proxima_site_e2e');
await a.end();
const c = new pg.Client({ connectionString: URL_E2E });
await c.connect();
await c.query(fs.readFileSync('tests/banco/stub-auth.sql', 'utf8'));
for (const f of fs.readdirSync('supabase/migrations').filter((x) => x.endsWith('.sql')).sort()) await c.query(fs.readFileSync(path.join('supabase/migrations', f), 'utf8'));
await c.query(`insert into privado.configuracao values ('codigo_convite', 'CONVITE-TESTE')`);
await c.end();
console.log('banco de teste pronto');
