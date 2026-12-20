// As reações da carinha do botão de anotar (aprovadas pelo Lucas em 20/12/2026, as 12).
// Parada, ela é a bolinha de sempre. Nos momentos certos reage por um instante e volta.
// Aqui fica só a decisão (sem nada de tela): qual reação combina com a resposta do banqueiro.
import type { MensagemConversa } from "./store";

/** Reações de um instante. */
export type Reacao = "feliz" | "pisca" | "ganho" | "alivio" | "susto" | "preocupada" | "estrela" | "tonta" | "acordou";
/** Estados que duram enquanto algo acontece (a carinha fica assim até acabar). */
export type EstadoCarinha = "atenta" | "lendo" | "ouvindo" | "cochilando";

/** Gasto grande de uma vez: a partir de 1/4 do que estava livre no mês (e de R$ 50). */
export const SUSTO_PARTE = 0.25;
export const SUSTO_MINIMO = 50;

const RE_PISCA = /^\W*(apaguei|corrigi|desfeito)\b/i;
const RE_LIMITE = /passou do limite/i;

/**
 * A reação para a resposta do banqueiro (null: nenhuma, a carinha só volta ao normal).
 * - guardou dinheiro: olhos de estrela;
 * - recebeu: pulinho com brilho;
 * - pagou conta: alívio;
 * - gasto que deixa o livre do mês negativo, ou categoria que passou do limite: preocupada;
 * - gasto grande de uma vez: susto;
 * - passou do valor do dia: nenhuma (o cartão vermelho já diz; sorrir ali soaria estranho);
 * - outro gasto: feliz;
 * - apagou, corrigiu ou desfez: piscadinha.
 */
export function reacaoDaResposta(m: Pick<MensagemConversa, "texto" | "recibos" | "cartoes">): Reacao | null {
  const recibos = m.recibos ?? [];
  const texto = m.texto ?? "";
  if (!recibos.length) return RE_PISCA.test(texto) ? "pisca" : RE_LIMITE.test(texto) ? "preocupada" : null;
  // extrato inteiro de uma vez: só o "pronto"
  if (recibos.length > 3) return "feliz";
  const tipos = new Set(recibos.map((r) => r.tipo ?? "gasto"));
  if (tipos.has("guardado")) return "estrela";
  if (tipos.has("recebido")) return "ganho";
  const rodape = m.cartoes?.rodape;
  // o livre do mês de hoje (não o previsto de um mês que vem, nem o que sobrou de um que passou)
  const livre = rodape && /^livre no m[eê]s/i.test(rodape.rotulo) ? rodape.valor : null;
  const gastos = recibos.filter((r) => (r.tipo ?? "gasto") === "gasto");
  const soma = gastos.reduce((s, r) => s + (Number.isFinite(r.valor) ? r.valor : 0), 0);
  if ((gastos.length || tipos.has("paga")) && livre != null && livre < -0.004) return "preocupada";
  if (RE_LIMITE.test(texto)) return "preocupada";
  if (tipos.has("paga") && !gastos.length) return "alivio";
  if (!gastos.length) return null;
  if (livre != null) {
    const antes = livre + soma;
    if (antes > 0.004 && soma >= SUSTO_MINIMO && soma >= antes * SUSTO_PARTE) return "susto";
  }
  if (m.cartoes?.ritmo) return null;
  return "feliz";
}
