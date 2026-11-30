"use client";

// Sem internet: um aviso no topo, o número no ícone do app e a limpeza do que o app guardou ao sair da conta.
import { useEffect, useState } from "react";

export const FILA = "mb:fila";

export interface ItemFila {
  /** número único: o servidor não anota duas vezes o mesmo */
  id: string;
  texto: string;
  em: string;
}

export const novoIdFila = () => {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
};

/** O que foi anotado sem internet e ainda não foi enviado. */
export function lerFila(): ItemFila[] {
  try {
    const x = JSON.parse(localStorage.getItem(FILA) ?? "[]");
    return Array.isArray(x)
      ? x
          .filter((i) => i && typeof i.texto === "string")
          // anotações de antes do número: um número fixo, tirado da hora e do texto
          .map((i) => ({ id: typeof i.id === "string" && i.id ? i.id : `v-${i.em ?? ""}-${i.texto.length}-${i.texto.slice(0, 12)}`, texto: i.texto, em: String(i.em ?? "") }))
      : [];
  } catch {
    return [];
  }
}
export function gravarFila(f: ItemFila[]) {
  try {
    if (f.length) localStorage.setItem(FILA, JSON.stringify(f.slice(-200)));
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
      // a inscrição dos avisos era de quem saiu: desliga (no servidor ela some no próximo envio)
      navigator.serviceWorker?.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => s?.unsubscribe()).catch(() => {});
    } catch {}
  }, []);
  return null;
}

/**
 * Só uma tela manda a fila por vez (outra aba ou a conversa aberta no painel esperam).
 * Com o Web Locks do navegador; sem ele, uma marca no aparelho que vale 1 minuto.
 */
export async function comTravaDaFila(fn: () => Promise<void>): Promise<void> {
  const locks = (navigator as Navigator & { locks?: { request: (n: string, o: { ifAvailable: boolean }, cb: (l: unknown) => Promise<void>) => Promise<void> } }).locks;
  if (locks?.request) {
    await locks.request("mb-fila", { ifAvailable: true }, async (l) => {
      if (l) await fn();
    });
    return;
  }
  const CHAVE = "mb:fila-trava";
  try {
    const t = Number(localStorage.getItem(CHAVE) ?? 0);
    if (Date.now() - t < 60_000) return;
    localStorage.setItem(CHAVE, String(Date.now()));
  } catch {}
  try {
    await fn();
  } finally {
    try {
      localStorage.removeItem("mb:fila-trava");
    } catch {}
  }
}
