"use client";
import { useFormStatus } from "react-dom";
import { IconCheck } from "./icons";

/**
 * Círculo de pagar: marca na hora (antes ficava parado até o servidor responder, o que convidava a tocar de novo
 * e desmarcar) e fica travado enquanto grava. Vibra de leve ao marcar (Android).
 */
export function Tick({ on, label }: { on: boolean; label: string }) {
  const { pending } = useFormStatus();
  const marcado = pending ? !on : on;
  return (
    <button
      className={`tick ${marcado ? "on" : ""}`}
      aria-label={label}
      aria-pressed={marcado}
      aria-busy={pending || undefined}
      disabled={pending}
      onClick={() => {
        if (!on) navigator.vibrate?.(14);
      }}
    >
      {marcado && <IconCheck />}
    </button>
  );
}
