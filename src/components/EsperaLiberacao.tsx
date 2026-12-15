"use client";
// Fica na tela de quem espera a liberação: confere sozinha, de tempos em tempos, e abre o passo a passo assim que o acesso sai.
import { useEffect } from "react";

export function EsperaLiberacao() {
  useEffect(() => {
    let parou = false;
    const ver = async () => {
      if (parou || document.hidden) return;
      try {
        // /acesso manda quem já foi liberado para o passo a passo (ou para o app); quem ainda espera continua aqui
        const r = await fetch("/acesso", { cache: "no-store", credentials: "same-origin" });
        const caminho = new URL(r.url).pathname;
        if (r.ok && caminho !== "/acesso" && caminho !== "/assinar" && caminho !== "/login") window.location.replace(caminho);
      } catch {
        // sem internet agora: tenta na próxima
      }
    };
    const t = window.setInterval(ver, 20_000);
    document.addEventListener("visibilitychange", ver);
    return () => { parou = true; window.clearInterval(t); document.removeEventListener("visibilitychange", ver); };
  }, []);
  return <p style={{ fontSize: 14 }} aria-live="polite">Pode deixar esta página aberta: ela abre sozinha quando o acesso sair.</p>;
}
