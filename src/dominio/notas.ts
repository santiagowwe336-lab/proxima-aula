/**
 * Cálculos de notas (puros, testáveis):
 *  - nota normalizada para 0–10 antes dos pesos;
 *  - média individual = Σ(nota × peso) / Σ(pesos avaliados), parcial quando falta resultado;
 *  - só resultados confirmados entram; avaliações anuladas são ignoradas; sem dados → null (exibido como "—").
 */
import { maiorOuIgual } from './numeros';

export type Situacao = 'pendente' | 'ausente' | 'dispensado' | 'confirmado';

export interface AvaliacaoCalc {
  id: string;
  titulo: string;
  data: string;
  peso: number;
  notaMaxima: number;
  anulada: boolean;
}

export interface ResultadoCalc {
  avaliacaoId: string;
  estudanteId: string;
  situacao: Situacao;
  nota: number | null;
}

export function notaNormalizada(av: AvaliacaoCalc, r: ResultadoCalc | undefined): number | null {
  if (!r || r.situacao !== 'confirmado' || r.nota == null || !(av.notaMaxima > 0)) return null;
  return (r.nota / av.notaMaxima) * 10;
}

export const validas = (avs: AvaliacaoCalc[]) => avs.filter((a) => !a.anulada);

function indice(rs: ResultadoCalc[]) {
  return new Map(rs.map((r) => [`${r.avaliacaoId}:${r.estudanteId}`, r]));
}

export interface MediaIndividual {
  media: number | null;
  parcial: boolean;
  avaliadas: number;
  previstas: number;
}

export function mediaIndividual(avs: AvaliacaoCalc[], rs: ResultadoCalc[], estudanteId: string): MediaIndividual {
  const idx = indice(rs);
  let soma = 0, pesos = 0, avaliadas = 0, previstas = 0;
  for (const av of validas(avs)) {
    const r = idx.get(`${av.id}:${estudanteId}`);
    if (r?.situacao === 'dispensado') continue;
    previstas++;
    const n = notaNormalizada(av, r);
    if (n == null) continue;
    soma += n * av.peso;
    pesos += av.peso;
    avaliadas++;
  }
  return { media: pesos > 0 ? soma / pesos : null, parcial: avaliadas < previstas, avaliadas, previstas };
}

export interface ResumoAvaliacao {
  media: number | null;
  notas: number[];
  estudantes: number;
  confirmados: number;
  acimaReferencia: number;
  ausentes: number;
  dispensados: number;
  pendentes: number;
}

export function resumoAvaliacao(av: AvaliacaoCalc, rs: ResultadoCalc[], estudanteIds: string[], ref: number): ResumoAvaliacao {
  const idx = indice(rs);
  const notas: number[] = [];
  let ausentes = 0, dispensados = 0, pendentes = 0;
  for (const id of estudanteIds) {
    const r = idx.get(`${av.id}:${id}`);
    if (!r || r.situacao === 'pendente') pendentes++;
    else if (r.situacao === 'ausente') ausentes++;
    else if (r.situacao === 'dispensado') dispensados++;
    else {
      const n = notaNormalizada(av, r);
      if (n == null) pendentes++;
      else notas.push(n);
    }
  }
  return {
    media: notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null,
    notas, estudantes: estudanteIds.length, confirmados: notas.length,
    acimaReferencia: notas.filter((n) => maiorOuIgual(n, ref)).length, ausentes, dispensados, pendentes,
  };
}

export function resumoGeral(avs: AvaliacaoCalc[], rs: ResultadoCalc[], estudanteIds: string[], ref: number) {
  const resumos = validas(avs).map((a) => resumoAvaliacao(a, rs, estudanteIds, ref));
  const notas = resumos.flatMap((r) => r.notas);
  const soma = (k: 'acimaReferencia' | 'ausentes' | 'dispensados' | 'pendentes') => resumos.reduce((s, r) => s + r[k], 0);
  return {
    avaliacoes: resumos.length,
    media: notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null,
    confirmados: notas.length,
    acimaReferencia: soma('acimaReferencia'),
    ausentes: soma('ausentes'),
    dispensados: soma('dispensados'),
    pendentes: soma('pendentes'),
    esperados: resumos.length * estudanteIds.length,
    notas,
  };
}

export const FAIXAS = [
  { rotulo: '0 a <2', min: 0, max: 2 },
  { rotulo: '2 a <4', min: 2, max: 4 },
  { rotulo: '4 a <6', min: 4, max: 6 },
  { rotulo: '6 a <8', min: 6, max: 8 },
  { rotulo: '8 a 10', min: 8, max: 10 },
];

export function distribuicao(notas: number[]) {
  const ultima = FAIXAS.length - 1;
  return FAIXAS.map((f, i) => ({
    rotulo: f.rotulo,
    quantidade: notas.filter((n) => n >= f.min - 1e-9 && (i === ultima ? n <= f.max + 1e-9 : n < f.max - 1e-9)).length,
  }));
}

export function evolucao(avs: AvaliacaoCalc[], rs: ResultadoCalc[], estudanteIds: string[], ref: number) {
  return validas(avs)
    .slice()
    .sort((a, b) => a.data.localeCompare(b.data) || a.titulo.localeCompare(b.titulo))
    .map((a) => {
      const r = resumoAvaliacao(a, rs, estudanteIds, ref);
      return { avaliacaoId: a.id, titulo: a.titulo, data: a.data, media: r.media, n: r.confirmados };
    });
}
