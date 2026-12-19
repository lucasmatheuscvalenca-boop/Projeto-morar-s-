"use client";
import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { Rosto, type Humor } from "./Marca";

// A carinha do banqueiro: o rosto da marca (o anel que sorri) numa moeda branca, com os olhos que acompanham o mouse
// (ou o último toque). Ao clicar em qualquer lugar, ela olha para lá e dá um pulinho. De vez em quando pisca.
// Todas as carinhas da tela dividem os mesmos ouvintes (um só para a página inteira), sem renderizar de novo:
// a posição dos olhos vai direto em variáveis CSS.
// A expressão: quem passa "humor" fixa uma; as outras seguem a da conversa (atenta enquanto espera a resposta).

let humorAgora: Humor = "feliz";
const quemOuve = new Set<() => void>();
/** Muda a expressão de todas as carinhas que seguem a conversa. */
export function mudarHumor(h: Humor) {
  if (h === humorAgora) return;
  humorAgora = h;
  for (const f of quemOuve) f();
}
function ouvirHumor(f: () => void) {
  quemOuve.add(f);
  return () => {
    quemOuve.delete(f);
  };
}

const rostos = new Set<HTMLElement>();
let px = -1;
let py = -1;
let quadro = 0;
let ligado = false;
let parado: number | undefined;
let piscada: number | undefined;

/** Quanto os olhos andam (no desenho de 100 x 100, por dentro do anel). */
const ALCANCE = 7;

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
export function Carinha({ tamanho = 32, className, humor }: { tamanho?: number; className?: string; humor?: Humor }) {
  const ref = useRef<HTMLSpanElement>(null);
  const id = `cr${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const daConversa = useSyncExternalStore(ouvirHumor, () => humorAgora, () => "feliz" as Humor);
  useEffect(() => {
    const el = ref.current;
    return el ? seguir(el) : undefined;
  }, []);
  return (
    <span ref={ref} className={`carinha${className ? ` ${className}` : ""}`} style={{ width: tamanho, height: tamanho }} aria-hidden="true">
      <svg viewBox="12.5 12.5 75 75" width={tamanho} height={tamanho} focusable="false">
        <defs>
          <linearGradient id={`${id}g`} x1="0.1" y1="0" x2="0.9" y2="1">
            <stop offset="0" stopColor="#3CCFB8" />
            <stop offset="1" stopColor="#2C6FE0" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="37.5" fill="#FFFFFF" />
        <Rosto humor={humor ?? daConversa} anel={`url(#${id}g)`} sorriso="#14A091" olhos="#121216" />
      </svg>
    </span>
  );
}
