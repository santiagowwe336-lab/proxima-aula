import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ProvedorSessao, useSessao } from './sessao';
import { configurado } from './dados/cliente';
import { Aviso, Carregando } from './componentes/Ui';
import { Entrar, Cadastrar } from './telas/Entrada';
import { Inicio } from './telas/Inicio';
import { Turmas, NovaTurma } from './telas/Turmas';
import { LayoutTurma } from './telas/LayoutTurma';
import { Painel } from './telas/Painel';
import { Frequencia, PaginaAulaRota } from './telas/Frequencia';
import { Notas, NovaAvaliacao, PaginaAvaliacaoRota } from './telas/Notas';
import { Estudantes, Boletim } from './telas/Estudantes';
import { Conta } from './telas/Conta';

function Protegido({ children }: { children: React.ReactNode }) {
  const { sessao, pronto } = useSessao();
  const local = useLocation();
  if (!pronto) return <main className="pagina"><Carregando /></main>;
  if (!sessao) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;
  return <>{children}</>;
}

function Rotas() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/cadastrar" element={<Cadastrar />} />
      <Route path="/" element={<Protegido><Inicio /></Protegido>} />
      <Route path="/turmas" element={<Protegido><Turmas /></Protegido>} />
      <Route path="/turmas/nova" element={<Protegido><NovaTurma /></Protegido>} />
      <Route path="/conta" element={<Protegido><Conta /></Protegido>} />
      <Route path="/t/:turmaId" element={<Protegido><LayoutTurma /></Protegido>}>
        <Route index element={<Navigate to="painel" replace />} />
        <Route path="painel" element={<Painel />} />
        <Route path="frequencia" element={<Frequencia />} />
        <Route path="frequencia/nova" element={<PaginaAulaRota />} />
        <Route path="frequencia/:aulaId" element={<PaginaAulaRota />} />
        <Route path="notas" element={<Notas />} />
        <Route path="notas/nova" element={<NovaAvaliacao />} />
        <Route path="notas/:avaliacaoId" element={<PaginaAvaliacaoRota />} />
        <Route path="estudantes" element={<Estudantes />} />
        <Route path="estudantes/:estudanteId" element={<Boletim />} />
      </Route>
      <Route path="*" element={<main className="entrada"><h1>Página não encontrada</h1><a className="botao" href="#/">Ir para o início</a></main>} />
    </Routes>
  );
}

export function App() {
  if (!configurado)
    return (
      <main className="entrada">
        <h1>Próxima Aula</h1>
        <Aviso tipo="erro" titulo="Configuração ausente.">Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY antes de gerar o site (veja o README).</Aviso>
      </main>
    );
  return <ProvedorSessao><Rotas /></ProvedorSessao>;
}
