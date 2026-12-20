"use client";
import { useEffect, useId, useRef } from "react";
import type { EstadoCarinha, Reacao } from "@/lib/reacaoCarinha";

// A carinha do banqueiro: uma bolinha verde-água com dois olhos que acompanham o mouse (ou o último toque).
// Ao clicar em qualquer lugar, ela olha para lá e dá um pulinho. De vez em quando pisca.
// Todas as carinhas da tela dividem os mesmos ouvintes (um só para a página inteira), sem renderizar de novo:
// a posição dos olhos vai direto em variáveis CSS.
//
// As reações (20/12): parada ela é a de sempre; nos momentos certos troca de rosto por um instante (com uma piscada
// no meio) e volta. Todas as carinhas da tela reagem juntas. Quem pede menos movimento vê só a troca do rosto.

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

const menosMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function seguir(el: HTMLElement): () => void {
  entrarNasReacoes(el);
  // quem pediu menos movimento no aparelho: a carinha fica parada, olhando para a frente
  if (menosMovimento()) return () => sairDasReacoes(el);
  rostos.add(el);
  ligar();
  pedirDesenho();
  return () => {
    sairDasReacoes(el);
    rostos.delete(el);
    if (!rostos.size) desligar();
  };
}

// ───────────────────────── reações ─────────────────────────

type Rosto = "normal" | "atenta" | "feliz" | "pisca" | "alivio" | "surpresa" | "preocupada" | "estrela" | "sono" | "tonta";

/** Todas as carinhas da tela (inclusive as de quem pediu menos movimento). */
const todas = new Set<HTMLElement>();
const estados = new Set<EstadoCarinha>();
/** O que espera tem prioridade: sem internet ganha de tudo. */
const PRIORIDADE: EstadoCarinha[] = ["cochilando", "ouvindo", "lendo", "atenta"];
const ROSTO_DO_ESTADO: Record<EstadoCarinha, Rosto> = { cochilando: "sono", ouvindo: "atenta", lendo: "normal", atenta: "atenta" };
const ROSTO_DA_REACAO: Record<Reacao, Rosto> = { feliz: "feliz", pisca: "pisca", ganho: "feliz", alivio: "alivio", susto: "surpresa", preocupada: "preocupada", estrela: "estrela", tonta: "tonta", acordou: "atenta" };
/** Quanto tempo cada reação fica (ms), antes de voltar. */
const DURA: Record<Reacao, number> = { feliz: 1100, pisca: 950, ganho: 1450, alivio: 1500, susto: 1000, preocupada: 1400, estrela: 1500, tonta: 1350, acordou: 420 };

let reagindo = false;
let proxima: Reacao | null = null;
const lacos = new Map<HTMLElement, Animation[]>();
let reacoesLigadas = false;
let toques: number[] = [];

const esperar = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const animar = (el: Element | null | undefined, kf: Keyframe[], o: KeyframeAnimationOptions): Animation | null => {
  if (!el || typeof (el as HTMLElement).animate !== "function") return null;
  try {
    return (el as HTMLElement).animate(kf, o);
  } catch {
    return null;
  }
};

function rostoBase(): Rosto {
  const e = PRIORIDADE.find((x) => estados.has(x));
  return e ? ROSTO_DO_ESTADO[e] : "normal";
}

/** O último rosto pedido para cada carinha (a troca acontece no meio da piscada, uns instantes depois). */
const alvo = new WeakMap<HTMLElement, Rosto>();

/** Troca o rosto com uma piscada (fecha, troca com o olho fechado, abre). */
function trocarRosto(el: HTMLElement, r: Rosto, comPiscada = true) {
  // compara com o último pedido, não com o que já está na tela: dois pedidos seguidos (atenta e logo normal)
  // não deixam a carinha presa no primeiro
  const atual = alvo.get(el) ?? (el.dataset.rosto as Rosto | undefined) ?? "normal";
  if (atual === r) return;
  alvo.set(el, r);
  const aplicar = () => {
    if (alvo.get(el) !== r) return;
    if (r === "normal") delete el.dataset.rosto;
    else el.dataset.rosto = r;
  };
  const a = comPiscada && !menosMovimento() ? animar(el.querySelector(".cr-rosto"), [{ transform: "scaleY(1)" }, { transform: "scaleY(0.08)", offset: 0.4 }, { transform: "scaleY(1)" }], { duration: 190 }) : null;
  if (a) window.setTimeout(aplicar, 76);
  else aplicar();
}

/** Os movimentos que duram enquanto o estado dura (lendo, ouvindo, cochilando). */
function ligarLacos(el: HTMLElement) {
  for (const a of lacos.get(el) ?? []) a.cancel();
  lacos.delete(el);
  if (menosMovimento()) return;
  const e = PRIORIDADE.find((x) => estados.has(x));
  const v: (Animation | null)[] = [];
  if (e === "lendo")
    v.push(animar(el.querySelector(".cr-ler"), [{ transform: "translate(0,0)" }, { transform: "translate(-2.6px,1.4px)", offset: 0.12 }, { transform: "translate(2.6px,1.4px)", offset: 0.5 }, { transform: "translate(-2.6px,1.4px)", offset: 0.88 }, { transform: "translate(0,0)" }], { duration: 1600, iterations: Infinity, easing: "ease-in-out" }));
  if (e === "ouvindo") {
    v.push(animar(el.querySelector(".cr-ler"), [{ transform: "translate(1.2px,-1.6px)" }, { transform: "translate(1.2px,-1.6px)" }], { duration: 1000, iterations: Infinity }));
    el.querySelectorAll(".cr-anel").forEach((a, i) => v.push(animar(a, [{ transform: "scale(1)", opacity: 0.75 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 1000, delay: i * 500, iterations: Infinity, easing: "ease-out" })));
    v.push(animar(el.querySelector(".cr-bola"), [{ transform: "scale(1)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 600, iterations: Infinity, easing: "ease-in-out" }));
  }
  if (e === "cochilando") {
    v.push(animar(el.querySelector(".cr-bola"), [{ transform: "scale(1)" }, { transform: "scale(1.035,0.97)" }, { transform: "scale(1)" }], { duration: 2600, iterations: Infinity, easing: "ease-in-out" }));
    el.querySelectorAll(".cr-z").forEach((z, i) => v.push(animar(z, [{ transform: "translate(0,0)", opacity: 0 }, { transform: "translate(1px,-2px)", opacity: 1, offset: 0.3 }, { transform: "translate(3px,-7px)", opacity: 0 }], { duration: 1400, delay: i * 460, iterations: Infinity })));
  }
  const ok = v.filter((a): a is Animation => Boolean(a));
  if (ok.length) lacos.set(el, ok);
}

function aplicarEstados() {
  for (const el of todas) {
    if (!reagindo) trocarRosto(el, rostoBase());
    ligarLacos(el);
  }
}

/** Liga ou desliga um estado (atenta enquanto espera a resposta, lendo a foto, ouvindo o áudio, sem internet). */
export function marcarEstado(e: EstadoCarinha, ligar: boolean) {
  if (typeof window === "undefined") return;
  if (ligar === estados.has(e)) return;
  if (ligar) estados.add(e);
  else estados.delete(e);
  aplicarEstados();
}

/** "Preocupada" no máximo uma vez por dia (não vira bronca). */
function podePreocupar(): boolean {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Recife" });
  try {
    if (localStorage.getItem("mb:carinha-preocupou") === hoje) return false;
    localStorage.setItem("mb:carinha-preocupou", hoje);
  } catch {}
  return true;
}

const pulo = (el: HTMLElement, alto: number) =>
  animar(el.querySelector(".cr-bola"), [{ transform: "none" }, { transform: `translateY(-${alto}%) scale(1.02)`, offset: 0.4 }, { transform: "translateY(0) scale(1.07,0.92)", offset: 0.76 }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.7,.3,1)" });

/** Os movimentos e enfeites de cada reação (só para quem não pediu menos movimento). */
function enfeitar(el: HTMLElement, r: Reacao) {
  const bola = el.querySelector(".cr-bola");
  if (r === "feliz") pulo(el, 10);
  if (r === "ganho") {
    el.querySelectorAll(".cr-brilho").forEach((b, i) => animar(b, [{ transform: "scale(0) rotate(0deg)", opacity: 0 }, { transform: "scale(1.1) rotate(45deg)", opacity: 1, offset: 0.45 }, { transform: "scale(0) rotate(90deg)", opacity: 0 }], { duration: 750, delay: 120 + i * 160 }));
    pulo(el, 16)?.finished.then(() => pulo(el, 10)).catch(() => {});
  }
  if (r === "alivio") animar(bola, [{ transform: "none" }, { transform: "scale(1.05,0.9)", offset: 0.45 }, { transform: "none" }], { duration: 950, easing: "ease-in-out" });
  if (r === "susto") animar(bola, [{ transform: "none" }, { transform: "scale(1.14) translateY(-6%)", offset: 0.22 }, { transform: "scale(0.97)", offset: 0.6 }, { transform: "none" }], { duration: 480 });
  if (r === "preocupada") {
    animar(bola, [{ transform: "none" }, { transform: "translateX(-4%)" }, { transform: "translateX(4%)" }, { transform: "translateX(-3%)" }, { transform: "translateX(3%)" }, { transform: "none" }], { duration: 520, easing: "ease-in-out" });
    animar(el.querySelector(".cr-gota"), [{ transform: "translateY(-2px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1, offset: 0.25 }, { transform: "translateY(5px)", opacity: 1, offset: 0.8 }, { transform: "translateY(7px)", opacity: 0 }], { duration: 1300, delay: 150 });
  }
  if (r === "estrela") {
    el.querySelectorAll(".cr-conf").forEach((f, i) => {
      const ang = (i / 12) * Math.PI * 2 + 0.3;
      const raio = 30 + (i % 3) * 6;
      animar(f, [{ transform: "translate(0,0) rotate(0deg)", opacity: 1 }, { transform: `translate(${(Math.cos(ang) * raio).toFixed(1)}px,${(Math.sin(ang) * raio).toFixed(1)}px) rotate(${180 + i * 30}deg)`, opacity: 1, offset: 0.7 }, { transform: `translate(${(Math.cos(ang) * (raio + 6)).toFixed(1)}px,${(Math.sin(ang) * (raio + 6) + 6).toFixed(1)}px) rotate(${260 + i * 30}deg)`, opacity: 0 }], { duration: 1000, easing: "cubic-bezier(.15,.8,.3,1)" });
    });
    pulo(el, 16);
  }
  if (r === "tonta") animar(bola, [{ transform: "rotate(0)" }, { transform: "rotate(-12deg)" }, { transform: "rotate(10deg)" }, { transform: "rotate(-7deg)" }, { transform: "rotate(4deg)" }, { transform: "rotate(0)" }], { duration: 1150, easing: "ease-in-out" });
}

/** O "+" do botão de anotar vira um ✓ verde por um instante (pagou uma conta). */
function marcarMais(el: HTMLElement) {
  const mais = el.parentElement?.querySelector<HTMLElement>(".anotar-mais");
  if (!mais) return;
  mais.dataset.ok = "1";
  window.setTimeout(() => delete mais.dataset.ok, 1300);
}

async function tocar(r: Reacao) {
  const els = [...todas];
  const rosto = ROSTO_DA_REACAO[r];
  for (const el of els) {
    trocarRosto(el, rosto);
    if (r === "alivio") marcarMais(el);
    if (!menosMovimento()) enfeitar(el, r);
  }
  await esperar(DURA[r]);
}

/** A carinha reage (todas da tela juntas). Se já estiver reagindo, a última pedida vem logo depois. */
export function reagir(r: Reacao) {
  if (typeof window === "undefined" || !todas.size) return;
  if (r === "preocupada" && !podePreocupar()) return;
  if (reagindo) {
    proxima = r;
    return;
  }
  reagindo = true;
  tocar(r)
    .catch(() => {})
    .finally(() => {
      reagindo = false;
      aplicarEstados();
      const p = proxima;
      proxima = null;
      if (p) window.setTimeout(() => reagir(p), 220);
    });
}

const REACOES_DO_TOQUE = new Set<string>(["pisca", "alivio", "ganho"]);
/** Botões com data-reage (pagar, receber, apagar) fazem a carinha reagir ao serem tocados. */
function tocouBotao(e: MouseEvent) {
  if (e.defaultPrevented) return;
  const b = (e.target as Element | null)?.closest?.<HTMLElement>("[data-reage]");
  const r = b?.dataset.reage;
  if (!b || !r || !REACOES_DO_TOQUE.has(r) || (b as HTMLButtonElement).disabled) return;
  reagir(r as Reacao);
}

/** Cinco toques seguidos numa carinha: ela fica tontinha (a brincadeira escondida). */
function tocouCarinha(e: PointerEvent) {
  if (!(e.target as Element | null)?.closest?.(".carinha")) return;
  const agora = Date.now();
  toques = [...toques.filter((t) => agora - t < 2500), agora];
  if (toques.length >= 5) {
    toques = [];
    reagir("tonta");
  }
}

function semInternet() {
  marcarEstado("cochilando", true);
}
function voltouInternet() {
  if (!estados.has("cochilando")) return;
  marcarEstado("cochilando", false);
  reagir("acordou");
}

function entrarNasReacoes(el: HTMLElement) {
  todas.add(el);
  // quem chega no meio de um estado já entra com o rosto dele (sem piscada)
  if (!reagindo) trocarRosto(el, rostoBase(), false);
  ligarLacos(el);
  if (reacoesLigadas) return;
  reacoesLigadas = true;
  document.addEventListener("click", tocouBotao);
  document.addEventListener("pointerdown", tocouCarinha, { passive: true });
  window.addEventListener("offline", semInternet);
  window.addEventListener("online", voltouInternet);
  if (navigator.onLine === false) semInternet();
}

function sairDasReacoes(el: HTMLElement) {
  todas.delete(el);
  for (const a of lacos.get(el) ?? []) a.cancel();
  lacos.delete(el);
}

const estrela = (cx: number, cy: number, r: number) => `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`;
const espiral = (cx: number, cy: number) => `M${cx} ${cy}a0.8 0.8 0 1 1 1.5 0.4a1.9 1.9 0 1 1 -3.3 -1.3a3 3 0 1 1 5 2.6`;
const CORES_CONFETE = ["#3CCFB8", "#2C6FE0", "#14A091", "#9BEBD5", "#F2B84B"];

/** Os rostos (só um aparece por vez, pelo data-rosto da carinha). Em branco, no desenho de 48 x 48. */
function Rostos() {
  return (
    <>
      <g className="cr-f" data-f="normal">
        <rect className="cr-olho" x="15.5" y="17.5" width="5.6" height="11.5" rx="2.8" />
        <rect className="cr-olho" x="26.9" y="17.5" width="5.6" height="11.5" rx="2.8" />
      </g>
      <g className="cr-f" data-f="atenta">
        <rect x="15.2" y="15.6" width="6.2" height="15" rx="3.1" />
        <rect x="26.6" y="15.6" width="6.2" height="15" rx="3.1" />
      </g>
      <g className="cr-f" data-f="feliz">
        <path className="cr-t" d="M15.6 24.6Q18.3 18.6 21 24.6" />
        <path className="cr-t" d="M27 24.6Q29.7 18.6 32.4 24.6" />
        <path className="cr-t" d="M18.4 29.8Q24 35 29.6 29.8" />
      </g>
      <g className="cr-f" data-f="pisca">
        <rect x="15.5" y="17.5" width="5.6" height="11.5" rx="2.8" />
        <path className="cr-t" d="M27 24.6Q29.7 18.6 32.4 24.6" />
        <path className="cr-t" d="M19.6 30.2Q24 34 28.4 30.2" />
      </g>
      <g className="cr-f" data-f="alivio">
        <path className="cr-t" d="M15.4 22.4Q18.3 26.4 21.2 22.4" />
        <path className="cr-t" d="M26.8 22.4Q29.7 26.4 32.6 22.4" />
        <path className="cr-t" d="M20 30.4Q24 33.6 28 30.4" />
      </g>
      <g className="cr-f" data-f="surpresa">
        <circle cx="18.3" cy="22" r="3.8" />
        <circle cx="29.7" cy="22" r="3.8" />
        <ellipse cx="24" cy="31.8" rx="2.4" ry="2.9" />
      </g>
      <g className="cr-f" data-f="preocupada">
        <rect x="15.6" y="19" width="5.4" height="9.5" rx="2.7" transform="rotate(14 18.3 23.75)" />
        <rect x="27" y="19" width="5.4" height="9.5" rx="2.7" transform="rotate(-14 29.7 23.75)" />
        <path className="cr-t fino" d="M19.2 32.4q1.2-1.5 2.4 0t2.4 0t2.4 0t2.4 0" />
      </g>
      <g className="cr-f" data-f="estrela">
        <path d={estrela(18.3, 22.6, 5)} />
        <path d={estrela(29.7, 22.6, 5)} />
        <path className="cr-t" d="M18.6 30Q24 34.8 29.4 30" />
      </g>
      <g className="cr-f" data-f="sono">
        <path className="cr-t" d="M15.8 24.2H20.8" />
        <path className="cr-t" d="M27.2 24.2H32.2" />
        <circle cx="24" cy="31" r="1.5" />
      </g>
      <g className="cr-f" data-f="tonta">
        <path className="cr-t espiral" d={espiral(18.3, 23)} />
        <path className="cr-t espiral" d={espiral(29.7, 23)} />
        <path className="cr-t fino" d="M18.6 32q1.35-1.6 2.7 0t2.7 0t2.7 0t2.7 0" />
      </g>
    </>
  );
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
      {/* atrás da bolinha: as ondinhas de som */}
      <svg className="cr-fx atras" viewBox="-24 -24 96 96" focusable="false">
        <circle className="cr-anel" cx="24" cy="24" r="24" />
        <circle className="cr-anel" cx="24" cy="24" r="24" />
      </svg>
      <svg className="cr-bola" viewBox="0 0 48 48" width={tamanho} height={tamanho} focusable="false">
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
          <g className="cr-ler">
            <g className="cr-rosto">
              <Rostos />
            </g>
          </g>
        </g>
      </svg>
      {/* na frente: brilhos, confete, a gotinha e os "z" */}
      <svg className="cr-fx frente" viewBox="-24 -24 96 96" focusable="false">
        <path className="cr-brilho" d={estrela(48, -2, 5)} />
        <path className="cr-brilho" d={estrela(56, 14, 3.6)} />
        <path className="cr-brilho" d={estrela(-4, 2, 4)} />
        {CORES_CONFETE.concat(CORES_CONFETE, CORES_CONFETE.slice(0, 2)).map((c, i) => (
          <rect key={i} className="cr-conf" x="22.6" y="22.2" width="2.8" height="3.6" rx="0.8" fill={c} />
        ))}
        <path className="cr-gota" d="M47 2c2.4 3.4 3.6 5.4 3.6 7a3.6 3.6 0 1 1 -7.2 0c0-1.6 1.2-3.6 3.6-7z" />
        <text className="cr-z" x="41" y="9">z</text>
        <text className="cr-z" x="48" y="0" fontSize="13">z</text>
        <text className="cr-z" x="56" y="-10" fontSize="16">z</text>
      </svg>
    </span>
  );
}
