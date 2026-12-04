// Auditoria de 4/12 (virada do ano, fevereiro, várias pessoas): cada erro encontrado vira um teste. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auditoria4-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ADMIN_NOME;

let n = 0;
async function comPessoa<R>(prep: (d: any) => void, fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `pessoa${n}`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      prep(d);
    });
    return fn();
  });
}

const inc = (id: number, month: string, descricao: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 1, ...extra,
});
const rec = (id: number, conta: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, conta, valor, inicio: "2026-01-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: id, ...extra,
});

test("a resposta do WhatsApp de uma pessoa nunca vai para o número de outra", async () => {
  const { sendText } = await import("../src/lib/whatsapp");
  const tentados: string[] = [];
  const fetchAntes = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    const to = String(JSON.parse(init.body).to);
    tentados.push(to);
    if (to.endsWith("88887777")) return new Response(JSON.stringify({ error: { message: "(#131030) Recipient phone number not in allowed list" } }), { status: 400 });
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const cfg = { token: "t", appSecret: null, phoneNumberId: "123", wabaId: null, appId: null, allowedNumber: "5581999990001", verifyToken: null, pin: null, apiVersion: "v21.0" };
    await sendText(cfg as never, "5581988887777", "Anotado: R$ 32,00");
    assert.ok(tentados.length >= 1);
    assert.ok(tentados.every((t) => t.endsWith("88887777")), `tentou: ${tentados.join(", ")}`);
    // o mesmo telefone em outro formato ainda vale
    tentados.length = 0;
    await sendText({ ...cfg, allowedNumber: "558188887777" } as never, "5581988887777", "oi");
    assert.ok(tentados.every((t) => t.endsWith("88887777")));
  } finally {
    globalThis.fetch = fetchAntes;
  }
});

test("'cai em janeiro' num salário fixo não duplica o salário nos meses seguintes", async () => {
  const { mutate, readDoc } = await import("../src/lib/store");
  const { ops, getComputed } = await import("../src/lib/repo");
  await comPessoa(
    (d) => {
      d.incomes = [inc(1, "2026-11", "Salário", 5000, { status: "Recebido", dia: 5 }), inc(2, "2026-12", "Salário", 5000, { dia: 5 })];
      d.seq.income = 2;
    },
    async () => {
      await mutate((d) => {
        ops.moverGanho(d, 2, "2027-01");
      });
      const sal = async (k: string) => (await readDoc()).incomes.filter((i) => i.month === k && i.tipo === "Fixo" && !i.auto);
      assert.equal((await sal("2026-12")).length, 0, "dezembro fica sem o salário (caiu em janeiro)");
      // janeiro: o de dezembro que caiu lá e o próprio de janeiro
      assert.equal((await sal("2027-01")).length, 2);
      await getComputed("2027-02-01");
      await getComputed("2027-03-01");
      assert.equal((await sal("2027-02")).length, 1, "fevereiro: um salário");
      assert.equal((await sal("2027-03")).length, 1, "março: um salário");
      const { c } = await getComputed("2027-03-01");
      // (o que ficou a receber de janeiro entra no "Saldo do mês anterior": isso é outra conta)
      const fev = c.months.find((m) => m.key === "2027-02")!;
      assert.equal(fev.incomes.filter((i) => !i.auto).reduce((a, i) => a + i.ganho, 0), 5000);
      // o plano de 6 meses também conta um salário por mês
      const { computePlano } = await import("../src/lib/plano");
      const { datasetOf } = await import("../src/lib/repo");
      const d = await readDoc();
      const p = computePlano(datasetOf(d), c, d.metas);
      assert.ok(p.meses.every((m) => m.entraFixo <= 5000.01), JSON.stringify(p.meses.map((m) => m.entraFixo)));
    },
  );
});

test("conta do dia 1 e 2 do mês que vem: aviso nos dias 29 a 31, no fechamento do dia 31 e no número do ícone", async () => {
  const { previewDaily } = await import("../src/lib/notify");
  const { escolherLembrete, FECHAMENTO } = await import("../src/lib/lembretes");
  const { getComputed } = await import("../src/lib/repo");
  const { contasDoBadge } = await import("../src/lib/badge");
  await comPessoa(
    (d) => {
      d.months[0].guardado = 300;
      d.incomes = [inc(1, "2026-11", "Salário", 5000, { status: "Recebido" }), inc(2, "2026-12", "Salário", 5000, { status: "Recebido" })];
      d.seq.income = 2;
      d.recurring = [rec(1, "Aluguel", 1500, { dia: 1 }), rec(2, "Escola", 800, { dia: 2 })];
      d.recurringPaid = [{ recurringId: 1, month: "2026-12", pago: true }, { recurringId: 2, month: "2026-12", pago: true }];
      d.seq.recurring = 2;
      d.atividade = { dias: { "2026-12-29": 2, "2026-12-30": 2, "2026-12-31": 2 } };
    },
    async () => {
      const titulos = async (dia: string) => (await previewDaily(dia)).map((a: { title: string }) => a.title).join(" | ");
      assert.match(await titulos("2026-12-29"), /Aluguel vence em 3 dias|Daqui a 3 dias/);
      assert.match(await titulos("2026-12-30"), /Escola vence em 3 dias|Daqui a 3 dias/);
      assert.match(await titulos("2026-12-31"), /Aluguel vence amanhã/);
      const { c, doc, ds } = await getComputed("2026-12-31");
      const l = escolherLembrete(c, doc, "2026-12-31", FECHAMENTO, { ds });
      assert.match(l.payload.body, /Amanhã vence: Aluguel/, l.payload.body);
      assert.equal(contasDoBadge(c, "2026-12-31", ds), 1, "o aluguel de amanhã conta no ícone");
      assert.equal(contasDoBadge(c, "2026-12-30", ds), 0);
    },
  );
});

test("salário que cai dia 30 fica no dia 30 (e no mês de 28 dias avisa no último dia)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { previewDaily } = await import("../src/lib/notify");
  await comPessoa(
    (d) => {
      d.settings.perfil = "clt";
      d.recurring = [rec(1, "Aluguel", 1500, { dia: 10 })];
      d.seq.recurring = 1;
    },
    async () => {
      const r = await runText("salário 4000, cai dia 30", { source: "app", today: "2026-12-03", hora: 12 });
      assert.match(r.reply, /cai dia 30/, r.reply);
      const d = await readDoc();
      assert.equal(d.incomes.find((i) => i.descricao === "Salário" && i.month === "2026-12")?.dia, 30);
      assert.equal(d.settings.diaFixo, 30);
      const dia30 = (await previewDaily("2026-12-30")).map((a: { title: string }) => a.title).join(" | ");
      assert.match(dia30, /Hoje cai o (salário|Salário)/i, dia30);
      const dia28 = (await previewDaily("2026-12-28")).map((a: { title: string }) => a.title).join(" | ");
      assert.doesNotMatch(dia28, /Hoje cai/i, "não avisa antes");
    },
  );
});

test("comissão que cai antes do previsto conta uma vez só", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  await comPessoa(
    (d) => {
      d.settings.perfil = "comissao";
      d.incomes = [inc(1, "2026-12", "Salário", 3000, { status: "Recebido", dia: 5 })];
      d.seq.income = 1;
    },
    async () => {
      await runText("fechei contrato de 20 mil com Dr Teste", { source: "app", today: "2026-12-10", hora: 12 });
      const antes = await readDoc();
      const comissao = antes.incomes.find((i) => i.tipo === "Comissão")!;
      assert.equal(comissao.month, "2027-01");
      const r = await runText("recebi 2000 do Dr Teste", { source: "app", today: "2026-12-28", hora: 12 });
      assert.match(r.reply, /Estava previsto para janeiro/, r.reply);
      const d = await readDoc();
      assert.equal(d.incomes.filter((i) => /Dr Teste/i.test(i.descricao)).length, 1, "não cria outro ganho");
      const c = computeAll(datasetOf(d), "2026-12-28");
      const dez = c.months.find((m) => m.key === "2026-12")!;
      const jan = c.months.find((m) => m.key === "2027-01")!;
      const taxa = d.settings.taxaComissao;
      assert.equal(Math.round((dez.ganhos + jan.ganhos) * 100) / 100, Math.round((3000 + 3000 + 20000 * taxa) * 100) / 100, "dezembro + janeiro: a comissão uma vez");
      assert.equal(dez.incomes.find((i) => /Dr Teste/i.test(i.descricao))?.falta ?? 0, 0);
      // desfazer devolve a comissão para janeiro, a receber
      await runText("desfazer", { source: "app", today: "2026-12-28", hora: 12 });
      const volta = (await readDoc()).incomes.find((i) => i.id === comissao.id)!;
      assert.equal(volta.month, "2027-01");
      assert.equal(volta.status, "Pendente");
    },
  );
});

test("'comprometido em janeiro' antes de janeiro existir já conta o salário", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(
    (d) => {
      d.incomes = [inc(1, "2026-11", "Salário", 5000, { status: "Recebido", dia: 5 }), inc(2, "2026-12", "Salário", 5000, { status: "Recebido", dia: 5 })];
      d.seq.income = 2;
      d.recurring = [rec(1, "Aluguel", 1500, { dia: 10 })];
      d.seq.recurring = 1;
    },
    async () => {
      const r = await runText("quanto já tenho comprometido em janeiro?", { source: "app", today: "2026-12-20", hora: 12 });
      assert.doesNotMatch(r.reply, /Ainda não tem ganho previsto/, r.reply);
      assert.match(r.reply, /5\.000,00/, r.reply);
    },
  );
});

test("quem não é o administrador não vê a palavra 'administrador'", async () => {
  const { definirWhatsapp, criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario("Pessoa W", "pessoaw", "senha-pessoa-w-123");
  const msg = await definirWhatsapp(r.usuario!.id, "81 99999-0001", "5581999990001");
  assert.ok(msg);
  assert.doesNotMatch(msg!, /administrador/i);
});

test("cartão que fecha dia 30: em fevereiro fecha no dia 28 e a compra desse dia vai para a próxima, como nos outros meses", async () => {
  const { mesDaFatura } = await import("../src/lib/finance");
  const cfg = { fechamento: 30, vencimento: 10 };
  assert.equal(mesDaFatura("2027-01-29", cfg), "2027-02");
  assert.equal(mesDaFatura("2027-01-30", cfg), "2027-03", "no dia em que fecha, vai para a próxima");
  assert.equal(mesDaFatura("2027-02-27", cfg), "2027-03");
  assert.equal(mesDaFatura("2027-02-28", cfg), "2027-04", "fevereiro fecha no 28: a compra do 28 vai para a próxima");
  assert.equal(mesDaFatura("2027-03-29", cfg), "2027-04");
});
