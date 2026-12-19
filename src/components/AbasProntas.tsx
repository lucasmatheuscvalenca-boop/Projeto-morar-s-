"use client";
// As abas de baixo ficam sempre carregadas, para a troca de aba ser na hora (sem esperar o servidor).
// O Next guarda cada aba e cada tela aberta por 2 minutos (next.config, staleTimes), mas joga todas fora quando
// a tela se atualiza (AtualizaSozinho, ao voltar para o app e a cada 5 minutos) ou quando a pessoa anota algo.
// Aqui elas são pedidas de novo logo depois disso, e de novo quando vencem. Se ainda estão guardadas,
// o pedido não sai do aparelho (o Next só busca o que falta).
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { ABAS_CARREGADAS } from "./Nav";

/** De quanto em quanto tempo confere se alguma aba venceu (só olha o que está guardado no aparelho). */
const CONFERIR = 10_000;

export function AbasProntas() {
  const router = useRouter();
  const caminho = usePathname() || "/";

  useEffect(() => {
    const carregar = (so?: string) => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      for (const aba of so ? [so] : ABAS_CARREGADAS) if (aba !== caminho) router.prefetch(aba, { kind: PrefetchKind.FULL });
    };
    let espera = 0;
    const logo = (ms: number) => {
      window.clearTimeout(espera);
      espera = window.setTimeout(() => carregar(), ms);
    };
    logo(400);
    // a tela mudou (anotou algo, atualizou sozinha): o Next pode ter jogado as abas fora
    const main = document.querySelector(".app-main");
    const mo = new MutationObserver(() => logo(900));
    if (main) mo.observe(main, { subtree: true, childList: true });
    const voltou = () => logo(300);
    document.addEventListener("visibilitychange", voltou);
    const relogio = window.setInterval(() => carregar(), CONFERIR);
    // encostou o dedo numa aba: se ela não estiver guardada, o pedido sai já (ganha o tempo do toque)
    const toque = (e: PointerEvent) => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(".tabbar a, .side-nav a");
      if (!a) return;
      const rota = new URL(a.href, location.href).pathname;
      if (ABAS_CARREGADAS.has(rota)) carregar(rota);
    };
    document.addEventListener("pointerdown", toque, true);
    return () => {
      window.clearTimeout(espera);
      window.clearInterval(relogio);
      mo.disconnect();
      document.removeEventListener("visibilitychange", voltou);
      document.removeEventListener("pointerdown", toque, true);
    };
  }, [caminho, router]);

  return null;
}
