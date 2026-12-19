// Acertar o livre do mês: a pessoa diz quanto o livre deveria ser e o app lança um ajuste com a diferença
// ("Ajuste do livre de dezembro"), à vista na lista de lançamentos e com desfazer. Serve quando o livre saiu
// do lugar por um lançamento errado que já foi apagado e não há outro jeito simples de voltar ao número certo.
// O ajuste não é dinheiro de verdade: não entra na meta de guardar nem na conferência com o banco (finance e saldo).
import { daysInMonth, monthKeyOf, monthName, parseISO } from "./dates";
import { r2 } from "./money";
import { ops } from "./repo";
import type { Doc, UndoOp } from "./store";

export const nomeDoAjuste = (mes: string) => `Ajuste do livre de ${monthName(mes).toLowerCase()}`;

/**
 * Lança o ajuste de `dif` (o livre de agora menos o certo) no mês. Positivo: o livre está alto, entra um gasto;
 * negativo: está baixo, entra um ganho. No mês de hoje vai no dia de hoje; em outro mês, no último dia.
 * Vem como "previsto", então não come o limite de gasto do dia.
 */
export function acertarLivre(d: Doc, mes: string, dif: number, hoje: string): UndoOp[] {
  const v = r2(Math.abs(dif));
  if (v < 0.01) return [];
  const { y, m } = parseISO(mes);
  const dia = monthKeyOf(hoje) === mes ? parseISO(hoje).d : daysInMonth(y, m);
  const nome = nomeDoAjuste(mes);
  if (dif > 0) return ops.addBill(d, { month: mes, conta: nome, valor: v, dia, pago: true, categoria: "Outros", origem: "app", previsto: true });
  return ops.addIncome(d, { month: mes, descricao: nome, tipo: "Outro", valorSistema: null, ganhoManual: v, status: "Recebido", valorRecebido: null, obs: null, dia, jaNaConta: false });
}
