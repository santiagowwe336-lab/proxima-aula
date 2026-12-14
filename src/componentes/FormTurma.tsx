import { useState } from 'react';
import type { DadosTurma } from '@/dados/api';
import { Aviso } from './Ui';
import { Save } from './Icones';

const SERIES = ['6º ano do Ensino Fundamental', '7º ano do Ensino Fundamental', '8º ano do Ensino Fundamental', '9º ano do Ensino Fundamental',
  '1º ano do Ensino Médio', '2º ano do Ensino Médio', '3º ano do Ensino Médio', 'EJA'];

export const turmaVazia = (): DadosTurma => ({
  escola: '', disciplina: '', serie: '', nome: '', turno: 'manha', ano_letivo: new Date().getFullYear(), calendario: 'bimestre',
  media_referencia: 6, frequencia_minima: 75, justificadas_abonam: false,
});

const dec = (s: string) => Number(s.replace(',', '.'));

export function FormTurma({ inicial, editar, aoSalvar, ocupado, msg }: {
  inicial: DadosTurma; editar?: boolean; aoSalvar: (d: DadosTurma) => void; ocupado: boolean; msg: { tipo: 'ok' | 'erro' | 'atencao' | 'info'; texto: string } | null;
}) {
  const [d, setD] = useState({ ...inicial, media: String(inicial.media_referencia).replace('.', ','), freq: String(inicial.frequencia_minima).replace('.', ',') });
  const [erro, setErro] = useState<string | null>(null);
  const set = (k: string, v: unknown) => setD({ ...d, [k]: v });
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const media = dec(d.media), freq = dec(d.freq);
    if (!d.disciplina.trim() || !d.serie.trim() || !d.nome.trim()) return setErro('Preencha disciplina, série e turma.');
    if (!(media >= 0 && media <= 10)) return setErro('A média de referência deve estar entre 0 e 10.');
    if (!(freq >= 0 && freq <= 100)) return setErro('A frequência mínima deve estar entre 0% e 100%.');
    setErro(null);
    const { media: _m, freq: _f, ...resto } = d;
    aoSalvar({ ...resto, media_referencia: media, frequencia_minima: freq });
  };
  return (
    <form className="bloco" onSubmit={enviar}>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <div className="linha-campos">
        <label className="campo"><span>Disciplina</span><input value={d.disciplina} onChange={(e) => set('disciplina', e.target.value)} placeholder="Física" required /></label>
        <label className="campo"><span>Ano / série</span><input list="series" value={d.serie} onChange={(e) => set('serie', e.target.value)} placeholder="1º ano do Ensino Médio" required />
          <datalist id="series">{SERIES.map((s) => <option key={s} value={s} />)}</datalist></label>
        <label className="campo"><span>Turma</span><input value={d.nome} onChange={(e) => set('nome', e.target.value)} placeholder="1º A" required /></label>
        <label className="campo"><span>Turno</span>
          <select value={d.turno} onChange={(e) => set('turno', e.target.value)}><option value="manha">Manhã</option><option value="tarde">Tarde</option><option value="noite">Noite</option><option value="integral">Integral</option></select></label>
      </div>
      <div className="linha-campos">
        <label className="campo"><span>Escola (opcional)</span><input value={d.escola} onChange={(e) => set('escola', e.target.value)} /></label>
        <label className="campo"><span>Ano letivo</span><input type="number" min={2000} max={2100} value={d.ano_letivo} onChange={(e) => set('ano_letivo', Number(e.target.value))} required /></label>
        <label className="campo"><span>Calendário</span>
          <select value={d.calendario} disabled={editar} onChange={(e) => set('calendario', e.target.value)}><option value="bimestre">Bimestres</option><option value="trimestre">Trimestres</option><option value="semestre">Semestres</option></select>
          <small>{editar ? 'Ajuste as datas na seção Calendário.' : 'As datas podem ser ajustadas depois.'}</small></label>
      </div>
      <div className="linha-campos">
        <label className="campo"><span>Média de referência (0 a 10)</span><input inputMode="decimal" value={d.media} onChange={(e) => set('media', e.target.value)} required /><small>Para destacar quem está abaixo.</small></label>
        <label className="campo"><span>Frequência mínima (%)</span><input inputMode="decimal" value={d.freq} onChange={(e) => set('freq', e.target.value)} required /><small>A LDB exige 75% para aprovação.</small></label>
      </div>
      <label className="chip" style={{ marginBottom: '1rem' }}><input type="checkbox" checked={d.justificadas_abonam} onChange={(e) => set('justificadas_abonam', e.target.checked)} />Faltas justificadas não contam na frequência</label>
      <div><button className="botao" disabled={ocupado}><Save size={16} aria-hidden />{ocupado ? 'Salvando…' : editar ? 'Salvar alterações' : 'Criar turma'}</button></div>
    </form>
  );
}
