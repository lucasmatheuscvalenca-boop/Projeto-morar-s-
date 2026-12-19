// Apagar ou mudar uma compra do cartão sem mexer na fatura que a pessoa informou ("fatura de dezembro 1500").
// O valor informado é o da fatura do banco: se uma compra dentro dela estava errada (repetida, valor trocado, nem
// existiu), a fatura de verdade continua a mesma. Antes, apagar a compra baixava a fatura e mudava o livre daquele
// mês, mesmo com o valor dito pela pessoa. Agora a diferença passa para "Outras compras no cartão" e o livre fica.
import { cartaoDaCompra, faturasDoCartao, faturasInformadas, listaCartoes, type Bill } from "./finance";
import { r2 } from "./money";
import { ops } from "./repo";
import type { Doc, UndoOp } from "./store";

export type FaturaMantida = { mes: string; total: number };

/**
 * Apaga (`patch` nulo) ou muda a compra. Nas faturas que a pessoa informou, "Outras compras no cartão" absorve a
 * diferença e o total continua o informado. Devolve o desfazer (que volta tudo junto) e as faturas que ficaram.
 */
export function mudarCompra(d: Doc, id: number, patch: Partial<Omit<Bill, "id" | "createdAt">> | null): { undo: UndoOp[]; mantidas: FaturaMantida[] } {
  const antes = d.bills.find((x) => x.id === id);
  const cartoes = listaCartoes(d.settings);
  const informadas = antes ? faturasInformadas(antes, d.bills, cartoes) : [];
  const copia = antes ? { ...antes } : null;
  const undo = patch ? ops.updateBill(d, id, patch) : ops.deleteBill(d, id);
  if (!copia || !informadas.length) return { undo, mantidas: [] };
  const cartId = cartaoDaCompra(copia, cartoes);
  const cart = cartoes.find((c) => c.id === cartId);
  if (!cart) return { undo, mantidas: [] };
  const soma = (bs: Bill[], mes: string) => (faturasDoCartao(bs, cart).get(mes) ?? []).reduce((s, i) => s + i.valor, 0);
  const doCartao = (b: Bill | null | undefined): b is Bill => Boolean(b && b.noCartao && cartaoDaCompra(b, cartoes) === cartId);
  const depois = patch ? d.bills.find((x) => x.id === id) : null;
  const mantidas: FaturaMantida[] = [];
  for (const { mes, outras } of informadas) {
    const dif = r2((doCartao(copia) ? soma([copia], mes) : 0) - (doCartao(depois) ? soma([depois], mes) : 0));
    if (Math.abs(dif) < 0.005) continue;
    const linha = d.bills.find((x) => x.id === outras.id);
    if (!linha) continue;
    const novo = r2(linha.valor + dif);
    // a compra ficou maior que o resto não anotado: não há o que tirar de "Outras compras"; a fatura passa do informado
    if (novo < 0.005) {
      undo.push(...ops.deleteBill(d, linha.id));
      continue;
    }
    undo.push(...ops.updateBill(d, linha.id, { valor: novo }));
    mantidas.push({ mes, total: r2(soma(d.bills.filter(doCartao), mes)) });
  }
  return { undo, mantidas };
}
