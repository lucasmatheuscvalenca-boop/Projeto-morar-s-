"use client";
import { useActionState } from "react";
import { importAction } from "@/app/actions";

export function ImportForm() {
  const [state, action, pending] = useActionState(importAction, undefined);
  return (
    <form action={action} className="stack" onSubmit={(e) => { if (!confirm("Importar vai SUBSTITUIR todos os dados atuais pelos do arquivo. Continuar?")) e.preventDefault(); }}>
      <input className="input" type="file" name="arquivo" accept="application/json,.json" />
      <button className="btn small" disabled={pending}>{pending ? "Importando…" : "Importar backup"}</button>
      {state?.msg && <div className="ok">{state.msg}</div>}
      {state?.erro && <div className="notice">{state.erro}</div>}
    </form>
  );
}
