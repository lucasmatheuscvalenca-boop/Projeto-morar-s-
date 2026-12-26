// Auditoria de 26/12: datas por extenso, "mês que vem dia 30", semanas e meses para a frente, conta futura que entrava
// como já paga, gasto de antes do começo e a conta do dia que ia para o mês passado. Tudo com pessoa inventada.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseMessage } from "../src/lib/parser";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud2612-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;
const DateReal = Date;
function relogio(iso: string) {
  const t = DateReal.parse(iso);
  globalThis.Date = class extends DateReal {
    constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(t); }
    static now() { return t; }
  } as DateConstructor;
}
after(() => { globalThis.Date = DateReal; fs.rmSync(dir, { recursive: true, force: true }); });

let zap = 81900000500;
async function pessoa(nome: string) {
  const { cadastrar } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutateDe } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const id = (await cadastrar({ nome, whatsapp: String(++zap), senha: "senha-de-teste-1" } as never)).usuario!.id;
  await mutateDe(ADMIN, (d) => { d.usuarios!.find((x) => x.id === id)!.acesso = { status: "teste", desde: "2026-12-20", ate: "2027-03-31" } as never; });
  return async (t: string) => (await comUsuario(id, () => runText(t, { source: "whatsapp" }))).reply;
}

const um = (t: string, hoje: string) => {
  const r = parseMessage(t, hoje) as unknown as { kind: string }[] | { kind: string };
  const l = Array.isArray(r) ? r : [r];
  assert.equal(l.length, 1, `${t} → ${JSON.stringify(l)}`);
  return l[0] as Record<string, unknown> & { kind: string };
};

test("mês que vem dia 30, dito em 29/1, é 28/2 (não amanhã)", () => {
  for (const t of ["mês que vem dia 30 vou gastar 80", "dia 30 do mês que vem vou gastar 80"]) {
    const i = um(t, "2027-01-29");
    assert.equal(i.kind, "gastoPrevisto", t);
    assert.equal(i.data, "2027-02-28", t);
  }
  const l = um("me lembra mês que vem dia 30 de ligar", "2027-01-29");
  assert.equal(l.kind, "compromisso");
  assert.equal(l.data, "2027-02-28");
  assert.match(String(l.titulo), /^ligar$/i);
});

test("mês dito antes do dia: em fevereiro vou gastar 80 dia 10", () => {
  for (const t of ["em fevereiro vou gastar 80 dia 10", "vou gastar 80 em fevereiro dia 10", "dia 10 de fevereiro de 2027 vou gastar 80"])
    assert.equal(um(t, "2026-12-26").data, "2027-02-10", t);
});

test("daqui a semanas e meses", () => {
  const l = um("me lembra daqui a 2 semanas de ligar", "2027-01-29");
  assert.equal(l.data, "2027-02-12");
  assert.match(String(l.titulo), /^ligar$/i);
  assert.equal(um("me lembra daqui a um mês de ligar", "2027-01-29").data, "2027-02-28");
  assert.equal(um("daqui a uma semana vou gastar 80", "2027-01-29").data, "2027-02-05");
});

test("lembrete só com o mês pergunta o dia, com o título limpo", () => {
  const l = um("me lembra em fevereiro de ver a escola", "2027-01-29");
  assert.equal(l.data, null);
  assert.equal(l.mes, "2027-02");
  assert.match(String(l.titulo), /^ver a escola$/i);
  // o mês que faz parte do assunto continua nele
  assert.match(String(um("me lembra dia 28 de organizar o mês que vem", "2026-12-26").titulo), /organizar o mês que vem/i);
});

test("data por extenso não vira nome nem dia errado", () => {
  const m = um("mercado 50 dia 20 de dezembro", "2026-12-26");
  assert.deepEqual([m.kind, m.descricao, m.data], ["gasto", "Mercado", "2026-12-20"]);
  const n = um("mercado 50 dia 20/12/2026", "2026-12-26");
  assert.deepEqual([n.descricao, n.data], ["Mercado", "2026-12-20"]);
  assert.equal(um("gastei 50 dia 20 de novembro", "2026-12-26").data, "2026-11-20");
  assert.equal(um("gastei 100 dia 1º", "2026-12-28").data, "2026-12-01");
});

test("conta com data que ainda vem não entra como paga", () => {
  const u = um("uber 20 dia 10/01", "2026-12-28");
  assert.deepEqual([u.kind, u.data], ["gastoPrevisto", "2027-01-10"]);
  const i = um("boleto do iptu 300 vence 15/02", "2026-12-26");
  assert.notEqual(i.kind, "gasto");
});

test("gasto só com o mês que passou fica naquele mês", () => {
  const p = um("gastei 50 de presente em novembro", "2026-12-28");
  assert.deepEqual([p.descricao, p.data], ["Presente", "2026-11-30"]);
  // o mês que ainda vem não muda o dia
  assert.equal(um("gastei 500 na viagem em janeiro", "2026-12-28").data, "2026-12-28");
});

test("no dia do salário, \"caiu o salário\" é o deste mês, mesmo com o do mês passado sem marcar", async () => {
  relogio("2026-12-26T12:00:00Z");
  const fala = await pessoa("Lia Teste");
  await fala("meu salário é 3500 todo dia 5");
  relogio("2027-01-05T12:00:00Z");
  const r = await fala("caiu o salário");
  assert.doesNotMatch(r, /anotei em dezembro/);
  assert.match(r, /O de dezembro também está sem marcar/);
  assert.match(await fala("recebi salário de dezembro"), /dezembro/);
  assert.match(await fala("caiu o salário"), /já está como recebido/);
});

test("\"paguei a internet\" no dia em que ela vence é a deste mês; logo depois da virada, a que ficou para trás", async () => {
  relogio("2026-12-26T12:00:00Z");
  const fala = await pessoa("Rui Teste");
  await fala("internet 99 todo dia 31");
  await fala("luz 180 todo dia 28");
  relogio("2027-01-02T12:00:00Z");
  assert.match(await fala("paguei a luz"), /dezembro/);
  relogio("2027-01-31T12:00:00Z");
  assert.match(await fala("paguei a internet"), /A de dezembro também está em aberto/);
  assert.match(await fala("paguei internet de dezembro"), /dezembro/);
  assert.match(await fala("paguei a internet"), /já estava paga em janeiro/);
});

test("quem chega este mês: o dia que ainda vem é deste mês, e o que é de antes do começo não some calado", async () => {
  relogio("2026-12-28T15:00:00Z");
  const fala = await pessoa("Bia Teste");
  assert.match(await fala("vou pagar internet 99 dia 30"), /30\/12/);
  assert.match(await fala("paguei internet"), /Internet/);
  assert.match(await fala("gastei 50 dia 20 de novembro"), /antes de você começar no app.*Não anotei/s);
});

test("o previsto de amanhã não é engolido por um gasto pequeno sem nome", async () => {
  relogio("2026-12-28T15:00:00Z");
  const fala = await pessoa("Noa Teste");
  await fala("amanhã vou gastar 200");
  assert.match(await fala("gastei 17"), /17,00/);
  assert.match(await fala("quanto gastei esse mês?"), /217,00/);
});

test("\"daqui a 2 semanas dentista\": o 2 é tempo, não um gasto de R$ 2,00", () => {
  for (const t of ["daqui a 2 semanas dentista", "dentista daqui a 2 semanas", "daqui a duas semanas tenho dentista"]) {
    const i = um(t, "2026-12-26");
    assert.deepEqual([i.kind, String(i.titulo).toLowerCase(), i.data], ["compromisso", "dentista", "2027-01-09"], t);
  }
  assert.ok(!parseMessage("daqui a 1 mês viagem", "2026-12-26").some((i) => i.kind === "gasto"));
  const g = um("dentista 200 daqui a 2 semanas", "2026-12-26");
  assert.deepEqual([g.kind, g.valor, g.data], ["gastoPrevisto", 200, "2027-01-09"]);
  assert.equal(um("dentista 200", "2026-12-26").kind, "gasto");
});

test("ganho de dezembro contado em janeiro: o card mostra dezembro", async () => {
  relogio("2026-12-20T15:00:00Z");
  const { cadastrar } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutateDe } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const id = (await cadastrar({ nome: "Eva Teste", whatsapp: String(++zap), senha: "senha-de-teste-1" } as never)).usuario!.id;
  await mutateDe(ADMIN, (d) => { d.usuarios!.find((x) => x.id === id)!.acesso = { status: "teste", desde: "2026-12-20", ate: "2027-03-31" } as never; });
  await comUsuario(id, () => runText("mercado 40", { source: "whatsapp" }));
  relogio("2027-01-02T15:00:00Z");
  const r = await comUsuario(id, () => runText("recebi o décimo terceiro 1500 em dezembro", { source: "whatsapp" }));
  assert.equal(r.recibos?.[0]?.data, "2026-12-31");
  const s = await comUsuario(id, () => runText("recebi 200 de bico", { source: "whatsapp" }));
  assert.equal(s.recibos?.[0]?.data, "2027-01-02");
});
