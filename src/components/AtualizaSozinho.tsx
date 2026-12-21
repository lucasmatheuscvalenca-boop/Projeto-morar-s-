"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { FORA_MINIMO, VERSAO_APP, lerRecarga, linkDeTela, podeRecarregar, temVersaoNova, type RecargaFeita } from "@/lib/versaoApp";

/**
 * Mantém os números da tela em dia sem a pessoa puxar para atualizar:
 * - quando o app volta para a frente (depois de um tempo fora, ou se o dia virou);
 * - a cada 5 minutos com a tela aberta (pega o que chegou pelo WhatsApp);
 * - logo depois da meia-noite, para o "Hoje" recomeçar com o valor do novo dia.
 * Não atualiza enquanto a pessoa está digitando num campo.
 *
 * E mantém o próprio app em dia: o app aberto fica na memória do aparelho com a versão de quando foi aberto.
 * Saiu uma versão nova, ele abre a nova sozinho, sem a pessoa fechar e abrir:
 * - ao voltar para o app depois de um tempo fora;
 * - se a novidade chegou com a pessoa usando: na próxima troca de tela, ou quando a tela ficar parada uns minutos.
 * Nunca no meio de algo: com texto digitado e não enviado, ou escolhendo um arquivo, espera a próxima vez.
 */
const MIN_INTERVALO = 60_000;
const PERIODO = 5 * 60_000;
const RECARGA = "mb:versao-aberta";
/** Escolhendo um arquivo (backup, comprovante): o aparelho sai do app para mostrar os arquivos; não recarrega por um tempo. */
const ESCOLHENDO_ARQUIVO = 5 * 60_000;
/** Sem tocar na tela por este tempo, com versão nova esperando: abre a nova (como a atualização dos números faria). */
const PARADO = 2 * 60_000;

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

    // ── a versão do app ──
    let novaVersao: string | null = null;
    let ultimaConferencia = 0;
    let conferindo: Promise<void> | null = null;
    let saiuEm = 0;
    let arquivoEm = 0;
    let ultimaAcao = Date.now();
    // campos em que a pessoa digitou (some do conjunto quando o formulário é enviado ou o campo sai da tela)
    const editados = new Set<HTMLInputElement | HTMLTextAreaElement>();

    const ocupado = (): boolean => {
      if (digitando()) return true;
      if (Date.now() - arquivoEm < ESCOLHENDO_ARQUIVO) return true;
      for (const el of document.querySelectorAll<HTMLInputElement>('input[type="file"]')) if (el.files?.length) return true;
      for (const el of editados) {
        if (!el.isConnected || !el.value.trim()) editados.delete(el);
        else return true;
      }
      return false;
    };

    // a versão que esta aba já abriu sozinha (não abre a mesma de novo)
    const jaAberta = (): RecargaFeita | null => {
      try {
        return lerRecarga(sessionStorage.getItem(RECARGA));
      } catch {
        return null;
      }
    };

    const conferirVersao = (forcar = false): Promise<void> => {
      if (conferindo) return conferindo;
      if (novaVersao || (!forcar && Date.now() - ultimaConferencia < MIN_INTERVALO)) return Promise.resolve();
      if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve();
      ultimaConferencia = Date.now();
      conferindo = fetch("/api/versao", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { versao?: unknown } | null) => {
          // a versão que esta aba já abriu e o servidor continua dizendo que é outra: fica como está (sem repetição)
          if (temVersaoNova(VERSAO_APP, j?.versao) && podeRecarregar(j!.versao as string, jaAberta())) novaVersao = j!.versao as string;
        })
        .catch(() => {})
        .finally(() => {
          conferindo = null;
        });
      return conferindo;
    };

    /** Marca que vai abrir a versão nova (para não abrir de novo em laço) e diz se pode. */
    const marcarRecarga = (): boolean => {
      if (!novaVersao || ocupado()) return false;
      if (!podeRecarregar(novaVersao, jaAberta())) return false;
      try {
        sessionStorage.setItem(RECARGA, JSON.stringify({ versao: novaVersao, em: Date.now() }));
      } catch {}
      return true;
    };

    const atualizar = (forcar = false) => {
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const virouDia = diaLocal() !== dia;
      if (!forcar && !virouDia && Date.now() - ultima < MIN_INTERVALO) return;
      // saiu versão nova: os números vêm com ela. Pedir só os números já abriria a versão nova (o Next recarrega a
      // tela quando a versão do servidor mudou), e isso não pode acontecer no meio do que a pessoa está fazendo.
      if (novaVersao) {
        if ((forcar || virouDia || Date.now() - ultimaAcao >= PARADO) && marcarRecarga()) window.location.reload();
        return;
      }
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

    const voltou = async () => {
      if (document.visibilityState !== "visible") return;
      // voltou depois de um tempo fora: se saiu versão nova, abre a nova (a tela recarrega como ao abrir o app)
      const ficouFora = saiuEm > 0 && Date.now() - saiuEm >= FORA_MINIMO;
      saiuEm = 0;
      await conferirVersao(ficouFora);
      if (ficouFora && novaVersao && document.visibilityState === "visible" && marcarRecarga()) {
        window.location.reload();
        return;
      }
      atualizar();
    };

    const visibilidade = () => {
      if (document.visibilityState === "hidden") saiuEm = Date.now();
      else void voltou();
    };

    // a novidade chegou com a pessoa usando: a próxima troca de tela já abre a versão nova
    const clique = (e: MouseEvent) => {
      const alvo = e.target as Element | null;
      if (alvo instanceof HTMLInputElement && alvo.type === "file") {
        arquivoEm = Date.now();
        return;
      }
      if (!novaVersao || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = alvo?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const destino = linkDeTela(a.getAttribute("href") ?? "", window.location.href, window.location.origin);
      if (!destino || !marcarRecarga()) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.assign(destino);
    };

    const digitou = (e: Event) => {
      ultimaAcao = Date.now();
      const el = e.target;
      if ((el instanceof HTMLInputElement && el.type !== "file") || el instanceof HTMLTextAreaElement) editados.add(el);
    };
    const enviou = (e: Event) => {
      const f = e.target;
      if (!(f instanceof HTMLFormElement)) return;
      for (const el of [...editados]) if (f.contains(el)) editados.delete(el);
    };
    const agiu = () => {
      ultimaAcao = Date.now();
    };
    const escolheuArquivo = (e: Event) => {
      if (e.target instanceof HTMLInputElement && e.target.type === "file") arquivoEm = 0;
    };

    const voltouFoco = () => void voltou();
    const aCada = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (novaVersao || Date.now() - ultima >= PERIODO) void conferirVersao().then(() => atualizar());
    }, 30_000);
    document.addEventListener("visibilitychange", visibilidade);
    window.addEventListener("focus", voltouFoco);
    window.addEventListener("pageshow", voltouFoco);
    window.addEventListener("online", voltouFoco);
    document.addEventListener("click", clique, true);
    document.addEventListener("input", digitou, true);
    document.addEventListener("submit", enviou, true);
    document.addEventListener("change", escolheuArquivo, true);
    document.addEventListener("pointerdown", agiu, true);
    document.addEventListener("keydown", agiu, true);
    agendarMeiaNoite();
    // ao abrir: confere uma vez (se a tela veio de uma cópia guardada, a próxima volta já abre a nova)
    void conferirVersao(true);
    return () => {
      clearInterval(aCada);
      if (meiaNoite) clearTimeout(meiaNoite);
      document.removeEventListener("visibilitychange", visibilidade);
      window.removeEventListener("focus", voltouFoco);
      window.removeEventListener("pageshow", voltouFoco);
      window.removeEventListener("online", voltouFoco);
      document.removeEventListener("click", clique, true);
      document.removeEventListener("input", digitou, true);
      document.removeEventListener("submit", enviou, true);
      document.removeEventListener("change", escolheuArquivo, true);
      document.removeEventListener("pointerdown", agiu, true);
      document.removeEventListener("keydown", agiu, true);
    };
  }, [router]);

  return null;
}
