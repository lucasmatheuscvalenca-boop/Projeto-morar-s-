"use client";
import { Logo } from "./Marca";
// Entrar com Face ID ou digital (passkeys). O servidor está em /api/webauthn.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  browserSupportsWebAuthn, sendSignal, startAuthentication, startRegistration,
  type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { IconFaceId } from "./icons";

const SEM_CONEXAO = "Sem conexão. Tente de novo.";

type Preparo<T> = { opcoes: T; em: number } | { erro: string; em: number };

/**
 * Busca o pedido para o aparelho antes do toque: no iPhone o Face ID só abre se for chamado
 * logo depois do toque, sem esperar a internet. Cada pedido vale uma vez e por até 5 minutos.
 */
function usePreparo<T>(url: string, ligado: boolean) {
  const atual = useRef<Promise<Preparo<T>> | null>(null);
  const buscar = useCallback(() => {
    atual.current = fetch(url, { method: "POST" })
      .then(async (r): Promise<Preparo<T>> => {
        const j = await r.json().catch(() => ({}));
        return r.ok && j.opcoes ? { opcoes: j.opcoes as T, em: Date.now() } : { erro: String(j.erro ?? "Não deu certo. Tente de novo."), em: Date.now() };
      })
      .catch((): Preparo<T> => ({ erro: SEM_CONEXAO, em: Date.now() }));
    return atual.current;
  }, [url]);
  useEffect(() => {
    if (ligado && !atual.current) buscar();
  }, [ligado, buscar]);
  const pegar = useCallback(async () => {
    let p = await (atual.current ?? buscar());
    if ("erro" in p || Date.now() - p.em > 4 * 60_000) p = await buscar();
    atual.current = null;
    return p;
  }, [buscar]);
  return { pegar, buscar };
}

/** Diz se este navegador aceita Face ID/digital para entrar (depois de abrir a página). */
export function useFaceIdDisponivel(): boolean {
  const [ok, setOk] = useState(true);
  useEffect(() => setOk(browserSupportsWebAuthn()), []);
  return ok;
}

/** Botão da tela de entrada. */
export function EntrarComFaceId({ volta }: { volta: string }) {
  const ERRO = "Não deu certo. Tente de novo ou use a senha.";
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const preparo = usePreparo<PublicKeyCredentialRequestOptionsJSON>("/api/webauthn/entrada/opcoes", true);

  async function entrar() {
    setBusy(true);
    setErro(null);
    let entrou = false;
    try {
      const p = await preparo.pegar();
      if ("erro" in p) return setErro(p.erro);
      let resposta;
      try {
        resposta = await startAuthentication({ optionsJSON: p.opcoes });
      } catch {
        return setErro(ERRO); // cancelou ou o aparelho não confirmou
      }
      const r = await fetch("/api/webauthn/entrada/verificar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resposta, volta }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) {
        // a chave foi removida em Ajustes: pede ao aparelho para não oferecê-la mais
        if (j.desconhecida) sendSignal({ signalName: "unknownCredential", rpID: p.opcoes.rpId ?? location.hostname, credentialID: resposta.id }).catch(() => {});
        return setErro(j.erro ?? ERRO);
      }
      entrou = true;
      window.location.replace(j.volta || "/");
    } catch {
      setErro("Sem conexão. Tente de novo ou use a senha.");
    } finally {
      if (!entrou) {
        setBusy(false);
        preparo.buscar();
      }
    }
  }

  const [aparelho, setAparelho] = useState<"iphone" | "android" | "outro">("iphone");
  useEffect(() => {
    const ua = navigator.userAgent;
    setAparelho(/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iphone" : /Android/.test(ua) ? "android" : "outro");
  }, []);
  const rotulo = aparelho === "android" ? "Entrar com a digital" : "Entrar com Face ID";
  const dica = aparelho === "android" ? "Toque e use a digital para entrar" : aparelho === "iphone" ? "Olhe para o iPhone para entrar" : "Use o Face ID ou a digital do aparelho";

  return (
    <div className="stack faceid-entrar" style={{ gap: 14 }}>
      <button type="button" className="faceid-hero" onClick={entrar} disabled={busy} aria-label={rotulo}>
        <span className={`faceid-glifo ${busy ? "lendo" : ""}`}><IconFaceIdGrande /></span>
        <Logo altura={28} className="logo-faceid" />
        <span className="muted small">{busy ? "Conferindo…" : dica}</span>
      </button>
      <button type="button" className="btn primary block faceid" onClick={entrar} disabled={busy}>
        <IconFaceId />
        {busy ? "Entrando…" : rotulo}
      </button>
      {erro && <div className="notice">{erro}</div>}
    </div>
  );
}

/** O símbolo grande da tela de entrada. */
function IconFaceIdGrande() {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 20V12a6 6 0 0 1 6-6h8M44 6h8a6 6 0 0 1 6 6v8M58 44v8a6 6 0 0 1-6 6h-8M20 58h-8a6 6 0 0 1-6-6v-8" />
      <path d="M22 24v4M42 24v4M32 24v12h-3M24 44c5 4 11 4 16 0" />
    </svg>
  );
}

/** Ajustes → Face ID e digital: ativa neste aparelho. */
export function AtivarFaceId() {
  const ERRO = "Não deu certo. Tente de novo.";
  const router = useRouter();
  const disponivel = useFaceIdDisponivel();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  // só prepara quando o bloco dos Ajustes é aberto
  const caixa = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const d = caixa.current?.closest("details");
    if (!d) return setAberto(true);
    const ver = () => d.open && setAberto(true);
    ver();
    d.addEventListener("toggle", ver);
    return () => d.removeEventListener("toggle", ver);
  }, [disponivel]);
  const preparo = usePreparo<PublicKeyCredentialCreationOptionsJSON>("/api/webauthn/registro/opcoes", disponivel && aberto);

  async function ativar() {
    setBusy(true);
    setMsg(null);
    try {
      const p = await preparo.pegar();
      if ("erro" in p) return setMsg({ ok: false, texto: p.erro });
      let resposta;
      try {
        resposta = await startRegistration({ optionsJSON: p.opcoes });
      } catch (e) {
        const jaTem = (e as { code?: string } | null)?.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED";
        return setMsg({ ok: false, texto: jaTem ? "Este aparelho já está ativado." : ERRO });
      }
      const r = await fetch("/api/webauthn/registro/verificar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resposta, toque: navigator.maxTouchPoints > 1 }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) return setMsg({ ok: false, texto: j.erro ?? ERRO });
      setMsg({ ok: true, texto: j.msg });
      router.refresh();
    } catch {
      setMsg({ ok: false, texto: SEM_CONEXAO });
    } finally {
      setBusy(false);
      preparo.buscar();
    }
  }

  if (!disponivel) return <div className="notice">Este navegador não aceita Face ID nem digital. No iPhone use o Safari; no Android, o Chrome.</div>;
  return (
    <div className="stack" style={{ gap: 8 }} ref={caixa}>
      <button type="button" className="btn primary" onClick={ativar} disabled={busy} style={{ justifySelf: "start" }}>
        {busy ? "Ativando…" : "Ativar neste aparelho"}
      </button>
      {msg && <div className={msg.ok ? "ok" : "notice"}>{msg.texto}</div>}
    </div>
  );
}
