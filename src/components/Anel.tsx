import type { ReactNode } from "react";

/** Anel de progresso (reserva, metas, Morar Só). */
export function Anel({ pct, size = 64, grossura = 8, cor = "var(--tint)", children }: { pct: number; size?: number; grossura?: number; cor?: string; children?: ReactNode }) {
  const r = (size - grossura) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, pct || 0));
  return (
    <span className="anel" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${Math.round(v * 100)}%`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill)" strokeWidth={grossura} />
        {v > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={cor} strokeWidth={grossura} strokeLinecap="round"
            strokeDasharray={`${(v * c).toFixed(2)} ${c.toFixed(2)}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        )}
      </svg>
      {children != null && <span className="anel-dentro">{children}</span>}
    </span>
  );
}

/** Anel com uma fatia por pessoa (meta do casal): mostra a parte de cada um, sem valores. */
export function AnelPartes({ partes, size = 64, grossura = 8, rotulo, children }: { partes: { pct: number; cor: string }[]; size?: number; grossura?: number; rotulo: string; children?: ReactNode }) {
  const r = (size - grossura) / 2;
  const c = 2 * Math.PI * r;
  // folga entre as fatias (as pontas são redondas)
  const folga = partes.filter((p) => p.pct > 0).length > 1 ? grossura * 1.1 : 0;
  let ini = 0;
  return (
    <span className="anel" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={rotulo}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill)" strokeWidth={grossura} />
        {partes.map((p, i) => {
          const v = Math.max(0, Math.min(1, p.pct || 0));
          if (v <= 0) return null;
          const len = Math.max(0.5, v * c - folga);
          const el = (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.cor} strokeWidth={grossura} strokeLinecap="round"
              strokeDasharray={`${len.toFixed(2)} ${c.toFixed(2)}`} strokeDashoffset={(-ini).toFixed(2)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          );
          ini += v * c;
          return el;
        })}
      </svg>
      {children != null && <span className="anel-dentro">{children}</span>}
    </span>
  );
}
