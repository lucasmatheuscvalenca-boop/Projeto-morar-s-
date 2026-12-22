"use client";

// A vírgula da marca comemora quando você guarda dinheiro. (A abertura do app é do Movimento.)
// O contorno se desenha, o corpo se enche de cor e os olhinhos fecham de alegria.
// Some sozinha; quem pediu menos movimento não vê.
import { useEffect, useState } from "react";
import { Virgula } from "./Marca";
import { VIRGULA_CAIXA } from "./marcaGeometria";

export const EVENTO_COMEMORA = "mb:comemora";

export function Comemora() {
  const [vez, setVez] = useState<{ n: number; texto: string | null } | null>(null);
  useEffect(() => {
    const calmo = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (calmo) return;
    const mostrar = (e: Event) => setVez((v) => ({ n: (v?.n ?? 0) + 1, texto: (e as CustomEvent<{ texto?: string }>).detail?.texto ?? null }));
    window.addEventListener(EVENTO_COMEMORA, mostrar);
    return () => window.removeEventListener(EVENTO_COMEMORA, mostrar);
  }, []);
  useEffect(() => {
    if (!vez) return;
    const t = window.setTimeout(() => setVez(null), 1500);
    return () => window.clearTimeout(t);
  }, [vez]);
  if (!vez) return null;
  return (
    <div className="comemora" key={vez.n} aria-hidden="true">
      <svg viewBox={VIRGULA_CAIXA}>
        <Virgula humor="comemorando" desenha />
      </svg>
      {vez.texto && <span>{vez.texto}</span>}
    </div>
  );
}
