import { useCallback, useEffect, useRef, useState } from 'react';
import { mensagemDeErro } from '@/dados/erros';

/** Carrega dados assíncronos com estados de carregamento e falha, e permite recarregar. */
export function useDados<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [estado, setEstado] = useState<{ dados: T | null; erro: string | null; carregando: boolean }>({ dados: null, erro: null, carregando: true });
  const versao = useRef(0);
  const carregar = useCallback(() => {
    const v = ++versao.current;
    setEstado((e) => ({ ...e, carregando: true, erro: null }));
    fn().then(
      (dados) => { if (v === versao.current) setEstado({ dados, erro: null, carregando: false }); },
      (e) => { if (v === versao.current) setEstado({ dados: null, erro: e instanceof Error && e.message ? e.message : mensagemDeErro(e), carregando: false }); },
    );
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { carregar(); }, [carregar]);
  return { ...estado, recarregar: carregar };
}

/** Executa uma ação de gravação com estado de "salvando" e mensagem de erro legível. */
export function useAcao() {
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro' | 'atencao' | 'info'; texto: string } | null>(null);
  const executar = useCallback(async <T,>(fn: () => Promise<T>, sucesso?: string): Promise<T | undefined> => {
    setOcupado(true);
    setMsg(null);
    try {
      const r = await fn();
      if (sucesso) setMsg({ tipo: 'ok', texto: sucesso });
      return r;
    } catch (e) {
      setMsg({ tipo: 'erro', texto: e instanceof Error && e.message ? e.message : mensagemDeErro(e) });
      return undefined;
    } finally {
      setOcupado(false);
    }
  }, []);
  return { ocupado, msg, setMsg, executar };
}

export function baixarArquivo(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
