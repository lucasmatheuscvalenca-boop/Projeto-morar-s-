"use client";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { IconChevR } from "./icons";

/**
 * Uma linha que abre no lugar: o nome e o total; tocou, a lista aparece logo abaixo;
 * tocou de novo, fecha. Este aparelho lembra quais a pessoa deixou abertas.
 */
export function Secao({
  id, titulo, sub, valor, neg = false, children, className = "",
}: {
  id: string;
  titulo: ReactNode;
  sub?: ReactNode;
  valor?: ReactNode;
  neg?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(`mb:sec:${id}`) === "1" && ref.current) ref.current.open = true;
    } catch {}
  }, [id]);
  return (
    <details
      ref={ref}
      className={`sec ${className}`}
      onToggle={(e) => {
        try {
          localStorage.setItem(`mb:sec:${id}`, e.currentTarget.open ? "1" : "0");
        } catch {}
      }}
    >
      <summary>
        <span className="sec-t"><b>{titulo}</b>{sub ? <small>{sub}</small> : null}</span>
        <span className={`sec-v num ${neg ? "neg" : ""}`}>{valor}</span>
        <span className="sec-s" aria-hidden="true"><IconChevR /></span>
      </summary>
      <div className="sec-corpo">{children}</div>
    </details>
  );
}

/** Linha do mesmo jeito, mas que leva para outra tela. */
export function SecaoLink({ href, titulo, sub, valor, antes }: { href: string; titulo: ReactNode; sub?: ReactNode; valor?: ReactNode; /** um anel ou ícone à esquerda */ antes?: ReactNode }) {
  return (
    <Link href={href} className={`sec sec-link ${antes ? "com-antes" : ""}`}>
      {antes}
      <span className="sec-t"><b>{titulo}</b>{sub ? <small>{sub}</small> : null}</span>
      <span className="sec-v num">{valor}</span>
      <span className="sec-s" aria-hidden="true"><IconChevR /></span>
    </Link>
  );
}
