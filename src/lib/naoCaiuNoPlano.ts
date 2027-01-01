// "Feito: não", no plano do cérebro (mudancas.ts; por enquanto só no modo teste), quer dizer duas coisas: o que estava como recebido foi
// engano, e volta a faltar; o que ainda falta não caiu mesmo, e ganha a marca de sempre (receberDeAntes.ts). De qual ela fala, quem diz
// é o plano, item por item. Do texto sai só o que o plano não diz: se vai atrasar. A parte que já tinha caído fica com parteQueCaiu.ts.
// Funções puras (sem servidor); quem grava é commands.ts.
import { addMonths, monthKeyOf, monthName, parseISO } from "./dates";
import type { IncomeView } from "./finance";
import { acharItem, type ItemDela } from "./itens";
import { money, r2 } from "./money";
import type { Mudanca, PedidoDePlano } from "./mudancas";
import { aParteCaiu, aParteFica, faltaDe, NAO_FOI_SO, pedacoDele, pelaMetade, temParte } from "./parteQueCaiu";
import { lista } from "./planoTela";
import { fold } from "./text";

const ATRASOU = /(?<!\b(?:nao|nunca|nem) )\b(?:atras(?:ou|aram)|va(?:i|o) atrasar|(?:ta|tao|esta|estao) atrasad[oa]s?)\b/;

/** A parte que ela disse que caiu, sim, e o que ainda falta do ganho. */
interface AParteDele { id: number; valor: number; falta: number }
/**
 * Os do plano que ganham a marca de que ainda não caíram (`ids`), e o que sobra dele (null: nada). Só ganha a marca quem era para ter
 * caído, como sem o plano (conversaLivre.ts): o dia já chegou, ou ela diz que atrasou. Os outros seguem no plano, que responde como estão.
 * `pelaFrase`: o que a frase diz sozinha, com certeza. Se não é nenhum do plano, o cérebro trocou o código, e ninguém ganha a marca.
 */
export function naoCaiuNoPlano(p: PedidoDePlano, itens: ItemDela[], hoje: string, pelaFrase: number[]): { ids: number[]; ficam: AParteDele[]; resto: PedidoDePlano | null } | null {
  const linhas = p.plano.mudancas, atual = monthKeyOf(hoje), nega = (m: Mudanca) => m.faz === "mudar" && m.campo === "feito" && fold(m.para).trim() === "nao";
  const tem = (m: Mudanca, x: ItemDela) => m.itens.some((i) => acharItem(i, [x]));
  // com outra data no mesmo pedido, ou fora da lista, é a outra linha que vale
  const outraVale = (x: ItemDela) => linhas.some((m) => !nega(m) && tem(m, x) && (m.faz !== "mudar" || ["dia", "mes", "feito"].includes(m.campo)));
  const eraParaCair = (x: ItemDela) => x.mes === addMonths(atual, -1) || (x.mes === atual && (x.dia! <= parseISO(hoje).d || ATRASOU.test(pedacoDele(p.texto, x, itens))));
  const ganha = (m: Mudanca, x: ItemDela | null): x is ItemDela => Boolean(x && x.tipo === "G" && x.falta > 0.004 && x.dia != null && p.vistos[x.codigo] === x.marca && !(m.desde.slice(0, 7) > x.mes!) && eraParaCair(x) && !outraVale(x) && !(pelaMetade(x) && aParteCaiu(p, x, itens) === "nao"));
  // um deles espera a resposta dela: ninguém ganha a marca antes, e tudo é gravado junto
  if (linhas.filter(nega).some((m) => m.itens.some((i) => { const x = acharItem(i, itens); return x && temParte(x) && aParteCaiu(p, x, itens) === "pergunta"; }))) return null;
  // (a parte que entrou noutro mês caiu, sim: o que ainda não caiu é o ganho de onde ela saiu)
  const dono = (x: ItemDela | null) => (x?.resto && p.vistos[x.codigo] === x.marca ? itens.find((i) => i.codigo === x.resto!.codigo && aParteCaiu(p, x, itens) === "caiu") ?? null : x);
  const marcados = linhas.filter(nega).flatMap((m) => m.itens.map((i) => acharItem(i, itens)).filter((x) => ganha(m, dono(x)))) as ItemDela[];
  if (!marcados.length || (pelaFrase.length && !itens.some((x) => x.tipo === "G" && pelaFrase.includes(x.id as number) && linhas.some((m) => tem(m, x))))) return null;
  const mudancas = linhas.map((m) => (nega(m) ? { ...m, itens: m.itens.filter((i) => !acharItem(i, marcados)) } : m)).filter((m) => m.itens.length);
  const ficam = [...new Set(marcados)].filter((x) => p.parte?.[x.codigo] === "caiu").map((x) => ({ id: (x.resto?.id ?? x.id) as number, valor: r2(x.total - x.falta), falta: faltaDe(x) }));
  return { ids: [...new Set(marcados.map((x) => (x.resto?.id ?? x.id) as number))], ficam, resto: mudancas.length || p.plano.naoDeu ? { ...p, plano: { ...p.plano, mudancas }, comOutras: true } : null };
}
/**
 * O que dizer dos que ganharam a marca. Um só: `texto`, a frase que as respostas de sempre leem (a dela, ou o nome dele, quando a dela
 * não diz qual). Mais de um: `diz`, com o nome de cada um. Do que já tinha uma parte, e ela disse que caiu, vai o que fica e o que falta.
 */
export function falaDoNaoCaiu(eles: IncomeView[], pelaFrase: IncomeView[], texto: string, atual: string, ficam: AParteDele[] = []): { diz?: string; texto?: string } {
  const outros = eles.filter((i) => !ficam.some((f) => f.id === i.id)), [um, outro] = outros;
  if (ficam.length) return { diz: [...(um ? [`Anotei que ainda não ${outro ? "caíram" : "caiu"}: ${lista(outros.map((i) => `*${i.descricao}* (${money(i.falta)})`))}. Quando cair, é só me contar.`] : []), ...ficam.map((f) => aParteFica(eles.find((i) => i.id === f.id)!.descricao, f.valor, f.falta, NAO_FOI_SO.test(fold(texto))))].join("\n") };
  if (outro) return { diz: `Anotei que ainda não caíram: ${lista(eles.map((i) => `*${i.descricao}* (${i.recebido > 0.004 ? "faltam " : ""}${money(i.falta)})`))}. Quando cair, é só me contar.` };
  return { texto: pelaFrase.some((i) => i.id === um.id) ? texto : `${um.descricao}${um.month === atual ? "" : ` de ${monthName(um.month).split(" ")[0].toLowerCase()}`} ainda não caiu` };
}
