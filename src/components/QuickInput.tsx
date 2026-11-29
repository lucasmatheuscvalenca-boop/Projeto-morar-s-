"use client";
import { useActionState, useEffect, useRef } from "react";
import { runQuickAction } from "@/app/actions";
import { ComValores } from "./Valor";

export function QuickInput({ placeholder = "Ex.: gastei 45,90 no mercado" }: { placeholder?: string }) {
  const [state, action, pending] = useActionState(runQuickAction, { reply: null as string | null, n: 0 });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.n) ref.current?.reset();
  }, [state.n]);
  return (
    <form ref={ref} action={action} className="stack">
      <div className="row">
        <input className="input grow" name="texto" placeholder={placeholder} autoComplete="off" enterKeyHint="send" aria-label="Lançamento rápido" required />
        <button className="btn primary" disabled={pending}>{pending ? "…" : "Anotar"}</button>
      </div>
      {state.reply && <div className="reply"><ComValores texto={state.reply.replace(/[*_]/g, "")} /></div>}
    </form>
  );
}
