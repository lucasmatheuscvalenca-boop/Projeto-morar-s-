// O quadro "O app" da Gestão: o estado de cada parte e o que vira "Precisa de você" (e conta na bolinha do menu).
// Tudo com dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "app-geral-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER"]) delete process.env[k];

// meio-dia no Recife (15h UTC), fora da madrugada
const AGORA = new Date("2026-12-12T15:00:00.000Z");
const horasAtras = (h: number) => new Date(AGORA.getTime() - h * 3600_000).toISOString();

async function libs() {
  const [a, s] = await Promise.all([import("../src/lib/appGeral"), import("../src/lib/store")]);
  return { ...a, ...s };
}

describe("o app (vale para todo mundo)", () => {
  test("app novo, sem nada ligado: cinco linhas e nenhum problema", async () => {
    const { estadoDoApp, problemasDoApp, emptyDoc } = await libs();
    const d = emptyDoc();
    const itens = estadoDoApp(d, AGORA, "arquivo");
    assert.deepEqual(itens.map((i) => i.id), ["whatsapp", "claude", "audio", "backup", "saude"]);
    assert.equal(problemasDoApp(d, AGORA, "arquivo").length, 0);
    assert.equal(itens[0].estado, "Desconectado");
    assert.equal(itens[1].estado, "Desligado");
    assert.equal(itens[4].estado, "Tudo certo");
  });

  test("tudo rodando em dia: nenhum problema e o uso vem dos números guardados", async () => {
    const { estadoDoApp, problemasDoApp, emptyDoc } = await libs();
    const d = emptyDoc();
    d.saude = { lembretesEm: horasAtras(1), backupEm: horasAtras(10) };
    d.zapMes = { mes: "2026-12", n: 212 } as typeof d.zapMes;
    const itens = estadoDoApp(d, AGORA, "redis");
    assert.equal(problemasDoApp(d, AGORA, "redis").length, 0);
    assert.equal(itens[3].estado, "Em dia");
    assert.match(itens[3].uso, /última cópia hoje/);
    assert.match(itens[4].uso, /lembretes rodaram hoje 11:00 · nenhum erro/);
  });

  test("a cópia parou há 36 horas ou falhou: vira problema", async () => {
    const { problemasDoApp, emptyDoc } = await libs();
    const d = emptyDoc();
    d.saude = { lembretesEm: horasAtras(1), backupEm: horasAtras(35) };
    assert.equal(problemasDoApp(d, AGORA, "redis").length, 0);
    d.saude.backupEm = horasAtras(36);
    const p = problemasDoApp(d, AGORA, "redis");
    assert.deepEqual(p.map((i) => i.id), ["backup"]);
    assert.match(p[0].problema!, /não roda há 36 horas/);
    d.saude = { lembretesEm: horasAtras(1), backupEm: horasAtras(2), backupFalhou: "não coube no armazenamento" };
    assert.deepEqual(problemasDoApp(d, AGORA, "redis").map((i) => i.id), ["backup"]);
  });

  test("lembretes parados, banco perto do limite e Claude falhando: um problema só (a saúde)", async () => {
    const { problemasDoApp, estadoDoApp, emptyDoc } = await libs();
    const d = emptyDoc();
    d.saude = { lembretesEm: horasAtras(2), backupEm: horasAtras(5) };
    assert.equal(problemasDoApp(d, AGORA, "redis").length, 0);
    d.saude.lembretesEm = horasAtras(4);
    assert.deepEqual(problemasDoApp(d, AGORA, "redis").map((i) => i.id), ["saude"]);
    d.saude.lembretesEm = horasAtras(1);
    d.saude.claude = { falhas: 2 };
    assert.equal(problemasDoApp(d, AGORA, "redis").length, 0);
    d.saude.claude = { falhas: 3 };
    assert.match(problemasDoApp(d, AGORA, "redis")[0].problema!, /Claude falhou 3 vezes/);
    // erros guardados sozinhos não são pendência: aparecem no selo, sem contar na bolinha
    d.saude.claude = { falhas: 0 };
    d.saude.erros = [{ em: horasAtras(3), onde: "teste", msg: "erro inventado" }];
    assert.equal(problemasDoApp(d, AGORA, "redis").length, 0);
    assert.equal(estadoDoApp(d, AGORA, "redis")[4].estado, "1 erro");
  });

  test("de madrugada os lembretes não rodam mesmo: não vira problema", async () => {
    const { problemasDoApp, emptyDoc } = await libs();
    const d = emptyDoc();
    const madrugada = new Date("2026-12-12T07:00:00.000Z"); // 4h no Recife
    d.saude = { lembretesEm: new Date(madrugada.getTime() - 5 * 3600_000).toISOString(), backupEm: new Date(madrugada.getTime() - 3600_000).toISOString() };
    assert.equal(problemasDoApp(d, madrugada, "redis").length, 0);
  });

  test("Claude no limite de gasto e WhatsApp sem confirmação da Meta: viram problema", async () => {
    const { problemasDoApp, emptyDoc } = await libs();
    process.env.ANTHROPIC_API_KEY = "chave-inventada";
    process.env.WHATSAPP_TOKEN = "t"; process.env.WHATSAPP_APP_SECRET = "s"; process.env.WHATSAPP_PHONE_NUMBER_ID = "1";
    try {
      const d = emptyDoc();
      d.saude = { lembretesEm: horasAtras(1), backupEm: horasAtras(5) };
      assert.equal(problemasDoApp(d, AGORA, "redis").length, 0);
      d.aiUsage.totalUsd = d.ai.limitUsd; d.aiUsage.byMonth["2026-12"] = d.ai.limitUsd;
      d.whatsapp.webhookOk = false;
      assert.deepEqual(problemasDoApp(d, AGORA, "redis").map((i) => i.id), ["whatsapp", "claude"]);
    } finally {
      for (const k of ["ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID"]) delete process.env[k];
    }
  });

  test("a bolinha do menu soma quem espera por você e cada parte do app com problema", async () => {
    const { bolinhaDeQuemCuida, emptyDoc } = await libs();
    const d = emptyDoc();
    d.saude = { lembretesEm: horasAtras(1), backupEm: horasAtras(2) };
    assert.equal(bolinhaDeQuemCuida(d, AGORA, "redis"), 0);
    // um pedido de suporte aberto (pessoa inventada)
    d.suporte = [{ id: "ped_1", uid: "u_teste", nome: "Pessoa Teste", motivo: "duvida", criadoEm: horasAtras(3), estado: "aberto", msgs: [{ de: "pessoa", texto: "Como mudo o dia do cartão?", at: horasAtras(3) }] }];
    assert.equal(bolinhaDeQuemCuida(d, AGORA, "redis"), 1);
    // a cópia parou: mais um
    d.saude.backupEm = horasAtras(40);
    assert.equal(bolinhaDeQuemCuida(d, AGORA, "redis"), 2);
    // e os lembretes também: a saúde conta como mais um
    d.saude.lembretesEm = horasAtras(5);
    assert.equal(bolinhaDeQuemCuida(d, AGORA, "redis"), 3);
  });
});
