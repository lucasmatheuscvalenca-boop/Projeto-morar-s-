"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Lancar } from "./Lancar";

const items = [
  { href: "/", label: "Mês", match: (p: string) => p === "/" || p.startsWith("/mes") },
  { href: "/plano", label: "Plano", match: (p: string) => p.startsWith("/plano") || p.startsWith("/contas") },
  { href: "/resumo", label: "Resumo", match: (p: string) => p.startsWith("/resumo") },
];

export function Nav() {
  const path = usePathname() || "/";
  const dlg = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);
  if (path.startsWith("/login") || path.startsWith("/privacidade")) return null;
  return (
    <>
      <nav className="nav" aria-label="Navegação">
        <ul>
          {items.map(({ href, label, match }) => (
            <li key={href}>
              <Link href={href} className={match(path) ? "on" : ""} aria-current={match(path) ? "page" : undefined}>
                {label}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="nav-plus"
              aria-label="Anotar"
              onClick={() => {
                dlg.current?.showModal();
                setAberto(true);
              }}
            >
              <span className="plus" aria-hidden="true">+</span>
            </button>
          </li>
        </ul>
      </nav>
      <dialog
        ref={dlg}
        className="folha"
        aria-label="Conversa com o banqueiro"
        onClose={() => setAberto(false)}
        onClick={(e) => {
          if (e.target === dlg.current) dlg.current?.close();
        }}
      >
        <div className="folha-corpo">
          <div className="folha-grab" />
          <div className="folha-topo">
            <b>Seu banqueiro <span className="a-note" style={{ fontWeight: 400 }}>escreva como no WhatsApp</span></b>
            <button type="button" className="folha-x" onClick={() => dlg.current?.close()} aria-label="Fechar">×</button>
          </div>
          <Lancar aberto={aberto} />
        </div>
      </dialog>
    </>
  );
}
