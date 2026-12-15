"use client";
// O movimento do site: o que aparece ao rolar, as cenas presas na tela e os números que contam.
// Sem isto (ou com "reduzir movimento" ligado), a página fica parada e completa.
import { useEffect } from "react";

export function Movimento() {
  useEffect(() => {
    // o app instalado na tela de início não mostra o site: vai direto para a entrada
    if (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone) {
      window.location.replace("/login");
      return;
    }
    const raiz = document.querySelector<HTMLElement>(".site");
    if (!raiz || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    raiz.classList.add("mov");

    const visto = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("visto");
          visto.unobserve(e.target);
          e.target.querySelectorAll<HTMLElement>("[data-conta]").forEach(contar);
          if (e.target instanceof HTMLElement && e.target.dataset.conta) contar(e.target);
        }
      },
      { threshold: 0.18, rootMargin: "0px 0px -6% 0px" },
    );
    raiz.querySelectorAll("[data-ver]").forEach((el) => visto.observe(el));

    function contar(el: HTMLElement) {
      if (el.dataset.contou) return;
      el.dataset.contou = "1";
      const alvo = Number(el.dataset.conta);
      const casas = Number(el.dataset.casas ?? 0);
      const t0 = performance.now();
      const dur = 1400;
      const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
      const passo = (t: number) => {
        const k = Math.min(1, (t - t0) / dur);
        el.textContent = fmt(alvo * (1 - Math.pow(1 - k, 4)));
        if (k < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    }

    const cenas = [...raiz.querySelectorAll<HTMLElement>("[data-cena]")];
    const paralaxes = [...raiz.querySelectorAll<HTMLElement>("[data-rola]")];
    const topo = raiz.querySelector<HTMLElement>(".s-topo");
    let pedido = 0;
    const medir = () => {
      pedido = 0;
      const h = window.innerHeight;
      topo?.classList.toggle("rolou", window.scrollY > 8);
      for (const c of cenas) {
        const r = c.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - h)));
        c.style.setProperty("--p", p.toFixed(4));
        const n = Number(c.dataset.cena);
        const passo = String(Math.min(n, 1 + Math.floor(p * n * 0.999)));
        if (c.dataset.passo !== passo) {
          c.dataset.passo = passo;
          c.querySelectorAll<HTMLElement>("[data-liga]").forEach((li) => li.classList.toggle("ligado", li.dataset.liga === passo));
        }
      }
      // 0 quando o bloco entra por baixo, 1 quando sai por cima
      for (const el of paralaxes) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > h + 200) continue;
        el.style.setProperty("--p", Math.min(1, Math.max(0, (h - r.top) / (h + r.height))).toFixed(4));
      }
    };
    const aoRolar = () => {
      if (!pedido) pedido = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", aoRolar, { passive: true });
    window.addEventListener("resize", aoRolar);
    return () => {
      window.removeEventListener("scroll", aoRolar);
      window.removeEventListener("resize", aoRolar);
      visto.disconnect();
      raiz.classList.remove("mov");
    };
  }, []);
  return null;
}
