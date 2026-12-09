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

type ComGastos = { avulsas: (Pick<Bill, "month" | "dia" | "createdAt" | "valor" | "pago" | "origem"> & { fatura?: boolean })[]; comprasCartao: Pick<Bill, "month" | "dia" | "createdAt" | "valor" | "ajusteFatura">[] };

/**
 * O que foi gasto num dia: as contas avulsas pagas (sem a linha da fatura, que é a soma das compras no cartão,
 * e sem as contas ainda a pagar) e as compras no cartão. O mesmo número no app, no WhatsApp e nos avisos.
 * O valor da fatura que a pessoa disse ("fatura de janeiro 1.800") não é gasto de um dia: fica de fora.
 */
export function gastosDoDia<M extends ComGastos>(m: M, dia: string, timeZone = "America/Recife"): (M["avulsas"][number] | M["comprasCartao"][number])[] {
  return [...m.avulsas.filter((b) => !b.fatura && b.pago && b.origem !== "planilha"), ...m.comprasCartao.filter((b) => !b.ajusteFatura)].filter((b) => diaDoGasto(b, timeZone) === dia);
}
