"use client";
import { useActionState } from "react";
import { loginAction } from "@/app/actions";
import { EntrarComFaceId, useFaceIdDisponivel } from "@/components/FaceId";

export function LoginForm({ volta, faceId }: { volta: string; faceId: boolean }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const comFaceId = useFaceIdDisponivel() && faceId;
  return (
    <div className="stack">
      {comFaceId && <EntrarComFaceId volta={volta} />}
      <form action={action} className="stack">
        <input type="hidden" name="volta" value={volta} />
        <label className="field">
          <span>Senha</span>
          <input className="input" type="password" name="senha" autoComplete="current-password" autoFocus={!comFaceId} required />
        </label>
        {state?.erro && <div className="notice">{state.erro}</div>}
        <button className={comFaceId ? "btn block" : "btn primary block"} disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}
