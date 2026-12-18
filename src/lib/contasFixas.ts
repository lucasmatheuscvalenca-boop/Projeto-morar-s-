// Tela "Contas fixas": o que sai todo mês, as parcelas que acabam e como ficam os próximos 12 meses.
// Só organiza o que já está cadastrado (não muda nenhuma conta do mês).
import { addMonths, monthDiff } from "./dates";
import { contaNoMes, valorNoMes, vezesNoMes, type Recurring } from "./finance";
import { r2 } from "./money";

type R = Pick<Recurring, "id" | "conta" | "valor" | "inicio" | "parcelas" | "dia" | "semana" | "fim" | "valoresAntes" | "valoresMes" | "anual">;

/** Quanto a conta leva num mês (0 se não vale naquele mês). A de toda semana soma as vezes em que cai. */
export function valorDaContaNoMes(r: R, key: string): number {
  if (!r.conta || !contaNoMes(r, key)) return 0;
  const v = valorNoMes(r, key);
  return r.semana != null ? r2(v * vezesNoMes(r.semana, key, r.inicio)) : v;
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
  /** parcela (tem número de parcelas) ou conta de todo mês */
  grupo: "parcela" | "todoMes";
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
      const estado: LinhaConta["estado"] = k < 1 ? "futura" : fim && fim < mesHoje ? "acabou" : "ativa";
      return { r, k, estado, grupo: r.parcelas != null ? ("parcela" as const) : ("todoMes" as const), fim, noMes: valorDaContaNoMes(r, mesHoje) };
    })
    .sort((a, b) => (a.r.dia ?? 99) - (b.r.dia ?? 99) || a.r.id - b.r.id);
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
  for (const r of validas) {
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
