"use client";
// Sair da conta neste aparelho: antes de encerrar a sessão, os avisos deste aparelho deixam de ser
// desta pessoa (senão, quem entrar depois no mesmo celular receberia os avisos de quem saiu).
import type { MouseEvent, ReactNode } from "react";
import { apagarRascunhos } from "@/lib/rascunho";

/** Tira este aparelho dos avisos da conta (no servidor, enquanto ainda tem sessão) e desliga a inscrição dele. */
export async function soltarAvisosDoAparelho(): Promise<void> {
  try {
    if (!("serviceWorker" in navigator)) return;
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
    await sub.unsubscribe().catch(() => false);
  } catch {}
}

async function sair(e: MouseEvent) {
  e.preventDefault();
  apagarRascunhos();
  await soltarAvisosDoAparelho();
  window.location.href = "/sair";
}

/** Link "Sair" do menu: <a> comum (o Link carregaria a página antes do toque e já encerraria a sessão). */
export function SairLink({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <a href="/sair" className={className} onClick={sair}>
      {children}
    </a>
  );
}

/** Botão "Sair" de Ajustes. */
export function SairBotao() {
  return (
    <a href="/sair" className="btn block" onClick={sair}>
      Sair
    </a>
  );
}
