"use client";
import { IconCheck } from "./icons";

/** Círculo de pagar: vibra de leve ao marcar (Android). */
export function Tick({ on, label }: { on: boolean; label: string }) {
  return (
    <button
      className={`tick ${on ? "on" : ""}`}
      aria-label={label}
      aria-pressed={on}
      onClick={() => {
        if (!on) navigator.vibrate?.(14);
      }}
    >
      {on && <IconCheck />}
    </button>
  );
}
