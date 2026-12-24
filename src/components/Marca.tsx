// A marca do Meu Banqueiro: a vírgula com olhos (aprovada em 21/12) e o nome em curvas, com ela no fim.
// A vírgula separa os reais dos centavos, chama alguém ("Meu banqueiro, dá pra gastar?") e parece um balão de conversa.
// O corpo tem sempre o degradê aurora. No símbolo os olhos são escuros; no nome eles têm a cor do fundo (--marca-olho).
import { useId } from "react";
import { LOGO, OLHAR, TRACO_OLHO, VIRGULA, VIRGULA_CAIXA, type Humor } from "./marcaGeometria";

export type { Humor };

const NOITE = "#0A0B0D";

/** O degradê da marca, na caixa de 100 x 100 da vírgula. */
export function DegradeAurora({ id }: { id: string }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="24" y1="10" x2="70" y2="96">
      <stop offset="0" stopColor="#A6F5E4" />
      <stop offset="0.42" stopColor="#3CCFB8" />
      <stop offset="1" stopColor="#2C78CF" />
    </linearGradient>
  );
}

/**
 * A vírgula numa caixa de 100 x 100 (para ir dentro de um <svg>).
 * "desenha" põe também o contorno, para as animações em que ela se desenha: contorno "vg-traco", corpo "vg-corpo" e olhos "vg-olho".
 */
export function Virgula({ humor = "feliz", olhos = NOITE, desenha = false }: { humor?: Humor; olhos?: string; desenha?: boolean }) {
  const id = `vg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const o = OLHAR[humor];
  return (
    <>
      <defs>
        <DegradeAurora id={id} />
      </defs>
      <path className="vg-corpo" d={VIRGULA} fill={`url(#${id})`} />
      {desenha && <path className="vg-traco" d={VIRGULA} pathLength={100} fill="none" stroke={`url(#${id})`} strokeWidth={3} strokeLinecap="round" />}
      {o.olhos?.map((p, i) => (
        <g key={i} transform={p.giro ? `rotate(${p.giro} ${p.x + p.w / 2} ${p.y + p.h / 2})` : undefined}>
          <rect className="vg-olho" x={p.x} y={p.y} width={p.w} height={p.h} rx={p.w / 2} fill={olhos} />
        </g>
      ))}
      {o.arcos?.map((d, i) => <path key={i} className="vg-olho" d={d} fill="none" stroke={olhos} strokeWidth={TRACO_OLHO} strokeLinecap="round" />)}
    </>
  );
}

/** Só a vírgula (o símbolo). "tamanho" é a altura; ela é um pouco mais estreita. */
export function Simbolo({ tamanho = 28, className, humor }: { tamanho?: number; className?: string; humor?: Humor }) {
  const [, , w, h] = VIRGULA_CAIXA.split(" ").map(Number);
  return (
    <svg className={className} width={Math.round((tamanho * w) / h)} height={tamanho} viewBox={VIRGULA_CAIXA} aria-hidden="true" focusable="false">
      <Virgula humor={humor} />
    </svg>
  );
}

/** O lugar da vírgula no fim do nome: ela (530) e o vão antes dela (84), as medidas de scripts/gerar-marca.py. */
const LUGAR_DA_VIRGULA = 530 + 84;

/**
 * O nome com a vírgula no fim. Até 44 px de altura vai na letra normal (a fina some); acima, na fina.
 * "semVirgula" é para quando a vírgula aparece grande ao lado: a marca nunca aparece duas vezes juntas.
 */
export function Logo({ altura = 28, className, semVirgula = false }: { altura?: number; className?: string; semVirgula?: boolean }) {
  const l = LOGO[altura > 44 ? "fino" : "normal"];
  const [x, y, larga, h] = l.vb.split(" ").map(Number);
  const w = semVirgula ? larga - LUGAR_DA_VIRGULA : larga;
  return (
    <svg className={className} height={altura} width={Math.round((altura * w) / h)} viewBox={`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMinYMid meet" role="img" aria-label="Meu Banqueiro">
      <path d={l.nome} fill="currentColor" />
      {!semVirgula && (
        <g transform={l.virgula}>
          <Virgula olhos="var(--marca-olho, #FFFFFF)" />
        </g>
      )}
    </svg>
  );
}
