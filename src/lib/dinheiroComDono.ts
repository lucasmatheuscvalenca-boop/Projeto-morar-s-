// O dinheiro com dono: "a comissão é para a viagem" (separar.ts). Quando ela cai, fica separada: sai do livre inteira, sem os
// 30% de guardar em cima, até ela gastar com aquilo ou liberar. A marca fica no próprio ganho e no próprio gasto, e o que
// resta é sempre calculado deles: apagou ou corrigiu um dos dois, o separado acompanha.
// Funções puras (sem servidor), testadas em tests/dinheiro-com-dono.test.ts.
import type { Bill, BillView, Computed, FaturaItem, Income, IncomeView } from "./finance";
import { r2 } from "./money";
import { fold } from "./text";

export interface ComDono {
  /** para onde vai, como ela disse: "viagem", "aluguel" */
  para: string;
  /** fica separado do livre. Sem isto, foi todo para uma conta do mês (`contas`), para o guardado, ou ficou no livre */
  separa?: true;
  /** a parte que foi para uma conta que já está no mês: a conta já tinha saído do livre, e não sai duas vezes */
  contas?: number;
  /** o que já tinha caído deste ganho antes de ela dizer para onde vai: continua no livre */
  antes?: number;
  /** o "Saldo do mês anterior" junta vários ganhos: só este valor é deste dono */
  so?: number;
  /** entrou no guardado do mês */
  guardado?: number;
  /** o que ela liberou, no mês em que liberou (AAAA-MM) */
  liberou?: Record<string, number>;
}
/** O gasto que saiu do separado: de qual, e quanto dele. */
export interface DoDono { para: string; valor: number }

/** "Viagem", "viagens" e "a viagem" são o mesmo dono. */
export const chaveDoDono = (para: string): string => fold(para).trim().replace(/^(?:(?:o|a|os|as|meus?|minhas?)\s+)+/, "").replace(/([a-z]{3,})gens$/, "$1gem").replace(/([a-z]{3,})s$/, "$1");
/** Do valor do ganho (o previsto ou o que caiu), a parte que fica separada. */
const parteDe = (dono: ComDono | undefined, valor: number): number => (dono?.separa ? r2(Math.max(0, Math.min(valor, dono.so ?? Infinity) - (dono.antes ?? 0) - (dono.contas ?? 0))) : 0);
const noGasto = (b: Pick<Bill, "valor" | "doDono">): number => (b.doDono ? Math.min(b.valor, b.doDono.valor) : 0);

export interface MesComDono {
  /** o que sai do livre deste mês: o que foi separado menos o que voltou (negativo quando ela gasta o que separou antes) */
  liquido: number;
  /** o mesmo, só com o que já caiu na conta */
  liquidoCaiu: number;
  /** o que foi separado neste mês: fica fora da conta dos 30% */
  entrou: number;
  /** o que está na conta e já tem dono, somando os meses */
  naConta: number;
}

/** O movimento de cada mês, chamado na ordem dos meses. Null: ela não tem nada separado, e nenhum número muda. */
export function comDonoPorMes(ds: { incomes: Income[]; bills: Bill[] }): ((mes: string, incomes: IncomeView[], gastos: BillView[], noCartao: FaturaItem[]) => MesComDono) | null {
  const donos = ds.incomes.filter((i) => i.dono?.separa);
  if (!donos.length) return null;
  const potes = new Map<string, { previsto: number; caiu: number }>();
  // a compra no cartão sai do separado no mês em que a fatura (ou a parcela) vence, que é quando ela pesa no livre
  const cobre = new Map(ds.bills.filter((b) => b.noCartao && b.doDono).map((b) => [b.id, { para: b.doDono!.para, falta: noGasto(b) }]));
  return (mes, incomes, gastos, noCartao) => {
    let entrou = 0, caiu = 0, saiu = 0;
    for (const i of incomes) {
      const v = parteDe(i.dono, i.ganho);
      if (v < 0.005) continue;
      const k = chaveDoDono(i.dono!.para), p = potes.get(k) ?? { previsto: 0, caiu: 0 }, r = parteDe(i.dono, i.recebido);
      potes.set(k, { previsto: r2(p.previsto + v), caiu: r2(p.caiu + r) });
      entrou += v;
      caiu += r;
    }
    const tira = (para: string, valor: number): number => {
      const p = potes.get(chaveDoDono(para)), x = p ? r2(Math.min(valor, p.previsto)) : 0;
      if (!p || x < 0.005) return 0;
      p.previsto = r2(p.previsto - x);
      p.caiu = r2(Math.max(0, p.caiu - x));
      saiu += x;
      return x;
    };
    for (const b of gastos) if (b.doDono) {
      // corrigiu o valor, ou o separado encolheu: o que veio dele, que não come o valor de hoje, muda junto
      const era = b.doDono.valor, veio = tira(b.doDono.para, noGasto(b));
      if (b.previstoValor === era) b.previstoValor = veio;
      b.doDono = { ...b.doDono, valor: veio };
    }
    for (const it of noCartao) {
      const x = cobre.get(it.billId);
      if (x) x.falta = r2(x.falta - tira(x.para, Math.min(it.valor, x.falta)));
    }
    for (const i of donos) if (i.dono!.liberou?.[mes]) tira(i.dono!.para, i.dono!.liberou[mes]);
    return { liquido: r2(entrou - saiu), liquidoCaiu: r2(caiu - saiu), entrou: r2(entrou), naConta: r2([...potes.values()].reduce((a, p) => a + p.caiu, 0)) };
  };
}

export interface Separado { para: string; valor: number }
/** O que está separado agora, por dono: o que caiu menos o que ela gastou com aquilo e o que liberou. `ate`: só até este mês. */
export function separados(c: Pick<Computed, "months">, ate?: string): Separado[] {
  const soma = new Map<string, Separado>();
  const poe = (para: string, valor: number) => {
    const k = chaveDoDono(para), x = soma.get(k);
    if (x) x.valor = r2(x.valor + valor);
    else soma.set(k, { para, valor: r2(valor) });
  };
  const meses = c.months.filter((m) => !ate || m.key <= ate);
  for (const m of meses) for (const i of m.incomes) if (i.dono?.separa) {
    poe(i.dono.para, parteDe(i.dono, i.recebido));
    for (const v of Object.values(i.dono.liberou ?? {})) poe(i.dono.para, -v);
  }
  for (const m of c.months) for (const b of [...m.avulsas, ...m.comprasCartao]) if (b.doDono) poe(b.doDono.para, -noGasto(b));
  return [...soma.values()].filter((x) => x.valor > 0.004);
}
/** O que resta de um ganho: por onde o "libera" começa. */
export const restaDoGanho = (i: IncomeView): number => r2(Math.max(0, parteDe(i.dono, i.recebido) - Object.values(i.dono?.liberou ?? {}).reduce((a, v) => a + v, 0)));
