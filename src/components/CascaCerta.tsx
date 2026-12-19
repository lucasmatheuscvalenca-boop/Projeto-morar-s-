"use client";
// O menu e a barra de baixo (a "casca") são decididos pelo servidor quando a página abre por inteiro.
// Numa troca de tela sem recarregar, a casca fica como estava: quem saía das boas-vindas (sem casca) chegava
// ao app sem a barra de baixo; quem ia dos Ajustes para a tela do plano levava o menu junto.
// Se a tela nova pede o contrário do que está na tela, abre a página por inteiro (uma vez: depois dela, o servidor já sabe o caminho).
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { precisaCasca } from "@/lib/casca";

export function CascaCerta({ caminho, casca, pode }: { caminho: string; casca: boolean; pode: boolean }) {
  const agora = usePathname() || "/";
  useEffect(() => {
    // só depois de uma troca sem recarregar (o servidor desenhou outro caminho) e só se a casca não bate
    if (!caminho || agora === caminho || precisaCasca(pode, agora) === casca) return;
    window.location.replace(window.location.href);
  }, [agora, caminho, casca, pode]);
  return null;
}
