"use client";
import { useActionState, useState } from "react";
import { loginAction } from "@/app/actions";
import { EntrarComFaceId, useFaceIdDisponivel } from "@/components/FaceId";

export function LoginForm({ volta, faceId, pessoas = false }: { volta: string; faceId: boolean; pessoas?: boolean }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const comFaceId = useFaceIdDisponivel() && faceId;
  const [usarSenha, setUsarSenha] = useState(false);
  const senhaVisivel = !comFaceId || usarSenha || Boolean(state?.erro);
  return (
    <div className="stack">
      {comFaceId ? (
        <EntrarComFaceId volta={volta} />
      ) : (
        <div className="stack login-topo">
          <img src="/icons/icon-192.png" alt="" className="logo" />
          <div>
            <h1 style={{ margin: 0, fontSize: 22 }}>Meu Banqueiro</h1>
            <div className="muted small">Acesso só seu.</div>
          </div>
        </div>
      )}
      {senhaVisivel ? (
        <form action={action} className="stack">
          <input type="hidden" name="volta" value={volta} />
          {pessoas && (
            <label className="field">
              <span>Usuário</span>
              <input className="input" name="usuario" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="em branco para o administrador" autoFocus={!comFaceId || usarSenha} />
            </label>
          )}
          <label className="field">
            <span>Senha</span>
            <input className="input" type="password" name="senha" autoComplete="current-password" autoFocus={!pessoas && (!comFaceId || usarSenha)} required />
          </label>
          {state?.erro && <div className="notice">{state.erro}</div>}
          <button className={comFaceId ? "btn block" : "btn primary block"} disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
        </form>
      ) : (
        <button type="button" className="btn block" onClick={() => setUsarSenha(true)}>Usar senha</button>
      )}
    </div>
  );
}
