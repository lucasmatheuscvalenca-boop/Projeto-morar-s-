"use client";

// Botão de copiar (o link da automação do iPhone).
import { useState } from "react";

export function Copiar({ texto, rotulo = "Copiar" }: { texto: string; rotulo?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setOk(true);
          window.setTimeout(() => setOk(false), 2000);
        } catch {}
      }}
    >
      {ok ? "Copiado" : rotulo}
    </button>
  );
}
