import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, CircleSlash, Info, UserX, XCircle } from './Icones';
import type { Situacao } from '@/dominio/notas';

export function Aviso({ tipo, children, titulo }: { tipo: 'ok' | 'atencao' | 'erro' | 'info'; children: ReactNode; titulo?: string }) {
  const Ico = tipo === 'ok' ? CheckCircle2 : tipo === 'erro' ? XCircle : tipo === 'atencao' ? AlertTriangle : Info;
  return (
    <div className={`aviso ${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      <Ico size={18} aria-hidden />
      <div>{titulo && <strong>{titulo} </strong>}{typeof children === 'string' ? <p>{children}</p> : children}</div>
    </div>
  );
}

export function Vazio({ titulo, children, acao }: { titulo: string; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="vazio">
      <h2>{titulo}</h2>
      {children && <div className="mudo">{children}</div>}
      {acao && <div className="acoes" style={{ marginTop: '0.75rem' }}>{acao}</div>}
    </div>
  );
}

const SITUACOES: Record<Situacao, { rot: string; cls: string; Ico: typeof CheckCircle2 }> = {
  confirmado: { rot: 'Lançada', cls: 'ok', Ico: CheckCircle2 },
  pendente: { rot: 'Pendente', cls: 'atencao', Ico: CircleDashed },
  ausente: { rot: 'Ausente', cls: 'neutra', Ico: UserX },
  dispensado: { rot: 'Dispensa', cls: 'info', Ico: CircleSlash },
};

export function EtiquetaSituacao({ situacao }: { situacao: Situacao }) {
  const s = SITUACOES[situacao];
  return <span className={`etiqueta ${s.cls}`}><s.Ico size={13} aria-hidden />{s.rot}</span>;
}

export function Alvo({ turma }: { turma: { nome: string; disciplina: string } }) {
  return <span className="alvo" title="Turma que receberá esta ação">Turma: {turma.nome}, {turma.disciplina}</span>;
}

export function Carregando({ linhas = 3 }: { linhas?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <div className="esqueleto" style={{ height: '2.2rem', width: '40%', marginBottom: '1rem' }} />
      {Array.from({ length: linhas }, (_, i) => <div key={i} className="esqueleto" style={{ height: '4.5rem', marginBottom: '0.75rem' }} />)}
    </div>
  );
}

export function Falha({ mensagem, tentar }: { mensagem: string; tentar?: () => void }) {
  return (
    <div>
      <Aviso tipo="erro" titulo="Não foi possível carregar.">{mensagem}</Aviso>
      {tentar && <button className="botao" onClick={tentar}>Tentar de novo</button>}
    </div>
  );
}

export function Pct({ valor }: { valor: number | null }) {
  return <>{valor == null ? '—' : `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`}</>;
}
