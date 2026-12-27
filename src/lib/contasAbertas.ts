// As contas ainda não pagas, com a data em que vencem. Inclui as do começo do mês que vem quando a data
// pedida já passa da virada (o aluguel do dia 1 é avisado nos dias 29, 30 e 31, não só no dia 1).
import { addMonths, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import { computeAll, type Computed, type Dataset, type MonthView } from "./finance";

export interface ContaAberta {
  /** único entre os meses (vira parte da chave do aviso) */
  id: string;
  /** o que os botões "Paguei" e "Amanhã" do aviso mexem */
  ref: string;
  nome: string;
  valor: number;
  dia: number | null;
  /** AAAA-MM-DD do vencimento (dia 31 em mês de 30 vira 30) */
  data: string | null;
  /** gasto previsto ("quarta vou gastar 200 no mercado"): o aviso fala "previsto para hoje", não "vence" */
  previsto?: boolean;
  /** o previsto vai ser no cartão: está na fatura, e não separado do livre deste mês */
  noCartao?: true;
  /** boleto: a linha digitável (o aviso leva para a página de copiar o código) */
  codigo?: string;
}

export function contasAbertasDoMes(m: MonthView, outroMes = false): ContaAberta[] {
  const { y, m: mo } = parseISO(`${m.key}-01`);
  const ultimo = daysInMonth(y, mo);
  const data = (dia: number | null | undefined) => (dia == null ? null : isoDate(y, mo, Math.min(dia, ultimo)));
  const suf = outroMes ? `:${m.key}` : "";
  return [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({
      id: `r${r.recurring.id}${suf}`, ref: `rec:${r.recurring.id}:${m.key}`, nome: r.recurring.conta, valor: r.valor, dia: r.recurring.dia ?? null, data: data(r.recurring.dia),
    })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({
      id: `b${b.id}${suf}`,
      ref: b.fatura ? `fatura:${m.key}${b.cartaoId && b.cartaoId !== "principal" ? `:${b.cartaoId}` : ""}` : `bill:${b.id}`,
      nome: b.conta, valor: b.pagoParcial ? Math.round((b.valor - b.pagoParcial) * 100) / 100 : b.valor, dia: b.dia ?? null, data: data(b.dia),
      ...(b.previsto && b.tipo === "Variável" ? { previsto: true } : {}),
      ...(b.codigo ? { codigo: b.codigo } : {}),
    })),
    ...(m.previstosNoCartao ?? []).map((b) => ({ id: `b${b.id}${suf}`, ref: `bill:${b.id}`, nome: b.conta, valor: b.valor, dia: b.dia ?? null, data: data(b.dia), previsto: true, noCartao: true as const })),
  ];
}

/**
 * As contas do mês que vem que vencem até `ate` (só quando `ate` já é do mês que vem).
 * Se o mês que vem ainda não foi montado, calcula como ele vai ficar (contas fixas, parcelas e fatura).
 */
export function contasDoProximoMes(c: Computed, ds: Dataset | null | undefined, hoje: string, ate: string): ContaAberta[] {
  const key = addMonths(monthKeyOf(hoje), 1);
  if (ate < `${key}-01`) return [];
  let m = c.months.find((v) => v.key === key);
  if (!m && ds) m = computeAll({ ...ds, months: [...ds.months, { key, guardado: null }] }, hoje).months.find((v) => v.key === key);
  if (!m) return [];
  return contasAbertasDoMes(m, true).filter((a) => a.data != null && a.data <= ate);
}

/** Até que dia do mês novo as contas do mês passado sem pagar continuam aparecendo: a primeira semana. */
export const DIAS_DO_MES_PASSADO = 7;

/**
 * As contas do mês passado que venceram e continuam sem pagar (a luz do dia 28 que ficou para trás): seguem no
 * ícone, na Agenda e nos avisos na primeira semana do mês novo. Antes, no dia 1 elas sumiam de tudo. Depois da
 * primeira semana saem (a conta de um mês atrás que ninguém marcou quase sempre já foi paga e só faria barulho).
 * O gasto previsto que não aconteceu não entra (não é conta vencida).
 */
export function vencidasDoMesPassado(c: Computed, hoje: string): ContaAberta[] {
  if (parseISO(hoje).d > DIAS_DO_MES_PASSADO) return [];
  const key = addMonths(monthKeyOf(hoje), -1);
  const m = c.months.find((v) => v.key === key);
  if (!m) return [];
  return contasAbertasDoMes(m, true).filter((a) => a.data != null && a.data < hoje && !a.previsto);
}
