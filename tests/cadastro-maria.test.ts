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
  const { compararComAnotados } = await import("../src/lib/extrato");
  const l = (descricao: string, valor: number, tipo: string, entrada = false) => ({ data: "2026-11-10", descricao, valor, entrada, tipo });
  const gastos = compararComAnotados(
    [l("Mercado Boa Vista", 230.55, "compra"), l("Ana Souza", 1500, "pix_pessoa"), l("Caixinha", 2000, "investimento"), l("Fatura Nubank", 640, "fatura_cartao"), l("Maria (outra conta)", 300, "transferencia_propria"), l("Salário", 1800, "entrada", true)],
    T, [], [],
  ).novos;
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

test("Primeiro mês começado no fim: novembro fecha com o que ela tem, sem o negativo dos 30%, e os 30% começam em dezembro", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops, getComputed, diaDoComeco } = await import("../src/lib/repo");
  const { executarParaTeste } = await import("../src/lib/commands");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { computeResumo } = await import("../src/lib/finance");
  const { computePlano } = await import("../src/lib/plano");
  const r = await criarUsuario("Ana", "ana", "senha-da-ana");
  await comUsuario(r.usuario!.id, async () => {
    const ganho = (descricao: string, valor: number, tipo: "Fixo" | "Outro" = "Outro") =>
      ({ month: "2026-11", descricao, tipo, valorSistema: null, ganhoManual: valor, status: "Recebido" as const, valorRecebido: null, obs: null });
    await mutate((d) => {
      ops.recomecar(d, T);
      ops.ensureMonth(d, "2026-11");
      ops.addIncome(d, ganho("Bolsa do estágio", 2700, "Fixo"));
      ops.addIncome(d, ganho("Óculos (Lucas)", 250));
      ops.addIncome(d, ganho("Ellias", 269.03));
      ops.addIncome(d, ganho("Luana", 80));
      ops.addIncome(d, ganho("Sobra da vaquinha", 55.01));
      ops.addBill(d, { month: "2026-11", conta: "Gastos do mês", valor: 2960.48, dia: 15, pago: true });
      ops.setGuardado(d, "2026-11", 571.38);
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { ...ganho("VR (vale-refeição)", 1150, "Fixo"), month: "2026-12", status: "Pendente" });
      d.settings.cartao = { fechamento: 28, vencimento: 4, limite: null, desde: "2026-11-01" };
      ops.addBill(d, { month: "2026-11", conta: "Compras no cartão", valor: 650.39, dia: 20, pago: true, noCartao: true });
      return d;
    });
    // "recebi 177,82 que sobrou de outubro": não pode sumir no "Saldo do mês anterior" automático
    await executarParaTeste({ kind: "recebimento", de: "sobra de outubro", valor: 177.82 }, T);
    assert.ok((await readDoc()).incomes.some((i) => i.month === "2026-11" && !i.auto && i.ganhoManual === 177.82 && i.status === "Recebido"), "a sobra de outubro entrou");

    const { c, ds, doc } = await getComputed(T);
    assert.equal(doc.settings.comecoEm, T);
    const nov = c.months.find((m) => m.key === "2026-11")!;
    assert.equal(nov.comeco, true);
    assert.equal(nov.ganhos, 3531.86);
    assert.equal(livreDoMes(nov).livre, 0, "o que ela tem hoje: R$ 0,00");
    assert.equal(nov.gasteComoQuiser, 0);
    assert.equal(computeResumo(c.months, ds.settings).linhas.find((l) => l.key === "2026-11")?.bateu, null, "o primeiro mês não conta para os 30%");
    const dez = c.months.find((m) => m.key === "2026-12")!;
    assert.equal(dez.comeco, false, "dezembro já cobra os 30%");
    // o Plano de dezembro conta a fatura do cartão, igual à tela do mês
    const p = computePlano(ds, c, []);
    assert.equal(p.meses.find((x) => x.key === "2026-12")?.contas, dez.contas);
    // janeiro em diante ainda não existe: herda bolsa + VR de dezembro, não só a bolsa de novembro
    assert.equal(p.meses.find((x) => x.key === "2027-02")?.entraFixo, 3850);
    // um gasto anotado em outubro (antes de começar) cria o mês, mas outubro não conta em nada
    await mutate((d) => {
      ops.addBill(d, { month: "2026-10", conta: "Parcela de outubro", valor: 409.8, dia: 3, pago: true });
      ops.ensureMonth(d, "2026-10");
      return d;
    });
    const depois = await getComputed(T);
    assert.ok(!depois.c.months.some((m) => m.key === "2026-10"), "outubro fica de fora");
    assert.equal(livreDoMes(depois.c.months.find((m) => m.key === "2026-11")!).livre, 0);
    assert.ok(!computeResumo(depois.c.months, depois.ds.settings).linhas.some((l) => l.key === "2026-10"));
    const g = await executarParaTeste({ kind: "guardar", valor: 0.01 }, T);
    assert.match(JSON.stringify(g), /Os 30% começam em dezembro: guardar R\$ 1\.155,00/);
  });
  // quem entra depois do dia 15 sem ter começado do zero: o dia sai do primeiro mês criado
  assert.equal(diaDoComeco({ months: [{ key: "2026-11", guardado: null, createdAt: "2026-11-30T15:00:00Z" }] } as never, T), "2026-11-30");
  assert.equal(diaDoComeco({ months: [] } as never, T), T);
});

test("Os meses do administrador não mudam: sem dia de começo", async () => {
  const { getComputed } = await import("../src/lib/repo");
  const { c, doc } = await getComputed(T);
  assert.equal(doc.settings.comecoEm, undefined);
  assert.ok(c.months.every((m) => !m.comeco));
});

test("Conversa apaga e corrige o que já está anotado (ganho, gasto e conta fixa)", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { executarParaTeste } = await import("../src/lib/commands");
  const r = await criarUsuario("Fabi", "fabi", "senha-da-fabi");
  await comUsuario(r.usuario!.id, async () => {
    const g = (month: string, descricao: string, v: number) => ({ month, descricao, tipo: "Outro" as const, valorSistema: null, ganhoManual: v, status: "Recebido" as const, valorRecebido: null, obs: null });
    let academia = 0;
    await mutate((d) => {
      ops.recomecar(d, T);
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, g("2026-11", "Dock", 95.1));
      ops.addIncome(d, g("2026-11", "Ingressos (Lucas)", 250));
      ops.addIncome(d, g("2026-12", "Ingressos (Lucas) (2/3)", 368));
      ops.addBill(d, { month: "2026-11", conta: "Pix para o Marcos", valor: 508, dia: 3, pago: true });
      ops.addBill(d, { month: "2026-11", conta: "Pix para o Marcos", valor: 164, dia: 15, pago: true });
      academia = ops.addRecurring(d, { conta: "Academia", valor: 99, dia: 10, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", categoria: null }).id;
      ops.setRecurringPaid(d, academia, "2026-11", true);
      return d;
    });
    const base = { valor: null, mes: null, dia: null };
    let res = await executarParaTeste({ kind: "apagar", alvo: "ganho", descricao: "Dock", ...base }, T);
    assert.match(JSON.stringify(res), /Apaguei o ganho \*Dock\*/);
    assert.ok(!(await readDoc()).incomes.some((i) => i.descricao === "Dock"));
    // dezembro, não novembro
    res = await executarParaTeste({ kind: "apagar", alvo: "ganho", descricao: "ingressos", valor: null, mes: "2026-12", dia: null }, T);
    assert.ok(!(await readDoc()).incomes.some((i) => i.month === "2026-12" && i.descricao.startsWith("Ingressos")));
    assert.ok((await readDoc()).incomes.some((i) => i.month === "2026-11" && i.descricao.startsWith("Ingressos")), "o de novembro fica");
    // dois Pix para o Marcos: pergunta qual
    res = await executarParaTeste({ kind: "corrigir", alvo: "gasto", descricao: "pix do Marcos", ...base, valorNovo: 140, descricaoNova: null }, T);
    assert.match(String(res), /Achei mais de um/);
    res = await executarParaTeste({ kind: "corrigir", alvo: "gasto", descricao: "pix do Marcos", valor: null, mes: null, dia: 3, valorNovo: 140, descricaoNova: null }, T);
    assert.match(JSON.stringify(res), /R\$ 508,00 → \*R\$ 140,00\*/);
    assert.deepEqual((await readDoc()).bills.filter((b) => b.conta === "Pix para o Marcos").map((b) => b.valor).sort((a, b) => a - b), [140, 164]);
    // renomear um ganho pelo valor
    await executarParaTeste({ kind: "corrigir", alvo: "ganho", descricao: "ingressos", valor: 250, mes: null, dia: null, valorNovo: null, descricaoNova: "Óculos (Lucas)" }, T);
    assert.ok((await readDoc()).incomes.some((i) => i.descricao === "Óculos (Lucas)" && i.ganhoManual === 250));
    // conta fixa: apaga e o desfazer devolve, com o pago de novembro
    // paga em novembro: sai de dezembro em diante, e novembro continua com ela (o histórico e o banco não mudam)
    const ap = (await executarParaTeste({ kind: "apagar", alvo: "conta_fixa", descricao: "academia", ...base }, T)) as { line: string; undo: import("../src/lib/store").UndoOp[] };
    assert.match(ap.line, /Tirei a conta fixa \*Academia\*/);
    assert.equal((await readDoc()).recurring.find((x) => x.conta === "Academia")?.fim, "2026-11");
    assert.ok((await readDoc()).recurringPaid.some((p) => p.recurringId === academia && p.month === "2026-11" && p.pago));
    await mutate((d) => { for (const op of [...ap.undo].reverse()) ops.applyUndo(d, op); return d; });
    const d = await readDoc();
    assert.ok(d.recurring.some((x) => x.conta === "Academia" && !x.fim) && d.recurringPaid.some((p) => p.recurringId === academia && p.pago));
    // não acha: explica
    res = await executarParaTeste({ kind: "apagar", alvo: "gasto", descricao: "farmácia", ...base }, T);
    assert.match(String(res), /Não achei “farmácia”/);
  });
});

test("A mesma lista mandada duas vezes (ou o mesmo gasto tocado duas vezes) não anota em dobro", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Gabi", "gabi", "senha-da-gabi");
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => { ops.recomecar(d, T); ops.ensureMonth(d, "2026-11"); return d; });
    const lista = "gastei 10 na padaria\ngastei 20 no uber";
    await runText(lista, { source: "app", today: T });
    assert.equal((await readDoc()).bills.length, 2);
    const de_novo = await runText(lista, { source: "app", today: T });
    assert.match(de_novo.reply, /Esses 2 gastos já estavam anotados/);
    assert.equal((await readDoc()).bills.length, 2, "não duplicou");
    await runText("gastei 30 no mercado", { source: "app", today: T });
    const toque = await runText("gastei 30 no mercado", { source: "app", today: T });
    assert.match(toque.reply, /Já anotei esse agora há pouco/);
    assert.equal((await readDoc()).bills.length, 3);
    // um gasto igual a um antigo (outro dia de compra igual) anota normal
    await mutate((d) => { d.bills.forEach((b) => (b.createdAt = "2026-11-29T10:00:00Z")); return d; });
    await runText("gastei 30 no mercado", { source: "app", today: T });
    assert.equal((await readDoc()).bills.length, 4);
  });
});

test("Quem começou pelo app confere com o banco já na primeira vez ('saldo 0')", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Hel", "hel", "senha-da-hel");
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      ops.recomecar(d, T);
      ops.ensureMonth(d, "2026-11");
      ops.addIncome(d, { month: "2026-11", descricao: "Bolsa", tipo: "Fixo", valorSistema: null, ganhoManual: 2700, status: "Recebido", valorRecebido: null, obs: null });
      ops.addIncome(d, { month: "2026-11", descricao: "Sobra de outubro", tipo: "Outro", valorSistema: null, ganhoManual: 177.82, status: "Recebido", valorRecebido: null, obs: null });
      ops.addBill(d, { month: "2026-11", conta: "Gastos", valor: 2306.44, dia: 10, pago: true });
      ops.setGuardado(d, "2026-11", 571.38);
      return d;
    });
    const ok = await runText("saldo 0", { source: "app", today: T });
    assert.match(ok.reply, /Bateu/);
    const falta = await runText("saldo 50", { source: "app", today: T });
    assert.match(falta.reply, /Diferença: \*R\$ 50,00\*/);
  });
});
