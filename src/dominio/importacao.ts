/** Leitura de listas de estudantes, colagem de notas e sequências de respostas. */
import { lerDecimal, normalizarTexto } from './numeros';

export interface LinhaEstudante {
  linha: number;
  nome: string;
  codigo: string;
}

export interface LinhaPrevia extends LinhaEstudante {
  alerta: null | 'repetido_na_lista' | 'ja_cadastrado' | 'codigo_em_uso' | 'vazio';
  semelhanteA?: string;
}

/** Separador mais provável de uma linha de CSV (ponto e vírgula é o padrão de planilhas em português). */
function detectarSeparador(linha: string) {
  const cand = [';', '\t', ','];
  let melhor = ';';
  let max = 0;
  for (const c of cand) {
    const n = linha.split(c).length - 1;
    if (n > max) { max = n; melhor = c; }
  }
  return max === 0 ? null : melhor;
}

/** CSV simples com aspas ("a;b" e aspas duplicadas). */
export function lerCSV(texto: string): string[][] {
  const limpo = texto.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const primeira = limpo.split('\n').find((l) => l.trim()) ?? '';
  const sep = detectarSeparador(primeira);
  const linhas: string[][] = [];
  for (const bruta of limpo.split('\n')) {
    if (!bruta.trim()) continue;
    if (!sep) { linhas.push([bruta.trim()]); continue; }
    const cel: string[] = [];
    let atual = '';
    let aspas = false;
    for (let i = 0; i < bruta.length; i++) {
      const ch = bruta[i];
      if (aspas) {
        if (ch === '"' && bruta[i + 1] === '"') { atual += '"'; i++; }
        else if (ch === '"') aspas = false;
        else atual += ch;
      } else if (ch === '"') aspas = true;
      else if (ch === sep) { cel.push(atual.trim()); atual = ''; }
      else atual += ch;
    }
    cel.push(atual.trim());
    linhas.push(cel);
  }
  return linhas;
}

const CAB_NOME = /^(nome|estudante|aluno|aluna|nome do estudante|nome completo|apelido)$/;
const CAB_COD = /^(codigo|cod|matricula|numero|n|no|n[oº°]|id|chamada)$/;

/** Aceita uma coluna colada (um nome por linha) ou um CSV com cabeçalho nome/código. */
export function lerListaEstudantes(texto: string): LinhaEstudante[] {
  const linhas = lerCSV(texto);
  if (linhas.length === 0) return [];
  const cab = linhas[0].map((c) => normalizarTexto(c));
  let iNome = cab.findIndex((c) => CAB_NOME.test(c));
  let iCod = cab.findIndex((c) => CAB_COD.test(c));
  const temCabecalho = iNome >= 0 || iCod >= 0;
  if (!temCabecalho) {
    iNome = 0;
    iCod = linhas[0].length > 1 ? 1 : -1;
    // "12;Ana" → código primeiro
    if (iCod === 1 && linhas.every((l) => /^\d+$/.test(l[0] ?? '')) && linhas.some((l) => /\p{L}/u.test(l[1] ?? ''))) { iNome = 1; iCod = 0; }
  }
  return linhas.slice(temCabecalho ? 1 : 0).map((l, k) => ({
    linha: k + 1 + (temCabecalho ? 1 : 0),
    nome: iNome >= 0 ? (l[iNome] ?? '').replace(/\s+/g, ' ').trim() : '',
    codigo: iCod >= 0 ? (l[iCod] ?? '').trim() : '',
  }));
}

/** Marca possíveis duplicatas (na própria lista ou já cadastradas). O professor decide o que importar. */
export function previaImportacao(novas: LinhaEstudante[], existentes: { nome: string | null; codigo: string | null }[]): LinhaPrevia[] {
  const nomesExist = new Map(existentes.filter((e) => e.nome).map((e) => [normalizarTexto(e.nome!), e.nome!]));
  const codsExist = new Set(existentes.filter((e) => e.codigo).map((e) => normalizarTexto(e.codigo!)));
  const vistos = new Map<string, number>();
  const codsVistos = new Set<string>();
  return novas.map((l) => {
    const n = normalizarTexto(l.nome);
    const c = normalizarTexto(l.codigo);
    let alerta: LinhaPrevia['alerta'] = null;
    let semelhanteA: string | undefined;
    if (!n && !c) alerta = 'vazio';
    else if (c && (codsExist.has(c) || codsVistos.has(c))) alerta = 'codigo_em_uso';
    else if (n && nomesExist.has(n)) { alerta = 'ja_cadastrado'; semelhanteA = nomesExist.get(n); }
    else if (n && vistos.has(n)) { alerta = 'repetido_na_lista'; semelhanteA = `linha ${vistos.get(n)}`; }
    if (n && !vistos.has(n)) vistos.set(n, l.linha);
    if (c) codsVistos.add(c);
    return { ...l, alerta, semelhanteA };
  });
}

// ----------------------------------------------------------------------------- colagem de notas

export type EntradaNota =
  | { tipo: 'nota'; valor: number }
  | { tipo: 'ausente' }
  | { tipo: 'dispensado' }
  | { tipo: 'pendente' };

export function lerEntradaNota(bruto: string): EntradaNota | null {
  const t = normalizarTexto(bruto);
  if (t === '' || t === '-' || t === '—' || t === 'pendente') return { tipo: 'pendente' };
  if (/^(f|falta|faltou|aus|ausente|ausencia)$/.test(t)) return { tipo: 'ausente' };
  if (/^(d|disp|dispensa|dispensado|dispensada)$/.test(t)) return { tipo: 'dispensado' };
  const v = lerDecimal(bruto);
  return v == null ? null : { tipo: 'nota', valor: v };
}

export interface EstudanteRef {
  id: string;
  nome: string | null;
  codigo: string | null;
}

export interface LinhaNotaPrevia {
  linha: number;
  texto: string;
  estudanteId: string | null;
  entrada: EntradaNota | null;
  erro: string | null;
}

/**
 * Cola uma coluna de notas (na ordem da lista exibida) ou duas colunas "nome; nota".
 * Retorna uma prévia; nada é gravado até o professor confirmar.
 */
export function lerColagemNotas(texto: string, estudantes: EstudanteRef[], maximo: number) {
  const linhas = texto.replace(/\r\n?/g, '\n').split('\n');
  while (linhas.length && !linhas[linhas.length - 1].trim()) linhas.pop();
  const comNome = linhas.some((l) => /[\t;]/.test(l) || /^\s*\p{L}{2,}.*\s+\S+\s*$/u.test(l) && !lerEntradaNota(l.trim()));
  const porNome = new Map<string, EstudanteRef[]>();
  for (const e of estudantes) {
    for (const k of [e.nome, e.codigo]) {
      if (!k) continue;
      const key = normalizarTexto(k);
      porNome.set(key, [...(porNome.get(key) ?? []), e]);
    }
  }
  const usados = new Set<string>();
  const previa: LinhaNotaPrevia[] = linhas.map((l, i) => {
    let ref: string;
    let valor: string;
    let est: EstudanteRef | undefined;
    let erro: string | null = null;
    if (comNome) {
      const m = l.match(/^(.*?)[\t;]\s*(.*)$/) ?? l.match(/^(.*\S)\s+(\S+)\s*$/);
      ref = (m?.[1] ?? l).trim();
      valor = (m?.[2] ?? '').trim();
      const cands = porNome.get(normalizarTexto(ref)) ?? [];
      if (cands.length === 1) est = cands[0];
      else if (cands.length > 1) erro = `“${ref}” corresponde a mais de um estudante; use o código.`;
      else erro = `“${ref}” não encontrado na turma.`;
    } else {
      ref = '';
      valor = l.trim();
      est = estudantes[i];
      if (!est) erro = 'Há mais notas do que estudantes na lista.';
    }
    const entrada = lerEntradaNota(valor);
    if (!erro && !entrada) erro = `Valor “${valor}” não reconhecido. Use número (vírgula decimal), F para ausência ou D para dispensa.`;
    if (!erro && entrada?.tipo === 'nota' && (entrada.valor < 0 || entrada.valor > maximo + 1e-9))
      erro = `Nota ${valor} fora do intervalo 0 a ${String(maximo).replace('.', ',')}.`;
    if (!erro && est && usados.has(est.id)) erro = 'Estudante repetido na colagem.';
    if (est) usados.add(est.id);
    return { linha: i + 1, texto: l, estudanteId: est?.id ?? null, entrada, erro };
  });
  const faltando = comNome ? estudantes.filter((e) => !usados.has(e.id)).length : Math.max(0, estudantes.length - linhas.length);
  return { previa, modo: comNome ? ('nome' as const) : ('ordem' as const), faltando };
}
