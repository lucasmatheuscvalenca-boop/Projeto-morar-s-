"use client";

// O rosto da marca comemora quando você guarda dinheiro. (A abertura do app é do Movimento.)
// O anel se desenha, depois o sorriso (os 30%, o que fica guardado) e os olhinhos fechados de alegria.
// Some sozinho; quem pediu menos movimento não vê.
import { useEffect, useState } from "react";
import { Rosto } from "./Marca";

export const EVENTO_ANEL = "mb:anel";

export function AnelAnimado() {
  const [vez, setVez] = useState<{ n: number; texto: string | null } | null>(null);
  useEffect(() => {
    const calmo = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (calmo) return;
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
        <Rosto humor="comemorando" />
      </svg>
      {vez.texto && <span>{vez.texto}</span>}
    </div>
  );
}
