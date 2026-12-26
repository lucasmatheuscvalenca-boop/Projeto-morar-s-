// A linha "Seu foco" no topo do mês: o que a pessoa disse na conversa que mais quer agora, com o número dela.
import Link from "next/link";
import { linhaDoFoco, type Foco, type NumerosDoFoco } from "@/lib/meuJeito";
import { money } from "@/lib/money";
import { Valor } from "./Valor";

const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;
/** A frase com os valores no lugar (o "olho" do topo esconde os valores, não as palavras). */
function comValores(frase: string) {
  return frase.split("\u0001").map((p, i) => (i % 2 ? <span className="num" key={i}><V v={Number(p)} /></span> : <span key={i}>{p}</span>));
}

export function SeuFoco({ foco, numeros }: { foco: Foco; numeros: NumerosDoFoco }) {
  const l = linhaDoFoco(foco, numeros, (v) => `\u0001${v}\u0001`);
  return (
    <Link href={l.href} className={`seu-foco${l.mal ? " mal" : ""}`} aria-label={`Seu foco: ${l.titulo}`}>
      <span className="sf-t"><b>{l.titulo}</b><small>Seu foco · {comValores(l.sub)}</small></span>
      {(l.valor != null || l.conta) && <span className="sf-v"><b className="num">{l.valor != null ? <V v={l.valor} /> : l.conta}</b>{l.rotulo && <small>{l.rotulo}</small>}</span>}
      {l.barra != null && <span className="h2-barra" aria-hidden="true"><i style={{ width: `${(l.barra * 100).toFixed(1)}%` }} className={l.mal && foco === "gastar" ? "passou" : ""} /></span>}
    </Link>
  );
}
