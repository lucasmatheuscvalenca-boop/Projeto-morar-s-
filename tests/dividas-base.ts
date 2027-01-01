// A casa inventada das dívidas: sábado, 12 de dezembro de 2026. A conversa passa pelo app inteiro (gastos-base.ts), com um cérebro de mentira.
import { computeAll } from "../src/lib/finance";
import { livreDoMes } from "../src/lib/diaADia";
import { datasetOf, ops } from "../src/lib/repo";
import { saldoPeloAnotado } from "../src/lib/saldo";
import type { Divida } from "../src/lib/coordenador";
import type { Doc } from "../src/lib/store";
import { dela, HOJE, zerar, type Lido, type Mud } from "./gastos-base";

export const N = (itens: string | string[], campo: string, para: string, vale = ""): Mud & { vale: string } => ({ faz: "mudar", itens: [itens].flat(), campo, para, vale });
export const pagou = (item: string, para: string): Mud => ({ faz: "dividir", itens: [item], campo: "", para });
export const apaga = (item: string): Mud => ({ faz: "apagar", itens: [item], campo: "", para: "" });
export const P = (...mudancas: Mud[]): NonNullable<Lido> => ({ mudancas });
const EM = "2026-10-03T12:00:00.000Z";
const conta = (id: number, nome: string, valor: number, dia: number, inicio: string, parcelas: number | null) => ({ id, conta: nome, valor, inicio: `${inicio}-01`, parcelas, tipo: parcelas ? "Parcela" : "Fixa", dia, ordem: id, categoria: null });
/**
 * D1 Consignado: 6.000 a 2%, parcela de 400 (a conta que o app criou, dia 20). D2 Moto: 3.200 sem juros, 10 de 320 que já estavam nas contas
 * dela ("Moto", dia 8, já paga em dezembro). D3 Empréstimo da tia: 900, sem parcela. D4 Cheque especial: 1.500 a 8%, sem parcela.
 */
export async function casa(so?: string[], mais?: (d: Doc) => void) {
  await zerar((d) => {
    d.bills = []; d.recurring = [conta(41, "Consignado", 400, 20, "2026-10", 20), conta(42, "Moto", 320, 8, "2026-03", 20), conta(43, "Aluguel", 1200, 10, "2026-01", null)] as unknown as Doc["recurring"];
    d.recurringPaid = [{ recurringId: 41, month: "2026-10", pago: true }, { recurringId: 41, month: "2026-11", pago: true }, { recurringId: 42, month: "2026-10", pago: true }, { recurringId: 42, month: "2026-11", pago: true }, { recurringId: 42, month: "2026-12", pago: true }] as unknown as Doc["recurringPaid"];
    d.seq = { ...d.seq, recurring: 60, bill: 200 };
    const x = (id: string, nome: string, saldo: number, juros: number, o: Partial<Divida> = {}): Divida => ({ id: `div-${id}`, nome, saldo, juros, em: EM, comeco: saldo, mes: "2026-10", disseEm: EM, ...o });
    d.dividas = [x("con", "Consignado", 6000, 0.02, { parcela: 400, conta: 41 }), x("mot", "Moto", 3200, 0, { parcela: 320, conta: 42, suaConta: true, pagas: { "2026-12": 320 } }), x("tia", "Empréstimo da tia", 900, 0), x("che", "Cheque especial", 1500, 0.08)].filter((y) => !so || so.includes(y.nome));
    d.dividasPagas = []; mais?.(d);
  });
}
const c2 = (v: number) => Math.round(v * 100) / 100;
/** quanto falta de cada dívida, com a parcela */
export const devendo = async () => Object.fromEntries(((await dela()).dividas ?? []).map((x) => [x.nome, [x.saldo, x.parcela ?? 0]]));
/** o livre dos meses que vêm, o saldo na conta, os gastos com dívida e as contas em aberto de cada mês, até março */
export async function comoEsta() {
  const d = structuredClone(await dela()); ops.ensureMonth(d, "2027-03"); const c = computeAll(datasetOf(d), HOJE), meses = c.months.filter((m) => m.key >= "2026-12" && m.key <= "2027-03");
  return { livre: meses.map((m) => c2(livreDoMes(m).livre)), saldo: saldoPeloAnotado(d, c), gastos: d.bills.map((b) => `${b.conta} ${b.valor} ${b.month}`), contas: d.recurring.filter((r) => r.id !== 43).map((r) => `${r.conta} ${r.valor} dia ${r.dia} ${r.parcelas ?? "-"}x${r.fim ? ` até ${r.fim}` : ""}`), devendo: await devendo() };
}
