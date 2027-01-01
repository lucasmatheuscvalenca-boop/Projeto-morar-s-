// A parcela da dívida e a conta do mês são o mesmo pagamento. Quem marca a conta como paga (a conversa, o botão do aviso, a
// tela, o extrato) passa por ops.setRecurringPaid, e é de lá que a dívida anda: uma vez por mês, e volta se for desmarcada.
import type { Divida } from "./coordenador";
import { monthDiff } from "./dates";
import { contaNoMes, ehContaDaFatura, listaCartoes, valorNoMes, type Bill, type Recurring } from "./finance";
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

/** O pagamento de uma parte da parcela, feito pelo nome da dívida ("paguei 130 da dívida do empréstimo"). */
export const nomeDoPagamento = (x: Pick<Divida, "nome">) => `Dívida: ${x.nome}`;
/** Este lançamento é uma parte paga desta conta? Tem o nome dela ou, se ela é a parcela de uma dívida, o da dívida. */
export function parteDaFixa(d: Partial<Pick<Doc, "recurring" | "dividas">>, b: Bill, r: Recurring): boolean {
  if (!b.previsto || b.tipo !== "Fixa" || b.noCartao || b.daSemana || r.semana != null || r.valoresMes?.[b.month] == null) return false;
  const nome = fold(b.conta).trim();
  return nome === fold(r.conta).trim() || Boolean(d.dividas?.some((x) => fold(nomeDoPagamento(x)).trim() === nome && contaDaParcela({ recurring: d.recurring ?? [] }, x, b.month)?.id === r.id));
}

/** Quanto da conta de todo mês já é parte dela neste mês (com a que ela desmarcou). */
export const somaDasPartes = (d: Pick<Doc, "bills"> & Partial<Pick<Doc, "recurring" | "dividas">>, r: Recurring, mes: string): number => r2(d.bills.reduce((s, b) => (b.month === mes && parteDaFixa(d, b, r) ? s + b.valor : s), 0));
/** O mês desta conta fechou só porque o preço novo já estava todo pago: não teve um último pagamento. Mudou o preço, ou saiu uma parte: reabre. */
export const fechouPeloPreco = (d: Pick<Doc, "recurring" | "recurringPaid">, id: number, mes: string): boolean =>
  d.recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago && p.cheia != null) && (d.recurring.find((r) => r.id === id)?.valoresMes?.[mes] ?? 1) < 0.005;

/** De qual dívida este lançamento saiu, e quanto. O de antes desta marca: o Desfazer daquele pagamento diz qual era. */
function abateu(d: Pick<Doc, "actions" | "recurring">, b: Bill): NonNullable<Bill["abateu"]> | null {
  if (b.abateu) return b.abateu;
  if (!b.previsto || b.tipo !== "Fixa" || b.noCartao || b.daSemana) return null;
  const undo = d.actions.findLast((a) => !a.undone && a.undo?.some((u) => u.op === "deleteBill" && u.id === b.id))?.undo, era = undo?.find((u) => u.op === "setDividas"), nome = fold(b.conta).trim();
  const x = era?.value.find((y) => [nomeDoPagamento(y), contaDaParcela(d, y, b.month)?.conta ?? ""].some((n) => fold(n).trim() === nome));
  return x ? { divida: x.id, valor: b.valor } : null;
}
/** O saldo que ela disse depois deste pagamento já contava com ele. */
const contava = (x: Divida, b: Bill) => x.disseEm != null && b.createdAt < x.disseEm;
/** O pagamento mudou (`agora` null: foi apagado): a dívida anda só a diferença, e o lançamento guarda quanto saiu dela. */
export function acertaADivida(d: Doc, antes: Bill, agora: Bill | null): UndoOp[] {
  // a compra que pagou a parcela no cartão: apagada, quem devolve é a conta desmarcada (repo.ts)
  const dona = agora && agora.valor !== antes.valor ? d.recurringPaid.find((p) => p.pago && p.noCartao === antes.id) : undefined;
  if (dona) return parcelaCorrigida(d, dona.recurringId, dona.month, agora!.valor);
  const era = abateu(d, antes);
  if (!era) return [];
  const x = d.dividas?.find((y) => y.id === era.divida), fechada = x || antes.previsto ? undefined : d.dividasPagas?.findLast((p) => p.era?.divida.id === era.divida), dela = fechada?.era?.divida;
  // quanto ela devia antes deste pagamento: não sai mais do que isso ("não, foram 5000" e "não, foram 500" não aumentam a dívida)
  const devia = x ? r2((antes.pago ? era.valor : 0) + x.saldo) : dela && Math.abs(dela.saldo - era.valor) < 0.005 ? dela.saldo : null, sobrou = !era.parcela && era.valor < antes.valor - 0.004;
  const sai = (v: number) => (devia == null ? (sobrou ? Math.min(v, era.valor) : r2(era.valor + v - antes.valor)) : v >= devia - 0.004 ? devia : !x && era.parcela ? r2(v - devia * dela!.juros) : Math.min(devia, sobrou ? v : r2(era.valor + v - antes.valor)));
  const novo = agora ? Math.max(0, sai(agora.valor)) : 0, volta = r2((antes.pago ? era.valor : 0) - (agora?.pago ? novo : 0));
  if (agora) agora.abateu = { ...era, valor: novo };
  const undo: UndoOp[] = [{ op: "setDividas", value: d.dividas ?? [], pagas: d.dividasPagas ?? [] }];
  // a parcela inteira do mês: o quanto ela baixou acompanha, e sem o pagamento o mês volta a ficar em aberto
  const comSaldo = (y: Divida, saldo: number): Divida => {
    if (!era.parcela) return { ...y, saldo };
    const { [era.parcela]: _era, ...pagas } = y.pagas ?? {};
    return { ...y, saldo, pagas: agora?.pago && novo > 0.004 ? { ...pagas, [era.parcela]: novo } : pagas };
  };
  if (!x) {
    // tinha acabado com este pagamento, e ele foi menor: ela volta, com o que falta (e com a conta do mês que saiu junto)
    const fixa = fechada?.era?.fixa, conta = fechada?.era?.conta, mes = fechada?.era?.mes;
    // (se depois ela contou outra dívida com o mesmo nome, é essa que vale)
    if (!fechada || volta < 0.005 || d.dividas?.some((y) => fold(y.nome).trim() === fold(fechada.nome).trim())) return [];
    // (quem acabou com ela foi a conta do mês, e o que mudou é outro pagamento: a parcela anda de novo, sobre o que passou a faltar)
    const daConta = conta != null ? d.recurring.find((y) => y.id === conta) : undefined;
    if (daConta) {
      d.dividasPagas = d.dividasPagas!.map((p) => (p === fechada ? { ...p, era: { ...p.era!, divida: comSaldo(p.era!.divida, r2(p.era!.divida.saldo + volta)) } } : p));
      const compra = d.recurringPaid.find((p) => p.recurringId === conta && p.month === mes && p.pago)?.noCartao;
      return [...undo, ...parcelaCorrigida(d, conta!, mes!, d.bills.find((b) => b.id === compra)?.valor ?? valorNoMes(daConta, mes!))];
    }
    d.dividasPagas = d.dividasPagas!.filter((p) => p !== fechada);
    d.dividas = [...(d.dividas ?? []), comSaldo(fechada.era!.divida, volta)];
    const r = fixa && d.recurring.find((y) => y.id === fixa.id);
    if (!fixa) return undo;
    undo.push(r ? { op: "restoreRecurring", row: { ...r } } : { op: "deleteRecurring", id: fixa.id });
    if (!r) d.recurring.push({ ...fixa }); else if (fixa.fim) r.fim = fixa.fim; else delete r.fim;
    return undo;
  }
  if (Math.abs(volta) < 0.005 || contava(x, antes)) return [];
  const resta = Math.max(0, r2(x.saldo + volta));
  // o valor certo paga tudo: acabou (sem isto, ela ficava na lista com "faltam R$ 0,00"). A que tem conta no mês continua, por causa da parcela
  if (resta < 0.005 && !contaDaParcela(d, x, agora?.month ?? antes.month)) {
    const { [era.parcela ?? ""]: _era, ...pagas } = x.pagas ?? {};
    d.dividas = d.dividas!.filter((y) => y.id !== x.id);
    d.dividasPagas = [...(d.dividasPagas ?? []), { nome: x.nome, comeco: Math.max(x.comeco ?? x.saldo, devia!), em: new Date().toISOString(), era: { divida: { ...x, saldo: devia!, ...(x.pagas ? { pagas } : {}) }, mes: agora?.month ?? antes.month } }].slice(-12);
    return undo;
  }
  d.dividas = d.dividas!.map((y) => (y.id === x.id ? comSaldo(y, resta) : y));
  return undo;
}
/** Quanto da parcela deste mês já saiu da dívida, em partes. */
const emPartes = (d: Pick<Doc, "bills" | "actions" | "recurring">, x: Divida, mes: string): number => r2(d.bills.reduce((s, b) => { const a = b.month === mes && b.pago && b.previsto && !contava(x, b) ? abateu(d, b) : null; return a?.divida === x.id ? s + a.valor : s; }, 0));

/**
 * Pagou a parcela de `mes`: o saldo anda uma vez só por mês. A parcela paga primeiro os juros do mês e só o resto sai da dívida,
 * como no plano (sem isso, uma dívida de 13 parcelas "acabava" na décima). Na última, a dívida e a conta dela acabam juntas.
 * Paga em duas vezes, os juros são os mesmos: um mês só, sobre a dívida de antes da primeira parte.
 * Devolve como a conta estava, se ela acabou: quem baixa sem passar por setRecurringPaid precisa disso no Desfazer.
 */
export function baixarParcela(d: Doc, x: Divida, mes: string, valor: number): UndoOp[] {
  if (x.pagas?.[mes] != null) return [];
  // pagou tudo o que faltava: acabou, e não sobram os juros deste mês
  const r = contaDaParcela(d, x, mes), ja = emPartes(d, x, mes), novo = valor >= x.saldo - 0.004 ? 0 : r2((x.saldo + ja) * (1 + x.juros) - ja - valor);
  // o banco disse quantas são: paga a última, o que sobrar é só arredondamento
  const ultimaDoBanco = r?.parcelas != null && monthDiff(r.inicio.slice(0, 7), mes) + 1 >= r.parcelas && novo < ja + valor;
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
/** "Não, foram 450": a conta já paga era a parcela de uma dívida. A dívida volta ao que era antes dela e anda de novo, com o valor certo. */
export function parcelaCorrigida(d: Doc, id: number, mes: string, valor: number): UndoOp[] {
  const r = d.recurring.find((y) => y.id === id), divida = d.dividas?.find((y) => y.conta === id && y.pagas?.[mes] != null)?.id ?? d.dividasPagas?.find((p) => p.era?.conta === id && p.era.mes === mes)?.era?.divida.id;
  if (!r || divida == null) return [];
  const undo: UndoOp[] = [{ op: "setDividas", value: d.dividas ?? [], pagas: d.dividasPagas ?? [] }, { op: "restoreRecurring", row: { ...r } }];
  contaDesmarcada(d, id, mes);
  return [...undo, ...baixarParcela(d, d.dividas!.find((y) => y.id === divida)!, mes, valor)];
}
/** Pagou só uma parte da conta que é a parcela: a parte já sai da dívida, e o resto quando ela terminar de pagar. */
export function partePaga(d: Doc, id: number, mes: string, valor: number, bill: number | undefined): UndoOp[] {
  const x = d.dividas?.find((y) => contaDaParcela(d, y, mes)?.id === id && ((y.parcela ?? 0) > 0.004 || y.conta === id));
  if (!x || valor >= x.saldo || mes < (x.mes ?? x.em.slice(0, 7))) return [];
  const undo: UndoOp[] = [{ op: "setDividas", value: d.dividas!, pagas: d.dividasPagas ?? [] }];
  d.dividas = d.dividas!.map((y) => (y.id === x.id ? { ...y, saldo: r2(y.saldo - valor) } : y));
  const b = d.bills.find((y) => y.id === bill);
  if (b) b.abateu = { divida: x.id, valor };
  return undo;
}
/** O mês da parcela que foi paga entre `x`, a dívida de antes, e `agora`. */
export const parcelaNova = (x: Divida, agora: Divida) => Object.keys(agora.pagas ?? {}).find((k) => x.pagas?.[k] == null);
/** Quanto era a dívida antes dessa parcela, com as partes dela que já tinham saído: é daí que saem os juros. */
export function antesDaParcela(d: Pick<Doc, "bills" | "actions" | "recurring">, x: Divida, agora: Divida): number {
  const mes = parcelaNova(x, agora);
  return r2(x.saldo + (mes ? emPartes(d, x, mes) : 0));
}
/**
 * O mês apagado: o que foi pago nele volta para as dívidas, e a conta paga em partes volta a ser a inteira (o mês dela guardava só o que
 * faltava, e a parte ia embora junto). Chamado antes de os lançamentos e as marcas saírem.
 */
export function apagaPagamentosDoMes(d: Doc, mes: string): UndoOp[] {
  const pagas = d.recurringPaid.filter((p) => p.month === mes && p.pago).map((p) => p.recurringId), partes = new Map<number, number>();
  for (const r of d.recurring) { const l = d.bills.filter((b) => b.month === mes && parteDaFixa(d, b, r)); if (l.length) partes.set(r.id, r2(l.reduce((s, b) => s + b.valor, 0))); }
  const undo: UndoOp[] = [...(d.dividas || d.dividasPagas ? [{ op: "setDividas" as const, value: d.dividas ?? [], pagas: d.dividasPagas ?? [] }] : []), ...d.recurring.filter((r) => pagas.includes(r.id) || partes.has(r.id)).map((r) => ({ op: "restoreRecurring" as const, row: { ...r, ...(r.valoresMes ? { valoresMes: { ...r.valoresMes } } : {}) } }))];
  for (const id of pagas) contaDesmarcada(d, id, mes);
  for (const b of d.bills.filter((x) => x.month === mes)) acertaADivida(d, b, null);
  // (a que fechou em partes, com as partes já apagadas, também: o mês dela só guarda o último pagamento)
  for (const p of d.recurringPaid) if (p.month === mes && p.pago && p.cheia != null && !partes.has(p.recurringId) && d.recurring.some((r) => r.id === p.recurringId && r.valoresMes?.[mes] != null)) partes.set(p.recurringId, 0);
  for (const [id, soma] of partes) {
    const r = d.recurring.find((y) => y.id === id)!, { [mes]: resta, ...outros } = r.valoresMes!, era = r2(resta + soma);
    // em aberto, o que falta mais o que saiu é a conta deste mês, mesmo com outro valor dito para ele; já paga, vale o de sempre
    r.valoresMes = pagas.includes(id) || Math.abs(era - valorNoMes({ ...r, valoresMes: undefined }, mes)) < 0.005 ? outros : { ...outros, [mes]: era };
  }
  return undo;
}
/** A parcela deste mês já foi paga? (pela conta ou direto pela dívida) */
export function parcelaPagaNo(d: Pick<Doc, "recurring" | "recurringPaid">, x: Divida, mes: string): boolean {
  const r = contaDaParcela(d, x, mes);
  return x.pagas?.[mes] != null || Boolean(r && d.recurringPaid.some((p) => p.recurringId === r.id && p.month === mes && p.pago));
}
