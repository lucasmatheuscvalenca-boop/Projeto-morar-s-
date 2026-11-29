import Link from "next/link";
import type { ReactNode } from "react";
import { IconAjustes } from "./icons";
import { Olho } from "./Olho";

/** Barra do topo de toda aba: à esquerda o que for da tela (meses, voltar); à direita o olho e os Ajustes. */
export function TopBar({ children }: { children?: ReactNode }) {
  return (
    <div className="a-top">
      <div className="meses">{children}</div>
      <div className="acts">
        <Olho />
        <Link href="/ajustes" className="engrenagem" aria-label="Ajustes" title="Ajustes">
          <IconAjustes />
        </Link>
      </div>
    </div>
  );
}
