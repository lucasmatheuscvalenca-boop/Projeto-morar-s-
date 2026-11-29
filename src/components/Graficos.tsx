// Gráficos simples em SVG (desenhados no servidor, sem biblioteca).
const k = (n: number) => (Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : Math.round(n).toLocaleString("pt-BR"));

/** Barras lado a lado por mês (ex.: ganhos × contas). Cada grupo pode ser um link. */
export function BarrasDuplas({ dados, legA, legB, rotulo }: { dados: { rotulo: string; a: number; b: number; href?: string }[]; legA: string; legB: string; rotulo: string }) {
  const W = 320, H = 150, topo = 16, base = 124;
  const max = Math.max(1, ...dados.flatMap((d) => [d.a, d.b]));
  const passo = W / Math.max(1, dados.length);
  const bw = Math.min(16, passo * 0.28);
  const y = (v: number) => base - (Math.max(0, v) / max) * (base - topo);
  return (
    <figure className="grafico" aria-label={rotulo}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rotulo}>
        <line x1="0" x2={W} y1={base} y2={base} className="g-eixo" />
        {dados.map((d, i) => {
          const cx = passo * i + passo / 2;
          const g = (
            <g key={i}>
              <title>{`${d.rotulo}: ${legA} ${k(d.a)}, ${legB} ${k(d.b)}`}</title>
              <rect x={cx - bw - 1.5} y={y(d.a)} width={bw} height={Math.max(1.5, base - y(d.a))} rx="3" className="g-a" />
              <rect x={cx + 1.5} y={y(d.b)} width={bw} height={Math.max(1.5, base - y(d.b))} rx="3" className="g-b" />
              <text x={cx} y={H - 8} className="g-rot">{d.rotulo}</text>
            </g>
          );
          return d.href ? <a key={i} href={d.href}>{g}</a> : g;
        })}
      </svg>
      <figcaption className="g-leg"><span><i className="g-a" />{legA}</span><span><i className="g-b" />{legB}</span></figcaption>
    </figure>
  );
}

/** Barras com valor positivo e negativo (ex.: quanto sobra por mês). */
export function BarrasSobra({ dados, rotulo }: { dados: { rotulo: string; v: number; href?: string }[]; rotulo: string }) {
  const W = 320, H = 150, topo = 18, fundo = 122;
  const max = Math.max(0, ...dados.map((d) => d.v));
  const min = Math.min(0, ...dados.map((d) => d.v));
  const esc = (fundo - topo) / Math.max(1, max - min);
  const zero = topo + max * esc;
  const passo = W / Math.max(1, dados.length);
  const bw = Math.min(26, passo * 0.5);
  return (
    <figure className="grafico" aria-label={rotulo}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rotulo}>
        <line x1="0" x2={W} y1={zero} y2={zero} className="g-eixo" />
        {dados.map((d, i) => {
          const cx = passo * i + passo / 2;
          const h = Math.max(1.5, Math.abs(d.v) * esc);
          const yy = d.v >= 0 ? zero - h : zero;
          const g = (
            <g key={i}>
              <title>{`${d.rotulo}: ${k(d.v)}`}</title>
              <rect x={cx - bw / 2} y={yy} width={bw} height={h} rx="3" className={d.v < 0 ? "g-neg" : "g-a"} />
              <text x={cx} y={d.v >= 0 ? yy - 4 : yy + h + 10} className="g-val">{k(d.v)}</text>
              <text x={cx} y={H - 8} className="g-rot">{d.rotulo}</text>
            </g>
          );
          return d.href ? <a key={i} href={d.href}>{g}</a> : g;
        })}
      </svg>
    </figure>
  );
}
