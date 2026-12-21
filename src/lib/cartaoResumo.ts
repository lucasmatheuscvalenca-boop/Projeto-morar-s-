// As contas do cartão na tela, em palavras simples: quanto falta pagar da fatura e como está o limite.
import { r2 } from "./money";

/** O que falta pagar da fatura: as compras menos o que já foi pago dela ("paguei 150 da fatura"). */
export function aPagarDaFatura(compras: number, jaPago: number): number {
  return r2(Math.max(0, compras - Math.max(0, jaPago)));
}

/** O limite: quanto ainda está livre, quanto passou dele e quanto da barra fica cheia (0 a 1). */
export function contaDoLimite(usado: number, limite: number | null | undefined): { livre: number; passou: number; fracao: number } {
  const u = Math.max(0, usado);
  if (!limite || !(limite > 0)) return { livre: 0, passou: 0, fracao: 0 };
  return { livre: r2(Math.max(0, limite - u)), passou: r2(Math.max(0, u - limite)), fracao: Math.min(1, u / limite) };
}
