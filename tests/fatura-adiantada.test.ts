// Adiantar uma fatura que ainda não fechou nunca dá ela como paga: a previsão continua, e falta a previsão menos o que já foi. Por ora, só
// na conta de mentira do modo teste (`testeN`): para os outros, o app segue como estava.
process.env.TZ = "America/Sao_Paulo";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { computeAll } from "../src/lib/finance";
import { contasAbertasDoMes } from "../src/lib/contasAbertas";
import { datasetOf, ops } from "../src/lib/repo";
import { emptyDoc, type Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fatura-adiantada-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

const HOJE = "2026-12-12";
/** Fatura que fecha dia 10 e vence dia 20: a de janeiro está aberta, com uma compra de `comprado` e (ou não) a previsão da conta fixa. */
function conta(comprado: number, previsao: number | null): Doc {
  const d = emptyDoc();
  d.testeN = 1;
  d.settings.cartao = { fechamento: 10, vencimento: 20, limite: null, desde: "2026-08-01", nome: "Cartão" };
  d.months = ["2026-11", "2026-12", "2027-01"].map((key) => ({ key, guardado: null }));
  ops.addBill(d, { month: "2026-12", conta: "Fone", tipo: "Variável", dia: 11, valor: comprado, pago: true, noCartao: true, origem: "app" });
  if (previsao) ops.addRecurring(d, { conta: "Fatura do cartão", valor: previsao, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 20 });
  d.faturasPagas = { "2026-11": true, "2026-12": true };
  return d;
}
const jan = (d: Doc, hoje = HOJE) => computeAll(datasetOf(d), hoje).months.find((m) => m.key === "2027-01")!;
/** Manda a frase na conta `d`, que passa a ser a de depois. */
async function diz(d: Doc, frase: string, hoje = HOJE): Promise<string> {
  const { comUsuario, TESTE } = await import("../src/lib/store");
  return d.testeN ? comUsuario(TESTE, () => falar(d, frase, hoje)) : falar(d, frase, hoje);
}
async function falar(d: Doc, frase: string, hoje: string): Promise<string> {
  const { mutate, readDoc } = await import("../src/lib/store"), { runText } = await import("../src/lib/commands");
  await mutate((x) => { for (const k of Object.keys(x)) if (k !== "rev") delete (x as unknown as Record<string, unknown>)[k]; Object.assign(x, structuredClone({ ...d, rev: x.rev })); });
  const r = await runText(frase, { source: "whatsapp", today: hoje, hora: 10 } as never);
  Object.assign(d, structuredClone(await readDoc()));
  return r.reply;
}

for (const verbo of ["adiantei", "paguei"]) for (const [comprado, previsao, paga] of [[49.9, 346.8, 53.2], [40, 500, 40], [120, 300, 299], [80, 90, 200]])
  test(`${verbo} ${paga} da fatura de janeiro (${comprado} anotados, previsão ${previsao})`, async () => {
    const d = conta(comprado, previsao), antes = jan(d), r = await diz(d, `${verbo} ${String(paga).replace(".", ",")} da fatura de janeiro`), m = jan(d);
    const total = Math.max(previsao, paga);
    assert.equal(m.contas, total, "a previsão continua contando"); assert.equal(m.pago, paga);
    assert.equal(m.aPagar, Math.round((total - paga) * 100) / 100); assert.equal(m.restantePrevisto, Math.round((antes.restantePrevisto - (total - previsao)) * 100) / 100);
    assert.match(r, /adiantado/); assert.doesNotMatch(r, /^Paga:/m);
    if (total > paga) assert.ok(r.includes((total - paga).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })), r);
    // ninguém é cobrado de R$ 0,00
    assert.ok(contasAbertasDoMes(m).every((a) => a.valor > 0.004));
  });

test("adiantar de novo soma, a compra nova entra, e só fechada ela fica paga", async () => {
  const d = conta(49.9, 346.8);
  await diz(d, "adiantei 53,20 da fatura de janeiro"); await diz(d, "adiantei 100 da fatura de janeiro");
  assert.deepEqual([jan(d).pago, jan(d).aPagar], [153.2, 193.6]);
  const sem = conta(49.9, null);
  await diz(sem, "adiantei 60 da fatura de janeiro");
  assert.deepEqual([jan(sem).pago, jan(sem).aPagar], [60, 0]);
  ops.addBill(sem, { month: "2026-12", conta: "Livro", tipo: "Variável", dia: 15, valor: 30.1, pago: true, noCartao: true, origem: "app" });
  assert.deepEqual([jan(sem).pago, jan(sem).aPagar], [60, 20]);
  assert.equal(jan(sem, "2027-01-11").aPagar, 20);
});

test("fora do modo teste, por ora, adiantar tudo que já foi comprado continua fechando a fatura do mês que vem", async () => {
  const d = conta(49.9, 346.8);
  delete d.testeN;
  const r = await diz(d, "adiantei 53,20 da fatura de janeiro"), m = jan(d);
  assert.doesNotMatch(r, /do previsto/); assert.deepEqual([m.contas, m.pago, m.aPagar], [49.9, 49.9, 0]);
});
