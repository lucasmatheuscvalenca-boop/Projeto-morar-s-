"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Mantém os números da tela em dia sem a pessoa puxar para atualizar:
 * - quando o app volta para a frente (depois de um tempo fora, ou se o dia virou);
 * - a cada 5 minutos com a tela aberta (pega o que chegou pelo WhatsApp);
 * - logo depois da meia-noite, para o "Hoje" recomeçar com o valor do novo dia.
 * Não atualiza enquanto a pessoa está digitando num campo.
 */
const MIN_INTERVALO = 60_000;
const PERIODO = 5 * 60_000;

function diaLocal(d = new Date()): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function digitando(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable;
}

export function AtualizaSozinho() {
  const router = useRouter();

  useEffect(() => {
    let ultima = Date.now();
    let dia = diaLocal();
    let meiaNoite: ReturnType<typeof setTimeout> | undefined;

    const atualizar = (forcar = false) => {
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const virouDia = diaLocal() !== dia;
      if (!forcar && !virouDia && Date.now() - ultima < MIN_INTERVALO) return;
      if (digitando() && !virouDia) return;
      ultima = Date.now();
      dia = diaLocal();
      router.refresh();
    };

    const agendarMeiaNoite = () => {
      const agora = new Date();
      const proxima = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 30);
      meiaNoite = setTimeout(() => {
        atualizar(true);
        agendarMeiaNoite();
      }, proxima.getTime() - agora.getTime());
    };

    const voltou = () => atualizar();
    const aCada = setInterval(() => {
      if (Date.now() - ultima >= PERIODO) atualizar();
    }, 30_000);
    document.addEventListener("visibilitychange", voltou);
    window.addEventListener("focus", voltou);
    window.addEventListener("pageshow", voltou);
    window.addEventListener("online", voltou);
    agendarMeiaNoite();
    return () => {
      clearInterval(aCada);
      if (meiaNoite) clearTimeout(meiaNoite);
      document.removeEventListener("visibilitychange", voltou);
      window.removeEventListener("focus", voltou);
      window.removeEventListener("pageshow", voltou);
      window.removeEventListener("online", voltou);
    };
  }, [router]);

  return null;
}
