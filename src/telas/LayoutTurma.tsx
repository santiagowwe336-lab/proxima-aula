import { useEffect, useState } from 'react';
import { Outlet, useOutletContext, useParams } from 'react-router-dom';
import { listarTurmas, obterTurma, type Turma } from '@/dados/api';
import { escolherPeriodo, type Periodo } from '@/dominio/periodos';
import { guardarPeriodo, guardarTurma, periodoGuardado, useSessao } from '@/sessao';
import { Barra } from '@/componentes/Barra';
import { Carregando, Falha } from '@/componentes/Ui';
import { useDados } from '@/componentes/usar';

export interface ContextoTurma {
  turma: Turma;
  periodos: Periodo[];
  periodo: Periodo | null;
  recarregarTurma: () => void;
}

export const useTurma = () => useOutletContext<ContextoTurma>();

export function LayoutTurma() {
  const { turmaId = '' } = useParams();
  const { ambiente } = useSessao();
  const dados = useDados(async () => {
    const [t, turmas] = await Promise.all([obterTurma(turmaId), listarTurmas(ambiente)]);
    return { ...t, turmas };
  }, [turmaId, ambiente]);
  const [periodoId, setPeriodoId] = useState<string | null>(null);
  useEffect(() => { setPeriodoId(periodoGuardado(turmaId)); guardarTurma(turmaId); }, [turmaId]);

  if (dados.carregando && !dados.dados) return <><Barra turmas={[]} /><main className="pagina"><Carregando /></main></>;
  if (dados.erro || !dados.dados) return <><Barra turmas={[]} /><main className="pagina"><Falha mensagem={dados.erro ?? 'Turma não encontrada.'} tentar={dados.recarregar} /></main></>;
  const { turma, periodos, turmas } = dados.dados;
  if (turma.ambiente !== ambiente)
    return <><Barra turmas={turmas} /><main className="pagina"><Falha mensagem="Esta turma pertence ao outro ambiente (real ou demonstração)." /></main></>;
  const periodo = escolherPeriodo(periodos, periodoId);
  const contexto: ContextoTurma = { turma, periodos, periodo, recarregarTurma: dados.recarregar };
  return (
    <>
      <Barra turmas={turmas} turma={turma} periodos={periodos} periodoId={periodo?.id}
        aoTrocarPeriodo={(id) => { guardarPeriodo(turmaId, id); setPeriodoId(id); }} />
      {turma.arquivada_em && <div className="faixa-demo" style={{ background: '#e4eee8' }}>Turma arquivada: disponível para consulta e exportação.</div>}
      <main className="pagina"><Outlet context={contexto} /></main>
    </>
  );
}
