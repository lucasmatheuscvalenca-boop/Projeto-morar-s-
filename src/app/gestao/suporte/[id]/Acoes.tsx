"use client";
import { useActionState, useEffect, useRef } from "react";
import { devolverPedidoAction, responderPedidoAction } from "@/app/suporte-actions";

export function Responder({ id }: { id: string }) {
  const [state, action, pending] = useActionState(responderPedidoAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.msg) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={action} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      <label className="field"><span>Responder (a pessoa recebe um aviso no celular)</span><textarea className="input" name="texto" rows={3} maxLength={1000} required /></label>
      <button className="btn primary" disabled={pending}>{pending ? "Enviando…" : "Responder"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

/** Devolver mexe em dinheiro de verdade: pede a palavra DEVOLVER antes. */
export function Devolver({ id, valor }: { id: string; valor: string }) {
  const [state, action, pending] = useActionState(devolverPedidoAction, undefined);
  if (state?.msg) return <div className="ok">{state.msg}</div>;
  return (
    <details className="g-devolver">
      <summary className="btn">Devolver {valor}</summary>
      <form action={action} className="stack" style={{ gap: 8, marginTop: 10 }}>
        <input type="hidden" name="id" value={id} />
        <div className="muted">Faz o estorno no Asaas, tira do acesso o período desse pagamento e avisa a pessoa. Não dá para desfazer. As taxas do Asaas não voltam para você.</div>
        <label className="field"><span>Para confirmar, digite DEVOLVER</span><input className="input" name="confirma" autoComplete="off" autoCapitalize="characters" required /></label>
        <button className="btn danger" disabled={pending}>{pending ? "Devolvendo…" : `Devolver ${valor} agora`}</button>
        {state?.erro && <div className="notice">{state.erro}</div>}
      </form>
    </details>
  );
}
