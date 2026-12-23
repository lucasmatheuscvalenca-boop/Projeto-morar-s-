"use client";
// A casca do app não pode usar redirect() quando a tela já está aberta (depois do login, ou quando o acesso acaba com o
// app aberto): o navegador guarda a casca, repete o redirecionamento sem parar e a pessoa vê uma tela em branco.
// Nesses casos a casca mostra só isto, que abre a tela certa do zero.
import { useEffect } from "react";

export function IrPara({ para }: { para: string }) {
  useEffect(() => { window.location.replace(para); }, [para]);
  return <p style={{ padding: 24 }}><a href={para}>Continuar</a></p>;
}
