// A marca do Meu Banqueiro: o anel dos 30% (70% para viver, 30% guardado) e o nome em curvas.
// As cores vêm de --marca-70 e --marca-30 (claro e escuro em globals.css); o nome usa a cor do texto.
import { ANEL_30, ANEL_70, LOGO_ESCALA_ANEL, LOGO_VIEWBOX, NOME_EM_CURVAS, TRACO } from "./marcaGeometria";

function Arcos() {
  return (
    <g fill="none" strokeWidth={TRACO} strokeLinecap="round">
      <path d={ANEL_70} stroke="var(--marca-70)" />
      <path d={ANEL_30} stroke="var(--marca-30)" />
    </g>
  );
}

/** Só o anel. */
export function Anel({ tamanho = 28, className }: { tamanho?: number; className?: string }) {
  return (
    <svg className={className} width={tamanho} height={tamanho} viewBox="12 12 76 76" aria-hidden="true" focusable="false">
      <Arcos />
    </svg>
  );
}

/** Anel e nome, lado a lado. */
export function Logo({ altura = 28, className }: { altura?: number; className?: string }) {
  const [, , w, h] = LOGO_VIEWBOX.split(" ").map(Number);
  return (
    <svg className={className} height={altura} width={Math.round((altura * w) / h)} viewBox={LOGO_VIEWBOX} role="img" aria-label="Meu Banqueiro">
      <g transform={`scale(${LOGO_ESCALA_ANEL})`}>
        <Arcos />
      </g>
      <path d={NOME_EM_CURVAS} fill="currentColor" />
    </svg>
  );
}
