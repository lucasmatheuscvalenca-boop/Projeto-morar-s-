import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vr-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-20";

test("VR e VA na conversa são ganho fixo, nunca gasto nem conta", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const um = (t: string) => parseMessage(t, T);
  for (const t of ["vr 800, cai dia 1", "VR 800 todo dia 30", "vale refeição 800 cai dia 5", "vale-refeição em dinheiro 750 dia 1", "VR: 800"]) {
    const [it] = um(t);
    assert.equal(it.kind, "ganhoFixo", t);
    assert.equal((it as any).descricao, "VR (vale-refeição)", t);
  }
  assert.equal((um("vale alimentação 400 dia 1")[0] as any).descricao, "VA (vale-alimentação)");
  const lista = um("Contas fixas:\naluguel 900 dia 10\nVR 800 cai dia 1\nsalário 3200 cai dia 5");
  assert.deepEqual(lista.map((i) => i.kind), ["contaFixa", "ganhoFixo", "ganhoFixo"]);
  // gastar o dinheiro do VR continua sendo gasto
  assert.equal(um("gastei 30 no almoço")[0].kind, "gasto");
  assert.equal(um("recebi o vr")[0].kind, "recebimento");
});

test("na conta CLT: salário e VR com dias diferentes; 'recebi o VR' marca o VR", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Cris", "cris", "senha-da-cris");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    const cad = await runText("salário 3200, cai dia 5\nVR 800, cai dia 1\naluguel 900 dia 10", { source: "app", today: T });
    assert.ok(cad.changed);
    const doc = await readDoc();
    assert.equal(doc.settings.diaFixo, 5, "o dia do VR não muda o dia do salário");
    const nov = doc.incomes.filter((i) => i.month === "2026-11" && i.tipo === "Fixo");
    assert.deepEqual(nov.map((i) => [i.descricao, i.ganhoManual, i.dia]).sort(), [["Salário", 3200, 5], ["VR (vale-refeição)", 800, 1]]);
    assert.equal(doc.recurring.length, 1, "só o aluguel é conta");

    const vr = await runText("recebi o vr", { source: "app", today: T });
    assert.ok(vr.changed);
    assert.match(vr.reply, /VR \(vale-refeição\)/);
    const depois = await readDoc();
    assert.equal(depois.incomes.find((i) => i.month === "2026-11" && i.descricao.startsWith("VR"))!.status, "Recebido");
    assert.equal(depois.incomes.find((i) => i.month === "2026-11" && i.descricao === "Salário")!.status, "Pendente");

    const ajuda = await runText("ajuda", { source: "app", today: T });
    assert.match(ajuda.reply, /VR em dinheiro 700, cai dia 3/);
    assert.doesNotMatch(ajuda.reply, /13º|férias/);
    const varia = await runText("recebi o vr 760", { source: "app", today: "2026-12-03" });
    assert.match(varia.reply, /veio menos/);
  });
});

test("VR anotado como conta fixa ou como gasto passa para Ganhos com um toque, e dá para desfazer", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-11");
  ops.ensureMonth(d, "2026-12");
  const { id } = ops.addRecurring(d, { conta: "Vr", valor: 800, dia: 1, inicio: "2026-11-01", parcelas: null, tipo: "Fixa" } as any);
  const antes = computeAll(datasetOf(d), T).months.find((m) => m.key === "2026-11")!;
  assert.equal(antes.contas, 800);

  const undo = ops.beneficioParaGanho(d, { tipo: "rec", id }, "2026-11-01");
  assert.equal(d.recurring.length, 0);
  const nov = computeAll(datasetOf(d), T).months.find((m) => m.key === "2026-11")!;
  assert.equal(nov.contas, 0);
  assert.equal(nov.ganhos, 800);
  const dez = computeAll(datasetOf(d), T).months.find((m) => m.key === "2026-12")!;
  assert.equal(dez.incomes.find((i) => i.descricao === "VR (vale-refeição)")!.dia, 1);
  for (const op of [...undo].reverse()) ops.applyUndo(d, op);
  assert.equal(d.recurring.length, 1, "desfazer volta a conta");
  assert.equal(d.incomes.filter((i) => i.descricao.startsWith("VR")).length, 0);

  // gasto: "vr 800, cai dia 1" que tinha virado gasto
  ops.addBill(d, { month: "2026-11", conta: "Vr e cai", valor: 800, dia: 1, pago: true });
  const bill = d.bills[d.bills.length - 1];
  ops.beneficioParaGanho(d, { tipo: "bill", id: bill.id }, "2026-11-01");
  assert.equal(d.bills.some((b) => b.id === bill.id), false);
  assert.equal(d.incomes.filter((i) => i.descricao === "VR (vale-refeição)" && i.month >= "2026-11").length, 2);
  // o que não é VR não muda
  ops.addBill(d, { month: "2026-11", conta: "Mercado", valor: 100, pago: true });
  assert.deepEqual(ops.beneficioParaGanho(d, { tipo: "bill", id: d.bills[d.bills.length - 1].id }, "2026-11-01"), []);
});
