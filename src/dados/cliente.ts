import { createClient } from '@supabase/supabase-js';

// Chave pública (publishable/anon): pode ir para o navegador. Os dados são protegidos pelo RLS do banco.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const configurado = Boolean(url && chave);

export const supabase = createClient(url ?? 'http://localhost', chave ?? 'chave-ausente', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
