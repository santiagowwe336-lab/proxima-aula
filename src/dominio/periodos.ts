export type Calendario = 'bimestre' | 'trimestre' | 'semestre';

export interface Periodo {
  id: string;
  ordem: number;
  nome: string;
  inicio: string;
  fim: string;
}

const MODELOS: Record<Calendario, [string, string, string][]> = {
  bimestre: [['1º bimestre', '02-01', '04-15'], ['2º bimestre', '04-16', '07-15'], ['3º bimestre', '07-16', '09-30'], ['4º bimestre', '10-01', '12-20']],
  trimestre: [['1º trimestre', '02-01', '05-15'], ['2º trimestre', '05-16', '08-31'], ['3º trimestre', '09-01', '12-20']],
  semestre: [['1º semestre', '02-01', '07-15'], ['2º semestre', '07-16', '12-20']],
};

export function periodosPadrao(calendario: Calendario, ano: number) {
  return MODELOS[calendario].map(([nome, i, f]) => ({ nome, inicio: `${ano}-${i}`, fim: `${ano}-${f}` }));
}

export function hojeISO(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}

/** Período escolhido; sem escolha, o que contém hoje (ou o mais próximo). */
export function escolherPeriodo<P extends { id: string; inicio: string; fim: string }>(periodos: P[], escolhido?: string | null, hoje = hojeISO()): P | null {
  if (escolhido) {
    const p = periodos.find((x) => x.id === escolhido);
    if (p) return p;
  }
  const atual = periodos.find((p) => p.inicio <= hoje && hoje <= p.fim);
  if (atual) return atual;
  if (periodos.length && hoje < periodos[0].inicio) return periodos[0];
  return periodos[periodos.length - 1] ?? null;
}

export const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export function validarPeriodos(ps: { nome: string; inicio: string; fim: string }[]): string | null {
  const o = [...ps].sort((a, b) => a.inicio.localeCompare(b.inicio));
  for (let i = 0; i < o.length; i++) {
    if (!o[i].nome.trim()) return 'Dê um nome a cada período.';
    if (o[i].fim < o[i].inicio) return `${o[i].nome}: o fim é anterior ao início.`;
    if (i > 0 && o[i].inicio <= o[i - 1].fim) return `${o[i].nome} se sobrepõe a ${o[i - 1].nome}.`;
  }
  return null;
}
