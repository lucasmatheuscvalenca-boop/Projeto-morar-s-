// O que a primeira pessoa a cadastrar tudo sentiu falta: o cartão pela conversa, o extrato que não conta
// Pix nem dinheiro guardado como gasto, e começar do zero.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "maria-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-30";

test("Cartão pela conversa: 'fecha dia 5' pergunta o vencimento e a fatura entra no mês em que vence", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const r = await criarUsuario("Bia", "bia", "senha-da-bia");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    const um = await runText("a fatura do cartão tá 650 e fecha dia 5", { source: "app", today: T });
    assert.match(um.reply, /Em que dia a fatura vence/);
    assert.doesNotMatch(um.reply, /Fecha/, "'fecha' não vira nome de gasto");
    assert.equal((await readDoc()).bills.length, 0, "nada lançado em novembro");
    const dois = await runText("vence dia 12", { source: "app", today: T });
    assert.match(dois.reply, /fecha dia 5 e vence dia 12/);
    assert.match(dois.reply, /entra nas contas de dezembro/);
    const d = await readDoc();
    assert.deepEqual([d.settings.cartao?.fechamento, d.settings.cartao?.vencimento], [5, 12]);
    assert.equal(d.cartaoPendente, undefined);
    const { c } = await getComputed(T);
    const nov = c.months.find((m) => m.key === "2026-11");
    const dez = c.months.find((m) => m.key === "2026-12");
    assert.equal(nov?.avulsas.filter((b) => b.fatura).length ?? 0, 0, "a fatura não é conta de novembro");
    assert.equal(dez?.fatura?.valor, 650, "a fatura é conta de dezembro");
  });
});

test("Cartão: fatura que já fechou e ainda não venceu fica no mês do vencimento", async () => {
  const { comUsuario } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const r = await criarUsuario("Cris", "cris", "senha-da-cris");
  await comUsuario(r.usuario!.id, async () => {
    const res = await runText("minha fatura de 1.200 fecha dia 25 e vence dia 2", { source: "app", today: T });
    assert.match(res.reply, /entra nas contas de dezembro/);
    const { c } = await getComputed(T);
    assert.equal(c.months.find((m) => m.key === "2026-12")?.fatura?.valor, 1200);
  });
});

test("Extrato: Pix para pessoas, dinheiro guardado, fatura e transferências entre contas não viram gasto", async () => {
  const { gastosNovosDoMes } = await import("../src/lib/extrato");
  const l = (descricao: string, valor: number, tipo: string, entrada = false) => ({ data: "2026-11-10", descricao, valor, entrada, tipo });
  const gastos = gastosNovosDoMes(
    [l("Mercado Boa Vista", 230.55, "compra"), l("Ana Souza", 1500, "pix_pessoa"), l("Caixinha", 2000, "investimento"), l("Fatura Nubank", 640, "fatura_cartao"), l("Maria (outra conta)", 300, "transferencia_propria"), l("Salário", 1800, "entrada", true)],
    T, [], [],
  );
  assert.deepEqual(gastos.map((g) => g.descricao), ["Mercado Boa Vista"]);
});

test("Começar do zero apaga o financeiro e mantém o login, os avisos e o Face ID", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-11");
  ops.addBill(d, { month: "2026-11", conta: "Pix Ana", tipo: "Variável", dia: 10, valor: 1500, pago: true, noCartao: false, origem: "extrato" } as any);
  d.push.push({ endpoint: "x", p256dh: "y", auth: "z", userAgent: null } as any);
  d.settings.cartao = { fechamento: 5, vencimento: 12, limite: null, desde: T };
  d.revisaoExtrato = { em: T, itens: [] };
  ops.recomecar(d);
  assert.equal(d.bills.length, 0);
  assert.equal(d.months.length, 0);
  assert.equal(d.settings.cartao, null);
  assert.equal(d.revisaoExtrato, undefined);
  assert.equal(d.push.length, 1, "os avisos continuam");
});

test("Ganho parcelado que acaba e 'recebi' de algo que não estava previsto", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { getComputed } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Duda", "duda", "senha-da-duda");
  await comUsuario(r.usuario!.id, async () => {
    // sem o Claude nos testes: o leitor próprio não entende parcelas de ganho; o intent vem pronto
    const { ops } = await import("../src/lib/repo");
    await mutate((d) => ops.ensureMonth(d, "2026-11"));
    const recebi = await runText("recebi 250 do óculos", { source: "app", today: T });
    assert.match(recebi.reply, /R\$ 250,00/);
    const d0 = await readDoc();
    assert.ok(d0.incomes.some((i) => i.month === "2026-11" && i.ganhoManual === 250 && i.status === "Recebido"));
  });
  // o ganho parcelado, direto pela execução (como o Claude devolve)
  const { executarParaTeste } = await import("../src/lib/commands");
  await comUsuario(r.usuario!.id, async () => {
    await executarParaTeste({ kind: "ganhoFixo", descricao: "Ingressos (Lucas)", valor: 368, dia: 3, parcelas: 2, parcelaAtual: 2 }, T);
    const { c } = await getComputed(T);
    const dez = c.months.find((m) => m.key === "2026-12");
    const jan = c.months.find((m) => m.key === "2027-01");
    assert.ok(dez?.incomes.some((i) => i.descricao === "Ingressos (Lucas) (2/3)" && i.ganho === 368), "dezembro: 2/3");
    assert.ok(jan?.incomes.some((i) => i.descricao === "Ingressos (Lucas) (3/3)"), "janeiro: 3/3");
    assert.ok(!c.months.find((m) => m.key === "2026-11")?.incomes.some((i) => i.descricao.startsWith("Ingressos")), "novembro já passou do dia 3");
    // o Claude devolve "recebimento" de algo que não estava previsto: vira ganho recebido do mês
    await executarParaTeste({ kind: "recebimento", de: "Ingressos (Lucas)", valor: 368 }, T);
    assert.ok((await readDoc()).incomes.some((i) => i.month === "2026-11" && i.descricao === "Ingressos (Lucas)" && i.status === "Recebido" && i.ganhoManual === 368));
    const { ops } = await import("../src/lib/repo");
    await mutate((d) => ops.ensureMonth(d, "2027-02"));
    const d = await readDoc();
    assert.ok(!d.incomes.some((i) => i.month === "2027-02" && i.descricao.startsWith("Ingressos")), "não passa para fevereiro");
  });
});

test("Hoje é o dia do gasto, não o dia em que foi anotado", async () => {
  const { diaDoGasto } = await import("../src/lib/diaDoGasto");
  assert.equal(diaDoGasto({ month: "2026-11", dia: 4, createdAt: "2026-11-30T15:00:00Z" }), "2026-11-04");
  assert.equal(diaDoGasto({ month: "2026-11", dia: null, createdAt: "2026-11-30T15:00:00Z" }), "2026-11-30");
});

test("Ganho e conta 'a partir de dezembro' não entram em novembro", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { executarParaTeste } = await import("../src/lib/commands");
  const r = await criarUsuario("Eli", "eli", "senha-do-eli");
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => ops.ensureMonth(d, "2026-11"));
    await executarParaTeste({ kind: "ganhoFixo", descricao: "VR (vale-refeição)", valor: 1150, dia: 1, aPartirDe: "2026-12" }, T);
    await executarParaTeste({ kind: "contaFixa", conta: "Mainha", valor: 400, dia: 1, parcelas: null, aPartirDe: "2026-12" }, T);
    let d = await readDoc();
    assert.ok(!d.incomes.some((i) => i.month === "2026-11" && i.descricao.startsWith("VR")), "sem VR em novembro");
    assert.ok(d.incomes.some((i) => i.month === "2026-12" && i.descricao.startsWith("VR") && i.ganhoManual === 1150));
    assert.equal(d.recurring.find((x) => x.conta === "Mainha")?.inicio, "2026-12-01");
    await mutate((x) => ops.ensureMonth(x, "2027-01"));
    d = await readDoc();
    assert.ok(d.incomes.some((i) => i.month === "2027-01" && i.descricao.startsWith("VR")), "janeiro herda o VR");
  });
});
