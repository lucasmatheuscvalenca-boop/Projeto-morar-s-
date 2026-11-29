"use client";
import { useActionState } from "react";
import { loginAction } from "@/app/actions";

export function LoginForm({ volta }: { volta: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="volta" value={volta} />
      <label className="field">
        <span>Senha</span>
        <input className="input" type="password" name="senha" autoComplete="current-password" autoFocus required />
      </label>
      {state?.erro && <div className="notice">{state.erro}</div>}
      <button className="btn primary block" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
