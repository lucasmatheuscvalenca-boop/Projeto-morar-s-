// O gasto no dia em que aconteceu: madrugada conta no dia anterior, "foi ontem" corrige, e o WhatsApp usa a hora
// em que a mensagem foi mandada. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dia-certo-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;
delete process.env.ANTHROPIC_API_KEY;

const T = "2026-12-03";
let n = 0;

async function comPessoa<R>(fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `pessoa${n}`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 }] as never;
    });
    return fn();
  });
}

async function gastoDeHoje(dia = T) {
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { gastosDoDia } = await import("../src/lib/diaDoGasto");
  const c = computeAll(datasetOf(await readDoc()), T);
  const m = c.months.find((x) => x.key === dia.slice(0, 7))!;
  return Math.round(gastosDoDia(m, dia).reduce((a, b) => a + b.valor, 0) * 100) / 100;
}

test("de madrugada, o gasto sem data conta no dia anterior (e 'hoje' dito vale hoje)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(async () => {
    const r = await runText("uber 30", { source: "app", today: T, hora: 1 });
    assert.match(r.reply, /De madrugada conta no dia anterior \(02\/12\)/, r.reply);
    assert.equal((await readDoc()).bills.find((b) => b.conta === "Uber")?.dia, 2);
    assert.equal(await gastoDeHoje(), 0);
    await runText("lanche 20 hoje", { source: "app", today: T, hora: 2 });
    assert.equal((await readDoc()).bills.find((b) => b.conta === "Lanche")?.dia, 3);
    // de dia, fica no dia
    await runText("padaria 12", { source: "app", today: T, hora: 14 });
    assert.equal((await readDoc()).bills.find((b) => b.conta === "Padaria")?.dia, 3);
  });
});

test("de manhã: 'foi ontem' logo depois de anotar passa o que acabou de ser anotado", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(async () => {
    await runText("padaria 15", { source: "app", today: T, hora: 14 });
    const r = await runText("uber 30, pix rael 150 e lanche 37,75", { source: "app", today: T, hora: 8 });
    assert.match(r.reply, /Se foi ontem, mande \*foi ontem\*/, r.reply);
    assert.equal(await gastoDeHoje(), 232.75);
    const f = await runText("foi ontem", { source: "app", today: T, hora: 8 });
    assert.match(f.reply, /Passei para ontem \(02\/12\): Uber R\$\s?30,00, (Pix )?Rael R\$\s?150,00 e Lanche R\$\s?37,75\./i, f.reply);
    assert.match(f.reply, /Gasto de hoje agora: \*R\$\s?15,00\*/);
    assert.equal(await gastoDeHoje(), 15, "a padaria de hoje fica");
    assert.equal(await gastoDeHoje("2026-12-02"), 217.75);
    // desfazer volta para hoje
    await runText("desfazer", { source: "app", today: T, hora: 8 });
    assert.equal(await gastoDeHoje(), 232.75);
  });
});

test("pelo nome: 'uber, pix rael e lanche foram ontem' passa só esses (o pix da mãe fica)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { mutate } = await import("../src/lib/store");
  await comPessoa(async () => {
    await runText("uber 30, pix rael 150, lanche 37,75 e pix mae 50", { source: "app", today: T, hora: 14 });
    // anotados há horas: o "foi ontem" sem nome passa os de hoje; com nome, só os nomeados
    await mutate((d) => {
      for (const a of d.actions) a.createdAt = "2026-12-03T00:00:00Z";
    });
    const r = await runText("Uber, pix rael e lanche foram ontem", { source: "app", today: T, hora: 9 });
    assert.match(r.reply, /Passei para ontem/, r.reply);
    const { readDoc } = await import("../src/lib/store");
    assert.equal(await gastoDeHoje(), 50, r.reply + JSON.stringify((await readDoc()).bills.map((b) => [b.conta, b.month, b.dia, b.valor])));
    assert.equal(await gastoDeHoje("2026-12-02"), 217.75);
    const nada = await runText("o cinema foi ontem", { source: "app", today: T, hora: 9 });
    assert.match(nada.reply, /Não achei o gasto \*cinema\*/);
    // sem nome e sem nada anotado agora há pouco: os gastos de hoje
    const todos = await runText("os gastos de hoje foram ontem", { source: "app", today: T, hora: 9 });
    assert.match(todos.reply, /Mae R\$\s?50,00/i, todos.reply);
    assert.equal(await gastoDeHoje(), 0);
  });
});

test("WhatsApp: a mensagem usa a hora em que foi mandada", async () => {
  const { extractMessages } = await import("../src/lib/whatsapp");
  const ts = Math.floor(Date.now() / 1000) - 3600;
  const [m] = extractMessages({ entry: [{ changes: [{ value: { messages: [{ id: "x", from: "5500000000000", type: "text", timestamp: String(ts), text: { body: "uber 30" } }] } }] }] });
  assert.equal(m.enviadaEm?.getTime(), ts * 1000);
  const [velha] = extractMessages({ entry: [{ changes: [{ value: { messages: [{ id: "y", from: "5500000000000", type: "text", timestamp: "100", text: { body: "uber 30" } }] } }] }] });
  assert.equal(velha.enviadaEm, undefined, "hora absurda não vale");
});

test("quem começou no app neste mês: de madrugada no dia 1 o gasto fica no dia 1 (ontem é antes do começo e sumiria)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc, mutate } = await import("../src/lib/store");
  await comPessoa(async () => {
    await mutate((d) => {
      d.settings.comecoEm = "2027-01-01";
      d.months = [{ key: "2027-01", guardado: null }];
    });
    const r = await runText("marmita 18", { source: "app", today: "2027-01-01", hora: 0 });
    assert.doesNotMatch(r.reply, /De madrugada/, r.reply);
    const b = (await readDoc()).bills.find((x) => x.conta === "Marmita");
    assert.equal(b?.month, "2027-01");
    assert.equal(b?.dia, 1);
    // e "foi ontem" não leva para antes do começo
    const r2 = await runText("foi ontem", { source: "app", today: "2027-01-01", hora: 0 });
    assert.match(r2.reply, /antes de você começar no app \(em janeiro\)/, r2.reply);
    assert.equal((await readDoc()).bills.find((x) => x.conta === "Marmita")?.month, "2027-01");
  });
});
