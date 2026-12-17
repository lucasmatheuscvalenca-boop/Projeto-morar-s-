import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "controle-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.AUTH_SECRET = "teste";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.BLOB_READ_WRITE_TOKEN;

const T = "2026-11-28";

before(async () => {
  const { fixture } = await import("./fixture");
  const { importBackup } = await import("../src/lib/repo");
  const f = fixture();
  await importBackup({ app: "controle-financeiro", versao: 1, ...f });
});

test("gasto, cartão, pagar, receber, guardar e desfazer pelo texto", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const nov = async () => (await getComputed(T)).c.months.find((m) => m.key === "2026-11")!;
  const antes = await nov();

  let r = await runText("acabei de gastar 45,90 no mercado", { source: "whatsapp", today: T });
  assert.match(r.reply, /Anotado: \*R\$ 45,90\* · Mercado/);
  assert.ok(Math.abs((await nov()).contas - (antes.contas + 45.9)) < 0.01);

  r = await runText("comprei um tênis de 299 no cartão", { source: "whatsapp", today: T });
  assert.match(r.reply, /fatura/);
  assert.ok(Math.abs((await nov()).contas - (antes.contas + 45.9)) < 0.01, "cartão não soma nas contas");

  r = await runText("paguei o telefone", { source: "whatsapp", today: T });
  assert.match(r.reply, /Paga: \*Telefone\* \(4\/8\)/);
  assert.equal((await nov()).recorrentes.find((x) => x.recurring.conta === "Telefone")!.pago, true);

  r = await runText("recebi o fixo", { source: "whatsapp", today: T });
  assert.match(r.reply, /Recebido de \*Fixo mensal\*/);

  r = await runText("guardei 1000", { source: "whatsapp", today: T });
  assert.equal((await nov()).guardado, 1000);
  r = await runText("desfazer", { source: "whatsapp", today: T });
  assert.match(r.reply, /Desfeito/);
  assert.equal((await nov()).guardado, null);

  r = await runText("resumo", { source: "whatsapp", today: T });
  assert.match(r.reply, /Novembro 2026/);
  assert.equal(r.changed, false);
});

test("perguntas respondidas sem o Claude", async () => {
  const { runText } = await import("../src/lib/commands");
  let r = await runText("almocei 32 conto no japa", { source: "whatsapp", today: T });
  assert.match(r.reply, /Anotado: \*R\$ 32,00\* · Almoço no japa \(Alimentação\)/);
  r = await runText("quanto gastei com mercado esse mês?", { source: "whatsapp", today: T });
  assert.match(r.reply, /\*Mercado · novembro\*/);
  assert.match(r.reply, /R\$ 45,90/);
  r = await runText("quanto gastei esse mês?", { source: "whatsapp", today: T });
  assert.match(r.reply, /Gastos de novembro por categoria/);
  assert.match(r.reply, /Alimentação: R\$/);
  r = await runText("quanto gastei hoje?", { source: "whatsapp", today: T });
  assert.match(r.reply, /Almoço no japa: R\$ 32,00/);
  r = await runText("e a minha meta?", { source: "whatsapp", today: T });
  assert.match(r.reply, /Guardado em novembro/);
  assert.equal(r.changed, false);
  await runText("desfazer", { source: "whatsapp", today: T });
});

test("gravações ao mesmo tempo não se perdem", async () => {
  const { act, ops, getComputed } = await import("../src/lib/repo");
  await Promise.all(
    Array.from({ length: 8 }, (_, i) => act("app", `t${i}`, (d) => ops.addBill(d, { month: "2026-12", conta: `Teste ${i}`, valor: 1, pago: true }))),
  );
  const dez = (await getComputed(T)).c.months.find((m) => m.key === "2026-12")!;
  assert.equal(dez.avulsas.filter((b) => b.conta.startsWith("Teste ")).length, 8);
});

test("cria o mês novo usando o anterior como modelo", async () => {
  const { getComputed } = await import("../src/lib/repo");
  const { c } = await getComputed("2027-05-03");
  const keys = c.months.map((m) => m.key);
  assert.ok(keys.includes("2027-04") && keys.includes("2027-05"), "criou abril e maio");
  const mai = c.months.find((m) => m.key === "2027-05")!;
  assert.deepEqual(mai.incomes.map((i) => i.descricao), ["Saldo do mês anterior", "Fixo mensal"]);
});

test("segredos ficam criptografados", async () => {
  const { encrypt, decrypt } = await import("../src/lib/secrets");
  const e = encrypt("sk-ant-segredo");
  assert.ok(!e.includes("segredo"));
  assert.equal(decrypt(e), "sk-ant-segredo");
});

test("contrato novo vai para o mês em que a comissão cai; guardar num plano soma no plano e no mês", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { mutate } = await import("../src/lib/store");
  let r = await runText("fechei contrato de 20 mil com Dra. Beatriz", { source: "whatsapp", today: T });
  assert.match(r.reply, /cai dia 15 de dezembro/);
  const { c } = await getComputed(T);
  assert.ok(c.months.find((m) => m.key === "2026-12")!.incomes.some((i) => i.descricao === "Dra. Beatriz"));
  assert.ok(!c.months.find((m) => m.key === "2026-11")!.incomes.some((i) => i.descricao === "Dra. Beatriz"));

  await mutate((d) => {
    d.metas.push({ id: 77, nome: "Morar só", alvo: 20000, prazo: "2027-05", atual: 1000 });
  });
  const guardadoAntes = (await getComputed(T)).c.months.find((m) => m.key === "2026-11")!.guardado ?? 0;
  r = await runText("guardei 500 no morar só", { source: "whatsapp", today: T });
  assert.match(r.reply, /Guardado no plano \*Morar só\*/);
  const depois = await getComputed(T);
  assert.equal(depois.doc.metas.find((m) => m.id === 77)!.atual, 1500);
  assert.equal(depois.c.months.find((m) => m.key === "2026-11")!.guardado, guardadoAntes + 500);
  r = await runText("desfazer", { source: "whatsapp", today: T });
  assert.equal((await getComputed(T)).doc.metas.find((m) => m.id === 77)!.atual, 1000, "desfazer volta o plano");
});

test("\"quero guardar 400 por mês\" muda a meta de guardar; não vira conta fixa", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { readDoc } = await import("../src/lib/store");
  const fixasAntes = (await readDoc()).recurring.length;
  const ganhos = (await getComputed(T)).c.months.find((m) => m.key === "2026-11")!.ganhos;
  assert.ok(ganhos > 400);
  const esperado = Math.ceil((400 / ganhos) * 100 - 1e-9) / 100;

  let r = await runText("quero guardar 400 por mês", { source: "whatsapp", today: T });
  assert.match(r.reply, /Mudei a sua meta de guardar de 30% para/);
  let d = await readDoc();
  assert.equal(d.recurring.length, fixasAntes, "não cria conta fixa");
  assert.ok(Math.abs(d.settings.metaGuardar - esperado) < 1e-9);
  assert.ok(ganhos * d.settings.metaGuardar >= 400 - 0.005, "o valor pedido cabe na meta");

  r = await runText("quero guardar 30% por mês", { source: "whatsapp", today: T });
  assert.match(r.reply, /para \*30%\*/);
  d = await readDoc();
  assert.ok(Math.abs(d.settings.metaGuardar - 0.3) < 1e-9);

  r = await runText("quero guardar 99% por mês", { source: "whatsapp", today: T });
  assert.match(r.reply, /de 1% a 95%/);
  assert.ok(Math.abs((await readDoc()).settings.metaGuardar - 0.3) < 1e-9);
});
