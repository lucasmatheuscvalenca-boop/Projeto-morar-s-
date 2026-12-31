// Tela "Contas fixas": o que sai todo mês, as parcelas que acabam e como ficam os próximos 12 meses.
// Só organiza o que já está cadastrado (não muda nenhuma conta do mês).
import { addMonths, daysInMonth, isoDate, monthDiff, monthKeyOf, parseISO } from "./dates";
import { comoEra, contaNoMes, valorNoMes, vezesNoMes, type Recurring, type RecurringPaid } from "./finance";
import { r2 } from "./money";

type R = Pick<Recurring, "id" | "conta" | "valor" | "inicio" | "parcelas" | "dia" | "semana" | "fim" | "valoresAntes" | "valoresMes" | "inteira" | "anual" | "jeitosAntes" | "pula">;

/** Quanto a conta leva num mês (0 se não vale naquele mês). A de toda semana soma as vezes em que cai. */
export function valorDaContaNoMes(r: R, key: string): number {
  if (!r.conta || !contaNoMes(r, key)) return 0;
  // paga em partes, a conta continua sendo a inteira, e não só o que falta
  if (r.inteira?.[key] != null) return r.inteira[key];
  const v = valorNoMes(r, key), { semana, inicio } = comoEra(r, key);
  return semana != null ? r2(v * vezesNoMes(semana, key, inicio)) : v;
}

/** O último mês em que a conta vale (parcelas e/ou o mês em que foi tirada); null = não tem fim. */
export function ultimoMes(r: Pick<Recurring, "inicio" | "parcelas" | "fim">): string | null {
  const porParcela = r.parcelas != null ? addMonths(r.inicio.slice(0, 7), r.parcelas - 1) : null;
  if (porParcela && r.fim) return porParcela < r.fim ? porParcela : r.fim;
  return porParcela ?? r.fim ?? null;
}

export interface LinhaConta<T extends R = R> {
  r: T;
  /** em que parcela está neste mês (1 = a primeira); menor que 1 = ainda não começou */
  k: number;
  estado: "ativa" | "futura" | "acabou";
  /** parcela (tem número de parcelas), conta de todo mês ou conta de uma vez por ano */
  grupo: "parcela" | "todoMes" | "anual";
  /** o último mês em que vale, se tem fim */
  fim: string | null;
  /** quanto leva neste mês */
  noMes: number;
}

/** Cada conta cadastrada, com a situação dela no mês de hoje. Na ordem do dia de vencimento (sem dia fica no fim). */
export function linhasDasContas<T extends R>(recurring: T[], mesHoje: string): LinhaConta<T>[] {
  return recurring
    .filter((r) => r.conta && r.inicio)
    .map((r) => {
      const k = monthDiff(r.inicio.slice(0, 7), mesHoje) + 1;
      const fim = ultimoMes(r);
      const estado: LinhaConta["estado"] = r.anual ? (fim && fim < mesHoje ? "acabou" : "ativa") : k < 1 ? "futura" : fim && fim < mesHoje ? "acabou" : "ativa";
      const grupo = r.anual ? ("anual" as const) : r.parcelas != null ? ("parcela" as const) : ("todoMes" as const);
      return { r, k, estado, grupo, fim, noMes: valorDaContaNoMes(r, mesHoje) };
    })
    .sort((a, b) => (a.r.dia ?? 99) - (b.r.dia ?? 99) || a.r.id - b.r.id);
}

/** A próxima vez (AAAA-MM, a partir de `mesHoje`) em que a conta de uma vez por ano cai; null se já acabou. */
export function proximaVezNoAno(r: Pick<Recurring, "inicio" | "fim">, mesHoje: string): string | null {
  const ini = r.inicio.slice(0, 7);
  const diff = monthDiff(ini, mesHoje);
  const k = diff <= 0 ? ini : addMonths(ini, Math.ceil(diff / 12) * 12);
  return r.fim && r.fim < k ? null : k;
}

export interface ContaDoAno<T extends R = R> {
  r: T;
  /** a próxima vez que cai (AAAA-MM) */
  mes: string;
  /** quantos meses faltam (0 = este mês) */
  faltam: number;
  /** quanto guardar por mês até lá (o valor dividido pelos meses que faltam; no mês dela, o valor todo) */
  guardarAteLa: number;
}

/** As contas de uma vez por ano, a mais próxima antes, com quanto separar por mês até cada uma. */
export function contasDoAno<T extends R>(recurring: T[], mesHoje: string): ContaDoAno<T>[] {
  const out: ContaDoAno<T>[] = [];
  for (const r of recurring) {
    if (!r.anual || !r.conta || !r.inicio || !(r.valor > 0)) continue;
    const mes = proximaVezNoAno(r, mesHoje);
    if (!mes) continue;
    const faltam = monthDiff(mesHoje, mes);
    out.push({ r, mes, faltam, guardarAteLa: r2(r.valor / Math.max(1, faltam)) });
  }
  return out.sort((a, b) => a.mes.localeCompare(b.mes) || (a.r.dia ?? 99) - (b.r.dia ?? 99) || b.r.valor - a.r.valor);
}

export interface AvisoDoAno<T extends R = R> extends ContaDoAno<T> {
  /** o dia em que vence (sem dia: o primeiro do mês, para avisar com folga) */
  data: string;
  /** quantos dias faltam */
  dias: number;
}

/**
 * As contas de uma vez por ano que chegam nos próximos `janela` dias e ainda não foram pagas.
 * Só as de um mês que vem (a deste mês já está nas contas do mês), a não ser com `incluirEsteMes`.
 */
export function avisosDoAno<T extends R>(recurring: T[], pagas: Pick<RecurringPaid, "recurringId" | "month" | "pago">[], hoje: string, janela = 60, incluirEsteMes = false): AvisoDoAno<T>[] {
  const mesHoje = monthKeyOf(hoje);
  const t0 = Date.UTC(parseISO(hoje).y, parseISO(hoje).m - 1, parseISO(hoje).d);
  const out: AvisoDoAno<T>[] = [];
  for (const x of contasDoAno(recurring, mesHoje)) {
    if (x.faltam < 1 && !incluirEsteMes) continue;
    if (pagas.some((p) => p.recurringId === x.r.id && p.month === x.mes && p.pago)) continue;
    const { y, m } = parseISO(`${x.mes}-01`);
    const data = isoDate(y, m, Math.min(x.r.dia ?? 1, daysInMonth(y, m)));
    const dias = Math.round((Date.UTC(y, m - 1, parseISO(data).d) - t0) / 86400000);
    if (dias >= 0 && dias <= janela) out.push({ ...x, data, dias });
  }
  return out;
}

export interface MesProjetado {
  key: string;
  todoMes: number;
  parcelas: number;
  total: number;
}
export interface FimProjetado {
  id: number;
  conta: string;
  /** o último mês em que a conta é paga */
  mes: string;
  /** quanto deixa de sair por mês depois dele */
  valor: number;
}
export interface Projecao {
  meses: MesProjetado[];
  /** as contas que acabam dentro do período, a que acaba primeiro antes */
  fins: FimProjetado[];
  /** as contas que começam depois do primeiro mês, dentro do período (`mes` = o primeiro mês em que é paga) */
  comecos: FimProjetado[];
  /** a soma de todos os meses */
  totalPeriodo: number;
  /** existe alguma mudança de um mês para o outro por causa de conta que acaba ou começa (sem contar as de toda semana) */
  temDegrau: boolean;
}

/** Os próximos `n` meses a partir de `inicio` (AAAA-MM): quanto sai de conta de todo mês e de parcela em cada um. */
export function projecaoContas(recurring: R[], inicio: string, n = 12): Projecao {
  const validas = recurring.filter((r) => r.conta && r.inicio);
  const meses: MesProjetado[] = [];
  for (let i = 0; i < n; i++) {
    const key = addMonths(inicio, i);
    let todoMes = 0, parcelas = 0;
    for (const r of validas) {
      const v = valorDaContaNoMes(r, key);
      if (r.parcelas != null) parcelas += v;
      else todoMes += v;
    }
    meses.push({ key, todoMes: r2(todoMes), parcelas: r2(parcelas), total: r2(todoMes + parcelas) });
  }
  const ultimo = addMonths(inicio, n - 1);
  const fins: FimProjetado[] = [];
  const comecos: FimProjetado[] = [];
  // a de uma vez por ano não "começa" nem "acaba": ela só cai no mês dela (aparece na barra daquele mês)
  for (const r of validas.filter((x) => !x.anual)) {
    const ini = r.inicio.slice(0, 7);
    if (ini > inicio && ini <= ultimo) {
      // a de toda semana pode não cair no primeiro mês (começa depois do último dia da semana dela): vale o primeiro que paga
      const primeiro = Array.from({ length: monthDiff(ini, ultimo) + 1 }, (_, i) => addMonths(ini, i)).find((k) => valorDaContaNoMes(r, k) > 0);
      if (primeiro) comecos.push({ id: r.id, conta: r.conta, mes: primeiro, valor: valorDaContaNoMes(r, primeiro) });
    }
    const fim = ultimoMes(r);
    if (!fim || fim < inicio || fim > ultimo || ini > fim) continue;
    const valor = valorDaContaNoMes(r, fim);
    if (valor > 0) fins.push({ id: r.id, conta: r.conta, mes: fim, valor });
  }
  const ordem = (a: FimProjetado, b: FimProjetado) => a.mes.localeCompare(b.mes) || b.valor - a.valor;
  fins.sort(ordem);
  comecos.sort(ordem);
  return {
    meses,
    fins,
    comecos,
    totalPeriodo: r2(meses.reduce((s, m) => s + m.total, 0)),
    temDegrau: comecos.length > 0 || fins.some((f) => f.mes < ultimo),
  };
}

/** Quanto as contas fixas pesam no ganho do mês (0,19 = 19%). Sem ganho ou sem conta: null (não mostra nada). */
export function pesoNoGanho(saemTodoMes: number, ganhoDoMes: number): number | null {
  if (!(ganhoDoMes > 0.004) || !(saemTodoMes > 0.004)) return null;
  return saemTodoMes / ganhoDoMes;
}

/** "19%", "menos de 1%" ou "mais de 100%" */
export function textoDoPeso(p: number): string {
  if (p < 0.01) return "menos de 1%";
  return `${Math.round(p * 100)}%`;
}
