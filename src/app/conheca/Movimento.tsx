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
    // cada cena guarda onde está (atual) e para onde vai (alvo): o atual persegue o alvo, e a rolagem fica macia
    const estado = cenas.map((c) => ({ c, atual: -1, alvo: 0, baloes: [...c.querySelectorAll<HTMLElement>("[data-b]")] }));
    let pedido = 0;
    const suave = (x: number) => x * x * (3 - 2 * x);
    const pintar = (e: (typeof estado)[number]) => {
      const { c, atual: p, baloes } = e;
      c.style.setProperty("--p", p.toFixed(4));
      // os balões entram um depois do outro entre 4% e 88% da rolagem
      const total = baloes.length;
      baloes.forEach((b, i) => {
        // os dois primeiros já estão lá quando a cena chega (quem pula direto para cá não vê um celular vazio)
        const ini = i < 2 ? -1 : 0.04 + ((i - 2) / Math.max(1, total - 2)) * 0.84;
        b.style.setProperty("--k", suave(Math.min(1, Math.max(0, (p - ini) / 0.07))).toFixed(3));
      });
      const n = Number(c.dataset.cena);
      const passo = String(Math.min(n, 1 + Math.floor(Math.max(0, (p - 0.04) / 0.84) * n * 0.999)));
      if (c.dataset.passo !== passo) {
        c.dataset.passo = passo;
        c.querySelectorAll<HTMLElement>("[data-liga]").forEach((li) => li.classList.toggle("ligado", li.dataset.liga === passo));
      }
    };
    const barra = document.querySelector<HTMLElement>("[data-barra]");
    const medir = () => {
      pedido = 0;
      const h = window.innerHeight;
      topo?.classList.toggle("rolou", window.scrollY > 8);
      // a barra do celular: aparece depois da abertura e some perto do fim, onde já há um botão grande
      const fim = document.documentElement.scrollHeight - window.scrollY - h;
      barra?.classList.toggle("vis", window.scrollY > h * 0.9 && fim > 700);
      let falta = false;
      for (const e of estado) {
        const r = e.c.getBoundingClientRect();
        e.alvo = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - h)));
        const antes = e.atual;
        e.atual = e.atual < 0 ? e.alvo : e.atual + (e.alvo - e.atual) * 0.16;
        if (Math.abs(e.alvo - e.atual) < 0.0008) e.atual = e.alvo;
        else falta = true;
        if (e.atual !== antes) pintar(e);
      }
      // 0 quando o bloco entra por baixo, 1 quando sai por cima
      for (const el of paralaxes) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > h + 200) continue;
        el.style.setProperty("--p", Math.min(1, Math.max(0, (h - r.top) / (h + r.height))).toFixed(4));
      }
      if (falta) pedido = requestAnimationFrame(medir);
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
      if (pedido) cancelAnimationFrame(pedido);
      visto.disconnect();
      raiz.classList.remove("mov");
    };
  }, []);
  return null;
}
