"use client";

// O anel da marca se completa: ao abrir o app (uma vez por sessão) e quando você guarda dinheiro.
// Os 70% se desenham, depois os 30% (o que fica guardado). Some sozinho; quem pediu menos movimento não vê.
import { useEffect, useState } from "react";
import { ANEL_30, ANEL_70, TRACO } from "./marcaGeometria";

export const EVENTO_ANEL = "mb:anel";

export function AnelAnimado() {
  const [vez, setVez] = useState<{ n: number; texto: string | null } | null>(null);
  useEffect(() => {
    const calmo = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (calmo) return;
    let primeira = false;
    try {
      primeira = !sessionStorage.getItem("mb:anel-visto");
      sessionStorage.setItem("mb:anel-visto", "1");
    } catch {}
    if (primeira) setVez({ n: 1, texto: null });
    const mostrar = (e: Event) => setVez((v) => ({ n: (v?.n ?? 0) + 1, texto: (e as CustomEvent<{ texto?: string }>).detail?.texto ?? null }));
    window.addEventListener(EVENTO_ANEL, mostrar);
    return () => window.removeEventListener(EVENTO_ANEL, mostrar);
  }, []);
  useEffect(() => {
    if (!vez) return;
    const t = window.setTimeout(() => setVez(null), 1500);
    return () => window.clearTimeout(t);
  }, [vez]);
  if (!vez) return null;
  return (
    <div className="anel-anima" key={vez.n} aria-hidden="true">
      <svg viewBox="12 12 76 76">
        <g fill="none" strokeWidth={TRACO} strokeLinecap="round">
          <path className="a70" d={ANEL_70} pathLength={100} stroke="var(--marca-70)" />
          <path className="a30" d={ANEL_30} pathLength={100} stroke="var(--marca-30)" />
        </g>
      </svg>
      {vez.texto && <span>{vez.texto}</span>}
    </div>
  );
}
