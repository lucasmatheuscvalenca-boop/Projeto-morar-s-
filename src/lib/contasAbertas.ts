// As contas ainda não pagas, com a data em que vencem. Inclui as do começo do mês que vem quando a data
// pedida já passa da virada (o aluguel do dia 1 é avisado nos dias 29, 30 e 31, não só no dia 1).
import { addMonths, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import { computeAll, type Computed, type Dataset, type MonthView } from "./finance";
import { aindaGuardado } from "./dinheiroComDono";
import { money } from "./money";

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
  /** na fatura, o que ela ia comprar no cartão e ainda não confirmou: o banco pode não cobrar, e fica fora do valor */
  aConfirmar?: { nome: string; valor: number }[];
  /** a fatura só tem isso: aí o valor é o total */
  soAConfirmar?: true;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const juntar = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** O valor da fatura no aviso é o que ela já comprou. O que ela ia comprar e não confirmou vai à parte, com o nome. */
function daFatura(m: MonthView, b: MonthView["avulsas"][number], falta: number): Pick<ContaAberta, "valor" | "aConfirmar" | "soAConfirmar"> {
  if (!b.fatura || !b.porVir) return { valor: falta };
  const f = m.faturasExtras.find((x) => x.cartaoId === b.cartaoId) ?? m.fatura, resto = r2(falta - b.porVir);
  const aConfirmar = (f?.itens ?? []).filter((i) => i.aindaVem).map((i) => ({ nome: i.conta, valor: i.valor }));
  return resto > 0.004 ? { valor: resto, aConfirmar } : { valor: falta, aConfirmar, soAConfirmar: true };
}

/** " Fora da fatura: Tênis (R$ 200,00), que você ainda não confirmou.", logo depois do valor dela. Sem nada assim, vazio. */
export function foraDaFatura(contas: Pick<ContaAberta, "aConfirmar" | "soAConfirmar">[]): string {
  const frase = (so: boolean) => {
    const xs = contas.filter((a) => a.aConfirmar?.length && Boolean(a.soAConfirmar) === so).flatMap((a) => a.aConfirmar!).map((x) => `${x.nome} (${money(x.valor)})`);
    return xs.length ? ` ${so ? "Na fatura só falta" : "Fora da fatura"}: ${juntar(xs)}, que você ainda não confirmou.` : "";
  };
  return frase(false) + frase(true);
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
      nome: b.conta, ...daFatura(m, b, b.pagoParcial ? r2(b.valor - b.pagoParcial) : b.valor), dia: b.dia ?? null, data: data(b.dia),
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
 * O gasto previsto que não aconteceu não entra (não é conta vencida). Da mais antiga para a mais nova.
 */
export function vencidasDoMesPassado(c: Computed, hoje: string): ContaAberta[] {
  if (parseISO(hoje).d > DIAS_DO_MES_PASSADO) return [];
  const key = addMonths(monthKeyOf(hoje), -1);
  const m = c.months.find((v) => v.key === key);
  if (!m) return [];
  return porData(contasAbertasDoMes(m, true).filter((a) => a.data != null && a.data < hoje && !a.previsto));
}

/** O que ainda sai da conta do banco: o que a meta da conta paga está guardado, e só sai de lá quando ela paga. Da mais antiga para a mais nova. */
export function saiDaConta(m: MonthView): ContaAberta[] {
  const daMeta = new Map(m.avulsas.map((b) => [`b${b.id}:${m.key}`, aindaGuardado(b)]));
  return porData(contasAbertasDoMes(m, true).filter((a) => !a.previsto).map((a) => ({ ...a, valor: r2(a.valor - (daMeta.get(a.id) ?? 0)) })).filter((a) => a.valor > 0.004));
}
const porData = (contas: ContaAberta[]) => contas.sort((a, b) => (a.data ?? "9").localeCompare(b.data ?? "9"));
