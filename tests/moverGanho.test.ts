import { test } from "node:test";
import assert from "node:assert/strict";

process.env.AUTH_SECRET = "teste";

const T = "2026-11-29";

test("ganho a receber passa para o mês em que cai, e o desfazer volta", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-11");
  ops.ensureMonth(d, "2026-12");
  ops.addIncome(d, { month: "2026-11", descricao: "Pagamento do dia 1º", tipo: "Outro", valorSistema: null, ganhoManual: 1350, status: "Pendente", valorRecebido: null, obs: null });
  const id = d.incomes.find((i) => i.descricao === "Pagamento do dia 1º")!.id;
  const mes = (k: string) => computeAll(datasetOf(d), T).months.find((m) => m.key === k)!;
  assert.equal(mes("2026-11").aReceber, 1350);

  const undo = ops.moverGanho(d, id, "2026-12");
  assert.equal(mes("2026-11").aReceber, 0, "sai de novembro");
  assert.equal(mes("2026-12").incomes.find((i) => i.id === id)!.falta, 1350, "entra em dezembro, a receber");

  for (const op of [...undo].reverse()) ops.applyUndo(d, op);
  assert.equal(mes("2026-11").aReceber, 1350, "desfazer devolve para novembro");
  assert.deepEqual(ops.moverGanho(d, id, "2026-11"), [], "mesmo mês: nada muda");
});

test("ganho recebido em parte: o recebido fica, só o restante vai para o mês seguinte", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-11");
  ops.addIncome(d, { month: "2026-11", descricao: "Clínica Sorriso", tipo: "Comissão", valorSistema: 25000, ganhoManual: null, status: "Parcial", valorRecebido: 1250, obs: null });
  const id = d.incomes.find((i) => i.descricao === "Clínica Sorriso")!.id;
  const mes = (k: string) => computeAll(datasetOf(d), T).months.find((m) => m.key === k)!;
  const recebidoAntes = mes("2026-11").recebido;

  ops.moverGanho(d, id, "2026-12");
  const nov = mes("2026-11");
  const dez = mes("2026-12");
  assert.equal(nov.recebido, recebidoAntes, "o que já entrou continua em novembro");
  assert.equal(nov.aReceber, 0);
  assert.equal(nov.contratosFechados, 25000, "o contrato continua contando no mês em que foi fechado");
  const resto = dez.incomes.find((i) => i.descricao === "Clínica Sorriso (restante)")!;
  assert.equal(resto.falta, 1250);
  assert.equal(dez.contratosFechados, 0, "o restante não conta o contrato de novo");
});

test("correção pedida: os R$ 1.350 a receber de novembro passam para dezembro, uma vez só", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { aplicarMigracoes } = await import("../src/lib/migracoes");
  const mes = (d: any, k: string) => computeAll(datasetOf(d), T).months.find((m) => m.key === k)!;

  // 1) o ganho a receber está lançado em novembro
  const a = emptyDoc();
  ops.ensureMonth(a, "2026-10"); ops.ensureMonth(a, "2026-12");
  ops.addIncome(a, { month: "2026-11", descricao: "Fixo", tipo: "Fixo", valorSistema: null, ganhoManual: 5000, status: "Recebido", valorRecebido: null, obs: null });
  ops.addIncome(a, { month: "2026-11", descricao: "Comissão Dr. Silva", tipo: "Outro", valorSistema: null, ganhoManual: 1350, status: "Pendente", valorRecebido: null, obs: null });
  assert.equal(mes(a, "2026-11").aReceber, 1350);
  assert.equal(aplicarMigracoes(a, T), true);
  assert.equal(mes(a, "2026-11").aReceber, 0);
  assert.ok(mes(a, "2026-12").incomes.some((i) => i.descricao === "Comissão Dr. Silva" && i.falta === 1350));
  assert.equal(mes(a, "2026-11").recebido, 5000, "o que já entrou não muda");
  assert.equal(aplicarMigracoes(a, T), false, "não roda de novo");
  assert.match(a.actions[a.actions.length - 1].summary, /passou para dezembro/);
  ops.undoLast(a);
  assert.equal(mes(a, "2026-11").aReceber, 1350, "dá para desfazer");

  // 2) o valor a receber de novembro é o "Saldo do mês anterior" (veio de outubro)
  const b = emptyDoc();
  ops.ensureMonth(b, "2026-10"); ops.ensureMonth(b, "2026-12");
  ops.addIncome(b, { month: "2026-10", descricao: "Cliente de outubro", tipo: "Outro", valorSistema: null, ganhoManual: 1350, status: "Pendente", valorRecebido: null, obs: null });
  assert.equal(mes(b, "2026-11").aReceber, 1350);
  aplicarMigracoes(b, T);
  assert.equal(mes(b, "2026-11").aReceber, 0);
  assert.equal(mes(b, "2026-10").aReceber, 0);
  assert.ok(mes(b, "2026-12").incomes.some((i) => i.descricao === "Cliente de outubro" && i.falta === 1350));

  // 3) outro valor: não mexe em nada
  const c = emptyDoc();
  ops.ensureMonth(c, "2026-12");
  ops.addIncome(c, { month: "2026-11", descricao: "Outro", tipo: "Outro", valorSistema: null, ganhoManual: 900, status: "Pendente", valorRecebido: null, obs: null });
  aplicarMigracoes(c, T);
  assert.equal(mes(c, "2026-11").aReceber, 900);
  assert.equal(aplicarMigracoes(c, T), false);
});
