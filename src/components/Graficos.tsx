// Gráficos simples em SVG (desenhados no servidor, sem biblioteca).
import { EMPILHADAS_ESTREITO, EMPILHADAS_LARGO, rotulosEmpilhadas, type RotuloPos } from "@/lib/rotulosGrafico";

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
              {d.href && <rect x={passo * i} y="0" width={passo} height={H} className="g-toque" />}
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
              {d.href && <rect x={passo * i} y="0" width={passo} height={H} className="g-toque" />}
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

/** Linha com área, mês a mês (o Plano no celular). Aceita valores negativos. */
export function LinhaMeses({ dados, rotulo }: { dados: { rotulo: string; v: number; href?: string }[]; rotulo: string }) {
  if (!dados.length) return null;
  const W = 320, H = 150, topo = 28, fundo = 118, lado = 20;
  const max = Math.max(0, ...dados.map((d) => d.v));
  const min = Math.min(0, ...dados.map((d) => d.v));
  const esc = (fundo - topo) / Math.max(1, max - min);
  const y = (v: number) => topo + (max - v) * esc;
  const x = (i: number) => (dados.length <= 1 ? W / 2 : lado + (i * (W - 2 * lado)) / (dados.length - 1));
  const pts = dados.map((d, i) => `${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(" ");
  const zero = y(0).toFixed(1);
  const ultimo = dados.length - 1;
  return (
    <figure className="grafico linha" aria-label={rotulo}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rotulo}>
        <line x1="0" x2={W} y1={zero} y2={zero} className="g-eixo" />
        {dados.length > 1 && <polygon className="g-area" points={`${x(0).toFixed(1)},${zero} ${pts} ${x(ultimo).toFixed(1)},${zero}`} />}
        {dados.length > 1 && <polyline className="g-linha" points={pts} />}
        {dados.map((d, i) => {
          const g = (
            <g key={i}>
              <title>{`${d.rotulo}: ${k(d.v)}`}</title>
              {d.href && <rect x={dados.length <= 1 ? 0 : x(i) - (W - 2 * lado) / (dados.length - 1) / 2} y="0" width={dados.length <= 1 ? W : (W - 2 * lado) / (dados.length - 1)} height={H} className="g-toque" />}
              <circle cx={x(i)} cy={y(d.v)} r={i === ultimo ? 4.5 : 3.2} className={`g-ponto ${d.v < 0 ? "neg" : ""}`} />
              {/* a linha que desce do ponto anterior passaria por cima do número: ele vai um pouco para a direita */}
              <text x={x(i) + (i > 0 && i < ultimo && y(d.v) - y(dados[i - 1].v) > 14 ? 8 : 0)} y={d.v >= 0 ? y(d.v) - 9 : y(d.v) + 15} className="g-val">{k(d.v)}</text>
              <text x={x(i)} y={H - 8} className="g-rot">{d.rotulo}</text>
            </g>
          );
          return d.href ? <a key={i} href={d.href}>{g}</a> : g;
        })}
      </svg>
    </figure>
  );
}

/** Rosca: as partes de um total (para onde foi o dinheiro). As cores vêm de --rosca-1 a --rosca-5. */
export function Rosca({ partes, rotulo, size = 128, grossura = 22 }: { partes: number[]; rotulo: string; size?: number; grossura?: number }) {
  const total = partes.reduce((a, v) => a + Math.max(0, v), 0);
  const r = (size - grossura) / 2;
  const c = 2 * Math.PI * r;
  let ini = 0;
  return (
    <svg className="rosca" viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={rotulo}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill)" strokeWidth={grossura} />
      {total > 0 && partes.map((v, i) => {
        const len = (Math.max(0, v) / total) * c;
        if (len <= 0) return null;
        const el = (
          <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`var(--rosca-${Math.min(i, 4) + 1})`} strokeWidth={grossura}
            strokeDasharray={`${Math.max(0.5, len - 1.5).toFixed(2)} ${c.toFixed(2)}`} strokeDashoffset={(-ini).toFixed(2)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        );
        ini += len;
        return el;
      })}
    </svg>
  );
}

/**
 * Barras empilhadas por mês (ex.: conta de todo mês + parcelas), para ver o degrau quando uma parte acaba.
 * Desenhada em porcentagem, sem viewBox: estica na largura e na altura do lugar onde está sem deformar o texto.
 * O número em cima aparece só no primeiro mês e onde o total muda de patamar (`marcar`).
 */
export function BarrasEmpilhadas({ dados, legA, legB, rotulo, marcar }: { dados: { rotulo: string; a: number; b: number; nome?: string }[]; legA: string; legB: string; rotulo: string; /** os índices que levam o número em cima */ marcar: number[] }) {
  const n = Math.max(1, dados.length);
  const max = Math.max(1, ...dados.map((d) => d.a + d.b));
  const ALT = 100; // a barra mais alta ocupa a altura toda; o número em cima usa a folga de cima (--ge-topo), calculada aqui
  const h = (v: number) => (Math.max(0, v) / max) * ALT;
  const larg = 0.64;
  const int = (v: number) => Math.round(v).toLocaleString("pt-BR");
  const totais = dados.map((d) => d.a + d.b);
  const estreito = rotulosEmpilhadas(totais, marcar, { ...EMPILHADAS_ESTREITO, larg });
  const largo = rotulosEmpilhadas(totais, marcar, { ...EMPILHADAS_LARGO, larg });
  const texto = (p: RotuloPos, classe: string) => (
    <text key={`${classe}${p.i}`} x={`${p.x}%`} y={`${p.t}%`} dy={p.dy} className={`g-val ${classe}`} style={{ textAnchor: p.ancora }}>{p.texto}</text>
  );
  return (
    <figure className="grafico empilhado" aria-label={rotulo} style={{ ["--ge-topo" as string]: `${estreito.topo}px`, ["--ge-topo-l" as string]: `${largo.topo}px` }}>
      <div className="ge-plot">
        <svg width="100%" height="100%" role="img" aria-label={rotulo}>
          {dados.map((d, i) => {
            const x = ((i + (1 - larg) / 2) / n) * 100;
            const w = (larg / n) * 100;
            const ha = h(d.a), hb = h(d.b);
            return (
              <g key={i}>
                <title>{`${d.nome ?? d.rotulo}: ${int(d.a + d.b)} (${legA} ${int(d.a)}${d.b > 0 ? `, ${legB} ${int(d.b)}` : ""})`}</title>
                <rect x={`${x}%`} y="0" width={`${w}%`} height="100%" fill="transparent" />
                {d.b > 0 && <rect x={`${x}%`} y={`${100 - ha - hb}%`} width={`${w}%`} height={`${hb}%`} rx="3" className="g-b2" />}
                {d.a > 0 && <rect x={`${x}%`} y={`${100 - ha}%`} width={`${w}%`} height={`${ha}%`} rx="3" className="g-a" />}
                {d.a > 0 && d.b > 0 && <rect x={`${x}%`} y={`${100 - ha}%`} width={`${w}%`} height="2" className="ge-vao" transform="translate(0 -1)" />}
              </g>
            );
          })}
          {estreito.rotulos.map((p) => texto(p, "ge-estreito"))}
          {largo.rotulos.map((p) => texto(p, "ge-largo"))}
          <line x1="0" x2="100%" y1="100%" y2="100%" className="g-eixo" />
        </svg>
      </div>
      <div className="ge-eixo" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {dados.map((d, i) => <span key={i}>{d.rotulo}</span>)}
      </div>
      <figcaption className="g-leg"><span><i className="g-a" />{legA}</span><span><i className="g-b2" />{legB}</span></figcaption>
    </figure>
  );
}
