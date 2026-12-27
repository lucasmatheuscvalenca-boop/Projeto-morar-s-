"use client";
// O movimento do site: o que aparece ao rolar, o número que desce e o botão que acompanha no celular.
// Nada aqui escuta a rolagem: quem avisa o que entrou na tela é o próprio navegador (IntersectionObserver).
// Sem isto (ou com "reduzir movimento" ligado), a página fica parada e completa.
import { useEffect } from "react";

export function Movimento() {
  useEffect(() => {
    // o app instalado na tela de início não mostra o site: vai direto para a entrada
    if (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone) {
      window.location.replace("/login");
      return;
    }
    const raiz = document.querySelector<HTMLElement>(".bq");
    if (!raiz) return;

    // a barra do celular: some enquanto houver outro "Criar minha conta" na tela (na abertura, no preço e no fecho)
    const barra = raiz.querySelector<HTMLElement>("[data-barra]");
    const naTela = new Set<Element>();
    const botoes = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) naTela.add(e.target); else naTela.delete(e.target);
      barra?.classList.toggle("vis", naTela.size === 0);
    });
    for (const b of raiz.querySelectorAll("[data-criar], .bq-pe")) if (!barra?.contains(b)) botoes.observe(b);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => botoes.disconnect();
    raiz.classList.add("mov");

    const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    /** O número sai do valor de antes do gasto e desce até o de depois. */
    const descer = (el: HTMLElement, espera: number) => {
      const de = Number(el.dataset.de), ate = Number(el.dataset.ate);
      const t0 = performance.now() + espera;
      const passo = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - t0) / 900));
        el.textContent = fmt(de + (ate - de) * (1 - Math.pow(1 - k, 4)));
        if (k < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    };
    const visto = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          visto.unobserve(e.target);
          e.target.classList.add("visto");
          e.target.querySelectorAll<HTMLElement>("[data-de]").forEach((el, i) => descer(el, 350 + i * 700));
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    raiz.querySelectorAll("[data-ver]").forEach((el) => visto.observe(el));
    return () => {
      botoes.disconnect();
      visto.disconnect();
      raiz.classList.remove("mov");
    };
  }, []);
  return null;
}
