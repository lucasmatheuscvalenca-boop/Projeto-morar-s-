// A marca do Meu Banqueiro: o anel que sorri (o anel vira o rosto, o pedaço dos 30% vira o sorriso) e o nome em curvas.
// As cores vêm de --marca-70 (anel e olhos) e --marca-30 (sorriso), claro e escuro em globals.css; o nome usa a cor do texto.
import { LOGO_ESCALA_ANEL, LOGO_VIEWBOX, NOME_EM_CURVAS } from "./marcaGeometria";
import { ROSTO, TRACO, TRACO_OLHO, type Humor } from "./rostoGeometria";

export type { Humor };

/**
 * O rosto numa caixa de 100 x 100 (para ir dentro de um <svg>).
 * O anel tem a classe "a70", o sorriso "a30" e os olhos "ro-olhos"/"ro-olho" (as animações usam esses nomes).
 */
export function Rosto({ humor = "feliz", anel = "var(--marca-70)", sorriso = "var(--marca-30)", olhos = anel }: { humor?: Humor; anel?: string; sorriso?: string; olhos?: string }) {
  const d = ROSTO[humor];
  return (
    <>
      <g fill="none" strokeWidth={TRACO} strokeLinecap="round">
        <path className="a70" d={d.corpo} pathLength={100} stroke={anel} />
        <path className="a30" d={d.sorriso} pathLength={100} stroke={sorriso} />
      </g>
      <g className="ro-olhos">
        {d.olhos
          ? d.olhos.map((o, i) => (
              <g key={i} transform={o.giro ? `rotate(${o.giro} ${o.x + o.w / 2} ${o.y + o.h / 2})` : undefined}>
                <rect className="ro-olho" x={o.x} y={o.y} width={o.w} height={o.h} rx={o.w / 2} fill={olhos} />
              </g>
            ))
          : d.arcos?.map((p, i) => <path key={i} className="ro-olho" d={p} fill="none" stroke={olhos} strokeWidth={TRACO_OLHO} strokeLinecap="round" strokeLinejoin="round" />)}
      </g>
    </>
  );
}

/** Só o rosto (o símbolo). */
export function Anel({ tamanho = 28, className, humor }: { tamanho?: number; className?: string; humor?: Humor }) {
  return (
    <svg className={className} width={tamanho} height={tamanho} viewBox="12 12 76 76" aria-hidden="true" focusable="false">
      <Rosto humor={humor} />
    </svg>
  );
}

/** Rosto e nome, lado a lado. */
export function Logo({ altura = 28, className }: { altura?: number; className?: string }) {
  const [, , w, h] = LOGO_VIEWBOX.split(" ").map(Number);
  return (
    <svg className={className} height={altura} width={Math.round((altura * w) / h)} viewBox={LOGO_VIEWBOX} role="img" aria-label="Meu Banqueiro">
      <g transform={`scale(${LOGO_ESCALA_ANEL})`}>
        <Rosto />
      </g>
      <path d={NOME_EM_CURVAS} fill="currentColor" />
    </svg>
  );
}
