"use client";
import { LimparAoSair } from "@/components/SemInternet";
import { useActionState, useState } from "react";
import { loginAction } from "@/app/actions";
import { EntrarComFaceId, useFaceIdDisponivel } from "@/components/FaceId";
import { Logo } from "@/components/Marca";
import { BotaoGoogle } from "@/components/BotaoGoogle";

export function LoginForm({ volta, faceId, pessoas = false, google = false, googleFalhou = false }: { volta: string; faceId: boolean; pessoas?: boolean; google?: boolean; googleFalhou?: boolean }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const comFaceId = useFaceIdDisponivel() && faceId;
  const [usarSenha, setUsarSenha] = useState(false);
  const senhaVisivel = !comFaceId || usarSenha || Boolean(state?.erro);
  return (
    <div className="stack">
      <LimparAoSair />
      {comFaceId ? (
        <EntrarComFaceId volta={volta} />
      ) : (
        <div className="stack login-topo">
          <h1 className="logo-titulo"><Logo altura={40} /></h1>
          <div className="muted small">Acesso só seu.</div>
        </div>
      )}
      {google && <><BotaoGoogle href="/api/google/ir?modo=entrar">Entrar com Google</BotaoGoogle><p className="g-ou" style={{ margin: 0 }}>ou</p></>}
      {googleFalhou && <div className="notice">Não deu para entrar com o Google agora. Tente de novo ou use a senha.</div>}
      {senhaVisivel ? (
        <form action={action} className="stack">
          <input type="hidden" name="volta" value={volta} />
          {pessoas && (
            <label className="field">
              <span>Usuário ou WhatsApp</span>
              <input className="input" name="usuario" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="seu usuário ou número" autoFocus={!comFaceId || usarSenha} />
            </label>
          )}
          <label className="field">
            <span>Senha</span>
            <input className="input" type="password" name="senha" autoComplete="current-password" autoFocus={!pessoas && (!comFaceId || usarSenha)} required />
          </label>
          {state?.erro && <div className="notice">{state.erro}</div>}
          <button className={comFaceId ? "btn block" : "btn primary block"} disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
          {pessoas && <a href="/login/esqueci" className="muted small" style={{ textAlign: "center", textDecoration: "underline", minHeight: 44, display: "grid", placeItems: "center" }}>Esqueci minha senha</a>}
        </form>
      ) : (
        <button type="button" className="btn block" onClick={() => setUsarSenha(true)}>Usar senha</button>
      )}
      <div className="muted small" style={{ textAlign: "center" }}>Ainda não tem conta? <a href="/comecar" style={{ textDecoration: "underline" }}>Criar agora</a></div>
    </div>
  );
}
