import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { excluirAula, listarAulas, listarEstudantes, obterAula, salvarAula, salvarChamada } from '@/dados/api';
import { resumoFrequencia, type StatusPresenca } from '@/dominio/frequencia';
import { dataBR, hojeISO } from '@/dominio/periodos';
import { csvPtBR } from '@/dominio/csv';
import { Alvo, Aviso, Carregando, Falha, Pct, Vazio } from '@/componentes/Ui';
import { baixarArquivo, useAcao, useDados } from '@/componentes/usar';
import { AlertTriangle, CheckCircle2, CircleDashed, Download, Plus, Save, Trash2 } from '@/componentes/Icones';
import { useTurma } from './LayoutTurma';

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSemana = (iso: string) => DIAS[new Date(iso + 'T12:00:00Z').getUTCDay()];

export function Frequencia() {
  const { turma, periodo } = useTurma();
  const dados = useDados(async () => {
    const [est, au] = await Promise.all([listarEstudantes(turma.id, true), listarAulas(turma.id, periodo?.inicio, periodo?.fim)]);
    return { est, ...au };
  }, [turma.id, periodo?.id]);
  if (dados.carregando) return <Carregando />;
  if (dados.erro || !dados.dados) return <Falha mensagem={dados.erro ?? ''} tentar={dados.recarregar} />;
  const { est, aulas, presencas } = dados.dados;
  const resumo = resumoFrequencia(
    aulas.map((a) => ({ id: a.id, data: a.data, quantidade: a.quantidade })),
    presencas.map((p) => ({ aulaId: p.aula_id, estudanteId: p.estudante_id, status: p.status })),
    est.map((e) => e.id), turma.justificadas_abonam, turma.frequencia_minima,
  );
  const exportar = () => {
    const linhas = [['Estudante', 'Código', 'Aulas registradas', 'Faltas', 'Faltas justificadas', 'Frequência (%)'],
      ...est.map((e) => { const f = resumo.porEstudante.get(e.id)!; return [e.nome ?? '', e.codigo ?? '', f.aulas, f.faltas, f.justificadas, f.percentual == null ? '' : f.percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })]; })];
    baixarArquivo(`frequencia-${turma.nome}-${periodo?.nome ?? 'ano'}.csv`.replace(/\s+/g, '-').toLowerCase(), csvPtBR(linhas), 'text/csv;charset=utf-8');
  };
  return (
    <>
      <div className="cabeca">
        <div><h1>Frequência</h1><p className="mudo">{periodo?.nome}: {aulas.length} registro(s) de aula, {resumo.horasAula} aula(s) com chamada. Frequência mínima: {turma.frequencia_minima.toLocaleString('pt-BR')}%.</p></div>
        <div className="acoes">
          <Alvo turma={turma} />
          {est.length > 0 && aulas.length > 0 && <button className="botao sec" onClick={exportar}><Download size={16} aria-hidden />Exportar CSV</button>}
          <Link className="botao" to={`/t/${turma.id}/frequencia/nova`}><Plus size={16} aria-hidden />Registrar aula</Link>
        </div>
      </div>
      {est.length === 0 && <Aviso tipo="info">A turma ainda não tem estudantes. <Link to={`/t/${turma.id}/estudantes`}>Adicione a lista</Link> para fazer a chamada.</Aviso>}
      {aulas.length === 0 ? (
        <Vazio titulo="Nenhuma aula registrada neste período" acao={<Link className="botao" to={`/t/${turma.id}/frequencia/nova`}>Registrar a primeira aula</Link>}>
          Registre a data, o conteúdo e a chamada. A frequência de cada estudante é calculada automaticamente.
        </Vazio>
      ) : (
        <div className="grade grade-2">
          <section className="bloco">
            <h2>Aulas</h2>
            {aulas.slice().reverse().map((a) => {
              const reg = presencas.filter((p) => p.aula_id === a.id);
              const faltas = reg.filter((p) => p.status === 'falta').length;
              return (
                <Link key={a.id} to={`/t/${turma.id}/frequencia/${a.id}`} className={`cartao-aula${a.data === hojeISO() ? ' hoje' : ''}`}>
                  <div className="dia"><span className="pequeno mudo">{diaSemana(a.data)}</span><b>{a.data.slice(8, 10)}</b><span className="pequeno">{a.data.slice(5, 7)}/{a.data.slice(2, 4)}</span></div>
                  <div><strong>{a.conteudo || 'Aula sem conteúdo registrado'}</strong><div className="pequeno mudo">{a.quantidade} aula(s) no dia</div></div>
                  <div>{reg.length ? <span className={`etiqueta ${faltas ? 'atencao' : 'ok'}`}><CheckCircle2 size={13} aria-hidden />{faltas} falta(s)</span>
                    : <span className="etiqueta neutra"><CircleDashed size={13} aria-hidden />Sem chamada</span>}</div>
                </Link>
              );
            })}
          </section>
          <section className="bloco">
            <h2>Frequência no período</h2>
            {resumo.semChamada > 0 && <Aviso tipo="atencao">{`${resumo.semChamada} aula(s) sem chamada não entram no cálculo.`}</Aviso>}
            <div className="tabela-rolagem">
              <table>
                <thead><tr><th>Estudante</th><th className="num">Aulas</th><th className="num">Faltas</th><th className="num">Frequência</th></tr></thead>
                <tbody>{est.map((e) => {
                  const f = resumo.porEstudante.get(e.id)!;
                  const abaixo = f.percentual != null && f.percentual < turma.frequencia_minima - 1e-9;
                  return (
                    <tr key={e.id}>
                      <td><Link to={`/t/${turma.id}/estudantes/${e.id}`}>{e.rotulo}</Link></td>
                      <td className="num">{f.aulas}</td>
                      <td className="num">{f.faltas}{f.justificadas ? <span className="pequeno mudo"> +{f.justificadas} just.</span> : ''}</td>
                      <td className="num">{abaixo ? <span className="abaixo-minimo"><AlertTriangle size={13} aria-hidden /> <Pct valor={f.percentual} /> abaixo do mínimo</span> : <Pct valor={f.percentual} />}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            <p className="pequeno mudo" style={{ marginTop: '0.5rem' }}>Conta horas-aula: um dia com 2 aulas vale 2. {turma.justificadas_abonam ? 'Faltas justificadas não contam.' : 'Faltas justificadas contam como falta (dá para mudar nas configurações da turma).'}</p>
          </section>
        </div>
      )}
    </>
  );
}

const ROTULO: Record<StatusPresenca, string> = { presente: 'Presente', falta: 'Falta', justificada: 'Justificada' };

/** Recria a tela ao trocar de aula (ou ir para uma nova), para não carregar dados da anterior. */
export function PaginaAulaRota() {
  const { aulaId } = useParams();
  return <PaginaAula key={aulaId ?? 'nova'} />;
}

function PaginaAula() {
  const { turma, periodo } = useTurma();
  const { aulaId } = useParams();
  const navegar = useNavigate();
  const recado = (useLocation().state as { msg?: string } | null)?.msg;
  const dados = useDados(async () => {
    const est = await listarEstudantes(turma.id, true);
    const aula = aulaId ? await obterAula(aulaId) : null;
    return { est, aula };
  }, [turma.id, aulaId]);
  const padraoData = periodo && (hojeISO() < periodo.inicio || hojeISO() > periodo.fim) ? periodo.inicio : hojeISO();
  const [f, setF] = useState({ data: padraoData, quantidade: 1, conteudo: '', observacoes: '' });
  const [chamada, setChamada] = useState<Record<string, StatusPresenca>>({});
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const acao = useAcao();

  useEffect(() => {
    const d = dados.dados;
    if (!d) return;
    if (d.aula) setF({ data: d.aula.aula.data, quantidade: d.aula.aula.quantidade, conteudo: d.aula.aula.conteudo, observacoes: d.aula.aula.observacoes });
    const mapa = new Map(d.aula?.presencas.map((p) => [p.estudante_id, p.status]) ?? []);
    setChamada(Object.fromEntries(d.est.map((e) => [e.id, mapa.get(e.id) ?? 'presente'])));
  }, [dados.dados]);

  const faltas = useMemo(() => Object.values(chamada).filter((s) => s !== 'presente').length, [chamada]);
  if (dados.carregando) return <Carregando />;
  if (dados.erro || !dados.dados) return <Falha mensagem={dados.erro ?? ''} tentar={dados.recarregar} />;
  const { est, aula } = dados.dados;
  const chamadaRegistrada = Boolean(aula?.presencas.length);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const texto = `Aula e chamada salvas: ${est.length - faltas} presente(s), ${faltas} ausência(s).`;
    const id = await acao.executar(async () => {
      const novoId = await salvarAula(turma.id, aulaId ?? null, f);
      if (est.length) await salvarChamada(novoId, est.map((x) => ({ estudante_id: x.id, status: chamada[x.id] ?? 'presente' })));
      return novoId;
    }, texto);
    if (id && !aulaId) navegar(`/t/${turma.id}/frequencia/${id}`, { replace: true, state: { msg: texto } });
    else if (id) dados.recarregar();
  };
  const tecla = (e: React.KeyboardEvent, id: string, i: number) => {
    const k = e.key.toLowerCase();
    const mapa: Record<string, StatusPresenca> = { p: 'presente', f: 'falta', j: 'justificada' };
    if (mapa[k]) { e.preventDefault(); setChamada({ ...chamada, [id]: mapa[k] }); (document.querySelectorAll<HTMLElement>('.chamada li')[i + 1])?.focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); (document.querySelectorAll<HTMLElement>('.chamada li')[i + 1])?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (document.querySelectorAll<HTMLElement>('.chamada li')[i - 1])?.focus(); }
  };

  return (
    <form onSubmit={salvar}>
      <div className="cabeca">
        <div><h1>{aulaId ? `Aula de ${dataBR(f.data)}` : 'Registrar aula'}</h1><p className="mudo">{aulaId ? (chamadaRegistrada ? 'Chamada registrada. Você pode corrigir e salvar de novo.' : 'Chamada ainda não registrada.') : 'Preencha a aula e a chamada; tudo é salvo junto.'}</p></div>
        <Alvo turma={turma} />
      </div>
      {acao.msg ? <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso> : recado && <Aviso tipo="ok">{recado}</Aviso>}
      <div className="layout-editor">
        <section className="bloco">
          <h2>Chamada ({est.length - faltas} presentes, {faltas} ausências)</h2>
          {est.length === 0 ? <p className="mudo">Adicione estudantes à turma para fazer a chamada. <Link to={`/t/${turma.id}/estudantes`}>Ir para Estudantes</Link></p> : (
            <>
              <div className="acoes" style={{ marginBottom: '0.5rem' }}>
                <button type="button" className="botao peq sec" onClick={() => setChamada(Object.fromEntries(est.map((e) => [e.id, 'presente'])))}>Marcar todos presentes</button>
                <span className="pequeno mudo">Teclado: P presente, F falta, J justificada; setas mudam de linha.</span>
              </div>
              <ul className="chamada">
                {est.map((e, i) => {
                  const s = chamada[e.id] ?? 'presente';
                  return (
                    <li key={e.id} className={s} tabIndex={0} onKeyDown={(ev) => tecla(ev, e.id, i)} aria-label={`${e.rotulo}: ${ROTULO[s]}`}>
                      <span>{e.rotulo}</span>
                      <span className="alternador" role="group" aria-label={`Presença de ${e.rotulo}`}>
                        {(['presente', 'falta', 'justificada'] as const).map((op) => (
                          <button type="button" key={op} className={op} aria-pressed={s === op} onClick={() => setChamada({ ...chamada, [e.id]: op })}>
                            {s === op && <CheckCircle2 size={13} aria-hidden />}{ROTULO[op]}
                          </button>
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
        <aside className="lateral grade">
          <section className="bloco">
            <h2>Aula</h2>
            <label className="campo"><span>Data</span><input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} required /></label>
            <label className="campo"><span>Número de aulas no dia</span><input type="number" min={1} max={10} value={f.quantidade} onChange={(e) => setF({ ...f, quantidade: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} /><small>Aulas geminadas contam 2 na frequência.</small></label>
            <label className="campo"><span>Conteúdo</span><textarea rows={3} value={f.conteudo} onChange={(e) => setF({ ...f, conteudo: e.target.value })} placeholder="O que foi trabalhado" /></label>
            <label className="campo"><span>Observações</span><textarea rows={2} value={f.observacoes} onChange={(e) => setF({ ...f, observacoes: e.target.value })} /></label>
            <button className="botao" style={{ width: '100%' }} disabled={acao.ocupado}><Save size={16} aria-hidden />{acao.ocupado ? 'Salvando…' : 'Salvar aula e chamada'}</button>
          </section>
          {aulaId && (confirmarExclusao ? (
            <div className="acoes"><span>Excluir esta aula e a chamada?</span>
              <button type="button" className="botao perigo peq" onClick={async () => { const ok = await acao.executar(async () => { await excluirAula(aulaId); return true; }); if (ok) navegar(`/t/${turma.id}/frequencia`); }}>Sim, excluir</button>
              <button type="button" className="botao sec peq" onClick={() => setConfirmarExclusao(false)}>Cancelar</button></div>
          ) : <button type="button" className="botao perigo peq" onClick={() => setConfirmarExclusao(true)}><Trash2 size={14} aria-hidden />Excluir aula</button>)}
          <Link to={`/t/${turma.id}/frequencia`} className="pequeno">Voltar à frequência</Link>
        </aside>
      </div>
    </form>
  );
}
