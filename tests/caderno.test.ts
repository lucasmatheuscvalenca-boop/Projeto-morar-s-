// A foto do caderno: cada linha vira um lançamento, conferido antes de gravar. (O Claude aqui é de mentira.)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "caderno-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-12";
const FOTO = { base64: Buffer.from("foto").toString("base64"), mime: "image/jpeg" };
type Linha = { tipo: string; descricao?: string; valor?: number; data?: string };

async function comClaude<R>(linhas: Linha[], fn: (pedidos: string[]) => Promise<R>): Promise<R> {
  const { FORMATOS } = await import("../src/lib/ai");
  const campos = Object.keys((FORMATOS.SaidaAnexo.shape.acoes as any).element.shape);
  const acoes = linhas.map((l) => ({ ...Object.fromEntries(campos.map((c) => [c, c === "codigo_boleto" ? "" : c === "no_cartao" ? false : null])), ...l }));
  const pedidos: string[] = [];
  const antes = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    pedidos.push(String(init?.body ?? ""));
    return new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5-5", stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: JSON.stringify({ acoes, extrato: [] }) }], usage: { input_tokens: 1000, output_tokens: 100 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as never;
  try {
    return await fn(pedidos);
  } finally {
    globalThis.fetch = antes;
  }
}

test("caderno: mostra a lista, acerta um valor, tira uma linha e só grava depois do sim", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const linhas: Linha[] = [
    { tipo: "gasto", descricao: "Mercado", valor: 87.5, data: "2026-12-10" },
    { tipo: "gasto", descricao: "Uber", valor: 28, data: "2026-12-10" },
    { tipo: "gasto", descricao: "Farmácia", valor: 45, data: "2026-12-11" },
    { tipo: "desconhecido", descricao: "padaria 1?" },
  ];
  await comClaude(linhas, async (pedidos) => {
    const r = await runText("", { source: "app", today: HOJE, anexo: FOTO, rotulo: "Foto do comprovante" });
    assert.match(pedidos[0], /CADERNO/);
    assert.equal(r.changed, false);
    assert.match(r.reply, /são 3 lançamentos; saem \*R\$\s160,50\*/);
    assert.match(r.reply, /1\. Mercado · R\$\s87,50 · .*10/);
    assert.match(r.reply, /Não consegui ler 1 linha: “padaria 1\?”/);
    assert.match(r.reply, /Responda \*sim\* para gravar, ou \*tira o 2\*/);
    assert.equal((await readDoc()).bills.length, 0, "nada gravado antes do sim");

    const acerto = await runText("o 2 é 23,90", { source: "app", today: HOJE });
    assert.match(acerto.reply, /Acertei o 2\./);
    assert.match(acerto.reply, /2\. Uber · R\$\s23,90/);
    const tira = await runText("tira o 3", { source: "app", today: HOJE });
    assert.match(tira.reply, /Tirei o 3\./);
    await runText("sim", { source: "app", today: HOJE });
    const bills = (await readDoc()).bills.map((b) => [b.conta, b.valor]);
    assert.deepEqual(bills, [["Mercado", 87.5], ["Uber", 23.9]]);
  });
});

test("um comprovante só continua gravando na hora, sem lista", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const antes = (await readDoc()).bills.length;
  await comClaude([{ tipo: "gasto", descricao: "Padaria", valor: 12, data: HOJE }], async () => {
    const r = await runText("", { source: "app", today: HOJE, anexo: FOTO });
    assert.equal(r.changed, true);
    assert.equal((await readDoc()).bills.length, antes + 1);
  });
});
