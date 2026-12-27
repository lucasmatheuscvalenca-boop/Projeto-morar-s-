// O dinheiro com dono, do jeito que o Mês e o Plano mostram: quanto cada separado tirou do livre de um mês, quanto havia nele
// no fim de um mês que passou e quanto do gasto de hoje saiu dele. As contas são as de dinheiroComDono.ts; aqui só se repartem.
// Funções puras (sem servidor), testadas em tests/tela-separado.test.ts.
import { chaveDoDono, comDonoPorMes, separados, type Separado } from "./dinheiroComDono";
import type { Bill, BillView, Computed, MonthView } from "./finance";
import { r2 } from "./money";

type Dono = { para: string; guardado?: number; meta?: number };
const chave = (d: Dono): string => (d.meta != null ? `meta ${d.meta}` : d.guardado != null ? "guardado" : chaveDoDono(d.para));
const itensDaFatura = (m: MonthView) => [m.fatura, ...m.faturasExtras].flatMap((f) => f?.itens ?? []);

export interface NoMes {
  /** o nome, como ela disse; null: juntos, sem dizer de qual */
  para: string | null;
  /** o que saiu do livre do mês; negativo: ela gastou o que tinha separado em outro mês, e isso voltou para a conta */
  valor: number;
  /** foi para a reserva ou para uma meta, por fora dos 30% */
  guardado?: true;
}
/** Cada separado na conta do livre do mês `m`. A soma é sempre `m.comDono`, com o que ainda vai cair. */
export function separadoNoMes(c: Pick<Computed, "months">, bills: Bill[], m: MonthView): NoMes[] {
  const total = m.comDono ?? 0, donos = new Map<string, Dono>();
  for (const v of c.months) for (const i of v.incomes) if (i.dono?.separa && !donos.has(chave(i.dono))) donos.set(chave(i.dono), i.dono);
  const linhas: NoMes[] = [];
  for (const [k, dono] of donos) {
    const e = (d: Dono | undefined) => Boolean(d && chave(d) === k), ganhos = c.months.map((v) => v.incomes.filter((i) => i.dono?.separa && e(i.dono)));
    const conta = comDonoPorMes({ incomes: ganhos.flat(), bills: bills.filter((b) => e(b.doDono)) });
    let valor = 0;
    // (as cópias: a conta acerta no gasto o quanto veio do separado, e a tela só lê)
    c.months.forEach((v, n) => { if (v.key <= m.key) valor = conta?.(v.key, ganhos[n], v.avulsas.filter((b) => e(b.doDono)).map((b) => ({ ...b })), itensDaFatura(v)).liquido ?? 0; });
    if (Math.abs(valor) > 0.004) linhas.push({ para: dono.para, valor, ...(k === "guardado" || dono.meta != null ? { guardado: true as const } : {}) });
  }
  // nunca uma conta que não fecha: na dúvida, uma linha só
  if (Math.abs(r2(linhas.reduce((a, l) => a + l.valor, 0)) - total) > 0.004) return Math.abs(total) > 0.004 ? [{ para: null, valor: total }] : [];
  return linhas;
}

/** O que estava separado no fim do mês `mes`: o que ela gastou ou liberou depois não muda o mês que passou. */
export const separadosNoFim = (c: Pick<Computed, "months">, mes: string): Separado[] =>
  separados({
    months: c.months.filter((v) => v.key <= mes).map((v) => ({
      ...v,
      incomes: v.incomes.map((i) => (i.dono?.liberou ? { ...i, dono: { ...i.dono, liberou: Object.fromEntries(Object.entries(i.dono.liberou).filter(([k]) => k <= mes)) } } : i)),
    })),
  });

/** Dos gastos de hoje, o que saiu do separado e de quais. No cartão, só o que cai na fatura deste mês (o resto é "no cartão"). */
export function doSeparadoHoje(m: MonthView, itens: Pick<BillView, "id" | "valor" | "noCartao" | "doDono">[]): { valor: number; de: string[]; /** tudo saiu do que ela guardou em metas */ meta: boolean } {
  const daqui = new Set(itensDaFatura(m).map((i) => i.billId)), de = new Map<string, string>();
  let valor = 0, meta = true;
  for (const b of itens) {
    const v = b.doDono ? Math.min(b.valor, b.doDono.valor) : 0;
    if (v < 0.005 || (b.noCartao && !daqui.has(b.id))) continue;
    valor += v;
    meta &&= b.doDono!.meta != null;
    if (!de.has(chave(b.doDono!))) de.set(chave(b.doDono!), b.doDono!.para);
  }
  return { valor: r2(valor), de: [...de.values()], meta: meta && de.size > 0 };
}
