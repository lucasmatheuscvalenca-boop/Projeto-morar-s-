"use client";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { IconChevR } from "./icons";

/** No computador (tela larga), as seções do painel ficam sempre abertas, lado a lado. */
const PC = "(min-width: 1101px)";
const ehPc = () => typeof window !== "undefined" && window.matchMedia(PC).matches;

/**
 * Uma linha que abre no lugar: o nome e o total; tocou, a lista aparece logo abaixo;
 * tocou de novo, fecha. Este aparelho lembra quais a pessoa deixou abertas.
 * Com `fixaNoPc`, no computador ela fica sempre aberta e o título vira só cabeçalho.
 */
export function Secao({
  id, titulo, sub, valor, neg = false, children, className = "", fixaNoPc = false, abertaNoCelular = false, icone,
}: {
  id: string;
  titulo: ReactNode;
  sub?: ReactNode;
  valor?: ReactNode;
  neg?: boolean;
  children: ReactNode;
  className?: string;
  fixaNoPc?: boolean;
  /** começa aberta no celular (a pessoa pode fechar, e o aparelho lembra) */
  abertaNoCelular?: boolean;
  /** o desenho redondo à esquerda do nome (no celular e no iPad em pé) */
  icone?: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(`mb:sec:${id}`);
      if (salvo === "1" && ref.current) ref.current.open = true;
      // a que começa aberta no celular fecha se a pessoa tinha fechado
      if (salvo === "0" && abertaNoCelular && !ehPc() && ref.current) ref.current.open = false;
    } catch {}
    if (!fixaNoPc) return;
    const mq = window.matchMedia(PC);
    const abre = () => {
      if (mq.matches && ref.current) ref.current.open = true;
    };
    abre();
    mq.addEventListener("change", abre);
    return () => mq.removeEventListener("change", abre);
  }, [id, fixaNoPc, abertaNoCelular]);
  return (
    <details
      ref={ref}
      data-sec={id}
      open={abertaNoCelular || undefined}
      className={`sec ${fixaNoPc ? "fixa-pc" : ""} ${icone ? "com-ic" : ""} ${className}`}
      onToggle={(e) => {
        if (fixaNoPc && ehPc()) return;
        try {
          localStorage.setItem(`mb:sec:${id}`, e.currentTarget.open ? "1" : "0");
        } catch {}
      }}
    >
      <summary
        onClick={(e) => {
          // no computador o painel não fecha: o título é só cabeçalho
          if (fixaNoPc && ehPc()) e.preventDefault();
        }}
      >
        {icone ? <span className="sec-ic-d" aria-hidden="true">{icone}</span> : null}
        <span className="sec-t"><b>{titulo}</b>{sub ? <small>{sub}</small> : null}</span>
        <span className={`sec-v num ${neg ? "neg" : ""}`}>{valor}</span>
        <span className="sec-s" aria-hidden="true"><IconChevR /></span>
      </summary>
      <div className="sec-corpo">{children}</div>
    </details>
  );
}

/** Linha do mesmo jeito, mas que leva para outra tela. */
export function SecaoLink({ href, titulo, sub, valor, antes, className = "" }: { href: string; titulo: ReactNode; sub?: ReactNode; valor?: ReactNode; /** um anel ou ícone à esquerda */ antes?: ReactNode; className?: string }) {
  return (
    <Link href={href} className={`sec sec-link ${antes ? "com-antes" : ""} ${className}`}>
      {antes}
      <span className="sec-t"><b>{titulo}</b>{sub ? <small>{sub}</small> : null}</span>
      <span className="sec-v num">{valor}</span>
      <span className="sec-s" aria-hidden="true"><IconChevR /></span>
    </Link>
  );
}
