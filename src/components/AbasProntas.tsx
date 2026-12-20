"use client";
// As abas de baixo ficam sempre carregadas, para a troca de aba ser na hora (sem esperar o servidor).
// O Next guarda cada aba e cada tela aberta por 2 minutos (next.config, staleTimes), mas joga todas fora quando
// a tela se atualiza (AtualizaSozinho, ao voltar para o app e a cada 5 minutos) ou quando a pessoa anota algo.
// Aqui elas são pedidas de novo logo depois disso, e de novo quando vencem. Se ainda estão guardadas,
// o pedido não sai do aparelho (o Next só busca o que falta).
//
// Sem atrapalhar o toque (20/12): cada aba é pedida num momento em que o aparelho está folgado, uma de cada vez
// (no Android mais simples, montar três abas juntas na abertura segurava o toque por alguns instantes).
// Com o app aberto e esquecido na mesa, não fica pedindo de novo a cada 2 minutos: só se a pessoa mexeu há pouco.
// Com a economia de dados do aparelho ligada, só pede a aba em que a pessoa encostou o dedo.
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { ABAS_CARREGADAS } from "./Nav";

/** De quanto em quanto tempo confere se alguma aba venceu (só olha o que está guardado no aparelho). */
const CONFERIR = 10_000;
/** Depois de quanto tempo sem tocar no app ele para de renovar as abas. */
const PARADO = 3 * 60_000;

type Ocioso = (f: () => void) => number;
const quandoFolgado: Ocioso = (f) =>
  typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(() => f(), { timeout: 2500 }) : window.setTimeout(f, 250);
const cancelarFolgado = (id: number) => (typeof window.cancelIdleCallback === "function" ? window.cancelIdleCallback(id) : window.clearTimeout(id));
const economizando = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

export function AbasProntas() {
  const router = useRouter();
  const caminho = usePathname() || "/";

  useEffect(() => {
    const fila: string[] = [];
    let folga = 0;
    let mexeu = Date.now();
    const pedir = (aba: string) => router.prefetch(aba, { kind: PrefetchKind.FULL });
    const proxima = () => {
      folga = 0;
      if (document.visibilityState !== "visible") return void (fila.length = 0);
      const aba = fila.shift();
      if (!aba) return;
      pedir(aba);
      if (fila.length) folga = quandoFolgado(proxima);
    };
    const carregar = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false || economizando()) return;
      for (const aba of ABAS_CARREGADAS) if (aba !== caminho && !fila.includes(aba)) fila.push(aba);
      if (fila.length && !folga) folga = quandoFolgado(proxima);
    };
    let espera = 0;
    const logo = (ms: number) => {
      window.clearTimeout(espera);
      espera = window.setTimeout(carregar, ms);
    };
    logo(900);
    // a tela mudou (anotou algo, atualizou sozinha): o Next pode ter jogado as abas fora
    const main = document.querySelector(".app-main");
    const mo = new MutationObserver(() => logo(1200));
    if (main) mo.observe(main, { subtree: true, childList: true });
    const voltou = () => {
      if (document.visibilityState === "visible") logo(1200);
    };
    document.addEventListener("visibilitychange", voltou);
    const relogio = window.setInterval(() => {
      if (Date.now() - mexeu < PARADO) carregar();
    }, CONFERIR);
    // encostou o dedo numa aba: se ela não estiver guardada, o pedido sai já (ganha o tempo do toque)
    const toque = (e: PointerEvent) => {
      mexeu = Date.now();
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(".tabbar a, .side-nav a");
      if (!a) return;
      const rota = new URL(a.href, location.href).pathname;
      if (ABAS_CARREGADAS.has(rota) && rota !== caminho) pedir(rota);
    };
    document.addEventListener("pointerdown", toque, true);
    return () => {
      window.clearTimeout(espera);
      window.clearInterval(relogio);
      if (folga) cancelarFolgado(folga);
      mo.disconnect();
      document.removeEventListener("visibilitychange", voltou);
      document.removeEventListener("pointerdown", toque, true);
    };
  }, [caminho, router]);

  return null;
}
