// O recebimento que era para ter caído num mês que passou e ela não disse se caiu (Lucas, 30/12): continua à vista, com o mês escrito,
// e não conta como dinheiro que já existe em mês nenhum. Quando ela diz que caiu, entra no mês em que caiu, e sai do que era dele:
// a soma dos meses não muda. A conversa, a Agenda e quem conversa leem daqui.
// Funções puras (sem servidor); quem grava é receberDeAntes.ts.
import { mesesDeAntes } from "./contasAbertas";
import { addMonths, monthName } from "./dates";
import { passaAdiante, type Computed, type IncomeView, type MonthView } from "./finance";
import { r2 } from "./money";

/** Os que ainda não caíram, do mais antigo para o mais novo. O que já entrou pela linha "Saldo do mês anterior" (até 2026) não espera mais. */
export function ganhosDeAntes(c: Computed, hoje: string): IncomeView[] {
  return mesesDeAntes(c, hoje).flatMap((m) => {
    let ja = c.months.find((v) => v.key === addMonths(m.key, 1))?.incomes.find((i) => i.auto)?.recebido ?? 0;
    return m.incomes.filter((i) => !i.auto && i.falta > 0.004).sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99)).flatMap((i) => {
      const veio = i.tipo === "Fixo" ? 0 : Math.min(ja, i.falta), falta = r2(i.falta - veio);
      ja = r2(ja - veio);
      return falta > 0.004 ? [{ ...i, falta }] : [];
    });
  });
}

/** Ela marcou algum recebimento neste mês? "Recebi a comissão" começa pelo mais antigo destes; quem não marca nada fala do último. */
export const marcaGanhos = (m: MonthView): boolean => m.incomes.some((i) => !i.auto && i.recebido > 0.004);

/** Como o ganho é guardado no que ela disse que ainda não caiu (`aindaDevo`) e no que o saldo já tinha (`jaSem`). */
export const refDoGanho = (id: number): string => `inc:${id}`;

/** " de dezembro" */
export const doMesDele = (i: Pick<IncomeView, "month">): string => ` de ${monthName(i.month).toLowerCase()}`;

/**
 * Ela marcou, na Agenda ou na conversa, sem dizer o dia: o que varia (a comissão, o freela) entra no mês de agora. O que cai todo mês,
 * no dia dele (o salário), quase sempre só não tinha sido marcado, e fica no mês dele. O que ela já disse para onde vai também.
 */
export const entraAgora = (i: IncomeView, hoje: string): boolean => passaAdiante(i.month, hoje) && !i.auto && i.tipo !== "Fixo" && !i.dono?.separa;
