// Avisos da agenda na hora certa: o que vai para a fila, o que ela faz quando chama e os jeitos de pedir ("daqui a 20
// minutos", "8 da manhã", "me lembra 30 minutos antes"). Dados inventados.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Compromisso } from "../src/lib/compromissos";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nahora-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VERCEL"]) delete process.env[k];

const HOJE = "2026-12-23";
const em = (h: number, m = 0) => h * 60 + m;
/** 23/12 às h:m:s daqui (UTC−3) */
const relogio = (h: number, m = 0, s = 0) => new Date(Date.UTC(2026, 11, 23, h + 3, m, s));
const c = (x: Partial<Compromisso>): Compromisso => ({ id: 1, titulo: "Ligar para o banco", data: HOJE, hora: "16:40", tipo: "lembrete", criadoEm: "2026-12-20T12:00:00.000Z", ...x });

test("os minutos em que o aviso precisa sair", async () => {
  const { minutosDosAvisos } = await import("../src/lib/compromissos");
  const quais = (xs: Compromisso[], agora: number, ate = 150) => minutosDosAvisos(xs, HOJE, agora, ate);
  assert.deepEqual(quais([c({})], em(15, 20)), [em(16, 40)], "o lembrete, na hora pedida");
  assert.deepEqual(quais([c({})], em(13)), [], "ainda longe: a rodada seguinte marca");
  assert.deepEqual(quais([c({})], em(16, 40)), [], "já é agora: não marca de novo");
  assert.deepEqual(quais([c({ tipo: "compromisso" })], em(15, 20)), [em(15, 40)], "o compromisso, 1 hora antes");
  assert.deepEqual(quais([c({ tipo: "compromisso", antes: 30 })], em(15, 20)), [em(16, 10)], "ou o tempo pedido");
  assert.deepEqual(quais([c({ tipo: "compromisso" })], em(16)), [em(16, 25)], "marcado em cima da hora: 15 minutos antes");
  assert.deepEqual(quais([c({ hora: "23:50" }), c({ data: "2026-12-24", hora: "00:30" })], em(22)), [], "madrugada e depois das 23h: fica com a rodada");
  assert.deepEqual(quais([c({ feito: true }), c({ tipo: "compromisso", hora: null })], em(15, 20)), [], "feito ou sem hora, nada");
  assert.deepEqual(quais([c({ hora: null })], em(7)), [em(8)], "lembrete sem hora: às 8h");
  assert.deepEqual(quais([c({ hora: "21:00", data: "2026-12-01", repete: { a: "dia", n: 1 } })], em(20)), [em(21)], "o que se repete, no dia de hoje");
});

test("para a fila vai só o código da pessoa, com a espera certa, e pedir de novo não repete", async () => {
  const { ADMIN, comUsuario, mutate } = await import("../src/lib/store");
  const { marcarNaHora } = await import("../src/lib/naHora");
  await comUsuario(ADMIN, () => mutate((d) => { d.compromissos = [c({}), c({ id: 2, titulo: "Dentista", tipo: "compromisso", hora: "17:00" })]; }));
  const pedidos: { p: unknown; espera: number; chave: string }[] = [];
  const enviar = async (p: unknown, espera: number, chave: string) => void pedidos.push({ p, espera, chave });
  assert.equal(await comUsuario(ADMIN, () => marcarNaHora({ enviar, agora: relogio(15, 20, 30) })), 2);
  assert.deepEqual(pedidos.map((x) => x.p), [{ uid: ADMIN }, { uid: ADMIN }], "nada do texto do lembrete");
  assert.deepEqual(pedidos.map((x) => x.espera), [40 * 60 - 28, 80 * 60 - 28], "16h (1 hora antes das 17h) e 16h40");
  const chaves = pedidos.map((x) => x.chave);
  await comUsuario(ADMIN, () => marcarNaHora({ enviar, agora: relogio(15, 50) }));
  assert.deepEqual(pedidos.slice(2).map((x) => x.chave), chaves, "a mesma chave: a fila não chama duas vezes");
  const falha = async () => { throw new Error("fora do ar"); };
  const erro = mock.method(console, "error", () => undefined);
  assert.equal(await comUsuario(ADMIN, () => marcarNaHora({ enviar: falha, agora: relogio(15, 20) })), 0, "fila fora do ar não atrapalha a conversa");
  erro.mock.restore();
});

test("a fila chama às 16h40: o lembrete sai no WhatsApp e no app uma vez só, e a rodada das 17h não repete", async () => {
  const { ADMIN, comUsuario, mutate, readDocDe } = await import("../src/lib/store");
  const { avisarNaHora } = await import("../src/lib/naHora");
  const { rodarAvisosAgenda } = await import("../src/lib/avisosAgenda");
  const enviados: string[] = [];
  const antes = globalThis.fetch;
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
    enviados.push(JSON.parse(init.body).text?.body ?? "");
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  mock.timers.enable({ apis: ["Date"], now: relogio(16, 40, 2) });
  try {
    await comUsuario(ADMIN, () => mutate((d) => {
      d.compromissos = [c({})]; d.sent = []; d.conversa = [];
      d.whatsapp.waId = "5581900000001"; d.whatsapp.ultimaEntrada = relogio(15).toISOString();
    }));
    assert.equal(await avisarNaHora({ teste: true }), "no ar");
    assert.equal(await avisarNaHora({ uid: "ninguem" }), "sem acesso");
    assert.equal(await avisarNaHora({}), "sem acesso");
    assert.equal(await avisarNaHora({ uid: ADMIN }), "1 avisos");
    assert.deepEqual(enviados, ["*Lembrete: Ligar para o banco*\nVocê pediu para eu lembrar às 16h40."]);
    assert.equal(await avisarNaHora({ uid: ADMIN }), "0 avisos", "a fila pode chamar de novo: não repete");
    mock.timers.setTime(relogio(17, 5).getTime());
    assert.deepEqual(await comUsuario(ADMIN, () => rodarAvisosAgenda()), []);
    assert.equal(enviados.length, 1);
    assert.equal((await readDocDe(ADMIN)).conversa.length, 1);
  } finally {
    mock.timers.reset();
    globalThis.fetch = antes;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
});

test("os jeitos de pedir: daqui a, 8 da manhã, 15 horas e quanto tempo antes; dinheiro continua sendo dinheiro", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  mock.timers.enable({ apis: ["Date"], now: relogio(15, 20) });
  try {
    const um = (t: string) => { const [i] = parseMessage(t, HOJE); return i?.kind === "compromisso" ? [i.tipo, i.titulo, i.data, i.hora, i.antes ?? null] : i?.kind; };
    assert.deepEqual(um("me lembra de tomar o remédio daqui a 20 minutos"), ["lembrete", "Tomar o remédio", HOJE, "15:40", null]);
    assert.deepEqual(um("me lembra daqui a 2 horas de tirar o bolo"), ["lembrete", "Tirar o bolo", HOJE, "17:20", null]);
    assert.deepEqual(um("daqui a meia hora me lembra de ligar pra Ana"), ["lembrete", "Ligar pra Ana", HOJE, "15:50", null]);
    assert.deepEqual(um("me lembra em 40 minutos de sair"), ["lembrete", "Sair", HOJE, "16:00", null]);
    assert.deepEqual(um("me avisa daqui a uma hora e meia do jogo"), ["lembrete", "Jogo", HOJE, "16:50", null]);
    assert.deepEqual(um("me lembra daqui a 10 horas de dormir"), ["lembrete", "Dormir", "2026-12-24", "01:20", null]);
    assert.deepEqual(um("me lembra daqui 3 dias de ligar pro banco"), ["lembrete", "Ligar pro banco", "2026-12-26", null, null]);
    assert.deepEqual(um("marca na minha agenda: consulta segunda 8 da manhã"), ["compromisso", "Consulta", "2026-12-28", "08:00", null]);
    assert.deepEqual(um("marca reunião amanhã 3 da tarde"), ["compromisso", "Reunião", "2026-12-24", "15:00", null]);
    assert.deepEqual(um("marca reunião amanhã 15 horas"), ["compromisso", "Reunião", "2026-12-24", "15:00", null]);
    assert.deepEqual(um("marca dentista amanhã às 15h e me lembra 30 minutos antes"), ["compromisso", "Dentista", "2026-12-24", "15:00", 30]);
    assert.deepEqual(um("agenda barbeiro sábado 10h, me avisa 2 horas antes"), ["compromisso", "Barbeiro", "2026-12-26", "10:00", 120]);
    assert.deepEqual(um("marca prova dia 10 às 8h, me lembra um dia antes"), ["compromisso", "Prova", "2027-01-10", "08:00", null]);
    assert.deepEqual(um("marca pra mim uma reunião dia 30 às 14:00 no centro"), ["compromisso", "Reunião no centro", "2026-12-30", "14:00", null]);
    for (const t of ["gastei 8 da manhã no pão", "paguei 30 no lanche da tarde", "gastei 50 em 2 horas de estacionamento"]) assert.notEqual(typeof um(t), "object", t);
  } finally {
    mock.timers.reset();
  }
});
