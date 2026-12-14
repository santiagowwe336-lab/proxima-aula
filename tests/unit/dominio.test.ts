import { describe, expect, it } from 'vitest';
import { distribuicao, mediaIndividual, resumoAvaliacao, resumoGeral, type AvaliacaoCalc, type ResultadoCalc } from '@/dominio/notas';
import { frequenciaEstudante, resumoFrequencia } from '@/dominio/frequencia';
import { escolherPeriodo, periodosPadrao, validarPeriodos } from '@/dominio/periodos';
import { lerColagemNotas, lerListaEstudantes, previaImportacao } from '@/dominio/importacao';
import { rotular } from '@/dominio/estudantes';
import { formatarNumero, formatarPercentual, lerDecimal } from '@/dominio/numeros';
import { csvPtBR } from '@/dominio/csv';

const av = (id: string, peso = 1, notaMaxima = 10, anulada = false): AvaliacaoCalc => ({ id, titulo: id, data: '2026-03-01', peso, notaMaxima, anulada });
const r = (avaliacaoId: string, situacao: ResultadoCalc['situacao'], nota: number | null = null, estudanteId = 'e1'): ResultadoCalc => ({ avaliacaoId, estudanteId, situacao, nota });

describe('notas', () => {
  it('normaliza escalas e aplica pesos distintos', () => {
    const m = mediaIndividual([av('a', 2, 10), av('b', 1, 20)], [r('a', 'confirmado', 6), r('b', 'confirmado', 18)], 'e1');
    expect(m.media).toBeCloseTo((6 * 2 + 9) / 3, 12);
    expect(m.parcial).toBe(false);
  });
  it('zero confirmado entra; ausência e pendência deixam a média parcial; dispensa não', () => {
    const m = mediaIndividual([av('a'), av('b'), av('c'), av('d')], [r('a', 'confirmado', 0), r('b', 'ausente'), r('c', 'confirmado', 8), r('d', 'dispensado')], 'e1');
    expect(m.media).toBe(4);
    expect(m.parcial).toBe(true);
    expect(m.previstas).toBe(3);
  });
  it('avaliação anulada sai do cálculo', () => {
    expect(mediaIndividual([av('a'), av('b', 1, 10, true)], [r('a', 'confirmado', 7), r('b', 'confirmado', 0)], 'e1').media).toBe(7);
  });
  it('sem dados: null (traço) e nenhuma divisão por zero', () => {
    expect(mediaIndividual([], [], 'e1').media).toBeNull();
    expect(resumoAvaliacao(av('a'), [], [], 6).media).toBeNull();
    expect(resumoGeral([], [], [], 6).media).toBeNull();
    expect(formatarNumero(null)).toBe('—');
  });
  it('resumo conta confirmados, referência, ausentes e pendentes', () => {
    const rs = [r('a', 'confirmado', 7, 'e1'), r('a', 'confirmado', 5, 'e2'), r('a', 'ausente', null, 'e3')];
    const s = resumoAvaliacao(av('a'), rs, ['e1', 'e2', 'e3', 'e4'], 6);
    expect([s.media, s.confirmados, s.acimaReferencia, s.ausentes, s.pendentes]).toEqual([6, 2, 1, 1, 1]);
  });
  it('distribuição inclui o 10 na última faixa', () => {
    expect(distribuicao([0, 2, 5.99, 6, 10]).map((f) => f.quantidade)).toEqual([1, 1, 1, 1, 1]);
  });
});

describe('frequência', () => {
  const aulas = [{ id: 'a1', data: '2026-03-02', quantidade: 2 }, { id: 'a2', data: '2026-03-04', quantidade: 1 }, { id: 'a3', data: '2026-03-06', quantidade: 1 }];
  const pres = [
    { aulaId: 'a1', estudanteId: 'e1', status: 'falta' as const },
    { aulaId: 'a2', estudanteId: 'e1', status: 'justificada' as const },
    { aulaId: 'a3', estudanteId: 'e1', status: 'presente' as const },
    { aulaId: 'a1', estudanteId: 'e2', status: 'presente' as const },
  ];
  it('conta horas-aula e justificadas conforme a configuração', () => {
    expect(frequenciaEstudante(aulas, pres, 'e1', false)).toEqual({ aulas: 4, faltas: 2, justificadas: 1, percentual: 25 });
    expect(frequenciaEstudante(aulas, pres, 'e1', true).percentual).toBe(50);
  });
  it('só conta aulas com chamada do estudante; sem registro → null', () => {
    expect(frequenciaEstudante(aulas, pres, 'e2', false)).toEqual({ aulas: 2, faltas: 0, justificadas: 0, percentual: 100 });
    expect(frequenciaEstudante(aulas, pres, 'e3', false).percentual).toBeNull();
  });
  it('resumo da turma aponta quem está abaixo do mínimo e aulas sem chamada', () => {
    const s = resumoFrequencia([...aulas, { id: 'a4', data: '2026-03-09', quantidade: 1 }], pres, ['e1', 'e2', 'e3'], false, 75);
    expect(s.abaixo.map((x) => x.estudanteId)).toEqual(['e1']);
    expect(s.semChamada).toBe(1);
    expect(s.media).toBeCloseTo(62.5, 10);
    expect(formatarPercentual(0.625)).toBe('62,5%');
  });
});

describe('períodos', () => {
  it('gera calendários e escolhe o período de hoje ou o mais próximo', () => {
    const ps = periodosPadrao('bimestre', 2026).map((p, i) => ({ ...p, id: String(i) }));
    expect(ps).toHaveLength(4);
    expect(escolherPeriodo(ps, null, '2026-05-10')?.nome).toBe('2º bimestre');
    expect(escolherPeriodo(ps, null, '2026-12-28')?.nome).toBe('4º bimestre');
    expect(escolherPeriodo(ps, null, '2026-01-10')?.nome).toBe('1º bimestre');
    expect(escolherPeriodo(ps, '2', '2026-05-10')?.nome).toBe('3º bimestre');
    expect(validarPeriodos(ps)).toBeNull();
    expect(validarPeriodos([{ nome: 'A', inicio: '2026-02-01', fim: '2026-05-01' }, { nome: 'B', inicio: '2026-04-01', fim: '2026-06-01' }])).toMatch(/sobrepõe/);
  });
});

describe('importação, colagem e CSV', () => {
  it('lê CSV com duplicata e prévia marca', () => {
    const l = lerListaEstudantes('﻿nome;código\nAna Souza;1\nBeto;2\nana souza;\n');
    expect(previaImportacao(l, [{ nome: 'Beto', codigo: null }]).map((x) => x.alerta)).toEqual([null, 'ja_cadastrado', 'repetido_na_lista']);
  });
  it('cola notas com vírgula, F e D; valida máximo', () => {
    const est = [{ id: '1', nome: 'Ana', codigo: null }, { id: '2', nome: 'Bia', codigo: null }, { id: '3', nome: 'Caio', codigo: null }];
    expect(lerColagemNotas('7,5\nF\nD', est, 10).previa.map((x) => x.entrada?.tipo)).toEqual(['nota', 'ausente', 'dispensado']);
    expect(lerColagemNotas('Caio;9\nAna;11', est, 10).previa[1].erro).toMatch(/fora do intervalo/);
    expect(lerDecimal('8,25')).toBe(8.25);
  });
  it('homônimos ficam distinguíveis', () => {
    const r2 = rotular([{ id: 'b', nome: 'Ana', codigo: null, ativo: true }, { id: 'a', nome: 'Ana', codigo: '7', ativo: true }, { id: 'c', nome: null, codigo: 'X1', ativo: true }]);
    const rotulos = r2.map((e) => e.rotulo);
    expect(new Set(rotulos).size).toBe(3);
    expect(rotulos).toContain('Ana (7)');
    expect(rotulos).toContain('Código X1');
  });
  it('CSV usa ponto e vírgula, BOM e protege contra fórmulas', () => {
    const c = csvPtBR([['Nome', 'Nota'], ['=cmd', '7,5']]);
    expect(c.startsWith('﻿')).toBe(true);
    expect(c).toContain("'=cmd;7,5");
  });
});
