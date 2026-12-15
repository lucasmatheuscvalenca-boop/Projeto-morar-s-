import type { ReactNode } from "react";
import { BotaoAjuda, BotaoMenu, Voltar } from "./TopoBotoes";
import { Olho } from "./Olho";

/**
 * Topo de toda tela: o nome da tela e, à direita, o olho e o "⋯" (o resto do app).
 * Nas telas de dentro, uma seta volta para onde a pessoa estava.
 */
export function TopBar({ titulo, voltar, children }: { titulo: string; /** para onde a seta volta se não houver histórico */ voltar?: string; children?: ReactNode }) {
  return (
    <header className="topo">
      {voltar && <Voltar para={voltar} />}
      <h1>{titulo}</h1>
      <div className="acts">
        {children}
        <Olho />
        <BotaoAjuda />
        <BotaoMenu />
      </div>
    </header>
  );
}
