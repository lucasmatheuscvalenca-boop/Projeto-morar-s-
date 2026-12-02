"use client";
// Peças do Mês que só existem no celular: o atalho da meta no topo e o "ver todas" das contas.
import type { ReactNode } from "react";
import { IconChevR } from "./icons";

/** Leva até uma seção do mês e abre ela (a meta de guardar, no topo, abre "Guardado"). */
export function IrParaSecao({ alvo, className, children }: { alvo: string; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const d = document.querySelector<HTMLDetailsElement>(`details[data-sec="${alvo}"]`);
        if (!d) return;
        d.open = true;
        const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        d.scrollIntoView({ behavior: calmo ? "auto" : "smooth", block: "start" });
      }}
    >
      {children}
    </button>
  );
}

/** A lista de contas começa pelas próximas; este botão mostra todas (e o que vem junto: somar, adicionar). */
export function VerTodas({ children }: { children: ReactNode }) {
  return (
    <button type="button" className="ver-todas" onClick={(e) => e.currentTarget.closest(".sec")?.classList.remove("so-previa")}>
      {children}
      <IconChevR />
    </button>
  );
}
