// Conta nova e pagamento: quem cuida do app recebe também no WhatsApp, só com a janela de 24 horas aberta (sem custo).
// Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "avisardono-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) delete process.env[k];

test("aviso de gestão vai no WhatsApp com a janela aberta e não vai com ela fechada", async () => {
  const { ADMIN, comUsuario, mutate, readDocDe } = await import("../src/lib/store");
  const { avisarDono } = await import("../src/lib/avisarDono");
  const enviados: { to: string; texto: string }[] = [];
  const antes = globalThis.fetch;
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    const b = JSON.parse(init.body);
    enviados.push({ to: String(b.to), texto: String(b.text?.body ?? "").replace(/\u00a0/g, " ") });
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const abrir = (horas: number) => comUsuario(ADMIN, () => mutate((d) => { d.whatsapp.waId = "5581900000001"; d.whatsapp.ultimaEntrada = new Date(Date.now() - horas * 3600_000).toISOString(); }));
    await abrir(2);
    const conversaAntes = (await readDocDe(ADMIN)).conversa.length;
    await avisarDono({ title: "Pagamento recebido", body: "Bruno pagou o plano mensal (R$ 29,90).", url: "/gestao", tag: "pagamento" });
    assert.equal(enviados.length, 1);
    assert.equal(enviados[0].to, "5581900000001");
    assert.equal(enviados[0].texto, "*Pagamento recebido*\nBruno pagou o plano mensal (R$ 29,90).");
    assert.equal((await readDocDe(ADMIN)).conversa.length, conversaAntes, "não entra na conversa do app");
    await abrir(25);
    await avisarDono({ title: "Pessoa nova no Meu Banqueiro", body: "Carla criou a conta e foi escolher o plano.", url: "/gestao", tag: "cadastro" });
    assert.equal(enviados.length, 1, "janela fechada: a Meta cobraria, então não manda");
  } finally {
    globalThis.fetch = antes;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
});
