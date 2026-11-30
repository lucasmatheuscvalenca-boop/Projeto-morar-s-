"use client";

// Sem internet: um aviso no topo, o número no ícone do app e a limpeza do que o app guardou ao sair da conta.
import { useEffect, useState } from "react";

export const FILA = "mb:fila";

/** O que foi anotado sem internet e ainda não foi enviado. */
export function lerFila(): { texto: string; em: string }[] {
  try {
    const x = JSON.parse(localStorage.getItem(FILA) ?? "[]");
    return Array.isArray(x) ? x.filter((i) => i && typeof i.texto === "string") : [];
  } catch {
    return [];
  }
}
export function gravarFila(f: { texto: string; em: string }[]) {
  try {
    if (f.length) localStorage.setItem(FILA, JSON.stringify(f.slice(-50)));
    else localStorage.removeItem(FILA);
  } catch {}
}

export function AvisoSemInternet() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const at = () => setOff(!navigator.onLine);
    at();
    window.addEventListener("online", at);
    window.addEventListener("offline", at);
    return () => {
      window.removeEventListener("online", at);
      window.removeEventListener("offline", at);
    };
  }, []);
  if (!off) return null;
  return (
    <div className="sem-internet" role="status">
      Sem internet: os números podem estar desatualizados. O que você anotar vai quando a conexão voltar.
    </div>
  );
}

/** Número no ícone do app: contas de hoje e amanhã. */
export function BadgeApp({ n }: { n: number }) {
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (!nav.setAppBadge) return;
    (n > 0 ? nav.setAppBadge(n) : nav.clearAppBadge?.())?.catch(() => {});
  }, [n]);
  return null;
}

/** Na tela de entrada: apaga a tela do Mês guardada para abrir sem internet (era de quem saiu). */
export function LimparAoSair() {
  useEffect(() => {
    try {
      navigator.serviceWorker?.controller?.postMessage({ tipo: "limpar" });
      localStorage.removeItem(FILA);
    } catch {}
  }, []);
  return null;
}
