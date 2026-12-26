// "mercado 50 e foi no débito", "gastei 50 no mercado e comprei uma tv por 900 em 5x": de qual dos gastos da mensagem ela
// está dizendo como pagou. O jeito de pagar é do que está escrito no mesmo pedaço da frase, ou no pedaço logo antes.
import { numerosDitos } from "./quadro";
import { fold } from "./text";

const COMPREI = /\b(?:compr(?:ei|amos)|lev(?:ei|amos)|peg(?:uei|amos)|fech(?:ei|amos)|arrematei|adquiri)\b/;
/** As palavras que não dizem de que coisa se fala: "foi", "tudo", "no débito", "em 5x". */
const NAO_DIZ = /^(?:foi|foram|fiz|pass\w+|pagu\w+|pagamos|gastei|compr\w+|lev\w+|peg\w+|fech\w+|deu|saiu|cust\w+|ficou|por|pra|pro|para|de|da|do|em|no|na|com|via|a|o|as|os|um|uma|ele|ela|eu|e|que|la|ja|ai|so|ess[ea]s?|est[ea]s?|isso|mesmo|tambem|tb|hoje|ontem|agora|reais|real|conto|contos|pix|deb|debito|cred|credito|cartao|dinheiro|especie|cash|x|vezes|parcel\w+|divid\w+|tudo|tod[oa]s|dois|duas|ambos|sem|juros|valor|vista)$/;
const palavras = (t: string) => fold(t).split(/[^a-z0-9]+/).filter((p) => p.length >= 2 && !/^\d+x?$/.test(p) && !NAO_DIZ.test(p));
const parecidas = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));
const temNome = (pedaco: string, nome: string) => { const x = palavras(pedaco); return palavras(nome).some((p) => x.some((q) => parecidas(p, q))); };

/**
 * `frase`: "foi no débito", "comprei em 5x". Volta os gastos de que ela fala; lista vazia, é de outra coisa (o que já
 * estava anotado, ou uma compra que ficou sem o preço); null, a mensagem não diz de quem.
 */
export function gastosDaFrase<T extends { descricao: string; valor: number | null }>(texto: string, frase: string, gastos: T[]): T[] | null {
  const f = fold(frase), vezes = f.match(/\bem (\d{1,2}) ?x/)?.[1];
  const meio = vezes ? new RegExp(`\\b${vezes} ?(?:x\\b|vezes|parcelas)`)
    : /\bpix\b/.test(f) ? /\bpix\b/ : /\bdebito\b/.test(f) ? /\bdeb(?:ito)?\b/ : /\b(?:cartao|credito)\b/.test(f) ? /\b(?:cartao|cred(?:ito)?)\b/ : /\bdinheiro\b/.test(f) ? /\b(?:dinheiro|especie|cash)\b/ : COMPREI;
  const pedacos = fold(texto).split(/[;\n!?]+|[,.](?!\d)|\se\s/).map((p) => p.trim()).filter(Boolean);
  const comMeio = pedacos.flatMap((p, i) => (meio.test(p) ? [i] : []));
  const onde = (f.startsWith("comprei") ? comMeio.find((i) => COMPREI.test(pedacos[i])) ?? pedacos.findIndex((p) => COMPREI.test(p)) : comMeio[0]) ?? -1;
  if (onde < 0) return null;
  if (/\b(?:tudo|tod[oa]s|os dois|as duas|ambos)\b/.test(pedacos[onde]) && gastos.length > 1) return gastos;
  for (let i = onde; i >= 0; i--) {
    if (/\b(?:aquel[ea]|anterior|de antes)\b/.test(pedacos[i])) return [];
    const porNome = gastos.filter((g) => temNome(pedacos[i], g.descricao));
    if (porNome.length) return porNome;
    const ditos = numerosDitos([pedacos[i].replace(/\b\d{1,2} ?(?:x\b|vezes|parcelas)/g, " ")]);
    const porValor = gastos.filter((g) => g.valor != null && ditos.includes(g.valor));
    if (porValor.length === 1) return porValor;
    // o pedaço fala de uma coisa com outro nome: "comprei uma tv" é a "Televisão" que ninguém escreveu, e não o mercado
    if (palavras(pedacos[i]).length) return gastos.length === 1 && !temNome(texto, gastos[0].descricao) ? gastos : [];
  }
  return null;
}

/** O gasto com o jeito de pagar da frase. O que a leitura já trouxe vale mais. */
export function comOJeito<T extends { noCartao: boolean; parcelas?: number; forma?: string }>(g: T, frase: string): T {
  const f = fold(frase), vezes = Number(f.match(/\bem (\d{1,2}) ?x/)?.[1] ?? 0), forma = f.match(/\b(pix|debito|dinheiro)\b/)?.[1];
  if (vezes > 1) return { ...g, noCartao: true, parcelas: g.parcelas ?? vezes };
  if (/\b(?:cartao|credito)\b/.test(f)) return { ...g, noCartao: true };
  return forma && !g.noCartao ? { ...g, forma: g.forma ?? forma } : g;
}
