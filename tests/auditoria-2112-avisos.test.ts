// Auditoria de 21/12 (avisos): contas vencidas antigas não escondem avisos novos, "Amanhã" vale o dia inteiro, o aviso das 21h
// chega de verdade e a mensagem atrasada do WhatsApp não fecha a janela. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import https from "node:https";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import * as webpush from "web-push";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aud2112b-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET",
  "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

// o serviço de notificação de mentira: aceita tudo, nada sai para a rede
const chaves = webpush.generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = chaves.publicKey;
process.env.VAPID_PRIVATE_KEY = chaves.privateKey;
(https as any).request = (_opts: unknown, cb: (r: unknown) => void) => {
  const r: any = new EventEmitter();
  r.write = r.setTimeout = r.destroy = () => {};
  r.end = () => setImmediate(() => {
    const res: any = new EventEmitter();
    res.statusCode = 201; res.headers = {};
    cb(res);
    setImmediate(() => res.emit("end"));
  });
  return r;
};
const ec = crypto.createECDH("prime256v1");
ec.generateKeys();
const aparelho = { endpoint: "https://push.falso/a", p256dh: ec.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url"), userAgent: "Android", createdAt: "2026-12-01T12:00:00.000Z" };

const rec = (id: number, conta: string, valor: number, dia: number) => ({ id, conta, valor, inicio: "2026-01-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
let n = 0;
async function pessoa(prep: (d: any) => void, fn: () => Promise<void>) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const r = await criarUsuario(`Pessoa ${++n}`, `avi${n}x`, `senha-pessoa-${n}-123`);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01"; d.settings.comecoEm = "2026-11-01"; d.settings.metaGuardar = 0;
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 6000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.push = [{ ...aparelho }];
      d.atividade = { dias: { "2026-12-21": 2 } };
      prep(d);
    });
    await fn();
  });
}

test("9 contas vencidas já avisadas não escondem os avisos novos do dia 1º", async () => {
  const { runDaily } = await import("../src/lib/notify");
  const nomes = ["Aluguel", "Luz", "Água", "Internet", "Celular", "Academia", "Netflix", "Seguro", "Escola"];
  await pessoa((d) => { d.recurring = nomes.map((c, i) => rec(i + 1, c, 100, 10 + i)); }, async () => {
    for (let k = 10; k <= 31; k++) await runDaily(`2026-12-${k}`);
    const r = await runDaily("2027-01-01");
    assert.ok(r.enviados.includes("Janeiro 2027 começou"), JSON.stringify(r.enviados));
  });
});

test("tocou em “Amanhã” no aviso da conta: os lembretes do dia não falam mais dela", async () => {
  const { runDaily } = await import("../src/lib/notify");
  const { rodarLembretes } = await import("../src/lib/lembretes");
  const { adiarPorRef } = await import("../src/lib/contaPorRef");
  for (const adia of [false, true]) await pessoa((d) => { d.recurring = [rec(3, "Luz", 180, 22)]; }, async () => {
    await runDaily("2026-12-22");
    if (adia) await adiarPorRef("rec:3:2026-12", "2026-12-22");
    const falou: string[] = [];
    for (const hora of [8, 10, 12, 14, 16, 18, 20]) falou.push((await rodarLembretes({ hoje: "2026-12-22", hora })).enviado ?? "");
    assert.equal(falou.some((t) => /Luz/.test(t)), !adia, falou.join(" | "));
  });
});

test("voo às 5h: o aviso das 18h promete e o das 21h chega", async () => {
  const { rodarAvisosAgenda } = await import("../src/lib/avisosAgenda");
  await pessoa((d) => { d.compromissos = [{ id: 9, titulo: "Voo", data: "2027-01-01", hora: "05:00", tipo: "compromisso", criadoEm: "2026-12-20T12:00:00.000Z" }]; }, async () => {
    const { readDoc } = await import("../src/lib/store");
    const conta = async (dia: string, h: number) => { await rodarAvisosAgenda({ hoje: dia, agoraMin: h * 60 + 5 }); return (await readDoc()).conversa.map((m: any) => String(m.texto)).filter((t) => /Voo/.test(t)).length; };
    await conta("2026-12-30", 18);
    const v18 = await conta("2026-12-31", 18);
    const v21 = await conta("2026-12-31", 21);
    assert.equal(v21, v18 + 1);
    assert.equal(await conta("2026-12-31", 22), v21, "não repete");
  });
});

test("mensagem que a Meta entregou com 5 dias de atraso conta no dia em que foi mandada", async () => {
  const { extractMessages } = await import("../src/lib/whatsapp");
  const em = Math.floor(Date.now() / 1000) - 5 * 86400;
  const corpo = (ts: number) => ({ entry: [{ changes: [{ value: { messages: [{ id: "wamid.1", from: "5581900000001", timestamp: String(ts), type: "text", text: { body: "cinema 13" } }] } }] }] });
  assert.equal(extractMessages(corpo(em))[0].enviadaEm?.getTime(), em * 1000);
  assert.equal(extractMessages(corpo(em - 5 * 86400))[0].enviadaEm, undefined);
});
