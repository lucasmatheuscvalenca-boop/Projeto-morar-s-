// O dia de um gasto é o dia em que ele aconteceu (o dia anotado nele), não o dia em que foi digitado.
// Assim, colar os gastos do mês inteiro hoje não faz tudo parecer "gasto hoje".
import { daysInMonth, isoDate, parseISO } from "./dates";
import type { Bill } from "./finance";

export function diaDoGasto(b: Pick<Bill, "month" | "dia" | "createdAt">, timeZone = "America/Recife"): string {
  if (b.dia != null) {
    const { y, m } = parseISO(`${b.month}-01`);
    return isoDate(y, m, Math.min(Math.max(1, b.dia), daysInMonth(y, m)));
  }
  return b.createdAt ? new Date(b.createdAt).toLocaleDateString("sv-SE", { timeZone }) : "";
}
