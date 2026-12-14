/**
 * Frequência: conta horas-aula (uma aula registrada pode valer 2 ou mais aulas no dia).
 * Só entram as aulas em que a chamada do estudante foi registrada. Faltas justificadas contam como falta,
 * a menos que a turma esteja configurada para abonar justificadas.
 */
export type StatusPresenca = 'presente' | 'falta' | 'justificada';

export interface AulaCalc {
  id: string;
  data: string;
  quantidade: number;
}

export interface PresencaCalc {
  aulaId: string;
  estudanteId: string;
  status: StatusPresenca;
}

export interface Frequencia {
  aulas: number;
  faltas: number;
  justificadas: number;
  percentual: number | null;
}

export function frequenciaEstudante(aulas: AulaCalc[], presencas: PresencaCalc[], estudanteId: string, abonarJustificadas: boolean): Frequencia {
  const porAula = new Map(aulas.map((a) => [a.id, a]));
  let total = 0, faltas = 0, justificadas = 0;
  for (const p of presencas) {
    if (p.estudanteId !== estudanteId) continue;
    const a = porAula.get(p.aulaId);
    if (!a) continue;
    total += a.quantidade;
    if (p.status === 'falta') faltas += a.quantidade;
    if (p.status === 'justificada') justificadas += a.quantidade;
  }
  const ausencias = faltas + (abonarJustificadas ? 0 : justificadas);
  return { aulas: total, faltas, justificadas, percentual: total > 0 ? ((total - ausencias) / total) * 100 : null };
}

export interface ResumoFrequencia {
  aulasRegistradas: number;
  horasAula: number;
  semChamada: number;
  media: number | null;
  abaixo: { estudanteId: string; frequencia: Frequencia }[];
  porEstudante: Map<string, Frequencia>;
}

export function resumoFrequencia(aulas: AulaCalc[], presencas: PresencaCalc[], estudanteIds: string[], abonar: boolean, minimo: number): ResumoFrequencia {
  const comChamada = new Set(presencas.map((p) => p.aulaId));
  const porEstudante = new Map(estudanteIds.map((id) => [id, frequenciaEstudante(aulas, presencas, id, abonar)]));
  const percentuais = [...porEstudante.values()].map((f) => f.percentual).filter((p): p is number => p != null);
  return {
    aulasRegistradas: aulas.filter((a) => comChamada.has(a.id)).length,
    horasAula: aulas.filter((a) => comChamada.has(a.id)).reduce((s, a) => s + a.quantidade, 0),
    semChamada: aulas.filter((a) => !comChamada.has(a.id)).length,
    media: percentuais.length ? percentuais.reduce((s, p) => s + p, 0) / percentuais.length : null,
    abaixo: [...porEstudante.entries()]
      .filter(([, f]) => f.percentual != null && f.percentual < minimo - 1e-9)
      .map(([estudanteId, frequencia]) => ({ estudanteId, frequencia })),
    porEstudante,
  };
}
