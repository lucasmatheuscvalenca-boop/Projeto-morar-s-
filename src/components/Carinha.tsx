"use client";
import { useEffect, useId, useRef } from "react";

// A carinha do banqueiro: uma bolinha verde-água com dois olhos que acompanham o mouse (ou o último toque).
// Ao clicar em qualquer lugar, ela olha para lá e dá um pulinho. De vez em quando pisca.
// Todas as carinhas da tela dividem os mesmos ouvintes (um só para a página inteira), sem renderizar de novo:
// a posição dos olhos vai direto em variáveis CSS.

const rostos = new Set<HTMLElement>();
let px = -1;
let py = -1;
let quadro = 0;
let ligado = false;
let parado: number | undefined;
let piscada: number | undefined;

/** Quanto os olhos andam (no desenho de 48 x 48). */
const ALCANCE = 5.4;

function desenhar() {
  quadro = 0;
  for (const el of rostos) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    let ox = 0;
    let oy = 0;
    if (px >= 0) {
      const dx = px - (r.left + r.width / 2);
      const dy = py - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        // perto, olha pouco; a partir de ~260px olha "até o canto do olho"
        const k = (Math.min(1, d / 260) * ALCANCE) / d;
        ox = dx * k;
        oy = dy * k * 0.85;
      }
    }
    el.style.setProperty("--ox", `${ox.toFixed(2)}px`);
    el.style.setProperty("--oy", `${oy.toFixed(2)}px`);
  }
}
const pedirDesenho = () => {
  if (!quadro) quadro = requestAnimationFrame(desenhar);
};

/** Parado por um tempo: os olhos voltam devagar para o meio. */
function marcarMovimento() {
  for (const el of rostos) delete el.dataset.parado;
  window.clearTimeout(parado);
  parado = window.setTimeout(() => {
    px = -1;
    for (const el of rostos) el.dataset.parado = "1";
    pedirDesenho();
  }, 6000);
}

function mexeu(e: PointerEvent) {
  px = e.clientX;
  py = e.clientY;
  marcarMovimento();
  pedirDesenho();
}

function clicou(e: PointerEvent) {
  mexeu(e);
  for (const el of rostos) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1;
    // o pulinho vai um pouco na direção do clique
    el.style.setProperty("--hx", `${((dx / d) * 2.5).toFixed(2)}px`);
    el.style.setProperty("--hy", `${((dy / d) * 2.5).toFixed(2)}px`);
    delete el.dataset.pulo;
    void el.offsetWidth; // recomeça a animação se clicar de novo logo em seguida
    el.dataset.pulo = "1";
  }
}

function saiu() {
  px = -1;
  pedirDesenho();
}

function agendarPiscada() {
  window.clearTimeout(piscada);
  piscada = window.setTimeout(() => {
    if (!document.hidden) {
      for (const el of rostos) el.dataset.piscar = "1";
      window.setTimeout(() => {
        for (const el of rostos) delete el.dataset.piscar;
      }, 150);
    }
    agendarPiscada();
  }, 3200 + Math.random() * 3600);
}

function ligar() {
  if (ligado) return;
  ligado = true;
  window.addEventListener("pointermove", mexeu, { passive: true });
  window.addEventListener("pointerdown", clicou, { passive: true });
  document.documentElement.addEventListener("pointerleave", saiu);
  window.addEventListener("resize", pedirDesenho, { passive: true });
  agendarPiscada();
}

function desligar() {
  if (!ligado) return;
  ligado = false;
  window.removeEventListener("pointermove", mexeu);
  window.removeEventListener("pointerdown", clicou);
  document.documentElement.removeEventListener("pointerleave", saiu);
  window.removeEventListener("resize", pedirDesenho);
  window.clearTimeout(piscada);
  window.clearTimeout(parado);
}

function seguir(el: HTMLElement): () => void {
  // quem pediu menos movimento no aparelho: a carinha fica parada, olhando para a frente
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  rostos.add(el);
  ligar();
  pedirDesenho();
  return () => {
    rostos.delete(el);
    if (!rostos.size) desligar();
  };
}

/** A carinha do banqueiro (decorativa: quem a usa diz o que o botão faz). */
export function Carinha({ tamanho = 32, className }: { tamanho?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const id = `cr${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  useEffect(() => {
    const el = ref.current;
    return el ? seguir(el) : undefined;
  }, []);
  return (
    <span ref={ref} className={`carinha${className ? ` ${className}` : ""}`} style={{ width: tamanho, height: tamanho }} aria-hidden="true">
      <svg viewBox="0 0 48 48" width={tamanho} height={tamanho} focusable="false">
        <defs>
          <radialGradient id={`${id}g`} cx="36%" cy="28%" r="78%">
            <stop offset="0" stopColor="#F2FFFB" />
            <stop offset="0.34" stopColor="#9BEBD5" />
            <stop offset="0.72" stopColor="#3FB8D8" />
            <stop offset="1" stopColor="#2C6FE0" />
          </radialGradient>
          <radialGradient id={`${id}b`} cx="70%" cy="88%" r="50%">
            <stop offset="0" stopColor="#BFF5E2" stopOpacity="0.55" />
            <stop offset="1" stopColor="#BFF5E2" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="24" cy="24" r="24" fill={`url(#${id}g)`} />
        <circle cx="24" cy="24" r="24" fill={`url(#${id}b)`} />
        <ellipse cx="16.5" cy="11.5" rx="7.5" ry="4" fill="#FFFFFF" opacity="0.32" transform="rotate(-24 16.5 11.5)" />
        <g className="cr-olhos">
          <rect className="cr-olho" x="15.5" y="17.5" width="5.6" height="11.5" rx="2.8" fill="#FFFFFF" />
          <rect className="cr-olho" x="26.9" y="17.5" width="5.6" height="11.5" rx="2.8" fill="#FFFFFF" />
        </g>
      </svg>
    </span>
  );
}
