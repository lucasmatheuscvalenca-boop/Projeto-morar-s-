// Auditoria 18/12 (b): com dados inventados, os erros de envio achados e corrigidos (cada teste afirma o certo). Nada sai para a rede: a Meta é fingida.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud1812b-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) delete process.env[k];

type Enviado = { to: string; tipo: string; texto: string };
const enviados: Enviado[] = [];
const meta = { demoraMs: 0 };
process.env.WHATSAPP_TOKEN = "token-de-teste";
process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
globalThis.fetch = (async (_url: unknown, init: { body: string | FormData }) => {
  if (meta.demoraMs) await new Promise((r) => setTimeout(r, meta.demoraMs));
  if (init.body instanceof FormData) return new Response(JSON.stringify({ id: "midia-1" }), { status: 200 });
  const b = JSON.parse(init.body as string);
  enviados.push({ to: String(b.to), tipo: String(b.type), texto: b.text?.body ?? b.image?.caption ?? "" });
  return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
}) as typeof fetch;

const NUM_ANTIGO = "5581900000011";
const NUM_NOVO = "5581900000022";
const HOJE = "2026-12-07";

async function pessoa(login: string) {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const r = await criarUsuario(login, login, "senha-de-teste-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, () =>
    mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.settings.metaGuardar = 0.1;
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null } as never);
      ops.addBill(d, { month: "2026-12", conta: "Aluguel", dia: 3, valor: 1000, pago: true } as never);
    }),
  );
  return r.usuario!.id;
}

test("1) número trocado: o número antigo (que já pode ser de outra pessoa) não recebe mais os avisos", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { definirWhatsapp } = await import("../src/lib/usuarios");
  const { avisoNoZap } = await import("../src/lib/zapAvisos");
  const bruno = await pessoa("bruno");
  const carla = await pessoa("carla");
  assert.equal(await definirWhatsapp(bruno, NUM_ANTIGO, null), null);
  // o Bruno falou com o bot pelo número antigo há 1 hora (o webhook grava isto)
  await comUsuario(bruno, () => mutate((d) => { d.whatsapp.waId = NUM_ANTIGO; d.whatsapp.ultimaEntrada = new Date(Date.now() - 3600_000).toISOString(); }));
  // o número do Bruno é trocado; o antigo passa a ser da Carla (o app aceita: ninguém mais o tem)
  assert.equal(await definirWhatsapp(bruno, NUM_NOVO, null), null);
  assert.equal(await definirWhatsapp(carla, NUM_ANTIGO, null), null);
  enviados.length = 0;
  const foi = await comUsuario(bruno, () => avisoNoZap("Atenção ao ritmo de hoje: saíram R$ 500,00 (dados do Bruno)", [], { naConversa: false }));
  assert.equal(foi, false);
  assert.equal(enviados.length, 0, "nada sai para o número antigo");
});

test("2) elogio do fechamento: duas rodadas ao mesmo tempo (Vercel + reserva do GitHub) mandam um card só", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { definirWhatsapp } = await import("../src/lib/usuarios");
  const { elogioDoDia } = await import("../src/lib/ritmo");
  const { runText } = await import("../src/lib/commands");
  const diego = await pessoa("diego");
  await definirWhatsapp(diego, "5581900000033", null);
  await comUsuario(diego, async () => {
    await mutate((d) => { d.whatsapp.waId = "5581900000033"; d.whatsapp.ultimaEntrada = new Date(Date.now() - 3600_000).toISOString(); });
    await runText("gastei 10 na padaria", { source: "app", today: HOJE });
  });
  enviados.length = 0;
  meta.demoraMs = 50;
  await Promise.all([comUsuario(diego, () => elogioDoDia(HOJE, true)), comUsuario(diego, () => elogioDoDia(HOJE, true))]);
  meta.demoraMs = 0;
  const cards = enviados.filter((e) => e.to === "5581900000033");
  console.log("   elogios mandados:", cards.length, cards.map((c) => c.tipo));
  assert.equal(cards.length, 1, "o elogio marca antes de mandar: só uma rodada manda");
  // em sequência (o caso normal) não repete
  enviados.length = 0;
  await comUsuario(diego, () => elogioDoDia(HOJE, true));
  assert.equal(enviados.length, 0);
  assert.ok((await comUsuario(diego, () => readDoc())).sent.includes(`ritmo:elogio:${HOJE}`));
});

test("3) lembrete da agenda: duas rodadas ao mesmo tempo mandam um card só", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { definirWhatsapp } = await import("../src/lib/usuarios");
  const { rodarAvisosAgenda } = await import("../src/lib/avisosAgenda");
  const elisa = await pessoa("elisa");
  await definirWhatsapp(elisa, "5581900000044", null);
  await comUsuario(elisa, () => mutate((d) => {
    d.whatsapp.waId = "5581900000044";
    d.whatsapp.ultimaEntrada = new Date(Date.now() - 3600_000).toISOString();
    d.compromissos = [{ id: 1, titulo: "Dentista", data: "2026-12-15", hora: "14:00", tipo: "compromisso", criadoEm: "2026-12-01T12:00:00.000Z" }] as never;
  }));
  enviados.length = 0;
  meta.demoraMs = 50;
  const rodar = () => comUsuario(elisa, () => rodarAvisosAgenda({ hoje: "2026-12-15", agoraMin: 9 * 60 + 5 }));
  await Promise.all([rodar(), rodar()]);
  meta.demoraMs = 0;
  const n = enviados.filter((e) => e.to === "5581900000044").length;
  console.log("   lembretes da agenda mandados:", n);
  assert.equal(n, 1);
});

test("4) OK: o puxão de orelha não repete com duas mensagens ao mesmo tempo, e a contagem do mês conta 1 por card e zera na virada", async () => {
  const { ADMIN, comUsuario, mutate, readDocDe } = await import("../src/lib/store");
  const { definirWhatsapp } = await import("../src/lib/usuarios");
  const { avisarRitmo } = await import("../src/lib/ritmo");
  const { runText } = await import("../src/lib/commands");
  const { enviadasNoMes } = await import("../src/lib/zapAvisos");
  const fabio = await pessoa("fabio");
  await definirWhatsapp(fabio, "5581900000055", null);
  await comUsuario(fabio, async () => {
    await mutate((d) => { d.whatsapp.waId = "5581900000055"; d.whatsapp.ultimaEntrada = new Date(Date.now() - 3600_000).toISOString(); d.sent = [`ritmo:acima:${HOJE}`]; });
    await runText("gastei 900 no mercado", { source: "whatsapp", today: HOJE });
    await mutate((d) => { d.sent = []; });
  });
  await comUsuario(ADMIN, () => mutate((d) => { delete d.zapMes; }));
  enviados.length = 0;
  const rs = await Promise.all([comUsuario(fabio, () => avisarRitmo(HOJE, "app")), comUsuario(fabio, () => avisarRitmo(HOJE, "app"))]);
  assert.equal(rs.filter(Boolean).length, 1, "só uma das duas avisa");
  const cards = enviados.filter((e) => e.to === "5581900000055");
  assert.equal(cards.length, 1);
  assert.equal(cards[0].tipo, "image");
  const admin = await readDocDe(ADMIN);
  const { todayISO, monthKeyOf, addMonths } = await import("../src/lib/dates"), hoje = todayISO(); // (o mês seguinte ao do relógio: "2027-01-01" deixou de ser outro mês em 1/1)
  assert.equal(enviadasNoMes(admin, hoje), 1, "subir a imagem + mandar = 1 mensagem");
  assert.equal(enviadasNoMes(admin, `${addMonths(monthKeyOf(hoje), 1)}-01`), 0, "na virada do mês (e do ano) zera");
});
