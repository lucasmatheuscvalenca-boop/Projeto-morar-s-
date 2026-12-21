// "Foi em qual cartão?": quem tem mais de um cartão e anota "gastei 50 no cartão" sem dizer qual. A compra fica no
// primeiro por enquanto, e o app e o WhatsApp perguntam com um botão para cada cartão (até 3, o limite do WhatsApp).
// A resposta vem pelo botão ("cartao 12 c1x") ou escrita ("inter", "foi no nubank") até 30 minutos depois.
import type { BotaoConversa } from "./cartaoConversa";
import { acharCartao, rotuloCartao } from "./cartoesVisual";
import { mudarCompra } from "./compraNaFatura";
import { monthName } from "./dates";
import { cartaoDaCompra, faturaDaCompra, listaCartoes, type Bill, type CartaoCfg } from "./finance";
import { money } from "./money";
import { ops } from "./repo";
import { mutate, readDoc, type Doc, type UndoOp } from "./store";
import { fold } from "./text";

const BOTAO = /^cartao (\d+(?:-\d+)*) ([a-z0-9]{1,40})$/;
export const PRAZO_PERGUNTA = 30 * 60_000;

/** Os cartões na ordem dos botões: o de agora primeiro, depois os mais usados nos últimos 60 dias. */
function ordemDosCartoes(cartoes: CartaoCfg[], bills: readonly Pick<Bill, "noCartao" | "cartaoId" | "createdAt">[], agora: number): CartaoCfg[] {
  const uso = new Map<string, number>();
  for (const b of bills) {
    if (!b.noCartao || !b.createdAt || agora - Date.parse(b.createdAt) > 60 * 86_400_000) continue;
    const id = cartaoDaCompra(b, cartoes);
    if (id) uso.set(id, (uso.get(id) ?? 0) + 1);
  }
  const [primeiro, ...resto] = cartoes;
  return [primeiro, ...resto.sort((a, b) => (uso.get(b.id) ?? 0) - (uso.get(a.id) ?? 0))];
}

/** A pergunta e os botões. `ids`: as compras que ficaram sem o nome do cartão. */
export function perguntaQualCartao(d: Pick<Doc, "settings" | "bills">, ids: number[], agora = Date.now()): { texto: string; botoes: BotaoConversa[] } | null {
  const cartoes = listaCartoes(d.settings);
  if (cartoes.length < 2 || !ids.length) return null;
  const ordem = ordemDosCartoes(cartoes, d.bills, agora);
  const nome = (c: CartaoCfg) => rotuloCartao(c, cartoes);
  const botoes = ordem.slice(0, 3).map((c) => ({ titulo: nome(c).slice(0, 20), texto: `cartao ${ids.join("-")} ${c.id}` }));
  const fora = ordem.slice(3).map(nome);
  const outros = fora.length ? ` Se foi no ${fora.length > 1 ? `${fora.slice(0, -1).join(", ")} ou no ${fora[fora.length - 1]}` : fora[0]}, mande o nome.` : "";
  return { texto: `${ids.length > 1 ? "Foram em qual cartão?" : "Foi em qual cartão?"} Por enquanto deixei no *${nome(cartoes[0])}*.${outros}`, botoes };
}

type Resposta = { reply: string; changed: boolean; headline: string; rotulo?: string };

function mover(d: Doc, ids: number[], alvo: string, source: string): Resposta {
  const cartoes = listaCartoes(d.settings);
  if (d.perguntaCartao && d.perguntaCartao.ids.some((x) => ids.includes(x))) delete d.perguntaCartao;
  const c = cartoes.find((x) => x.id === alvo);
  if (!c) return { reply: "Esse cartão não está mais cadastrado. Veja os seus cartões no Mês.", changed: false, headline: "" };
  const nome = rotuloCartao(c, cartoes);
  const rotulo = `💳 ${nome}`;
  const compras = ids.map((id) => d.bills.find((b) => b.id === id && b.noCartao)).filter((b): b is Bill => Boolean(b));
  if (!compras.length) return { reply: "Essa compra não está mais anotada.", changed: false, headline: "", rotulo };
  const mudar = compras.filter((b) => cartaoDaCompra(b, cartoes) !== c.id);
  const qual = (bs: Bill[]) => (bs.length === 1 ? `*${bs[0].conta}* (${money(bs[0].valor)})` : `As ${bs.length} compras`);
  const fatura = (b: Bill) => {
    const f = faturaDaCompra(d.bills.find((x) => x.id === b.id) ?? b, cartoes);
    if (!f) return "";
    return ` Entra na fatura de ${monthName(f.primeira).toLowerCase()}${f.ultima !== f.primeira ? ` (as parcelas vão até ${monthName(f.ultima).toLowerCase()})` : ""}.`;
  };
  if (!mudar.length) return { reply: `Certo: ${qual(compras).replace(/^As /, "as ")} ${compras.length > 1 ? "ficaram" : "ficou"} no *${nome}*.${fatura(compras[0])}`, changed: false, headline: "", rotulo };
  const undo: UndoOp[] = [];
  for (const b of mudar) undo.push(...mudarCompra(d, b.id, { cartaoId: c.id === "principal" ? null : c.id }).undo);
  ops.log(d, source, `Passou para o cartão ${nome}: ${mudar.map((b) => b.conta).join(", ")}`, undo);
  return { reply: `Pronto: ${qual(mudar)} ${mudar.length > 1 ? "foram" : "foi"} para o cartão *${nome}*.${fatura(mudar[0])} Se foi engano, mande *desfazer*.`, changed: true, headline: `Cartão ${nome}`, rotulo };
}

/** O toque num botão da pergunta, ou o nome do cartão escrito logo depois dela. Null: a mensagem é outra coisa. */
export async function responderQualCartao(text: string, source: string): Promise<Resposta | null> {
  const f = fold(text).replace(/\s+/g, " ").trim();
  const b = BOTAO.exec(f);
  if (b) {
    const ids = b[1].split("-").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 20);
    return mutate((d) => mover(d, ids, b[2], source));
  }
  // escrito: só uma resposta curta, com a pergunta ainda de pé
  if (f.length > 40 || /[?\n]/.test(text.trim())) return null;
  const doc = await readDoc();
  const p = doc.perguntaCartao;
  if (!p || !(Date.now() - Date.parse(p.em) < PRAZO_PERGUNTA)) return null;
  const c = acharCartao(text, listaCartoes(doc.settings));
  if (!c) return null;
  return mutate((d) => mover(d, p.ids, c.id, source));
}

/** Como o toque no botão aparece na conversa ("cartao 12 c1x" vira "💳 Inter"), sem ler os dados. */
export function ehBotaoDoCartao(text: string): boolean {
  return BOTAO.test(fold(text).replace(/\s+/g, " ").trim());
}
