/** Gráficos em SVG (sem bibliotecas): uma série, marcas finas, rótulos diretos e tabela alternativa. */
import { formatarNumero } from '@/dominio/numeros';

const COR = '#2f6b4f';
const GRADE = '#e3e9e5';

export function GraficoEvolucao({ pontos, referencia }: { pontos: { titulo: string; data: string; media: number | null; n: number }[]; referencia: number }) {
  const validos = pontos.filter((p) => p.media != null);
  if (validos.length === 0) return <p className="mudo">Sem notas confirmadas neste período.</p>;
  const W = 560, H = 220, m = { e: 34, d: 16, t: 18, b: 44 };
  const ini = m.e + 60, fim = W - m.d - 60; // folga para os rótulos das pontas
  const x = (i: number) => (pontos.length === 1 ? (ini + fim) / 2 : ini + (i * (fim - ini)) / (pontos.length - 1));
  const y = (v: number) => m.t + (1 - v / 10) * (H - m.t - m.b);
  const linha = pontos.map((p, i) => (p.media == null ? null : `${x(i)},${y(p.media)}`)).filter(Boolean).join(' ');
  return (
    <figure className="grafico" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Média por avaliação: ${validos.map((p) => `${p.titulo} ${formatarNumero(p.media, 1)}`).join('; ')}`}>
        {[0, 2, 4, 6, 8, 10].map((v) => (
          <g key={v}><line x1={m.e} x2={W - m.d} y1={y(v)} y2={y(v)} stroke={GRADE} /><text x={m.e - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>
        ))}
        <line x1={m.e} x2={W - m.d} y1={y(referencia)} y2={y(referencia)} stroke="#1a2420" strokeDasharray="5 4" strokeWidth={1.5} />
        <text x={m.e + 4} y={y(referencia) - 5} textAnchor="start">referência {formatarNumero(referencia, 1)}</text>
        <polyline points={linha} fill="none" stroke={COR} strokeWidth={2} />
        {pontos.map((p, i) => p.media != null && (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.media)} r={5} fill={COR} stroke="#fff" strokeWidth={2}><title>{`${p.titulo}: média ${formatarNumero(p.media, 2)} (${p.n} notas)`}</title></circle>
            <text className="rot-valor" x={x(i)} y={y(p.media) - 10} textAnchor="middle">{formatarNumero(p.media, 1)}</text>
            <text x={x(i)} y={H - m.b + 16} textAnchor="middle">{p.titulo.length > 22 ? p.titulo.slice(0, 21) + '…' : p.titulo}</text>
            <text x={x(i)} y={H - m.b + 31} textAnchor="middle">n = {p.n}</text>
          </g>
        ))}
      </svg>
      <details className="tabela-dados"><summary>Ver tabela</summary>
        <table><thead><tr><th>Avaliação</th><th>Data</th><th className="num">Média</th><th className="num">Notas</th></tr></thead>
          <tbody>{pontos.map((p, i) => <tr key={i}><td>{p.titulo}</td><td>{p.data.split('-').reverse().join('/')}</td><td className="num">{formatarNumero(p.media, 2)}</td><td className="num">{p.n}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

export function GraficoDistribuicao({ faixas }: { faixas: { rotulo: string; quantidade: number }[] }) {
  const total = faixas.reduce((s, f) => s + f.quantidade, 0);
  if (!total) return <p className="mudo">Sem notas confirmadas neste filtro.</p>;
  const W = 560, H = 200, m = { e: 30, d: 10, t: 22, b: 28 };
  const max = Math.max(...faixas.map((f) => f.quantidade));
  const bw = (W - m.e - m.d) / faixas.length;
  const y = (v: number) => m.t + (1 - v / max) * (H - m.t - m.b);
  return (
    <figure className="grafico" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Distribuição das notas: ${faixas.map((f) => `${f.rotulo}: ${f.quantidade}`).join('; ')}`}>
        <line x1={m.e} x2={W - m.d} y1={H - m.b} y2={H - m.b} stroke="#b9c6be" />
        {faixas.map((f, i) => {
          const h = H - m.b - y(f.quantidade);
          const x0 = m.e + i * bw + 2;
          return (
            <g key={f.rotulo}>
              {f.quantidade > 0 && <path d={`M${x0},${H - m.b} v${-(h - 4)} q0,-4 4,-4 h${bw - 12} q4,0 4,4 v${h - 4} z`} fill={COR}><title>{`${f.rotulo}: ${f.quantidade} nota(s)`}</title></path>}
              <text className="rot-valor" x={x0 + (bw - 4) / 2} y={y(f.quantidade) - 6} textAnchor="middle">{f.quantidade}</text>
              <text x={x0 + (bw - 4) / 2} y={H - m.b + 17} textAnchor="middle">{f.rotulo}</text>
            </g>
          );
        })}
      </svg>
      <p className="pequeno mudo" style={{ margin: 0 }}>{total} nota(s) confirmada(s), escala de 0 a 10. Sem identificação de estudantes.</p>
    </figure>
  );
}
