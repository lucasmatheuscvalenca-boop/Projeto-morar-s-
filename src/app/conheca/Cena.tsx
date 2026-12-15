"use client";
// Uma cena de exemplo que passa sozinha: cada pedaço marcado com data-passo aparece na sua vez,
// a cena fica um tempo completa, some e recomeça. Só anda com a cena na tela.
// Sem JavaScript ou com "reduzir movimento" ligado, tudo aparece parado e completo.
import { useEffect, useRef, type ReactNode } from "react";

export function Cena({ className, children }: { className?: string; children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const passos = Array.from(el.querySelectorAll<HTMLElement>("[data-passo]"));
    if (!passos.length) return;
    let n = 0, t: ReturnType<typeof setTimeout> | undefined, naTela = false;
    el.classList.add("anda");

    const proximo = () => {
      t = undefined;
      if (!naTela || document.hidden) return;
      if (n >= passos.length) {
        // fim: apaga tudo e recomeça
        passos.forEach((p) => { p.classList.remove("on", "dig"); delete p.dataset.feito; delete p.dataset.agora; });
        n = 0;
        t = setTimeout(proximo, 900);
        return;
      }
      const agora = passos[n];
      if ("digita" in agora.dataset) {
        // antes da resposta: os três pontinhos ou, se a cena disser, o que ele está fazendo, um passo de cada vez
        const fazendo = (agora.dataset.digita || "").split("|").filter(Boolean);
        const ja = Number(agora.dataset.feito || 0);
        if (ja < Math.max(1, fazendo.length)) {
          if (fazendo.length) agora.dataset.agora = fazendo[ja];
          agora.dataset.feito = String(ja + 1);
          agora.classList.add("dig");
          t = setTimeout(proximo, fazendo.length ? 950 : 1100);
          return;
        }
        delete agora.dataset.feito;
        delete agora.dataset.agora;
      }
      agora.classList.remove("dig");
      agora.classList.add("on");
      n++;
      const espera = n >= passos.length ? 3800 : Number(passos[n].dataset.passo) || 800;
      t = setTimeout(proximo, espera);
    };
    const ver = () => { if (naTela && !document.hidden && !t) t = setTimeout(proximo, 350); };
    const ob = new IntersectionObserver(([e]) => { naTela = e.isIntersecting; ver(); }, { threshold: 0.4 });
    ob.observe(el);
    document.addEventListener("visibilitychange", ver);
    return () => {
      ob.disconnect();
      document.removeEventListener("visibilitychange", ver);
      if (t) clearTimeout(t);
      el.classList.remove("anda");
      passos.forEach((p) => { p.classList.remove("on", "dig"); delete p.dataset.feito; delete p.dataset.agora; });
    };
  }, []);

  return <div className={className} ref={caixa} aria-hidden="true">{children}</div>;
}
