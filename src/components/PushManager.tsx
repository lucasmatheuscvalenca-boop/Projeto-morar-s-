"use client";
import { useEffect, useState } from "react";

function keyToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "carregando" | "sem-suporte" | "instalar-ios" | "negado" | "desligado" | "ligado";

/** Estado e ações das notificações neste aparelho (usado em Ajustes e no cartão da tela principal). */
export function usePush(publicKey: string | null) {
  const [state, setState] = useState<State>("carregando");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState(ios && !standalone ? "instalar-ios" : "sem-suporte");
        return;
      }
      if (Notification.permission === "denied") return setState("negado");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "ligado" : "desligado");
      // confere uma vez por abertura que este aparelho está na conta de quem entrou (e só nela)
      if (sub && Notification.permission === "granted" && sessionStorage.getItem("mb:push-conferido") !== "1") {
        sessionStorage.setItem("mb:push-conferido", "1");
        fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) }).catch(() => {});
      }
    })().catch(() => setState("sem-suporte"));
  }, []);

  async function ligar() {
    if (!publicKey) return;
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "negado" : "desligado");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) }));
      const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!r.ok) throw new Error("falha ao salvar");
      setState("ligado");
      await fetch("/api/push/teste", { method: "POST" });
      setMsg("Pronto! Uma notificação de teste foi enviada.");
    } catch (e) {
      setMsg("Não consegui ligar as notificações neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  async function desligar() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("desligado");
      setMsg(null);
    } finally {
      setBusy(false);
    }
  }

  async function testar() {
    setBusy(true);
    const r = await fetch("/api/push/teste", { method: "POST" }).then((x) => x.json()).catch(() => null);
    setMsg(r?.enviados ? `Enviada para ${r.enviados} ${r.enviados === 1 ? "aparelho" : "aparelhos"}.` : "Nenhum aparelho recebeu.");
    setBusy(false);
  }
  return { state, msg, busy, ligar, desligar, testar };
}

export function PushManager({ publicKey }: { publicKey: string | null }) {
  const { state, msg, busy, ligar, desligar, testar } = usePush(publicKey);
  if (!publicKey) return <div className="notice">Falta configurar as chaves VAPID no servidor (veja o README).</div>;
  if (state === "carregando") return <div className="muted small">Verificando…</div>;
  if (state === "instalar-ios")
    return (
      <div className="notice">
        No iPhone, as notificações só funcionam com o app na Tela de Início: toque em <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>, abra o app por lá e volte aqui.
      </div>
    );
  if (state === "sem-suporte") return <div className="notice">Este navegador não aceita notificações. No Android use o Chrome ou o Samsung Internet.</div>;
  if (state === "negado") return <div className="notice">As notificações foram bloqueadas. Libere nas configurações do navegador/aparelho para este site e recarregue.</div>;

  return (
    <div className="stack">
      {state === "ligado" ? <div className="ok">Notificações ligadas neste aparelho.</div> : <div className="muted small">Receba os avisos das contas, do mês novo e os lembretes para anotar o dia.</div>}
      <div className="btns">
        {state === "ligado" ? (
          <>
            <button className="btn small" onClick={testar} disabled={busy}>Enviar teste</button>
            <button className="btn small danger" onClick={desligar} disabled={busy}>Desligar</button>
          </>
        ) : (
          <button className="btn primary" onClick={ligar} disabled={busy}>Ligar notificações</button>
        )}
      </div>
      {msg && <div className="small muted">{msg}</div>}
    </div>
  );
}

/** Cartão na tela principal enquanto este aparelho não recebe os avisos. */
export function AvisosCartao({ publicKey }: { publicKey: string | null }) {
  const { state, msg, busy, ligar } = usePush(publicKey);
  const [escondido, setEscondido] = useState(false);
  useEffect(() => {
    try {
      const ate = Number(localStorage.getItem("mb:avisos-depois") ?? 0);
      if (ate > Date.now()) setEscondido(true);
    } catch {}
  }, []);
  if (!publicKey || escondido || state === "carregando" || state === "ligado" || state === "sem-suporte") return null;
  const depois = () => {
    try {
      localStorage.setItem("mb:avisos-depois", String(Date.now() + 24 * 3600_000));
    } catch {}
    setEscondido(true);
  };
  return (
    <div className="avisos-cartao" role="region" aria-label="Avisos">
      <b>Ative os avisos</b>
      {state === "instalar-ios" ? (
        <span className="sub">No iPhone, os avisos só chegam com o app na Tela de Início: toque em <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b> e abra o app por lá.</span>
      ) : state === "negado" ? (
        <span className="sub">Os avisos estão bloqueados neste aparelho. Libere nos ajustes do celular, em Notificações, e abra o app de novo.</span>
      ) : (
        <span className="sub">Eu te lembro das contas e de anotar os gastos, de 2 em 2 horas, até você atualizar o dia.</span>
      )}
      <div className="btns">
        {state === "desligado" && <button type="button" className="btn primary" onClick={ligar} disabled={busy}>{busy ? "Ativando…" : "Ativar avisos"}</button>}
        <button type="button" className="btn" onClick={depois}>Agora não</button>
      </div>
      {msg && <span className="sub">{msg}</span>}
    </div>
  );
}
