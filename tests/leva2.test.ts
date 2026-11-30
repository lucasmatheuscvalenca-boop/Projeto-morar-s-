// Leva 2 da auditoria 3: avisos no aparelho certo e o Claude (custo, falhas, áudio).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leva2-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-30";

test("Mensagens curtas e sem dúvida não passam pelo Claude", async () => {
  const { mensagemSimples } = await import("../src/lib/commands");
  const { parseMessage } = await import("../src/lib/parser");
  const simples = (m: string) => mensagemSimples(m, parseMessage(m, T));
  for (const m of ["uber 25", "gastei 30 no mercado", "almoço 32,90", "paguei a luz", "quanto gastei hoje?"]) assert.ok(simples(m), m);
  for (const m of ["uber 25 ontem", "gastei 300 no cartão em 3x", "uber 20 e ifood 30", "pix pra ana 50", "paguei luz 120", "recebi 1200", "comprei um tênis de 300 reais pro meu irmão"]) assert.ok(!simples(m), m);
});

test("O prompt fixo do Claude é igual para todo mundo (fica no cache); a data vai no fim", async () => {
  const { systemPrompt } = await import("../src/lib/ai");
  const a = systemPrompt({ today: "2026-11-30", contasEmAberto: ["Luz"], ganhos: ["Salário"] });
  const b = systemPrompt({ today: "2026-12-01", contasEmAberto: [], ganhos: [], clt: true, anotados: ["Uber"] });
  assert.equal(a[0].text, b[0].text);
  assert.deepEqual(a[0].cache_control, { type: "ephemeral" });
  assert.ok(!a[0].text.includes("2026"), "sem data no bloco fixo");
  assert.match(a[1].text, /^Hoje é 2026-11-30/);
});

test("Custo conta o cache: gravar custa 1,25x e ler custa uma fração", async () => {
  const { custoUsd } = await import("../src/lib/config");
  const m = "claude-haiku-5-5";
  assert.equal(custoUsd(m, 1_000_000, 0), 0.1);
  assert.ok(Math.abs(custoUsd(m, 0, 0, 1_000_000, 0) - 0.125) < 1e-9);
  assert.ok(Math.abs(custoUsd(m, 0, 0, 0, 1_000_000) - 0.01) < 1e-9);
  assert.ok(Math.abs(custoUsd("claude-sonnet-5-5", 0, 0, 0, 1_000_000) - 0.1) < 1e-9);
});

test("Falhas do Claude: o motivo certo; na 3ª seguida o administrador é avisado; uma resposta boa zera", async () => {
  const Anthropic = (await import("@anthropic-ai/sdk")).default;
  const { tipoDaFalha } = await import("../src/lib/ai");
  const h = new Headers();
  assert.equal(tipoDaFalha(new Anthropic.AuthenticationError(401, {}, "invalid x-api-key", h)), "chave");
  assert.equal(tipoDaFalha(new Anthropic.BadRequestError(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } }, undefined, h)), "credito");
  assert.equal(tipoDaFalha(new Anthropic.InternalServerError(529, {}, "Overloaded", h)), "ocupado");
  assert.equal(tipoDaFalha(new Anthropic.RateLimitError(429, {}, "rate", h)), "ocupado");
  assert.equal(tipoDaFalha(new Anthropic.APIConnectionTimeoutError()), "demorou");
  assert.equal(tipoDaFalha(new Error("??")), "outro");

  const { anotarFalhaClaude, claudeVoltou } = await import("../src/lib/saude");
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const log = console.error;
  console.error = () => {};
  for (let i = 0; i < 3; i++) await anotarFalhaClaude(new Anthropic.InternalServerError(529, {}, "Overloaded", h), "claude: mensagem");
  console.error = log;
  const c = (await readDocDe(ADMIN)).saude?.claude;
  assert.equal(c?.falhas, 3);
  assert.equal(c?.tipo, "ocupado");
  assert.ok(c?.avisadoEm, "avisou o administrador na 3ª");
  await claudeVoltou();
  assert.equal((await readDocDe(ADMIN)).saude?.claude?.falhas, 0);
});

test("Áudio: longo demais ou acima do teto do mês não vai para o serviço", async () => {
  const { ouvir, ErroAudio, MAX_AUDIO_BYTES, AUDIOS_POR_MES } = await import("../src/lib/stt");
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  await assert.rejects(ouvir(new Uint8Array(MAX_AUDIO_BYTES + 1), "audio/ogg", "groq", "x", T), (e) => e instanceof ErroAudio && /longo demais/.test(e.message));
  await mutateDe(ADMIN, (d) => {
    d.sttUso = { mes: "2026-11", n: AUDIOS_POR_MES };
  });
  await assert.rejects(ouvir(new Uint8Array(10), "audio/ogg", "groq", "x", T), (e) => e instanceof ErroAudio && /teto/.test(e.message));
});

test("Avisos: o aparelho fica só na conta de quem ligou por último; o Paguei de outra conta não mexe", async () => {
  const { ADMIN, comUsuario, readDocDe } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { saveSubscription } = await import("../src/lib/push");
  const sub = { endpoint: "https://push.exemplo/aparelho-1", keys: { p256dh: "p", auth: "a" } };
  await comUsuario(ADMIN, () => saveSubscription(sub, "teste"));
  assert.equal((await readDocDe(ADMIN)).push.length, 1);
  const ana = (await criarUsuario("Ana", "ana", "senha-da-ana")).usuario!;
  await comUsuario(ana.id, () => saveSubscription(sub, "teste"));
  assert.equal((await readDocDe(ana.id)).push.length, 1);
  assert.equal((await readDocDe(ADMIN)).push.length, 0, "saiu da conta de quem usava antes");
  // ligar de novo na mesma conta não duplica
  await comUsuario(ana.id, () => saveSubscription(sub, "teste"));
  assert.equal((await readDocDe(ana.id)).push.length, 1);
  // "Paguei" num aviso que era de outra conta: não marca nada
  const { POST } = await import("../src/app/api/notificacao/route");
  const { NextRequest } = await import("next/server");
  const r = await POST(new NextRequest("http://local/api/notificacao", { method: "POST", body: JSON.stringify({ acao: "paguei", ref: "bill:1", dono: ana.id }) }));
  assert.equal(r.status, 409);
  assert.match((await r.json()).texto, /outra conta/);
});
