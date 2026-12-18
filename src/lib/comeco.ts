// Começo guiado: quatro passos para quem chega, do extrato ao "fechou com o banco".
// Aparecem no Mês (com a barra de progresso) e a conversa vai puxando o próximo.
import type { Doc } from "./store";

export interface PassoComeco {
  n: number;
  chave: "extratos" | "repetidos" | "cartao" | "saldo";
  /** o nome curto, na lista do Mês */
  texto: string;
  /** o que o banqueiro pede na conversa */
  pedido: string;
  /** texto que já vem escrito na conversa ao tocar no passo ("" abre vazia) */
  modelo: string;
  ok: boolean;
}

export const TOTAL_PASSOS = 4;
const DIAS_DE_COMECO = 60;

export function passosDoComeco(d: Pick<Doc, "extrato" | "recurring" | "revisaoExtrato" | "settings" | "saldos" | "semCartao">, agora: number = Date.now()): PassoComeco[] {
  const revisando = Boolean(d.revisaoExtrato?.itens.length) && agora - Date.parse(d.revisaoExtrato!.em) < 3 * 86400000;
  const extratos = (d.extrato?.grupos.length ?? 0) > 0 || d.recurring.length > 0;
  const passos: Omit<PassoComeco, "n">[] = [
    {
      chave: "extratos",
      texto: "Mandar os extratos dos últimos 3 meses",
      pedido: "O jeito mais fácil de começar é mandar aqui os extratos dos últimos 3 meses de cada banco que você usa (PDF, print ou o texto copiado do app do banco). Com eles eu acho sozinho o que entra e o que sai todo mês, e você não precisa cadastrar conta por conta. Não é obrigatório: se preferir, é só ir anotando, por exemplo *gastei 30 no almoço*.",
      modelo: "",
      ok: extratos,
    },
    {
      chave: "repetidos",
      texto: "Conferir o que se repete todo mês",
      pedido: "Confira a lista do que se repete todo mês: responda *sim* se estiver certo, ou *tira o 3* (o número) para tirar algum.",
      modelo: "",
      ok: extratos && !revisando,
    },
    {
      chave: "cartao",
      texto: "Cartão de crédito",
      pedido: "Agora o cartão: quando a fatura fecha, quando vence e quanto está agora, por exemplo *a fatura tá 650, fecha 28 e vence 4*. Se não usa cartão, mande *não tenho cartão*.",
      modelo: "a fatura tá ",
      ok: Boolean(d.settings.cartao) || Boolean(d.semCartao),
    },
    {
      chave: "saldo",
      texto: "Quanto tem hoje em cada banco",
      pedido: "Por último: quanto tem hoje em cada banco, por exemplo *saldo Itaú 0, Nubank 0, Inter 120*. Eu confiro se fecha com o que anotei.",
      modelo: "saldo ",
      ok: d.saldos.length > 0,
    },
  ];
  return passos.map((p, i) => ({ ...p, n: i + 1 }));
}

/** O começo guiado vale para quem chegou há pouco (ou ainda não tem nada) e não terminou. */
export function comecoAtivo(d: Pick<Doc, "extrato" | "recurring" | "revisaoExtrato" | "settings" | "saldos" | "semCartao" | "comecoFeito" | "incomes">, hoje: string): boolean {
  if (d.comecoFeito) return false;
  const novo = d.recurring.length === 0 && !d.incomes.some((i) => i.tipo === "Fixo" && !i.auto);
  const recente = Boolean(d.settings.comecoEm) && Date.parse(hoje) - Date.parse(d.settings.comecoEm!) <= DIAS_DE_COMECO * 86400000;
  if (!novo && !recente) return false;
  return passosDoComeco(d).some((p) => !p.ok);
}

/** O próximo passo que falta (null: terminou). */
export function proximoPasso(d: Parameters<typeof passosDoComeco>[0]): PassoComeco | null {
  return passosDoComeco(d).find((p) => !p.ok) ?? null;
}

/** Conta sem nada anotado ainda: nenhum ganho (os automáticos não contam), nenhuma conta fixa e nenhum gasto. */
export function contaVazia(d: { incomes: { auto?: boolean }[]; recurring: unknown[]; bills: unknown[] }): boolean {
  return !d.incomes.some((i) => !i.auto) && d.recurring.length === 0 && d.bills.length === 0;
}
