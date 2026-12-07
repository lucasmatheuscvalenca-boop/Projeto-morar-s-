"use client";
// Computador: o índice dos Ajustes fica à esquerda e, à direita, só o bloco escolhido (como nos ajustes do Mac).
// No celular nada muda: a lista de blocos que abrem no lugar.
import { useEffect, useState } from "react";

const PC = "(min-width: 1101px)";

export function AjustesNav() {
  const [itens, setItens] = useState<{ id: string; nome: string }[]>([]);
  const [atual, setAtual] = useState<string | null>(null);

  const abrir = (id: string, rolar: boolean) => {
    const d = document.getElementById(id);
    if (!(d instanceof HTMLDetailsElement)) return;
    if (window.matchMedia(PC).matches) {
      for (const b of document.querySelectorAll<HTMLDetailsElement>("main details.bloco[id]")) b.open = b === d;
      window.scrollTo({ top: 0 });
    } else {
      d.open = true;
      if (rolar) d.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    setAtual(id);
  };

  useEffect(() => {
    const blocos = [...document.querySelectorAll<HTMLDetailsElement>("main details.bloco[id]")];
    setItens(blocos.map((b) => ({ id: b.id, nome: b.querySelector("summary > span")?.textContent?.replace(/\s*\(.*\)$/, "") ?? b.id })));
    const lados = document.querySelector(".ajustes-lados");
    const mq = window.matchMedia(PC);
    const modo = () => {
      if (mq.matches) {
        lados?.setAttribute("data-um", "1");
        // um bloco sempre aberto: o do endereço (#backup, de um aviso) ou o primeiro
        const alvo = location.hash.slice(1);
        abrir(blocos.some((b) => b.id === alvo) ? alvo : blocos.find((b) => b.open)?.id ?? blocos[0]?.id, false);
      } else lados?.removeAttribute("data-um");
    };
    modo();
    if (!mq.matches && location.hash) abrir(location.hash.slice(1), true);
    mq.addEventListener("change", modo);
    // já nos Ajustes e veio um link para um bloco (ex.: "Trocar a foto", no menu): abre esse bloco
    const hash = () => {
      const alvo = location.hash.slice(1);
      if (blocos.some((b) => b.id === alvo)) abrir(alvo, true);
    };
    window.addEventListener("hashchange", hash);
    return () => {
      mq.removeEventListener("change", modo);
      window.removeEventListener("hashchange", hash);
    };
  }, []);

  if (!itens.length) return <nav className="ajustes-nav" aria-label="Índice dos ajustes" />;
  return (
    <nav className="ajustes-nav sub-lado" aria-label="Índice dos ajustes">
      {itens.map((i) => (
        <a
          key={i.id}
          href={`#${i.id}`}
          className={i.id === atual ? "on" : ""}
          aria-current={i.id === atual ? "true" : undefined}
          onClick={(e) => {
            e.preventDefault();
            history.replaceState(null, "", `#${i.id}`);
            abrir(i.id, true);
          }}
        >
          {i.nome}
        </a>
      ))}
    </nav>
  );
}
