// Lista colada do banco, com qualquer número de linhas: o sinal de mais é entrada, e o de menos é saída. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sinal-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as never;

import { parseMessage } from "../src/lib/parser";
import { anotacaoClara } from "../src/lib/anotacaoClara";

const HOJE = "2026-12-14";
type Doc = import("../src/lib/store").Doc;
const lido = (t: string) => parseMessage(t, HOJE).map((i: any) => [i.kind, i.valor, i.descricao ?? i.de ?? null, i.data ?? null]);

test("o mais é entrada e o menos é saída, de uma a três linhas", () => {
  assert.deepEqual(lido("+500,00").map((x) => x.slice(0, 2)), [["recebimento", 500]]);
  assert.deepEqual(lido("-80,00").map((x) => x.slice(0, 2)), [["gasto", 80]]);
  for (const t of ["João Silva +500,00", "+ R$ 500,00 João Silva", "João Silva + 500,00", "João Silva\n+R$ 500,00"]) assert.deepEqual(lido(t).map((x) => x.slice(0, 3)), [["recebimento", 500, "João Silva"]], t);
  for (const t of ["João Silva +500,00\nMercado Azul -80,00", "+500,00 João Silva\n-80,00 Mercado Azul", "João Silva +500\nMercado Azul -80", "João Silva\n+R$ 500,00\nMercado Azul\n-R$ 80,00"])
    assert.deepEqual(lido(t).map((x) => x.slice(0, 3)), [["recebimento", 500, "João Silva"], ["gasto", 80, "Mercado Azul"]], t);
  assert.deepEqual(lido("João Silva +500,00\nMercado Azul -80,00\nUber -20,00").map((x) => x[0]), ["recebimento", "gasto", "gasto"]);
});

test("o dia da linha vale para a entrada e para a saída", () => {
  assert.deepEqual(lido("10/12 João Silva +500,00\n12/12 Mercado Azul -80,00").map((x) => [x[0], x[3]]), [["recebimento", "2026-12-10"], ["gasto", "2026-12-12"]]);
});

test("um dia à frente, sem o ano, é o que vem: não volta um ano, nem na virada", () => {
  const em = (hoje: string, t: string) => (parseMessage(t, hoje) as any[]).map((i) => [i.kind, i.data ?? null, i.dia ?? null, i.aPartirDe ?? null]);
  // ainda não aconteceu: a saída fica prevista, e a entrada fica para receber
  for (const t of ["13/12 LAVANDERIA AZUL -25,00", "13/12\nLAVANDERIA AZUL -25,00"]) assert.deepEqual(em("2026-12-12", t), [["gastoPrevisto", "2026-12-13", null, null]], t);
  assert.deepEqual(em("2026-12-12", "13/12 João Silva +25,00"), [["ganhoFixo", null, 13, null]]);
  assert.deepEqual(em("2026-12-30", "02/01 LAVANDERIA AZUL -25,00"), [["gastoPrevisto", "2027-01-02", null, null]]);
  assert.deepEqual(em("2026-12-30", "02/01 João Silva +25,00"), [["ganhoFixo", null, 2, "2027-01"]]);
  // depois da virada, dezembro é o que passou
  assert.deepEqual(em("2027-01-02", "28/12 LAVANDERIA AZUL -25,00"), [["gasto", "2026-12-28", null, null]]);
  assert.deepEqual(em("2027-01-02", "28/12 João Silva +25,00"), [["recebimento", "2026-12-28", null, null]]);
  // com o ano escrito, vale o ano; longe para a frente, é o que passou
  assert.deepEqual(em("2026-12-12", "13/12/2025 LAVANDERIA AZUL -25,00"), [["gasto", "2025-12-13", null, null]]);
  assert.deepEqual(em("2027-01-02", "15/06 LAVANDERIA AZUL -25,00"), [["gasto", "2026-06-15", null, null]]);
  // e dito com verbo: "recebi", com o dia errado, é de hoje
  assert.deepEqual(em("2026-12-12", "recebi 25 do João 13/12"), [["recebimento", null, null, null]]);
});

test("o salário na lista não vira conta nem ganho de todo mês", () => {
  const r = lido("10/12 João Silva +500,00\n11/12 Salário +2.000,00\n11/12 Luz -90,00");
  assert.deepEqual(r.map((x) => x.slice(0, 2)), [["recebimento", 500], ["recebimento", 2000], ["gasto", 90]]);
});

test("o mais que não é entrada continua como era", () => {
  assert.deepEqual(lido("mercado 50\n+20 pão").map((x) => x[0]), ["gasto", "gasto"]);
  assert.equal(lido("Disney + 43,90")[0][0], "gasto");
  // uma soma não é uma entrada
  assert.ok(lido("mercado 80 + 20").every((x) => x[0] !== "recebimento"));
  // dinheiro que só mudou de lugar não é ganho nem gasto
  assert.ok(lido("Resgate CDB +1.000,00").every((x) => x[0] !== "recebimento" && x[0] !== "gasto"));
});

test("com sinal e centavos, está claro: não precisa de ninguém para entender", () => {
  const t = "João Silva +500,00\nMercado Azul -80,00";
  assert.equal(anotacaoClara(t, parseMessage(t, HOJE)), true);
});

test("na conversa, sem o Claude: a entrada vira ganho e a saída vira gasto", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const id = (await criarUsuario("Pessoa 1", "sinal1", "senha-teste-123")).usuario!.id;
  await comUsuario(id, async () => {
    await mutate((d: Doc) => { d.comecoFeito = d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.months = [{ key: "2026-12", guardado: null }]; });
    await runText("João Silva +500,00\nMercado Azul -80,00", { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(`${HOJE}T15:00:00Z`) } as never);
    const d = await readDoc();
    assert.deepEqual(d.incomes.filter((i) => !i.auto).map((i) => [i.descricao, i.ganhoManual, i.status]), [["João Silva", 500, "Recebido"]]);
    assert.deepEqual(d.bills.map((b) => [b.conta, b.valor]), [["Mercado Azul", 80]]);
  });
});
