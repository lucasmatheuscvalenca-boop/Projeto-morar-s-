// As contas que a Agenda mostra. A tela (app/agenda) e a conversa ("o que tenho dia 8?", "o que vence nos próximos dias?")
// leem daqui: antes a conversa só via os compromissos, e a conta que a tela mostrava não existia para ela.
import { addMonths, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import { datasNoMes, DIAS_SEMANA, quedasDaSemana, type Computed, type Dataset, type MonthView } from "./finance";
import { money } from "./money";
import { mesCalculado } from "./perguntas";

export interface ContaNaAgenda {
  chave: string;
  nome: string;
  cat: string;
  valor: number;
  data: string | null;
  mes: string;
  sub?: string;
  /** gasto previsto: "previsto para quarta", não "vence quarta" */
  previsto?: boolean;
  /** o previsto que vai ser no cartão: já está no valor da fatura, então aparece no dia, mas não soma no que há para pagar */
  noCartao?: true;
  form: { tipo: "rec"; id: number } | { tipo: "bill"; id: number } | { tipo: "fatura"; cartao: string };
}

/** O dia no mês (o 31, num mês de 30, é o 30). Sem dia, null. */
export function dataNoMes(key: string, dia: number | null | undefined): string | null {
  const { y, m } = parseISO(key);
  return dia == null ? null : isoDate(y, m, Math.min(dia, daysInMonth(y, m)));
}

/** O que falta pagar no mês: as contas que voltam (a semanal, uma vez por dia em que cai), as avulsas, as faturas e o previsto (o do cartão vem marcado). */
export function contasNaAgenda(m: MonthView, /** o mês já acabou: a de toda semana é uma linha só, com o que ficou */ acabou = false): ContaNaAgenda[] {
  const key = m.key, itens: ContaNaAgenda[] = [];
  for (const r of m.recorrentes.filter((x) => !x.pago && x.recurring.semana != null))
    if (acabou) itens.push({ chave: `r${r.recurring.id}:${key}`, nome: r.recurring.conta, cat: r.cat, valor: r.valor, data: datasNoMes(r.recurring.semana as number, key, r.recurring.inicio).at(-1) ?? null, mes: key, sub: `toda ${DIAS_SEMANA[r.recurring.semana as number]}`, form: { tipo: "rec", id: r.recurring.id } });
    else for (const { data, valor } of r.jaSaiu ? quedasDaSemana(r, key) : datasNoMes(r.recurring.semana as number, key, r.recurring.inicio).map((data) => ({ data, valor: r.recurring.valor })))
      itens.push({ chave: `r${r.recurring.id}:${data}`, nome: r.recurring.conta, cat: r.cat, valor, data, mes: key, sub: `toda ${DIAS_SEMANA[r.recurring.semana as number]}`, form: { tipo: "rec", id: r.recurring.id } });
  for (const r of m.recorrentes.filter((x) => !x.pago && x.recurring.semana == null))
    itens.push({ chave: `r${r.recurring.id}:${key}`, nome: r.recurring.conta, cat: r.cat, valor: r.valor, data: r.vence ?? dataNoMes(key, r.recurring.dia), mes: key, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : undefined, form: { tipo: "rec", id: r.recurring.id } });
  for (const b of m.avulsas.filter((x) => !x.pago))
    itens.push({
      chave: b.fatura ? `f:${key}:${b.cartaoId ?? "principal"}` : `b${b.id}`, nome: b.conta, cat: b.cat, valor: b.pagoParcial ? b.valor - b.pagoParcial : b.valor, data: b.vence ?? dataNoMes(key, b.dia), mes: key,
      sub: b.fatura && m.fatura ? `${m.fatura.itens.length} compras${b.pagoParcial ? ` · ${money(b.pagoParcial)} já pago` : ""}` : undefined,
      ...(b.previsto && b.tipo === "Variável" ? { previsto: true } : {}),
      form: b.fatura ? { tipo: "fatura", cartao: b.cartaoId ?? "principal" } : { tipo: "bill", id: b.id },
    });
  // "sexta vou comprar um tênis de 200 no cartão": aparece no dia da compra; quem se paga é a fatura (finance.ts: previstosNoCartao)
  for (const b of m.previstosNoCartao ?? [])
    itens.push({ chave: `b${b.id}`, nome: b.conta, cat: b.cat, valor: b.valor, data: dataNoMes(key, b.dia), mes: key, sub: "no cartão", previsto: true, noCartao: true, form: { tipo: "bill", id: b.id } });
  return itens;
}

/**
 * O que vem pela frente, com o dia, em ordem: deste mês, do que vem (calculado, se ainda não foi aberto) e dos que ela já tem
 * no app. `dia`: também o mês desse dia.
 */
export function contasPelaFrente(c: Computed, ds: Dataset, hoje: string, dia?: string | null): (ContaNaAgenda & { data: string })[] {
  const atual = monthKeyOf(hoje);
  const meses = new Set([atual, addMonths(atual, 1), ...c.months.map((m) => m.key), ...(dia ? [monthKeyOf(dia)] : [])]);
  return [...meses].filter((k) => k >= atual).flatMap((k) => { const m = mesCalculado(c, ds, k, hoje); return m ? contasNaAgenda(m) : []; })
    .filter((x): x is ContaNaAgenda & { data: string } => x.data != null && x.data >= hoje)
    .sort((a, b) => a.data.localeCompare(b.data));
}
