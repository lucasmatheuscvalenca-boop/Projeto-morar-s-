// Os totais do app numa linha só, para conferir a operação pelo registro da Vercel sem abrir a Gestão.
// Só contas do app inteiro: nenhum nome, telefone, código de presente ou valor de ninguém.
import { cupomDoPar, usoDoCupom } from "./acesso";
import { aiState } from "./config";
import { monthKeyOf, todayISO } from "./dates";
import { linhaDaEscuta } from "./escuta";
import { resumoDasLeituras } from "./revisor";
import type { Doc } from "./store";
import { COTA_GRATIS } from "./whatsapp";

export function linhaDaConferencia(d: Doc, hoje = todayISO()): string {
  const mes = monthKeyOf(hoje);
  const ai = aiState(d, hoje);
  const usd = (n: number) => `US$ ${n.toFixed(2)}`;
  const semCusto = (d.venda?.cupons ?? []).filter((c) => c.semCusto);
  const doPar = cupomDoPar(d);
  const l = resumoDasLeituras(d.aiUsage.leituras);
  return [
    `whatsapp ${mes}: ${d.zapMes?.mes === mes ? d.zapMes.n : 0} de ${COTA_GRATIS}`,
    `claude: ${usd(ai.gasto)} de ${usd(ai.limit)} (${ai.periodo}), ${usd(d.aiUsage.byMonth[mes] ?? 0)} no mês, ${d.aiUsage.calls} leituras, ${ai.ligado ? "ligado" : ai.motivo}`,
    linhaDaEscuta(d, hoje),
    `cupom dos grupos: ${doPar ? usoDoCupom(doPar) : "não achei"}`,
    `presentes sem custo: ${semCusto.length}, ${semCusto.filter((c) => !c.usos.length).length} sem usar`,
    l ? `leituras: ${l.n}, no meio ${l.meio} s, a maior ${l.maior} s, revisadas ${l.revisadas}, corrigidas ${l.corrigidas}, a conta fechou em ${l.fechou} de ${l.comProva}` : "leituras: nenhuma ainda",
  ].join(" | ");
}
