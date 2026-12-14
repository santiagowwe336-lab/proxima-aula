import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { alterarNome, criarDemonstracao, excluirConta, exportarDados, listarTurmas, meuPerfil } from '@/dados/api';
import { useSessao } from '@/sessao';
import { Barra } from '@/componentes/Barra';
import { Aviso } from '@/componentes/Ui';
import { baixarArquivo, useAcao, useDados } from '@/componentes/usar';
import { Download, Save } from '@/componentes/Icones';

export function Conta() {
  const { sessao, ambiente, setAmbiente } = useSessao();
  const navegar = useNavigate();
  const perfil = useDados(() => meuPerfil(), []);
  const turmas = useDados(() => listarTurmas(ambiente), [ambiente]);
  const [nome, setNome] = useState<string | null>(null);
  const [conf, setConf] = useState('');
  const acao = useAcao();
  return (
    <>
      <Barra turmas={turmas.dados ?? []} />
      <main className="pagina" style={{ maxWidth: 960 }}>
        <h1>Conta</h1>
        <p className="mudo">{sessao?.user.email}</p>
        {acao.msg && <Aviso tipo={acao.msg.tipo}>{acao.msg.texto}</Aviso>}
        <div className="grade grade-2">
          <section className="bloco">
            <h2>Seu nome</h2>
            <label className="campo"><span>Nome</span><input value={nome ?? perfil.dados?.nome ?? ''} onChange={(e) => setNome(e.target.value)} /></label>
            <button className="botao sec" disabled={acao.ocupado || nome == null} onClick={() => acao.executar(() => alterarNome(nome ?? ''), 'Nome atualizado.')}><Save size={16} aria-hidden />Salvar</button>
          </section>
          <section className="bloco">
            <h2>Demonstração</h2>
            <p>Os dados fictícios ficam num ambiente separado das suas turmas reais.</p>
            {ambiente === 'real' ? (
              <button className="botao sec" disabled={acao.ocupado} onClick={async () => { const id = await acao.executar(() => criarDemonstracao()); if (id) { setAmbiente('demo'); navegar(`/t/${id}/painel`); } }}>Explorar dados fictícios</button>
            ) : <button className="botao sec" onClick={() => { setAmbiente('real'); navegar('/'); }}>Voltar às minhas turmas</button>}
          </section>
          <section className="bloco">
            <h2>Seus dados</h2>
            <p>Baixe uma cópia completa (turmas, estudantes, aulas, chamadas e notas) em JSON.</p>
            <button className="botao sec" disabled={acao.ocupado} onClick={() => acao.executar(async () => {
              const d = await exportarDados();
              baixarArquivo('proxima-aula-meus-dados.json', JSON.stringify(d, null, 2), 'application/json');
            }, 'Exportação baixada.')}><Download size={16} aria-hidden />Exportar meus dados</button>
          </section>
          <section className="bloco">
            <h2>Excluir conta</h2>
            <p>Apaga definitivamente sua conta e todos os dados. Exporte antes se quiser guardar uma cópia.</p>
            <label className="campo"><span>Digite EXCLUIR para confirmar</span><input value={conf} onChange={(e) => setConf(e.target.value)} /></label>
            <button className="botao perigo" disabled={conf.trim().toUpperCase() !== 'EXCLUIR' || acao.ocupado} onClick={async () => {
              const ok = await acao.executar(async () => { await excluirConta(); return true; });
              if (ok) navegar('/entrar');
            }}>Excluir minha conta e todos os dados</button>
          </section>
        </div>
      </main>
    </>
  );
}
