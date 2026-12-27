// "Sofá de 1.500 em 5x de 300": o total e a parcela na mesma frase são uma compra só. O leitor pegava um dos dois como o valor
// da parcela (5x de R$ 1.500,00) ou não sabia qual era. Função pura, testada em tests/total-e-parcela.test.ts.
import { parseValor } from "./money";
import type { Intent } from "./parser";
import { fold } from "./text";

const r2 = (n: number) => Math.round(n * 100) / 100;
const FIM = String.raw`(?![\p{L}])`;
const VALOR = String.raw`(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(?:mil|k)${FIM})?(?:\s*(?:reais|real|contos?|pilas?)${FIM})?`;
const VEZES = String.raw`(?:(\d{1,3})\s*(?:x|vezes|parcelas|presta[cç][oõ]es)${FIM}|(?<=(?:dividid[oa]s?|parcelad[oa]s?|dividi|parcelei) em )(\d{1,2})(?= de ))`;
const DE_CADA = String.raw`(?: (?:sem|com) juros| iguais| fixas)?\s*(?:de |a |por )?\s*${VALOR}(?: cada(?: uma)?${FIM}| por m[eê]s${FIM}|,? (?:sem|com) juros${FIM})*`;
/** O que pode haver entre o total e as vezes: "no cartão", "no sofá em", "dividido em", ", ". Outro nome ali já é outra coisa. */
const MEIO = String.raw`((?: n[oa]s? [\p{L}]{3,}(?: [\p{L}]{3,})?(?= (?:em|parcel|divid)))?(?:[\s,(:–-]*(?:no cart[aã]o(?: d[eoa] [\p{L}]+)?|no cr[eé]dito|(?:e |que )?(?:paguei|parcelei|dividi|fiz)|parcelad[oa]s?|dividid[oa]s?|em)${FIM}){0,4}[\s,(:–-]*)`;
const ANTES = new RegExp(String.raw`(?<![\d.,/\p{L}])${VALOR}${MEIO}${VEZES}${DE_CADA}\)?(?![\d%])`, "giu");
const TOTAL = String.raw`(?:(?:no |o |valor |pre[cç]o )*total|ao todo)`;
const DEPOIS = new RegExp(String.raw`(?<![\d.,/])${VEZES}${DE_CADA}([\s,;(–-]+(?:no cart[aã]o(?: d[eoa] [\p{L}]+)?|no cr[eé]dito)${FIM})?[\s,;.(=–-]+(?:${TOTAL}(?: (?:de|é|deu|d[aá]|fica|ficou|foi))?[\s:=]*${VALOR}|(?:(?:que )?(?:d[aá]|deu|dando) )?${VALOR} ${TOTAL}${FIM})\)?(?![\d%])`, "giu");

/** Dinheiro que entra, empréstimo e dívida têm a conta deles. */
const NAO_E_COMPRA = /\b(?:receb\w+|ganh\w+|vend(?:i|eu|emos)|empr[eé]st\w*|devo|devendo)\b/i;
const JA_FOI = /\b(?:compr(?:ei|amos)|pag(?:uei|amos)|gast(?:ei|amos)|parcel(?:ei|amos)|passei|peguei|fiz)\b/i;

interface CompraDita {
  vezes: number;
  total: number;
  parcela: number;
  /** quanto ela paga ao todo. Null: as parcelas somam menos que o total (tem entrada, ou um dos números está errado) */
  paga: number | null;
  /** quanto passa do preço */
  juros: number;
}

const numero = (n: string | undefined, mil: string | undefined) => (n ? r2((parseValor(n) ?? 0) * (mil ? 1000 : 1)) : 0);

function conta(vezes: number, total: number, parcela: number): CompraDita | null {
  if (!(vezes >= 2 && vezes <= 420 && total > 0 && parcela > 0 && parcela < total)) return null;
  const soma = r2(vezes * parcela), passa = r2(soma - total);
  // cinco vezes o preço não é juros: são duas coisas na mesma frase
  if (soma > total * 5) return null;
  // centavos de arredondamento: o preço é o que ela disse. Até R$ 1,00 por parcela, o preço é que veio redondo
  if (Math.abs(passa) <= vezes * 0.01 + 0.001) return { vezes, total, parcela, paga: total, juros: 0 };
  if (Math.abs(passa) <= vezes + 0.001) return { vezes, total, parcela, paga: soma, juros: 0 };
  return { vezes, total, parcela, paga: passa > 0 ? soma : null, juros: passa > 0 ? passa : 0 };
}

/** A mesma frase com um valor só ("sofá 1500 em 5x"), e as compras que ela disse com o total e a parcela. */
export function totalEParcela(texto: string): { texto: string; compras: CompraDita[] } {
  // "posso financiar um carro de 35 mil em 48x de 1.100?": ainda é pergunta, e quem lê os dois valores é a conta da compra
  if (texto.length > 1500 || !/\d/.test(texto) || (/\?/.test(texto) && !JA_FOI.test(texto)) || NAO_E_COMPRA.test(texto)) return { texto, compras: [] };
  const compras: CompraDita[] = [];
  const escreve = (c: CompraDita | null, tudo: string, meio: string) => {
    if (!c) return tudo;
    compras.push(c);
    return c.paga == null ? tudo : `${c.paga.toFixed(2).replace(/\.00$/, "").replace(".", ",")}${meio.replace(/[\s,(:–-]*(?:\bem)?[\s,(:–-]*$/iu, "")} em ${c.vezes}x`;
  };
  const sai = texto
    .replace(ANTES, (tudo, t, tm, meio, n1, n2, p, pm) => escreve(conta(Number(n1 ?? n2), numero(t, tm), numero(p, pm)), tudo, meio))
    .replace(DEPOIS, (tudo, n1, n2, p, pm, meio, t1, tm1, t2, tm2) => {
      const c = conta(Number(n1 ?? n2), numero(t1 ?? t2, tm1 ?? tm2), numero(p, pm));
      // "5x de 300, total 1.000": o total é a soma, e não o preço. Se não bate, não são juros: é engano
      return escreve(c?.juros ? { ...c, paga: null } : c, tudo, meio ?? "");
    })
    // "5x de 300 sem juros": ia para o nome da compra
    .replace(new RegExp(String.raw`(\d\s*(?:x|vezes|parcelas)${FIM}(?:\s*(?:de )?${VALOR})?),? sem juros${FIM}`, "giu"), "$1");
  return { texto: sai, compras };
}

/**
 * O que foi lido, conferido com a frase dela: 1.500 em 5 vezes de 1.500 (ou de 7.500) volta a ser 1.500 em 5x de 300. Vale para
 * a leitura do app e para a de quem conversa.
 */
export function conferirParcelas(itens: Intent[], texto: string): Intent[] {
  const sobram = totalEParcela(texto).compras.filter((c) => c.paga != null);
  if (!sobram.length) return itens;
  const nomeDe = (i: Intent) => fold(i.kind === "contaFixa" ? i.conta : "descricao" in i ? i.descricao ?? "" : "").trim(), feitas: { nome: string; c: CompraDita }[] = [];
  const ela = (i: Intent, c: CompraDita) => (i.kind === "gasto" || i.kind === "gastoPrevisto" || i.kind === "contaFixa") && (i.parcelas ?? c.vezes) === c.vezes
    && [c.paga!, c.total, c.parcela, c.total * c.vezes, c.parcela * c.vezes].some((v) => Math.abs(v - i.valor) < 0.02 * c.vezes);
  return itens.flatMap((i): Intent[] => {
    const n = sobram.findIndex((c) => ela(i, c));
    // o total e as parcelas lidos como duas compras com o mesmo nome
    if (n < 0) return feitas.some((x) => x.nome === nomeDe(i) && ela(i, x.c)) ? [] : [i];
    const [c] = sobram.splice(n, 1);
    feitas.push({ nome: nomeDe(i), c });
    const mais = { parcelas: c.vezes, ...(c.juros ? { juros: c.juros } : {}) };
    return i.kind === "contaFixa" ? [{ ...i, ...mais, valor: r2(c.paga! / c.vezes) }] : i.kind === "gasto" || i.kind === "gastoPrevisto" ? [{ ...i, ...mais, valor: c.paga! }] : [i];
  });
}

/** "comprei um sofá com entrada de 500 e 5x de 200": as parcelas também são do sofá (iam como "Gasto"). */
export function nomeDaEntrada(itens: Intent[]): Intent[] {
  const [a, b] = itens, nome = itens.length === 2 && a.kind === "gasto" && !a.parcelas ? a.descricao.match(/^(.+?) com entrada$/i)?.[1] : null;
  return nome && b.kind === "gasto" && b.parcelas && b.descricao === "Gasto" ? [{ ...a, descricao: `${nome}, entrada` } as Intent, { ...b, descricao: nome }] : itens;
}

/** As parcelas não chegam ao total, ou a entrada (o preço à vista) virou uma conta de todo mês: quem sabe é ela. */
export function parcelaNaDuvida(itens: Intent[], texto: string): boolean {
  if (!itens.some((i) => i.kind === "gasto" || i.kind === "gastoPrevisto" || i.kind === "contaFixa")) return false;
  return totalEParcela(texto).compras.some((c) => c.paga == null)
    || (itens.length > 1 && itens.some((i) => i.kind === "contaFixa" && i.parcelas) && itens.some((i) => i.kind === "contaFixa" && !i.parcelas && /^(?:entrada|(?:à |a )?vista)\b/i.test(i.conta)));
}
