"use client";

// O cartão desenhado: o banco, o modelo, o chip, o final e a bandeira, com as cores do modelo. Sobe e inclina seguindo
// o dedo ou o mouse (parado para quem pediu menos movimento no aparelho).
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { bancoPorChave, visualDoCartao, type BancoCartao, type Rede } from "@/lib/cartoesVisual";

const LOGOS = "/marca/logos.svg?v=1";
const REDES_SVG = "/marca/redes.svg?v=1";

/** O que o cartão precisa para aparecer (o mesmo do cadastro). */
export interface DadosCartao {
  id: string;
  nome: string;
  banco?: string;
  modelo?: string;
  bandeira?: string;
  final?: string;
}

/** A bolinha do banco (como a das marcas nas listas). */
export function BolinhaBanco({ banco: dado, size = 40, cartao }: {
  /** o banco, ou só a chave dele (do servidor, que não manda o banco inteiro) */
  banco: BancoCartao | string;
  size?: number;
  /** é um cartão já cadastrado (não a escolha do banco): sem banco, mostra um cartão no lugar do "+" de "Outro" */
  cartao?: boolean;
}) {
  const banco = typeof dado === "string" ? bancoPorChave(dado) : dado;
  const tinta = banco.tinta ?? "#fff";
  const semBanco = cartao && banco.chave === "outro";
  return (
    <span className={`cx-bol${banco.logo ? " lg" : ""}`} style={{ width: size, height: size, background: banco.cor, color: tinta, fontSize: (banco.letra ?? "").length > 1 ? size * 0.34 : size * 0.42 }} aria-hidden="true">
      {semBanco ? (
        <svg viewBox="0 0 24 24" className="cx-bol-cartao"><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10.5h18M7 14.5h3.5" /></svg>
      ) : banco.logo ? (
        <svg viewBox="0 0 24 24"><use href={`${LOGOS}#m-${banco.logo}`} /></svg>
      ) : (
        banco.letra
      )}
    </span>
  );
}

export function Bandeira({ rede }: { rede: Rede }) {
  if (rede === "mastercard")
    return (
      <span className="cx-rede" aria-label="Mastercard">
        <svg viewBox="0 0 40 26" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="#EB001B" /><circle cx="27" cy="13" r="12" fill="#F79E1B" /><path d="M20 3.3a12 12 0 0 1 0 19.4a12 12 0 0 1 0-19.4z" fill="#FF5F00" /></svg>
      </span>
    );
  if (rede === "visa") return <span className="cx-rede visa" aria-label="Visa"><svg viewBox="0 0 24 24" aria-hidden="true"><use href={`${REDES_SVG}#r-visa`} /></svg></span>;
  if (rede === "amex") return <span className="cx-rede" aria-label="American Express"><svg viewBox="0 0 24 24" aria-hidden="true"><use href={`${REDES_SVG}#r-amex`} /></svg></span>;
  return <span className="cx-rede" aria-label="Elo"><span className="txt">elo</span></span>;
}

/**
 * O cartão sobe e inclina seguindo o dedo ou o mouse. `aoTocar`: um toque (sem arrastar) ou Enter/Espaço.
 * `pode`: se agora pode inclinar (no baralho, só o da frente).
 */
export function useInclinar(ref: React.RefObject<HTMLElement | null>, aoTocar?: () => void, pode: () => boolean = () => true) {
  const toque = useRef(aoTocar);
  const podeRef = useRef(pode);
  toque.current = aoTocar;
  podeRef.current = pode;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let alvo = { x: 0.5, y: 0.5 };
    let ini: [number, number] | null = null;
    let andou = 0;
    let apertado = false;
    const aplica = () => {
      raf = 0;
      const k = calmo.matches ? 0 : 1;
      el.style.setProperty("--rx", `${((0.5 - alvo.y) * 16 * k).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${((alvo.x - 0.5) * 20 * k).toFixed(2)}deg`);
      el.style.setProperty("--gx", `${(alvo.x * 100).toFixed(1)}%`);
      el.style.setProperty("--gy", `${(alvo.y * 100).toFixed(1)}%`);
    };
    const pede = () => {
      if (!raf) raf = requestAnimationFrame(aplica);
    };
    const mexe = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      alvo = { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
      if (ini) andou = Math.max(andou, Math.hypot(e.clientX - ini[0], e.clientY - ini[1]));
      pede();
    };
    const solta = () => {
      apertado = false;
      ini = null;
      el.classList.remove("erguido");
      alvo = { x: 0.5, y: 0.5 };
      pede();
    };
    const down = (e: PointerEvent) => {
      apertado = true;
      ini = [e.clientX, e.clientY];
      andou = 0;
      if (podeRef.current()) {
        el.classList.add("erguido");
        mexe(e);
      }
    };
    const move = (e: PointerEvent) => {
      if ((e.pointerType === "mouse" || apertado) && podeRef.current()) {
        el.classList.add("erguido");
        mexe(e);
      } else if (ini) andou = Math.max(andou, Math.hypot(e.clientX - ini[0], e.clientY - ini[1]));
    };
    const up = () => {
      const foiToque = apertado && andou < 10;
      solta();
      if (foiToque) toque.current?.();
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") solta();
    };
    const tecla = (e: KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && toque.current) {
        e.preventDefault();
        toque.current();
      }
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointercancel", solta);
    el.addEventListener("keydown", tecla);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointercancel", solta);
      el.removeEventListener("keydown", tecla);
    };
  }, [ref]);
}

/** O valor escrito no meio do cartão (o da frente da carteira): "Próxima fatura", o valor grande e quando vence. */
export interface DestaqueCartao {
  rotulo: string;
  valor: ReactNode;
  sub?: string;
}

const NFC = <svg className="c-nfc" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7.5a6.5 6.5 0 0 1 0 9M11.5 5a10 10 0 0 1 0 14M15 3a13.5 13.5 0 0 1 0 18" /></svg>;

/**
 * A frente do cartão. `valor`: o que vai no canto de cima (a fatura), se for para mostrar.
 * `destaque`: no lugar do chip, o valor da fatura escrito grande no meio do cartão.
 */
export function CartaoFace({
  c,
  valor,
  destaque,
  className,
  style,
  aoTocar,
  pode,
  rotulo,
  mini,
}: {
  c: DadosCartao;
  valor?: ReactNode;
  destaque?: DestaqueCartao;
  className?: string;
  style?: CSSProperties;
  aoTocar?: () => void;
  pode?: () => boolean;
  rotulo?: string;
  mini?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useInclinar(ref, aoTocar, pode);
  const v = visualDoCartao(c);
  const b = v.banco;
  // banco "outro": o nome que a pessoa deu, no lugar do banco e do modelo
  const outro = b.chave === "outro";
  return (
    <div
      ref={ref}
      className={`cx-cartao${mini ? " mini" : ""}${className ? ` ${className}` : ""}`}
      style={{ ...style, ["--cbg" as string]: v.modelo.fundo, ["--ink" as string]: v.modelo.tinta }}
      role={aoTocar ? "button" : "img"}
      tabIndex={aoTocar ? 0 : undefined}
      aria-label={rotulo ?? `${b.chave === "outro" ? c.nome : `${b.nome} ${v.modelo.nome}`}${v.final ? `, final ${v.final}` : ""}`}
      data-id={c.id}
    >
      <div className="c-in">
        <div className="c-topo">
          <span className={`c-marca${outro ? " nome" : ""}`}>{b.logo ? <svg viewBox="0 0 24 24" aria-hidden="true"><use href={`${LOGOS}#m-${b.logo}`} /></svg> : outro ? c.nome : b.marca}</span>
          {!outro && <span className="c-mod">{v.modelo.nome}</span>}
          {destaque ? <span className="c-val c-val-nfc">{NFC}</span> : valor != null && <span className="c-val">{valor}</span>}
        </div>
        {destaque ? (
          <div className="c-dest">
            <small>{destaque.rotulo}</small>
            <b>{destaque.valor}</b>
            {destaque.sub && <span>{destaque.sub}</span>}
          </div>
        ) : (
          <div className="c-meio">
            <i className="c-chip" />
            {NFC}
          </div>
        )}
        <div className="c-pe">
          <span className="c-num">•••• {v.final ?? "····"}</span>
          <Bandeira rede={v.rede} />
        </div>
      </div>
    </div>
  );
}

