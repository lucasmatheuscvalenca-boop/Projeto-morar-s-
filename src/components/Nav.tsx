"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconPlus } from "./icons";

const items = [
  { href: "/", label: "Início", match: (p: string) => p === "/" },
  { href: "/mes", label: "Mês", match: (p: string) => p.startsWith("/mes") || p.startsWith("/contas") },
  { href: "/novo", label: "Lançar", match: (p: string) => p.startsWith("/novo"), plus: true },
  { href: "/resumo", label: "Resumo", match: (p: string) => p.startsWith("/resumo") },
  { href: "/ajustes", label: "Ajustes", match: (p: string) => p.startsWith("/ajustes") },
];

export function Nav() {
  const path = usePathname() || "/";
  if (path.startsWith("/login") || path.startsWith("/privacidade")) return null;
  return (
    <nav className="nav" aria-label="Navegação">
      <ul>
        {items.map(({ href, label, match, plus }) => (
          <li key={href}>
            <Link href={href} className={match(path) ? "on" : ""} aria-current={match(path) ? "page" : undefined} aria-label={plus ? label : undefined}>
              {plus ? <span className="plus"><IconPlus /></span> : label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
