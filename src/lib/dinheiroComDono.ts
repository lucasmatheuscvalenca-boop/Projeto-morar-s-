// O dinheiro com dono: "a comissão é para a viagem" (separar.ts). Quando ela cai, fica separada: sai do livre inteira, sem os
// 30% de guardar em cima, até ela gastar com aquilo ou liberar. A marca fica no próprio ganho e no próprio gasto, e o que
// resta é sempre calculado deles: apagou ou corrigiu um dos dois, o separado acompanha.
// Funções puras (sem servidor), testadas em tests/dinheiro-com-dono.test.ts.
import type { Bill, BillView, Computed, FaturaItem, Income, IncomeView, MonthView } from "./finance";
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
  /** o "Saldo do mês anterior" junta vários ganhos, e a comissão prevista pode cair em partes: só este valor é deste dono */
  so?: number;
  /**
   * O dono é a reserva ou uma meta dela: com `separa`, soma no guardado por fora dos 30%, e isto é o que o app já guardou
   * (0 enquanto não caiu). Sem `separa`, ela pediu para contar nos 30%, e está no guardado do mês como qualquer outro.
   */
  guardado?: number;
  /** a meta em que entrou */
  meta?: number;
  /** ela já ouviu que estes valores estão guardados: o próximo "guardei 500" é outro dinheiro */
  avisou?: true;
  /** o que ela liberou, no mês em que liberou (AAAA-MM) */
  liberou?: Record<string, number>;
}
/** O gasto que saiu do separado: de qual, e quanto dele. */
export interface DoDono { para: string; valor: number; /** saiu do que ela guardou nesta meta */ meta?: number }

/** "Viagem", "viagens" e "a viagem" são o mesmo dono. */
export const chaveDoDono = (para: string): string => fold(para).trim().replace(/^(?:(?:o|a|os|as|meus?|minhas?)\s+)+/, "").replace(/([a-z]{3,})gens$/, "$1gem").replace(/([a-z]{3,})s$/, "$1");
/** "mercado e a gasolina" são dois: o mercado, a gasolina. Um só devolve ele mesmo. */
export const partesDoDono = (para: string): string[] => para.split(/\s*,\s*(?:e\s+)?|\s+(?:e|ou)\s+/).map((x) => x.replace(/^(?:para |pr[ao] )?(?:(?:os?|as?|meus?|minhas?) )?/i, "").trim()).filter(Boolean);
/** O nome que vai para a tela: "mercado e gasolina", sem os artigos do meio. */
export const nomeDoDono = (para: string): string => { const p = partesDoDono(para); return p.length > 1 ? `${p.slice(0, -1).join(", ")} e ${p[p.length - 1]}` : para; };
/** Do valor do ganho (o previsto ou o que caiu), a parte que fica separada. */
const parteDe = (dono: ComDono | undefined, valor: number): number => (dono?.separa ? r2(Math.max(0, Math.min(valor, dono.so ?? Infinity) - (dono.antes ?? 0) - (dono.contas ?? 0))) : 0);
/** Do que ainda falta cair deste ganho, a parte que já tem dono: dos 1.000 previstos, só os 400 eram da viagem. */
export const faltaComDono = (i: Pick<IncomeView, "dono" | "ganho" | "recebido">): number => r2(Math.max(0, parteDe(i.dono, i.ganho) - parteDe(i.dono, i.recebido)));
/** Onde o dinheiro está: num separado pelo nome, numa meta, ou na reserva (que é uma só). */
const poteDe = (x: { para: string; guardado?: number; meta?: number }): string => (x.meta != null ? `meta ${x.meta}` : x.guardado != null ? "guardado" : chaveDoDono(x.para));
const noGuardado = (pote: string): boolean => pote === "guardado" || pote.startsWith("meta ");
const noGasto = (b: Pick<Bill, "valor" | "doDono">): number => (b.doDono ? Math.min(b.valor, b.doDono.valor) : 0);

/** Quanto de uma conta do mês (ou da fatura em que as compras caíram) o separado paga: tudo, só o que já caiu, e disto o que está guardado (reserva e metas). */
export interface Coberto { total: number; caiu: number; guardado: number }
const NADA: Coberto = { total: 0, caiu: 0, guardado: 0 };
export const somaCoberto = (xs: (Coberto | undefined)[]): Coberto => xs.reduce<Coberto>((a, x) => (x ? { total: r2(a.total + x.total), caiu: r2(a.caiu + x.caiu), guardado: r2(a.guardado + x.guardado) } : a), NADA);

export interface MesComDono {
  /** o que sai do livre deste mês: o que foi separado menos o que voltou (negativo quando ela gasta o que separou antes) */
  liquido: number;
  /** o mesmo, só com o que já caiu na conta */
  liquidoCaiu: number;
  /** o que foi separado neste mês: fica fora da conta dos 30% */
  entrou: number;
  /** do que foi separado neste mês, o que já caiu */
  caiu: number;
  /** o que está na conta e já tem dono, somando os meses (o guardado não está na conta) */
  naConta: number;
  /** o que entrou neste mês na reserva e nas metas por fora dos 30%, menos o que ela tirou de lá */
  guardou: number;
}

/** O movimento de cada mês, chamado na ordem dos meses. Null: ela não tem nada separado, e nenhum número muda. */
export function comDonoPorMes(ds: { incomes: Income[]; bills: Bill[] }): ((mes: string, incomes: IncomeView[], gastos: BillView[], noCartao: FaturaItem[]) => MesComDono) | null {
  const donos = ds.incomes.filter((i) => i.dono?.separa);
  if (!donos.length) return null;
  const potes = new Map<string, { previsto: number; caiu: number }>();
  // a compra no cartão sai do separado no mês em que a fatura (ou a parcela) vence, que é quando ela pesa no livre
  const cobre = new Map(ds.bills.filter((b) => b.noCartao && b.doDono).map((b) => [b.id, { dono: b.doDono!, falta: noGasto(b) }]));
  return (mes, incomes, gastos, noCartao) => {
    let entrou = 0, caiu = 0, saiu = 0, guardou = 0;
    for (const i of incomes) {
      const v = parteDe(i.dono, i.ganho);
      if (v < 0.005) continue;
      const k = poteDe(i.dono!), p = potes.get(k) ?? { previsto: 0, caiu: 0 }, r = parteDe(i.dono, i.recebido);
      potes.set(k, { previsto: r2(p.previsto + v), caiu: r2(p.caiu + r) });
      entrou += v;
      caiu += r;
      if (noGuardado(k)) guardou += r;
    }
    const tira = (dono: Parameters<typeof poteDe>[0], valor: number): Coberto => {
      const k = poteDe(dono), p = potes.get(k), x = p ? r2(Math.min(valor, p.previsto)) : 0;
      if (!p || x < 0.005) return NADA;
      const g = noGuardado(k), c = { total: x, caiu: Math.min(x, p.caiu), guardado: g ? Math.min(x, p.caiu) : 0 };
      p.previsto = r2(p.previsto - x);
      p.caiu = r2(Math.max(0, p.caiu - x));
      saiu += x;
      if (g) guardou -= x;
      return c;
    };
    for (const b of gastos) if (b.doDono) {
      // corrigiu o valor, ou o separado encolheu: o que veio dele, que não come o valor de hoje, muda junto
      const era = b.doDono.valor, veio = (b.coberto = tira(b.doDono, noGasto(b))).total;
      if (b.previstoValor === era) b.previstoValor = veio;
      b.doDono = { ...b.doDono, valor: veio };
    }
    for (const it of noCartao) {
      const x = cobre.get(it.billId);
      if (x) x.falta = r2(x.falta - (it.coberto = tira(x.dono, Math.min(it.valor, x.falta))).total);
    }
    for (const i of donos) if (i.dono!.liberou?.[mes]) tira(i.dono!, i.dono!.liberou[mes]);
    return { liquido: r2(entrou - saiu), liquidoCaiu: r2(caiu - saiu), entrou: r2(entrou), caiu: r2(caiu), naConta: r2([...potes].reduce((a, [k, p]) => a + (noGuardado(k) ? 0 : p.caiu), 0)), guardou: r2(guardou) };
  };
}

/**
 * De uma conta ou fatura em aberto, quanto o separado ainda paga. É daqui que saem o "hoje dá", o Plano e o "posso comprar":
 * a fatura continua inteira a pagar, mas esta parte já saiu do livre quando o dinheiro foi separado, e não sai duas vezes.
 * O que ela adiantou da fatura saiu primeiro do separado.
 */
export const pagaOSeparado = (b: Pick<BillView, "pago" | "pagoParcial" | "coberto">): number => (b.coberto && !b.pago ? r2(Math.max(0, b.coberto.caiu - (b.pagoParcial ?? 0))) : 0);
/** Disto, o que está na reserva ou numa meta: só sai de lá quando ela paga. Até lá não passa pela conta do banco. */
export const aindaGuardado = (b: Parameters<typeof pagaOSeparado>[0]): number => Math.min(b.coberto?.guardado ?? 0, pagaOSeparado(b));
/** De todas as contas do mês, pagas ou não, quanto é do separado: a soma do Plano. */
export const cobertoNoMes = (m: Pick<MonthView, "avulsas"> | undefined): number => somaCoberto(m?.avulsas.map((b) => b.coberto) ?? []).total;
/** Do que está na conta do banco em `m`, quanto não é para o dia a dia: tem dono, e a compra que é dele ainda não foi paga. */
export function separadoNaConta(c: Pick<Computed, "months">, m: MonthView): number {
  let v = m.comDonoNaConta ?? 0;
  for (const x of c.months) if (x.key >= m.key) for (const b of x.avulsas) if (b.coberto) {
    // `comDonoNaConta` já não tem o que as contas deste mês levam, mesmo em aberto, e ainda tem o que as dos próximos levam
    const falta = pagaOSeparado(b) - aindaGuardado(b);
    v += x.key === m.key ? falta : falta - (b.coberto.caiu - b.coberto.guardado);
  }
  return r2(Math.max(0, v));
}

export interface Separado { para: string; valor: number; /** é dinheiro da reserva (sem `meta`) ou de uma meta dela */ guardado?: true; meta?: number }
/**
 * O que está separado agora, por dono: o que caiu menos o que ela gastou com aquilo e o que liberou. `ate`: só até este mês.
 * Para a tela: isto dá o nome e o valor de cada um; o gasto que saiu dele tem `doDono` (de qual, e quanto), o ganho que foi
 * para ele tem `dono`, e o mês tem `comDono` (o que saiu do livre: Entra - Contas - Guardar - comDono = Livre).
 */
export const separados = (c: Pick<Computed, "months">, ate?: string): Separado[] => potesDe(c, ate).filter((x) => !x.guardado);
/** O mesmo, para o que foi direto para a reserva e para as metas dela, por fora dos 30%. */
export const guardadosPorFora = (c: Pick<Computed, "months">): Separado[] => potesDe(c).filter((x) => x.guardado);
function potesDe(c: Pick<Computed, "months">, ate?: string): Separado[] {
  const soma = new Map<string, Separado>();
  const poe = (dono: Parameters<typeof poteDe>[0], valor: number) => {
    const k = poteDe(dono), x = soma.get(k);
    if (x) x.valor = r2(x.valor + valor);
    else soma.set(k, { para: dono.para, valor: r2(valor), ...(noGuardado(k) ? { guardado: true as const } : {}), ...(dono.meta != null ? { meta: dono.meta } : {}) });
  };
  const meses = c.months.filter((m) => !ate || m.key <= ate);
  for (const m of meses) for (const i of m.incomes) if (i.dono?.separa) {
    poe(i.dono, parteDe(i.dono, i.recebido));
    for (const v of Object.values(i.dono.liberou ?? {})) poe(i.dono, -v);
  }
  for (const m of c.months) for (const b of [...m.avulsas, ...m.comprasCartao]) if (b.doDono) poe(b.doDono, -noGasto(b));
  return [...soma.values()].filter((x) => x.valor > 0.004);
}
/** Os ganhos de um separado, do que caiu por último para trás. */
export const ganhosDe = (c: Pick<Computed, "months">, x: Separado): IncomeView[] => c.months.flatMap((m) => m.incomes).filter((i) => i.dono?.separa && poteDe(i.dono) === poteDe({ ...x, guardado: x.guardado ? 0 : undefined })).reverse();
/** O que resta de um ganho: por onde o "libera" começa. */
export const restaDoGanho = (i: IncomeView): number => r2(Math.max(0, parteDe(i.dono, i.recebido) - Object.values(i.dono?.liberou ?? {}).reduce((a, v) => a + v, 0)));
