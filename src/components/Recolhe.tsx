"use client";
import { useState, type ReactNode } from "react";

/**
 * Uma lista que no celular fica recolhida numa linha (com o resumo) e abre no toque; em tela larga o CSS
 * (`.rc` dentro de um quadro largo) mostra a lista sempre aberta.
 */
export function Recolhe({ resumo, children, className = "" }: { resumo: ReactNode; children: ReactNode; className?: string }) {
  const [aberta, setAberta] = useState(false);
  return (
    <div className={`rc ${aberta ? "aberta" : ""} ${className}`}>
      <button type="button" className="qd-linha rc-botao" aria-expanded={aberta} onClick={() => setAberta((v) => !v)}>
        <span className="qd-n"><b>{resumo}</b></span>
        <span className="qd-d"><span>{aberta ? "fechar" : "ver"}</span></span>
      </button>
      <div className="rc-lista">{children}</div>
    </div>
  );
}
