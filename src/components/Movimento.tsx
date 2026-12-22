"use client";

// As animações do app, no jeito que o Lucas escolheu em 18/12 (vídeos no ambiente de teste):
// abrir o app C, trocar de aba C (celular e iPad), toque B, seção B, folha B, número C (vermelho desce, verde sobe),
// pagar C, gráficos C, trocar de mês B e computador B.
// Quem pediu menos movimento no aparelho vê só um esmaecer curto (tela e folha); o resto fica parado.
// A carinha do menu não é tocada aqui.
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Virgula } from "./Marca";
import { VIRGULA_CAIXA } from "./marcaGeometria";
import { chaveDia, direcaoTroca, lerValor, passoDaTroca, podeContar, rumo, saida, trocarValor } from "@/lib/movimento";

const SAI = "cubic-bezier(.2,.8,.2,1)";
const MOLA = "cubic-bezier(.3,1.35,.5,1)";
const VERMELHO = "#e5484d";
const VERDE = "#30a46c";
const CONTA_MS = 900;

const calmo = () => typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A folha fica no meio da tela a partir daqui (igual ao globals.css). */
const largo = () => window.innerWidth >= 640;
const visivel = (el: Element | null): el is HTMLElement => !!el && el.getBoundingClientRect().width > 0;
const computador = () => visivel(document.querySelector("aside.side"));
const abrindo = () => document.documentElement.hasAttribute("data-abrindo");

/** Os pedaços de cima da tela (para entrarem um depois do outro). */
function pecas(main: Element, de: number, ate: number): HTMLElement[] {
  return [...main.querySelectorAll<HTMLElement>(":scope > *, :scope > .swipe-mes > *")]
    .filter((e) => !e.classList.contains("swipe-mes") && e.tagName !== "DIALOG" && e.getBoundingClientRect().top < window.innerHeight)
    .slice(de, ate);
}
const telaAtual = () => document.querySelector<HTMLElement>(".app-main main") ?? document.querySelector<HTMLElement>(".app-main > *");

// ───────────── o número que muda ─────────────
const SEL_NUM = ".cv-num .v-on, .cv-pordia .v-on, .cv-livre .v-on, .sec-v .v-on, .pn-big .v-on";
/** Só os números do topo piscam a cor (o que sobra: gasto desce em vermelho, ganho sobe em verde). */
const SEL_COR = ".cv-num .v-on, .cv-pordia .v-on";

type Conta = { de: number; para: number; alvo: string[]; escrito: string[]; naFila: boolean };
const contando = new Map<HTMLElement, Conta>();
const visto = new WeakMap<HTMLElement, string>();

/** Os textos que a conta reescreve: o inteiro e os centavos do número grande, ou o texto do valor pequeno. */
function nosDoNumero(el: HTMLElement): Text[] {
  const i = el.querySelector(".inteiro")?.firstChild;
  const d = el.querySelector(".dec")?.firstChild;
  if (i?.nodeType === 3 && d?.nodeType === 3) return [i as Text, d as Text];
  const t = el.firstChild;
  return t?.nodeType === 3 ? [t as Text] : [];
}
const textos = (el: HTMLElement) => nosDoNumero(el).map((n) => n.nodeValue ?? "");
function escrever(el: HTMLElement, v: number): string[] {
  const nos = nosDoNumero(el);
  if (nos.length === 2) {
    const [int, dec] = trocarValor("0,00", v).split(",");
    if (nos[0].nodeValue !== int) nos[0].nodeValue = int;
    if (nos[1].nodeValue !== "," + dec) nos[1].nodeValue = "," + dec;
  } else if (nos.length === 1) {
    const novo = trocarValor(nos[0].nodeValue ?? "", v);
    if (nos[0].nodeValue !== novo) nos[0].nodeValue = novo;
  }
  return textos(el);
}
function devolver(el: HTMLElement, alvo: string[]) {
  nosDoNumero(el).forEach((n, i) => {
    if (alvo[i] != null && n.nodeValue !== alvo[i]) n.nodeValue = alvo[i];
  });
}
const cobertoPorFolha = (el: HTMLElement) => [...document.querySelectorAll("dialog[open]")].some((d) => !d.contains(el));

function rodarConta(el: HTMLElement, c: Conta, atraso: number) {
  const comCor = el.matches(SEL_COR) && c.de !== 0;
  window.setTimeout(() => {
    if (contando.get(el) !== c) return;
    if (!el.isConnected) return void contando.delete(el);
    const cor = getComputedStyle(el).color;
    if (comCor) el.animate([{ color: rumo(c.de, c.para) === "sobe" ? VERDE : VERMELHO }, { color: cor }], { duration: CONTA_MS + 300, easing: "ease-in" });
    if (!podeContar(c.de, c.para)) {
      // trocou de sinal: só a cor
      devolver(el, c.alvo);
      contando.delete(el);
      visto.set(el, el.textContent ?? "");
      return;
    }
    c.escrito = escrever(el, c.de);
    const t0 = performance.now();
    const passo = (agora: number) => {
      if (contando.get(el) !== c || !el.isConnected) return;
      // o app escreveu outro valor no meio da conta: fica o dele
      if (textos(el).join("|") !== c.escrito.join("|")) {
        contando.delete(el);
        visto.set(el, el.textContent ?? "");
        return;
      }
      const k = (agora - t0) / CONTA_MS;
      if (k >= 1) {
        devolver(el, c.alvo);
        contando.delete(el);
        visto.set(el, el.textContent ?? "");
        return;
      }
      c.escrito = escrever(el, c.de + (c.para - c.de) * saida(k));
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }, atraso);
}

/** O número foi de `de` para `para` (o texto na tela já é o novo). Conta agora ou, se uma folha cobre, quando ela fechar. */
export function contarNumero(el: HTMLElement | null | undefined, de: number | null, para: number | null, atraso = 0) {
  if (!el || de == null || para == null || de === para || calmo() || contando.has(el)) return;
  const c: Conta = { de, para, alvo: textos(el), escrito: [], naFila: false };
  contando.set(el, c);
  if (cobertoPorFolha(el)) {
    // enquanto a folha está aberta, o número fica parado no valor de antes
    c.naFila = true;
    c.escrito = escrever(el, de);
    return;
  }
  rodarConta(el, c, atraso);
}

function soltarFila() {
  for (const [el, c] of contando) {
    if (!c.naFila || cobertoPorFolha(el)) continue;
    c.naFila = false;
    rodarConta(el, c, 120);
  }
}

function varrerNumeros() {
  document.querySelectorAll<HTMLElement>(SEL_NUM).forEach((el) => {
    const c = contando.get(el);
    if (c) {
      if (c.naFila && textos(el).join("|") !== c.escrito.join("|")) {
        // o app trocou o valor de novo atrás da folha: a conta vai até o mais novo
        const novo = lerValor(el.textContent);
        if (novo != null) {
          c.para = novo;
          c.alvo = textos(el);
        }
        c.escrito = escrever(el, c.de);
      }
      return;
    }
    const antes = visto.get(el);
    const agora = el.textContent ?? "";
    visto.set(el, agora);
    if (antes === undefined || antes === agora) return;
    contarNumero(el, lerValor(antes), lerValor(agora));
  });
}
/** Trocou de tela: o que aparece já é o valor certo, sem contar. */
function anotarNumeros() {
  document.querySelectorAll<HTMLElement>(SEL_NUM).forEach((el) => {
    if (!contando.has(el)) visto.set(el, el.textContent ?? "");
  });
}

// ───────────── gráficos crescem ao aparecer (C) ─────────────
const SEL_BARRA = ".pn-mes .tr > i, .cv-barra > i";
const SEL_RETANGULO = "svg[role=img] rect:is(.g-a, .g-b, .g-b2, .g-neg):not([transform])";
const SEL_ARCO = "svg[role=img] circle[stroke-dasharray]";
const graficoVisto = new WeakSet<Element>();

function animarGraficos(els: Element[]) {
  let nb = 0;
  let nr = 0;
  let na = 0;
  for (const e of els) {
    if (e.matches(SEL_BARRA)) {
      e.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 700, delay: nb++ * 70, easing: MOLA, fill: "backwards" });
    } else if (e.matches(SEL_RETANGULO)) {
      e.animate([{ transform: "scaleY(0)" }, { transform: "none" }], { duration: 700, delay: nr++ * 35, easing: MOLA, fill: "backwards" });
    } else if (e.matches(SEL_ARCO)) {
      const [a, b] = (e.getAttribute("stroke-dasharray") ?? "").split(/[ ,]+/).map(Number);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      e.animate([{ strokeDasharray: `0 ${b}` }, { strokeDasharray: `${a} ${b}` }], { duration: 820, delay: na++ * 70, easing: SAI, fill: "backwards" });
    }
  }
}

// ───────────── pagar uma conta (C) ─────────────
type Foto = { quando: number; lista: Element; pos: Map<Element, number>; porNome: Map<string, number> };
let fotoLista: Foto | null = null;
const SEL_LINHA = ".sl, li, .a-tr";
const nomeDaLinha = (li: Element) => (li.querySelector(".sl-n")?.textContent ?? li.textContent ?? "").trim().slice(0, 40);

function estouro(t: HTMLElement) {
  const r = t.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const cor = getComputedStyle(document.documentElement).getPropertyValue("--tint").trim() || "#0E837C";
  const casa = t.closest("dialog[open]") ?? document.body;
  for (let i = 0; i < 9; i++) {
    const p = document.createElement("i");
    const ang = (i / 9) * Math.PI * 2;
    const dist = 26 + (i % 3) * 6;
    p.className = "mv-ponto";
    p.style.cssText = `left:${cx - 3}px;top:${cy - 3}px;background:${i % 3 === 2 ? "#2bb673" : cor}`;
    casa.appendChild(p);
    const a = p.animate(
      [{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${Math.cos(ang) * dist}px,${Math.sin(ang) * dist}px) scale(.4)`, opacity: 0 }],
      { duration: 520, delay: 120, easing: SAI, fill: "both" },
    );
    a.onfinish = () => p.remove();
    window.setTimeout(() => p.remove(), 1200);
  }
}

function deslizarLista() {
  const f = fotoLista;
  if (!f) return;
  if (performance.now() - f.quando > 3000) return void (fotoLista = null);
  const raiz = f.lista.isConnected ? f.lista : document.querySelector(".app-main");
  if (!raiz) return;
  const linhas = [...raiz.querySelectorAll(SEL_LINHA)];
  let andou = false;
  const mover: [Element, number][] = [];
  for (const li of linhas) {
    const y0 = f.pos.get(li) ?? f.porNome.get(nomeDaLinha(li));
    const r = li.getBoundingClientRect();
    if (y0 == null || !r.height) continue;
    const dy = y0 - (r.top + window.scrollY);
    if (Math.abs(dy) > 2) {
      andou = true;
      mover.push([li, dy]);
    }
  }
  if (!andou) return;
  fotoLista = null;
  for (const [li, dy] of mover) li.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 380, easing: SAI });
  // a linha que entrou na lista agora aparece depois que as outras andaram (não fica uma por cima da outra)
  for (const li of linhas) {
    if (f.pos.has(li) || f.porNome.has(nomeDaLinha(li)) || !li.getBoundingClientRect().height) continue;
    li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 200, easing: "ease-out", fill: "backwards" });
  }
}

// ───────────── a pílula da aba que desliza ─────────────
function moverPilula(alvo?: Element | null, semTransicao = false) {
  if (calmo()) return;
  for (const barra of document.querySelectorAll<HTMLElement>(".tabbar, .side-nav")) {
    const rb = barra.getBoundingClientRect();
    if (!rb.width) continue;
    const a = (alvo && barra.contains(alvo) ? alvo : null) ?? barra.querySelector('a.on, a[aria-current="page"]');
    if (!a) {
      barra.style.setProperty("--mv-o", "0");
      continue;
    }
    // mede pelo centro e pelo tamanho de verdade: o botão pode estar afundado pelo toque (menor) neste instante
    const ra = a.getBoundingClientRect();
    const el = a as HTMLElement;
    const w = el.offsetWidth || ra.width;
    const h = el.offsetHeight || ra.height;
    const cx = ra.left + ra.width / 2;
    const cy = ra.top + ra.height / 2;
    const primeira = !barra.hasAttribute("data-mv-pil");
    if (primeira || semTransicao) barra.setAttribute("data-mv-parada", "");
    barra.style.setProperty("--mv-l", `${cx - w / 2 - rb.left - barra.clientLeft + barra.scrollLeft}px`);
    barra.style.setProperty("--mv-t", `${cy - h / 2 - rb.top - barra.clientTop + barra.scrollTop}px`);
    barra.style.setProperty("--mv-w", `${w}px`);
    barra.style.setProperty("--mv-h", `${h}px`);
    barra.style.setProperty("--mv-r", getComputedStyle(a).borderTopLeftRadius || "14px");
    barra.style.setProperty("--mv-o", "1");
    if (primeira) barra.setAttribute("data-mv-pil", "");
    if (primeira || semTransicao) {
      void barra.offsetWidth;
      barra.removeAttribute("data-mv-parada");
    }
  }
}

// ───────────── trocar de tela ─────────────
function ordemNoMenu(caminho: string) {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".tabbar a[href], .side-nav a[href]")].filter((a) => a.getBoundingClientRect().width > 0);
  return links.findIndex((a) => a.getAttribute("href") === caminho);
}
let andando = 0;
function entrarTela(de: string, para: string) {
  const main = telaAtual();
  if (!main) return;
  if (calmo()) {
    main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: "ease-out" });
    return;
  }
  const t = direcaoTroca(de, para, ordemNoMenu, new Date());
  const p = passoDaTroca(t, computador());
  // enquanto a tela anda de lado, ela não pode alargar a página (no celular, a barra de baixo descia junto)
  const html = document.documentElement;
  html.setAttribute("data-mv-andando", "");
  window.clearTimeout(andando);
  andando = window.setTimeout(() => html.removeAttribute("data-mv-andando"), p.ms + 400);
  main.animate([{ opacity: 0, transform: `translateX(${p.dx}px)` }, { opacity: 1, transform: "none" }], { duration: p.ms, easing: SAI });
  if (!p.cascata) return;
  pecas(main, 1, 7).forEach((el, i) =>
    el.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: 60 + i * 45, easing: SAI, fill: "backwards" }),
  );
  document.querySelector(".tabbar a.on svg")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }], { duration: 340, easing: "ease-out" });
}

// ───────────── abrir o app (embaçado, escolhido em 19/12) ─────────────
// A tela já está à mostra, embaçada, com a vírgula da marca se desenhando por cima (movimento.css).
// Quando ela termina, o embaçado some, ela vai para o número e a tela entra como antes (C): pedaços subindo e o número contando.
function abrirApp(procurarGraficos: () => void) {
  const html = document.documentElement;
  const acabar = () => {
    html.removeAttribute("data-abrindo");
    html.removeAttribute("data-abrindo-em");
    procurarGraficos();
  };
  try {
    localStorage.setItem("mb:abertura", chaveDia(new Date()));
  } catch {}
  const capa = document.querySelector<HTMLElement>(".mv-capa");
  // há quanto tempo a tela embaçada está à mostra (o roteirinho do <head> anota quando marcou)
  const desde = performance.now() - (Number(html.getAttribute("data-abrindo-em")) || 0);
  // pediu menos movimento, ou demorou tanto que a tela já ficou nítida sozinha (3 s): sem abertura
  if (calmo() || !capa || desde > 2700) return acabar();
  html.setAttribute("data-abrindo", "2");
  // espera a vírgula terminar de se desenhar (com um limite), e fica um instante desenhada
  const desenho = capa.querySelector(".vg-corpo")?.getAnimations?.()[0];
  const desenhado = desenho && desenho.playState !== "finished" ? desenho.finished.then(() => 160, () => 0) : Promise.resolve(desde > 1300 ? 0 : 160);
  const limite = new Promise<number>((r) => window.setTimeout(() => r(0), 1400));
  void Promise.race([desenhado, limite]).then((pausa) => window.setTimeout(() => clarear(capa, acabar), pausa));
}

function clarear(capa: HTMLElement, acabar: () => void) {
  const html = document.documentElement;
  html.setAttribute("data-abrindo", "3");
  const main = telaAtual();
  const lista = main ? pecas(main, 0, 7) : [];
  const alvo = document.querySelector(".cv-num .v-on") ?? document.querySelector(".app-main h1");
  const r = alvo?.getBoundingClientRect() ?? { left: 20, top: 80, height: 40 };
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  capa.querySelector("svg")?.animate(
    [{ transform: "none", opacity: 1 }, { transform: `translate(${r.left + 24 - cx}px, ${r.top + r.height / 2 - cy}px) scale(.34)`, opacity: 0 }],
    { duration: 560, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" },
  );
  // o embaçado vai sumindo até a tela ficar nítida (e a capa some no fim, para valer em todo aparelho)
  const embacado = "blur(22px) saturate(1.2)";
  const nitido = "blur(0px) saturate(1)";
  capa.animate(
    [
      { backdropFilter: embacado, webkitBackdropFilter: embacado, opacity: 1 },
      { opacity: 1, offset: 0.55 },
      { backdropFilter: nitido, webkitBackdropFilter: nitido, backgroundColor: "transparent", opacity: 0 },
    ],
    { duration: 600, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
  );
  // os pedaços da tela sobem um pouco, um depois do outro, enquanto ficam nítidos
  lista.forEach((el, i) => el.animate([{ transform: "translateY(14px)" }, { transform: "none" }], { duration: 460, delay: i * 45, easing: SAI, fill: "backwards" }));
  // o número do mês conta de zero até o valor
  const v = document.querySelector<HTMLElement>(".cv-num .v-on");
  const valor = lerValor(v?.textContent);
  if (v && valor) {
    v.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 110 });
    contarNumero(v, 0, valor, 100);
  }
  window.setTimeout(acabar, 660);
}

/** Desenha a vírgula da abertura já no HTML (aparece por cima da tela embaçada antes de o app carregar). */
export function CapaAbertura() {
  return (
    <div className="mv-capa" aria-hidden="true">
      <svg viewBox={VIRGULA_CAIXA} width="80" height="101">
        <Virgula desenha />
      </svg>
    </div>
  );
}

// ───────────── tudo junto ─────────────
export function Movimento() {
  const caminho = usePathname() || "/";
  const anterior = useRef(caminho);
  const procurar = useRef<() => void>(() => {});

  // trocou de tela: a tela nova entra, a pílula anda, os números não contam
  useLayoutEffect(() => {
    const de = anterior.current;
    anterior.current = caminho;
    if (de === caminho) return;
    anotarNumeros();
    moverPilula();
    if (!abrindo()) entrarTela(de, caminho);
  }, [caminho]);

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-mov", "");
    const tira: (() => void)[] = [() => html.removeAttribute("data-mov")];
    const ouvir = <K extends keyof WindowEventMap>(tipo: K, f: (e: WindowEventMap[K]) => void, opc: AddEventListenerOptions | boolean = true) => {
      window.addEventListener(tipo, f, opc);
      tira.push(() => window.removeEventListener(tipo, f, opc));
    };

    // gráficos: crescem na primeira vez que aparecem na tela
    const io = new IntersectionObserver(
      (vistos) => {
        const novos = vistos.filter((v) => v.isIntersecting).map((v) => v.target);
        novos.forEach((e) => io.unobserve(e));
        if (novos.length && !calmo()) animarGraficos(novos);
      },
      { threshold: 0.15 },
    );
    tira.push(() => io.disconnect());
    procurar.current = () => {
      if (calmo() || abrindo()) return;
      document.querySelectorAll(`.app-main :is(${SEL_BARRA}), .app-main :is(${SEL_RETANGULO}), .app-main :is(${SEL_ARCO})`).forEach((e) => {
        if (graficoVisto.has(e)) return;
        graficoVisto.add(e);
        io.observe(e);
      });
    };

    // a tela muda (o app escreveu um número novo, a lista andou, apareceu gráfico)
    let quadro = 0;
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        varrerNumeros();
        deslizarLista();
        procurar.current();
      });
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    tira.push(() => mo.disconnect(), () => cancelAnimationFrame(quadro));
    anotarNumeros();

    // a pílula: no lugar certo ao abrir, ao tocar e quando a barra muda de tamanho
    moverPilula();
    const ro = new ResizeObserver(() => moverPilula(null, true));
    document.querySelectorAll(".tabbar, .side-nav").forEach((b) => ro.observe(b));
    tira.push(() => ro.disconnect());
    ouvir("click", (e) => {
      const a = (e.target as Element | null)?.closest?.(".tabbar a, .side-nav a");
      if (a && !(e as MouseEvent).metaKey && !(e as MouseEvent).ctrlKey) moverPilula(a);
    });

    // toque (B): o botão afunda de leve e volta
    const TOCAVEL = "button, .btn, .cv-at, summary, a.pn-mes, .pn-row, .tabbar a, .side-nav a, .menu-lista a, a.sec-link, .cv-nav";
    let apertado: { el: HTMLElement; quando: number; base: string } | null = null;
    ouvir("pointerdown", (e) => {
      if (calmo() || e.button !== 0) return;
      const alvo = e.target as Element | null;
      // pagar (C): pula, solta os pontinhos e a lista se arruma deslizando
      if (!(alvo instanceof Element)) return;
      const tick = alvo.closest<HTMLButtonElement>("button.tick");
      if (tick && !tick.disabled) {
        const lista = tick.closest(".sec-corpo, .a-tbl, ul, ol, section") ?? tick.parentElement ?? document.body;
        const pos = new Map<Element, number>();
        const porNome = new Map<string, number>();
        for (const li of lista.querySelectorAll(SEL_LINHA)) {
          // só as linhas que estão à vista (a lista guarda contas escondidas, que não têm lugar na tela)
          const r = li.getBoundingClientRect();
          if (!r.height) continue;
          pos.set(li, r.top + window.scrollY);
          porNome.set(nomeDaLinha(li), r.top + window.scrollY);
        }
        fotoLista = { quando: performance.now(), lista, pos, porNome };
        if (!tick.classList.contains("on")) {
          tick.animate([{ transform: "scale(1)" }, { transform: "scale(.82)", offset: 0.35 }, { transform: "scale(1.12)", offset: 0.7 }, { transform: "scale(1)" }], { duration: 440, easing: "ease-out" });
          estouro(tick);
        }
        return;
      }
      const el = alvo.closest<HTMLElement>(TOCAVEL);
      if (!el || el.matches(":disabled") || el.closest(".anotar, .side-ask") || el.querySelector(".carinha")) return;
      // título de seção (summary) não afunda: no Chrome do Android, depois do "afundar", o título às vezes deixava
      // de receber o dedo até o app ser reaberto. Ele já escurece de leve ao tocar (o fundo muda), o que basta.
      if (el.tagName === "SUMMARY") return;
      const r = el.getBoundingClientRect();
      if (r.height > 160 || r.width * r.height > 0.3 * window.innerWidth * window.innerHeight) return;
      el.getAnimations().filter((a) => a.id === "mv-toque").forEach((a) => a.cancel());
      const t = getComputedStyle(el).transform;
      const base = t && t !== "none" ? `${t} ` : "";
      const an = el.animate([{ transform: `${base}scale(1)` }, { transform: `${base}scale(.96)` }], { duration: 90, easing: "ease-out", fill: "forwards" });
      an.id = "mv-toque";
      apertado = { el, quando: performance.now(), base };
    });
    const soltar = () => {
      const a = apertado;
      if (!a) return;
      apertado = null;
      window.setTimeout(() => {
        a.el.getAnimations().filter((x) => x.id === "mv-toque").forEach((x) => x.cancel());
        if (a.el.isConnected) a.el.animate([{ transform: `${a.base}scale(.96)` }, { transform: `${a.base}scale(1)` }], { duration: 220, easing: SAI });
      }, Math.max(0, 150 - (performance.now() - a.quando)));
    };
    ouvir("pointerup", soltar);
    ouvir("pointercancel", soltar);

    // seção que abre e fecha no lugar (B)
    // O toque nunca se perde: um segundo toque logo em cima do primeiro (o dedo tremeu) é ignorado, mas, passado
    // esse instante, a seção termina na hora o que estava fazendo e atende. Se a animação não terminar (aparelho
    // ocupado, app indo para o fundo), um relógio termina por ela; e se algo falhar, abre e fecha do jeito simples.
    const secoes = new WeakMap<HTMLDetailsElement, { desde: number; pronto: () => void }>();
    ouvir("click", (e) => {
      let s = (e.target as Element | null)?.closest?.("details.sec > summary") as HTMLElement | null | undefined;
      // rede de segurança: o toque caiu na própria seção, mas em cima do título (o navegador "perdeu" o título).
      // Atende como se fosse no título e redesenha o título, para o próximo toque já chegar certo.
      let perdido = false;
      const t = e.target;
      if (!s && t instanceof HTMLDetailsElement && t.matches("details.sec")) {
        const c = t.querySelector<HTMLElement>(":scope > summary");
        const r = c?.getBoundingClientRect();
        const { clientX: x, clientY: y } = e as MouseEvent;
        if (c && r && r.height && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
          s = c;
          perdido = true;
          c.style.opacity = "0.999";
          requestAnimationFrame(() => requestAnimationFrame(() => c.style.removeProperty("opacity")));
        }
      }
      if (!s) return;
      if (calmo()) {
        if (perdido) {
          e.preventDefault();
          const d0 = s.parentElement as HTMLDetailsElement;
          if (!(d0.classList.contains("fixa-pc") && window.matchMedia("(min-width: 1101px)").matches)) d0.open = !d0.open;
        }
        return;
      }
      const d = s.parentElement as HTMLDetailsElement;
      // no computador o painel fixo não fecha (a própria seção cuida disso)
      if (d.classList.contains("fixa-pc") && window.matchMedia("(min-width: 1101px)").matches) return;
      e.preventDefault();
      const indo = secoes.get(d);
      if (indo) {
        if (performance.now() - indo.desde < 180) return;
        indo.pronto();
      }
      const abre = !d.open;
      try {
        const corpo = [...d.children].filter((c) => c !== s);
        const h0 = d.getBoundingClientRect().height;
        let h1: number;
        if (abre) {
          d.open = true;
          h1 = d.getBoundingClientRect().height;
        } else {
          d.open = false;
          h1 = d.getBoundingClientRect().height;
          d.open = true;
          d.dataset.mvFechando = "1";
        }
        d.dataset.mvAnim = "1";
        const ov = d.style.overflow;
        d.style.overflow = "hidden";
        const dur = abre ? 260 : 208;
        const anims = [d.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: dur, easing: abre ? SAI : "cubic-bezier(.4,0,.6,1)" })];
        if (abre) corpo.forEach((c) => anims.push(c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 40, easing: SAI, fill: "backwards" })));
        let feito = false;
        const pronto = () => {
          if (feito) return;
          feito = true;
          secoes.delete(d);
          window.clearTimeout(relogio);
          anims.forEach((a) => {
            a.onfinish = null;
            a.oncancel = null;
            if (a.playState !== "finished") a.cancel();
          });
          d.open = abre;
          d.style.overflow = ov;
          delete d.dataset.mvAnim;
          delete d.dataset.mvFechando;
        };
        const relogio = window.setTimeout(pronto, dur + 250);
        anims[0].onfinish = pronto;
        anims[0].oncancel = pronto;
        secoes.set(d, { desde: performance.now(), pronto });
      } catch {
        d.open = abre;
        d.style.overflow = "";
        delete d.dataset.mvAnim;
        delete d.dataset.mvFechando;
      }
    });

    // folhas (B): sobem de baixo no celular; no meio da tela, aparecem crescendo de leve
    const proto = HTMLDialogElement.prototype;
    const abrirOrig = proto.showModal;
    const fecharOrig = proto.close;
    const fechando = new WeakMap<HTMLDialogElement, Animation[]>();
    proto.showModal = function (this: HTMLDialogElement) {
      const indo = fechando.get(this);
      if (indo && this.open) {
        // abriu de novo enquanto fechava: fica aberta
        fechando.delete(this);
        indo.forEach((a) => a.cancel());
        return;
      }
      abrirOrig.call(this);
      if (!this.classList.contains("folha")) return;
      const corpo = this.querySelector<HTMLElement>(":scope > .folha-corpo") ?? this;
      // a folha já está aberta (e a tela de trás, bloqueada): se a animação de entrada parar no meio (aparelho
      // ocupado, app indo para o fundo), um relógio a termina, para a folha nunca ficar invisível por cima de tudo
      const garantir = (a: Animation, ms: number) =>
        window.setTimeout(() => {
          if (a.playState !== "finished" && a.playState !== "idle") a.finish();
        }, ms + 400);
      if (calmo()) {
        garantir(corpo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease-out" }), 150);
        return;
      }
      if (largo()) garantir(corpo.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: SAI }), 260);
      // a conversa no celular sobe curtinho: o teclado do iPhone abre junto e não pode achar a caixa fora da tela
      else if (this.classList.contains("conversa")) garantir(corpo.animate([{ opacity: 0.6, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: SAI }), 300);
      else garantir(corpo.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.9,.25,1)" }), 320);
      try {
        garantir(this.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 256, pseudoElement: "::backdrop" }), 256);
      } catch {}
    };
    proto.close = function (this: HTMLDialogElement, v?: string) {
      if (!this.open || !this.classList.contains("folha") || fechando.has(this) || calmo() || document.visibilityState === "hidden") {
        if (!fechando.has(this)) fecharOrig.call(this, v);
        return;
      }
      const corpo = this.querySelector<HTMLElement>(":scope > .folha-corpo") ?? this;
      const an = corpo.animate(
        [{ transform: "none", opacity: 1 }, largo() ? { transform: "translateY(8px)", opacity: 0 } : { transform: "translateY(100%)", opacity: 1 }],
        { duration: 220, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" },
      );
      const lista = [an];
      try {
        lista.push(this.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, pseudoElement: "::backdrop", fill: "forwards" }));
      } catch {}
      fechando.set(this, lista);
      const fim = () => {
        if (fechando.get(this) !== lista) return;
        fechando.delete(this);
        fecharOrig.call(this, v);
        lista.forEach((a) => a.cancel());
      };
      an.onfinish = fim;
      window.setTimeout(fim, 450);
    };
    tira.push(() => {
      proto.showModal = abrirOrig;
      proto.close = fecharOrig;
    });
    // Esc também fecha deslizando
    const cancelar = (e: Event) => {
      const d = e.target;
      if (d instanceof HTMLDialogElement && d.classList.contains("folha") && !calmo()) {
        e.preventDefault();
        d.close();
      }
    };
    document.addEventListener("cancel", cancelar, true);
    // a folha fechou: o número que esperava atrás dela conta agora
    const fechou = () => window.setTimeout(soltarFila, 40);
    document.addEventListener("close", fechou, true);
    tira.push(() => {
      document.removeEventListener("cancel", cancelar, true);
      document.removeEventListener("close", fechou, true);
    });

    // abrir o app: na primeira vez do dia, ou sempre que o app instalado abre do zero (o <head> já escondeu a tela)
    if (abrindo()) abrirApp(() => procurar.current());
    else procurar.current();

    return () => tira.forEach((f) => f());
  }, []);

  return <CapaAbertura />;
}
