// Correções pontuais nos dados do administrador, pedidas por ele. Cada uma roda uma vez só,
// entra em "Últimas alterações" e pode ser desfeita como qualquer lançamento.
import { computeAll } from "./finance";
import { money } from "./money";
import { datasetOf, ops } from "./repo";
import type { Doc, UndoOp } from "./store";

const RECEBER_NOV_DEZ = "2026-11-a-receber-para-dezembro";
/** Pedido em 29/11/2026: os R$ 1.350 a receber de novembro caem dia 1º de dezembro e contam em dezembro. */
const VALOR = 1350;

/** Precisa rodar alguma correção? (leitura só, para não gravar à toa) */
export function temMigracaoPendente(d: Doc, hoje: string): boolean {
  return !(d.migracoes ?? []).some((m) => m.startsWith(RECEBER_NOV_DEZ)) && hoje <= "2026-12-10";
}

/**
 * Passa para dezembro exatamente o que aparece "a receber" em novembro, só se o total for R$ 1.350.
 * Se a linha a receber for o "Saldo do mês anterior", quem vai é o ganho de outubro que está por trás dela.
 * Com qualquer outro total, não mexe em nada.
 */
export function aplicarMigracoes(d: Doc, hoje: string): boolean {
  if (!temMigracaoPendente(d, hoje)) return false;
  d.migracoes ??= [];
  const c = computeAll(datasetOf(d), hoje);
  const nov = c.months.find((m) => m.key === "2026-11");
  if (!nov || nov.aReceber < 0.005) {
    d.migracoes.push(`${RECEBER_NOV_DEZ}:nada-a-mover`);
    return true;
  }
  const ids: number[] = nov.incomes.filter((i) => !i.auto && i.falta > 0.004).map((i) => i.id);
  let total = nov.incomes.filter((i) => !i.auto && i.falta > 0.004).reduce((s, i) => s + i.falta, 0);
  const saldoAnterior = nov.incomes.find((i) => i.auto && i.falta > 0.004);
  if (saldoAnterior) {
    const out = c.months.find((m) => m.key === "2026-10");
    for (const i of out?.incomes ?? []) {
      if (!i.auto && i.falta > 0.004) {
        ids.push(i.id);
        total += i.falta;
      }
    }
  }
  if (Math.abs(total - VALOR) > 0.01 || Math.abs(nov.aReceber - VALOR) > 0.01) {
    d.migracoes.push(`${RECEBER_NOV_DEZ}:valor-diferente-${total.toFixed(2)}`);
    return true;
  }
  const undo: UndoOp[] = [];
  for (const id of ids) undo.push(...ops.moverGanho(d, id, "2026-12"));
  if (undo.length) ops.log(d, "app", `Ajuste: ${money(VALOR)} a receber de novembro passou para dezembro (cai dia 1º)`, undo);
  d.migracoes.push(RECEBER_NOV_DEZ);
  return true;
}
