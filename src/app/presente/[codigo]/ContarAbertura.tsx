"use client";
// Conta a abertura do link depois que a página aparece no navegador (a prévia do WhatsApp não roda isto).
import { useEffect, useRef } from "react";

export function ContarAbertura({ codigo }: { codigo: string }) {
  const foi = useRef(false);
  useEffect(() => {
    if (foi.current) return;
    foi.current = true;
    fetch("/api/presente/aberto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo }), keepalive: true }).catch(() => {});
  }, [codigo]);
  return null;
}
