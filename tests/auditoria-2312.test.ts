// Auditoria de 23/12 (quem está chegando): quem só usa o WhatsApp também fica sabendo que os dias grátis estão acabando,
// uma vez por marco, e quem já recebeu a notificação não ouve de novo. Dados inventados; a Meta é de mentira.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud2312-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.APP_URL = "https://exemplo.teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME"]) delete process.env[k];
const saiu: string[] = [];
let recusa = false;
globalThis.fetch = (async (u: URL | string, init?: RequestInit) => {
  if (!String(u).includes("graph.facebook.com")) throw new Error("rede bloqueada no teste");
  if (recusa) return new Response(JSON.stringify({ error: { message: "recusado", code: 131042 } }), { status: 400 });
  saiu.push(String(JSON.parse(String(init!.body)).text?.body ?? ""));
  return new Response(JSON.stringify({ messages: [{ id: `wamid.${saiu.length}` }] }), { status: 200 });
}) as typeof fetch;
const erro = console.error;
after(() => { console.error = erro; fs.rmSync(dir, { recursive: true, force: true }); });

test("dias grátis acabando: a conversa do WhatsApp avisa uma vez, com o caminho do plano", async () => {
  console.error = () => {};
  const { cadastrar } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutateDe, readDocDe } = await import("../src/lib/store");
  const { avisarPrazoSeFaltar } = await import("../src/lib/zapResposta");
  const { avisoDeVencimento } = await import("../src/lib/acesso");
  const { addDays, todayISO } = await import("../src/lib/dates");
  const hoje = todayISO();
  const r = await cadastrar({ nome: "Rita Teste", whatsapp: "81900000021", senha: "senha-de-teste-1" } as never);
  const id = r.usuario!.id;
  const prazo = (dias: number) => mutateDe(ADMIN, (d) => { d.usuarios!.find((x) => x.id === id)!.acesso = { status: "teste", desde: hoje, ate: addDays(hoje, dias) } as never; });
  const cfg = { token: "t", phoneNumberId: "1", appSecret: "", version: "v26.0" } as never;
  const avisa = () => comUsuario(id, () => avisarPrazoSeFaltar(cfg, "5581900000021"));

  await prazo(10);
  assert.equal(await avisa(), false, "longe do fim não fala nada");
  await prazo(3);
  recusa = true;
  assert.equal(await avisa(), false, "a Meta recusou: não fica marcado");
  recusa = false;
  assert.equal(await avisa(), true);
  assert.match(saiu[0], /Seus dias grátis acabam em 3 dias[\s\S]*https:\/\/exemplo\.teste\/assinar/);
  assert.doesNotMatch(saiu[0], /R\$/);
  assert.equal(await avisa(), false, "uma vez só");
  await prazo(0);
  // a notificação já chegou no último dia: o WhatsApp fica quieto
  const u = (await readDocDe(ADMIN)).usuarios!.find((x) => x.id === id)!;
  await mutateDe(id, (d) => { d.sent.push(avisoDeVencimento(u, hoje)!.chave); });
  assert.equal(await avisa(), false);
  assert.equal(saiu.length, 1);
  // quem cuida do app não tem prazo
  assert.equal(await comUsuario(ADMIN, () => avisarPrazoSeFaltar(cfg, "5581900000021")), false);
});

test("acabaram as mensagens grátis e falta o cartão na Meta: quem cuida do app fica sabendo, uma vez por dia", async () => {
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const { extractStatuses, seFaltaPagamento, sendText } = await import("../src/lib/whatsapp");
  const { estadoDoApp, problemasDoApp } = await import("../src/lib/appGeral");
  const zap = async (agora = new Date()) => estadoDoApp(await readDocDe(ADMIN), agora).find((i) => i.id === "whatsapp")!;
  await mutateDe(ADMIN, (d) => { d.whatsapp.phoneNumberId = "1"; delete d.saude?.zapSemPagamento; });
  process.env.WHATSAPP_TOKEN = "t"; process.env.WHATSAPP_PHONE_NUMBER_ID = "1"; process.env.WHATSAPP_APP_SECRET = "s";
  // outro erro da Meta não vira este aviso
  await seFaltaPagamento("(#131026) Message undeliverable");
  assert.equal((await zap()).problema, undefined);
  // o aviso que chega depois, no webhook
  const aviso = { entry: [{ changes: [{ value: { statuses: [{ status: "failed", errors: [{ code: 131042, title: "Business eligibility payment issue" }] }] } }] }] };
  for (const st of extractStatuses(aviso)) await seFaltaPagamento(st.erro);
  assert.match((await zap()).problema ?? "", /falta a forma de pagamento/);
  assert.ok(problemasDoApp(await readDocDe(ADMIN)).some((i) => i.id === "whatsapp"));
  // some sozinho no dia seguinte, se não recusou de novo
  assert.equal((await zap(new Date(Date.now() + 25 * 3600_000))).problema, undefined);
  // e a recusa na hora do envio também conta
  await mutateDe(ADMIN, (d) => { delete d.saude!.zapSemPagamento; });
  recusa = true;
  assert.equal(await sendText({ token: "t", phoneNumberId: "1", appSecret: "", apiVersion: "v26.0" } as never, "5581900000021", "oi"), false);
  recusa = false;
  assert.ok((await readDocDe(ADMIN)).saude?.zapSemPagamento);
});
