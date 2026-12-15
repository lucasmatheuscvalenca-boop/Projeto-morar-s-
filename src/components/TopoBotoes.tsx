"use client";
import { useRouter } from "next/navigation";
import { IconAjuda, IconChevL, IconPontos } from "./icons";

/** "⋯": abre a folha com o resto do app (Agenda, Lançamentos, Contas fixas…). */
export function BotaoMenu({ claro = false }: { claro?: boolean }) {
  return (
    <button type="button" className={`menu-btn ${claro ? "claro" : ""}`} aria-label="Mais opções" title="Mais opções" onClick={() => window.dispatchEvent(new CustomEvent("mb:menu"))}>
      <IconPontos />
    </button>
  );
}

/** "?": repete o passo a passo do app. */
export function BotaoAjuda() {
  return (
    <button type="button" className="menu-btn ajuda-btn" aria-label="Ver o passo a passo de novo" title="Como usar" onClick={() => window.dispatchEvent(new CustomEvent("mb:passeio"))}>
      <IconAjuda />
    </button>
  );
}

/** Quantas telas a pessoa já abriu dentro do app nesta visita (o menu marca a cada troca de tela). */
let telas = 0;
export function marcarTela() {
  telas++;
}

/** Seta de voltar: volta para a tela de onde a pessoa veio (ou para `para`, se abriu direto). */
export function Voltar({ para }: { para: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="topo-voltar"
      aria-label="Voltar"
      onClick={() => {
        if (telas > 1) router.back();
        else router.push(para);
      }}
    >
      <IconChevL />
    </button>
  );
}
