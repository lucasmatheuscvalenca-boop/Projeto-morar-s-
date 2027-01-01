// "uber 25, mercado 90, total 115": o total no fim (ou no começo) da lista é a soma dela, e não mais um gasto.
import { money } from "./money";
import type { Intent } from "./parser";
import { fold } from "./text";

const SO_TOTAL = "(?:=|(?:(?:o |no |valor |deu |sub ?|soma )*(?:total|soma)|subtotal)(?: (?:geral|tudo|de tudo|d[ao]s? (?:lista|gastos?|contas|compras?|mes|dia)|gasto|foi|deu))?)";
const E_TOTAL = new RegExp(`^${SO_TOTAL}$`), LINHA_DO_TOTAL = new RegExp(`^${SO_TOTAL} ?[:=–-]? ?(?:de |da |foi |deu )?(?:r\\$ ?)?\\d[\\d.,]*(?: reais)?[.! ]*$|^(?:deu|foi|ficou|somou) (?:r\\$ ?)?\\d[\\d.,]*(?: reais)? (?:no |ao |o )?(?:total|todo)[.! ]*$`);

/** "total 1090", "= 115", "deu 115 no total": a linha é a soma das outras, e não uma conta. */
export const linhaDoTotal = (linha: string): boolean => linha.length < 60 && LINHA_DO_TOTAL.test(fold(linha).replace(/^[\s•*–-]+/, "").replace(/\s+/g, " ").trim());

const nomeDe = (i: Intent) => fold(("descricao" in i && typeof i.descricao === "string" && i.descricao) || ("conta" in i && typeof i.conta === "string" && i.conta) || ("de" in i && typeof i.de === "string" && i.de) || "").trim();
const valorDe = (i: Intent) => ("valor" in i && typeof i.valor === "number" ? i.valor : null);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Tira o "Total" do que vai ser anotado. Com a soma igual, em silêncio; diferente, o `aviso` diz os dois valores. */
export function semOTotal(intents: Intent[]): { intents: Intent[]; aviso?: string } {
  const some = (l: Intent[]) => r2(l.reduce((s, i) => s + (valorDe(i) ?? 0), 0)), ultimo = intents.at(-1);
  // "pão 10 e leite 8, deu 18": sem nome, e com a soma certa
  const semNome = ultimo?.kind === "gasto" && nomeDe(ultimo) === "gasto" && intents.length > 2 && Math.abs(some(intents.slice(0, -1)) - ultimo.valor) < 0.005 ? ultimo : null;
  const eTotal = (i: Intent) => i === semNome || (/^(?:gasto|gastoPrevisto|contaAvulsa|contaFixa|pagar|recebimento)$/.test(i.kind) && valorDe(i) != null && E_TOTAL.test(nomeDe(i)));
  const total = intents.filter(eTotal), contas = intents.filter((i) => i.kind === "contaFixa" || i.kind === "contaAvulsa").map(nomeDe);
  // "luz 180 dia 10 paga": a conta e o pagamento dela são a mesma linha, e entram na soma uma vez só
  const outros = intents.filter((i) => !eTotal(i) && (valorDe(i) ?? 0) > 0 && !(i.kind === "pagar" && contas.includes(nomeDe(i))));
  if (total.length !== 1 || !outros.length) return { intents };
  // (a compra parcelada pode vir com o valor da parcela, e o total ser o preço inteiro)
  const dito = valorDe(total[0])!, soma = some(outros), inteira = r2(outros.reduce((s, i) => s + valorDe(i)! * (("parcelas" in i && typeof i.parcelas === "number" && i.parcelas) || 1), 0));
  const resto = intents.filter((i) => !eTotal(i));
  if ([soma, inteira].some((x) => Math.abs(x - dito) < 0.005)) return { intents: resto };
  return { intents: resto, aviso: `Você escreveu *${money(dito)}* de total, e a soma do que eu li deu *${money(soma)}*. Não anotei o total: se faltou alguma coisa, mande só o que faltou.` };
}
