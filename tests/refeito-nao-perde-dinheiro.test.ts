// "Foi no pix" refaz a última anotação, e o dinheiro não pode sumir no caminho. Achados na conferência final da jun47. Tudo inventado, sem rede.
import assert from "node:assert/strict";
import { it } from "node:test";
import { conta, ganho, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01", DESDE = { inicio: "2026-12-01" };
const abre = (fn: (f: Pessoa) => Promise<void>) => pessoa((d) => {
  d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = [DEZ, JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [ganho(1, DEZ, "Salário", 3000, 3, "Recebido", { tipo: "Fixo" }), ganho(2, JAN, "Salário", 3000, 3, "Recebido", { tipo: "Fixo" })];
  d.recurring = [conta(11, "Luz", 200, 10, DESDE)]; d.recurringPaid = []; d.bills = [gasto(42, DEZ, "Mercado", 1900, 10)];
  d.settings.cartao = { id: "nu", nome: "Nubank", fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" } as never;
  d.dividas = [{ id: "t1", nome: "Tia", saldo: 2000, juros: 0, em: "2026-11-10T12:00:00.000Z", comeco: 3000 }] as never; d.dividasPagas = [];
  d.seq = { ...d.seq, income: 80, bill: 80, recurring: 80, action: 80 };
}, "2026-12-31", async (f) => { await f.dia("2027-01-05", 12); await fn(f); });
const ve = async (f: Pessoa) => { const d = await f.ler(); return { saldo: (await f.foto()).saldo, tia: d.dividas![0].saldo, pagas: d.recurringPaid.filter((p) => p.pago).map((p) => `${p.month}${p.noCartao == null ? "" : d.bills.some((b) => b.id === p.noCartao) ? " cartão" : " sem a compra"}`).join(), gastos: d.bills.filter((b) => b.id !== 42).map((b) => `${b.conta} ${b.valor}${b.noCartao ? " cartão" : ""}`).join() }; };
const volta = async (f: Pessoa, falas: string[]) => { const fotos = [await ve(f)]; for (const x of falas) { await f.diz(x); fotos.push(await ve(f)); } const fim = fotos.at(-1)!; for (let i = fotos.length - 2; i >= 0; i--) { await f.diz("desfazer"); assert.deepEqual(await ve(f), fotos[i], `desfazer ${i}`); } return fim; };

it("trocou o mês, corrigiu o valor e disse \"foi no pix\": dezembro continua em aberto, e os 190 saem da conta", () => abre(async (f) => {
  const { saldo } = await ve(f);
  assert.deepEqual(await volta(f, ["paguei a luz no cartão", "era a de janeiro", "não, foram 190", "foi no pix"]), { saldo: saldo! - 190, tia: 2000, pagas: JAN, gastos: "" });
}));
it("dois pagamentos iguais seguidos, e \"foi no pix\": os dois continuam anotados, e a dívida bate com eles", () => abre(async (f) => {
  const { saldo } = await ve(f);
  assert.deepEqual(await volta(f, ["paguei 500 da tia", "paguei 500 da tia", "foi no pix"]), { saldo: saldo! - 1000, tia: 1000, pagas: "", gastos: "Dívida: Tia 500,Dívida: Tia 500" });
}));
it("dois cafés iguais, e \"foi no pix\": o segundo não some", () => abre(async (f) => {
  const { saldo } = await ve(f);
  assert.deepEqual(await volta(f, ["café 5", "outro café 5", "foi no pix"]), { saldo: saldo! - 10, tia: 2000, pagas: "", gastos: "Café 5,Café 5" });
}));
