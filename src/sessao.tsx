import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './dados/cliente';
import type { Ambiente } from './dados/api';

interface Contexto {
  sessao: Session | null;
  pronto: boolean;
  ambiente: Ambiente;
  setAmbiente: (a: Ambiente) => void;
}

const Ctx = createContext<Contexto>({ sessao: null, pronto: false, ambiente: 'real', setAmbiente: () => undefined });

const chaveAmbiente = (uid?: string) => `pa_ambiente_${uid ?? ''}`;
const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* armazenamento indisponível */ } };

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [pronto, setPronto] = useState(false);
  const [ambiente, setAmb] = useState<Ambiente>('real');
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session);
      setAmb(ler(chaveAmbiente(data.session?.user.id)) === 'demo' ? 'demo' : 'real');
      setPronto(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_ev, s) => {
      setSessao(s);
      setAmb(ler(chaveAmbiente(s?.user.id)) === 'demo' ? 'demo' : 'real');
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const setAmbiente = (a: Ambiente) => { gravar(chaveAmbiente(sessao?.user.id), a); setAmb(a); };
  return <Ctx.Provider value={{ sessao, pronto, ambiente, setAmbiente }}>{children}</Ctx.Provider>;
}

export const useSessao = () => useContext(Ctx);

// Período escolhido e última turma ficam no navegador (preferência de uso, não dado escolar).
export const periodoGuardado = (turmaId: string) => ler(`pa_periodo_${turmaId}`);
export const guardarPeriodo = (turmaId: string, periodoId: string) => gravar(`pa_periodo_${turmaId}`, periodoId);
export const ultimaTurma = () => ler('pa_turma');
export const guardarTurma = (id: string) => gravar('pa_turma', id);
