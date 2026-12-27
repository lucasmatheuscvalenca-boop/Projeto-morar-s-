// As contas do cartão na tela, em palavras simples: quanto falta pagar da fatura e como está o limite.
import { addMonths, isoDate, monthKeyOf, parseISO } from "./dates";
import { cartaoDaCompra, chaveFaturaPaga, faturasDoCartao, itensDaFatura, type Bill, type CartaoCfg, type FaturaItem } from "./finance";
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

// ── A fatura de cada cartão: a próxima a pagar, as datas e o limite usado (o Mês e a tela do cartão usam a mesma) ──

const diaNoMes = (key: string, dia: number) => {
  const { y, m } = parseISO(key);
  return isoDate(y, m, Math.min(dia, new Date(y, m, 0).getDate()));
};

/** O dia em que vence e o dia em que fecha a fatura que vence no mês `key`. */
export function datasDaFatura(cart: Pick<CartaoCfg, "fechamento" | "vencimento">, key: string): { vence: string; fecha: string } {
  const fechaMes = cart.vencimento > cart.fechamento ? key : addMonths(key, -1);
  return { vence: diaNoMes(key, cart.vencimento), fecha: diaNoMes(fechaMes, cart.fechamento) };
}

export type EstadoFatura = "paga" | "fechada" | "aberta" | "próxima";

export interface ResumoCartao {
  cart: CartaoCfg;
  /** as compras de cada fatura (mês do vencimento → itens) */
  fats: Map<string, FaturaItem[]>;
  /** a fatura em destaque: no mês de hoje, a próxima a pagar; num outro mês, a que vence nele */
  chaveF: string;
  venceF: string;
  fechaF: string;
  valorF: number;
  jaPagoF: number;
  aPagarF: number;
  pagaF: boolean;
  estadoF: EstadoFatura;
  /** a fatura seguinte */
  proxima: number;
  limiteUsado: number;
  paga: (k: string) => boolean;
  parcial: (k: string) => number;
  soma: (k: string) => number;
  estado: (k: string) => EstadoFatura;
}

export function resumoDoCartao(
  cart: CartaoCfg,
  cartoes: CartaoCfg[],
  bills: readonly Bill[],
  d: { faturasPagas: Record<string, boolean>; faturasParciais?: Record<string, number> },
  hoje: string,
  mesDaTela: string = monthKeyOf(hoje),
): ResumoCartao {
  const fats = faturasDoCartao(bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === cart.id), cart);
  const paga = (k: string) => d.faturasPagas[chaveFaturaPaga(k, cart.id)] ?? false;
  for (const [k, itens] of fats) if (paga(k)) fats.set(k, itensDaFatura(itens, true));
  const soma = (k: string) => (fats.get(k) ?? []).reduce((a, i) => a + i.valor, 0);
  const parcial = (k: string) => d.faturasParciais?.[chaveFaturaPaga(k, cart.id)] ?? 0;
  const atual = monthKeyOf(hoje);
  const chaveF = mesDaTela === atual ? [...fats.keys()].sort().find((k) => k >= mesDaTela && !paga(k) && soma(k) > 0) ?? mesDaTela : mesDaTela;
  const estado = (k: string): EstadoFatura => (paga(k) ? "paga" : hoje >= datasDaFatura(cart, k).fecha ? "fechada" : hoje >= datasDaFatura(cart, addMonths(k, -1)).fecha ? "aberta" : "próxima");
  const { vence: venceF, fecha: fechaF } = datasDaFatura(cart, chaveF);
  const pagaF = paga(chaveF);
  // o que já foi pago de uma fatura em aberto ("paguei 150 da fatura", o adiantamento do arquivo do banco) libera o
  // limite, como no banco
  const limiteUsado = [...fats.entries()]
    .filter(([k]) => k >= atual && !paga(k))
    .reduce((a, [k, xs]) => a + Math.max(0, xs.reduce((b, i) => b + i.valor, 0) - parcial(k)), 0);
  const valorF = soma(chaveF);
  const jaPagoF = pagaF ? 0 : Math.min(valorF, parcial(chaveF));
  return {
    cart, fats, chaveF, venceF, fechaF, valorF, jaPagoF, aPagarF: pagaF ? 0 : aPagarDaFatura(valorF, jaPagoF), pagaF,
    estadoF: pagaF ? "paga" : hoje < fechaF ? "aberta" : "fechada",
    proxima: soma(addMonths(chaveF, 1)), limiteUsado, paga, parcial, soma, estado,
  };
}
