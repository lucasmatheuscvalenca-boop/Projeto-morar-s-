"use client";

// Anota, uma vez, que a pessoa abriu o app pelo ícone da tela de início (é a bolinha "Na tela" da Gestão e do Início).
import { useEffect } from "react";
import { naTelaAction } from "@/app/acesso-actions";

export function NaTela() {
  useEffect(() => {
    const st = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (st) void naTelaAction().catch(() => undefined);
  }, []);
  return null;
}
