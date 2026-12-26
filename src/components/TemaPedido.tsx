"use client";
// A aparência pedida na conversa ("deixa o app escuro"), pelo WhatsApp ou pelo app: cada aparelho aplica uma vez e
// guarda, como se a pessoa tivesse escolhido em Ajustes, Aparência. O servidor já desenha a tela certa na mesma visita.
import { useEffect } from "react";

export function TemaPedido({ id, em, cookie, marca, noAr }: { id: string; em: string; cookie: string; marca: string; /** a tela de agora segue a escolha (o site e a entrada são sempre escuros) */ noAr: boolean }) {
  useEffect(() => {
    const fim = `; path=/; max-age=${60 * 60 * 24 * 800}; samesite=lax`;
    document.cookie = `${cookie}=${id}${fim}`;
    document.cookie = `${marca}=${encodeURIComponent(em)}${fim}`;
    if (noAr) document.documentElement.dataset.theme = id;
  }, [id, em, cookie, marca, noAr]);
  return null;
}
