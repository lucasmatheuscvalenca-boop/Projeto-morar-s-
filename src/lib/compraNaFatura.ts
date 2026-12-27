// Apagar ou mudar uma compra do cartão sem mexer na fatura que a pessoa informou ("fatura de dezembro 1500").
// O valor informado é o da fatura do banco: se uma compra dentro dela estava errada (repetida, valor trocado, nem
// existiu), a fatura de verdade continua a mesma. Antes, apagar a compra baixava a fatura e mudava o livre daquele
// mês, mesmo com o valor dito pela pessoa. Agora a diferença passa para "Outras compras no cartão" e o livre fica.
import { addDays, addMonths, monthKeyOf, parseISO } from "./dates";
import { aindaVem, cartaoDaCompra, chaveFaturaPaga, faturasDoCartao, faturasInformadas, listaCartoes, mesDaFatura, type Bill, type CartaoCfg } from "./finance";
import { r2 } from "./money";
import { ops } from "./repo";
import type { Doc, UndoOp } from "./store";

export type FaturaMantida = { mes: string; total: number };

const OUTRAS = "Outras compras no cartão";

/** Um dia que cai na fatura `mes` do cartão (e depois de o cartão estar no app), para a linha "Outras compras". */
function diaNaFatura(mes: string, cart: CartaoCfg): string | null {
  const inicio = `${addMonths(mes, -2)}-01`;
  for (let i = 0; i < 100; i++) {
    const x = addDays(inicio, i);
    if (x >= cart.desde && mesDaFatura(x, cart) === mes) return x;
  }
  return null;
}

/**
 * Apaga (`patch` nulo) ou muda a compra. Nas faturas que a pessoa informou, "Outras compras no cartão" fica com o que
 * falta para o total informado (o informado menos as compras anotadas até ali) e a fatura continua a do banco.
 * Devolve o desfazer (que volta tudo junto) e as faturas que ficaram.
 */
export function mudarCompra(d: Doc, id: number, patch: Partial<Omit<Bill, "id" | "createdAt">> | null): { undo: UndoOp[]; mantidas: FaturaMantida[] } {
  const antes = d.bills.find((x) => x.id === id);
  const cartoes = listaCartoes(d.settings);
  const informadas = antes ? faturasInformadas(antes, d.bills, cartoes, d.faturasInformadas) : [];
  const copia = antes ? { ...antes } : null;
  if (!copia || !informadas.length) return { undo: patch ? ops.updateBill(d, id, patch) : ops.deleteBill(d, id), mantidas: [] };
  const cartId = cartaoDaCompra(copia, cartoes);
  const cart = cartoes.find((c) => c.id === cartId);
  if (!cart) return { undo: patch ? ops.updateBill(d, id, patch) : ops.deleteBill(d, id), mantidas: [] };
  const soma = (bs: Bill[], mes: string) => (faturasDoCartao(bs, cart).get(mes) ?? []).reduce((s, i) => s + i.valor, 0);
  const doCartao = (b: Bill | null | undefined): b is Bill => Boolean(b && b.noCartao && cartaoDaCompra(b, cartoes) === cartId);
  /** As compras da fatura anotadas até o momento em que ela foi informada (sem a linha "Outras compras"). */
  const anotadoAte = (mes: string, em: string) => soma(d.bills.filter((b) => doCartao(b) && !aindaVem(b) && !b.ajusteFatura && (b.createdAt ?? "") <= em), mes);
  const undo: UndoOp[] = [];
  // fatura informada antes de 20/12 (só com a linha): o total informado é a linha mais o que estava anotado; vira marca
  for (const f of informadas) {
    if (d.faturasInformadas?.[f.chave] || !f.outras) continue;
    undo.push(...ops.setFaturaInformada(d, f.chave, { valor: r2(f.outras.valor + anotadoAte(f.mes, f.em)), em: f.em }));
  }
  undo.push(...(patch ? ops.updateBill(d, id, patch) : ops.deleteBill(d, id)));
  const depois = patch ? d.bills.find((x) => x.id === id) : null;
  const mantidas: FaturaMantida[] = [];
  for (const { mes, chave } of informadas) {
    const dif = r2((doCartao(copia) ? soma([copia], mes) : 0) - (doCartao(depois) ? soma([depois], mes) : 0));
    const marca = d.faturasInformadas?.[chave];
    if (Math.abs(dif) < 0.005 || !marca) continue;
    const resto = r2(marca.valor - anotadoAte(mes, marca.em));
    const linha = d.bills.find((x) => x.noCartao && x.ajusteFatura === mes && cartaoDaCompra(x, cartoes) === cartId);
    if (resto > 0.004) {
      if (linha) {
        if (Math.abs(linha.valor - resto) >= 0.005) undo.push(...ops.updateBill(d, linha.id, { valor: resto }));
      } else {
        const dia = diaNaFatura(mes, cart);
        if (!dia) continue;
        undo.push(...ops.addBill(d, {
          month: monthKeyOf(dia), conta: OUTRAS, tipo: "Variável", dia: parseISO(dia).d, valor: resto, pago: true, noCartao: true,
          forma: "credito", categoria: "Fatura do cartão", ...(cart.id !== "principal" ? { cartaoId: cart.id } : {}), origem: copia.origem, ajusteFatura: mes,
        }));
      }
    } else if (linha) undo.push(...ops.deleteBill(d, linha.id));
    // a compra ficou maior que o informado: não há o que tirar de "Outras compras"; a fatura passa do informado
    if (resto > -0.005) mantidas.push({ mes, total: r2(soma(d.bills.filter(doCartao), mes)) });
  }
  return { undo, mantidas };
}
