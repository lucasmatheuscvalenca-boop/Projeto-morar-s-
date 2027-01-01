// As contas que ela paga, no plano do que mudar (mudancas.ts): a lista com código, quem grava cada mudança e a conferência por mês.
// Uma conta aqui é uma linha do mês (LinhaDeConta), como ela a vê: a parte já paga, a previsão da fatura e o dia que ela combinou já
// estão juntos nela. Funções puras sobre o documento, testadas em tests/contas-plano.test.ts.
import { aindaDeve } from "./contasConversa";
import { addMonths, daysInMonth, monthKeyOf, monthName, monthShort, parseISO } from "./dates";
import { cartaoDaCompra, cartaoDaPrevisao, chaveFaturaPaga, comoEra, computeAll, ehContaDaFatura, listaCartoes, passaAdiante, valorNoMes, type Bill, type Computed, type MonthView } from "./finance";
import { nomeLimpo, numero, Recusa, type ItemDela } from "./itens";
import { money, r2 } from "./money";
import type { Grava, Novo } from "./mudancas";
import { contaDaParcela, fechouPeloPreco, partePaga } from "./parcelaPaga";
import { datasetOf, ops } from "./repo";
import { parteSaiu } from "./saldo";
import type { Doc, UndoOp } from "./store";
import { fold } from "./text";

const mesDele = (k: string) => monthName(k).toLowerCase();
const noDia = (mes: string, dia: number) => { const { y, m } = parseISO(`${mes}-01`); return `${mes}-${String(Math.min(dia, daysInMonth(y, m))).padStart(2, "0")}`; };
const mesmoNome = (a: string, b: string) => fold(a).trim() === fold(b).trim();
/** Daqui em diante, e não só neste mês. */
const adiante = (n: Novo) => n.item.fixo && n.vale === "daqui_em_diante";

// ───────── a conta do mês, como ela a vê ─────────

export interface LinhaDeConta {
  /** a referência dos avisos: "rec:4:2026-12", "bill:7", "fatura:2026-12" */
  id: string;
  nome: string; mes: string; dia: number | null;
  /** o valor inteiro, o que já foi pago dele e o que falta */
  total: number; caiu: number; falta: number;
  rec?: number; bill?: number;
  /** a posição do cartão, na fatura */
  cartao?: number;
  /** a fatura ainda recebe compras */
  aberta?: true;
  /** da fatura, o que é só previsão: ainda não foi comprado */
  previsto?: number;
  /** tem compra que ela não confirmou */
  porVir?: true;
  /** ela já tinha combinado pagar em outro mês, e a conta continua neste */
  combinou?: string;
  /** fechou só porque o preço novo já estava todo pago: com outro preço, volta a ficar em aberto (parcelaPaga.ts) */
  peloPreco?: true;
  /** "parcela 4 de 8", "toda semana", "todo ano" */
  como?: string;
}
/** O gasto previsto ("sexta vou gastar 200 no mercado") e o gasto do dia não são conta. */
const ehAvulsa = (b: MonthView["avulsas"][number]) => !b.fatura && (b.tipo === "Fixa" || b.parteDe != null || (!b.pago && !b.previsto));
function doMes(m: MonthView, d: Pick<Doc, "settings" | "recurring" | "recurringPaid">): LinhaDeConta[] {
  const cartoes = listaCartoes(d.settings), soltas = m.avulsas.filter(ehAvulsa), faturas = m.avulsas.filter((b) => b.fatura), refDaFatura = (b: Bill) => `fatura:${chaveFaturaPaga(m.key, b.cartaoId ?? "principal")}`;
  // a previsão da fatura e a fatura de verdade são uma linha só
  const daFatura = (r: MonthView["recorrentes"][number]) => { const id = r.previsaoFatura != null ? cartaoDaPrevisao(r.recurring.conta, cartoes) : null; return id ? faturas.find((b) => b.cartaoId === id) ?? (id === "*" ? faturas[0] : undefined) : undefined; };
  const recs = m.recorrentes.filter((r) => !daFatura(r)), hosts = new Set([...recs.map((r) => `rec:${r.recurring.id}:${m.key}`), ...soltas.map((b) => `bill:${b.id}`)]), pago = new Map<string, number>();
  // a parte já paga entra na conta dela. A de antes deste campo existir é achada pelo nome
  const parte = (b: Bill): string | null => (b.parteDe ? (hosts.has(b.parteDe) ? b.parteDe : null) : b.pago && b.previsto ? recs.filter((r) => mesmoNome(r.recurring.conta, b.conta)).map((r) => `rec:${r.recurring.id}:${m.key}`)[0] ?? null : null);
  const minhas = soltas.filter((b) => { const de = b.pago ? parte(b) : null; if (de) pago.set(de, r2((pago.get(de) ?? 0) + b.valor)); return !de; });
  const linha = (id: string, valor: number, paga: boolean, dia: number | null, vence?: string) => { const ja = pago.get(id) ?? 0; return { id, mes: m.key, dia: dia == null ? null : Number(noDia(m.key, dia).slice(8)), total: r2(valor + ja), caiu: r2((paga ? valor : 0) + ja), falta: paga ? 0 : valor, ...(vence ? { combinou: vence } : {}) }; };
  return [
    ...recs.map((r): LinhaDeConta => ({ ...linha(`rec:${r.recurring.id}:${m.key}`, r.valor, r.pago, r.recurring.dia, r.vence), nome: r.recurring.conta, rec: r.recurring.id, ...(r.pago && fechouPeloPreco(d, r.recurring.id, m.key) ? { peloPreco: true as const } : {}), como: r.recurring.semana != null ? "toda semana" : r.recurring.anual ? "todo ano" : r.recurring.parcelas != null ? `parcela ${r.parcela.replace("/", " de ")}` : "todo mês" })),
    ...minhas.map((b): LinhaDeConta => ({ ...linha(`bill:${b.id}`, b.valor, b.pago, b.dia, b.vence), nome: b.conta, bill: b.id })),
    ...faturas.map((b): LinhaDeConta => {
      const prev = r2(m.recorrentes.filter((r) => daFatura(r) === b && !r.pago).reduce((s, r) => s + r.valor, 0)), caiu = b.pago ? b.valor : b.pagoParcial ?? 0, fv = m.faturasExtras.find((x) => x.cartaoId === b.cartaoId) ?? m.fatura;
      return { id: refDaFatura(b), nome: b.conta, mes: m.key, dia: b.dia, total: r2(b.valor + prev), caiu, falta: r2(b.valor + prev - caiu), cartao: cartoes.findIndex((c) => c.id === (b.cartaoId ?? "principal")), ...(fv?.aberta ? { aberta: true as const } : {}), ...(prev > 0.004 ? { previsto: prev } : {}), ...(b.porVir ? { porVir: true as const } : {}), ...(b.vence ? { combinou: b.vence } : {}) };
    }),
  ];
}
const PRA_FRENTE = 13;
/** Todas as contas, dos meses montados e dos treze seguintes: o que muda "daqui em diante" aparece em cada um. */
export function linhasDasContas(d: Doc, hoje: string): LinhaDeConta[] {
  const x = structuredClone(d);
  ops.ensureMonth(x, addMonths(monthKeyOf(hoje), PRA_FRENTE));
  return computeAll(datasetOf(x), hoje).months.flatMap((m) => doMes(m, x));
}

/**
 * As contas dela, com código: as deste mês, as que ficaram para trás, as avulsas e a fatura que ainda vêm. A de todo mês vai uma vez só,
 * na do mês em que está (a de outro mês é ela com "desde").
 */
export function contasDela(d: Doc, c: Computed, hoje: string, linhas = linhasDasContas(d, hoje)): ItemDela[] {
  const atual = monthKeyOf(hoje), proximo = addMonths(atual, 1), vistos = new Set<number>(), cartoes = listaCartoes(d.settings);
  const vai = linhas.filter((l) => {
    if (l.mes < atual) return passaAdiante(l.mes, hoje) && l.falta > 0.004;
    if (l.rec == null) return l.mes === atual ? true : l.falta > 0.004 && (l.bill != null || l.mes === proximo);
    // (a previsão da fatura de um mês da frente é a fatura de lá, que ainda não tem compra)
    if (vistos.has(l.rec) || (l.mes > atual && ehContaDaFatura(l.nome, cartoes))) return false;
    vistos.add(l.rec);
    return true;
  });
  return vai.map((l): ItemDela => {
    const r = l.rec != null ? d.recurring.find((x) => x.id === l.rec) : undefined, mm = l.mes.slice(5), antiga = l.mes < atual, fixo = l.rec != null && !antiga && linhas.some((o) => o.rec === l.rec && o.mes > l.mes);
    const tipo = l.cartao != null ? "F" as const : l.rec == null ? "A" as const : antiga ? "V" as const : "C" as const, falta = l.falta > 0.004 ? l.falta : 0;
    return {
      codigo: tipo === "F" ? `F${l.cartao! + 1}${mm}` : tipo === "V" ? `V${l.rec}${mm}` : tipo === "C" ? `C${l.rec}` : `A${l.bill}`, tipo, id: l.rec ?? l.bill ?? l.id, ref: l.id, nome: nomeLimpo(l.nome), mes: l.mes, dia: l.dia, total: l.total, falta, fixo,
      ...(r?.semana != null ? { semana: true as const } : {}), ...(l.aberta ? { aberta: true as const } : {}), ...(r && (d.dividas ?? []).some((x) => contaDaParcela(d, x, l.mes)?.id === r.id) ? { divida: true as const } : {}),
      marca: JSON.stringify([l.nome, l.mes, l.dia, l.total, l.caiu, l.combinou ?? "", r ? [r.valor, r.fim ?? "", r.parcelas] : ""]),
      linha: [falta ? (l.caiu > 0.004 ? `a pagar ${numero(falta)} de ${numero(l.total)}` : `a pagar | ${numero(l.total)}`) : `paga | ${numero(l.total)}`, monthShort(l.mes), l.dia ? `dia ${l.dia}` : "sem dia", ...(l.como ? [l.como] : []), ...(l.aberta ? ["ainda não fechou"] : []), ...(antiga ? ["ficou para trás"] : []), ...(l.combinou ? [`combinou pagar ${l.combinou.slice(8)}/${l.combinou.slice(5, 7)}`] : [])].join(" | "),
    };
  });
}
/** A mesma conta em outro mês ("a de janeiro"). Sem as linhas (só conferindo a forma do plano), vale como se fosse igual. */
export function contaEm(x: ItemDela, mes: string, linhas?: LinhaDeConta[]): ItemDela {
  if (x.tipo !== "C" || mes <= (x.mes ?? "")) return x;
  const l = linhas?.find((o) => o.rec === x.id && o.mes === mes);
  if (linhas && !l) throw new Recusa(`não achei *${x.nome}* em ${mesDele(mes)}`);
  return { ...x, mes, ref: `rec:${x.id}:${mes}`, ...(l ? { dia: l.dia, total: l.total, falta: l.falta > 0.004 ? l.falta : 0 } : { falta: x.total }) };
}

// ───────── gravar ─────────

const partesDela = (d: Doc, x: ItemDela, nome: string): Bill[] => d.bills.filter((b) => b.pago && b.month === x.mes && (b.parteDe ? b.parteDe === x.ref : x.tipo !== "A" && b.previsto && b.tipo === "Fixa" && mesmoNome(b.conta, nome)));
const somaDe = (bs: Bill[]) => r2(bs.reduce((s, b) => s + b.valor, 0));

/** Quem grava uma mudança numa conta. Deixa em `n.linhas` as contas em que mexeu, com as que nasceram dela. */
export function gravarConta(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const eram = new Set(d.bills.map((b) => b.id)), undo = n.item.tipo === "F" ? gravarFatura(d, n, g) : n.item.tipo === "A" ? gravarAvulsa(d, n, g) : gravarFixa(d, n, g);
  n.linhas = [n.alvo!, ...(n.mexeu ?? []), ...d.bills.filter((b) => !eram.has(b.id)).map((b) => `bill:${b.id}`)];
  return undo;
}
const hojeOu = (n: Novo, g: Grava) => n.pagoEm ?? g.hoje;
/** A conta avulsa que nasce de uma mudança: o resto que foi para outro mês, a segunda parte. */
const novaConta = (d: Doc, de: { nome: string; cat?: string | null }, valor: number, mes: string, dia: number | null) => ops.addBill(d, { month: mes, conta: de.nome, valor, dia, tipo: "Fixa", previsto: true, ...(de.cat ? { categoria: de.cat } : {}) });
const parteJaPaga = (d: Doc, x: ItemDela, de: { nome: string; cat?: string | null }, valor: number, quando: string) => {
  const undo = ops.addBill(d, { month: x.mes!, conta: de.nome, valor, dia: parseISO(quando).d, pago: true, tipo: "Fixa", previsto: true, parteDe: x.ref, ...(de.cat ? { categoria: de.cat } : {}) });
  parteSaiu(d, undo.find((u) => u.op === "deleteBill")?.id, quando);
  return undo;
};
/** "Academia de dezembro": a que foi para outro mês diz de onde veio, e não se confunde com a de lá. */
const comOMes = (nome: string, mes: string) => (fold(nome).endsWith(` de ${fold(mesDele(mes))}`) ? nome : `${nome} de ${mesDele(mes)}`);
/** "Paguei a luz", e a deste mês ela passou para o que vem ("Luz de dezembro", ou a avulsa com o mesmo nome e o mesmo valor): é essa. */
export function adiadaDaqui(d: Doc, nome: string, valor: number | null | undefined, mes: string): Bill | null {
  const la = d.bills.filter((b) => b.month === addMonths(mes, 1) && !b.pago && !b.noCartao && b.valor > 0), dela = la.filter((b) => fold(b.conta) !== fold(nome).trim() && mesmoNome(b.conta, comOMes(nome.trim(), mes)));
  const achou = dela.length ? dela : la.filter((b) => mesmoNome(b.conta, nome) && (valor == null || Math.abs(valor - b.valor) < 0.005));
  return achou.length === 1 ? achou[0] : null;
}

function gravarFixa(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const x = n.item, r = d.recurring.find((y) => y.id === x.id)!, mes = adiante(n) ? n.desde : x.mes!, ref = `rec:${r.id}:${mes}`, cat = r.categoria ?? null;
  const undo: UndoOp[] = [...(x.divida ? [{ op: "setDividas" as const, value: structuredClone(d.dividas!), pagas: structuredClone(d.dividasPagas ?? []) }] : []), { op: "restoreRecurring", row: structuredClone(r) }];
  if (x.semana && (n.valor != null || n.partes || n.mes != null || n.dia !== undefined)) throw new Recusa(`*${x.nome}* é de toda semana, e isso eu ainda não mudo nela`);
  const partes = partesDela(d, { ...x, mes, ref }, r.conta), ja = somaDe(partes);
  const doMesDela = (v: number | null) => { const { [mes]: _era, ...outros } = r.valoresMes ?? {}; if (v == null) { if (Object.keys(outros).length) r.valoresMes = outros; else delete r.valoresMes; } else r.valoresMes = { ...outros, [mes]: v }; };
  /** A dívida de que esta conta é a parcela: a parcela nova vale nela também, e a ligação deixa de depender do nome e do valor. */
  const ligaADivida = (parcela?: number) => { d.dividas = d.dividas!.map((y) => (contaDaParcela(d, y, mes)?.id !== r.id ? y : { ...y, ...(parcela != null ? { parcela } : {}), ...(y.conta === r.id ? {} : { conta: r.id, suaConta: true as const }) })); };
  const pula = () => { r.pula = [...new Set([...(r.pula ?? []), mes])].sort(); };
  const deixaODia = (k: string) => { const chave = `rec:${r.id}:${k}`; if (chave in (d.aindaDevo ?? {})) undo.push(aindaDeve(d, chave, null)); };
  // a de toda semana guarda um pagamento por semana, e não uma parte do mês: sem saber qual deles não foi, nenhum sai
  if (x.semana && n.feito === "voltou") {
    const fechou = d.recurringPaid.some((p) => p.recurringId === r.id && p.month === mes && p.pago), quantos = partes.length + Number(fechou);
    if (quantos > 1) throw new Recusa(`*${x.nome}* tem ${quantos} pagamentos marcados em ${mesDele(mes)}, e por aqui eu ainda não tiro um só`);
    return [...undo, ...(fechou ? ops.setRecurringPaid(d, r.id, mes, false) : partes.flatMap((b) => ops.deleteBill(d, b.id)))];
  }
  if (n.valor != null && fechouPeloPreco(d, r.id, mes)) undo.push(...ops.setRecurringPaid(d, r.id, mes, false));
  if (n.feito === "voltou") {
    if (d.recurringPaid.some((p) => p.recurringId === r.id && p.month === mes && p.pago)) undo.push(...ops.setRecurringPaid(d, r.id, mes, false));
    for (const b of partes) undo.push(...ops.deleteBill(d, b.id));
    if (ja) {
      const inteira = r2(valorNoMes(r, mes) + ja);
      doMesDela(null);
      if (Math.abs(valorNoMes(r, mes) - inteira) > 0.004) doMesDela(inteira);
    }
  }
  const pago = n.feito === "voltou" ? 0 : ja;
  // a parte que ela já tinha pago fica neste mês, como paga
  const ficaAPaga = () => { if (pago) n.mexeu = partes.map((b) => `bill:${b.id}`); };
  if (n.apaga) {
    // a que já estava paga sai deste mês inteira
    if (!adiante(n) && !x.falta) {
      if (d.recurringPaid.some((p) => p.recurringId === r.id && p.month === mes && p.pago)) undo.push(...ops.setRecurringPaid(d, r.id, mes, false));
      for (const b of partes) undo.push(...ops.deleteBill(d, b.id));
    } else ficaAPaga();
    if (!adiante(n)) { pula(); return undo; }
    undo.push(...ops.encerrarFixa(d, r.id, monthKeyOf(g.hoje), addMonths(mes, -1)).slice(1));
    return undo;
  }
  if (n.nome) {
    for (const b of d.bills.filter((y) => y.pago && y.previsto && (y.parteDe ? y.parteDe.startsWith(`rec:${r.id}:`) : y.tipo === "Fixa" && mesmoNome(y.conta, r.conta)))) undo.push(...ops.updateBill(d, b.id, { conta: n.nome }));
    // (a dívida acha a parcela pelo nome: com outro, fica ligada pelo número)
    if (x.divida) ligaADivida();
    r.conta = n.nome;
  }
  if (n.valor != null) {
    if (pago && n.valor < pago - 0.004) throw new Recusa(`de *${x.nome}* já foram pagos ${money(pago)}, então o valor não pode ser ${money(n.valor)}`);
    if (adiante(n)) {
      if (x.divida) ligaADivida(n.valor);
      // o que ela já pagou adiantado, e o que já estava combinado para um mês da frente, não segue o valor novo: um fica, o outro sai
      const pagos = d.recurringPaid.filter((p) => p.recurringId === r.id && p.pago && p.month >= mes).map((p) => [p.month, valorNoMes(r, p.month)] as const);
      ops.mudarValorFixa(d, r.id, n.valor, mes);
      // (o dia mudou só de janeiro em diante: até lá, a conta é lida do jeito de antes, e o valor novo também vale nela)
      if (r.jeitosAntes?.some((y) => y.ate >= mes)) r.jeitosAntes = r.jeitosAntes.flatMap((y, _k, todos) => (y.ate < mes ? [y] : [...(monthKeyOf(y.inicio) < mes && !todos.some((z) => z.ate === addMonths(mes, -1)) ? [{ ...y, ate: addMonths(mes, -1) }] : []), { ...y, valor: n.valor!, valoresAntes: undefined }]));
      const ficam = Object.entries(r.valoresMes ?? {}).filter(([k]) => k < mes);
      r.valoresMes = Object.fromEntries([...ficam, ...pagos.map(([k, v]) => [k, v] as const)]);
      if (pago) r.valoresMes[mes] = r2(n.valor - pago);
      if (!Object.keys(r.valoresMes).length) delete r.valoresMes;
    } else {
      doMesDela(null);
      // (com uma parte paga, o mês guarda sempre o que falta, mesmo quando dá o valor de sempre: é assim que o app acha as partes)
      if (pago || Math.abs(valorNoMes(r, mes) - n.valor) > 0.004) doMesDela(r2(n.valor - pago));
      // já paga em partes: desmarcada depois, falta o valor novo menos as partes (parcelaPaga.ts)
      const p = d.recurringPaid.find((y) => y.recurringId === r.id && y.month === mes && y.pago && y.cheia != null);
      if (p) { undo.push({ op: "setRecurringPaid", recurringId: r.id, month: mes, pago: true, em: p.paidAt, ...(p.soubeEm ? { soubeEm: p.soubeEm } : {}), cheia: p.cheia }); p.cheia = n.valor; }
    }
  }
  const sair = (valor: number, para: { mes: string; dia: number | null }) => {
    if (x.divida) throw new Recusa(`*${x.nome}* é a parcela de uma dívida, e essa eu ainda não passo para outro mês`);
    undo.push(...novaConta(d, { nome: comOMes(r.conta, mes), cat }, valor, para.mes, para.dia ?? x.dia));
  };
  const porDia = (dia: number) => { if (dia === comoEra(r, mes).dia) deixaODia(mes); else undo.push(aindaDeve(d, ref, noDia(mes, dia))); };
  const saiDaqui = () => { pula(); deixaODia(mes); ficaAPaga(); };
  if (n.mes != null && n.mes !== mes) { sair(valorNoMes(r, mes), { mes: n.mes, dia: n.dia ?? null }); saiDaqui(); }
  else if (n.dia != null && !adiante(n)) porDia(n.dia);
  else if (n.dia != null) {
    // até o mês passado, o dia era outro
    const ate = addMonths(mes, -1), { valor, inicio, parcelas, tipo, dia, semana, anual, valoresAntes } = comoEra(r, ate);
    if (monthKeyOf(inicio) <= ate) r.jeitosAntes = [...(r.jeitosAntes ?? []).filter((y) => y.ate < ate), { ate, valor, inicio, parcelas, tipo, dia, semana, anual, valoresAntes }];
    r.dia = n.dia;
    for (const k of Object.keys(d.aindaDevo ?? {})) if (k.startsWith(`rec:${r.id}:`) && k.slice(-7) >= mes) deixaODia(k.slice(-7));
  }
  const paga = () => undo.push(...g.marcar(d, ref, n.pagoEm ?? null, () => ops.setRecurringPaid(d, r.id, mes, true)));
  if (n.feito === "caiu") paga();
  if (n.partes) {
    const caiu = r2(n.partes.filter((p) => p.caiu).reduce((s, p) => s + p.valor, 0)), vem = n.partes.filter((p) => !p.caiu), aqui = vem.filter((p) => (p.mes ?? mes) === mes), fora = vem.filter((p) => !aqui.includes(p));
    if (x.divida && vem.length > 1) throw new Recusa(`*${x.nome}* é a parcela de uma dívida, e essa eu ainda não divido`);
    fora.forEach((p, k) => { sair(p.valor, { mes: p.mes!, dia: p.dia ?? null }); if (fora.length > 1) { const b = d.bills[d.bills.length - 1]; b.conta = `${b.conta} (${k + 1} de ${fora.length})`; } });
    const [primeira, ...outras] = aqui;
    if (primeira) {
      if (caiu) { const parte = parteJaPaga(d, { ...x, mes, ref }, { nome: r.conta, cat }, caiu, hojeOu(n, g)); undo.push(...parte); partePaga(d, r.id, mes, caiu, parte.find((u) => u.op === "deleteBill")?.id); }
      doMesDela(primeira.valor);
      if (primeira.dia != null) porDia(primeira.dia);
      outras.forEach((p, k) => undo.push(...novaConta(d, { nome: `${r.conta} (${k + 2} de ${aqui.length})`, cat }, p.valor, mes, p.dia ?? x.dia)));
    } else if (caiu) { doMesDela(caiu); paga(); } else saiDaqui();
  }
  return undo;
}

function gravarAvulsa(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const x = n.item, b = () => d.bills.find((y) => y.id === x.id)!, undo: UndoOp[] = [], muda = (patch: Partial<Bill>) => { undo.push(...ops.updateBill(d, b().id, patch)); };
  const partes = partesDela(d, x, b().conta), ja = somaDe(partes), nome = n.nome ?? b().conta, cat = b().categoria ?? null;
  const deixaODia = () => { if (x.ref! in (d.aindaDevo ?? {})) undo.push(aindaDeve(d, x.ref!, null)); };
  if (n.feito === "voltou") {
    for (const p of partes) undo.push(...ops.deleteBill(d, p.id));
    muda({ pago: false, valor: r2(b().valor + ja) });
  }
  const pago = n.feito === "voltou" ? 0 : ja;
  const ficaAPaga = () => { if (pago) n.mexeu = partes.map((p) => `bill:${p.id}`); };
  if (n.apaga) { if (x.falta) ficaAPaga(); else for (const p of partes) undo.push(...ops.deleteBill(d, p.id)); return [...undo, ...ops.deleteBill(d, b().id)]; }
  if (n.nome) { muda({ conta: n.nome }); for (const p of partes) if (pago) undo.push(...ops.updateBill(d, p.id, { conta: n.nome })); }
  if (n.valor != null) muda({ valor: r2(n.valor - pago) });
  const para = (mes: string, dia: number | null) => {
    const outra = mes !== b().month && d.bills.some((y) => y.id !== x.id && y.month === mes && mesmoNome(y.conta, b().conta));
    if (mes !== b().month) ficaAPaga();
    muda({ month: mes, dia, ...(outra ? { conta: comOMes(b().conta, x.mes!) } : {}) });
    deixaODia();
  };
  if (n.mes != null || n.dia !== undefined) para(n.mes ?? b().month, n.dia === undefined ? b().dia : n.dia);
  // já estava separada do livre: paga, não entra no gasto do dia
  if (n.feito === "caiu") undo.push(...g.marcar(d, x.ref!, n.pagoEm ?? null, () => ops.updateBill(d, b().id, { pago: true, ...(b().tipo === "Fixa" ? {} : { tipo: "Fixa" as const, previsto: true }) })));
  if (n.partes) {
    const caiu = r2(n.partes.filter((p) => p.caiu).reduce((s, p) => s + p.valor, 0)), [primeira, ...outras] = n.partes.filter((p) => !p.caiu), varias = outras.length > 0;
    if (caiu) undo.push(...parteJaPaga(d, x, { nome, cat }, caiu, hojeOu(n, g)));
    muda({ valor: primeira.valor, ...(varias ? { conta: `${nome} (1 de ${outras.length + 1})` } : {}) });
    if (primeira.mes) para(primeira.mes, primeira.dia ?? b().dia);
    outras.forEach((p, k) => undo.push(...novaConta(d, { nome: `${nome} (${k + 2} de ${outras.length + 1})`, cat }, p.valor, p.mes ?? x.mes!, p.mes ? p.dia ?? null : x.dia)));
  }
  return undo;
}

/** A fatura é feita das compras: dela só se diz o que foi pago, o dia, e o que passa para outro mês. */
function gravarFatura(d: Doc, n: Novo, g: Grava): UndoOp[] {
  const x = n.item, chave = x.ref!.slice("fatura:".length), undo: UndoOp[] = [], era = d.faturasParciais?.[chave] ?? 0, l = linhasDasContas(d, g.hoje).find((y) => y.id === x.ref)!;
  if (l.porVir && (n.feito || n.partes || n.mes != null)) throw new Recusa(`na *${x.nome}* de ${mesDele(x.mes!)} tem compra que você ainda não confirmou. Me diz se ela foi feita, e depois eu mudo a fatura`);
  const adianta = (valor: number) => undo.push(...ops.setFaturaParcial(d, chave, r2(era + valor)));
  /** O que passa para outro mês sai desta (o banco ainda não sabe) e vira uma conta de lá. */
  const passa = (valor: number, mes: string, dia: number | null) => {
    if (l.aberta) throw new Recusa(`a *${x.nome}* de ${mesDele(x.mes!)} ainda não fechou, então eu ainda não passo o que falta para outro mês. Se você já pagou uma parte, me diz quanto`);
    // só o que não está anotado compra por compra dá para tirar dela: uma compra que ela fez não some
    const cartao = chave.includes(":") ? chave.slice(8) : "principal", outras = d.bills.find((b) => b.noCartao && b.ajusteFatura === x.mes && cartaoDaCompra(b, listaCartoes(d.settings)) === cartao && b.valor >= valor - 0.004);
    if (!outras) throw new Recusa(`as compras da *${x.nome}* estão anotadas uma a uma, e assim eu ainda não passo o que falta para outro mês. Dá para marcar só uma parte: me diz quanto você paga dela agora, e o resto continua em aberto. No banco ela continua vencendo dia ${x.dia ?? "de sempre"}, e o que ficar sem pagar lá tem juros`);
    n.mexeu = [`bill:${outras.id}`];
    undo.push(...(outras.valor - valor > 0.004 ? ops.updateBill(d, outras.id, { valor: r2(outras.valor - valor) }) : ops.deleteBill(d, outras.id)));
    undo.push(...novaConta(d, { nome: comOMes(x.nome, x.mes!), cat: "Fatura do cartão" }, valor, mes, dia ?? x.dia));
  };
  if (n.feito === "voltou") { if (d.faturasPagas?.[chave]) undo.push(...ops.setFaturaPaga(d, chave, false)); if (era) undo.push(...ops.setFaturaParcial(d, chave, 0)); }
  if (n.mes != null && n.mes !== x.mes) { passa(x.falta, n.mes, n.dia ?? null); undo.push(...ops.setFaturaPaga(d, chave, true)); }
  else if (n.dia != null) undo.push(aindaDeve(d, x.ref!, noDia(x.mes!, n.dia)));
  if (n.feito === "caiu") {
    // antes de fechar, é adiantamento: a compra nova volta a ficar a pagar
    if (l.aberta) adianta(n.valor != null ? r2(n.valor - era) : x.falta);
    else undo.push(...g.marcar(d, x.ref!, n.pagoEm ?? null, () => ops.setFaturaPaga(d, chave, true)));
  }
  if (n.partes) {
    const caiu = r2(n.partes.filter((p) => p.caiu).reduce((s, p) => s + p.valor, 0)), vem = n.partes.filter((p) => !p.caiu);
    if (vem.length !== 1) throw new Recusa(`em mais de duas partes eu ainda não divido a *${x.nome}*`);
    if (caiu) adianta(caiu);
    if (vem[0].mes && vem[0].mes !== x.mes) { passa(vem[0].valor, vem[0].mes, vem[0].dia ?? null); undo.push(...ops.setFaturaPaga(d, chave, true)); }
    else if (vem[0].dia != null) undo.push(aindaDeve(d, x.ref!, noDia(x.mes!, vem[0].dia)));
  }
  return undo;
}

// ───────── conferir ─────────

const TABELAS_DA_CONTA = ["recurring", "recurringPaid", "bills", "aindaDevo", "faturasPagas", "faturasParciais", "dividas", "dividasPagas", "saldos"];
/** O que não é conta não muda; estas tabelas são conferidas linha por linha, em `conferirContas`. */
export const tabelasDasContas = (novos: Novo[], contas: (n: Novo) => boolean): string[] => (novos.some(contas) ? TABELAS_DA_CONTA : []);
/** O mesmo dado, sem o que a gravação deixa para trás sem mudar nada (a marca "não paga", a lista vazia, a hora do pagamento). */
export function semRastro(d: Doc): Doc {
  const vazio = (v: unknown) => (v && Object.keys(v as object).length ? v : undefined), porId = <T extends { id: number | string }>(l: T[]) => [...l].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
  return { ...d, recurring: porId(d.recurring), bills: porId(d.bills), recurringPaid: d.recurringPaid.filter((p) => p.pago).map(({ recurringId, month, pago, valor, cheia }) => ({ recurringId, month, pago, valor, cheia })).sort((a, b) => a.recurringId - b.recurringId || a.month.localeCompare(b.month)),
    aindaDevo: vazio(d.aindaDevo), faturasPagas: vazio(d.faturasPagas), faturasParciais: vazio(d.faturasParciais), dividasPagas: vazio(d.dividasPagas) } as Doc;
}
/** O que há nestas tabelas que não é das contas que ela pediu para mudar. (O "ainda não caiu" de um ganho, na mesma tabela, quem confere é mudancas.ts) */
function dosOutros(d: Doc, novos: Novo[]): string {
  const x = semRastro(d), recs = new Set(novos.filter((n) => n.item.tipo === "C" || n.item.tipo === "V").map((n) => n.item.id)), refs = new Set(novos.flatMap((n) => [n.item.ref!, ...(n.linhas ?? []).map(String)])), dela = (ref: string) => refs.has(ref) || recs.has(Number(ref.match(/^rec:(\d+):/)?.[1])), chave = (k: string) => refs.has(`fatura:${k}`);
  const menos = (o: Record<string, unknown> | undefined, sai: (k: string) => boolean) => Object.entries(o ?? {}).filter(([k]) => !sai(k)).sort(([a], [b]) => (a < b ? -1 : 1)), dividas = novos.some((n) => n.item.divida);
  return JSON.stringify([
    x.recurring.filter((r) => !recs.has(r.id)), x.recurringPaid.filter((p) => !recs.has(p.recurringId)),
    x.bills.filter((b) => !refs.has(`bill:${b.id}`) && !(b.parteDe && dela(b.parteDe)) && !(b.pago && b.previsto && b.tipo === "Fixa" && novos.some((n) => mesmoNome(b.conta, n.item.nome) || mesmoNome(b.conta, n.nome ?? "")))),
    menos(x.aindaDevo, (k) => k.startsWith("inc:") || dela(k)), menos(x.faturasPagas, chave), menos(x.faturasParciais, chave), dividas ? [] : [x.dividas ?? [], x.dividasPagas ?? []], x.saldos,
  ]);
}
/** O que ela pagou era o que faltava da dívida: ela acaba, e as parcelas dos meses seguintes saem junto. */
export const dividaAcabou = (base: Doc, feita: Doc, n: Novo) => Boolean(n.item.divida) && n.feito === "caiu" && !adiante(n) && (base.dividas ?? []).some((x) => x.saldo > 0.004 && contaDaParcela(base, x, n.item.mes!)?.id === n.item.id && !(feita.dividas ?? []).some((y) => y.id === x.id && y.saldo > 0.004));
/** As parcelas que saem com ela. */
export const saemComElas = (base: Doc, feita: Doc, novos: Novo[], hoje: string) => { const acabam = novos.filter((n) => dividaAcabou(base, feita, n)), b = acabam.length ? linhasDasContas(feita, hoje) : []; return acabam.length ? linhasDasContas(base, hoje).filter((l) => acabam.some((n) => l.rec === n.item.id && l.mes > n.item.mes!) && !b.some((y) => y.id === l.id)) : []; };
/**
 * As conferências 4 e 5, das contas: as que ela não pediu ficam idênticas, em todos os meses; e, em cada mês, o que sai e o que falta
 * pagar muda exatamente o que ela pediu, feita a conta de novo daqui. Volta o que não bateu, ou null.
 */
export function conferirContas(base: Doc, feita: Doc, novos: Novo[], hoje: string): string | null {
  if (!novos.length) return null;
  if (dosOutros(base, novos) !== dosOutros(feita, novos)) return "mudou uma conta que ela não pediu";
  const a = linhasDasContas(base, hoje), b = linhasDasContas(feita, hoje), cara = (l: LinhaDeConta) => JSON.stringify([l.nome, l.mes, l.dia, l.total, l.caiu, l.falta, l.combinou ?? ""]);
  const dela = (n: Novo, l: LinhaDeConta) => l.id === n.item.ref || (l.rec != null && n.item.tipo !== "A" && l.rec === n.item.id && (Boolean(n.nome) || (adiante(n) && l.mes >= n.desde)));
  const saem = new Set(saemComElas(base, feita, novos, hoje).map((l) => l.id));
  for (const l of a) if (!saem.has(l.id) && !novos.some((n) => dela(n, l))) { const z = b.find((y) => y.id === l.id); if (!z || cara(z) !== cara(l)) return `mudou uma linha que ela não pediu (${l.id})`; }
  const novas = b.filter((l) => !a.some((y) => y.id === l.id)), nascem = new Set(novos.flatMap((n) => (n.linhas ?? []).map(String)));
  if (novas.some((l) => !nascem.has(l.id) && !novos.some((n) => dela(n, l)))) return "nasceu uma conta a mais";
  // por mês: o que sai ao todo, e o que ainda falta pagar
  const dif = new Map<string, [number, number]>(), soma = (mes: string, total: number, falta: number) => { const v = dif.get(mes) ?? [0, 0]; dif.set(mes, [v[0] + total, v[1] + falta]); };
  for (const l of b) soma(l.mes, -l.total, -l.falta);
  for (const l of a) soma(l.mes, l.total, l.falta);
  const daqui = novos.filter(adiante).sort((x, y) => x.desde.localeCompare(y.desde)), vezes = novos.filter((n) => !adiante(n));
  if (vezes.some((n) => !a.some((l) => l.id === n.item.ref))) return "a conta não está mais lá";
  for (const l of a) {
    if (saem.has(l.id)) { soma(l.mes, -l.total, -l.falta); continue; }
    // o que vale dali em diante, até a mudança seguinte; por cima, o que ela disse só deste mês. A que já foi paga não segue
    const vale = l.falta > 0.004 || l.peloPreco ? daqui.filter((n) => n.item.id === l.rec && l.mes >= n.desde) : [], novo = vale.filter((n) => n.valor != null).pop()?.valor, so = vezes.filter((n) => n.item.ref === l.id), n = so[0];
    if (so.length > 1) return "duas mudanças na mesma conta";
    if (!n) { const v = vale.some((x) => x.apaga) ? -l.falta : novo != null ? r2(novo - l.total) : 0; soma(l.mes, v, v); continue; }
    if (n.apaga) { soma(l.mes, l.falta > 0.004 ? -l.falta : -l.total, -l.falta); continue; }
    // (a que já estava paga, e só mudou de valor, continua paga)
    if (l.falta <= 0.004 && !n.feito && !n.partes && n.mes == null) { const v = r2((n.valor ?? l.total) - l.total); soma(l.mes, v, l.peloPreco ? v : 0); continue; }
    const total = n.valor ?? novo ?? l.total, tinha = n.feito === "voltou" ? 0 : l.caiu, agora = n.feito === "caiu" ? r2(total - tinha) : r2((n.partes ?? []).filter((p) => p.caiu).reduce((s, p) => s + p.valor, 0)), resta = r2(total - tinha - agora);
    soma(l.mes, r2(tinha + agora - l.total), -l.falta);
    if (n.partes) for (const p of n.partes.filter((y) => !y.caiu)) soma(p.mes ?? l.mes, p.valor, p.valor);
    else soma(n.mes ?? l.mes, resta, resta);
  }
  const errado = [...dif].find(([, [t, f]]) => Math.abs(t) > 0.009 || Math.abs(f) > 0.009);
  return errado ? `a soma das contas de ${errado[0]} não bate (${errado[1].map((v) => money(r2(v))).join(", ")})` : null;
}
