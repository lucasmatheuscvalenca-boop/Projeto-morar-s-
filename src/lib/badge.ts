// Número no ícone do app: contas que vencem hoje e amanhã (e as vencidas) e ainda não foram pagas.
import { addDays, monthKeyOf } from "./dates";
import type { Computed, Dataset } from "./finance";
import { contasAbertasDoMes, contasDoProximoMes, vencidasDoMesPassado } from "./contasAbertas";

export function contasDoBadge(c: Computed, hoje: string, ds?: Dataset): number {
  const m = c.months.find((v) => v.key === monthKeyOf(hoje));
  if (!m) return 0;
  const ate = addDays(hoje, 1);
  // no último dia do mês, a conta do dia 1 do mês que vem já vence amanhã; no começo do mês, a do mês passado que
  // ficou sem pagar continua contando
  const contas = [...vencidasDoMesPassado(c, hoje), ...contasAbertasDoMes(m), ...contasDoProximoMes(c, ds, hoje, ate)];
  return contas.filter((a) => a.data != null && a.data <= ate).length;
}
