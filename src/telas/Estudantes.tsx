import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { adicionarEstudantes, atualizarEstudante, atualizarTurma, listarAulas, listarAvaliacoes, listarEstudantes, salvarPeriodos } from '@/dados/api';
import { lerListaEstudantes, previaImportacao, type LinhaPrevia } from '@/dominio/importacao';
import { dataBR, validarPeriodos, type Periodo } from '@/dominio/periodos';
import { mediaIndividual, notaNormalizada } from '@/dominio/notas';
import { frequenciaEstudante } from '@/dominio/frequencia';
import { formatarNumero } from '@/dominio/numeros';
import { FormTurma } from '@/componentes/FormTurma';
import { Alvo, Aviso, Carregando, EtiquetaSituacao, Falha, Pct } from '@/componentes/Ui';
import { useAcao, useDados } from '@/componentes/usar';
import { Eye, Plus, Printer, Save } from 'lucide-react';
import { useTurma } from './LayoutTurma';

const ALERTA: Record<NonNullable<LinhaPrevia['alerta']>, string> = {
  repetido_na_lista: 'Repetido na lista', ja_cadastrado: 'Já cadastrado', codigo_em_uso: 'Código em uso', vazio: 'Linha vazia',
};

function Importar({ aoImportar }: { aoImportar: () => void }) {
  const { turma } = useTurma();
  const [texto, setTexto] = useState('');
  const [previa, setPrevia] = useState<(LinhaPrevia & { incluir: boolean })[] | null>(null);
  const acao = useAcao();
  const verPrevia = () => acao.executar(async () => {
    const linhas = lerListaEstudantes(texto);
    if (!linhas.length) throw new Error('Nenhum nome encontrado. Cole um nome por linha ou um CSV com a coluna “nome”.');
    if (linhas.length > 200) throw new Error('Importe no máximo 200 estudantes por vez.');
    const existentes = await listarEstudantes(turma.id);
    setPrevia(previaImportacao(linhas, existentes).map((l) => ({ ...l, incluir: !l.alerta })));
  });
  const importar = async () => {
    const n = await acao.executar(() => adicionarEstudantes(turma.id, (previa ?? []).filter((l) => l.incluir)));
    if (n) { acao.setMsg({ tipo: 'ok', texto: `${n} estudante(s) adicionado(s).` }); setPrevia(null); setTexto(''); aoImportar(); }
  };
  const arquivo = async (f?: File) => {
    if (!f) return;
    if (f.size > 500_000) return acao.setMsg({ tipo: 'erro', texto: 'Arquivo grande demais (máximo 500 KB).' });
    setTexto(await f.text());
    setPrevia(null);
  };
  const n = previa?.filter((l) => l.incluir).length ?? 0;
  const mudar = (i: number, m: Partial<LinhaPrevia & { incluir: boolean }>) => setPrevia(previa!.map((x, k) => (k === i ? { ...x, ...m } : x)));
  return (
    <section className="bloco">
      <div className="cabeca" style={{ marginBottom: '0.5rem' }}><h2 style={{ margin: 0 }}>Adicionar estudantes</h2><Alvo turma={turma} /></div>
      <p className="mudo">Cole uma coluna da planilha (um nome por linha) ou importe um CSV com as colunas <em>nome</em> e, se quiser, <em>código</em>. Apelidos ou só códigos também servem.</p>
      {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
      {!previa ? (
        <>
          <label className="campo"><span>Lista de estudantes</span>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} placeholder={'Ana Beatriz Rocha\nBruno Carvalho\nCamila Duarte'} /></label>
          <div className="acoes">
            <label className="botao sec" style={{ cursor: 'pointer' }}>Escolher arquivo CSV<input type="file" accept=".csv,text/csv,text/plain" className="sr" onChange={(e) => arquivo(e.target.files?.[0])} /></label>
            <button className="botao" onClick={verPrevia} disabled={!texto.trim() || acao.ocupado}><Eye size={16} aria-hidden />Ver prévia</button>
          </div>
        </>
      ) : (
        <>
          <div className="tabela-rolagem" style={{ maxHeight: 360 }}>
            <table>
              <thead><tr><th>Incluir</th><th>Nome ou apelido</th><th>Código</th><th>Verificação</th></tr></thead>
              <tbody>{previa.map((l, i) => (
                <tr key={i}>
                  <td><input type="checkbox" aria-label={`Incluir linha ${l.linha}`} checked={l.incluir} onChange={(e) => mudar(i, { incluir: e.target.checked })} /></td>
                  <td><input value={l.nome} aria-label="Nome" onChange={(e) => mudar(i, { nome: e.target.value })} /></td>
                  <td><input value={l.codigo} aria-label="Código" onChange={(e) => mudar(i, { codigo: e.target.value })} style={{ maxWidth: 120 }} /></td>
                  <td>{l.alerta ? <span className="etiqueta atencao">{ALERTA[l.alerta]}{l.semelhanteA ? `: ${l.semelhanteA}` : ''}</span> : <span className="etiqueta ok">Novo</span>}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <p className="pequeno mudo" style={{ marginTop: '0.5rem' }}>Possíveis duplicatas vêm desmarcadas. Marque se forem pessoas diferentes.</p>
          <div className="acoes">
            <button className="botao" onClick={importar} disabled={!n || acao.ocupado}><Plus size={16} aria-hidden />{acao.ocupado ? 'Importando…' : `Importar ${n} estudante(s)`}</button>
            <button className="botao sec" onClick={() => setPrevia(null)}>Voltar e editar a lista</button>
          </div>
        </>
      )}
    </section>
  );
}

function Lista({ estudantes, aoMudar }: { estudantes: Awaited<ReturnType<typeof listarEstudantes>>; aoMudar: () => void }) {
  const { turma } = useTurma();
  const [editando, setEditando] = useState<string | null>(null);
  const [form, setForm] = useState({ nome: '', codigo: '', ativo: true });
  const acao = useAcao();
  if (!estudantes.length) return <p className="mudo">Nenhum estudante ainda.</p>;
  return (
    <>
      {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
      <div className="tabela-rolagem">
        <table>
          <thead><tr><th>#</th><th>Estudante</th><th>Código</th><th>Situação</th><th></th></tr></thead>
          <tbody>{estudantes.map((e, i) => editando === e.id ? (
            <tr key={e.id}>
              <td className="num">{i + 1}</td>
              <td><input value={form.nome} aria-label="Nome" onChange={(x) => setForm({ ...form, nome: x.target.value })} /></td>
              <td><input value={form.codigo} aria-label="Código" onChange={(x) => setForm({ ...form, codigo: x.target.value })} /></td>
              <td><label className="chip"><input type="checkbox" checked={form.ativo} onChange={(x) => setForm({ ...form, ativo: x.target.checked })} />Ativo</label></td>
              <td className="acoes">
                <button className="botao peq" disabled={acao.ocupado} onClick={async () => { const ok = await acao.executar(async () => { await atualizarEstudante(e.id, form); return true; }); if (ok) { setEditando(null); aoMudar(); } }}><Save size={14} aria-hidden />Salvar</button>
                <button className="botao peq sec" onClick={() => setEditando(null)}>Cancelar</button>
              </td>
            </tr>
          ) : (
            <tr key={e.id}>
              <td className="num">{i + 1}</td>
              <td><Link to={`/t/${turma.id}/estudantes/${e.id}`}><strong>{e.rotulo}</strong></Link></td>
              <td>{e.codigo ?? '—'}</td>
              <td>{e.ativo ? <span className="etiqueta ok">Ativo</span> : <span className="etiqueta neutra">Inativo (fora dos cálculos)</span>}</td>
              <td><button className="botao peq sec" onClick={() => { setEditando(e.id); setForm({ nome: e.nome ?? '', codigo: e.codigo ?? '', ativo: e.ativo }); }}>Editar</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function Calendario() {
  const { turma, periodos, recarregarTurma } = useTurma();
  const [ps, setPs] = useState<Periodo[]>(periodos);
  const acao = useAcao();
  return (
    <section className="bloco">
      <h2>Calendário</h2>
      {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
      {ps.map((p, i) => (
        <div className="linha-campos" key={p.id}>
          <label className="campo"><span>Nome</span><input value={p.nome} onChange={(e) => setPs(ps.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)))} /></label>
          <label className="campo"><span>Início</span><input type="date" value={p.inicio} onChange={(e) => setPs(ps.map((x, k) => (k === i ? { ...x, inicio: e.target.value } : x)))} /></label>
          <label className="campo"><span>Fim</span><input type="date" value={p.fim} onChange={(e) => setPs(ps.map((x, k) => (k === i ? { ...x, fim: e.target.value } : x)))} /></label>
        </div>
      ))}
      <button className="botao sec" disabled={acao.ocupado} onClick={async () => {
        const erro = validarPeriodos(ps);
        if (erro) return acao.setMsg({ tipo: 'erro', texto: erro });
        const ok = await acao.executar(async () => { await salvarPeriodos(turma.id, ps); return true; }, 'Períodos salvos. As avaliações foram reassociadas pelas datas.');
        if (ok) recarregarTurma();
      }}>Salvar períodos</button>
    </section>
  );
}

export function Estudantes() {
  const { turma, recarregarTurma } = useTurma();
  const [busca] = useSearchParams();
  const estudantes = useDados(() => listarEstudantes(turma.id), [turma.id]);
  const salvarTurma = useAcao();
  return (
    <>
      <div className="cabeca"><div><h1>Estudantes e turma</h1><p className="mudo">{turma.nome} · {turma.disciplina} · {turma.serie}</p></div></div>
      {busca.get('nova') && <Aviso tipo="ok" titulo="Turma criada.">Agora adicione os estudantes. Depois registre as aulas e a chamada em Frequência.</Aviso>}
      <div className="grade grade-2">
        <Importar aoImportar={estudantes.recarregar} />
        <section className="bloco">
          <h2>Estudantes ({estudantes.dados?.filter((e) => e.ativo).length ?? 0} ativos)</h2>
          {estudantes.carregando ? <Carregando linhas={2} /> : estudantes.erro ? <Falha mensagem={estudantes.erro} tentar={estudantes.recarregar} /> : <Lista estudantes={estudantes.dados ?? []} aoMudar={estudantes.recarregar} />}
          <p className="pequeno mudo" style={{ marginTop: '0.5rem' }}>Clique no nome para ver o boletim. Cada estudante tem um identificador interno, então homônimos não se confundem.</p>
        </section>
      </div>
      <div className="grade grade-2 secao">
        <section>
          <h2>Dados da turma</h2>
          <FormTurma editar inicial={{ ...turma, escola: turma.escola ?? '' }} ocupado={salvarTurma.ocupado} msg={salvarTurma.msg}
            aoSalvar={async (d) => { const ok = await salvarTurma.executar(async () => { const { calendario: _c, ...resto } = d; await atualizarTurma(turma.id, resto); return true; }, 'Turma atualizada.'); if (ok) recarregarTurma(); }} />
        </section>
        <section><h2 className="sr">Calendário</h2><Calendario key={turma.id} /></section>
      </div>
    </>
  );
}

export function Boletim() {
  const { turma, periodos } = useTurma();
  const { estudanteId = '' } = useParams();
  const dados = useDados(async () => {
    const [est, av, au] = await Promise.all([listarEstudantes(turma.id), listarAvaliacoes(turma.id), listarAulas(turma.id)]);
    return { est, ...av, ...au };
  }, [turma.id]);
  if (dados.carregando) return <Carregando />;
  if (dados.erro || !dados.dados) return <Falha mensagem={dados.erro ?? ''} tentar={dados.recarregar} />;
  const d = dados.dados;
  const e = d.est.find((x) => x.id === estudanteId);
  if (!e) return <Falha mensagem="Estudante não encontrado nesta turma." />;
  const calc = d.avaliacoes.map((a) => ({ id: a.id, titulo: a.titulo, data: a.data, peso: a.peso, notaMaxima: a.nota_maxima, anulada: a.anulada, periodo: a.periodo_id }));
  const rs = d.resultados.map((r) => ({ avaliacaoId: r.avaliacao_id, estudanteId: r.estudante_id, situacao: r.situacao, nota: r.nota }));
  const aulas = d.aulas.map((a) => ({ id: a.id, data: a.data, quantidade: a.quantidade }));
  const pres = d.presencas.map((p) => ({ aulaId: p.aula_id, estudanteId: p.estudante_id, status: p.status }));
  const ref = turma.media_referencia;
  return (
    <>
      <div className="cabeca">
        <div><h1>Boletim: {e.rotulo}</h1><p className="mudo">{turma.nome} · {turma.disciplina} · {turma.serie} · {turma.ano_letivo}</p></div>
        <div className="acoes nao-imprimir"><button className="botao sec" onClick={() => window.print()}><Printer size={16} aria-hidden />Imprimir</button>
          <Link className="botao sec" to={`/t/${turma.id}/estudantes`}>Voltar</Link></div>
      </div>
      {periodos.map((p) => {
        const avs = calc.filter((a) => a.periodo === p.id);
        const aulasP = aulas.filter((a) => a.data >= p.inicio && a.data <= p.fim);
        const m = mediaIndividual(avs, rs, e.id);
        const f = frequenciaEstudante(aulasP, pres, e.id, turma.justificadas_abonam);
        if (!avs.length && !f.aulas) return null;
        return (
          <section key={p.id} className="bloco" style={{ marginBottom: '1rem' }}>
            <h2>{p.nome} <span className="pequeno mudo">({dataBR(p.inicio)} a {dataBR(p.fim)})</span></h2>
            <div className="indicadores">
              <div className="indicador"><div className="rot">Média</div><div className="valor" style={{ color: m.media != null && m.media < ref - 1e-9 ? 'var(--atencao)' : undefined }}>{formatarNumero(m.media, 1)}</div>
                <div className="den">{m.parcial ? `parcial: ${m.avaliadas} de ${m.previstas} avaliações` : `${m.avaliadas} avaliação(ões)`}</div></div>
              <div className="indicador"><div className="rot">Frequência</div><div className={`valor${f.percentual != null && f.percentual < turma.frequencia_minima - 1e-9 ? ' abaixo-minimo' : ''}`}><Pct valor={f.percentual} /></div>
                <div className="den">{f.faltas} falta(s){f.justificadas ? `, ${f.justificadas} justificada(s)` : ''} em {f.aulas} aula(s)</div></div>
            </div>
            {avs.length > 0 && (
              <div className="tabela-rolagem">
                <table>
                  <thead><tr><th>Avaliação</th><th>Data</th><th className="num">Peso</th><th className="num">Nota</th><th className="num">Escala 0–10</th><th>Situação</th></tr></thead>
                  <tbody>{avs.map((a) => {
                    const r = rs.find((x) => x.avaliacaoId === a.id && x.estudanteId === e.id);
                    return (
                      <tr key={a.id} style={a.anulada ? { opacity: 0.55, textDecoration: 'line-through' } : undefined}>
                        <td>{a.titulo}{a.anulada && ' (anulada)'}</td><td>{dataBR(a.data)}</td><td className="num">{formatarNumero(a.peso, 1)}</td>
                        <td className="num">{r?.situacao === 'confirmado' ? `${formatarNumero(r.nota, 1)} / ${formatarNumero(a.notaMaxima, 1)}` : '—'}</td>
                        <td className="num">{formatarNumero(notaNormalizada(a, r), 1)}</td>
                        <td><EtiquetaSituacao situacao={r?.situacao ?? 'pendente'} /></td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
