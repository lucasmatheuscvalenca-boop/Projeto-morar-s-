"use client";
import { useActionState } from "react";
import { trocarMeuZapAction } from "@/app/acesso-actions";

export function TrocarNumero() {
  const [state, action, pending] = useActionState(trocarMeuZapAction, undefined);
  return (
    <details style={{ marginTop: 12 }}>
      <summary style={{ cursor: "pointer", fontSize: 14.5, textDecoration: "underline", padding: "8px 0" }}>O número está errado? Trocar</summary>
      <form action={action}>
        <label className="s-campo" style={{ marginTop: 8 }}>WhatsApp com DDD<input name="whatsapp" inputMode="tel" autoComplete="tel-national" placeholder="(81) 99999-0000" required /></label>
        <button className="s-btn claro pequeno" disabled={pending} style={{ marginTop: 10 }}>{pending ? "Salvando…" : "Salvar número"}</button>
        {state?.erro && <div className="s-erro">{state.erro}</div>}
        {state?.ok && <p style={{ fontSize: 14.5, marginTop: 10 }}>Número trocado. É com ele que você entra no app.</p>}
      </form>
    </details>
  );
}
