/** Números no formato brasileiro. Cálculos usam precisão integral; arredondamento só na exibição. */

const EPS = 1e-9;

/** Aceita "7,5", "7.5", "10", " 8,25 ". Rejeita "7,5,1", "1.234,5" ambíguo e texto. */
export function lerDecimal(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  const t = String(texto).trim().replace(/\s+/g, '');
  if (!t) return null;
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function formatarNumero(n: number | null | undefined, casas = 1): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

/** 0,9 → "90%"; 0,425 → "42,5%". Sem dados → "—". */
export function formatarPercentual(fracao: number | null | undefined): string {
  if (fracao == null || !Number.isFinite(fracao)) return '—';
  const p = fracao * 100;
  const inteiro = Math.abs(p - Math.round(p)) < 1e-6;
  return p.toLocaleString('pt-BR', { minimumFractionDigits: inteiro ? 0 : 1, maximumFractionDigits: inteiro ? 0 : 1 }) + '%';
}

export function quaseIgual(a: number, b: number, eps = 1e-6) {
  return Math.abs(a - b) < eps;
}

export function menorQue(a: number, b: number) {
  return a < b - EPS;
}

export function maiorOuIgual(a: number, b: number) {
  return a >= b - EPS;
}

/** Soma em centavos para evitar acúmulo de erro com valores de duas casas. */
export function somaCentavos(valores: number[]): number {
  return valores.reduce((s, v) => s + Math.round(v * 100), 0) / 100;
}

/**
 * Distribui `total` em parcelas proporcionais a `pesos`, com duas casas, somando exatamente `total`
 * (método do maior resto). Ex.: 10 em 3 partes → 3,34 + 3,33 + 3,33.
 */
export function distribuirPontos(total: number, pesos: number[]): number[] {
  if (pesos.length === 0) return [];
  const somaPesos = pesos.reduce((s, p) => s + p, 0);
  if (somaPesos <= 0) return pesos.map(() => 0);
  const totalCent = Math.round(total * 100);
  const brutos = pesos.map((p) => (totalCent * p) / somaPesos);
  const base = brutos.map((b) => Math.floor(b));
  let resto = totalCent - base.reduce((s, b) => s + b, 0);
  const ordem = brutos.map((b, i) => ({ i, r: b - Math.floor(b) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of ordem) {
    if (resto <= 0) break;
    base[i] += 1;
    resto -= 1;
  }
  return base.map((c) => c / 100);
}

export function normalizarTexto(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
