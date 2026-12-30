// Perguntas de uma linha com resposta de uma linha: "pedi muito delivery?" e "trabalhei, mereço?".
import { categoriaValida, falaDeEntrega, temNoNome } from "./categorias";
import { semOQueNaoCaiu } from "./coordenador";
import { monthKeyOf, monthName } from "./dates";
import { FALTA_GANHO, hojeDoMes, livreDoMes, semGanhoNoMes, sobraDoMes } from "./diaADia";
import type { MonthView } from "./finance";
import { money, r2 } from "./money";
import { diaDeCair, type Aperto } from "./projecao";

/** Quantos pedidos de entrega no mês, e quanto deu. Null: ela não perguntou de delivery (ou tem uma categoria com esse nome). */
export function entregasTexto(m: MonthView, filtro: string | undefined, today: string, proprias?: readonly string[]): string | null {
  if (!filtro || !falaDeEntrega(filtro) || categoriaValida(filtro, proprias)) return null;
  const agora = m.key === monthKeyOf(today), quando = agora ? "este mês" : `em ${monthName(m.key).toLowerCase()}`;
  const saiu = [...m.avulsas.filter((b) => !b.fatura && b.pago), ...m.comprasCartao.filter((b) => !b.ajusteFatura)];
  const xs = saiu.filter((b) => b.valor > 0 && temNoNome(b.conta, filtro));
  const soma = (l: typeof saiu) => money(r2(l.reduce((a, b) => a + b.valor, 0)));
  if (xs.length) return `*${xs.length} ${xs.length === 1 ? "pedido" : "pedidos"}* ${quando}${agora ? ", contando hoje" : ""}: *${soma(xs)}*.`;
  const comida = saiu.filter((b) => b.cat === "Alimentação");
  return `Não achei entrega anotada ${quando}${comida.length ? `. Em Alimentação foram *${soma(comida)}*.` : ", nem nada em Alimentação."}`;
}

/** "trabalhei, mereço?": até quanto dá hoje; quando não dá, a verdade, sem bronca. */
export function merecoTexto(m: MonthView, today: string, aperto: Aperto | null): string {
  if (semGanhoNoMes(m, today)) return `Merece. ${FALTA_GANHO}`;
  const h = hojeDoMes(m, today, undefined, aperto), { livre } = livreDoMes(m), { sobra } = sobraDoMes(m);
  const DE_GRACA = "Hoje, um mimo que não custa nada?";
  if (sobra < -0.004) return `Merece, sim. Só que este mês está no vermelho: faltam *${money(-sobra)}* para pagar tudo. ${DE_GRACA}`;
  const resta = r2(h.limite - h.gasto);
  if (resta > 0.004) return `Merece, até *${money(resta)}* hoje.`;
  if (livre <= 0.004) return `Merece, sim. Só que o livre deste mês acabou${sobra > 0.004 ? ", e o que sobra está separado para guardar" : ""}. ${DE_GRACA}`;
  if (h.limite <= 0.004 && aperto?.naoCaiu) return `Merece, sim. Só que, ${semOQueNaoCaiu(aperto.naoCaiu)}, não há folga agora. ${DE_GRACA}`;
  if (h.limite <= 0.004) return `Merece, sim. Só que o que está na conta já tem destino até o dinheiro cair${diaDeCair(aperto, today) ? `, dia ${diaDeCair(aperto, today)}` : ""}. ${DE_GRACA}`;
  return `Merece, sim. Só que o de hoje já foi: saíram *${money(h.gasto)}*, e dava *${money(h.limite)}*.${h.dias > 1 && h.porDia > 0.004 ? " Amanhã tem mais." : ""}`;
}
