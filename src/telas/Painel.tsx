import { Link } from 'react-router-dom';
import { listarAulas, listarAvaliacoes, listarEstudantes } from '@/dados/api';
import { distribuicao, evolucao, mediaIndividual, resumoGeral } from '@/dominio/notas';
import { resumoFrequencia } from '@/dominio/frequencia';
import { formatarNumero } from '@/dominio/numeros';
import { GraficoDistribuicao, GraficoEvolucao } from '@/componentes/Graficos';
import { Carregando, Falha, Pct, Vazio } from '@/componentes/Ui';
import { useDados } from '@/componentes/usar';
import { AlertTriangle, CalendarCheck, CheckCircle2, ClipboardCheck } from '@/componentes/Icones';
import { useTurma } from './LayoutTurma';

export function Painel() {
  const { turma, periodo } = useTurma();
  const dados = useDados(async () => {
    const [est, av, au] = await Promise.all([listarEstudantes(turma.id, true), listarAvaliacoes(turma.id, periodo?.id), listarAulas(turma.id, periodo?.inicio, periodo?.fim)]);
    return { est, ...av, ...au };
  }, [turma.id, periodo?.id]);
  if (dados.carregando) return <Carregando />;
  if (dados.erro || !dados.dados) return <Falha mensagem={dados.erro ?? ''} tentar={dados.recarregar} />;
  const { est, avaliacoes, resultados, aulas, presencas } = dados.dados;
  if (!est.length)
    return <Vazio titulo="Painel sem dados ainda" acao={<Link className="botao" to={`/t/${turma.id}/estudantes`}>Adicionar estudantes</Link>}>Adicione os estudantes; depois registre a chamada e lance as notas para ver o resumo da turma.</Vazio>;

  const ids = est.map((e) => e.id);
  const calc = avaliacoes.map((a) => ({ id: a.id, titulo: a.titulo, data: a.data, peso: a.peso, notaMaxima: a.nota_maxima, anulada: a.anulada }));
  const rs = resultados.map((r) => ({ avaliacaoId: r.avaliacao_id, estudanteId: r.estudante_id, situacao: r.situacao, nota: r.nota }));
  const ref = turma.media_referencia;
  const g = resumoGeral(calc, rs, ids, ref);
  const f = resumoFrequencia(aulas.map((a) => ({ id: a.id, data: a.data, quantidade: a.quantidade })),
    presencas.map((p) => ({ aulaId: p.aula_id, estudanteId: p.estudante_id, status: p.status })), ids, turma.justificadas_abonam, turma.frequencia_minima);
  const comFreq = [...f.porEstudante.values()].filter((x) => x.percentual != null).length;

  const atencao = est
    .map((e) => {
      const m = mediaIndividual(calc, rs, e.id);
      const fr = f.porEstudante.get(e.id)!;
      const motivos: string[] = [];
      if (m.media != null && m.media < ref - 1e-9) motivos.push(`média ${formatarNumero(m.media, 1)}${m.parcial ? ' (parcial)' : ''}`);
      if (fr.percentual != null && fr.percentual < turma.frequencia_minima - 1e-9) motivos.push(`frequência ${fr.percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% (${fr.faltas} faltas)`);
      return { e, motivos };
    })
    .filter((x) => x.motivos.length);

  return (
    <>
      <div className="cabeca">
        <div><h1>Painel</h1><p className="mudo">{periodo?.nome} · {turma.nome} · {turma.disciplina}. Números sempre com seus denominadores.</p></div>
        <div className="acoes">
          <Link className="botao" to={`/t/${turma.id}/frequencia/nova`}><CalendarCheck size={16} aria-hidden />Fazer chamada</Link>
          <Link className="botao sec" to={`/t/${turma.id}/notas`}><ClipboardCheck size={16} aria-hidden />Lançar notas</Link>
        </div>
      </div>

      <div className="indicadores">
        <div className="indicador"><div className="rot">Média da turma</div><div className="valor">{formatarNumero(g.media, 2)}</div><div className="den">sobre {g.confirmados} nota(s) lançada(s), escala 0 a 10</div></div>
        <div className="indicador"><div className="rot">Na referência ou acima</div><div className="valor">{g.acimaReferencia}<span className="den"> de {g.confirmados}</span></div><div className="den">nota ≥ {formatarNumero(ref, 1)}</div></div>
        <div className="indicador"><div className="rot">Frequência média</div><div className="valor"><Pct valor={f.media} /></div><div className="den">{comFreq} estudante(s), {f.horasAula} aula(s) com chamada</div></div>
        <div className="indicador"><div className="rot">Abaixo de {turma.frequencia_minima.toLocaleString('pt-BR')}%</div><div className="valor">{f.abaixo.length}<span className="den"> de {comFreq}</span></div><div className="den">frequência mínima</div></div>
        <div className="indicador"><div className="rot">Notas pendentes</div><div className="valor">{g.pendentes}<span className="den"> de {g.esperados}</span></div><div className="den">{g.avaliacoes} avaliação(ões) × {est.length} estudantes</div></div>
      </div>
      {f.semChamada > 0 && <p className="pequeno" style={{ color: 'var(--atencao)' }}><AlertTriangle size={13} aria-hidden /> {f.semChamada} aula(s) do período sem chamada registrada.</p>}

      <section className="bloco bloco-destaque">
        <h2>Quem precisa de atenção</h2>
        {atencao.length === 0 ? (
          <p><CheckCircle2 size={16} aria-hidden style={{ color: 'var(--ok)', verticalAlign: '-3px' }} /> Ninguém abaixo da média de referência ({formatarNumero(ref, 1)}) nem da frequência mínima ({turma.frequencia_minima.toLocaleString('pt-BR')}%) neste período.</p>
        ) : (
          <>
            <p className="mudo">Em ordem alfabética. Médias parciais podem mudar quando as notas pendentes forem lançadas.</p>
            <ul style={{ paddingLeft: '1.1rem' }}>
              {atencao.map(({ e, motivos }) => (
                <li key={e.id} style={{ marginBottom: '0.3rem' }}><Link to={`/t/${turma.id}/estudantes/${e.id}`}><strong>{e.rotulo}</strong></Link>: {motivos.join('; ')}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div className="grade grade-2 secao">
        <section className="bloco"><h2>Evolução das médias</h2><GraficoEvolucao pontos={evolucao(calc, rs, ids, ref)} referencia={ref} /></section>
        <section className="bloco"><h2>Distribuição das notas</h2><GraficoDistribuicao faixas={distribuicao(g.notas)} /></section>
      </div>
      <p className="pequeno mudo secao">O painel mostra a turma em conjunto: não há rankings de estudantes.</p>
    </>
  );
}
