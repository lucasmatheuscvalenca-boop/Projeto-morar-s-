import { Fragment } from "react";
import { linhaBonita } from "@/lib/boleto";

/** O código do boleto em blocos, como no papel. A linha só quebra entre um bloco e outro (nunca no meio de um).
 *  Um código fora do padrão (sem blocos) continua podendo quebrar em qualquer ponto, para não passar da tela. */
export function CodigoBoleto({ codigo }: { codigo: string }) {
  const blocos = linhaBonita(codigo).split(/\s+/).filter(Boolean);
  return (
    <code className="boleto-cod num">
      {blocos.map((b, i) => (
        <Fragment key={i}>
          {i ? " " : ""}
          <span className={b.length <= 16 ? "boleto-bl" : undefined}>{b}</span>
        </Fragment>
      ))}
    </code>
  );
}
