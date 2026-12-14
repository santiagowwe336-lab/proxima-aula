import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { cadastrar, entrar } from '@/dados/api';
import { useSessao } from '@/sessao';
import { Aviso } from '@/componentes/Ui';
import { useAcao } from '@/componentes/usar';

function Formulario({ modo }: { modo: 'entrar' | 'cadastrar' }) {
  const navegar = useNavigate();
  const { ocupado, msg, executar, setMsg } = useAcao();
  const [d, setD] = useState({ nome: '', email: '', senha: '', convite: '' });
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modo === 'entrar') {
      const ok = await executar(async () => { await entrar(d.email, d.senha); return true; });
      if (ok) navegar('/');
    } else {
      const r = await executar(() => cadastrar(d));
      if (r?.precisaConfirmar) setMsg({ tipo: 'info', texto: 'Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.' });
      else if (r) navegar('/');
    }
  };
  return (
    <form className="bloco" onSubmit={enviar}>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      {modo === 'cadastrar' && <label className="campo"><span>Seu nome</span><input value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} autoComplete="name" required /></label>}
      <label className="campo"><span>E-mail</span><input type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} autoComplete="email" required /></label>
      <label className="campo"><span>Senha</span>
        <input type="password" minLength={modo === 'cadastrar' ? 8 : undefined} value={d.senha} onChange={(e) => setD({ ...d, senha: e.target.value })} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} required />
        {modo === 'cadastrar' && <small>Pelo menos 8 caracteres.</small>}
      </label>
      {modo === 'cadastrar' && <label className="campo"><span>Código de convite</span><input value={d.convite} onChange={(e) => setD({ ...d, convite: e.target.value })} autoComplete="off" /><small>Recebido de quem administra o piloto.</small></label>}
      <button className="botao" disabled={ocupado} style={{ width: '100%' }}>{ocupado ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
    </form>
  );
}

export function Entrar() {
  const { sessao, pronto } = useSessao();
  if (pronto && sessao) return <Navigate to="/" replace />;
  return (
    <main className="entrada">
      <h1>Próxima Aula</h1>
      <p className="mudo">Turmas, frequência e notas num só lugar, para você planejar a próxima aula.</p>
      <Formulario modo="entrar" />
      <p style={{ marginTop: '1rem' }}>Ainda não tem conta? <Link to="/cadastrar">Criar conta</Link></p>
    </main>
  );
}

export function Cadastrar() {
  const { sessao, pronto } = useSessao();
  if (pronto && sessao) return <Navigate to="/" replace />;
  return (
    <main className="entrada">
      <h1>Criar conta</h1>
      <p className="mudo">Para professores. Estudantes não precisam de conta.</p>
      <Formulario modo="cadastrar" />
      <p style={{ marginTop: '1rem' }}>Já tem conta? <Link to="/entrar">Entrar</Link></p>
    </main>
  );
}
