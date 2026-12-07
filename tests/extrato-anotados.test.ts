// Extrato com gastos que a pessoa já anotou: o app lança só o que falta, reconhece o que já estava
// e pergunta quando o valor bate com uma anotação de outro nome. No começo do mês vale também o mês que acabou.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "extrato-anotados-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-03";
const g = (data: string, descricao: string, valor: number, tipo?: string) => ({ data, descricao, valor, entrada: false, ...(tipo ? { tipo } : {}) });

test("comparar: já anotado, dúvida e novo; o mês que acabou só nos 10 primeiros dias", async () => {
  const { compararComAnotados, mesesDoExtrato } = await import("../src/lib/extrato");
  assert.deepEqual(mesesDoExtrato("2026-12-03"), ["2026-11", "2026-12"]);
  assert.deepEqual(mesesDoExtrato("2026-12-15"), ["2026-12"]);
  assert.deepEqual(mesesDoExtrato("2027-01-02"), ["2026-12", "2027-01"]);
  const lancs = [
    g("2026-11-30", "Padaria Pão Quente", 18.5),
    g("2026-12-01", "Uber Trip", 23.9),
    g("2026-12-01", "Restaurante Sabor", 41.6),
    g("2026-12-02", "Mercado Boa Vista", 87.4),
    g("2026-12-02", "João da Silva", 50, "pix_pessoa"),
    g("2026-10-15", "Loja antiga", 99),
  ];
  const ja = [
    { mes: "2026-12", dia: 1, valor: 23.9, conta: "uber" },
    { mes: "2026-12", dia: 1, valor: 41.6, conta: "almoço" },
  ];
  const r = compararComAnotados(lancs, T, ja, []);
  assert.deepEqual(r.novos.map((x) => x.descricao), ["Padaria Pão Quente", "Mercado Boa Vista"]);
  assert.deepEqual(r.jaAnotados.map((x) => [x.l.descricao, x.anotado.conta]), [["Uber Trip", "uber"]]);
  assert.deepEqual(r.duvidas.map((x) => [x.l.descricao, x.anotado.conta]), [["Restaurante Sabor", "almoço"]]);
  // depois do dia 10 o fim do mês passado não entra mais
  assert.deepEqual(compararComAnotados(lancs, "2026-12-15", ja, []).novos.map((x) => x.descricao), ["Mercado Boa Vista"]);
  // valor igual mas longe no tempo (mais de 3 dias) é outro gasto
  assert.equal(compararComAnotados([g("2026-12-09", "Restaurante Sabor", 41.6)], "2026-12-09", ja, []).novos.length, 1);
  // a anotação com o nome certo não é "gasta" numa dúvida antes da hora
  const r2 = compararComAnotados([g("2026-12-01", "Lanchonete X", 23.9), g("2026-12-01", "Uber Trip", 23.9)], T, [{ mes: "2026-12", dia: 1, valor: 23.9, conta: "uber" }], []);
  assert.deepEqual(r2.jaAnotados.map((x) => x.l.descricao), ["Uber Trip"]);
  assert.deepEqual(r2.novos.map((x) => x.descricao), ["Lanchonete X"]);
});

test("respostas às dúvidas", async () => {
  const { responderDuvidas } = await import("../src/lib/commands");
  const itens = [{ n: 1 }, { n: 2 }, { n: 3 }];
  assert.deepEqual(responderDuvidas("é o mesmo", itens), { lancar: [] });
  assert.deepEqual(responderDuvidas("São os mesmos!", itens), { lancar: [] });
  assert.deepEqual(responderDuvidas("sim", itens), { lancar: [] });
  assert.deepEqual(responderDuvidas("lança", itens), { lancar: [1, 2, 3] });
  assert.deepEqual(responderDuvidas("não, são outros", itens), null, "frase mista não é decidida às cegas");
  assert.deepEqual(responderDuvidas("são outros", itens), { lancar: [1, 2, 3] });
  assert.deepEqual(responderDuvidas("lança o 2", itens), { lancar: [2] });
  assert.deepEqual(responderDuvidas("lança o 1 e o 3", itens), { lancar: [1, 3] });
  assert.deepEqual(responderDuvidas("o 2 é o mesmo", itens), { lancar: [1, 3] });
  assert.equal(responderDuvidas("uber 25", itens), null, "outra mensagem segue o caminho normal");
});

test("na conversa: lança o que falta, avisa o que já estava, pergunta a dúvida e lança depois do sim", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Lia", "lia", "senha-da-lia-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-11");
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null } as never);
      ops.addBill(d, { month: "2026-12", conta: "uber", dia: 1, valor: 23.9, pago: true } as never);
      ops.addBill(d, { month: "2026-12", conta: "almoço", dia: 1, valor: 41.6, pago: true } as never);
    });
    const extrato = [
      "30/11 PADARIA PAO QUENTE -18,50",
      "01/12 UBER TRIP -23,90",
      "01/12 RESTAURANTE SABOR -41,60",
      "02/12 MERCADO BOA VISTA -87,40",
      "02/12 FARMACIA CENTRAL -12,00",
      "02/12 CAFE DA ESQUINA -6,50",
    ].join("\n");
    const lido = await runText(extrato, { source: "app", today: T });
    assert.match(lido.reply, /Lancei 4 gastos de novembro e dezembro que ainda não estavam anotados \(R\$ 124,40\):\n• Padaria pao quente R\$ 18,50 \(30\/11\)/);
    assert.match(lido.reply, /Já estavam anotados, então não lancei de novo:\n• Uber trip R\$ 23,90 \(01\/12\)/);
    assert.match(lido.reply, /Fiquei em dúvida em um/);
    assert.match(lido.reply, /Restaurante sabor · R\$ 41,60 \(você anotou “almoço” no dia 1\)/);
    assert.match(lido.reply, /Livre no mês/);
    let d = await readDoc();
    assert.ok(d.bills.some((b) => b.month === "2026-11" && /padaria/i.test(b.conta) && b.dia === 30), "o gasto de 30/11 foi para novembro");
    assert.equal(d.bills.filter((b) => b.month === "2026-12").length, 5, "uber e almoço anotados antes + mercado, farmácia e café");
    assert.equal(d.duvidasExtrato?.itens.length, 1);
    // ele diz que é outro gasto: entra
    const resp = await runText("lança", { source: "app", today: T });
    assert.match(resp.reply, /Lancei o gasto: Restaurante sabor R\$ 41,60 \(01\/12\)/);
    assert.match(resp.reply, /Livre no mês/);
    d = await readDoc();
    assert.equal(d.bills.filter((b) => b.month === "2026-12").length, 6);
    assert.equal(d.duvidasExtrato, undefined);
    // o mesmo extrato de novo: nada entra, e a dúvida já resolvida vira "já anotado"
    const denovo = await runText(extrato, { source: "app", today: T });
    assert.doesNotMatch(denovo.reply, /Lancei/);
    assert.doesNotMatch(denovo.reply, /dúvida/);
    d = await readDoc();
    assert.equal(d.bills.length, 7);
  });
});

test("comparar: o mesmo nome com o valor arredondado já estava anotado", async () => {
  const { compararComAnotados } = await import("../src/lib/extrato");
  const lancs = [
    g("2026-12-01", "Uber", 4.98),
    g("2026-12-01", "Uber", 5.9),
    g("2026-12-02", "Uber", 21.94),
    g("2026-12-02", "Restaurante Sabor", 193.93),
    g("2026-12-02", "Padaria Pão Quente", 12.4),
    g("2026-12-02", "Mercado Boa Vista", 30),
  ];
  const ja = [
    // "uber 6" anotado: fica com o de 5,90 (o mais parecido), não com o de 4,98
    { mes: "2026-12", dia: 1, valor: 6, conta: "uber" },
    { mes: "2026-12", dia: 2, valor: 22, conta: "Uber" },
    { mes: "2026-12", dia: 2, valor: 190, conta: "restaurante sabor" },
    // nome diferente e valor só parecido: não é o mesmo
    { mes: "2026-12", dia: 2, valor: 12, conta: "lanche" },
    // o mesmo nome, mas longe demais no valor: é outro gasto
    { mes: "2026-12", dia: 2, valor: 45, conta: "mercado" },
  ];
  const r = compararComAnotados(lancs, T, ja, []);
  assert.deepEqual(r.jaAnotados.map((x) => [x.l.valor, x.anotado.valor]), [[5.9, 6], [21.94, 22], [193.93, 190]]);
  assert.deepEqual(r.novos.map((x) => x.valor), [4.98, 12.4, 30]);
  assert.equal(r.duvidas.length, 0);
  // o valor exato vem antes do arredondado
  const r2 = compararComAnotados([g("2026-12-01", "Uber", 5.9), g("2026-12-01", "Uber", 6)], T, [{ mes: "2026-12", dia: 1, valor: 6, conta: "uber" }], []);
  assert.deepEqual(r2.jaAnotados.map((x) => x.l.valor), [6]);
  assert.deepEqual(r2.novos.map((x) => x.valor), [5.9]);
});

test("extrato colado: o Uber anotado com o valor arredondado não é lançado de novo", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Rui", "rui", "senha-do-rui-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null } as never);
      ops.addBill(d, { month: "2026-12", conta: "uber", dia: 5, valor: 22, pago: true } as never);
      ops.addBill(d, { month: "2026-12", conta: "restaurante", dia: 4, valor: 190, pago: true } as never);
    });
    const extrato = [
      "04/12 RESTAURANTE BOM PRATO -193,93",
      "05/12 UBER -21,94",
      "05/12 UBER -21,95",
      "05/12 UBER -3,00",
      "05/12 LOJA DE PRESENTES -47,30",
      "06/12 DOACAO -10,00",
    ].join("\n");
    const lido = await runText(extrato, { source: "app", today: "2026-12-07" });
    assert.match(lido.reply, /Já estavam anotados, então não lancei de novo:\n• Restaurante bom prato R\$ 193,93 \(04\/12\) · você anotou R\$ 190,00\n• Uber R\$ 21,95 \(05\/12\) · você anotou R\$ 22,00/);
    assert.match(lido.reply, /Lancei 4 gastos de dezembro que ainda não estavam anotados \(R\$ 82,24\):\n• Uber R\$ 21,94 \(05\/12\)/);
    const d = await readDoc();
    assert.equal(d.bills.filter((b) => b.month === "2026-12" && /uber/i.test(b.conta)).length, 3, "o anotado e os dois que faltavam");
  });
});
