// "Comprei um livro de 64 no cartão", "não foi no cartão, foi no débito" e "desfazer": a compra no cartão volta, e o dinheiro não some dos dois
// lugares. Fatura, parcelas, saldo, guardado e livre ficam como eram antes da correção. Nomes e valores inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "desfazer-refeito-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

type D = any;
const HOJE = "2026-12-12", liso = (t: unknown) => String(t ?? "").replace(/\u00a0/g, " ").replace(/\*/g, "");
async function pessoa(): Promise<void> {
  const { mutate } = await import("../src/lib/store"), { ops } = await import("../src/lib/repo");
  await mutate((d: D) => {
    for (const k of ["bills", "incomes", "months", "recurring", "recurringPaid", "conversa", "actions", "saldos"]) d[k] = [];
    for (const k of ["ultimaCompra", "esperando", "perguntaCartao", "listaPendente", "pixDaCompra"]) delete d[k];
    d.dicas = { vistas: [], desligadas: true }; d.zapVideo = "x"; d.comecoFeito = d.settings.comecoEm = "2026-12-01"; d.settings.metaGuardar = 0.1; d.settings.guardarEscolha = "x";
    ops.ensureMonth(d, "2026-12"); d.incomes = [];
    ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null, dia: 5 } as never);
    ops.addBill(d, { month: "2026-12", conta: "Cinema", tipo: "Variável", dia: 8, valor: 40, pago: true, noCartao: true, origem: "app", parcelas: null, forma: "credito" } as never);
    d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Cartão" };
  });
}
const manda = async (t: string): Promise<string> => { const { runText } = await import("../src/lib/commands"); return liso((await runText(t, { source: "whatsapp", today: HOJE, hora: 12 } as never)).reply); };
const doc = async (): Promise<D> => structuredClone(await (await import("../src/lib/store")).readDoc());
/** o dinheiro dela, inteiro: tudo o que está guardado (menos a conversa e o registro) e o que o app calcula disso */
async function dinheiro(): Promise<D> {
  const d = await doc(), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), c = computeAll(datasetOf(d), HOJE);
  for (const k of ["actions", "conversa", "escuta", "atividade", "seq", "rev", "sent", "dicas", "pixDaCompra", "esperando"]) delete d[k];
  d.bills.sort((a: D, b: D) => a.id - b.id);
  return structuredClone([d, c.months.map((m: D) => [m.key, m.livre, m.gastos, m.aPagar, m.avulsas.map((b: D) => [b.conta, b.valor])]), c.overview]);
}
const quais = async () => (await doc()).bills.map((b: D) => [b.conta, b.valor, b.noCartao ? "cartão" : b.forma ?? "-", b.parcelas ?? 1].join(" ")).sort();

for (const [antes, corrige, ficou] of [
  ["livro 64 no cartão", "foi no débito", "Livro 64 debito 1"],
  ["livro 64 no cartão", "foi no pix", "Livro 64 pix 1"],
  ["livro 64 no débito", "foi no cartão", "Livro 64 cartão 1"],
  ["livro 90 no cartão", "foi em 3x", "Livro 90 cartão 3"],
  ["livro 90 no cartão em 3x", "foi no débito", "Livro 90 debito 1"],
] as const) test(`"${antes}", "${corrige}" e "desfazer": volta tudo como estava antes da correção`, async () => {
  await pessoa(); const zero = await dinheiro(); await manda(antes); const era = await dinheiro(), eram = await quais(); assert.equal(eram.length, 2);
  await manda(corrige); assert.deepEqual(await quais(), ["Cinema 40 cartão 1", ficou].sort());
  const r = await manda("desfazer"); assert.deepEqual(await quais(), eram, r); assert.deepEqual(await dinheiro(), era, r); assert.match(r, /^Desfeito: Anotado: R\$ \d+,00[^\n]* · Livro[^\n]*\nVoltou o de antes: R\$ \d+,00[^\n]* · Livro/);
  // e outro "desfazer" tira a anotação de antes, como sempre
  assert.doesNotMatch(await manda("desfazer"), /Voltou o de antes/); assert.deepEqual(await dinheiro(), zero);
});

test("corrigido duas vezes: cada 'desfazer' volta uma; e 'apaga o último' tira o gasto de vez, sem trazer o de antes", async () => {
  await pessoa(); const zero = await dinheiro(); await manda("livro 64 no cartão"); const cartao = await dinheiro(); await manda("foi no débito"); const debito = await dinheiro();
  await manda("foi em 2x"); assert.equal((await quais()).length, 2); await manda("desfazer"); assert.deepEqual(await dinheiro(), debito); await manda("desfazer"); assert.deepEqual(await dinheiro(), cartao); await manda("desfazer"); assert.deepEqual(await dinheiro(), zero);
  await manda("livro 64 no cartão"); await manda("foi no débito"); const r = await manda("apaga o último"); assert.doesNotMatch(r, /Voltou o de antes/); assert.deepEqual(await quais(), ["Cinema 40 cartão 1"], r);
});

test("com o saldo do banco conferido, e pelo botão Desfazer do cartão da conversa: também volta", async () => {
  await pessoa(); await manda("tenho 2.000 na conta"); await manda("livro 64 no débito"); const era = await dinheiro(); await manda("foi no cartão"); assert.notDeepEqual(await dinheiro(), era);
  const { desfazerDoCartao, proximoADesfazer } = await import("../src/lib/desfazerCartao"), { mutate } = await import("../src/lib/store");
  assert.ok(await mutate((d) => desfazerDoCartao(d, proximoADesfazer(d)!.id))); assert.deepEqual(await dinheiro(), era);
});
