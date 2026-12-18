// Quanto um número ocupa na tela, para as colunas das tabelas terem a largura do maior número (sem um encostar no outro).
import { numBR } from "./money";

/** Largura aproximada do texto em "em" na fonte do app, com folga (algarismo 0,62em; ponto e vírgula 0,25em; espaço 0,28em). */
export function emDoTexto(t: string) {
  let em = 0;
  for (const ch of t) em += /\d/.test(ch) ? 0.62 : ch === "." || ch === "," ? 0.25 : ch === " " || ch === "\u00a0" ? 0.28 : ch === "-" || ch === "−" ? 0.4 : 0.62;
  return em;
}

/** Em tabelas: com algum valor de seis dígitos ou mais, todos os valores aparecem sem centavos (senão não cabem no celular). */
export function formatoDaTabela(vals: number[]) {
  const semCentavos = vals.some((v) => Math.abs(v) >= 100000);
  return (v: number) => (semCentavos ? Math.round(v).toLocaleString("pt-BR") : numBR(v));
}

/** A largura (px) de uma coluna: o maior número dela no tamanho de letra dado, e nunca menos que o mínimo de antes. */
export function larguraDaColuna(textos: string[], fonte: number, minimo: number) {
  return Math.max(minimo, Math.ceil(Math.max(0, ...textos.map(emDoTexto)) * fonte) + 2);
}
