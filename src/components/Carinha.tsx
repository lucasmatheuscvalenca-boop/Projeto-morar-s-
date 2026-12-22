"use client";
import { useEffect, useId, useRef } from "react";
import type { EstadoCarinha, Reacao } from "@/lib/reacaoCarinha";
import { DegradeAurora } from "./Marca";
import { OLHAR, TRACO_OLHO, VIRGULA } from "./marcaGeometria";

// A carinha do banqueiro: a vírgula da marca, com dois olhos que acompanham o mouse (ou o último toque).
// Ela fala só com os olhos: nunca tem boca (é o que a diferencia dos outros rostinhos por aí).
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

/** Quanto os olhos andam (na caixa de 100 x 100 da vírgula). */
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
    v.push(animar(el.querySelector(".cr-ler"), [{ transform: "translate(0,0)" }, { transform: "translate(-4.4px,2.4px)", offset: 0.12 }, { transform: "translate(4.4px,2.4px)", offset: 0.5 }, { transform: "translate(-4.4px,2.4px)", offset: 0.88 }, { transform: "translate(0,0)" }], { duration: 1600, iterations: Infinity, easing: "ease-in-out" }));
  if (e === "ouvindo") {
    v.push(animar(el.querySelector(".cr-ler"), [{ transform: "translate(2px,-2.8px)" }, { transform: "translate(2px,-2.8px)" }], { duration: 1000, iterations: Infinity }));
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
const CORES_CONFETE = ["#3CCFB8", "#2C6FE0", "#14A091", "#9BEBD5", "#F2B84B"];

/** Meio de cada olho quando ele é um traço ou um desenho (as pílulas vêm da marca). */
const [ESQ, DIR] = [39.9, 60.1];
const pilulas = (h: "feliz" | "atento" | "preocupado", qual?: 0 | 1) =>
  OLHAR[h].olhos?.map((o, i) => (qual == null || qual === i) && (
    <rect key={i} className={h === "feliz" && qual == null ? "cr-olho" : undefined} x={o.x} y={o.y} width={o.w} height={o.h} rx={o.w / 2} transform={o.giro ? `rotate(${o.giro} ${o.x + o.w / 2} ${o.y + o.h / 2})` : undefined} />
  ));

/** Os olhares (só um aparece por vez, pelo data-rosto da carinha), na caixa de 100 x 100 da vírgula. */
function Rostos() {
  return (
    <>
      <g className="cr-f" data-f="normal">{pilulas("feliz")}</g>
      <g className="cr-f" data-f="atenta">{pilulas("atento")}</g>
      <g className="cr-f" data-f="feliz">{OLHAR.comemorando.arcos?.map((d) => <path key={d} className="cr-t" d={d} />)}</g>
      <g className="cr-f" data-f="pisca">
        {pilulas("feliz", 0)}
        <path className="cr-t" d="M53.6 43.2H63.6" />
      </g>
      <g className="cr-f" data-f="alivio">
        {[ESQ, DIR].map((x) => <path key={x} className="cr-t" d={`M${x - 5.5} 40.5Q${x} 49.5 ${x + 5.5} 40.5`} />)}
      </g>
      <g className="cr-f" data-f="surpresa">
        <circle cx="40.4" cy="41" r="6.6" />
        <circle cx="59.6" cy="41" r="6.6" />
      </g>
      <g className="cr-f" data-f="preocupada">{pilulas("preocupado")}</g>
      <g className="cr-f" data-f="estrela">
        <path d={estrela(ESQ, 42, 9.4)} />
        <path d={estrela(DIR, 42, 9.4)} />
      </g>
      <g className="cr-f" data-f="sono">
        {[ESQ, DIR].map((x) => <path key={x} className="cr-t" d={`M${x - 4.8} 45H${x + 4.8}`} />)}
      </g>
      <g className="cr-f" data-f="tonta">
        {[ESQ, DIR].map((x) => <path key={x} className="cr-t espiral" transform={`translate(${x} 42)`} d="M0 0a1.6 1.6 0 1 1 3 0.8a3.8 3.8 0 1 1 -6.6 -2.6a6 6 0 1 1 10 5.2" />)}
      </g>
    </>
  );
}

/** A vírgula na caixa de 48 x 48 da carinha: 46 de altura, com a cabeça no alto. */
const NA_CAIXA = "translate(-4 -4.6) scale(0.56)";

/** A carinha do banqueiro (decorativa: quem a usa diz o que o botão faz). "tamanho" é a altura. */
export function Carinha({ tamanho = 32, className }: { tamanho?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const id = `cr${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  useEffect(() => {
    const el = ref.current;
    return el ? seguir(el) : undefined;
  }, []);
  return (
    <span ref={ref} className={`carinha${className ? ` ${className}` : ""}`} style={{ width: tamanho, height: tamanho }} aria-hidden="true">
      {/* atrás dela: as ondinhas de som */}
      <svg className="cr-fx atras" viewBox="-24 -24 96 96" focusable="false">
        <circle className="cr-anel" cx="24" cy="19" r="19" />
        <circle className="cr-anel" cx="24" cy="19" r="19" />
      </svg>
      <svg className="cr-bola" viewBox="0 0 48 48" width={tamanho} height={tamanho} focusable="false">
        <defs>
          <DegradeAurora id={id} />
        </defs>
        <g transform={NA_CAIXA}>
          <path d={VIRGULA} fill={`url(#${id})`} />
          <g className="cr-olhos" strokeWidth={TRACO_OLHO}>
            <g className="cr-ler">
              <g className="cr-rosto">
                <Rostos />
              </g>
            </g>
          </g>
        </g>
      </svg>
      {/* na frente: brilhos, confete, a gotinha e os "z" */}
      <svg className="cr-fx frente" viewBox="-24 -24 96 96" focusable="false">
        <path className="cr-brilho" d={estrela(44, -2, 5)} />
        <path className="cr-brilho" d={estrela(51, 13, 3.6)} />
        <path className="cr-brilho" d={estrela(1, 1, 4)} />
        {CORES_CONFETE.concat(CORES_CONFETE, CORES_CONFETE.slice(0, 2)).map((c, i) => (
          <rect key={i} className="cr-conf" x="22.6" y="17.2" width="2.8" height="3.6" rx="0.8" fill={c} />
        ))}
        <path className="cr-gota" d="M43 0c2.4 3.4 3.6 5.4 3.6 7a3.6 3.6 0 1 1 -7.2 0c0-1.6 1.2-3.6 3.6-7z" />
        <text className="cr-z" x="39" y="5">z</text>
        <text className="cr-z" x="46" y="-4" fontSize="13">z</text>
        <text className="cr-z" x="54" y="-14" fontSize="16">z</text>
      </svg>
    </span>
  );
}
