// A parcela da dívida e a conta do mês são o mesmo pagamento. Quem marca a conta como paga (a conversa, o botão do aviso, a
// tela, o extrato) passa por ops.setRecurringPaid, e é de lá que a dívida anda: uma vez por mês, e volta se for desmarcada.
import type { Divida } from "./coordenador";
import { monthDiff } from "./dates";
import { contaNoMes, ehContaDaFatura, listaCartoes, valorNoMes, type Recurring } from "./finance";
import { r2 } from "./money";
import type { Doc, UndoOp } from "./store";
import { fold } from "./text";

type DocDaDivida = Pick<Doc, "recurring">;
export const mesmoNome = (a: string, b: string) => fold(a).includes(fold(b)) || fold(b).includes(fold(a));
/** Ela fala redondo ("parcela 400") e a conta tem os centavos (401,85): é a mesma. */
export const mesmoValor = (a: number, b: number) => Math.abs(a - b) <= b * 0.05;
export const acabou = (r: Recurring, mes: string) => Boolean(r.fim && r.fim < mes) || (r.parcelas != null && monthDiff(r.inicio.slice(0, 7), mes) + 1 > r.parcelas);

/** A conta fixa que é a parcela desta dívida: a que foi ligada a ela, ou a que tem o mesmo nome e o mesmo valor. */
export function contaDaParcela(d: DocDaDivida, x: Divida, mes: string): Recurring | null {
  const valem = d.recurring.filter((r) => !acabou(r, mes) && r.semana == null && !r.anual);
  return valem.find((r) => r.id === x.conta) ?? valem.find((r) => mesmoNome(r.conta, x.nome) && (!x.parcela || mesmoValor(r.valor, x.parcela))) ?? null;
}

/** As contas do mês que podem ser esta parcela: as de valor igual e as de valor parecido (a mais perto primeiro). */
export function contasParecidas(d: Pick<Doc, "recurring" | "dividas" | "settings">, x: Divida, mes: string): { iguais: Recurring[]; parecidas: Recurring[] } {
  const parcela = x.parcela ?? 0, deOutra = new Set((d.dividas ?? []).filter((y) => y.id !== x.id).map((y) => contaDaParcela(d, y, mes)?.id));
  const longe = (r: Recurring) => Math.abs(valorNoMes(r, mes) - parcela), cartoes = listaCartoes(d.settings);
  const parecidas = d.recurring
    .filter((r) => contaNoMes(r, mes) && r.semana == null && !r.anual && !deOutra.has(r.id) && !ehContaDaFatura(r.conta, cartoes) && longe(r) <= parcela * 0.2)
    .sort((a, b) => longe(a) - longe(b));
  return { iguais: parecidas.filter((r) => longe(r) <= parcela * 0.01), parecidas };
}

/**
 * Pagou a parcela de `mes`: o saldo anda uma vez só por mês. A parcela paga primeiro os juros do mês e só o resto sai da dívida,
 * como no plano (sem isso, uma dívida de 13 parcelas "acabava" na décima). Na última, a dívida e a conta dela acabam juntas.
 * Devolve como a conta estava, se ela acabou: quem baixa sem passar por setRecurringPaid precisa disso no Desfazer.
 */
export function baixarParcela(d: Doc, x: Divida, mes: string, valor: number): UndoOp[] {
  if (x.pagas?.[mes] != null) return [];
  // pagou tudo o que faltava: acabou, e não sobram os juros deste mês
  const r = contaDaParcela(d, x, mes), novo = valor >= x.saldo - 0.004 ? 0 : r2(x.saldo * (1 + x.juros) - valor);
  // o banco disse quantas são: paga a última, o que sobrar é só arredondamento
  const ultimaDoBanco = r?.parcelas != null && monthDiff(r.inicio.slice(0, 7), mes) + 1 >= r.parcelas && novo < valor;
  if (novo > 0.004 && !ultimaDoBanco) {
    const nova: Divida = { ...x, saldo: novo, comeco: Math.max(x.comeco ?? x.saldo, novo), pagas: { ...x.pagas, [mes]: r2(x.saldo - novo) }, ...(r && x.conta !== r.id ? { conta: r.id, suaConta: true as const } : {}) };
    d.dividas = d.dividas!.map((y) => (y.id === x.id ? nova : y));
    return [];
  }
  d.dividas = d.dividas!.filter((y) => y.id !== x.id);
  d.dividasPagas = [...(d.dividasPagas ?? []), { nome: x.nome, comeco: Math.max(x.comeco ?? x.saldo, x.saldo), em: new Date().toISOString(), era: { divida: x, mes, ...(r ? { conta: r.id, fim: r.fim ?? null } : {}) } }].slice(-12);
  if (!r) return [];
  const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...r } }];
  r.fim = d.recurringPaid.filter((p) => p.recurringId === r.id && p.pago && p.month > mes).map((p) => p.month).sort().at(-1) ?? mes;
  return undo;
}

/** A conta foi marcada como paga: se ela é a parcela de uma dívida, a dívida anda. O mês de antes de ela contar o saldo já estava nele. */
export function contaPaga(d: Doc, id: number, mes: string): void {
  const r = d.recurring.find((y) => y.id === id);
  const x = r && (d.dividas?.find((y) => y.conta === id) ?? d.dividas?.find((y) => (y.parcela ?? 0) > 0.004 && contaDaParcela(d, y, mes)?.id === id));
  if (x && mes >= (x.mes ?? x.em.slice(0, 7))) baixarParcela(d, x, mes, valorNoMes(r, mes));
}
/** Desmarcou: a dívida volta ao que era (a que tinha acabado, com a conta dela). */
export function contaDesmarcada(d: Doc, id: number, mes: string): void {
  const x = d.dividas?.find((y) => y.conta === id && y.pagas?.[mes] != null);
  if (x) {
    const pagas = { ...x.pagas }, saldo = r2(x.saldo + pagas[mes]);
    delete pagas[mes];
    d.dividas = d.dividas!.map((y) => (y.id === x.id ? { ...x, saldo, pagas } : y));
    return;
  }
  const fechada = d.dividasPagas?.find((p) => p.era?.conta === id && p.era.mes === mes), era = fechada?.era;
  if (!era) return;
  d.dividasPagas = d.dividasPagas!.filter((p) => p !== fechada);
  d.dividas = [...(d.dividas ?? []), era.divida];
  const r = d.recurring.find((y) => y.id === id);
  if (r) { if (era.fim) r.fim = era.fim; else delete r.fim; }
}
/** "Empréstimo" é o nome da dívida, e a conta dela é "Banco Boa Vista": o nome da conta. Null: não é uma dívida, ou a conta já tem esse nome. */
export function contaDaDivida(d: Pick<Doc, "recurring" | "dividas">, dito: string, mes: string): string | null {
  const n = fold(dito).replace(/^(?:(?:a )?(?:parcela|prestacao) d[aeo]s? )/, "").trim(), x = n && d.dividas?.find((y) => fold(y.nome).trim() === n);
  const r = x ? contaDaParcela(d, x, mes) : null;
  // "Parcela do Empréstimo" já é o nome da conta: sem isto, a busca chamava a si mesma sem parar
  return r && ![n, fold(dito).trim()].includes(fold(r.conta).trim()) && !d.recurring.some((y) => fold(y.conta).trim() === n && !acabou(y, mes)) ? r.conta : null;
}
/** Um pagamento de "Empréstimo" sem a parcela em aberto nas contas do mês: o nome da dívida, que é quem desce. Null: a conta está em aberto, ou não é dívida dela. */
export function dividaSemConta(d: Pick<Doc, "recurring" | "recurringPaid" | "dividas">, dito: string, mes: string): string | null {
  const n = fold(dito).replace(/^(?:(?:a )?(?:parcela|prestacao|pagamento|divida) d[aeo]s? )+/, "").trim(), x = n && !/\b(?:cartao|fatura)\b/.test(n) && d.dividas?.find((y) => fold(y.nome).trim() === n);
  return x && (parcelaPagaNo(d, x, mes) || (!contaDaParcela(d, x, mes) && !d.recurring.some((y) => fold(y.conta).trim() === n && !acabou(y, mes)))) ? x.nome : null;
}
/** Pagou só uma parte da conta que é a parcela: a parte já sai da dívida, e o resto quando ela terminar de pagar. */
export function partePaga(d: Doc, id: number, mes: string, valor: number): UndoOp[] {
  const x = d.dividas?.find((y) => contaDaParcela(d, y, mes)?.id === id && ((y.parcela ?? 0) > 0.004 || y.conta === id));
  if (!x || valor >= x.saldo || mes < (x.mes ?? x.em.slice(0, 7))) return [];
  const undo: UndoOp[] = [{ op: "setDividas", value: d.dividas!, pagas: d.dividasPagas ?? [] }];
  d.dividas = d.dividas!.map((y) => (y.id === x.id ? { ...y, saldo: r2(y.saldo - valor) } : y));
  return undo;
}
/** A parcela deste mês já foi paga? (pela conta ou direto pela dívida) */
export function parcelaPagaNo(d: Pick<Doc, "recurring" | "recurringPaid">, x: Divida, mes: string): boolean {
  const r = contaDaParcela(d, x, mes);
  return x.pagas?.[mes] != null || Boolean(r && d.recurringPaid.some((p) => p.recurringId === r.id && p.month === mes && p.pago));
}
