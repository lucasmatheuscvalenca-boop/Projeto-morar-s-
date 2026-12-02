/** A carteira ao lado do "Livre no mês" (só no celular). As cores vêm do tema da faixa. */
export function Carteira({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 140 116" aria-hidden="true" focusable="false">
      <g transform="rotate(-11 70 58)">
        <rect x="18" y="16" width="104" height="72" rx="15" fill="var(--cart-fundo)" />
        <rect x="32" y="7" width="68" height="42" rx="7" fill="var(--cart-nota2)" />
        <rect x="25" y="15" width="68" height="42" rx="7" fill="var(--cart-nota)" />
        <rect x="12" y="34" width="114" height="72" rx="15" fill="var(--cart-corpo)" />
        <path d="M12 58V49a15 15 0 0 1 15-15h84a15 15 0 0 1 15 15v9z" fill="var(--cart-aba)" />
        <rect x="90" y="60" width="46" height="27" rx="13.5" fill="var(--cart-fecho)" />
        <circle cx="106" cy="73.5" r="5.5" fill="var(--cart-botao)" />
      </g>
    </svg>
  );
}
