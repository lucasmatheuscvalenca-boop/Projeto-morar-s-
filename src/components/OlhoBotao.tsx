"use client";
import { useSyncExternalStore } from "react";
import { OCULTAR_COOKIE } from "@/lib/ocultar";

function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ocultar"] });
  return () => mo.disconnect();
}
const snapshot = () => document.documentElement.dataset.ocultar === "1";

/** Olhinho: aberto = valores à mostra; fechado = R$ ••••. Lembra a escolha neste aparelho. */
export function OlhoBotao({ inicial }: { inicial: boolean }) {
  const oculto = useSyncExternalStore(subscribe, snapshot, () => inicial);
  function alternar() {
    const novo = !snapshot();
    if (novo) document.documentElement.dataset.ocultar = "1";
    else delete document.documentElement.dataset.ocultar;
    const seguro = location.protocol === "https:" ? "; secure" : "";
    document.cookie = novo
      ? `${OCULTAR_COOKIE}=1; path=/; max-age=31536000; samesite=lax${seguro}`
      : `${OCULTAR_COOKIE}=; path=/; max-age=0; samesite=lax${seguro}`;
  }
  return (
    <button type="button" className="olho" onClick={alternar} aria-pressed={oculto} aria-label={oculto ? "Mostrar valores" : "Esconder valores"} title={oculto ? "Mostrar valores" : "Esconder valores"}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="olho-aberto">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="olho-fechado">
        <path d="M2 12s3.6-7 10-7c2 0 3.7.7 5.1 1.6M22 12s-3.6 7-10 7c-2 0-3.7-.7-5.1-1.6" />
        <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        <path d="M3 3l18 18" />
      </svg>
    </button>
  );
}
