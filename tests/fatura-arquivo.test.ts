// O arquivo da fatura do cartão (o CSV que o app do banco manda: date,title,amount) mandado na conversa: cada compra
// entra na fatura em que o banco a pôs, o estorno abate a compra da mesma loja, o pagamento depois do vencimento da
// fatura anterior é adiantamento desta e o total dito antes ("fatura de janeiro 1300") sai. O que já estava anotado
// não entra de novo, mandar o arquivo outra vez não duplica e o desfazer volta tudo. O extrato da conta não confunde o
// Uber no débito com o Uber da fatura. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fatura-arquivo-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const HOJE = "2026-12-20";
const espera = () => new Promise((r) => setTimeout(r, 5));

/** Cartão que fecha dia 25 e vence dia 2: o que foi comprado de 25/11 a 24/12 é da fatura de janeiro. */
const CSV = [
  "date,title,amount",
  '2026-11-25,Pagamento recebido,"- 500,00"',
  '2026-11-26,Padaria Aurora,"12,40"',
  '2026-11-28,Uber - NuPay,"18,90"',
  '2026-11-28,Uber,"- 4,10"',
  '2026-12-02,Ifd*Lanchonete Sol,"35,00"',
  '2026-12-05,Pagamento recebido,"- 100,00"',
  '2026-12-08,Mercado Bom Preco,"210,55"',
  '2026-12-10,Livraria Lua,"1.050,00"',
  '2026-12-12,IOF de compra internacional,"3,10"',
  '2026-12-15,Cinema Estrela,"40,00"',
].join("\n");

test("ler o arquivo: compras, estornos abatidos, pagamentos e os nomes limpos", async () => {
  const { lerFaturaCsv, pareceFaturaCsv, valorDaFatura, nomeDaCompra } = await import("../src/lib/faturaArquivo");
  assert.equal(pareceFaturaCsv(CSV), true);
  // o extrato da conta não é fatura (vai para o leitor do extrato)
  assert.equal(pareceFaturaCsv("Data,Valor,Identificador,Descrição\n01/12/2026,-18.90,abc,Compra no débito - Uber"), false);
  assert.equal(pareceFaturaCsv("data;descricao;valor\n01/12/2026;Mercado;-20,00"), false);
  assert.equal(valorDaFatura("- 3,92"), -3.92);
  assert.equal(valorDaFatura("1.234,56"), 1234.56);
  assert.equal(valorDaFatura("8.9"), 8.9);
  assert.equal(valorDaFatura("abc"), null);
  assert.equal(nomeDaCompra("Uber - NuPay"), "Uber");
  assert.equal(nomeDaCompra("Ifd*Lanchonete Sol"), "Lanchonete Sol");
  const l = lerFaturaCsv(CSV)!;
  assert.equal(l.compras.length, 7);
  const uber = l.compras.find((c) => /uber/i.test(c.descricao))!;
  assert.equal(uber.valor, 14.8, "o estorno do Uber abate a compra do Uber");
  assert.equal(uber.estorno, 4.1);
  assert.equal(Math.round(l.compras.reduce((s, c) => s + c.valor, 0) * 100) / 100, 1365.85);
  assert.deepEqual(l.pagamentos, [{ data: "2026-11-25", valor: 500 }, { data: "2026-12-05", valor: 100 }]);
  assert.equal(l.estornosSoltos.length, 0);
  // um crédito sem compra da mesma loja fica fora (não some de outra compra)
  const solto = lerFaturaCsv('date,title,amount\n2026-12-01,Loja A,"20,00"\n2026-12-02,Loja B,"- 5,00"')!;
  assert.equal(solto.compras[0].valor, 20);
  assert.equal(solto.estornosSoltos.length, 1);
  // aspas com vírgula dentro do nome e linhas em branco
  const aspas = lerFaturaCsv('date,title,amount\n\n2026-12-03,"Restaurante Sol, Mar",45.5\n')!;
  assert.deepEqual(aspas.compras.map((c) => [c.descricao, c.valor]), [["Restaurante Sol, Mar", 45.5]]);
});

async function montar(nome: string, login: string, cartao = true) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const r = await criarUsuario(nome, login, "senha-fatura-arquivo-123");
  assert.ok(r.usuario, r.erro);
  const id = r.usuario!.id;
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      if (cartao) d.settings.cartao = { nome: "Nubank", fechamento: 25, vencimento: 2, limite: null, desde: "2026-11-01" };
      ops.ensureMonth(d, "2026-11");
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null } as never);
      // anotadas à mão no cartão: o mercado está no arquivo (um dia de diferença); a farmácia não
      ops.addBill(d, { month: "2026-12", conta: "mercado", dia: 9, valor: 210.55, pago: true, noCartao: true, forma: "credito" } as never);
      ops.addBill(d, { month: "2026-12", conta: "farmácia", dia: 3, valor: 22, pago: true, noCartao: true, forma: "credito" } as never);
      ops.addRecurring(d, { conta: "Fatura Nubank", valor: 1000, dia: 2, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", categoria: null } as never);
    });
  });
  return id;
}

async function fatura(mes: string) {
  const { readDoc } = await import("../src/lib/store");
  const { faturasDoCartao, listaCartoes } = await import("../src/lib/finance");
  const doc = await readDoc();
  const cart = listaCartoes(doc.settings)[0];
  const itens = faturasDoCartao(doc.bills as any, cart).get(mes) ?? [];
  return { total: Math.round(itens.reduce((s, i) => s + i.valor, 0) * 100) / 100, itens, doc };
}

test("na conversa: troca o total dito pelas compras do arquivo, acha o adiantamento e não duplica", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const { ops } = await import("../src/lib/repo");
  const id = await montar("Pessoa Arquivo", "pessoaarquivo");
  await comUsuario(id, async () => {
    // o jeito de antes: só o total da fatura
    const a = await runText("fatura de janeiro 1300", { source: "app", today: HOJE });
    assert.match(a.reply, /1\.300,00/);
    assert.equal((await fatura("2027-01")).total, 1300);
    await espera();

    const resp = await importarFaturaArquivo(CSV, { source: "app", rotulo: "Fatura do cartão em arquivo (CSV)" });
    // 7 compras no arquivo: o mercado já estava; a farmácia (só no app) continua e é avisada
    const f = await fatura("2027-01");
    assert.equal(f.total, 1387.85, "as compras do arquivo (1.365,85) mais a farmácia anotada");
    assert.equal(f.itens.length, 8);
    assert.ok(!f.doc.bills.some((b: any) => b.conta === "Outras compras no cartão"), "o total dito sai");
    assert.equal(f.doc.faturasInformadas?.["2027-01"], undefined);
    assert.equal(f.doc.bills.filter((b: any) => /mercado/i.test(b.conta)).length, 1, "o mercado anotado não entra de novo");
    assert.ok(f.doc.bills.some((b: any) => b.conta === "Lanchonete Sol" && b.faturaDoBanco === "2027-01" && b.noCartao && b.origem === "fatura"));
    assert.equal(f.doc.faturasParciais?.["2027-01"], 100, "o pagamento de 05/12 adiantou esta fatura");
    const prev = f.doc.recurring.find((r: any) => r.conta === "Fatura Nubank")!;
    assert.equal(prev.valoresMes?.["2027-01"], 1387.85, "a previsão da fatura passa a ser o total do banco");
    assert.match(resp, /Fatura Nubank de \*janeiro\*: \*R\$ 1\.387,85\*, vence 02\/01/);
    assert.match(resp, /Pus 6 compras do arquivo do banco\. Uma já estava anotada/);
    assert.match(resp, /Tirei o total que você tinha dito \(R\$ 1\.300,00\)/);
    assert.match(resp, /estornos \(R\$ 4,10\)/);
    assert.match(resp, /Você já adiantou \*R\$ 100,00\* dela: faltam \*R\$ 1\.287,85\*/);
    assert.match(resp, /pagamentos até 02\/12 \(R\$ 500,00\) foram da fatura de dezembro/);
    assert.match(resp, /No app, mas não no arquivo: \*farmácia\* \(R\$ 22,00, 03\/12\)/);
    assert.match(resp, /desfazer/);
    // a conversa guarda a mensagem e a resposta
    assert.equal(f.doc.conversa.at(-2)?.texto, "Fatura do cartão em arquivo (CSV)");
    assert.equal(f.doc.conversa.at(-1)?.texto, resp);

    // mandar o mesmo arquivo de novo não muda nada
    await espera();
    const denovo = await importarFaturaArquivo(CSV, { source: "app", rotulo: "Fatura do cartão em arquivo (CSV)" });
    assert.match(denovo, /As 7 compras do arquivo já estavam no app/);
    assert.equal((await fatura("2027-01")).total, 1387.85);

    // desfazer a primeira importação: volta o total dito (a segunda não mudou nada, então não tem desfazer)
    await mutate((d: any) => ops.undoLast(d));
    const volta = await fatura("2027-01");
    assert.equal(volta.total, 1300);
    assert.equal(volta.doc.faturasInformadas?.["2027-01"]?.valor, 1300);
    assert.ok(!volta.doc.bills.some((b: any) => b.faturaDoBanco));
    assert.equal(volta.doc.faturasParciais?.["2027-01"], undefined);
  });
});

test("o banco decide a fatura: compra que pelo fechamento do app iria para outra fica na do arquivo", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const { ops } = await import("../src/lib/repo");
  const id = await montar("Pessoa Fechamento", "pessoafechamento");
  await comUsuario(id, async () => {
    // no app o cartão fecha dia 10 (no banco é dia 25): pelo app, as compras de 26/11 a 09/12 seriam de dezembro
    await mutate((d: any) => {
      d.settings.cartao = { ...d.settings.cartao, fechamento: 10, vencimento: 17 };
    });
    const resp = await importarFaturaArquivo(CSV, { source: "app", rotulo: "Fatura do cartão em arquivo (CSV)" });
    const f = await fatura("2026-12");
    assert.match(resp, /de \*dezembro\*|de \*janeiro\*/);
    // a fatura escolhida é a da última compra (15/12 → fecha 10/01 → vence 17/01: janeiro)
    const jan = await fatura("2027-01");
    assert.ok(jan.itens.some((i) => i.conta === "Padaria Aurora"), "26/11 fica na fatura do arquivo");
    assert.ok(!f.itens.some((i) => i.conta === "Padaria Aurora"));
    assert.match(resp, /pelo dia em que o cartão fecha aqui \(dia 10\)/);
    // sem total dito antes, a conta fixa "Fatura Nubank" (1.000) também passa a ser a fatura do banco naquele mês
    assert.equal(jan.doc.recurring.find((r: any) => r.conta === "Fatura Nubank")?.valoresMes?.["2027-01"], jan.total);
    // mudar o dia da compra devolve a compra às datas do app
    const pad = jan.doc.bills.find((b: any) => b.conta === "Padaria Aurora")!;
    await mutate((d: any) => ops.updateBill(d, pad.id, { dia: 27 }));
    const depois = await fatura("2026-12");
    assert.ok(depois.itens.some((i) => i.conta === "Padaria Aurora"));
    assert.equal(depois.doc.bills.find((b: any) => b.id === pad.id)?.faturaDoBanco, undefined);
  });
});

test("sem cartão cadastrado: pede o cartão e não muda nada", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const id = await montar("Pessoa Sem Cartao", "pessoasemcartao", false);
  await comUsuario(id, async () => {
    const antes = (await readDoc()).bills.length;
    const resp = await importarFaturaArquivo(CSV, { source: "app", rotulo: "Fatura do cartão em arquivo (CSV)" });
    assert.match(resp, /meu cartão fecha dia 25 e vence dia 1/);
    assert.equal((await readDoc()).bills.length, antes);
  });
});

test("extrato da conta depois da fatura: a compra no débito não se confunde com a da fatura", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const id = await montar("Pessoa Debito", "pessoadebito");
  await comUsuario(id, async () => {
    await importarFaturaArquivo(CSV, { source: "app", rotulo: "Fatura do cartão em arquivo (CSV)" });
    await espera();
    // no débito, o mesmo cinema e o mesmo valor da compra da fatura (40,00 em 15/12), um dia depois: o extrato da conta
    // não traz compra do crédito, então é outra
    const extrato = ["12/12 SORVETERIA GELO -11,00", "13/12 LAVANDERIA AZUL -25,00", "14/12 PADARIA DO BAIRRO -9,00", "16/12 CINEMA ESTRELA -40,00", "17/12 BANCA JORNAL -5,00", "18/12 FARMACIA POPULAR -7,50"].join("\n");
    const lido = await runText(extrato, { source: "app", today: HOJE });
    assert.match(lido.reply, /Seus gastos anotados aqui iam até \*09\/12\*\. Lancei 6 gastos de dezembro/);
    assert.doesNotMatch(lido.reply, /Já estavam anotados/);
    const d = await readDoc();
    assert.ok(d.bills.some((b: any) => /cinema/i.test(b.conta) && !b.noCartao && b.origem === "extrato"), "o cinema do débito entra");
    assert.ok(d.bills.some((b: any) => /cinema/i.test(b.conta) && b.noCartao && b.faturaDoBanco), "e o da fatura continua");
  });
});

test("a fatura colada em texto na conversa (sem o arquivo) entra igual à do arquivo", async () => {
  const { comUsuario } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const id = await montar("Pessoa Colou", "pessoacolou");
  await comUsuario(id, async () => {
    // o que se copia do arquivo pode vir com espaço ou linha em branco antes
    const r = await runText(`\n  ${CSV}\n`, { source: "app", today: HOJE });
    assert.equal(r.changed, true);
    assert.match(r.reply, /Fatura Nubank de \*janeiro\*: \*R\$ 1\.387,85\*/, "igual ao arquivo: as compras mais a farmácia anotada");
    const f = await fatura("2027-01");
    assert.equal(f.total, 1387.85);
    assert.match(f.doc.conversa.at(-2)?.texto ?? "", /^Fatura do cartão colada \(\d+ linhas\)$/);
    // uma mensagem comum com vírgulas não é fatura
    const comum = await runText("gastei 10,50 no mercado, date e title", { source: "app", today: HOJE });
    assert.doesNotMatch(comum.reply, /Fatura Nubank/);
  });
});

// o caso de quem anotou à mão as compras em dólar com o valor de cabeça (dados inventados)
const CSV_DOLAR = [
  "date,title,amount",
  '2026-12-08,Uber - NuPay,"4,98"',
  '2026-12-07,IOF de compra internacional,"4,14"',
  '2026-12-07,Vercel Inc.,"118,42"',
  '2026-12-06,Pagamento recebido,"- 150,00"',
  '2026-12-05,IOF de compra internacional,"20,02"',
  '2026-12-05,Anthropic* Claude Sub,"572,00"',
].join("\n");

async function montarDolar(nome: string, login: string, comoFicouAntes = false) {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const id = await montar(nome, login);
  await comUsuario(id, () =>
    mutate((d: any) => {
      d.bills = d.bills.filter((b: any) => b.conta !== "mercado" && b.conta !== "farmácia");
      d.settings.cartao = { ...d.settings.cartao, fechamento: 26, vencimento: 2 };
      for (const [conta, valor] of [["Claude", 570], ["Vercel", 120], ["Encargos do cartão", 7.37]] as const)
        ops.addBill(d, { month: "2026-12", conta, dia: 7, valor, pago: true, noCartao: true, forma: "credito" } as never);
      // como ficou para quem importou antes desta correção: as do banco ao lado das anotadas
      if (comoFicouAntes) {
        for (const [conta, dia, valor] of [["Anthropic* Claude Sub", 5, 572], ["Vercel Inc.", 7, 118.42]] as const)
          ops.addBill(d, { month: "2026-12", conta, dia, valor, pago: true, noCartao: true, forma: "credito", origem: "fatura", banco: "Nubank", faturaDoBanco: "2027-01" } as never);
        // e o resto do que aquela importação deixou: a previsão da fatura com o total de então e o adiantamento
        d.recurring.find((r: any) => r.conta === "Fatura Nubank").valoresMes = { "2027-01": 1387.79 };
        d.faturasParciais = { "2027-01": 150 };
        ops.ensureMonth(d, "2027-01");
        ops.addIncome(d, { month: "2027-01", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "A receber", valorRecebido: null, obs: null } as never);
      }
    }),
  );
  return id;
}

test("anotada à mão com outro valor (compra em dólar): fica a do banco no lugar, sem contar duas vezes", async () => {
  const { comUsuario } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const id = await montarDolar("Pessoa Dolar", "pessoadolar");
  await comUsuario(id, async () => {
    const r = await runText(CSV_DOLAR, { source: "app", today: HOJE });
    const f = await fatura("2027-01");
    // 572 + 20,02 + 118,42 + 4,14 + 4,98 = 719,56, mais os encargos anotados (não estão no banco: a pessoa decide)
    assert.equal(f.total, 726.93);
    assert.ok(!f.doc.bills.some((b: any) => b.conta === "Claude" || b.conta === "Vercel"), "as anotadas saem");
    assert.match(r.reply, /ficaram com o valor do banco: \*Claude\* \(era R\$ 570,00, no banco R\$ 572,00\), \*Vercel\* \(era R\$ 120,00, no banco R\$ 118,42\)/);
    assert.match(r.reply, /No app, mas não no arquivo: \*Encargos do cartão\* \(R\$ 7,37, 07\/12\)/);
    // os encargos saem com uma mensagem, o vencimento muda e a compra nova entra na fatura de janeiro
    await espera();
    const ap = await runText("apaga o gasto Encargos do cartão de 7,37", { source: "app", today: HOJE });
    assert.doesNotMatch(ap.reply, /Achei mais de um|Não achei/);
    assert.equal((await fatura("2027-01")).total, 719.56);
    await espera();
    await runText("meu cartão fecha dia 26 e vence dia 1", { source: "app", today: HOJE });
    const depois = await fatura("2027-01");
    assert.equal(depois.doc.settings.cartao?.vencimento, 1);
    assert.equal(depois.doc.settings.cartao?.fechamento, 26);
    assert.equal(depois.total, 719.56, "trocar o vencimento não mexe nas compras");
    assert.equal(depois.doc.faturasParciais?.["2027-01"], 150, "o adiantamento continua");
  });
});

test("quem importou antes desta correção: apagar a anotada pelo valor tira só ela", async () => {
  const { comUsuario } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  // janeiro como o app mostra: o total das contas e o que falta pagar (a fatura menos o adiantado)
  const janeiro = async () => {
    const m = computeAll(datasetOf(await readDoc()), "2026-12-21").months.find((x) => x.key === "2027-01")!;
    return { contas: m.contas, aPagar: m.aPagar, previsao: m.recorrentes.filter((r) => r.recurring.conta === "Fatura Nubank").length };
  };
  const id = await montarDolar("Pessoa Antes", "pessoaantes", true);
  await comUsuario(id, async () => {
    const antes = (await fatura("2027-01")).total;
    assert.equal(antes, 1387.79, "570 + 120 + 7,37 anotadas e 572 + 118,42 do banco");
    assert.deepEqual(await janeiro(), { contas: 1387.79, aPagar: 1237.79, previsao: 0 });
    for (const msg of ["apaga o gasto Claude de 570", "apaga o gasto Vercel de 120", "apaga o gasto Encargos do cartão de 7,37"]) {
      const r = await runText(msg, { source: "app", today: HOJE });
      assert.doesNotMatch(r.reply, /Achei mais de um|Não achei/, `${msg}: ${r.reply}`);
      await espera();
    }
    // a previsão velha (1.387,79) não cobre mais a diferença: janeiro acompanha a fatura (antes ficava em 1.387,79)
    assert.deepEqual(await janeiro(), { contas: 690.42, aPagar: 540.42, previsao: 0 });
    const f = await fatura("2027-01");
    assert.equal(f.total, 690.42);
    assert.ok(f.doc.bills.some((b: any) => b.conta === "Anthropic* Claude Sub" && b.valor === 572), "a do banco fica");
    assert.ok(f.doc.bills.some((b: any) => b.conta === "Vercel Inc." && b.valor === 118.42), "a do banco fica");
    // o vencimento certo e a compra de hoje no cartão (depois do arquivo): entra na fatura de janeiro
    const cad = await runText("meu cartão fecha dia 26 e vence dia 1", { source: "app", today: "2026-12-21" });
    // o que falta pagar, como o banco mostra
    assert.match(cad.reply, /janeiro \(vence 01\/01\): R\$ 690,42 em 2 compras; você já adiantou R\$ 150,00, faltam \*R\$ 540,42\*/);
    await espera();
    const u = await runText("gastei 6,91 no uber no cartão", { source: "app", today: "2026-12-21" });
    const fim = await fatura("2027-01");
    const uber = fim.doc.bills.find((b: any) => b.valor === 6.91);
    assert.ok(uber?.noCartao && uber.dia === 21, `o uber de hoje no cartão: ${u.reply}`);
    assert.equal(fim.total, 697.33);
    assert.deepEqual(await janeiro(), { contas: 697.33, aPagar: 547.33, previsao: 0 });
  });
});

test("mesmo nome: a loja anotada e a do banco", async () => {
  const { mesmoNome } = await import("../src/lib/faturaArquivo");
  assert.equal(mesmoNome("Claude", "Anthropic* Claude Sub"), true);
  assert.equal(mesmoNome("Vercel", "Vercel Inc."), true);
  assert.equal(mesmoNome("uber", "Uber - NuPay"), true);
  assert.equal(mesmoNome("Encargos do cartão", "IOF de compra internacional"), false);
  assert.equal(mesmoNome("mercado", "Farmácia Pague Menos"), false);
});

// o extrato da conta colado em texto, com "Pagamento da fatura do cartão" numa linha e o mês no título (dados inventados)
const EXTRATO_COLADO = [
  "Extrato da conta Nubank, de 1 a 19 de dezembro",
  "01/12/2026 Reembolso pelo Pix de Loja Azul +42,50",
  "01/12/2026 Pix enviado para Loja Azul -42,50",
  "01/12/2026 Compra no débito Padaria Sol -12,00",
  "02/12/2026 Pix recebido de Ana Teste +80,00",
  "03/12/2026 Compra no débito Mercado Lua -64,30",
  "06/12/2026 Pagamento da fatura do cartão -150,00",
  "07/12/2026 Compra no débito Farmácia Rio -23,90",
  "09/12/2026 Compra no débito Uber -9,10",
].join("\n");

test("extrato colado em texto: é lido como extrato, não como 'fatura de dezembro' com o primeiro valor", async () => {
  const { comUsuario } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { parseMessage } = await import("../src/lib/parser");
  // a frase curta continua valendo como o total da fatura
  assert.equal(parseMessage("fatura de dezembro 59,90", "2026-12-21")[0]?.kind, "faturaMes");
  const id = await montar("Pessoa Extrato", "pessoaextrato");
  await comUsuario(id, async () => {
    const r = await runText(EXTRATO_COLADO, { source: "app", today: "2026-12-21" });
    assert.doesNotMatch(r.reply, /Fatura Nubank de \*dezembro\*|Fatura do cartão de \*dezembro\*/, r.reply);
    assert.match(r.reply, /extrato/i);
    const f = await fatura("2026-12");
    assert.equal(f.doc.faturasInformadas?.["2026-12"], undefined, "nenhuma fatura informada");
    assert.ok(!f.doc.bills.some((b: any) => b.conta === "Outras compras no cartão"), "nada de 'Outras compras no cartão'");
    assert.ok(f.doc.bills.some((b: any) => /Mercado Lua/i.test(b.conta) && b.valor === 64.3 && !b.noCartao), "o gasto no débito entrou");
    assert.ok(!f.doc.bills.some((b: any) => b.valor === 150 && /fatura/i.test(b.conta)), "o pagamento da fatura não vira gasto");
  });
});
