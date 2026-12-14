/**
 * Acesso aos dados pelo navegador. Cada consulta passa pelo RLS do Supabase (professor_id = auth.uid()),
 * então um professor nunca recebe dados de outro, mesmo que um filtro seja esquecido aqui.
 */
import { supabase } from './cliente';
import { checar, ErroDados, mensagemDeErro } from './erros';
import type { Calendario, Periodo } from '@/dominio/periodos';
import type { StatusPresenca } from '@/dominio/frequencia';
import type { Situacao } from '@/dominio/notas';
import { rotular, type Estudante } from '@/dominio/estudantes';

export type Ambiente = 'real' | 'demo';
export type Turno = 'manha' | 'tarde' | 'noite' | 'integral';

export interface Turma {
  id: string;
  ambiente: Ambiente;
  escola: string | null;
  disciplina: string;
  serie: string;
  nome: string;
  turno: Turno;
  ano_letivo: number;
  calendario: Calendario;
  media_referencia: number;
  frequencia_minima: number;
  justificadas_abonam: boolean;
  arquivada_em: string | null;
}

export interface DadosTurma {
  escola: string;
  disciplina: string;
  serie: string;
  nome: string;
  turno: Turno;
  ano_letivo: number;
  calendario: Calendario;
  media_referencia: number;
  frequencia_minima: number;
  justificadas_abonam: boolean;
}

export interface Aula {
  id: string;
  turma_id: string;
  data: string;
  quantidade: number;
  conteudo: string;
  observacoes: string;
}

export interface Presenca {
  aula_id: string;
  estudante_id: string;
  status: StatusPresenca;
}

export interface Avaliacao {
  id: string;
  turma_id: string;
  periodo_id: string;
  titulo: string;
  data: string;
  peso: number;
  nota_maxima: number;
  anulada: boolean;
  anulada_motivo: string | null;
}

export interface Resultado {
  avaliacao_id: string;
  estudante_id: string;
  situacao: Situacao;
  nota: number | null;
}

const num = (v: unknown) => (v == null ? null : Number(v));

// ------------------------------------------------------------------------ conta
export async function entrar(email: string, senha: string) {
  const r = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
  if (r.error) throw new ErroDados(mensagemDeErro(r.error));
}

export async function cadastrar(d: { nome: string; email: string; senha: string; convite: string }) {
  if (!d.nome.trim()) throw new ErroDados('Informe seu nome.');
  if (d.senha.length < 8) throw new ErroDados('A senha precisa ter pelo menos 8 caracteres.');
  const r = await supabase.auth.signUp({ email: d.email.trim(), password: d.senha, options: { data: { nome: d.nome.trim(), convite: d.convite.trim() } } });
  if (r.error) throw new ErroDados(mensagemDeErro(r.error));
  if (!r.data.session) return { precisaConfirmar: true };
  return { precisaConfirmar: false };
}

export async function sair() {
  await supabase.auth.signOut();
}

export async function meuPerfil() {
  return checar(await supabase.from('professores').select('id, nome, criado_em').single()) as { id: string; nome: string; criado_em: string };
}

export async function alterarNome(nome: string) {
  const { data: s } = await supabase.auth.getUser();
  checar(await supabase.from('professores').update({ nome: nome.trim() }).eq('id', s.user?.id ?? ''));
}

export async function exportarDados() {
  return checar(await supabase.rpc('exportar_meus_dados')) as unknown;
}

export async function excluirConta() {
  checar(await supabase.rpc('excluir_minha_conta'));
  await supabase.auth.signOut();
}

export async function criarDemonstracao() {
  return checar(await supabase.rpc('criar_demonstracao')) as string;
}

export async function apagarDemonstracao() {
  checar(await supabase.rpc('apagar_demonstracao'));
}

// ------------------------------------------------------------------------ turmas
function turmaDe(t: Record<string, unknown>): Turma {
  return { ...(t as unknown as Turma), media_referencia: Number(t.media_referencia), frequencia_minima: Number(t.frequencia_minima) };
}

export async function listarTurmas(ambiente: Ambiente, arquivadas = false): Promise<(Turma & { estudantes: number })[]> {
  let q = supabase.from('turmas').select('*').eq('ambiente', ambiente).order('ano_letivo', { ascending: false }).order('nome');
  if (!arquivadas) q = q.is('arquivada_em', null);
  const turmas = (checar(await q) as Record<string, unknown>[]).map(turmaDe);
  if (!turmas.length) return [];
  const est = checar(await supabase.from('estudantes').select('turma_id').eq('ativo', true).in('turma_id', turmas.map((t) => t.id))) as { turma_id: string }[];
  return turmas.map((t) => ({ ...t, estudantes: est.filter((e) => e.turma_id === t.id).length }));
}

export async function obterTurma(id: string): Promise<{ turma: Turma; periodos: Periodo[] }> {
  const t = checar(await supabase.from('turmas').select('*').eq('id', id).maybeSingle()) as Record<string, unknown> | null;
  if (!t) throw new ErroDados('Turma não encontrada nesta conta.');
  const periodos = checar(await supabase.from('periodos').select('id, ordem, nome, inicio, fim').eq('turma_id', id).order('ordem')) as Periodo[];
  return { turma: turmaDe(t), periodos };
}

export async function criarTurma(d: DadosTurma & { ambiente: Ambiente }, periodos: { nome: string; inicio: string; fim: string }[]) {
  return checar(await supabase.rpc('criar_turma', { dados: d, periodos })) as string;
}

export async function atualizarTurma(id: string, d: Omit<DadosTurma, 'calendario'>) {
  checar(await supabase.from('turmas').update(d).eq('id', id));
}

export async function arquivarTurma(id: string, arquivar: boolean) {
  checar(await supabase.from('turmas').update({ arquivada_em: arquivar ? new Date().toISOString() : null }).eq('id', id));
}

export async function salvarPeriodos(turmaId: string, periodos: Periodo[]) {
  checar(await supabase.rpc('salvar_periodos', { p_turma: turmaId, periodos }));
}

// ------------------------------------------------------------------------ estudantes
export async function listarEstudantes(turmaId: string, apenasAtivos = false): Promise<Estudante[]> {
  let q = supabase.from('estudantes').select('id, nome, codigo, ativo').eq('turma_id', turmaId);
  if (apenasAtivos) q = q.eq('ativo', true);
  return rotular(checar(await q) as Estudante[]);
}

export async function adicionarEstudantes(turmaId: string, linhas: { nome: string; codigo: string }[]) {
  const limpas = linhas.map((l) => ({ turma_id: turmaId, nome: l.nome.trim().slice(0, 120) || null, codigo: l.codigo.trim().slice(0, 40) || null })).filter((l) => l.nome || l.codigo);
  if (!limpas.length) throw new ErroDados('Nenhuma linha para importar.');
  checar(await supabase.from('estudantes').insert(limpas));
  return limpas.length;
}

export async function atualizarEstudante(id: string, d: { nome: string; codigo: string; ativo: boolean }) {
  if (!d.nome.trim() && !d.codigo.trim()) throw new ErroDados('Informe um nome, apelido ou código.');
  checar(await supabase.from('estudantes').update({ nome: d.nome.trim() || null, codigo: d.codigo.trim() || null, ativo: d.ativo }).eq('id', id));
}

// ------------------------------------------------------------------------ aulas e frequência
export async function listarAulas(turmaId: string, inicio?: string, fim?: string): Promise<{ aulas: Aula[]; presencas: Presenca[] }> {
  let q = supabase.from('aulas').select('id, turma_id, data, quantidade, conteudo, observacoes').eq('turma_id', turmaId).order('data');
  if (inicio) q = q.gte('data', inicio);
  if (fim) q = q.lte('data', fim);
  const aulas = checar(await q) as Aula[];
  if (!aulas.length) return { aulas, presencas: [] };
  const presencas = checar(await supabase.from('presencas').select('aula_id, estudante_id, status').in('aula_id', aulas.map((a) => a.id))) as Presenca[];
  return { aulas, presencas };
}

export async function obterAula(id: string) {
  const aula = checar(await supabase.from('aulas').select('id, turma_id, data, quantidade, conteudo, observacoes').eq('id', id).maybeSingle()) as Aula | null;
  if (!aula) throw new ErroDados('Aula não encontrada nesta conta.');
  const presencas = checar(await supabase.from('presencas').select('aula_id, estudante_id, status').eq('aula_id', id)) as Presenca[];
  return { aula, presencas };
}

export async function salvarAula(turmaId: string, id: string | null, d: { data: string; quantidade: number; conteudo: string; observacoes: string }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data)) throw new ErroDados('Informe a data da aula.');
  if (id) {
    checar(await supabase.from('aulas').update(d).eq('id', id));
    return id;
  }
  const r = checar(await supabase.from('aulas').insert({ turma_id: turmaId, ...d }).select('id').single()) as { id: string };
  return r.id;
}

export async function excluirAula(id: string) {
  checar(await supabase.from('aulas').delete().eq('id', id));
}

export async function salvarChamada(aulaId: string, registros: { estudante_id: string; status: StatusPresenca }[]) {
  checar(await supabase.rpc('salvar_chamada', { p_aula: aulaId, registros }));
}

// ------------------------------------------------------------------------ avaliações e notas
function avaliacaoDe(a: Record<string, unknown>): Avaliacao {
  return { ...(a as unknown as Avaliacao), peso: Number(a.peso), nota_maxima: Number(a.nota_maxima) };
}

export async function listarAvaliacoes(turmaId: string, periodoId?: string | null): Promise<{ avaliacoes: Avaliacao[]; resultados: Resultado[] }> {
  let q = supabase.from('avaliacoes').select('*').eq('turma_id', turmaId).order('data').order('criado_em');
  if (periodoId) q = q.eq('periodo_id', periodoId);
  const avaliacoes = (checar(await q) as Record<string, unknown>[]).map(avaliacaoDe);
  if (!avaliacoes.length) return { avaliacoes, resultados: [] };
  const rs = checar(await supabase.from('resultados').select('avaliacao_id, estudante_id, situacao, nota').in('avaliacao_id', avaliacoes.map((a) => a.id))) as Resultado[];
  return { avaliacoes, resultados: rs.map((r) => ({ ...r, nota: num(r.nota) })) };
}

export async function obterAvaliacao(id: string) {
  const a = checar(await supabase.from('avaliacoes').select('*').eq('id', id).maybeSingle()) as Record<string, unknown> | null;
  if (!a) throw new ErroDados('Avaliação não encontrada nesta conta.');
  const rs = checar(await supabase.from('resultados').select('avaliacao_id, estudante_id, situacao, nota').eq('avaliacao_id', id)) as Resultado[];
  const hist = checar(await supabase.from('resultados_historico').select('estudante_id, registrado_em, situacao_anterior, nota_anterior, motivo').eq('avaliacao_id', id).order('registrado_em', { ascending: false })) as
    { estudante_id: string; registrado_em: string; situacao_anterior: Situacao; nota_anterior: number | null; motivo: string | null }[];
  return { avaliacao: avaliacaoDe(a), resultados: rs.map((r) => ({ ...r, nota: num(r.nota) })), historico: hist.map((h) => ({ ...h, nota_anterior: num(h.nota_anterior) })) };
}

export async function criarAvaliacao(turmaId: string, d: { titulo: string; data: string; peso: number; nota_maxima: number }) {
  if (!d.titulo.trim()) throw new ErroDados('Dê um título à avaliação.');
  if (!(d.peso > 0)) throw new ErroDados('O peso deve ser maior que zero.');
  if (!(d.nota_maxima > 0)) throw new ErroDados('A nota máxima deve ser maior que zero.');
  const r = checar(await supabase.from('avaliacoes').insert({ turma_id: turmaId, ...d, titulo: d.titulo.trim() }).select('id').single()) as { id: string };
  return r.id;
}

export async function atualizarAvaliacao(id: string, d: { titulo: string; data: string; peso: number; nota_maxima: number }) {
  checar(await supabase.from('avaliacoes').update({ ...d, titulo: d.titulo.trim() }).eq('id', id));
}

export async function anularAvaliacao(id: string, anulada: boolean, motivo: string) {
  checar(await supabase.from('avaliacoes').update({ anulada, anulada_motivo: anulada ? motivo.trim() || null : null }).eq('id', id));
}

export async function excluirAvaliacao(id: string) {
  const lanc = checar(await supabase.from('resultados').select('situacao').eq('avaliacao_id', id).neq('situacao', 'pendente').limit(1)) as unknown[];
  if (lanc.length) throw new ErroDados('Esta avaliação já tem lançamentos. Use “Anular” para tirá-la das médias e manter o histórico.');
  checar(await supabase.from('avaliacoes').delete().eq('id', id));
}

export async function lancarResultados(avaliacaoId: string, itens: { estudante_id: string; situacao: Situacao; nota: number | null }[], motivo?: string) {
  checar(await supabase.rpc('lancar_resultados', { p_avaliacao: avaliacaoId, itens, motivo: motivo ?? null }));
}
