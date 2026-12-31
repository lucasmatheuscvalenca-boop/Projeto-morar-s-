// Dizer que caiu o recebimento de um mês que passou (ganhosDeAntes.ts): grava onde ele entra, e o que o saldo já tinha dele.
import { dataNoMes } from "./agendaDoMes";
import { addMonths, monthKeyOf, parseISO } from "./dates";
import { aindaDeve, mesDito } from "./contasConversa";
import { computeAll, type Computed, type Income, type IncomeView } from "./finance";
import { entraAgora, ganhosDeAntes, refDoGanho } from "./ganhosDeAntes";
import { receberComOSaldo } from "./jaNoSaldo";
import { r2 } from "./money";
import { datasetOf, ops } from "./repo";
import type { Doc, UndoOp } from "./store";
import { bestMatch } from "./text";

/**
 * Caiu agora: o ganho sai do mês dele e entra no de `data`, já recebido. Se caiu só uma parte, ela entra agora e o resto continua
 * esperando no mês dele; a parte que já tinha caído antes fica onde está. Devolve o número do ganho que entrou. `era`: o número que esta
 * parte já tinha, quando ela volta a estar recebida (parteQueCaiu.ts).
 */
export function receberAgora(d: Doc, i: IncomeView, valor: number, data: string, era?: number): { undo: UndoOp[]; id: number } {
  const row = d.incomes.find((x) => x.id === i.id)!, mes = monthKeyOf(data), dia = parseISO(data).d, inteiro = valor >= i.falta - 0.005;
  if (inteiro && i.recebido < 0.005) {
    const undo = ops.moverGanho(d, i.id, mes);
    undo.push(...ops.updateIncome(d, i.id, { status: "Recebido", valorRecebido: null, dia, marcou: false, ...(Math.abs(valor - i.ganho) > 0.005 ? { ganhoManual: valor } : {}) }));
    return { undo, id: i.id };
  }
  const fica = r2(i.ganho - Math.min(valor, i.falta)), undo = ops.updateIncome(d, i.id, { ganhoManual: fica, ...(inteiro ? { status: "Recebido", valorRecebido: null } : {}) });
  const { id: _id, ordem: _ordem, ...igual } = row;
  const novo = ops.addIncome(d, { ...igual, month: mes, valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, movidoDe: i.month, dia });
  const id = novo.flatMap((u) => (u.op === "deleteIncome" ? [u.id] : []))[0];
  if (era == null || d.incomes.some((x) => x.id === era)) return { undo: [...undo, ...novo], id };
  d.incomes.find((x) => x.id === id)!.id = era;
  return { undo: [...undo, { op: "deleteIncome", id: era }], id: era };
}

/** O dia em que o ganho cai, no mês dele. Null: não tem dia. */
export const diaDoGanho = (d: Doc, i: Pick<IncomeView, "dia" | "tipo" | "month">): string | null => dataNoMes(i.month, i.dia ?? (i.tipo === "Fixo" ? d.settings.diaFixo ?? null : null));

/** O toque em "recebido", no mês ou na Agenda: o mesmo da conversa, com o que o saldo que ela mandou já tinha (jaNoSaldo.ts). */
export function marcarRecebido(d: Doc, id: number, hoje: string): UndoOp[] {
  const c = computeAll(datasetOf(d), hoje), i = ganhosDeAntes(c, hoje).find((x) => x.id === id) ?? c.months.flatMap((m) => m.incomes).find((x) => x.id === id);
  if (!i || i.auto || i.falta < 0.005) return ops.updateIncome(d, id, { status: "Recebido", valorRecebido: null });
  const { undo, id: novo } = entraAgora(i, hoje) ? receberAgora(d, i, i.falta, hoje) : { undo: ops.updateIncome(d, id, { status: "Recebido", valorRecebido: null }), id };
  receberComOSaldo(d, hoje, novo, i.falta, diaDoGanho(d, i));
  return undo;
}

/** Marcou no formulário do ganho: o saldo que ela já tinha mandado pode estar com ele. `jaTinha`: a parte recebida de antes. */
export function jaNoSaldoDela(d: Doc, id: number, jaTinha: number, hoje: string): void {
  const i = computeAll(datasetOf(d), hoje).months.flatMap((m) => m.incomes).find((x) => x.id === id);
  if (i) receberComOSaldo(d, hoje, id, r2(i.recebido - jaTinha), diaDoGanho(d, i));
}

/**
 * Tirou a marca de que caiu no formulário do ganho (Recebido vira Pendente, ou só uma parte): é ela dizendo que o que falta não caiu, como
 * na conversa. Sem guardar isso, o que já passou do dia contava como dinheiro que cai hoje, e o valor por dia subia. O que ainda vai
 * chegar no dia dele segue a regra de sempre. `era`: o ganho antes de mudar.
 */
export function voltouAFaltar(d: Doc, era: Income, hoje: string): UndoOp[] {
  const i = d.incomes.find((x) => x.id === era.id), ref = refDoGanho(era.id);
  if (!i || i.auto || era.status === "Pendente" || i.status === "Recebido" || i.status === era.status || ref in (d.aindaDevo ?? {})) return [];
  const data = dataNoMes(i.month, i.dia ?? null);
  return i.month < monthKeyOf(hoje) || (data != null && data <= hoje) ? [aindaDeve(d, ref, "")] : [];
}

/**
 * "Ainda não", na pergunta se já caiu, ou "o salário ainda não caiu", dito por ela (`ids`): os deste mês deixam de contar até caírem
 * (projecao.ts). O de um mês que passou já não contava, e fica guardado que ele não caiu mesmo.
 */
export function aindaNaoCaiu(d: Doc, c: Computed, nomes: string[], hoje: string, ids?: number[]): UndoOp[] {
  const mes = monthKeyOf(hoje), doMes = (k: string) => c.months.find((v) => v.key === k)?.incomes.filter((i) => !i.auto && i.falta > 0.004) ?? [];
  const caem = ids ? [...doMes(addMonths(mes, -1)), ...doMes(mes)].filter((i) => ids.includes(i.id)) : nomes.flatMap((n) => { const dito = mesDito(n, hoje), i = bestMatch(dito?.nome ?? n, doMes(dito?.key ?? mes), (x) => x.descricao); return i ? [i] : []; });
  return caem.map((i) => refDoGanho(i.id)).filter((ref) => !(ref in (d.aindaDevo ?? {}))).map((ref) => aindaDeve(d, ref, "")).slice(0, 1);
}
