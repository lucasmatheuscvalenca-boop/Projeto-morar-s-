// Correções pontuais nos dados do administrador, pedidas por ele. Cada uma roda uma vez só,
// entra em "Últimas alterações" e pode ser desfeita como qualquer lançamento.
import { computeAll } from "./finance";
import { money } from "./money";
import { fecharMes } from "./fechar";
import { datasetOf, ops } from "./repo";
import type { Doc, UndoOp } from "./store";

const RECEBER_NOV_DEZ = "2026-11-a-receber-para-dezembro";
/** Pedido em 29/11/2026: os R$ 1.350 a receber de novembro caem dia 1º de dezembro e contam em dezembro. */
const VALOR = 1350;

/** Pedido em 01/12/2026: "gastei todo o dinheiro de novembro, fiquei zerado" virou saldo do banco R$ 0 por engano. */
const ZERADO_NOV = "2026-11-zerado-fechar-novembro";

const feita = (d: Doc, id: string) => (d.migracoes ?? []).some((m) => m.startsWith(id));
const pendenteReceber = (d: Doc, hoje: string) => !feita(d, RECEBER_NOV_DEZ) && hoje <= "2026-12-10";
const pendenteZerado = (d: Doc, hoje: string) => !feita(d, ZERADO_NOV) && hoje >= "2026-12-01" && hoje <= "2026-12-10";

/** Precisa rodar alguma correção? (leitura só, para não gravar à toa) */
export function temMigracaoPendente(d: Doc, hoje: string): boolean {
  return pendenteReceber(d, hoje) || pendenteZerado(d, hoje);
}

export function aplicarMigracoes(d: Doc, hoje: string): boolean {
  let mudou = false;
  if (pendenteReceber(d, hoje)) mudou = receberNovDez(d, hoje) || mudou;
  if (pendenteZerado(d, hoje)) mudou = zeradoNovembro(d, hoje) || mudou;
  return mudou;
}

/**
 * A mensagem de 30/11 à noite ("gastei todo o dinheiro de novembro e fiquei zerado") foi lida como o saldo do banco
 * (R$ 0,00), o que atrapalharia a próxima conferência. Tira só esse registro e fecha novembro como ele disse:
 * o livre que sobrava vira "Gastos não anotados de novembro" (dá para desfazer).
 */
function zeradoNovembro(d: Doc, hoje: string): boolean {
  d.migracoes ??= [];
  const antes = d.saldos.length;
  d.saldos = d.saldos.filter(
    (x) => !(Math.abs(x.saldo) < 0.005 && !x.bancos?.length && x.diferenca == null && x.em >= "2026-12-01T01:40:00.000Z" && x.em <= "2026-12-01T02:20:00.000Z"),
  );
  const tirouSaldo = d.saldos.length < antes;
  const { valor, undo } = fecharMes(d, "2026-11", hoje, "gasto");
  if (undo.length) ops.log(d, "app", `Novembro fechado: ${money(valor)} gastos sem anotar`, undo);
  const partes: string[] = [];
  if (tirouSaldo) partes.push("Corrigi a sua mensagem de ontem à noite: ela não era o saldo do banco, então tirei aquele R$ 0,00 da conferência.");
  if (valor > 0.005) partes.push(`Fechei novembro como você disse: os *${money(valor)}* que sobravam entraram como *Gastos não anotados de novembro* (Outros), e o livre de novembro ficou zerado. Se não for isso, mande *desfazer*.`);
  if (partes.length) {
    partes.push("Dezembro já é o mês atual: é só anotar o dia a dia aqui. Nos próximos meses, basta mandar *fechar o mês*, ou responder à pergunta que aparece no Mês nos primeiros dias.");
    d.conversa = [...d.conversa, { de: "banqueiro" as const, texto: partes.join("\n\n"), at: new Date().toISOString(), via: "app" as const }].slice(-120);
  }
  d.migracoes.push(`${ZERADO_NOV}:${tirouSaldo ? "tirou-saldo" : "sem-saldo"}:${valor.toFixed(2)}`);
  return true;
}

/**
 * Passa para dezembro exatamente o que aparece "a receber" em novembro, só se o total for R$ 1.350.
 * Se a linha a receber for o "Saldo do mês anterior", quem vai é o ganho de outubro que está por trás dela.
 * Com qualquer outro total, não mexe em nada.
 */
function receberNovDez(d: Doc, hoje: string): boolean {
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
