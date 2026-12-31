// Apagar ou mudar uma compra do cartão sem mexer na fatura que a pessoa informou ("fatura de dezembro 1500").
// O valor informado é o da fatura do banco: se uma compra dentro dela estava errada (repetida, valor trocado, nem
// existiu), a fatura de verdade continua a mesma. Antes, apagar a compra baixava a fatura e mudava o livre daquele
// mês, mesmo com o valor dito pela pessoa. Agora a diferença passa para "Outras compras no cartão" e o livre fica.
import { addDays, addMonths, diaLocal, monthKeyOf, parseISO } from "./dates";
import { aindaVem, cartaoDaCompra, chaveFaturaPaga, dataDaCompra, faturasDoCartao, faturasInformadas, listaCartoes, mesDaFatura, type Bill, type CartaoCfg } from "./finance";
import { r2 } from "./money";
import { acertaOResto } from "./parteDaConta";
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
 * O que ela ia comprar no cartão virou compra. Se o dia dela já tinha passado quando a pessoa informou o total da fatura, ela
 * está dentro do total: sai de "Outras compras". Se é daquele dia em diante, o banco ainda não sabia dela, e ela soma.
 */
function virouCompra(d: Doc, b: Bill): UndoOp[] {
  const cartoes = listaCartoes(d.settings), undo: UndoOp[] = [];
  for (const f of faturasInformadas(b, d.bills, cartoes, d.faturasInformadas)) {
    if (dataDaCompra(b) >= (d.faturasInformadas?.[f.chave]?.dia ?? diaLocal(f.em))) {
      b.createdAt = new Date().toISOString(); // (o desfazer volta a compra inteira)
      return undo;
    }
    const cart = cartoes.find((c) => c.id === cartaoDaCompra(b, cartoes));
    if (!f.outras || !cart) continue;
    const resto = r2(f.outras.valor - (faturasDoCartao([b], cart).get(f.mes) ?? []).reduce((s, i) => s + i.valor, 0));
    undo.push(...(resto > 0.004 ? ops.updateBill(d, f.outras.id, { valor: resto }) : ops.deleteBill(d, f.outras.id)));
  }
  return undo;
}

/** O "Paguei" da tela e do aviso: a compra prevista no cartão passa pela regra da fatura informada; o resto só muda o pago. */
export function marcarPaga(d: Doc, id: number, pago: boolean): UndoOp[] {
  const b = pago ? d.bills.find((x) => x.id === id) : undefined;
  return b && aindaVem(b) ? mudarCompra(d, id, { pago }).undo : ops.updateBill(d, id, { pago });
}

/**
 * Apaga (`patch` nulo) ou muda a compra. Nas faturas que a pessoa informou, "Outras compras no cartão" fica com o que
 * falta para o total informado (o informado menos as compras anotadas até ali) e a fatura continua a do banco.
 * Devolve o desfazer (que volta tudo junto) e as faturas que ficaram.
 */
export function mudarCompra(d: Doc, id: number, patch: Partial<Omit<Bill, "id" | "createdAt">> | null): { undo: UndoOp[]; mantidas: FaturaMantida[] } {
  const antes = d.bills.find((x) => x.id === id);
  if (antes && patch && aindaVem(antes)) {
    const undo = ops.updateBill(d, id, patch), b = d.bills.find((x) => x.id === id)!;
    return { undo: [...undo, ...(aindaVem(b) ? [] : virouCompra(d, b))], mantidas: [] };
  }
  const cartoes = listaCartoes(d.settings);
  const informadas = antes ? faturasInformadas(antes, d.bills, cartoes, d.faturasInformadas) : [];
  const copia = antes ? { ...antes } : null;
  if (!copia || !informadas.length) {
    // uma parte de conta ("paguei só 500 do aluguel"): o que falta dela acompanha
    const resto = copia && (copia.pago || copia.tipo === "Fixa") && copia.previsto && !copia.noCartao && (!patch || patch.valor != null) ? acertaOResto(d, copia, patch ? patch.valor! : 0) : [];
    return { undo: [...resto, ...(patch ? ops.updateBill(d, id, patch) : ops.deleteBill(d, id))], mantidas: [] };
  }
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
