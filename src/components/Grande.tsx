import { money } from "@/lib/money";
import { Valor } from "./Valor";

/** O número grande: "R$" e os centavos menores, escondível pelo olho. */
export function Grande({ v }: { v: number }) {
  const t = money(v);
  const p = t.match(/^(-?)R\$[\s ]?(-?[\d.]+)(,\d{2})$/);
  if (!p) return <Valor texto={t} />;
  return (
    <span className="valor">
      <span className="v-on"><span className="cur">R$</span>{p[1]}<span className="inteiro">{p[2]}</span><span className="dec">{p[3]}</span></span>
      <span className="v-off" aria-label="valor escondido"><span className="cur">R$</span>••••</span>
    </span>
  );
}
