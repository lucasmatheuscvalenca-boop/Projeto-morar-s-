"use client";
import { useActionState, useState } from "react";
import { novaSenhaAction } from "../senha-actions";

export function NovaSenha({ token }: { token: string }) {
  const [state, action, pending] = useActionState(novaSenhaAction, undefined);
  const [ver, setVer] = useState(false);
  return (
    <form action={action}>
      <input type="hidden" name="t" value={token} />
      <label className="s-campo">
        Senha nova
        <input name="senha" type={ver ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={200} required autoFocus />
        <small>Pelo menos 8 caracteres.</small>
      </label>
      <label className="s-campo">
        Repita a senha
        <input name="de-novo" type={ver ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={200} required />
      </label>
      <label className="s-aceito">
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
        <span>Mostrar o que eu digitei</span>
      </label>
      {state?.erro && <div className="s-erro" role="alert">{state.erro}</div>}
      <button className="s-btn cheio s-largo" disabled={pending}>{pending ? "Salvando…" : "Salvar e entrar"}</button>
    </form>
  );
}
