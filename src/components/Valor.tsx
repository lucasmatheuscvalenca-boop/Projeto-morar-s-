import { Fragment } from "react";

/**
 * Um valor em reais que o olhinho esconde. Os dois textos ficam no HTML e o CSS
 * mostra um ou outro conforme <html data-ocultar="1">, sem piscar ao abrir a página.
 */
export function Valor({ texto, simbolo = true }: { texto: string; simbolo?: boolean }) {
  if (texto === "—") return <>{texto}</>;
  return (
    <span className="valor">
      <span className="v-on">{texto}</span>
      <span className="v-off" aria-label="valor escondido">{simbolo ? "R$ ••••" : "••••"}</span>
    </span>
  );
}

// com ou sem centavos ("R$ 44" também se esconde e não se separa do número)
const RE = /-?R\$[\s\u00a0\u202f]?-?\d+(?:\.\d{3})*(?:,\d{1,2})?(?: mil\b)?/g;

/** Texto livre (resposta do lançamento, histórico) com os valores escondíveis. */
export function ComValores({ texto }: { texto: string }) {
  const partes: (string | { v: string })[] = [];
  let last = 0;
  for (const m of texto.matchAll(RE)) {
    if (m.index! > last) partes.push(texto.slice(last, m.index));
    partes.push({ v: m[0] });
    last = m.index! + m[0].length;
  }
  if (last < texto.length) partes.push(texto.slice(last));
  return (
    <>
      {partes.map((p, i) => (typeof p === "string" ? <Fragment key={i}>{p}</Fragment> : <Valor key={i} texto={p.v} />))}
    </>
  );
}
