// Número no ícone do app: contas que vencem hoje e amanhã (e as vencidas) e ainda não foram pagas.
import { addDays, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import type { Computed } from "./finance";

export function contasDoBadge(c: Computed, hoje: string): number {
  const m = c.months.find((v) => v.key === monthKeyOf(hoje));
  if (!m) return 0;
  const { y, m: mo } = parseISO(`${m.key}-01`);
  const ultimo = daysInMonth(y, mo);
  const ate = addDays(hoje, 1);
  const dias = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.dia),
    ...m.avulsas.filter((b) => !b.pago).map((b) => b.dia),
  ];
  return dias.filter((d): d is number => d != null && isoDate(y, mo, Math.min(d, ultimo)) <= ate).length;
}
