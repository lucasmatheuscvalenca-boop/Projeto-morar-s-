import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cadastro-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-01";

test("leitor: lista colada vira contas fixas, parcelas e ganho fixo", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const lista = "Contas fixas:\n- Aluguel 1.200 dia 5\n- Luz 150 dia 10\n- Internet 99,90\n- Celular 10x de 300 dia 20\nCarro: parcela 3 de 10, R$ 800, vence dia 15\nSalário 3500, cai dia 5";
  const r = parseMessage(lista, T);
  assert.deepEqual(r, [
    { kind: "contaFixa", conta: "Aluguel", valor: 1200, dia: 5, parcelas: null },
    { kind: "contaFixa", conta: "Luz", valor: 150, dia: 10, parcelas: null },
    { kind: "contaFixa", conta: "Internet", valor: 99.9, dia: null, parcelas: null },
    { kind: "contaFixa", conta: "Celular", valor: 300, dia: 20, parcelas: 10 },
    { kind: "contaFixa", conta: "Carro", valor: 800, dia: 15, parcelas: 10, parcelaAtual: 3 },
    { kind: "ganhoFixo", descricao: "Salário", valor: 3500, dia: 5 },
  ]);
  assert.deepEqual(parseMessage("geladeira 2000 em 10x", T), [{ kind: "contaFixa", conta: "Geladeira", valor: 200, dia: null, parcelas: 10 }]);
  assert.deepEqual(parseMessage("telefone 1000 até fevereiro", T), [{ kind: "contaFixa", conta: "Telefone", valor: 1000, dia: null, parcelas: 3 }]);
  assert.deepEqual(parseMessage("academia 100 por mês", T), [{ kind: "contaFixa", conta: "Academia", valor: 100, dia: null, parcelas: null }]);
  assert.deepEqual(parseMessage("recebo 3500 de salário todo dia 5", T), [{ kind: "ganhoFixo", descricao: "Salário", valor: 3500, dia: 5 }]);
  // o que já funcionava continua igual
  assert.equal(parseMessage("paguei a parcela do carro", T)[0].kind, "pagar");
  assert.equal(parseMessage("recebi o salário", T)[0].kind, "recebimento");
  assert.equal(parseMessage("comprei tênis 299 no cartão em 3x", T)[0].kind, "gasto");
  assert.equal(parseMessage("uber 23 ontem", T)[0].kind, "gasto");
  assert.equal(parseMessage("gastei 50 no mercado e 20 na farmácia", T).length, 2);
});

test("conta nova: colar a lista no chat cadastra tudo, e um desfazer tira tudo", async () => {
  const { ADMIN, comUsuario, readDocDe } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const ana = (await criarUsuario("Ana", "ana", "senha-da-ana")).usuario!;

  await comUsuario(ana.id, async () => {
    const r = await runText("Minhas contas fixas:\nAluguel 1200 dia 5\nLuz 150 dia 10\nCelular 10x de 300 dia 20\nSalário 3500 cai dia 5", { source: "app", today: "2026-12-08" });
    assert.match(r.reply, /\*3 contas cadastradas\* · R\$ 1\.650,00 por mês/);
    assert.match(r.reply, /Celular · 10x de R\$ 300,00 · dia 20 · até set\/27/);
    assert.match(r.reply, /Salário · R\$ 3\.500,00 · cai dia 5/);
    assert.match(r.reply, /O seu salário já caiu\? Era para vir no dia 5\.\nVocê já pagou o aluguel\? Venceu no dia 5\./, "pergunta do que já venceu este mês");
    assert.equal(r.changed, true);

    const { c, doc } = await getComputed("2026-12-08");
    const dez = c.months.find((m) => m.key === "2026-12")!;
    assert.deepEqual(dez.recorrentes.map((x) => `${x.recurring.conta} ${x.parcela}`), ["Aluguel —", "Luz —", "Celular 1/10"]);
    assert.equal(dez.contas, 1650);
    assert.equal(dez.incomes.find((i) => i.descricao === "Salário")!.ganho, 3500);
    assert.equal(doc.settings.diaFixo, 5);

    // mandar de novo atualiza em vez de duplicar
    const r2 = await runText("aluguel 1300 todo dia 5", { source: "app", today: "2026-12-08" });
    assert.match(r2.reply, /atualizada \(era R\$ 1\.200,00\)/);
    assert.equal((await getComputed("2026-12-08")).doc.recurring.length, 3);

    // o mês seguinte já vem com tudo
    const jan = (await getComputed("2027-01-03")).c.months.find((m) => m.key === "2027-01")!;
    assert.equal(jan.recorrentes.find((x) => x.recurring.conta === "Celular")!.parcela, "2/10");
    assert.equal(jan.incomes.find((i) => i.descricao === "Salário")!.ganho, 3500);

    await runText("desfazer", { source: "app", today: "2026-12-08" });
    assert.equal((await getComputed("2026-12-08")).doc.recurring.find((x) => x.conta === "Aluguel")!.valor, 1200);
    await runText("desfazer", { source: "app", today: "2026-12-08" });
    const depois = await getComputed("2026-12-08");
    assert.equal(depois.doc.recurring.length, 0, "um desfazer tira a lista inteira");
    assert.equal(depois.doc.incomes.filter((i) => i.descricao === "Salário" && i.month === "2026-12").length, 0);
    assert.equal(depois.doc.settings.diaFixo, 1);
  });
  // nada disso foi para o administrador
  assert.equal((await readDocDe(ADMIN)).recurring.length, 0);
});
