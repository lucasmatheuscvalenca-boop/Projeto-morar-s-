// Conferência do saldo depois de colar o extrato: os gastos de dias anteriores à primeira conferência já estavam
// no saldo que o banco mostrou e não saem de novo. Dados fictícios.
// O relógio fica parado em 7/12 (o "hoje" do teste): com o relógio real, o teste quebrava no dia seguinte.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "saldo-extrato-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("sem rede nos testes"); }) as typeof fetch;
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T15:00:00.000Z") });

async function cenario(login: string, antes: (d: any, ops: any) => void) {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(login, login, "senha-de-teste-123");
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null } as never);
      ops.addBill(d, { month: "2026-12", conta: "Mercado", dia: 2, valor: 200, pago: true } as never);
      antes(d, ops);
    });
    mock.timers.tick(15);
    // depois da conferência: cola o extrato com dois Ubers de dias antes dela e anota a padaria de hoje
    await mutate((d) => {
      ops.addBill(d, { month: "2026-12", conta: "Uber", dia: 1, valor: 40, pago: true, origem: "extrato" } as never);
      ops.addBill(d, { month: "2026-12", conta: "Uber", dia: 3, valor: 60, pago: true, origem: "extrato" } as never);
      ops.addBill(d, { month: "2026-12", conta: "Padaria", dia: 7, valor: 30, pago: true } as never);
    });
    // o banco hoje: 1000 da conferência menos a padaria (os Ubers já tinham saído antes)
    return (await runText("saldo 970", { source: "app", today: "2026-12-07" })).reply;
  });
}

test("primeira conferência e o extrato colado depois: os gastos de antes não saem duas vezes", async () => {
  const reply = await cenario("ana", (d) => {
    d.saldos = [{ em: new Date().toISOString(), saldo: 1000, recebido: 3000, pago: 200, guardado: 0, diferenca: null }];
  });
  assert.match(reply, /^Bateu: o app esperava R\$ 970,00/);
});

test("com a diferença lançada, o gasto anotado depois avisa que pode estar duas vezes", async () => {
  const reply = await cenario("bia", (d, ops) => {
    ops.addBill(d, { month: "2026-12", conta: "Gasto não anotado (conferência do saldo)", dia: 2, valor: 100, pago: true } as never);
    d.saldos = [{ em: new Date().toISOString(), saldo: 1000, recebido: 3000, pago: 300, guardado: 0, diferenca: -100, lancada: true }];
  });
  assert.match(reply, /Diferença: \*R\$ 100,00\*/);
  assert.match(reply, /anotado duas vezes/);
});
