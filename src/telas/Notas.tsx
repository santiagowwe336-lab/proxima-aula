import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  anularAvaliacao, atualizarAvaliacao, criarAvaliacao, excluirAvaliacao, lancarResultados, listarAulas, listarAvaliacoes,
  listarEstudantes, obterAvaliacao, type Resultado,
} from '@/dados/api';
import { mediaIndividual, notaNormalizada, resumoAvaliacao, type Situacao } from '@/dominio/notas';
import { frequenciaEstudante } from '@/dominio/frequencia';
import { lerColagemNotas } from '@/dominio/importacao';
import { formatarNumero, lerDecimal } from '@/dominio/numeros';
import { dataBR, hojeISO } from '@/dominio/periodos';
import { csvPtBR } from '@/dominio/csv';
import { Alvo, Aviso, Carregando, EtiquetaSituacao, Falha, Pct, Vazio } from '@/componentes/Ui';
import { baixarArquivo, useAcao, useDados } from '@/componentes/usar';
import { AlertTriangle, Check, CircleSlash, Download, History, Plus, Save, Trash2, UserX } from '@/componentes/Icones';
import { useTurma } from './LayoutTurma';

const fmt = (n: number | null, c = 1) => formatarNumero(n, c);

export function Notas() {
  const { turma, periodo } = useTurma();
  const dados = useDados(async () => {
    const [est, av, au] = await Promise.all([listarEstudantes(turma.id, true), listarAvaliacoes(turma.id, periodo?.id), listarAulas(turma.id, periodo?.inicio, periodo?.fim)]);
    return { est, ...av, ...au };
  }, [turma.id, periodo?.id]);
  if (dados.carregando) return <Carregando />;
  if (dados.erro || !dados.dados) return <Falha mensagem={dados.erro ?? ''} tentar={dados.recarregar} />;
  const { est, avaliacoes, resultados, aulas, presencas } = dados.dados;
  const calc = avaliacoes.map((a) => ({ id: a.id, titulo: a.titulo, data: a.data, peso: a.peso, notaMaxima: a.nota_maxima, anulada: a.anulada }));
  const rs = resultados.map((r) => ({ avaliacaoId: r.avaliacao_id, estudanteId: r.estudante_id, situacao: r.situacao, nota: r.nota }));
  const aulasC = aulas.map((a) => ({ id: a.id, data: a.data, quantidade: a.quantidade }));
  const presC = presencas.map((p) => ({ aulaId: p.aula_id, estudanteId: p.estudante_id, status: p.status }));
  const linhas = est.map((e) => ({
    e,
    celulas: calc.map((a) => rs.find((r) => r.avaliacaoId === a.id && r.estudanteId === e.id)),
    media: mediaIndividual(calc, rs, e.id),
    freq: frequenciaEstudante(aulasC, presC, e.id, turma.justificadas_abonam),
  }));
  const exportar = () => {
    const cab = ['Estudante', 'Código', ...calc.map((a) => `${a.titulo} (peso ${fmt(a.peso)}; máx. ${fmt(a.notaMaxima)})${a.anulada ? ' [anulada]' : ''}`), 'Média (0-10)', 'Média', 'Faltas', 'Frequência (%)'];
    const rot: Record<Situacao, string> = { confirmado: '', pendente: 'Pendente', ausente: 'Ausente', dispensado: 'Dispensado' };
    const corpo = linhas.map((l) => [l.e.nome ?? '', l.e.codigo ?? '',
      ...l.celulas.map((c) => (c?.situacao === 'confirmado' ? fmt(c.nota, 2) : rot[c?.situacao ?? 'pendente'])),
      l.media.media == null ? '' : fmt(l.media.media, 2), l.media.media == null ? 'Sem dados' : l.media.parcial ? 'Parcial' : 'Completa',
      l.freq.faltas, l.freq.percentual == null ? '' : l.freq.percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })]);
    baixarArquivo(`notas-${turma.nome}-${periodo?.nome ?? 'ano'}.csv`.replace(/\s+/g, '-').toLowerCase(), csvPtBR([cab, ...corpo]), 'text/csv;charset=utf-8');
  };
  return (
    <>
      <div className="cabeca">
        <div><h1>Notas</h1><p className="mudo">{periodo?.nome}. Médias de 0 a 10, ponderadas pelos pesos; só entram notas lançadas.</p></div>
        <div className="acoes">
          <Alvo turma={turma} />
          {est.length > 0 && <button className="botao sec" onClick={exportar}><Download size={16} aria-hidden />Exportar CSV</button>}
          <Link className="botao" to={`/t/${turma.id}/notas/nova`}><Plus size={16} aria-hidden />Nova avaliação</Link>
        </div>
      </div>
      {est.length === 0 ? (
        <Vazio titulo="Turma sem estudantes" acao={<Link className="botao" to={`/t/${turma.id}/estudantes`}>Adicionar estudantes</Link>}>Adicione os estudantes para lançar notas.</Vazio>
      ) : calc.length === 0 ? (
        <Vazio titulo="Nenhuma avaliação neste período" acao={<Link className="botao" to={`/t/${turma.id}/notas/nova`}>Criar avaliação</Link>}>Crie uma prova, trabalho ou atividade e lance as notas (dá para colar a coluna da planilha).</Vazio>
      ) : (
        <>
          <div className="tabela-rolagem">
            <table>
              <thead><tr>
                <th className="fixa">Estudante</th>
                {calc.map((a) => <th key={a.id} className="num"><Link to={`/t/${turma.id}/notas/${a.id}`}>{a.titulo}</Link><div className="pequeno">peso {fmt(a.peso)} · máx. {fmt(a.notaMaxima)}{a.anulada ? ' · anulada' : ''}</div></th>)}
                <th className="num">Média</th><th className="num">Frequência</th>
              </tr></thead>
              <tbody>{linhas.map((l) => (
                <tr key={l.e.id}>
                  <td className="fixa"><Link to={`/t/${turma.id}/estudantes/${l.e.id}`}>{l.e.rotulo}</Link></td>
                  {l.celulas.map((c, i) => (
                    <td key={i} className="num" style={calc[i].anulada ? { opacity: 0.5, textDecoration: 'line-through' } : undefined}>
                      {c?.situacao === 'confirmado' ? fmt(c.nota) : <EtiquetaSituacao situacao={c?.situacao ?? 'pendente'} />}
                    </td>
                  ))}
                  <td className="num"><strong style={{ color: l.media.media != null && l.media.media < turma.media_referencia - 1e-9 ? 'var(--atencao)' : undefined }}>{fmt(l.media.media)}</strong>
                    {l.media.parcial && l.media.media != null && <div className="pequeno mudo">parcial ({l.media.avaliadas}/{l.media.previstas})</div>}</td>
                  <td className="num">{l.freq.percentual != null && l.freq.percentual < turma.frequencia_minima - 1e-9 ? <span className="abaixo-minimo"><AlertTriangle size={12} aria-hidden /> <Pct valor={l.freq.percentual} /></span> : <Pct valor={l.freq.percentual} />}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="pequeno mudo" style={{ marginTop: '0.5rem' }}>“—” = ainda sem nota válida (nunca é zero). Ausência, dispensa e pendência não entram na média; zero lançado entra. As notas aparecem na escala de cada avaliação; a média, de 0 a 10.</p>
        </>
      )}
    </>
  );
}

export function NovaAvaliacao() {
  const { turma, periodo } = useTurma();
  const navegar = useNavigate();
  const padrao = periodo && (hojeISO() < periodo.inicio || hojeISO() > periodo.fim) ? periodo.inicio : hojeISO();
  const [d, setD] = useState({ titulo: '', data: padrao, peso: '1', max: '10' });
  const acao = useAcao();
  return (
    <form className="bloco" style={{ maxWidth: 760 }} onSubmit={async (e) => {
      e.preventDefault();
      const id = await acao.executar(() => criarAvaliacao(turma.id, { titulo: d.titulo, data: d.data, peso: lerDecimal(d.peso) ?? 0, nota_maxima: lerDecimal(d.max) ?? 0 }));
      if (id) navegar(`/t/${turma.id}/notas/${id}`);
    }}>
      <div className="cabeca" style={{ marginBottom: '0.5rem' }}><h1 style={{ margin: 0 }}>Nova avaliação</h1><Alvo turma={turma} /></div>
      {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
      <div className="linha-campos">
        <label className="campo"><span>Título</span><input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} placeholder="Prova 1" required /></label>
        <label className="campo"><span>Data</span><input type="date" value={d.data} onChange={(e) => setD({ ...d, data: e.target.value })} required /><small>Define o período da avaliação.</small></label>
        <label className="campo"><span>Peso</span><input inputMode="decimal" value={d.peso} onChange={(e) => setD({ ...d, peso: e.target.value })} required /></label>
        <label className="campo"><span>Nota máxima</span><input inputMode="decimal" value={d.max} onChange={(e) => setD({ ...d, max: e.target.value })} required /><small>Convertida para 0 a 10 nas médias.</small></label>
      </div>
      <button className="botao" disabled={acao.ocupado}><Save size={16} aria-hidden />{acao.ocupado ? 'Criando…' : 'Criar e lançar notas'}</button>
    </form>
  );
}

type Historico = Awaited<ReturnType<typeof obterAvaliacao>>['historico'];

function Ajustes({ a, aoMudar }: { a: Awaited<ReturnType<typeof obterAvaliacao>>['avaliacao']; aoMudar: () => void }) {
  const { turma } = useTurma();
  const navegar = useNavigate();
  const [d, setD] = useState({ titulo: a.titulo, data: a.data, peso: String(a.peso).replace('.', ','), max: String(a.nota_maxima).replace('.', ',') });
  const [motivo, setMotivo] = useState('');
  const acao = useAcao();
  return (
    <details className="bloco" style={{ marginBottom: '1rem' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Ajustar avaliação (título, data, peso, anular)</summary>
      {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
      <div className="linha-campos" style={{ marginTop: '0.75rem' }}>
        <label className="campo"><span>Título</span><input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} /></label>
        <label className="campo"><span>Data</span><input type="date" value={d.data} onChange={(e) => setD({ ...d, data: e.target.value })} /></label>
        <label className="campo"><span>Peso</span><input inputMode="decimal" value={d.peso} onChange={(e) => setD({ ...d, peso: e.target.value })} /></label>
        <label className="campo"><span>Nota máxima</span><input inputMode="decimal" value={d.max} onChange={(e) => setD({ ...d, max: e.target.value })} /></label>
      </div>
      <button className="botao sec" disabled={acao.ocupado} onClick={async () => {
        const ok = await acao.executar(async () => { await atualizarAvaliacao(a.id, { titulo: d.titulo, data: d.data, peso: lerDecimal(d.peso) ?? 0, nota_maxima: lerDecimal(d.max) ?? 0 }); return true; }, 'Avaliação atualizada.');
        if (ok) aoMudar();
      }}><Save size={16} aria-hidden />Salvar ajustes</button>
      <hr style={{ border: 0, borderTop: '1px solid var(--linha)', margin: '1rem 0' }} />
      {a.anulada ? (
        <button className="botao sec" onClick={async () => { await acao.executar(() => anularAvaliacao(a.id, false, '')); aoMudar(); }}>Reativar avaliação</button>
      ) : (
        <div className="acoes">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo da anulação (opcional)" aria-label="Motivo da anulação" style={{ maxWidth: 320 }} />
          <button className="botao perigo" onClick={async () => { await acao.executar(() => anularAvaliacao(a.id, true, motivo)); aoMudar(); }}>Anular avaliação</button>
          <button className="botao perigo peq" onClick={async () => { const ok = await acao.executar(async () => { await excluirAvaliacao(a.id); return true; }); if (ok) navegar(`/t/${turma.id}/notas`); }}><Trash2 size={14} aria-hidden />Excluir (só sem lançamentos)</button>
        </div>
      )}
    </details>
  );
}

export function PaginaAvaliacaoRota() {
  const { avaliacaoId } = useParams();
  return <PaginaAvaliacao key={avaliacaoId} />;
}

function PaginaAvaliacao() {
  const { turma } = useTurma();
  const { avaliacaoId = '' } = useParams();
  const dados = useDados(async () => ({ est: await listarEstudantes(turma.id, true), ...(await obterAvaliacao(avaliacaoId)) }), [turma.id, avaliacaoId]);
  const [estado, setEstado] = useState<Record<string, string>>({});
  const [colar, setColar] = useState('');
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const acao = useAcao();
  const est = dados.dados?.est ?? [];
  const previa = useMemo(() => (colar.trim() && dados.dados ? lerColagemNotas(colar, est.map((e) => ({ id: e.id, nome: e.nome, codigo: e.codigo })), dados.dados.avaliacao.nota_maxima) : null), [colar, dados.dados]); // eslint-disable-line react-hooks/exhaustive-deps

  if (dados.carregando && !dados.dados) return <Carregando />;
  if (dados.erro || !dados.dados) return <Falha mensagem={dados.erro ?? ''} tentar={dados.recarregar} />;
  const { avaliacao: a, resultados, historico } = dados.dados;
  const porEst = new Map<string, Resultado>(resultados.map((r) => [r.estudante_id, r]));
  const calc = { id: a.id, titulo: a.titulo, data: a.data, peso: a.peso, notaMaxima: a.nota_maxima, anulada: a.anulada };
  const rsCalc = resultados.map((r) => ({ avaliacaoId: r.avaliacao_id, estudanteId: r.estudante_id, situacao: r.situacao, nota: r.nota }));
  const resumo = resumoAvaliacao(calc, rsCalc, est.map((e) => e.id), turma.media_referencia);
  const histDe = (id: string): Historico => historico.filter((h) => h.estudante_id === id);

  const gravar = async (estudanteId: string, situacao: Situacao, nota: number | null) => {
    setEstado((s) => ({ ...s, [estudanteId]: 'salvando' }));
    try {
      await lancarResultados(a.id, [{ estudante_id: estudanteId, situacao, nota }], 'correção manual');
      setEstado((s) => ({ ...s, [estudanteId]: 'salvo' }));
      dados.recarregar();
    } catch (e) {
      setEstado((s) => ({ ...s, [estudanteId]: e instanceof Error ? e.message : 'Não foi possível salvar.' }));
    }
  };
  const aoSair = (id: string, bruto: string) => {
    const r = porEst.get(id);
    const t = bruto.trim();
    const atual = r?.situacao === 'confirmado' && r.nota != null ? String(r.nota).replace('.', ',') : '';
    if (t === atual) return;
    if (t === '') return void gravar(id, 'pendente', null);
    const v = lerDecimal(t);
    if (v == null || v < 0 || v > a.nota_maxima) return setEstado((s) => ({ ...s, [id]: `Use um número de 0 a ${fmt(a.nota_maxima)} (vírgula decimal).` }));
    void gravar(id, 'confirmado', v);
  };

  return (
    <>
      <div className="cabeca">
        <div><h1>{a.titulo}</h1><p className="mudo">{dataBR(a.data)} · peso {fmt(a.peso)} · nota de 0 a {fmt(a.nota_maxima)}</p></div>
        <Alvo turma={turma} />
      </div>
      {a.anulada && <Aviso tipo="atencao" titulo="Avaliação anulada.">{`Não entra nas médias.${a.anulada_motivo ? ` Motivo: ${a.anulada_motivo}` : ''}`}</Aviso>}
      <div className="indicadores">
        <div className="indicador"><div className="rot">Lançadas</div><div className="valor">{resumo.confirmados}</div><div className="den">de {est.length} estudantes</div></div>
        <div className="indicador"><div className="rot">Ausências</div><div className="valor">{resumo.ausentes}</div><div className="den">{resumo.dispensados ? `e ${resumo.dispensados} dispensa(s); ` : ''}fora da média</div></div>
        <div className="indicador"><div className="rot">Pendentes</div><div className="valor">{resumo.pendentes}</div><div className="den">a lançar</div></div>
        <div className="indicador"><div className="rot">Média (0 a 10)</div><div className="valor">{fmt(resumo.media, 2)}</div><div className="den">{resumo.acimaReferencia} de {resumo.confirmados} na referência ({fmt(turma.media_referencia)}) ou acima</div></div>
      </div>
      <Ajustes key={`${a.id}-${a.anulada}`} a={a} aoMudar={dados.recarregar} />
      {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
      <div className="tabela-rolagem">
        <table>
          <thead><tr><th>Estudante</th><th style={{ width: 160 }}>Nota (0 a {fmt(a.nota_maxima)})</th><th>Situação</th><th className="num">0–10</th><th></th></tr></thead>
          <tbody>{est.map((e, i) => {
            const r = porEst.get(e.id);
            const st = estado[e.id];
            const h = histDe(e.id);
            return (
              <tr key={e.id}>
                <td>{e.rotulo}
                  {h.length > 0 && <details><summary className="pequeno" style={{ cursor: 'pointer' }}><History size={12} aria-hidden /> {h.length} alteração(ões)</summary>
                    <ul className="pequeno" style={{ paddingLeft: '1.1rem', margin: 0 }}>{h.map((x, k) => <li key={k}>{new Date(x.registrado_em).toLocaleString('pt-BR')}: antes {x.situacao_anterior === 'confirmado' ? `nota ${fmt(x.nota_anterior, 2)}` : x.situacao_anterior}{x.motivo ? ` (${x.motivo})` : ''}</li>)}</ul></details>}
                </td>
                <td>
                  <input ref={(el) => { refs.current[i] = el; }} inputMode="decimal" disabled={a.anulada} aria-label={`Nota de ${e.rotulo}`}
                    defaultValue={r?.situacao === 'confirmado' && r.nota != null ? String(r.nota).replace('.', ',') : ''} key={`${e.id}-${r?.situacao}-${r?.nota}`}
                    aria-invalid={Boolean(st && st !== 'salvando' && st !== 'salvo')}
                    onBlur={(ev) => aoSair(e.id, ev.target.value)}
                    onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === 'ArrowDown') { ev.preventDefault(); refs.current[i + 1]?.focus() ?? (ev.target as HTMLInputElement).blur(); } if (ev.key === 'ArrowUp') { ev.preventDefault(); refs.current[i - 1]?.focus(); } }} />
                  {st === 'salvando' && <span className="salvamento">Salvando…</span>}
                  {st === 'salvo' && <span className="salvamento ok"><Check size={12} aria-hidden />Salvo</span>}
                  {st && st !== 'salvando' && st !== 'salvo' && <span className="salvamento erro">{st}</span>}
                </td>
                <td><EtiquetaSituacao situacao={r?.situacao ?? 'pendente'} /></td>
                <td className="num">{fmt(notaNormalizada(calc, r ? { avaliacaoId: a.id, estudanteId: e.id, situacao: r.situacao, nota: r.nota } : undefined), 2)}</td>
                <td className="acoes">{!a.anulada && <>
                  <button className="botao peq sec" onClick={() => gravar(e.id, 'ausente', null)}><UserX size={13} aria-hidden />Ausente</button>
                  <button className="botao peq sec" onClick={() => gravar(e.id, 'dispensado', null)}><CircleSlash size={13} aria-hidden />Dispensa</button>
                  {r && r.situacao !== 'pendente' && <button className="botao peq sec" onClick={() => gravar(e.id, 'pendente', null)}>Pendente</button>}
                </>}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="pequeno mudo">Digite e tecle Enter para ir ao próximo. Apagar a nota volta a “pendente”. Zero é uma nota válida. Toda correção de um lançamento fica no histórico.</p>
      {!a.anulada && est.length > 0 && (
        <section className="bloco secao">
          <h2>Colar coluna da planilha</h2>
          <p className="mudo">Uma nota por linha, na ordem da lista acima, ou duas colunas (nome e nota). Vírgula decimal; F para ausência; D para dispensa.</p>
          <textarea value={colar} onChange={(e) => setColar(e.target.value)} rows={5} placeholder={'8,5\n7\nF\n9,25'} aria-label="Notas coladas" />
          {previa && (
            <>
              <div className="tabela-rolagem" style={{ marginTop: '0.5rem', maxHeight: 300 }}>
                <table>
                  <thead><tr><th>Linha</th><th>Estudante</th><th>Valor</th><th>Verificação</th></tr></thead>
                  <tbody>{previa.previa.map((p) => (
                    <tr key={p.linha}>
                      <td className="num">{p.linha}</td>
                      <td>{est.find((x) => x.id === p.estudanteId)?.rotulo ?? '—'}</td>
                      <td>{p.entrada?.tipo === 'nota' ? fmt(p.entrada.valor, 2) : p.entrada?.tipo === 'ausente' ? 'Ausente' : p.entrada?.tipo === 'dispensado' ? 'Dispensa' : p.entrada?.tipo === 'pendente' ? 'Pendente' : p.texto}</td>
                      <td>{p.erro ? <span className="etiqueta erro">{p.erro}</span> : <span className="etiqueta ok"><Check size={12} aria-hidden />OK</span>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {previa.faltando > 0 && <p className="pequeno" style={{ color: 'var(--atencao)' }}>{previa.faltando} estudante(s) sem valor na colagem continuarão como estão.</p>}
              <button className="botao" style={{ marginTop: '0.5rem' }} disabled={acao.ocupado || previa.previa.some((p) => p.erro)} onClick={async () => {
                const itens = previa.previa.map((p) => {
                  const en = p.entrada!;
                  return { estudante_id: p.estudanteId!, situacao: (en.tipo === 'nota' ? 'confirmado' : en.tipo === 'ausente' ? 'ausente' : en.tipo === 'dispensado' ? 'dispensado' : 'pendente') as Situacao, nota: en.tipo === 'nota' ? en.valor : null };
                });
                const ok = await acao.executar(async () => { await lancarResultados(a.id, itens, 'colagem'); return true; }, `${itens.length} lançamento(s) gravado(s).`);
                if (ok) { setColar(''); dados.recarregar(); }
              }}><Save size={16} aria-hidden />Confirmar {previa.previa.length} lançamento(s)</button>
            </>
          )}
        </section>
      )}
    </>
  );
}
