import { Link, Navigate, useNavigate } from 'react-router-dom';
import { criarDemonstracao, listarTurmas } from '@/dados/api';
import { ultimaTurma, useSessao } from '@/sessao';
import { Barra } from '@/componentes/Barra';
import { Aviso, Carregando, Falha } from '@/componentes/Ui';
import { useAcao, useDados } from '@/componentes/usar';
import { BookOpen, Plus } from '@/componentes/Icones';

export function Inicio() {
  const { ambiente, setAmbiente } = useSessao();
  const navegar = useNavigate();
  const turmas = useDados(() => listarTurmas(ambiente), [ambiente]);
  const demo = useAcao();
  if (turmas.carregando) return <><Barra turmas={[]} /><main className="pagina"><Carregando /></main></>;
  if (turmas.erro) return <><Barra turmas={[]} /><main className="pagina"><Falha mensagem={turmas.erro} tentar={turmas.recarregar} /></main></>;
  const lista = turmas.dados ?? [];
  if (lista.length) {
    const alvo = lista.find((t) => t.id === ultimaTurma()) ?? lista[0];
    return <Navigate to={`/t/${alvo.id}/painel`} replace />;
  }
  return (
    <>
      <Barra turmas={[]} />
      <main className="pagina">
        <h1>Vamos começar</h1>
        <p className="mudo">Crie sua turma para registrar a chamada, lançar notas e acompanhar quem precisa de atenção. Se preferir, explore antes uma turma fictícia já preenchida.</p>
        {demo.msg && <Aviso tipo={demo.msg.tipo}>{demo.msg.texto}</Aviso>}
        <div className="boas-vindas">
          <section className="bloco bloco-destaque">
            <h2>Criar minha turma</h2>
            <p>Informe disciplina, série e calendário. Depois cole a lista de estudantes ou importe um CSV.</p>
            <Link to="/turmas/nova" className="botao"><Plus size={18} aria-hidden />Criar minha turma</Link>
          </section>
          <section className="bloco">
            <h2>Explorar dados fictícios</h2>
            <p>Uma turma com aulas, chamadas e notas lançadas. Fica num ambiente separado e pode ser apagada quando quiser.</p>
            <button className="botao sec" disabled={demo.ocupado} onClick={async () => {
              const id = await demo.executar(() => criarDemonstracao());
              if (id) { setAmbiente('demo'); navegar(`/t/${id}/painel`); }
            }}><BookOpen size={18} aria-hidden />{demo.ocupado ? 'Preparando…' : 'Explorar dados fictícios'}</button>
          </section>
        </div>
      </main>
    </>
  );
}
