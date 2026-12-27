// "corrige comissão para 400", sem o Claude: é o ganho que está anotado, e nunca um gasto chamado "Corrige comissão".
// Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "corrige-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as never;

import { parseMessage } from "../src/lib/parser";
import { lerFontes } from "../src/lib/fontes";
import { ganhosDitos } from "../src/lib/qualGanho";

const HOJE = "2026-12-14";
type Doc = import("../src/lib/store").Doc;
let n = 0;
/** A conversa inteira de uma pessoa inventada: cada frase, uma depois da outra. */
async function pessoa(ganhos: [string, number][], fn: (h: { diz: (t: string) => Promise<string>; doc: () => Promise<Doc> }) => Promise<void>): Promise<void> {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const id = (await criarUsuario(`Pessoa ${++n}`, `corrige${n}`, "senha-teste-123")).usuario!.id;
  await comUsuario(id, async () => {
    await mutate((d) => {
      d.comecoFeito = d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = ganhos.map(([descricao, v], i) => ({ id: i + 1, month: "2026-12", descricao, tipo: descricao === "Salário" ? "Fixo" : "Extra", valorSistema: null, ganhoManual: v, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: i, dia: 20 })) as Doc["incomes"];
      d.seq = { ...d.seq, income: 50, bill: 50 };
    });
    await fn({ doc: readDoc, diz: async (t) => (await runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(`${HOJE}T15:00:00Z`) } as never)).reply });
  });
}
const valores = (d: Doc) => d.incomes.map((i) => [i.descricao, i.ganhoManual]);

test("corrige o ganho com esse nome, dito de vários jeitos", async () => {
  for (const [frase, esperado] of [
    ["corrige comissão para 400", [["Salário", 4000], ["Comissão", 400]]],
    ["muda a comissão para 400", [["Salário", 4000], ["Comissão", 400]]],
    ["corrige a comissão de 300 para 400", [["Salário", 4000], ["Comissão", 400]]],
    ["corrige o salário para 2.900", [["Salário", 2900], ["Comissão", 300]]],
    ["muda meu salário para 2900", [["Salário", 2900], ["Comissão", 300]]],
  ] as const) await pessoa([["Salário", 4000], ["Comissão", 300]], async (h) => {
    assert.match(await h.diz(frase), /^Corrigi o ganho \*/, frase);
    const d = await h.doc();
    assert.deepEqual(valores(d), esperado, frase);
    assert.equal(d.bills.length, 0, frase);
  });
});

test("não há ganho com esse nome: diz que não achou e não grava nada", async () => {
  await pessoa([["Salário", 4000]], async (h) => {
    const era = await h.doc();
    assert.match(await h.diz("corrige comissão para 400"), /^Não achei “comissão” em dezembro/);
    const d = await h.doc();
    assert.deepEqual([d.bills, d.incomes], [era.bills, era.incomes]);
  });
});

test("duas com o mesmo nome: pergunta qual, e a resposta sugerida funciona", async () => {
  await pessoa([["Comissão", 300], ["Comissão", 500]], async (h) => {
    assert.match(await h.diz("corrige comissão para 400"), /^Achei mais de um:/);
    assert.deepEqual(valores(await h.doc()), [["Comissão", 300], ["Comissão", 500]]);
    await h.diz("corrige comissão de 300 para 400");
    assert.deepEqual(valores(await h.doc()), [["Comissão", 400], ["Comissão", 500]]);
    assert.equal((await h.doc()).bills.length, 0);
  });
});

test("\"comissão\" são todas as comissões; \"comissão da Ana\" é só a dela", () => {
  const g = [{ nome: "Comissão da Ana", c: true }, { nome: "Comissão do Bruno", c: false }, { nome: "Carla", c: true }, { nome: "Salário", c: false }];
  const quais = (dito: string) => ganhosDitos(dito, g, (x) => x.c)?.map((x) => x.nome) ?? null;
  assert.deepEqual(quais("comissão"), ["Comissão da Ana", "Comissão do Bruno", "Carla"]);
  assert.deepEqual(quais("comissão da Ana"), ["Comissão da Ana"]);
  assert.deepEqual(quais("comissão da Diana"), []);
  assert.deepEqual(quais("salário"), ["Salário"]);
  assert.equal(quais("aluguel que recebo"), null);
});

test("o leitor: o valor de antes, o mês, e o que não é para corrigir assim", () => {
  const um = (t: string) => { const r = parseMessage(t, HOJE); assert.equal(r.length, 1, t); return r[0] as any; };
  const lido = (t: string) => { const i = um(t); return [i.kind, i.alvo, i.descricao, i.valor, i.mes, i.valorNovo]; };
  assert.deepEqual(lido("corrige comissão da Ana de 300 para 400"), ["corrigir", "ganho", "comissão da Ana", 300, null, 400]);
  assert.deepEqual(lido("corrige o salário de novembro para 2.900"), ["corrigir", "ganho", "salário", null, "2026-11", 2900]);
  assert.deepEqual(lido("corrige mercado de 40 para 50"), ["corrigir", null, "mercado", 40, null, 50]);
  // o salário de outra pessoa; o valor ou o dia? E o que falta dizer nunca vira um gasto
  for (const t of ["muda o salário dela para 2000", "muda o salário da minha esposa para 2400", "muda o salário para 10", "muda o dia do salário para 10", "corrige a meta da comissão para 400", "corrige mercado de 40"]) assert.equal(um(t).kind, "desconhecido", t);
  // "muda" e "ajuste" que são compras continuam compras
  for (const t of ["muda de manjericão 12", "alteração da calça 30"]) assert.equal(um(t).kind, "gasto", t);
  // não é um jeito novo de receber
  assert.equal(lerFontes("muda a comissão para 400"), null);
});
