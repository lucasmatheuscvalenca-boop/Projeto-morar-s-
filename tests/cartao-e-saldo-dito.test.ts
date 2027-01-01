// "Tenho 3000 na conta", "paguei a luz ontem", "foi no cartão" (última conferência do pedido 348, em 1/1): os R$ 200 da luz foram para a fatura, e o
// saldo que a pessoa viu no banco não pode mudar. O app somava os 200 de volta, como se a luz já tivesse saído dele, e dizia 3.200. Dados inventados.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, pessoa, type Doc } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const JAN = "2027-01", HOJE = "2027-01-13";
const ini = (d: Doc) => {
  d.comecoFeito = "2026-12-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = ["2026-12", JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = ["2026-12", JAN].map((m, i) => ganho(i + 1, m, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Luz", 200, 10, { inicio: "2026-12-01" }), conta(12, "Internet", 100, 20, { inicio: "2026-12-01" })];
  d.recurringPaid = [11, 12].map((recurringId) => ({ recurringId, month: "2026-12", pago: true, paidAt: "2026-12-20T12:00:00Z" }));
  d.settings.cartao = { nome: "Cartão", fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" } as never;
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};

test("o saldo que ela viu no banco não muda quando a conta passa para o cartão", async () => {
  const errados: string[] = [];
  for (const [falas, certo] of [
    [["tenho 3000 na conta", "paguei a luz ontem", "foi no cartão"], 3000],
    [["tenho 3000 na conta", "paguei a luz ontem", "a luz eu passei no crédito"], 3000],
    [["tenho 3000 na conta", "paguei a luz ontem", "desfazer", "paguei a luz no cartão"], 3000],
    [["tenho 3000 na conta", "paguei a luz ontem", "não paguei a luz", "paguei a luz no cartão"], 3000],
    [["tenho 3000 na conta", "paguei a luz no cartão"], 3000],
    // paga pela conta do banco depois do saldo, aí sim sai dele; e de ontem, o banco já não mostrava
    [["tenho 3000 na conta", "paguei a internet agora no pix"], 2900],
    [["tenho 3000 na conta", "paguei a luz ontem"], 3000],
  ] as [string[], number][]) await pessoa(ini, HOJE, async (f) => {
    for (const x of falas) await f.diz(x);
    const s = (await f.foto()).saldo; if (Math.abs((s ?? 0) - certo) > 0.004) errados.push(`${falas.join(" > ")}: ${s}, certo ${certo}`);
  });
  assert.deepEqual(errados, []);
});
