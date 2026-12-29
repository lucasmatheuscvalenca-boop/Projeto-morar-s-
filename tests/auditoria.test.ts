// Auditoria dos cálculos (3/12): cada erro encontrado vira um teste, com dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auditoria-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;
delete process.env.ANTHROPIC_API_KEY;

const T = "2026-12-10";
let n = 0;

async function pessoa() {
  const { criarUsuario } = await import("../src/lib/usuarios");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `pessoa${n}`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

const bill = (id: number, month: string, conta: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month, conta, tipo: "Variável", dia: 5, valor, pago: true, noCartao: false, origem: "app", createdAt: `2026-11-0${(id % 9) + 1}T10:00:00Z`, ...extra,
});

/** Um mês com cartão (fecha dia 1, vence dia 10), um tênis no cartão em novembro e gastos de dezembro. */
async function comDados<T>(fn: () => Promise<T>): Promise<T> {
  const { comUsuario, mutate } = await import("../src/lib/store");
  return comUsuario(await pessoa(), async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [
        { id: 1, month: "2026-11", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 5000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 },
        { id: 2, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 5000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 },
      ] as never;
      d.bills = [
        bill(1, "2026-11", "Tênis", 300, { noCartao: true, dia: 20 }),
        bill(2, "2026-12", "Mercado Livre fone", 120, { dia: 10 }),
        bill(3, "2026-12", "Supermercado", 400, { dia: 3 }),
        bill(4, "2026-12", "Uber", 30, { dia: 10 }),
        bill(5, "2026-12", "Gasolina", 200, { dia: 4 }),
        bill(6, "2026-12", "IPTU", 900, { dia: 10, pago: false, tipo: "Fixa" }),
        bill(7, "2026-12", "Buffet do casamento", 1000, { dia: 2 }),
      ] as never;
      d.settings.cartao = { fechamento: 1, vencimento: 10, limite: null, desde: "2026-01-01" };
    });
    return fn();
  });
}

async function mesDe(key: string, hoje = T) {
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const d = await readDoc();
  return computeAll(datasetOf(d), hoje).months.find((m) => m.key === key)!;
}

test("pagar a fatura pela conversa marca a fatura paga, sem criar outra conta (e não paga duas vezes)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  for (const frase of ["paguei a fatura do cartão", "paguei a fatura", "paguei o cartão", "paguei 300 do cartão", "paguei 670 da fatura"]) {
    await comDados(async () => {
      const antes = await mesDe("2026-12");
      assert.equal(antes.fatura?.valor, 300);
      const r = await runText(frase, { source: "whatsapp", today: T });
      assert.ok(r.changed, `${frase}: ${r.reply}`);
      assert.match(r.reply, /Paga: \*Fatura do cartão\* · R\$ 300,00/, frase);
      const d = await readDoc();
      assert.equal(d.faturasPagas["2026-12"], true, frase);
      assert.equal(d.bills.length, 7, `${frase}: não cria outra conta`);
      const depois = await mesDe("2026-12");
      assert.equal(depois.contas, antes.contas, `${frase}: as contas não mudam`);
      assert.equal(depois.aPagar, antes.aPagar - 300, `${frase}: a pagar cai a fatura`);
      if (/670/.test(frase)) assert.match(r.reply, /No app, a fatura é R\$ 300,00/);
      const de_novo = await runText("paguei a fatura", { source: "whatsapp", today: T });
      assert.match(de_novo.reply, /já estava paga/);
      assert.equal(de_novo.changed, false);
      // desfazer volta a fatura para a pagar
      await runText("desfazer", { source: "whatsapp", today: T });
      assert.equal((await readDoc()).faturasPagas["2026-12"], undefined);
    });
  }
});

test("cartão que fecha dia 1: a fatura informada é a que vence no mês (não a do mês seguinte)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { comUsuario, mutate } = await import("../src/lib/store");
  await comUsuario(await pessoa(), async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-12-01";
      d.settings.comecoEm = "2026-12-01";
      d.months = [{ key: "2026-12", guardado: null }];
    });
    const r = await runText("meu cartão fecha dia 1 e vence dia 10, a fatura está 650", { source: "app", today: "2026-12-05" });
    assert.match(r.reply, /entra nas contas de dezembro/, r.reply);
    assert.equal((await mesDe("2026-12", "2026-12-05")).fatura?.valor, 650);
    assert.equal((await mesDe("2027-01", "2026-12-05"))?.fatura?.valor ?? 0, 0);
  });
});

test("'quanto gastei hoje?' soma só os gastos do dia (sem a fatura e sem conta a pagar)", async () => {
  const { runText } = await import("../src/lib/commands");
  await comDados(async () => {
    const r = await runText("quanto gastei hoje?", { source: "whatsapp", today: T });
    assert.match(r.reply, /Saiu \*R\$ 150,00\*/, r.reply);
    assert.doesNotMatch(r.reply, /IPTU|Fatura/);
  });
});

test("'quanto gastei com X': nome do gasto vem antes de categoria parecida", async () => {
  const { runText } = await import("../src/lib/commands");
  await comDados(async () => {
    const q = async (t: string) => (await runText(t, { source: "whatsapp", today: T })).reply;
    assert.match(await q("quanto gastei com mercado livre?"), /R\$ 120,00/);
    assert.match(await q("quanto gastei com casamento?"), /R\$ 1\.000,00/);
    const uber = await q("quanto gastei com uber?");
    assert.match(uber, /R\$ 30,00/);
    assert.doesNotMatch(uber, /230/);
  });
});

test("saldo negativo do banco fica negativo (conversa e formulário)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { parseSaldoCampo } = await import("../src/lib/money");
  await comDados(async () => {
    await runText("saldo -250", { source: "whatsapp", today: T });
    assert.equal((await readDoc()).saldos.at(-1)?.saldo, -250);
    await runText("tô 300 no vermelho na conta", { source: "whatsapp", today: T });
    assert.equal((await readDoc()).saldos.at(-1)?.saldo, -300);
  });
  assert.equal(parseSaldoCampo("-1.090,50"), -1090.5);
  assert.equal(parseSaldoCampo("R$ -80"), -80);
  assert.equal(parseSaldoCampo("1.090"), 1090);
});

test("conferência com o banco: o gasto que faltava, anotado depois, fecha a conta (sem diferença ao contrário)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { projecaoSaldo } = await import("../src/lib/projecao");
  const { todayISO } = await import("../src/lib/dates");
  const hoje = todayISO();
  await comDados(async () => {
    await runText("saldo 1000", { source: "whatsapp", today: hoje });
    await runText("lançar diferença", { source: "whatsapp", today: hoje });
    assert.match((await runText("saldo 1000", { source: "whatsapp", today: hoje })).reply, /Bateu/);
    // (270, e não 300: a fatura de 300 que venceu dia 10 está em aberto, e a falta desse tamanho é lida como ela)
    const r2 = await runText("saldo 730", { source: "whatsapp", today: hoje });
    assert.match(r2.reply, /Diferença: \*-R\$ 270,00\*/, r2.reply);
    // ainda sem explicar: a diferença continua aparecendo
    const r3 = await runText("saldo 730", { source: "whatsapp", today: hoje });
    assert.match(r3.reply, /Diferença: \*-R\$ 270,00\*/, r3.reply);
    // anota o que faltou (de ontem): bate, e a previsão parte dos 730 do banco
    await runText("gastei 270 de uber ontem", { source: "whatsapp", today: hoje });
    const d = await readDoc();
    const c = computeAll(datasetOf(d), hoje);
    const p = projecaoSaldo(c, c.months.find((m) => m.key === hoje.slice(0, 7))!, d, hoje);
    assert.equal(p?.base, 730);
    const r4 = await runText("saldo 730", { source: "whatsapp", today: hoje });
    assert.match(r4.reply, /Bateu/, r4.reply);
  });
});

test("lançar a diferença zera a conferência seguinte e vai uma vez só", async () => {
  const { runText } = await import("../src/lib/commands");
  await comDados(async () => {
    await runText("saldo 1000", { source: "whatsapp", today: T });
    await runText("lançar diferença", { source: "whatsapp", today: T });
    await runText("saldo 800", { source: "whatsapp", today: T });
    const l = await runText("lançar diferença", { source: "whatsapp", today: T });
    assert.match(l.reply, /Lancei a diferença: \*R\$ 200,00\*/);
    assert.match((await runText("lançar diferença", { source: "whatsapp", today: T })).reply, /Não tenho diferença/);
    assert.match((await runText("saldo 800", { source: "whatsapp", today: T })).reply, /Bateu/);
  });
});

test("conta fixa: mudar o valor não reescreve os meses que passaram; tirar a conta mantém o que foi pago", async () => {
  const { runText, executarParaTeste } = await import("../src/lib/commands");
  const { mutate, readDoc } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await comDados(async () => {
    let id = 0;
    await mutate((d) => {
      id = ops.addRecurring(d, { conta: "Academia", valor: 100, dia: 8, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", categoria: null }).id;
      ops.setRecurringPaid(d, id, "2026-11", true);
    });
    const nov = (await mesDe("2026-11")).contas;
    await runText("saldo 1000", { source: "whatsapp", today: T });
    await runText("lançar diferença", { source: "whatsapp", today: T });
    // pela conversa (cadastro de novo, com outro valor) e pela correção
    const r = await runText("academia 120 todo dia 8", { source: "app", today: T });
    assert.match(r.reply, /era R\$ 100,00/, r.reply);
    assert.equal((await mesDe("2026-11")).contas, nov, "novembro continua com 100");
    await executarParaTeste({ kind: "corrigir", alvo: "conta_fixa", descricao: "academia", valor: null, mes: null, dia: null, valorNovo: 130, descricaoNova: null }, T);
    assert.equal((await mesDe("2026-11")).contas, nov, "novembro continua com 100 depois da correção");
    assert.equal((await mesDe("2026-12")).recorrentes.find((x) => x.recurring.conta === "Academia")?.valor, 130);
    assert.match((await runText("saldo 1000", { source: "whatsapp", today: T })).reply, /Bateu/, "a conferência não acusa diferença falsa");
    // tirar a conta: novembro fica como está
    await executarParaTeste({ kind: "apagar", alvo: "conta_fixa", descricao: "academia", valor: null, mes: null, dia: null }, T);
    assert.equal((await mesDe("2026-11")).contas, nov);
    assert.ok(!(await mesDe("2026-12")).recorrentes.some((x) => x.recurring.conta === "Academia"));
    assert.equal((await readDoc()).recurring.find((x) => x.id === id)?.fim, "2026-11");
    assert.match((await runText("saldo 1000", { source: "whatsapp", today: T })).reply, /Bateu/);
  });
});

/** Alguém sem cartão cadastrado: salário em dezembro, a fatura como conta fixa e um tênis no cartão em novembro. */
async function semCartao<T>(fn: () => Promise<T>): Promise<T> {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  return comUsuario(await pessoa(), async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [
        { id: 2, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 },
      ] as never;
      d.bills = [bill(1, "2026-11", "Tênis", 300, { noCartao: true, dia: 20 })] as never;
      const id = ops.addRecurring(d, { conta: "Fatura Nubank", valor: 800, dia: 10, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", categoria: null }).id;
      ops.setRecurringPaid(d, id, "2026-11", true);
    });
    return fn();
  });
}

test("gasto pago com o VR separado não sai do dinheiro do mês; com o VR em dinheiro, sai", async () => {
  const { runText } = await import("../src/lib/commands");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { mutate } = await import("../src/lib/store");
  await comDados(async () => {
    const antes = livreDoMes(await mesDe("2026-12")).livre;
    const r = await runText("almoço 30 no vr", { source: "app", today: T });
    assert.match(r.reply, /No VR: não sai do dinheiro do mês/, r.reply);
    assert.equal(livreDoMes(await mesDe("2026-12")).livre, antes);
    // VR recebido em dinheiro: entra como ganho e o gasto no VR sai dele
    await mutate((d) => {
      d.incomes.push({ id: 50, month: "2026-12", descricao: "VR (vale-refeição)", tipo: "Fixo", valorSistema: null, ganhoManual: 600, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 2 } as never);
    });
    const comVr = livreDoMes(await mesDe("2026-12")).livre;
    const r2 = await runText("jantar 40 no vr", { source: "app", today: T });
    assert.doesNotMatch(r2.reply, /No VR/);
    assert.equal(livreDoMes(await mesDe("2026-12")).livre, Math.round((comVr - 40) * 100) / 100);
  });
});

test("sem cartão cadastrado, a compra no cartão avisa que conta quando a fatura for paga", async () => {
  const { runText } = await import("../src/lib/commands");
  const { comUsuario, mutate } = await import("../src/lib/store");
  await comUsuario(await pessoa(), async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-12-01";
      d.settings.comecoEm = "2026-12-01";
    });
    const r = await runText("tênis 299 no cartão", { source: "app", today: T });
    assert.match(r.reply, /entra nas contas quando você pagar a fatura/, r.reply);
    assert.match(r.reply, /meu cartão fecha dia 5 e vence dia 12/);
  });
});

test("fatura como conta fixa: com o cartão cadastrado não entra (contaria duas vezes)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comDados(async () => {
    const r = await runText("conta fixa fatura 800 dia 10", { source: "app", today: T });
    assert.match(r.reply, /cartão já está cadastrado/, r.reply);
    assert.equal((await readDoc()).recurring.length, 0);
    // conta fixa de outro nome segue normal
    assert.match((await runText("conta fixa academia 100 dia 8", { source: "app", today: T })).reply, /Academia/);
  });
});

test("cadastrar o primeiro cartão: a fatura que era conta fixa sai dali em diante e as compras já anotadas entram", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await semCartao(async () => {
    // sem cartão: a fatura fixa conta em dezembro e o tênis não (conta quando a fatura é paga)
    const antes = await mesDe("2026-12");
    assert.ok(antes.recorrentes.some((x) => x.recurring.conta === "Fatura Nubank"));
    const r = await runText("meu cartão fecha dia 5 e vence dia 12", { source: "app", today: T });
    assert.match(r.reply, /Tirei \*Fatura Nubank\* das contas fixas de dezembro em diante/, r.reply);
    const dez = await mesDe("2026-12");
    assert.ok(!dez.recorrentes.some((x) => x.recurring.conta === "Fatura Nubank"), "não conta duas vezes");
    assert.equal(dez.fatura?.valor, 300, "o tênis de novembro (anotado antes do cartão) vai para a fatura que vence em dezembro");
    assert.ok((await mesDe("2026-11")).recorrentes.some((x) => x.recurring.conta === "Fatura Nubank"), "novembro fica como estava");
    assert.equal((await readDoc()).recurring.find((x) => x.conta === "Fatura Nubank")?.fim, "2026-11");
    await runText("desfazer", { source: "app", today: T });
    const d = await readDoc();
    assert.equal(d.recurring.find((x) => x.conta === "Fatura Nubank")?.fim, undefined, "desfazer devolve a conta fixa");
    assert.equal(d.settings.cartao, null);
  });
});

test("Plano: a parcela no cartão aparece nos meses à frente, mesmo nos que ainda não existem", async () => {
  const { mutate, readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { computePlano } = await import("../src/lib/plano");
  await comDados(async () => {
    await mutate((d) => {
      d.bills.push(bill(20, "2026-12", "Notebook", 3000, { noCartao: true, dia: 5, parcelas: 6 }) as never);
    });
    const ds = datasetOf(await readDoc());
    const p = computePlano(ds, computeAll(ds, T));
    // fecha dia 1 e vence dia 10: a compra de 5/12 vence de janeiro a junho, R$ 500 por mês
    assert.deepEqual(p.meses.map((m) => [m.key, m.contas]), [["2027-01", 500], ["2027-02", 500], ["2027-03", 500], ["2027-04", 500], ["2027-05", 500], ["2027-06", 500]]);
  });
});

test("gráfico do livre: gasto sem dia e conta a pagar mais à frente entram, e a linha termina no livre de hoje", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { livreDoMes, serieLivre } = await import("../src/lib/diaADia");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-12");
  ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null });
  d.bills.push(
    bill(1, "2026-12", "Uber", 20, { dia: 3 }) as never,
    bill(2, "2026-12", "Mercado", 100, { dia: null }) as never,
    bill(3, "2026-12", "Dentista", 200, { dia: 20, pago: false }) as never,
  );
  const m = computeAll(datasetOf(d), T).months.find((x) => x.key === "2026-12")!;
  const l = livreDoMes(m);
  const s = serieLivre(m, T);
  assert.equal(s.serie[0].livre, l.inicial - 100, "o gasto sem dia entra no dia 1");
  assert.equal(s.serie.at(-1)!.livre, l.livre, "termina no mesmo número do topo");
});

test("fechar o mês: o ganho que ficou a receber não vira 'livre que sobrou'", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const { livreQueSobrou } = await import("../src/lib/fechar");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-11");
  ops.ensureMonth(d, "2026-12");
  ops.addIncome(d, { month: "2026-11", descricao: "Salário", tipo: "Outro", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null });
  ops.addIncome(d, { month: "2026-11", descricao: "Freela", tipo: "Outro", valorSistema: null, ganhoManual: 500, status: "Pendente", valorRecebido: null, obs: null });
  ops.addBill(d, { month: "2026-11", conta: "Aluguel", valor: 1000, dia: 5, pago: true });
  ops.setGuardado(d, "2026-11", 900);
  // recebido 3.000 − pago 1.000 − guardado 900: os 500 do freela passam para dezembro
  assert.equal(livreQueSobrou(d, "2026-11", "2026-12-01"), 1100);
});

test("meta do casal: quem já guardou no mês divide o que falta pelos meses seguintes", async () => {
  const { calcularCasal } = await import("../src/lib/casal");
  const meta = { nome: "Meta", alvo: 6000, prazo: "2027-02", inicio: "2026-12", criadaEm: "", pessoas: [{ uid: "a", nome: null, inicial: 0, ritmo: null }] };
  const v = calcularCasal(meta, { a: { meses: [{ key: "2026-12", guardado: 1000 }], previsto: 1000 } }, { a: "A" }, "a", "2026-12-20");
  assert.equal(v.meses, 3);
  assert.equal(v.eu.porMes, 2500, "faltam 5.000 em janeiro e fevereiro");
});

test("valores: sem '-R$ 0,00' e 'R$ 1.090' do atalho é mil e noventa", async () => {
  const { r2, money } = await import("../src/lib/money");
  const { valorDoAtalho } = await import("../src/lib/atalho");
  assert.ok(Object.is(r2(-0.001), 0));
  assert.doesNotMatch(money(r2(100.1 - 100.1)), /-/);
  assert.equal(valorDoAtalho("R$ 1.090"), 1090);
  assert.equal(valorDoAtalho("R$ 1.090,50"), 1090.5);
  assert.equal(valorDoAtalho("12.50"), 12.5);
  assert.equal(valorDoAtalho("-12,50"), 12.5);
});
