// Conferir com o saldo do banco: compara o que você informa com o que o app espera
// desde a última conferência (o que entrou − o que saiu − o que foi guardado). A diferença acumula até ser
// explicada: anotar depois o gasto que faltava zera a diferença na conferência seguinte.
import { AJUSTE_LIVRE, chaveFaturaPaga, guardadoNoMes, type Bill, type Computed, type Income, type MonthView } from "./finance";
import { r2 } from "./money";
import { contasAbertasDoMes, mesesDeAntes, saiDaConta, type ContaAberta } from "./contasAbertas";
import { addMonths, monthKeyOf, monthName, parseISO, TIMEZONE } from "./dates";
import { eDe, fraseRepetida } from "./coordenador";
import { diaDoGasto } from "./diaDoGasto";
import { aindaGuardado } from "./dinheiroComDono";
import { fold } from "./text";
import type { Emprestimo } from "./emprestimos";
import type { ConferenciaSaldo, Doc, UndoOp } from "./store";

/**
 * A conta dos totais que cada conferência guarda. 1 (as antigas, sem número): só os meses já começados.
 * 2: todos os meses, sem a sobra que passou de um mês para o outro. Cada conferência é comparada com a conta dela,
 * então as guardadas antes da mudança não pulam; a próxima já vem na conta nova.
 */
export const VERSAO_TOTAIS = 2;

/**
 * "Sobra de novembro" (fechar o mês com "passou para dezembro"): o dinheiro já estava na conta, não entra de novo.
 * As novas vêm marcadas; as de antes da marca, pelo nome que o fechamento dá (e só as que ele cria: sem observação,
 * do tipo Outro, no mês seguinte ao do nome; "recebi 500 sobra de outubro" anotado na conversa é dinheiro novo).
 */
export function sobraJaNaConta(i: Pick<Income, "descricao" | "month" | "tipo" | "obs" | "jaNaConta">): boolean {
  if (i.jaNaConta != null) return i.jaNaConta;
  const m = /^sobra de (\S+)$/i.exec(i.descricao.trim());
  return Boolean(m && i.tipo === "Outro" && i.obs == null && fold(m[1]) === fold(monthName(addMonths(i.month, -1))));
}

export function totaisDoApp(c: Computed, versao: number = VERSAO_TOTAIS): { recebido: number; pago: number; guardado: number } {
  // v1, a conta antiga (para comparar com as conferências guardadas antes): só os meses já começados. A sobra marcada
  // é sempre posterior a essas conferências, então já sai daqui também.
  // v2, todos os meses: o aluguel de janeiro pago em 31/12 saiu da conta em 31/12 (antes, só contava quando janeiro
  // começava, e o saldo de 1/1 caía de novo); a sobra que passou de um mês para o outro já estava na conta
  const ms = versao < 2 ? c.months.filter((m) => m.status !== "futuro") : c.months;
  const naConta = new Set(ms.map((m) => m.key));
  const ehSobra = versao < 2 ? (i: Income) => Boolean(i.jaNaConta) : sobraJaNaConta;
  // a sobra só sai quando o mês de onde ela veio está na conta (lá o dinheiro já entrou). Sem ele (quem começou
  // pelo app com "Sobra de outubro"), ela é o dinheiro que já estava no banco no começo e conta como entrada.
  const sobra = (m: Computed["months"][number]) =>
    (m.incomes ?? []).filter((i) => ehSobra(i) && naConta.has(addMonths(m.key, -1))).reduce((a, i) => a + i.recebido, 0);
  // o ajuste do livre corrige a conta do app: não entrou nem saiu dinheiro do banco
  const ajusteRecebido = (m: Computed["months"][number]) => (m.incomes ?? []).filter((i) => !i.auto && AJUSTE_LIVRE.test(i.descricao)).reduce((a, i) => a + i.recebido, 0);
  const ajustePago = (m: Computed["months"][number]) => (m.avulsas ?? []).filter((b) => b.pago && !b.fatura && AJUSTE_LIVRE.test(b.conta)).reduce((a, b) => a + b.valor, 0);
  return {
    recebido: r2(ms.reduce((a, m) => a + m.recebido - sobra(m) - ajusteRecebido(m), 0)),
    pago: r2(ms.reduce((a, m) => a + m.pago - ajustePago(m), 0)),
    // a compra no cartão com dinheiro da meta já saiu do guardado do mês; do banco, só quando a fatura for paga
    guardado: r2(ms.reduce((a, m) => a + guardadoNoMes(m) + (m.avulsas ?? []).reduce((s, b) => s + aindaGuardado(b), 0), 0)),
  };
}

/** A conta com que esta conferência foi guardada. */
const versaoDe = (x: Pick<ConferenciaSaldo, "v">) => x.v ?? 1;

export interface ResultadoSaldo {
  /** contas que o app tinha tirado do saldo na dúvida, e que o saldo novo mostra que já não estavam nele */
  jaTinhamSaido?: string[];
  primeira: boolean;
  saldo: number;
  esperado: number | null;
  diferenca: number | null;
  desde: string | null;
  /** o banco mostra o que o app mostrava, e a conta do saldo de antes estava fechada (bateu, ou a diferença foi lançada): a diferença vem do que ela mudou depois */
  mudou?: true;
}

/** O que já saiu da conta com este empréstimo. */
function saiuCom(e: Emprestimo, c: Computed, comeco: string | null): number {
  if (comeco && e.data.slice(0, 7) < comeco) return 0;
  // a parte da irmã na água: enquanto a água está em aberto, nada saiu do banco
  // (e se ela apagou a conta, também não: o mês dela existe, e a conta não está mais nele)
  const [, idDela, mesDela] = e.daConta?.match(/^rec:(\d+):(\d{4}-\d{2})$/) ?? [], semConta = mesDela != null && c.months.some((m) => m.key === mesDela && !m.recorrentes.some((r) => r.recurring.id === Number(idDela)));
  return !e.daConta || (!semConta && !c.months.some((m) => contasAbertasDoMes(m, true).some((a) => a.ref === e.daConta))) ? r2(e.valor + (e.perdido ?? 0)) : 0;
}
/** Os totais do app com os empréstimos: o que saiu para alguém e o que voltou mexem no saldo (sem ser gasto nem ganho). */
function totaisComEmprestimos(doc: Pick<Doc, "emprestimos">, c: Computed, comeco: string | null, versao: number = VERSAO_TOTAIS) {
  const t = totaisDoApp(c, versao);
  for (const e of doc.emprestimos ?? []) {
    if (comeco && e.data.slice(0, 7) < comeco) continue;
    t.pago = r2(t.pago + saiuCom(e, c, comeco));
    t.recebido = r2(t.recebido + e.devolvido);
  }
  return t;
}

const diaDa = (em: string) => new Date(em).toLocaleDateString("sv-SE", { timeZone: TIMEZONE });
type JaEra = NonNullable<ConferenciaSaldo["jaEra"]>;
/** Paga, ou no cartão: as duas contam como gasto feito. */
const feita = (b: Pick<Bill, "pago" | "noCartao" | "vaiNoCartao"> | undefined) => Boolean(b && (b.pago || (b.noCartao && !b.vaiNoCartao)));
/** O gasto (ou a conta avulsa) saiu antes da hora `em`: já estava anotado como pago, ou entrou depois no lugar de um que estava. */
export const jaSaiu = (b: Pick<Bill, "id" | "createdAt" | "pagaEm"> | undefined, em: string, ja: Pick<JaEra, "gasto" | "abertos">): boolean => Boolean(b) && (b!.pagaEm ? b!.pagaEm <= em : b!.id <= ja.gasto ? !ja.abertos?.includes(b!.id) : b!.createdAt < em);
/** E o ganho, que já tinha caído. */
const jaCaiu = (i: Pick<Income, "id" | "caiuEm">, em: string, ja: Pick<JaEra, "ganho" | "semCair">): boolean => (i.caiuEm ? i.caiuEm <= em : i.id <= ja.ganho && !ja.semCair?.includes(i.id));
/**
 * Dos totais do app, o que já tinha saído e caído quando o banco mostrou aquele saldo (`em`), com os valores de agora. O saldo que ela leu é a
 * verdade daquela hora: se isto mudou depois, foi ela acertando o que já tinha acontecido (o valor, o dia, a forma, apagar), e o saldo não anda.
 * O que estava em aberto naquela hora, ou foi anotado depois, não entra aqui. Os empréstimos vêm à parte.
 */
function jaTinha(c: Computed, em: string, ja: Omit<JaEra, "recebido" | "pago" | "emprestado">, emprestimos: Emprestimo[] = [], comeco: string | null = null): { recebido: number; pago: number; emprestado: number } {
  const dia = diaDa(em), soube = new Map((c.ds?.recurringPaid ?? []).map((p) => [`${p.recurringId}:${p.month}`, p.soubeEm])), antes = (x: string | undefined) => !x || x <= em, compras = new Map((c.ds?.bills ?? []).map((b) => [b.id, b])), faturas = new Set(ja.faturas);
  let recebido = 0, pago = 0, emprestado = 0;
  for (const m of c.months) {
    for (const r of m.recorrentes ?? []) if (r.pago && antes(soube.get(`${r.recurring.id}:${m.key}`))) pago += r.valor;
    for (const b of m.avulsas ?? []) {
      if (!b.pago || AJUSTE_LIVRE.test(b.conta)) continue;
      // a fatura que já estava paga: as compras dela que já existiam, ou de antes daquele dia
      if (b.fatura) {
        const chave = chaveFaturaPaga(m.key, b.cartaoId ?? "principal"), f = m.faturasExtras.find((x) => x.cartaoId === b.cartaoId) ?? m.fatura;
        if (faturas.has(chave)) pago += soma((f?.itens ?? []).filter((i) => i.data < dia || jaSaiu(compras.get(i.billId), em, ja)));
        continue;
      }
      // o gasto que ela passou para um dia depois do saldo aconteceu depois dele. (a conta tem o dia em que vence, e não o em que pagou; e o
      // que "lançar diferença" anotou, o dia em que ela mandou lançar)
      if (jaSaiu(b, em, ja) && (b.pagaEm || b.tipo === "Fixa" || b.previsto || diaDoGasto(b) <= dia)) pago += b.valor;
    }
    for (const i of m.incomes ?? []) if (!i.auto && i.recebido > 0.004 && !(sobraJaNaConta(i) && c.months.some((x) => x.key === addMonths(m.key, -1))) && !AJUSTE_LIVRE.test(i.descricao) && jaCaiu(i, em, ja)) recebido += Math.min(i.recebido, ja.partes?.[i.id] ?? Infinity);
  }
  for (const e of emprestimos) if (e.saiuEm ? e.saiuEm <= em : e.daConta ? antes(soube.get(e.daConta.slice(4))) : e.id <= ja.emprestimo) emprestado += saiuCom(e, c, comeco);
  // (menos o que já tinha voltado dele: apagado, some o que saiu e o que voltou)
  for (const e of emprestimos) if (!comeco || e.data.slice(0, 7) >= comeco) emprestado -= Math.min(e.devolvido, ja.voltou?.[e.id] ?? 0);
  return { recebido: r2(recebido), pago: r2(pago), emprestado: r2(emprestado) };
}
/** O que mudou, desde a conferência, no que já tinha acontecido antes dela (ela acertou um gasto antigo). A guardada sem isto fica como sempre foi. Sem `doc`, não conta os empréstimos. */
function acertou(doc: Pick<Doc, "emprestimos"> | null, c: Computed, s: ConferenciaSaldo, comeco: string | null = null): { recebido: number; pago: number } {
  if (!s.jaEra) return { recebido: 0, pago: 0 };
  const t = jaTinha(c, s.em, s.jaEra, doc?.emprestimos, comeco);
  return { recebido: r2(t.recebido - s.jaEra.recebido), pago: r2(t.pago - s.jaEra.pago + (doc ? t.emprestado - s.jaEra.emprestado : 0)) };
}
/** O que esta conferência guarda para achar isso de novo. */
function guardaJaEra(doc: Pick<Doc, "emprestimos">, c: Computed, em: string, comeco: string | null): JaEra {
  const ganhos = c.months.flatMap((m) => m.incomes ?? []), contas = c.ds?.bills ?? [], abertos = contas.filter((b) => !feita(b)).map((b) => b.id), semCair = ganhos.filter((i) => !i.auto && i.recebido <= 0.004).map((i) => i.id), partes = Object.fromEntries(ganhos.filter((i) => !i.auto && i.recebido > 0.004 && i.falta > 0.004).map((i) => [i.id, i.recebido])), faturas = Object.entries(c.ds?.faturasPagas ?? {}).filter(([, v]) => v).map(([k]) => k);
  const voltou = Object.fromEntries((doc.emprestimos ?? []).filter((e) => e.devolvido > 0.004).map((e) => [e.id, e.devolvido]));
  const ids = { gasto: Math.max(0, ...contas.map((b) => b.id)), ganho: ultimoGanho(c), emprestimo: Math.max(0, ...(doc.emprestimos ?? []).map((e) => e.id)), ...(abertos.length ? { abertos } : {}), ...(semCair.length ? { semCair } : {}), ...(Object.keys(partes).length ? { partes } : {}), ...(faturas.length ? { faturas } : {}), ...(Object.keys(voltou).length ? { voltou } : {}) };
  return { ...jaTinha(c, em, ids, doc.emprestimos, comeco), ...ids };
}

export const comMs = (em: string, ms: number) => new Date(Date.parse(em) + ms).toISOString();
/** A hora do que acontece agora, para comparar com o último saldo do banco: sempre depois dele, mesmo com o relógio parado. Sem saldo com que comparar, não precisa dela. */
export function horaDepoisDoSaldo(d: Pick<Doc, "saldos">): string | undefined {
  const s = d.saldos.at(-1), agora = new Date().toISOString();
  return !s?.jaEra ? undefined : agora > s.em ? agora : comMs(s.em, 1);
}
/** Ela acabou de pagar esta conta, que estava em aberto. Se no último saldo do banco ela já estava paga (e depois ela disse que não), este é outro pagamento. */
export function saiuAgora(d: Pick<Doc, "saldos">, b: Bill): void {
  const s = d.saldos.at(-1);
  if (s?.jaEra && jaSaiu(b, s.em, s.jaEra)) b.pagaEm = horaDepoisDoSaldo(d);
}
/** O mesmo, para o ganho que acabou de cair. */
export function caiuAgora(d: Pick<Doc, "saldos">, i: Income): void {
  const s = d.saldos.at(-1);
  if (s?.jaEra && jaCaiu(i, s.em, s.jaEra)) i.caiuEm = horaDepoisDoSaldo(d);
}
/** A fatura estava (ou volta a estar) entre as pagas antes do último saldo do banco (`em`: o dele). Devolve a hora desse saldo, se mudou. */
export function faturaDoSaldo(d: Pick<Doc, "saldos">, chave: string, entra: boolean, em = d.saldos.at(-1)?.em): string | undefined {
  const s = d.saldos.find((x) => x.em === em), tem = s?.jaEra?.faturas?.includes(chave) ?? false;
  if (!s?.jaEra || tem === entra) return undefined;
  const faturas = entra ? [...(s.jaEra.faturas ?? []), chave] : s.jaEra.faturas!.filter((k) => k !== chave);
  s.jaEra = { ...s.jaEra, faturas };
  return em;
}
/**
 * O mesmo dinheiro em outro registro: o app às vezes tira a anotação e faz outra no lugar ("não foi no cartão, foi no débito", uma parte da conta
 * paga, o gasto que era a parcela), ou desmarca e marca de novo para mudar o valor. Se ele já tinha saído (ou caído) antes do último saldo do banco,
 * o que ficou no lugar também. `undo`: a gravação toda (ops.log chama em todas). `volta`: o que traz as que saíram em outra gravação, sendo certo
 * que é o mesmo dinheiro; sem isto, quem diz é o nome.
 */
export function mesmoDinheiro(d: Doc, undo: UndoOp[], volta: UndoOp[] = []): void {
  const s = d.saldos.at(-1), ja = s?.jaEra;
  if (!s || !ja) return;
  // como cada um estava antes desta gravação: o primeiro registro que o "desfazer" guarda dele
  const contas = new Map<number, Bill>(), ganhos = new Map<number, Income>(), fixas = new Map<string, Extract<UndoOp, { op: "setRecurringPaid" }>>(), nasceram = new Set<string>();
  for (const u of [...volta, ...undo]) {
    if (u.op === "deleteBill") nasceram.add(`b${u.id}`);
    else if (u.op === "deleteIncome") nasceram.add(`i${u.id}`);
    else if (u.op === "restoreBill" && !contas.has(u.row.id) && !nasceram.has(`b${u.row.id}`)) contas.set(u.row.id, u.row);
    else if (u.op === "restoreIncome" && !ganhos.has(u.row.id) && !nasceram.has(`i${u.row.id}`)) ganhos.set(u.row.id, u.row);
    else if (u.op === "setRecurringPaid" && !fixas.has(`${u.recurringId}:${u.month}`)) fixas.set(`${u.recurringId}:${u.month}`, u);
    else if (u.op === "setFaturaPaga" && u.noSaldo === s.em && d.faturasPagas[u.chave]) faturaDoSaldo(d, u.chave, true);
  }
  // (um novo com o número repetido de um que já estava lá: é novo, e saiu ou caiu agora)
  const agora = horaDepoisDoSaldo(d)!;
  for (const u of undo) {
    const b = u.op === "deleteBill" && u.id <= ja.gasto ? d.bills.findLast((x) => x.id === u.id) : undefined, i = u.op === "deleteIncome" && u.id <= ja.ganho ? d.incomes.findLast((x) => x.id === u.id) : undefined;
    if (b && b.createdAt >= s.em) b.pagaEm ??= agora;
    if (i && i.status !== "Pendente") i.caiuEm ??= agora;
  }
  // o que já tinha saído antes do saldo, e agora não está mais lá
  const sumiu: { nome: string; valor: number; ref: string }[] = [], chama = (n: string) => fold(n).replace(/^(?:divida|parcela): /, "").replace(/ \([^)]*\)$/, "").trim();
  for (const [id, era] of contas) {
    const b = d.bills.find((x) => x.id === id);
    if (!feita(era) || !(jaSaiu(era, s.em, ja) || antesDaConferencia(era, s.em))) continue;
    if (feita(b)) { if (era.pagaEm) b!.pagaEm = era.pagaEm; else delete b!.pagaEm; }
    else sumiu.push({ nome: era.conta, valor: era.valor, ref: era.parteDe ?? `bill:${id}` });
  }
  for (const [k, u] of fixas) {
    const [id, mes] = [u.recurringId, u.month], p = d.recurringPaid.find((x) => x.recurringId === id && x.month === mes), hora = u.soubeEm ?? u.em ?? s.em;
    if (!u.pago || hora > s.em) continue;
    if (p?.pago) { if (p.paidAt !== hora) p.soubeEm = hora; } else sumiu.push({ nome: d.recurring.find((x) => x.id === id)?.conta ?? "", valor: 0, ref: `rec:${k}` });
  }
  const antes = comMs(s.em, -1), achar = (nome: string, valor: number, ref?: string) => sumiu.find((x) => x.ref === ref) ?? sumiu.find((x) => chama(x.nome) === chama(nome)) ?? (volta.length ? sumiu.find((x) => Math.abs(x.valor - valor) < 0.005) ?? sumiu[0] : undefined);
  if (sumiu.length) {
    for (const b of d.bills) if (feita(b) && !jaSaiu(b, s.em, ja) && (nasceram.has(`b${b.id}`) || (contas.has(b.id) && !feita(contas.get(b.id)))) && achar(b.conta, b.valor, b.parteDe ?? `bill:${b.id}`)) { if (contas.has(b.id)) b.pagaEm = antes; else b.createdAt = antes; }
    for (const [k, u] of fixas) { const p = !u.pago && d.recurringPaid.find((x) => x.recurringId === u.recurringId && x.month === u.month && x.pago), nome = p && d.recurring.find((x) => x.id === u.recurringId)?.conta; if (p && nome && achar(nome, 0, `rec:${k}`)) p.soubeEm = antes; }
  }
  const caiu = [...ganhos.values()].filter((x) => x.status !== "Pendente" && jaCaiu(x, s.em, ja)), comeca = (a: string, b: string) => fold(a).startsWith(fold(b));
  for (const i of d.incomes) {
    if (i.status === "Pendente") continue;
    const era = caiu.find((x) => x.id === i.id), outro = era ? undefined : nasceram.has(`i${i.id}`) || ganhos.get(i.id)?.status === "Pendente" ? caiu.find((x) => comeca(i.descricao, x.descricao) || comeca(x.descricao, i.descricao)) ?? (volta.length ? caiu[0] : undefined) : undefined;
    if (era) { if (era.caiuEm) i.caiuEm = era.caiuEm; else delete i.caiuEm; }
    // (o que continua lá, com o valor de antes, não deu lugar a nenhum)
    else if (outro && !d.incomes.some((x) => x.id === outro.id && x.status !== "Pendente" && (x.valorRecebido ?? x.ganhoManual) === (outro.valorRecebido ?? outro.ganhoManual))) i.caiuEm = antes;
  }
  // a parte de alguém num gasto antigo, que ela passou para o que te devem (agora, ou numa das mensagens de antes desta): o dinheiro já tinha saído com o gasto
  const eram = undo.find((u) => u.op === "setEmprestimos")?.value as Emprestimo[] | undefined, novos = eram ? (d.emprestimos ?? []).filter((e) => !e.daConta && !e.saiuEm && !eram.some((x) => x.id === e.id)) : [];
  if (!novos.length) return;
  const passos = [undo]; for (const a of d.actions.filter((x) => !x.undone && x.undo).slice(-3).reverse()) { if (a.undo!.some((u) => u.op === "setEmprestimos")) break; passos.push(a.undo!); }
  const partes = passos.flatMap((p) => p.flatMap((u) => (u.op === "restoreBill" && u.row.pago && (jaSaiu(u.row, s.em, ja) || antesDaConferencia(u.row, s.em)) ? [r2(u.row.valor - (d.bills.find((b) => b.id === u.row.id)?.valor ?? 0))] : [])));
  for (const e of novos) if (partes.some((v) => Math.abs(v - e.valor) < 0.02 || Math.abs(v - soma(novos)) < 0.02)) e.saiuEm = antes;
}

/** "Lançar diferença": o gasto (ou o ganho) lançado é dinheiro de antes do saldo, e o que ela já tinha contado e acertado explicou o resto. Daqui em diante, tudo isso faz parte da conferência. */
export function comALancada(d: Doc, c: Computed, s: ConferenciaSaldo, dif: number, comeco: string | null): ConferenciaSaldo {
  const t = s.jaEra ? jaTinha(c, s.em, s.jaEra, d.emprestimos, comeco) : null, certo = acertou(d, c, s, comeco);
  // (sem o dado novo, só o que foi lançado, como sempre foi)
  const { recebido, pago } = t ? certo : { recebido: Math.max(0, dif), pago: Math.max(0, -dif) }, sabia = r2(recebido - pago - (s.diferenca ?? 0));
  return { ...s, ...(t ? { jaEra: { ...s.jaEra!, ...t } } : {}), lancada: true, diferenca: dif, ...(sabia ? { explicada: sabia } : {}), recebido: r2(s.recebido + recebido), pago: r2(s.pago + pago) };
}

/**
 * "Paguei só 300 do aluguel", em 2/1, do de dezembro: a parte fica no mês e no dia da conta (10/12), e não no dia em que saiu. A hora (`em`; sem ela, agora)
 * diz que foi depois do último saldo do banco. `data`: o dia em que ela pagou; de antes do saldo, já estava nele.
 */
export function parteSaiu(d: Pick<Doc, "saldos" | "bills">, id: number | undefined, data: string, em?: string): void {
  const s = d.saldos.at(-1), b = d.bills.find((x) => x.id === id);
  if (s && b?.pago && monthKeyOf(data) !== b.month && data >= diaDa(s.em)) b.pagaEm = em ?? horaDepoisDoSaldo(d) ?? new Date().toISOString();
}
/** Anotado depois da conferência, mas de um dia antes dela. (A parte de uma conta tem o dia da conta: vale a hora em que saiu.) */
export const antesDaConferencia = (b: Parameters<typeof diaDoGasto>[0] & Pick<Bill, "pagaEm" | "tipo">, em: string): boolean => b.createdAt > em && diaDoGasto(b) < diaDa(em) && !(b.tipo === "Fixa" && b.pagaEm && b.pagaEm > em);
const gastosDepois = (c: Computed, em: string) => c.months.filter((m) => m.status !== "futuro").flatMap((m) => m.avulsas.filter((b) => b.pago && !b.fatura && !AJUSTE_LIVRE.test(b.conta) && b.createdAt > em));
/** Os gastos anotados depois da conferência que são de um dia anterior a ela ("uber 300 ontem", ou o extrato colado depois): já estavam no saldo que o banco mostrou, não saem de novo. */
const jaNoSaldoDoBanco = (c: Computed, em: string): number => soma(gastosDepois(c, em).filter((b) => antesDaConferencia(b, em)));

const soma = (xs: { valor: number }[]): number => r2(xs.reduce((t, x) => t + x.valor, 0));
/** A régua, uma só: o mesmo valor, com até 2% de diferença (ou R$ 2). */
const margem = (valor: number): number => Math.max(2, valor * 0.02);
const doTamanho = (valor: number, falta: number): boolean => r2(Math.abs(valor - falta)) <= margem(valor);
/** As contas que somam a `falta` (uma, duas, todas), da soma mais parecida para a menos. Com mais de seis, só uma ou todas. */
function explicam<T extends { valor: number }>(contas: T[], falta: number): T[][] {
  const longe = (xs: T[]) => Math.abs(soma(xs) - falta), juntas = contas.length > 6 ? [...contas.map((a) => [a]), contas] : contas.reduce<T[][]>((g, a) => [...g, ...g.map((xs) => [...xs, a])], [[]]);
  return falta < 1 ? [] : juntas.filter((xs) => xs.length && doTamanho(soma(xs), falta)).sort((a, b) => longe(a) - longe(b));
}

/** Guarda a conferência. O que faltou é o valor de uma conta vencida em aberto, ou de algumas juntas? A resposta pergunta delas, e a pergunta fica no saldo. Se há mais de um jeito de somar, não pergunta. */
export function guardarSaldo(d: Doc, c: Computed, hoje: string, registro: ConferenciaSaldo): ContaAberta[] {
  const mes = monthKeyOf(hoje), passam = mesesDeAntes(c, hoje), abertas = c.months.filter((m) => m.key === mes || m.key === addMonths(mes, -1) || passam.includes(m)).flatMap(saiDaConta).filter((a) => a.data != null && a.data <= hoje);
  const explica = explicam(abertas, -(registro.diferenca ?? 0)), contas = explica.length === 1 ? explica[0] : [];
  // (o que já tinha acontecido só serve para a última: as de trás não guardam mais)
  d.saldos = [...d.saldos.map(({ jaEra: _, ...x }) => x), { ...registro, ...(contas.length ? { pergunta: Object.fromEntries(contas.map((a) => [a.ref, a.valor])) } : {}) }].slice(-24);
  return contas;
}
/** As contas de que o último saldo perguntou "Já pagou?", enquanto a pergunta vale: a diferença não foi lançada, nenhum gasto anotado depois a explica (sozinho ou somado), e a conta segue em aberto com o mesmo valor. */
export function perguntadas(d: Pick<Doc, "saldos">, c: Computed): ContaAberta[] {
  const s = d.saldos.at(-1), pergunta = s?.pergunta;
  if (!pergunta || s.lancada) return [];
  const gastos = gastosDepois(c, s.em), certo = acertou(null, c, s), valores = [...gastos.map((b) => b.valor), soma(gastos), jaNoSaldoDoBanco(c, s.em), r2(certo.pago - certo.recebido)];
  if ([-(s.diferenca ?? 0), ...Object.values(pergunta)].some((x) => valores.some((v) => doTamanho(x, v)))) return [];
  return c.months.flatMap(saiDaConta).filter((a) => pergunta[a.ref] != null && doTamanho(pergunta[a.ref], a.valor));
}
/** Os gastos de antes daquele saldo contados depois e as contas que ele já não tinha, menos o ganho que ele já tinha. Lançada a diferença, só o que veio depois dela. */
const semAcerto = (c: Computed, s: ConferenciaSaldo): number => r2(jaNoSaldoDoBanco(c, s.em) + marcadasDepois(c, s) - recebidasNela(c, s) - (s.explicada ?? 0));
/** Quanto do que faltou naquele saldo já se sabe: isso e o que ela acertou do que era de antes. */
function jaExplicou(c: Computed, s: ConferenciaSaldo, doc: Pick<Doc, "emprestimos"> | null = null, comeco: string | null = null): number {
  const certo = acertou(doc, c, s, comeco);
  return r2(semAcerto(c, s) + certo.pago - certo.recebido);
}
/**
 * O que ainda não tem explicação naquele saldo (com menos, saiu mais do que o anotado). Uma conta só, sem teto: a diferença dele e tudo o que ela contou e
 * acertou depois, do que já tinha acontecido. É isto que "lançar diferença" lança, e é isto que falta na conferência seguinte: nada se perde no caminho.
 * O primeiro saldo não tem com o que comparar. E no que bateu é a mesma conta: ele bateu com o lanche de 40, e se o lanche foi 30, sobram 10 sem explicação.
 */
export function diferencaQueFalta(doc: Pick<Doc, "emprestimos">, c: Computed, s: ConferenciaSaldo, comeco: string | null = null): number {
  if (s.diferenca == null) return 0;
  // (o que veio a mais repetia uma conta já lançada, e depois ela contou que era outro dinheiro: explicado)
  return r2((s.lancada ? 0 : s.diferenca) + jaExplicou(c, s, doc, comeco) - (s.aMais?.lancado ? explicouDepois(c, s, r2(totaisComEmprestimos(doc, c, comeco, versaoDe(s)).recebido - acertou(doc, c, s, comeco).recebido)) : 0));
}
/** Naquele saldo faltou pelo menos o valor desta conta, sem contar o que já se explicou? Na primeira conferência não há com o que comparar. */
export const faltouNele = (c: Computed, s: ConferenciaSaldo, valor: number): boolean =>
  s.diferenca == null || r2(-s.diferenca - jaExplicou(c, s)) >= valor - margem(valor);

/** O nome do gasto que "lançar diferença" cria. */
export const GASTO_LANCADO = "Gasto não anotado (conferência do saldo)";
/** E o do ganho. */
export const ENTRADA_LANCADA = "Entrada não anotada (conferência do saldo)";
const lancou = (ms: MonthView[], valor: number): boolean => ms.some((m) => m.avulsas.some((b) => b.conta === GASTO_LANCADO && doTamanho(valor, b.valor)));
/** A diferença lançada como gasto neste mês, do tamanho desta conta? Com a conta marcada também, o mesmo dinheiro sai duas vezes do mês. */
export const lancouNoMes = (c: Computed, valor: number): boolean => lancou(c.overview.atual ? [c.overview.atual] : [], valor);

/** A conta da referência ("rec:10:2026-12", "bill:50", "fatura:2026-12:itau"), se está paga pela conta do banco (a que foi para o cartão não saiu dela): o nome, o mês e por quanto ela está. */
export function contaPagaDaRef(c: Computed, ref: string): { nome: string; mes: string; valor?: number } | null {
  const [tipo, a, b] = ref.split(":");
  for (const m of c.months) {
    const rec = tipo === "rec" && m.key === b ? m.recorrentes.find((r) => r.recurring.id === Number(a) && r.pago && r.noCartao == null) : undefined;
    if (rec) return { nome: rec.recurring.conta, mes: m.key, valor: rec.valor };
    const x = tipo === "rec" ? undefined
      : m.avulsas.find((x) => x.pago && (tipo === "bill" ? !x.fatura && x.id === Number(a) : x.fatura && m.key === a && (x.cartaoId ?? "principal") === (b ?? "principal")));
    if (x) return { nome: x.conta, mes: m.key, ...(x.fatura ? {} : { valor: x.valor }) };
  }
  return null;
}
/** O que ela marcou como pago depois da conferência, e que o banco já não mostrava nela (jaNoSaldo.ts). A desmarcada não conta, e a que ela corrigiu ("veio 1.100") vale pelo valor de agora (no saldo de antes de 1/1/2027, pelo que foi guardado). */
const marcadasDepois = (c: Computed, ant: ConferenciaSaldo): number => r2(Object.entries(ant.jaSem ?? {}).reduce((t, [ref, v]) => { const x = v > 0 ? contaPagaDaRef(c, ref) : null; return t + (!x ? 0 : ant.jaEra && x.valor != null ? x.valor + (ant.jaEra.junto?.[ref] ?? 0) : v); }, 0));
/** O ganho da referência ("inc:5"), se já caiu: o nome, o mês e quanto caiu dele. */
function ganhoDaRef(c: Computed, ref: string): { nome: string; mes: string; valor: number } | null {
  const id = ref.startsWith("inc:") ? Number(ref.slice(4)) : NaN;
  for (const m of c.months) { const i = m.incomes.find((x) => x.id === id && x.recebido > 0.004); if (i) return { nome: i.descricao, mes: m.key, valor: i.recebido }; }
  return null;
}
/** O espelho das contas: o que ela marcou como recebido depois da conferência, e que já estava nela. O desmarcado não conta. */
const recebidasNela = (c: Computed, ant: ConferenciaSaldo): number => r2(Object.entries(ant.jaSem ?? {}).reduce((t, [ref, v]) => t + (v > 0 ? Math.min(v, Math.max(0, (ganhoDaRef(c, ref)?.valor ?? 0) - (ant.caiuAntes?.[ref] ?? 0))) : 0), 0));
/** Os ganhos marcados depois do último saldo: `fora`, o que não somou nele, porque o dinheiro já estava lá. */
export const ganhosNoSaldo = (c: Computed, ant: ConferenciaSaldo | undefined): { nome: string; mes: string; ref: string; fora: boolean }[] =>
  Object.entries(ant?.jaSem ?? {}).flatMap(([ref, v]) => { const x = v !== 0 && ganhoDaRef(c, ref); return x ? [{ nome: x.nome, mes: x.mes, ref, fora: v > 0 }] : []; });
/**
 * O dinheiro deste ganho já estava no saldo que ela mandou? O que veio a mais nele é bem o valor do ganho; ou ele era para ter caído até
 * aquele dia (ou caiu, pelo que ela disse) e o que veio a mais dá para pelo menos a metade. Na primeira conferência, o que veio a mais é
 * o saldo todo. Na dúvida, estava: dinheiro que não existe é o pior erro, e a resposta diz como somar.
 */
export function jaEstavaNele(c: Computed, s: ConferenciaSaldo, valor: number, /** o dia dele: o que ela disse, ou o de sempre */ dia: string | null, dito: boolean, id = 0): boolean {
  const conferiu = diaDa(s.em);
  if (dia && dia > conferiu && dito) return false;
  if (dito && dia && dia < conferiu) return true;
  // (o que ela acertou depois, sozinho, não põe lá dentro o ganho que naquela hora ainda não tinha caído, inteiro ou o resto dele, nem o de um dia depois:
  // só quando aquele saldo não tinha batido, e o que sobra sem explicação é bem o valor dele)
  const esperava = Boolean(s.jaEra?.semCair?.includes(id)) || s.jaEra?.partes?.[id] != null || (dia != null && dia > conferiu), antes = semAcerto(c, s), todo = jaExplicou(c, s), veio = s.diferenca ?? s.saldo;
  // (o ganho que ela desmarcou não conta: o salário de dezembro que não caiu tem o valor do de janeiro)
  const certo = acertou(null, c, s), gastos = r2(antes + certo.pago - Math.max(0, certo.recebido));
  const jaSei = !esperava ? todo : Math.abs(r2(veio + antes)) > margem(valor) && doTamanho(valor, r2(veio + gastos)) ? gastos : Math.min(todo, antes), aMais = r2(veio + jaSei);
  // (e nunca mais do que havia na conta: 900 no banco não têm um salário de 3.000 dentro, por maior que seja a diferença)
  return (s.diferenca != null && doTamanho(valor, aMais)) || (dia != null && dia <= conferiu && Math.min(aMais, r2(s.saldo + jaSei)) >= valor / 2);
}
/** Os ganhos com dia marcado (ou de um mês que passou), ainda sem cair, que somam o que veio a mais neste saldo: a resposta pergunta, em vez de mandar lançar a diferença. */
export function sobrouDoGanho(c: Computed, hoje: string, diferenca: number | null): { nome: string; mes: string }[] {
  const mes = monthKeyOf(hoje), abertos = [...mesesDeAntes(c, hoje), ...c.months.filter((v) => v.key === mes)].flatMap((v) => v.incomes.filter((i) => !i.auto && i.falta > 0.004 && (v.key < mes || i.dia != null)).map((i) => ({ nome: i.descricao, mes: v.key, valor: i.falta })));
  const explica = explicam(abertos, diferenca ?? 0);
  return explica.length === 1 ? explica[0] : [];
}
/** "Lançar diferença", quando ela já se explicou: o gasto lançado antes que repete uma conta, a conta que ela marcou, ou o que ela acertou depois. A resposta diz isso, e nada é lançado. */
export function jaExplicada(c: Computed, ult: ConferenciaSaldo, doc: Pick<Doc, "emprestimos"> = {}, comeco: string | null = null): string {
  const era = ult.diferenca ?? 0;
  if (ult.aMais?.lancado) return fraseRepetida(ult.aMais.lancado, era);
  if (Math.abs(era) < 1 || Math.abs(diferencaQueFalta(doc, c, ult, comeco)) >= 1) return "";
  const marcou = [...ganhosNoSaldo(c, ult), ...marcadasNoSaldo(c, ult)].filter((x) => x.fora).map((x) => x.nome);
  if (marcou.length && Math.abs(r2(era + marcadasDepois(c, ult) - recebidasNela(c, ult))) < 1) return `Essa diferença já é o dinheiro ${eDe(marcou)}, que você marcou. Não precisa lançar.`;
  return `Essa diferença já é o que você ${semAcerto(c, ult) ? "anotou ou " : ""}corrigiu depois. Não precisa lançar.`;
}
/** As que ela marcou depois do último saldo, com o app já sabendo ou em dúvida: `fora`, a que não saiu dele, porque ele já estava sem esse dinheiro. */
export const marcadasNoSaldo = (c: Computed, ant: ConferenciaSaldo | undefined): { nome: string; mes: string; ref: string; fora: boolean }[] =>
  Object.entries(ant?.jaSem ?? {}).flatMap(([ref, v]) => { const x = v !== 0 && contaPagaDaRef(c, ref); return x ? [{ ...x, ref, fora: v > 0 }] : []; });
/** As que ela marcou depois do último saldo e saíram dele, sem o app saber se ele já estava sem esse dinheiro. */
const tiradas = (c: Computed, ant: ConferenciaSaldo | undefined) =>
  Object.entries(ant?.jaSem ?? {}).flatMap(([ref, v]) => { const x = v < 0 && contaPagaDaRef(c, ref); return x ? [{ ...x, ref, valor: -v }] : []; });
/** Até que dia do mês novo a resposta ainda conta que tirou do saldo uma conta já paga do mês passado: a primeira semana. (Não é prazo de conta em aberto, que não tem.) */
const DIAS_DO_AVISO = 7;
/** As do mês passado, para a resposta contar. */
export function tiradasDoSaldo(c: Computed, saldos: ConferenciaSaldo[], hoje: string, /** na resposta de quem acabou de marcar; depois, só na primeira semana */ agora = false): ContasTiradas | null {
  if (!agora && parseISO(hoje).d > DIAS_DO_AVISO) return null;
  const ant = saldos.at(-1), mes = addMonths(hoje.slice(0, 7), -1);
  const nomes = tiradas(c, ant).filter((x) => x.mes === mes).map((x) => x.nome);
  return ant && nomes.length ? { mes, nomes, saldo: ant.saldo, em: diaDa(ant.em) } : null;
}
export interface ContasTiradas { /** vazio: cada nome já diz o seu, se precisa */ mes: string; nomes: string[]; saldo: number; em: string }

/** Sem conferência com o banco: o que deve estar na conta só pelo que foi anotado (recebido menos pago e guardado). */
export function saldoPeloAnotado(doc: Pick<Doc, "emprestimos">, c: Computed, comeco: string | null = null): number {
  const t = totaisComEmprestimos(doc, c, comeco);
  return r2(t.recebido - t.pago - t.guardado);
}

/** O que veio a mais naquele saldo ela explicou depois (contou que entrou outro dinheiro, ou apagou o gasto repetido): ele já estava lá, e não entra de novo. */
function explicouDepois(c: Computed, ant: ConferenciaSaldo, recebido: number): number {
  const x = ant.aMais, entrou = x && (doTamanho(x.valor, recebido - ant.recebido) || c.months.some((m) => m.incomes.some((i) => i.id > x.ate && doTamanho(x.valor, i.recebido))));
  // (com o dado novo da conferência, o gasto apagado já não mexe no saldo)
  return x && (entrou || (x.lancado && !ant.jaEra && !lancou(c.months, x.valor))) ? x.valor : 0;
}
const ultimoGanho = (c: Computed): number => Math.max(0, ...c.months.flatMap((m) => (m.incomes ?? []).map((i) => i.id)));

/** O saldo da conta hoje, a partir do que o banco mostrou na última conferência e do que mudou desde então. */
export function saldoDeHoje(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, comeco: string | null = null): number | null {
  const ant = doc.saldos[doc.saldos.length - 1];
  if (!ant) return null;
  // na mesma conta com que ela foi guardada
  const t = totaisComEmprestimos(doc, c, comeco, versaoDe(ant));
  const jaNoBanco = jaNoSaldoDoBanco(c, ant.em) + marcadasDepois(c, ant), certo = acertou(doc, c, ant, comeco);
  return r2(ant.saldo + (t.recebido - certo.recebido - ant.recebido - recebidasNela(c, ant)) - (t.pago - certo.pago - ant.pago - jaNoBanco) - (t.guardado - ant.guardado) - explicouDepois(c, ant, r2(t.recebido - certo.recebido)));
}

/**
 * Calcula a conferência (sem gravar). O saldo veio maior bem do tamanho de uma conta tirada na dúvida: não entrou dinheiro, o de antes é que já
 * estava sem o dela, e só o saldo se acerta. Se ela já tinha lançado esse dinheiro como gasto neste mês, a diferença aparece: o livre conta duas vezes.
 */
export function conferirSaldo(doc: Pick<Doc, "saldos" | "emprestimos">, c: Computed, saldo: number, /** mês em que a pessoa começou no app (AAAA-MM) */ comeco: string | null = null): { resultado: ResultadoSaldo; registro: ConferenciaSaldo } {
  const t = totaisComEmprestimos(doc, c, comeco);
  const em = new Date().toISOString(), registro: ConferenciaSaldo = { em, saldo: r2(saldo), ...t, v: VERSAO_TOTAIS, jaEra: guardaJaEra(doc, c, em, comeco) };
  const ant = doc.saldos[doc.saldos.length - 1];
  // quem começou pelo app (com o que sobrou do mês anterior anotado como ganho): já na primeira dá para conferir
  if (!ant && comeco && t.recebido > 0) {
    const esperado = r2(t.recebido - t.pago - t.guardado);
    const diferenca = r2(saldo - esperado);
    return { resultado: { primeira: false, saldo, esperado, diferenca, desde: `${comeco}-01` }, registro: { ...registro, diferenca } };
  }
  if (!ant) return { resultado: { primeira: true, saldo, esperado: null, diferenca: null, desde: null }, registro: { ...registro, diferenca: null } };
  // o que não bateu desde o saldo de antes, e o que já faltava explicar nele: um gasto de ontem anotado depois fecha a conta, em vez de virar uma diferença nova ao contrário
  const veio = r2(saldo - saldoDeHoje(doc, c, comeco)!), falta = diferencaQueFalta(doc, c, ant, comeco), final = (diferenca: number): ResultadoSaldo => ({ primeira: false, saldo, esperado: r2(saldo - diferenca), diferenca, desde: ant.em });
  const naDuvida = tiradas(c, ant), [acerto] = explicam(naDuvida, naDuvida.length ? veio : 0), repetida = acerto?.find((x) => lancouNoMes(c, x.valor));
  if (acerto && !repetida) {
    // (a conta tirada já tinha saído: explica o que faltava naquele saldo, e o que passa disso é o "se foi outro dinheiro que entrou" da resposta)
    const delas = marcadasDepois(c, { ...ant, jaSem: Object.fromEntries(acerto.map((x) => [x.ref, x.valor])) }), diferenca = r2(veio - delas + (falta < 0 ? Math.min(0, r2(falta + delas)) : falta));
    return { resultado: { ...final(diferenca), jaTinhamSaido: acerto.map((x) => x.nome) }, registro: { ...registro, diferenca, aMais: { valor: soma(acerto), ate: ultimoGanho(c) } } };
  }
  const diferenca = r2(veio + falta);
  // (os centavos que a conta rende, um saldo depois do outro, também somam 1 real: aí ela não mudou nada)
  const sobrou = ant.lancada ? 0 : ant.diferenca ?? 0, mudou = !repetida && ant.diferenca != null && Math.abs(veio) < 1 && Math.abs(diferenca) >= 1 && Math.abs(sobrou) < 1 && Math.abs(r2(falta - sobrou)) >= 1;
  return { resultado: { ...final(diferenca), ...(mudou ? { mudou: true as const } : {}) }, registro: { ...registro, diferenca, ...(repetida ? { aMais: { valor: repetida.valor, ate: ultimoGanho(c), lancado: repetida.nome } } : {}) } };
}
