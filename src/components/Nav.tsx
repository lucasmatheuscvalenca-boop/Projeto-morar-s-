"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCalendar, IconChart, IconGear, IconHome, IconPlus } from "./icons";

const items = [
  { href: "/", label: "Início", icon: IconHome, match: (p: string) => p === "/" },
  { href: "/mes", label: "Mês", icon: IconCalendar, match: (p: string) => p.startsWith("/mes") || p.startsWith("/contas") },
  { href: "/novo", label: "Lançar", icon: IconPlus, match: (p: string) => p.startsWith("/novo"), plus: true },
  { href: "/resumo", label: "Resumo", icon: IconChart, match: (p: string) => p.startsWith("/resumo") },
  { href: "/ajustes", label: "Ajustes", icon: IconGear, match: (p: string) => p.startsWith("/ajustes") },
];

export function Nav() {
  const path = usePathname() || "/";
  if (path.startsWith("/login")) return null;
  return (
    <nav className="nav" aria-label="Navegação">
      <ul>
        {items.map(({ href, label, icon: Icon, match, plus }) => (
          <li key={href}>
            <Link href={href} className={match(path) ? "on" : ""} aria-current={match(path) ? "page" : undefined}>
              {plus ? <span className="plus"><Icon /></span> : <Icon />}
              {!plus && label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
