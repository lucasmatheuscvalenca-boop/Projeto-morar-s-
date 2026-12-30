// Fechar o mês: o livre que sobrou no fim do mês foi gasto sem anotar (ou passou para o mês seguinte).
// Assim o mês que acabou fica certo no histórico e o mês novo começa limpo.
import { addMonths, daysInMonth, monthKeyOf, monthName, parseISO } from "./dates";
import { livreDoMes } from "./diaADia";
import { computeAll } from "./finance";
import { r2 } from "./money";
import { datasetOf, ops } from "./repo";
import type { Doc, UndoOp } from "./store";

export type ModoFechar = "gasto" | "sobra";

/** O mês que a pessoa quer fechar quando não diz qual: na primeira semana, o que acabou; depois, o de agora. */
export function mesParaFechar(hoje: string): string {
  const atual = monthKeyOf(hoje);
  return parseISO(hoje).d <= 7 ? addMonths(atual, -1) : atual;
}

/**
 * Quanto sobrou de livre no mês (0 se não sobrou ou se o mês não existe). Só o dinheiro que entrou de fato:
 * o ganho que ficou a receber passa para o mês seguinte ("Saldo do mês anterior") e não pode virar gasto aqui.
 */
export function livreQueSobrou(d: Doc, mes: string, hoje: string): number {
  const m = computeAll(datasetOf(d), hoje).months.find((v) => v.key === mes);
  // a conta que ainda está em aberto vai sair deste dinheiro (e o que não caiu não está nele)
  return m ? r2(Math.max(0, Math.min(livreDoMes(m).livre, m.gasteComoQuiser - m.aPagar))) : 0;
}

/**
 * Fecha o mês. "gasto": o que sobrou saiu sem anotar e vira "Gastos não anotados" (Outros) no próprio mês.
 * "sobra": o que sobrou passou para o mês seguinte e entra lá como ganho ("Sobra de novembro").
 */
export function fecharMes(d: Doc, mes: string, hoje: string, modo: ModoFechar, origem = "app"): { valor: number; undo: UndoOp[] } {
  const valor = livreQueSobrou(d, mes, hoje);
  const undo: UndoOp[] = [];
  const nome = monthName(mes).toLowerCase();
  if (valor > 0.005) {
    if (modo === "gasto") {
      const { y, m } = parseISO(mes);
      undo.push(...ops.addBill(d, { month: mes, conta: `Gastos não anotados de ${nome}`, valor, dia: daysInMonth(y, m), pago: true, categoria: "Outros", origem }));
    } else {
      // o dinheiro já está na conta: entra como ganho do mês seguinte, mas não mexe na conferência do saldo
      undo.push(...ops.addIncome(d, { month: addMonths(mes, 1), descricao: `Sobra de ${nome}`, tipo: "Outro", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null, jaNaConta: true }));
    }
  }
  // passou para o mês seguinte: o livre do mês continua na conta dele, então o app marca o mês como resolvido
  // (no "gasto", o livre zera e o mês já não pede nada; um "desfazer" traz a pergunta de volta)
  if (modo === "sobra") marcarFechado(d, mes);
  return { valor, undo };
}

/** O mês está certo como está (o que sobrou foi guardado ou já está anotado): não pergunta mais. */
export function marcarFechado(d: Doc, mes: string): void {
  d.mesesFechados = [...new Set([...(d.mesesFechados ?? []), mes])].slice(-24);
}

/** O mês que acabou ainda tem livre sobrando e ninguém disse o que houve com ele? (para a pergunta no Mês) */
export function perguntarFechamento(d: Doc, hoje: string): { mes: string; valor: number } | null {
  if (parseISO(hoje).d > 10) return null;
  const mes = addMonths(monthKeyOf(hoje), -1);
  if ((d.mesesFechados ?? []).includes(mes) || !d.months.some((m) => m.key === mes)) return null;
  const valor = livreQueSobrou(d, mes, hoje);
  return valor > 0.005 ? { mes, valor } : null;
}
