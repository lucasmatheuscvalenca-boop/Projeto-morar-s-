import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarAjusteMeses, copiaAntes, desfazerAjusteMeses, precisaAjuste, previaAjusteMeses } from "../src/lib/ajusteMeses";
import { emptyDoc, type Doc } from "../src/lib/store";

function docExemplo(): Doc {
  const d = emptyDoc();
  d.settings.cartao = { fechamento: 3, vencimento: 10, limite: 3000, desde: "2026-11-01" };
  d.months = [{ key: "2026-10", guardado: 4110 }, { key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
  const inc = (id: number, month: string, descricao: string, tipo: "Fixo" | "Comissão" | "Saldo anterior", o: Partial<Doc["incomes"][number]> = {}) =>
    ({ id, month, descricao, tipo, valorSistema: null, ganhoManual: null, status: "Pendente" as const, valorRecebido: null, obs: null, auto: tipo === "Saldo anterior", ordem: id, ...o });
  d.incomes = [
    inc(1, "2026-10", "Fixo mensal", "Fixo", { ganhoManual: 3836, status: "Recebido" }),
    inc(2, "2026-10", "Dra. Marina", "Comissão", { valorSistema: 30000, status: "Recebido" }),
    inc(3, "2026-11", "Saldo do mês anterior", "Saldo anterior"),
    inc(4, "2026-11", "Fixo mensal", "Fixo", { ganhoManual: 3836 }),
    inc(5, "2026-11", "Dr. Silva", "Comissão", { valorSistema: 12330 }),
    inc(6, "2026-12", "Saldo do mês anterior", "Saldo anterior"),
  ];
  const rec = (id: number, conta: string, valor: number, inicio: string, parcelas: number | null) =>
    ({ id, conta, valor, inicio, parcelas, tipo: parcelas ? ("Parcela" as const) : ("Fixa" as const), dia: null, ordem: id });
  d.recurring = [rec(1, "Telefone", 1370, "2026-08-01", 8), rec(2, "Casa do Ano Novo", 205, "2026-11-01", 2), rec(3, "Curso", 289, "2026-09-01", 6), rec(4, "Cartão de crédito", 890.5, "2026-12-01", null)];
  d.recurringPaid = [{ recurringId: 1, month: "2026-10", pago: true }];
  const bill = (id: number, month: string, conta: string, valor: number, origem: string, createdAt: string, dia: number | null = null) =>
    ({ id, month, conta, tipo: "Variável" as const, dia, valor, pago: false, noCartao: false, origem, createdAt });
  d.bills = [
    bill(1, "2026-10", "Cartão de crédito", 822, "planilha", "2026-10-01T12:00:00Z"),
    bill(2, "2026-10", "Moto", 685, "planilha", "2026-10-01T12:00:00Z"),
    bill(3, "2026-11", "Almoço", 32, "whatsapp", "2026-11-20T15:00:00Z", 20),
    bill(4, "2026-10", "Conta esquecida", 50, "app", "2026-11-25T15:00:00Z"),
  ];
  d.actions = [{ id: 1, source: "app", summary: "Pago", undo: [{ op: "setRecurringPaid", recurringId: 1, month: "2026-10", pago: false }], undone: false, createdAt: "2026-11-01T12:00:00Z" }];
  return d;
}

test("Ajuste dos meses: ganhos, guardado e contas da planilha andam um mês", () => {
  const d = docExemplo();
  const r = aplicarAjusteMeses(d);
  assert.deepEqual(d.incomes.map((i) => i.month), ["2026-11", "2026-11", "2026-12", "2026-12", "2026-12", "2027-01"]);
  assert.deepEqual(d.months.map((m) => [m.key, m.guardado]), [["2026-11", 4110], ["2026-12", null], ["2027-01", null]]);
  const b = Object.fromEntries(d.bills.map((x) => [x.conta, x]));
  assert.equal(b["Cartão de crédito"].month, "2026-11");
  assert.equal(b["Moto"].month, "2026-11");
  assert.equal(b["Conta esquecida"].month, "2026-11", "lançada no app para outro mês também anda");
  assert.equal(b["Almoço"].month, "2026-11", "gasto do dia a dia fica onde está");
  assert.equal(b["Almoço"].dia, 20);
  assert.equal(r.meses[0].de, "2026-10");
  assert.equal(r.meses[0].para, "2026-11");
  assert.equal(r.meses[0].guardado, 4110);
  assert.deepEqual(r.meses[0].ganhos.map((g) => g.valor), [3836, 3000]);
});

test("Ajuste dos meses: vencimentos, casa do Ano Novo e telefone", () => {
  const d = docExemplo();
  const r = aplicarAjusteMeses(d);
  const rc = Object.fromEntries(d.recurring.map((x) => [x.conta, x]));
  assert.equal(rc["Cartão de crédito"].dia, 1);
  assert.equal(rc["Casa do Ano Novo"].dia, 15);
  assert.equal(rc["Casa do Ano Novo"].categoria, "Viagem");
  assert.equal(rc["Curso"].dia, 3);
  assert.equal(rc["Curso"].inicio, "2026-10-01");
  assert.equal(d.bills.find((x) => x.conta === "Cartão de crédito")!.dia, 1);
  assert.equal(d.bills.find((x) => x.conta === "Moto")!.dia, 3);
  assert.equal(d.settings.cartao!.vencimento, 1);
  // telefone: R$ 1.000 e a última parcela em fevereiro de 2027
  assert.equal(rc["Telefone"].valor, 1000);
  assert.equal(rc["Telefone"].inicio, "2026-09-01");
  assert.equal(rc["Telefone"].parcelas, 6, "set/26 a fev/27");
  assert.ok(r.telefone && r.telefone.depois.includes("fev/27"));
  assert.deepEqual(d.recurringPaid.map((p) => p.month), ["2026-11"]);
  assert.equal(d.actions[0].undo, null, "o desfazer antigo não vale mais");
  assert.equal(r.avisos.length, 0);
});

test("Ajuste dos meses: a prévia não muda nada e o desfazer volta tudo, mantendo o que veio depois", () => {
  const d = docExemplo();
  const antes = JSON.stringify(d);
  previaAjusteMeses(d);
  assert.equal(JSON.stringify(d), antes, "prévia não mexe");
  assert.ok(precisaAjuste(d));
  const copia = copiaAntes(d);
  aplicarAjusteMeses(d);
  d.ajusteMeses = { aplicadoEm: "2026-11-29T12:00:00Z", antes: copia };
  assert.ok(!precisaAjuste(d));
  d.bills.push({ id: 99, month: "2026-11", conta: "Uber", tipo: "Variável", dia: 29, valor: 20, pago: true, noCartao: false, origem: "app", createdAt: "2026-11-29T13:00:00Z" });
  assert.ok(desfazerAjusteMeses(d));
  assert.equal(d.incomes.find((i) => i.id === 1)!.month, "2026-10");
  assert.equal(d.recurring.find((r) => r.conta === "Telefone")!.valor, 1370);
  assert.equal(d.settings.cartao!.vencimento, 10);
  assert.ok(d.bills.some((b) => b.id === 99), "o gasto lançado depois continua");
  assert.ok(d.ajusteMeses?.desfeitoEm);
});

test("Ajuste dos meses: avisa quando não acha o telefone ou a casa", () => {
  const d = docExemplo();
  d.recurring = d.recurring.filter((r) => r.conta !== "Telefone" && r.conta !== "Casa do Ano Novo");
  const r = aplicarAjusteMeses(d);
  assert.equal(r.telefone, null);
  assert.equal(r.avisos.length, 2);
});

test("Guardar num plano pelo texto: \"guardei 500 no morar só\"", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const [a] = parseMessage("guardei 500 no morar só", "2026-11-29");
  assert.equal(a.kind, "guardar");
  assert.ok(a.kind === "guardar" && a.destino && /morar/i.test(a.destino));
  const [b] = parseMessage("guardei 1000", "2026-11-29");
  assert.ok(b.kind === "guardar" && !b.destino);
});
