/**
 * A carteira ao lado do "Livre no mês" (celular e iPad em pé), na entrada e no site.
 * Desenho escolhido em 18/12 ("carteira do esboço"): carteira de couro meio de lado, com espessura,
 * costura, a lingueta com botão de pressão e as notas verdes aparecendo.
 * As cores podem ser trocadas pelas variáveis --cart-*; sem elas, valem as da faixa colorida.
 */
function Nota({ x, y, fundo, traco, giro }: { x: number; y: number; fundo: string; traco: string; giro: string }) {
  const w = 82;
  const h = 44;
  const meio = y + h / 2;
  return (
    <g transform={giro}>
      <rect x={x} y={y} width={w} height={h} rx="6" fill={fundo} />
      <rect x={x + 5} y={y + 5} width={w - 10} height={h - 10} rx="3.5" fill="none" stroke={traco} strokeWidth="1.6" />
      <circle cx={x + w / 2} cy={meio} r="8.8" fill="none" stroke={traco} strokeWidth="1.8" />
      <circle cx={x + 13} cy={meio} r="2.6" fill={traco} />
      <circle cx={x + w - 13} cy={meio} r="2.6" fill={traco} />
    </g>
  );
}

const COSTURA = { fill: "none", strokeWidth: 1.7, strokeDasharray: "4.2 3.4", strokeLinecap: "round" as const };

export function Carteira({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 140 116" aria-hidden="true" focusable="false">
      <g transform="rotate(-10 70 60)">
        {/* o lado de dentro, aberto atrás */}
        <rect x="20" y="9" width="100" height="58" rx="13" fill="var(--cart-dentro, #8FD9E8)" transform="rotate(-5 70 38)" />
        {/* as notas */}
        <Nota x={28} y={8} fundo="var(--cart-nota2, #BFEBD0)" traco="var(--cart-nota2-traco, #86CDA2)" giro="rotate(-9 69 30)" />
        <Nota x={26} y={14} fundo="var(--cart-nota, #E3F7EA)" traco="var(--cart-nota-traco, #94D8AE)" giro="rotate(-2 67 36)" />
        {/* a frente, com a espessura aparecendo à esquerda e embaixo */}
        <rect x="8" y="45" width="112" height="64" rx="15" fill="var(--cart-lado, #A9E6D6)" />
        <rect x="14" y="39" width="112" height="64" rx="15" fill="var(--cart-corpo, #EEFBF7)" />
        <path d="M14 53a14 14 0 0 1 14-14h84a14 14 0 0 1 14 14z" fill="var(--cart-brilho, #FFFFFF)" opacity=".75" />
        <rect x="20" y="45" width="100" height="52" rx="10" stroke="var(--cart-costura, #BDE8DD)" {...COSTURA} />
        {/* a lingueta com o botão de pressão */}
        <rect x="88" y="62" width="46" height="29" rx="14.5" fill="var(--cart-fecho-sombra, #9FD6CC)" />
        <rect x="88" y="58" width="46" height="29" rx="14.5" fill="var(--cart-fecho, #D2F0EA)" />
        <rect x="92" y="62" width="38" height="21" rx="10.5" stroke="var(--cart-fecho-costura, #BDE8DD)" {...COSTURA} />
        <circle cx="114" cy="72.5" r="7.4" fill="var(--cart-botao, #0E837C)" />
        <circle cx="111.6" cy="70.1" r="2.3" fill="#FFFFFF" opacity=".6" />
      </g>
    </svg>
  );
}
