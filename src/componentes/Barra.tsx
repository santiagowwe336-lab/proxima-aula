import { Link, NavLink, useNavigate } from 'react-router-dom';
import type { Turma } from '@/dados/api';
import { apagarDemonstracao, sair } from '@/dados/api';
import type { Periodo } from '@/dominio/periodos';
import { useSessao } from '@/sessao';
import { BarChart3, CalendarCheck, ClipboardCheck, GraduationCap, LogOut, Plus, Settings, Users } from './Icones';

const ABAS = [
  { seg: 'painel', rot: 'Painel', Ico: BarChart3 },
  { seg: 'frequencia', rot: 'Frequência', Ico: CalendarCheck },
  { seg: 'notas', rot: 'Notas', Ico: ClipboardCheck },
  { seg: 'estudantes', rot: 'Estudantes', Ico: Users },
];
const fmt = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

interface Props {
  turmas: (Turma & { estudantes?: number })[];
  turma?: Turma;
  periodos?: Periodo[];
  periodoId?: string | null;
  aoTrocarPeriodo?: (id: string) => void;
}

export function Barra({ turmas, turma, periodos, periodoId, aoTrocarPeriodo }: Props) {
  const { ambiente, setAmbiente } = useSessao();
  const navegar = useNavigate();
  const fecharMenu = (e: React.MouseEvent) => (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
  return (
    <header>
      {ambiente === 'demo' && (
        <div className="faixa-demo" role="note">
          <span>Demonstração com dados fictícios. Nada aqui altera suas turmas reais.</span>
          <button className="botao peq sec" onClick={() => { setAmbiente('real'); navegar('/'); }}>Voltar às minhas turmas</button>
          <button className="botao peq perigo" onClick={async () => { await apagarDemonstracao(); setAmbiente('real'); navegar('/'); }}>Apagar demonstração</button>
        </div>
      )}
      <div className="barra">
        <div className="barra-topo">
          <Link to="/" className="marca"><GraduationCap size={22} aria-hidden /><span>Próxima Aula</span></Link>
          {turmas.length > 0 && (
            <details className="seletor-turma">
              <summary aria-label="Trocar de turma">
                {turma ? (
                  <><span className="nome">{turma.nome} · {turma.disciplina}</span><span className="desc">{turma.serie}{turma.escola ? `, ${turma.escola}` : ''}</span></>
                ) : <span className="nome">Escolha uma turma</span>}
              </summary>
              <nav className="menu" aria-label="Turmas">
                {turmas.map((t) => (
                  <Link key={t.id} to={`/t/${t.id}/painel`} onClick={fecharMenu} aria-current={t.id === turma?.id ? 'true' : undefined}>
                    <span style={{ flex: 1 }}><strong>{t.nome} · {t.disciplina}</strong><br /><span className="pequeno mudo">{t.serie}{t.estudantes != null ? ` · ${t.estudantes} estudantes` : ''}</span></span>
                  </Link>
                ))}
                <hr />
                <Link to="/turmas" onClick={fecharMenu}><Settings size={16} aria-hidden />Gerenciar turmas</Link>
                <Link to="/turmas/nova" onClick={fecharMenu}><Plus size={16} aria-hidden />Nova turma</Link>
              </nav>
            </details>
          )}
          {turma && periodos && periodos.length > 0 && (
            <label className="seletor-periodo">
              <span>Período</span>
              <select value={periodoId ?? ''} onChange={(e) => aoTrocarPeriodo?.(e.target.value)}>
                {periodos.map((p) => <option key={p.id} value={p.id}>{p.nome} ({fmt(p.inicio)} a {fmt(p.fim)})</option>)}
              </select>
            </label>
          )}
          <div className="barra-dir">
            <Link to="/conta">Conta</Link>
            <button className="botao peq sec" style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.4)' }}
              onClick={async () => { await sair(); navegar('/entrar'); }}><LogOut size={14} aria-hidden />Sair</button>
          </div>
        </div>
        {turma && (
          <nav className="abas" aria-label="Área de trabalho">
            {ABAS.map(({ seg, rot, Ico }) => (
              <NavLink key={seg} to={`/t/${turma.id}/${seg}`} className={({ isActive }) => (isActive ? 'ativa' : '')}>
                <Ico size={16} aria-hidden />{rot}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
