"use client";
import { useLayoutEffect } from "react";

/**
 * A entrada e o cadastro são sempre escuros, na cor do app, mesmo com o aparelho no claro. Quando a página abre por
 * inteiro quem escurece é o layout; aqui é a chegada sem recarregar (do site para "Entrar" ou "Criar conta").
 * Ao sair, volta para a aparência que a pessoa escolheu.
 */
export function SempreEscuro({ volta }: { volta: string }) {
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset.theme = "escuro";
    return () => { raiz.dataset.theme = volta; };
  }, [volta]);
  return null;
}
