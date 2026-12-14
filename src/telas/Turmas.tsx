import { Link, useNavigate } from 'react-router-dom';
import { arquivarTurma, criarTurma, listarTurmas } from '@/dados/api';
import { periodosPadrao } from '@/dominio/periodos';
import { useSessao } from '@/sessao';
import { Barra } from '@/componentes/Barra';
import { FormTurma, turmaVazia } from '@/componentes/FormTurma';
import { Aviso, Carregando, Falha, Vazio } from '@/componentes/Ui';
import { useAcao, useDados } from '@/componentes/usar';
import { Plus } from '@/componentes/Icones';

const TURNO = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite', integral: 'Integral' };

export function Turmas() {
  const { ambiente } = useSessao();
  const dados = useDados(() => listarTurmas(ambiente, true), [ambiente]);
  const acao = useAcao();
  const todas = dados.dados ?? [];
  const ativas = todas.filter((t) => !t.arquivada_em);
  const arquivadas = todas.filter((t) => t.arquivada_em);
  const alternar = async (id: string, arq: boolean) => { await acao.executar(() => arquivarTurma(id, arq)); dados.recarregar(); };
  return (
    <>
      <Barra turmas={ativas} />
      <main className="pagina">
        <div className="cabeca"><div><h1>Turmas</h1><p className="mudo">{ativas.length} turma(s) ativa(s).</p></div>
          <Link className="botao" to="/turmas/nova"><Plus size={16} aria-hidden />Nova turma</Link></div>
        {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
        {dados.carregando ? <Carregando /> : dados.erro ? <Falha mensagem={dados.erro} tentar={dados.recarregar} /> : ativas.length === 0 ? (
          <Vazio titulo="Nenhuma turma ativa" acao={<Link className="botao" to="/turmas/nova">Criar minha turma</Link>}>Crie uma turma para começar.</Vazio>
        ) : (
          <div className="tabela-rolagem">
            <table>
              <thead><tr><th>Turma</th><th>Série</th><th>Turno</th><th className="num">Estudantes</th><th>Ano</th><th></th></tr></thead>
              <tbody>{ativas.map((t) => (
                <tr key={t.id}>
                  <td><Link to={`/t/${t.id}/painel`}><strong>{t.nome} · {t.disciplina}</strong></Link>{t.escola && <div className="pequeno mudo">{t.escola}</div>}</td>
                  <td>{t.serie}</td><td>{TURNO[t.turno]}</td><td className="num">{t.estudantes}</td><td>{t.ano_letivo}</td>
                  <td className="acoes"><Link className="botao peq sec" to={`/t/${t.id}/estudantes`}>Editar</Link>
                    <button className="botao peq sec" disabled={acao.ocupado} onClick={() => alternar(t.id, true)}>Arquivar</button></td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
        {arquivadas.length > 0 && (
          <section className="secao"><h2>Arquivadas</h2><p className="mudo">Ficam disponíveis para consulta e exportação.</p>
            <ul>{arquivadas.map((t) => (
              <li key={t.id} style={{ marginBottom: '0.4rem' }}><Link to={`/t/${t.id}/notas`}>{t.nome} · {t.disciplina} ({t.ano_letivo})</Link>{' '}
                <button className="botao peq sec" onClick={() => alternar(t.id, false)}>Reativar</button></li>))}</ul>
          </section>
        )}
      </main>
    </>
  );
}

export function NovaTurma() {
  const { ambiente } = useSessao();
  const navegar = useNavigate();
  const turmas = useDados(() => listarTurmas(ambiente), [ambiente]);
  const acao = useAcao();
  return (
    <>
      <Barra turmas={turmas.dados ?? []} />
      <main className="pagina" style={{ maxWidth: 900 }}>
        <h1>Nova turma</h1>
        <p className="mudo">Depois de criar, você adiciona os estudantes colando a lista ou importando um CSV.</p>
        <FormTurma inicial={turmaVazia()} ocupado={acao.ocupado} msg={acao.msg} aoSalvar={async (d) => {
          const id = await acao.executar(() => criarTurma({ ...d, ambiente }, periodosPadrao(d.calendario, d.ano_letivo)));
          if (id) navegar(`/t/${id}/estudantes?nova=1`);
        }} />
      </main>
    </>
  );
}
