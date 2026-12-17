// Avisos da agenda: com a janela de 24 horas do WhatsApp aberta, o aviso vai também por lá (sem custo); fechada, não.
// Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "agendazap-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) delete process.env[k];

test("aviso da agenda vai no WhatsApp com a janela aberta, uma vez só, e não vai com ela fechada", async () => {
  const { ADMIN, comUsuario, mutate, readDocDe } = await import("../src/lib/store");
  const { rodarAvisosAgenda } = await import("../src/lib/avisosAgenda");
  const enviados: string[] = [];
  const antes = globalThis.fetch;
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    enviados.push(JSON.parse(init.body).text?.body ?? "");
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const abrir = (horas: number) => comUsuario(ADMIN, () => mutate((d) => { d.whatsapp.waId = "5581900000001"; d.whatsapp.ultimaEntrada = new Date(Date.now() - horas * 3600_000).toISOString(); }));
    await comUsuario(ADMIN, () => mutate((d) => { d.compromissos = [{ id: 1, titulo: "Dentista", data: "2026-12-15", hora: "14:00", tipo: "compromisso", criadoEm: "2026-12-01T12:00:00.000Z" }]; }));
    const rodar = (hoje: string, agoraMin: number) => comUsuario(ADMIN, () => rodarAvisosAgenda({ hoje, agoraMin }));
    await abrir(2);
    assert.deepEqual(await rodar("2026-12-13", 18 * 60 + 5), ["Depois de amanhã: Dentista"]);
    assert.deepEqual(enviados, ["*Depois de amanhã: Dentista*\nTer, 15/12 às 14h. Te lembro amanhã e no dia."]);
    assert.deepEqual(await rodar("2026-12-13", 19 * 60 + 5), [], "uma vez só");
    assert.equal(enviados.length, 1);
    const conversa = (await readDocDe(ADMIN)).conversa;
    assert.equal(conversa.filter((m) => m.texto.includes("Depois de amanhã: Dentista")).length, 1, "na conversa do app, uma vez");
    await abrir(25);
    assert.deepEqual(await rodar("2026-12-14", 18 * 60 + 5), ["Amanhã: Dentista"]);
    assert.equal(enviados.length, 1, "janela fechada: a Meta cobraria, então fica só a notificação");
    await abrir(1);
    assert.deepEqual(await rodar("2026-12-15", 9 * 60 + 5), ["Hoje: Dentista"]);
    assert.deepEqual(await rodar("2026-12-15", 13 * 60 + 5), ["Daqui a pouco: Dentista"]);
    assert.equal(enviados.length, 3);
  } finally {
    globalThis.fetch = antes;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
});
