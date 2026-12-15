"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { abrirPedidoAction, escreverPedidoAction } from "@/app/suporte-actions";

/** Motivo primeiro: um toque escolhe o assunto; depois é só contar o que houve. */
export function NovoPedido({ motivos, pagamento }: { motivos: { id: string; rotulo: string }[]; pagamento: { linha: string; nota: string } | null }) {
  const [state, action, pending] = useActionState(abrirPedidoAction, undefined);
  const [motivo, setMotivo] = useState<string | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (motivo) campo.current?.focus(); }, [motivo]);
  if (state?.msg) return <div className="ok">{state.msg}</div>;
  const dinheiro = motivo === "devolver" || motivo === "cobranca" || motivo === "nao_reconheco";
  return (
    <form action={action} className="g-novo">
      <div className="g-motivos" role="radiogroup" aria-label="Motivo">
        {motivos.map((m) => (
          <label key={m.id} className={motivo === m.id ? "on" : ""}>
            <input type="radio" name="motivo" value={m.id} checked={motivo === m.id} onChange={() => setMotivo(m.id)} required />
            <span>{m.rotulo}</span>
            <i aria-hidden>›</i>
          </label>
        ))}
      </div>
      {motivo && (
        <>
          {dinheiro && pagamento && (
            <div className="g-pag">
              <small>O pagamento vai junto, sozinho</small>
              <b>{pagamento.linha}</b>
              <span>{pagamento.nota}</span>
            </div>
          )}
          <label className="field">
            <span>Conte o que aconteceu</span>
            <textarea ref={campo} className="input" name="texto" rows={4} maxLength={1000} required placeholder={dinheiro ? "Ex.: fui cobrado duas vezes este mês" : "Escreva aqui"} />
          </label>
          <button className="btn primary block" disabled={pending}>{pending ? "Enviando…" : "Enviar"}</button>
        </>
      )}
      {state?.erro && <div className="notice">{state.erro}</div>}
    </form>
  );
}

/** Escrever mais num pedido que já existe. */
export function Escrever({ id }: { id: string }) {
  const [state, action, pending] = useActionState(escreverPedidoAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state && !state.erro) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={action} className="g-escrever">
      <input type="hidden" name="id" value={id} />
      <input className="input" name="texto" maxLength={1000} required placeholder="Escreva aqui" autoComplete="off" aria-label="Mensagem" />
      <button className="btn primary" disabled={pending}>{pending ? "…" : "Enviar"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
    </form>
  );
}
