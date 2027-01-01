// O saldo que ela leu no banco é a verdade daquela hora (#350). Corrigir, apagar, trocar a forma ou o dia, ou desmarcar o que já tinha acontecido
// antes dele muda o livre, a fatura e o "para onde foi", e não muda o saldo. Ele só anda com o que aconteceu depois. Pessoa e valores inventados.
// Quarta, 16 de dezembro. Até ali: salário 3.000, luz 200 e curso 150 pagos, e os gastos de baixo. Contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, gasto, pessoa, type Doc, type Foto, type Pessoa } from "./pendente-base";

const DEZ = "2026-12", HOJE = "2026-12-16";
const casa = (mais: (d: Doc) => void = () => {}) => base({ mercado: 212, mexe: (d) => {
  d.settings.cartao = { nome: "Nubank", fechamento: 26, vencimento: 3, desde: "2026-10-01" } as never;
  d.recurringPaid = d.recurringPaid.map((p) => (p.month === DEZ ? { ...p, paidAt: "2026-12-10T12:00:00Z" } : p));
  d.recurring.push(conta(13, "Faxina", 100, null, { semana: 2 } as never), conta(14, "Carro", 500, 8, { parcelas: 30 }));
  d.recurringPaid.push(...["2026-10", "2026-11", DEZ].map((month) => ({ recurringId: 14, month, pago: true, paidAt: `${month}-08T12:00:00Z` })));
  d.dividas = [{ id: "d1", nome: "Carro", saldo: 13500, juros: 0, parcela: 500, conta: 14, suaConta: true, em: "2026-10-04T12:00:00Z", comeco: 15000, mes: "2026-10", disseEm: "2026-10-04T12:00:00Z", pagas: { "2026-12": 500 } }] as never;
  d.bills.push(
    gasto(51, DEZ, "Farmácia", 38, 14), gasto(52, DEZ, "Padaria", 21, 16, { createdAt: "2026-12-16T10:00:00Z" }), gasto(53, DEZ, "Tênis", 90, 9, { noCartao: true }),
    gasto(54, DEZ, "Curso", 150, 14, { tipo: "Fixa", previsto: true }), gasto(55, DEZ, "Oculista", 360, 22, { tipo: "Fixa", previsto: true, pago: false }),
    gasto(56, DEZ, "Faxina", 100, 8, { tipo: "Fixa", previsto: true, daSemana: { rec: 13, vezes: 1 } } as never),
    gasto(59, DEZ, "Dentista", 300, 28, { tipo: "Fixa", previsto: true, createdAt: "2026-12-10T12:00:00Z" }),
  );
  d.emprestimos = [{ id: 1, pessoa: "Rui", valor: 90, devolvido: 0, data: "2026-12-02" }];
  mais(d);
} });
const A = (x: Record<string, unknown>) => ({ acoes: [{ tipo: "corrigir", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, vencimento: null, hora: null, codigo_boleto: "", ...x }] });
const campos = (o: Record<string, unknown>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) if (v != null) f.set(k, String(v)); return f; };
const r2 = (v: number) => Math.round(v * 100) / 100, saldo = async (f: Pessoa) => (await f.foto()).saldo;
/** tudo o que não sai do saldo: muda do mesmo jeito para quem informou e para quem nunca informou. (O "por dia" olha também o que há na conta) */
const resto = ({ livre, contas, ganhos, icone }: Foto) => ({ livre, contas, ganhos, icone });
/** quanto o app acha que há na conta antes de ela dizer: com o mesmo número, a conferência "bate" */
const em = (fn: (f: Pessoa, de: number) => Promise<void>, mais?: (d: Doc) => void, dia = HOJE) => pessoa(casa(mais), HOJE, async (f) => { await f.dia(dia); await fn(f, await saldo(f)); });

type Passo = (f: Pessoa) => Promise<unknown>;
const diz = (t: string, lido: ReturnType<typeof A> | null = null): Passo => (f) => f.diz(t, lido), tela = (acao: string, o: Record<string, unknown>): Passo => async () => { await ((await import("../src/app/actions")) as unknown as Record<string, (f: FormData) => Promise<unknown>>)[acao](campos(o)); };
const BILL = { id: 42, conta: "Mercado", dia: 10, tipo: "Variável", pago: "on" }, SALARIO = { id: 3, month: DEZ, descricao: "Salário", tipo: "Fixo", status: "Recebido", dia: 5 };
/** de antes do saldo: o que ela corrige, e quanto muda o livre do mês (a mais ou a menos) */
const DE_ANTES: [string, Passo, number][] = [
  ["o valor de um gasto", diz("o mercado foi 312", A({ alvo: "gasto", descricao: "Mercado", valor: 212, valor_novo: 312 })), -100],
  ["apagar um gasto", diz("apaga a farmácia", A({ tipo: "apagar", alvo: "gasto", descricao: "Farmácia", valor: 38 })), 38],
  ["o gasto de hoje, anotado antes do saldo", diz("a padaria foi 31", A({ alvo: "gasto", descricao: "Padaria", valor: 21, valor_novo: 31 })), -10],
  ["apagar o gasto de hoje", diz("apaga a padaria", A({ tipo: "apagar", alvo: "gasto", descricao: "Padaria", valor: 21 })), 21],
  ["o valor de um ganho", diz("o salário foi 2900", A({ alvo: "ganho", descricao: "Salário", valor: 3000, valor_novo: 2900 })), -100],
  ["apagar um ganho", diz("apaga o salário de dezembro", A({ tipo: "apagar", alvo: "ganho", descricao: "Salário", valor: 3000 })), -3000],
  ["a conta que não foi paga", diz("não paguei a luz"), 0],
  ["o valor da conta já paga", diz("a luz veio 180"), 20],
  ["a conta avulsa que não foi paga", diz("não paguei o curso"), 0],
  ["pela tela: a conta paga antes do dia em que vence, com outro valor", tela("saveBillAction", { id: 59, conta: "Dentista", dia: 28, tipo: "Fixa", pago: "on", valor: "330" }), -30],
  ["a parcela da dívida que não foi paga", diz("não paguei o carro"), 0],
  ["pela tela: o valor de um gasto", tela("saveBillAction", { ...BILL, valor: "312" }), -100],
  ["pela tela: um gasto passa para o cartão", tela("saveBillAction", { ...BILL, valor: "212", noCartao: "on" }), 212],
  ["pela tela: a compra no cartão foi no Pix", tela("saveBillAction", { id: 53, conta: "Tênis", dia: 9, tipo: "Variável", pago: "on", valor: "90" }), -90],
  ["pela tela: o dia de um gasto, para antes", tela("saveBillAction", { ...BILL, valor: "212", dia: 2 }), 0],
  ["pela tela: o valor da faxina da semana", tela("saveBillAction", { id: 56, conta: "Faxina", dia: 8, tipo: "Fixa", pago: "on", valor: "120" }), -20],
  ["pela tela: apagar um gasto", tela("deleteBillAction", { id: 51 }), 38],
  ["pela tela: o valor de um ganho", tela("saveIncomeAction", { ...SALARIO, ganhoManual: "2900" }), -100],
  ["pela tela: apagar um ganho", tela("deleteIncomeAction", { id: 3 }), -3000],
  ["pela tela: desmarcar a conta fixa", tela("toggleRecurringAction", { id: 11, month: DEZ, pago: "0" }), 0],
  ["pela tela: desmarcar a conta avulsa", tela("toggleBillAction", { id: 54, pago: "0" }), 0],
];

describe("o que é de antes do saldo", () => {
  for (const [nome, faz, muda] of DE_ANTES) it(`${nome}: o saldo fica, e o resto muda como sempre`, async () => {
    // (quem nunca disse o saldo mostra quanto a correção mexe no dinheiro da conta. Para quem disse, o banco é o mesmo, e é isso que fica sem explicação: no saldo seguinte aparece)
    const fotos: Foto[][] = []; let mexe = 0;
    for (const disse of [false, true]) await em(async (f, de) => {
      const antes = await f.foto(), t = antes.saldo;
      if (disse) assert.match(await f.diz(`saldo ${de}`), /Bateu/);
      await faz(f); const depois = await f.foto();
      assert.ok(Math.abs(r2(depois.livre - antes.livre) - muda) < 0.011, `livre ${antes.livre} -> ${depois.livre}`);
      if (disse) { assert.equal(depois.saldo, t); assert.equal(depois.previsao?.base, t); }
      if (!disse) mexe = r2(depois.saldo - t);
      if (disse) { const r = await f.diz(`saldo ${de}`), m = r.match(/Diferença: \*?(-?)R\$\s([\d.]+,\d\d)/); assert.ok(m ? /igual ao que eu mostrava\. Só que a conta do saldo de antes já estava fechada, e depois você mudou o que estava anotado\./.test(r) : /Bateu/.test(r), r); assert.equal(m ? Number(m[2].replace(/\./g, "").replace(",", ".")) * (m[1] ? -1 : 1) : 0, -mexe || 0, "o mesmo saldo outra vez"); }
      if (disse) await f.diz("desfazer");
      await f.diz("desfazer"); const volta = await f.foto();
      assert.equal(volta.livre, antes.livre, "desfeito"); if (disse) assert.equal(volta.saldo, t, "desfeito");
      fotos.push([antes, depois, volta]);
    });
    assert.deepEqual(fotos[0].map(resto), fotos[1].map(resto));
  });
  it("o que ela mudou depois de bater aparece uma vez: lançado, o saldo seguinte bate", () => em(async (f, de) => {
    await f.diz(`saldo ${de}`); await f.diz("apaga a farmácia", A({ tipo: "apagar", alvo: "gasto", descricao: "Farmácia", valor: 38 })); const { livre } = await f.foto();
    assert.match(await f.diz(`saldo ${de}`), /Diferença: \*?-R\$\s38,00/); await f.diz("lançar diferença"); assert.equal((await f.foto()).livre, r2(livre - 38)); assert.equal(await saldo(f), de); assert.match(await f.diz(`saldo ${de}`), /Bateu/);
  }));
  it("a conta rende centavos, e ela não mudou nada: o app não diz que ela mudou", () => em(async (f, de) => {
    await f.diz(`saldo ${de}`); assert.match(await f.diz(`saldo ${r2(de + 0.6)}`), /Bateu/); const r = await f.diz(`saldo ${r2(de + 1.2)}`);
    assert.match(r, /^O app esperava .*Diferença: \*?R\$\s1,20/); assert.doesNotMatch(r, /você mudou/);
  }));
  it("a conta que ela não tinha pago só sai do saldo quando ela paga, e o \"desfazer\" devolve", async () => {
    for (const [nao, paga, valor] of [["não paguei a luz", "paguei a luz", 200], ["não paguei o curso", "paguei o curso", 150], ["não paguei o carro", "paguei o carro", 500], ["não paguei a fatura", "paguei a fatura", 90]] as const) await em(async (f, de) => {
      await f.diz(`saldo ${de}`); await f.diz(nao); assert.equal(await saldo(f), de, nao);
      await f.diz(paga); assert.equal(await saldo(f), r2(de - valor), paga);
      await f.diz("desfazer"); assert.equal(await saldo(f), de); await f.diz("desfazer"); assert.equal(await saldo(f), de);
    }, (d) => { d.bills.push(gasto(57, "2026-11", "Mochila", 90, 20, { noCartao: true })); d.faturasPagas = { "2026-12": true }; });
  });
  it("pela tela também; mas o toque errado, marcado de novo em seguida, não é outro pagamento", async () => {
    const acoes = (await import("../src/app/actions")) as unknown as Record<string, (f: FormData) => Promise<void>>;
    for (const [acao, c, valor] of [["toggleRecurringAction", { id: 11, month: DEZ }, 200], ["toggleBillAction", { id: 54 }, 150], ["toggleFaturaAction", { month: DEZ }, 90]] as const) for (const minutos of [0, 3]) await em(async (f) => {
      const de = await saldo(f); await f.diz(`saldo ${de}`);
      await acoes[acao](campos({ ...c, pago: "0" })); assert.equal(await saldo(f), de, `${acao} desmarcada`);
      if (minutos) await f.dia(HOJE, 15);
      await acoes[acao](campos({ ...c, pago: "1" })); assert.equal(await saldo(f), minutos ? r2(de - valor) : de, `${acao}, ${minutos} minutos depois`);
    }, (d) => { d.bills.push(gasto(57, "2026-11", "Mochila", 90, 20, { noCartao: true })); d.faturasPagas = { "2026-12": true }; });
  });
  it("o mês apagado inteiro, pela tela, e o \"desfazer\"", async () => {
    await em(async (f) => {
      await f.diz("paguei a internet"); const de = await saldo(f); await f.diz(`saldo ${de}`); await f.diz("a luz veio 180"); for (const pago of ["0", "1"]) await tela("toggleRecurringAction", { id: 11, month: DEZ, pago })(f); assert.equal(await saldo(f), de, "toque errado");
      await tela("apagarMesAction", { mes: DEZ, confirma: "apagar" })(f); assert.equal((await f.ler()).incomes.filter((i) => i.month === DEZ).length, 0); assert.equal(await saldo(f), de);
      // (a fatura que ela paga depois disso é outro pagamento)
      await tela("toggleFaturaAction", { month: DEZ, pago: "1" })(f); assert.equal(await saldo(f), r2(de - 90)); await tela("toggleFaturaAction", { month: DEZ, pago: "0" })(f);
      while (/Mês apagado/.test((await f.ler()).actions.findLast((a) => !a.undone)!.summary) === false) await f.diz("desfazer");
      await f.diz("desfazer"); assert.equal(await saldo(f), de, "de volta");
      await tela("toggleFaturaAction", { month: DEZ, pago: "0" })(f); await f.diz("não paguei a luz"); assert.equal(await saldo(f), de);
    }, (d) => { d.bills.push(gasto(57, "2026-11", "Mochila", 90, 20, { noCartao: true })); d.faturasPagas = { "2026-12": true }; });
  });
  it("com outro valor, desmarcada e desfeita: continua sendo a paga antes do saldo", async () => {
    await em(async (f, de) => { await f.diz(`saldo ${de}`); for (const t of ["a luz veio 180", "não paguei a luz", "desfazer"]) { await f.diz(t); assert.equal(await saldo(f), de, t); } });
  });
  it("tudo no mesmo instante (o relógio não andou): o que ela disse depois do saldo é depois dele", async () => {
    await em(async (f, de) => {
      const agora = async (t: string, certo: number) => { await f.dia(HOJE); await f.diz(t); assert.equal(await saldo(f), r2(certo), t); };
      await agora(`saldo ${de}`, de); await agora("não paguei a luz", de); await agora("paguei a luz", de - 200); await agora("não paguei o curso", de - 200); await agora("paguei o curso", de - 350);
    });
  });
  it("desmarcada antes desta mudança, sem a hora guardada: o \"desfazer\" traz o pagamento de antes", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de}`); await f.diz("não paguei a luz"); await f.muda((d) => { for (const u of d.actions.at(-1)!.undo!) if (u.op === "setRecurringPaid") { delete u.em; delete u.soubeEm; } });
      await f.diz("desfazer"); assert.equal(await saldo(f), de);
    });
  });
  it("o gasto que passa para um dia de depois do saldo sai dele, e o que volta para antes não", async () => {
    await em(async (f, de) => {
      const passa = (dia: number) => tela("saveBillAction", { ...BILL, valor: "212", dia })(f);
      await f.diz(`saldo ${de}`); await f.dia("2026-12-18"); await passa(18); assert.equal(await saldo(f), r2(de - 212));
      await passa(10); assert.equal(await saldo(f), de);
    });
  });
});

describe("o que é de depois do saldo continua mexendo nele", () => {
  it("gasto, correção, conta paga, ganho e desfazer", async () => {
    await em(async (f, de) => {
      const vai = async (t: string, certo: number, lido: ReturnType<typeof A> | null = null) => { const r = await f.diz(t, lido); assert.equal(await saldo(f), r2(certo), `${t}: ${r}`); };
      await f.diz(`saldo ${de}`);
      await vai("gastei 50 na feira", de - 50); await vai("a feira foi 60", de - 60, A({ alvo: "gasto", descricao: "Feira", valor: 50, valor_novo: 60 })); await vai("desfazer", de - 50); await vai("desfazer", de);
      await vai("paguei a internet", de - 100); await vai("não paguei a internet", de); await vai("paguei a internet", de - 100);
      await vai("paguei o oculista", de - 460); assert.equal((await f.ler()).bills.find((b) => b.id === 55)!.pagaEm, undefined, "estava em aberto no saldo: não precisa guardar mais nada"); await vai("desfazer", de - 100);
      await vai("a comissão caiu hoje", de + 700); await vai("a comissão foi 750", de + 650, A({ alvo: "ganho", descricao: "Comissão", valor: 800, valor_novo: 750 })); await vai("desfazer", de + 700); await vai("desfazer", de - 100);
      // de um dia antes dele, anotado depois: já era assim
      await vai("gastei 30 ontem no uber", de - 100); await vai("o uber foi 35", de - 100, A({ alvo: "gasto", descricao: "Uber", valor: 30, valor_novo: 35 }));
    });
  });
  it("a fatura paga depois sai inteira, e a compra de antes que muda nela não sai de novo", async () => {
    await em(async (f, de) => {
      const toca = (pago: string) => tela("toggleFaturaAction", { month: DEZ, pago })(f);
      await f.diz(`saldo ${de}`); await toca("1"); assert.equal(await saldo(f), r2(de - 90));
      await f.diz(`saldo ${r2(de - 90)}`); await tela("saveBillAction", { id: 57, conta: "Mochila", dia: 20, tipo: "Variável", pago: "on", noCartao: "on", valor: "70" })(f); assert.equal(await saldo(f), r2(de - 90));
    }, (d) => { d.bills.push(gasto(57, "2026-11", "Mochila", 90, 20, { noCartao: true })); });
  });
  it("numa fatura paga antes do saldo, a compra antiga que faltava anotar, a corrigida e a apagada: também já tinha saído, com o total informado ou não", async () => {
    // 150 informados com uma compra de 90 anotada; 90 informados, que é só ela; e sem informar
    for (const total of [150, 90, 0]) await em(async (f) => {
      const de = await saldo(f), fica = async (o: string) => assert.equal(await saldo(f), de, `${total}: ${o}`); await f.diz(`saldo ${de}`);
      await tela("addBillAction", { conta: "Caderno", valor: "30", data: "2026-11-18", month: "2026-11", tipo: "Variável", noCartao: "on" })(f); await fica("a que faltava"); await f.diz("desfazer"); await fica("desfeita");
      await tela("saveBillAction", { id: 57, conta: "Mochila", dia: 20, tipo: "Variável", pago: "on", noCartao: "on", valor: "70" })(f); await fica("a corrigida");
      await tela("deleteBillAction", { id: 57 })(f); await fica("a apagada");
      // (com o total do banco, o que saiu da compra passa para "Outras compras no cartão")
      assert.equal((await f.ler()).bills.filter((b) => b.ajusteFatura === "2026-12").reduce((t, b) => t + b.valor, 0), total);
    }, (d) => {
      d.bills.push(gasto(57, "2026-11", "Mochila", 90, 20, { noCartao: true })); d.faturasPagas = { "2026-12": true };
      if (total > 90) d.bills.push(gasto(58, "2026-11", "Outras compras no cartão", total - 90, 20, { noCartao: true, ajusteFatura: "2026-12" }));
      if (total) d.faturasInformadas = { "2026-12": { valor: total, em: "2026-12-01T12:00:00Z" } } as never;
    });
  });

});

describe("o mesmo dinheiro em outro registro", () => {
  it("logo depois de anotar, \"foi no débito\": o app tira a anotação e faz outra, e a nova também é de antes", async () => {
    const livro = async (f: Pessoa) => (await f.ler()).bills.filter((x) => /livro/i.test(x.conta)).map((x) => [x.valor, x.noCartao]);
    for (const [anota, troca, era, fica] of [["livro 64 no cartão", "foi no débito", true, false], ["livro 64 no débito", "foi no cartão", false, true], ["livro 64", "foi 46, não 64", false, false]] as const) await em(async (f) => {
      await f.diz(anota); const de = await saldo(f); await (await import("../src/app/actions")).conferirSaldoAction(undefined, campos({ saldo: String(de) })); assert.deepEqual(await livro(f), [[64, era]]);
      const r = await f.diz(troca); assert.deepEqual(await livro(f), [[/46/.test(troca) ? 46 : 64, fica]], r); assert.equal(await saldo(f), de, troca);
      await f.diz("desfazer"); assert.deepEqual(await livro(f), [[64, era]]); assert.equal(await saldo(f), de, "desfeito");
      await f.diz("gastei 20 no uber"); assert.equal(await saldo(f), r2(de - 20));
    });
  });
  it("o empréstimo de antes apagado não empresta o número para o de agora, que sai do saldo", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de}`); await tela("apagarEmprestimoAction", { id: 1 })(f); assert.deepEqual((await f.ler()).emprestimos, []); assert.equal(await saldo(f), de);
      await f.diz("emprestei 50 para Bia"); assert.equal(await saldo(f), r2(de - 50));
    });
  });
  it("a parcela que o app tinha posto nas contas, já paga, era outra conta dela: a paga passa a ser a dela, e não sai de novo", async () => {
    for (const disse of [true, false]) await em(async (f) => {
      await f.diz("tenho um empréstimo de 4.000 a 3% ao mês, parcela 400"); await f.diz("a parcela do empréstimo não está nas contas"); await f.diz("paguei o empréstimo");
      const de = await saldo(f); if (disse) await f.diz(`saldo ${de}`); const r = await f.diz("a parcela do empréstimo já está nas contas"), d = await f.ler();
      assert.ok(d.recurringPaid.some((p) => p.recurringId === 15 && p.month === DEZ && p.pago), r); assert.equal(await saldo(f), de, r);
      await f.diz("não paguei o banco boa vista"); assert.equal(await saldo(f), disse ? de : r2(de + 400)); await f.diz("paguei o banco boa vista"); assert.equal(await saldo(f), disse ? r2(de - 400) : de);
    }, (d) => { d.recurring.push(conta(15, "Banco Boa Vista", 400, 10, { inicio: "2026-12-01" })); });
  });
  it("a mesma parcela, tocada sem querer antes de trocar de conta: o \"desfazer\" traz a paga de antes do saldo", async () => {
    await em(async (f) => {
      for (const t of ["tenho um empréstimo de 4.000 a 3% ao mês, parcela 400", "a parcela do empréstimo não está nas contas", "paguei o empréstimo"]) await f.diz(t);
      const de = await saldo(f); await f.diz(`saldo ${de}`); const { id } = (await f.ler()).recurring.find((r) => r.conta === "Empréstimo")!; for (const pago of ["0", "1"]) await tela("toggleRecurringAction", { id, month: DEZ, pago })(f); assert.equal(await saldo(f), de);
      for (const t of ["a parcela do empréstimo já está nas contas", "desfazer"]) { const r = await f.diz(t); assert.equal(await saldo(f), de, `${t}: ${r}`); }
    }, (d) => { d.recurring.push(conta(15, "Banco Boa Vista", 400, 10, { inicio: "2026-12-01" })); });
  });
  it("desmarcada e marcada na mesma gravação, com outro valor, é o mesmo pagamento; o ganho novo ao lado do que continua lá é dinheiro novo", async () => {
    const { ops } = await import("../src/lib/repo"), grava = (f: Pessoa, faz: (d: Doc) => ReturnType<typeof ops.updateBill>) => f.muda((d) => { ops.log(d, "app", "teste", faz(d)); });
    await em(async (f, de) => {
      await f.diz(`saldo ${de}`); await f.dia(HOJE, 13); const salario = { status: "Recebido", valorRecebido: null } as const;
      await grava(f, (d) => [...ops.updateBill(d, 54, { pago: false }), ...ops.updateBill(d, 54, { pago: true, valor: 140 })]); assert.equal(await saldo(f), de, "conta avulsa");
      await grava(f, (d) => [...ops.setRecurringPaid(d, 11, DEZ, false), ...ops.setRecurringPaid(d, 11, DEZ, true)]); assert.equal(await saldo(f), de, "conta fixa");
      await grava(f, (d) => [...ops.setFaturaPaga(d, DEZ, false), ...ops.setFaturaPaga(d, DEZ, true)]); assert.equal(await saldo(f), de, "fatura");
      await grava(f, (d) => [...ops.updateIncome(d, 3, { status: "Pendente" }), ...ops.updateIncome(d, 3, { ...salario, ganhoManual: 2900 })]); assert.equal(await saldo(f), de, "ganho");
      await grava(f, (d) => [...ops.updateIncome(d, 3, { dia: 6 }), ...ops.addIncome(d, { month: DEZ, descricao: "Salário extra", tipo: "Outro", valorSistema: null, obs: null, ganhoManual: 250, ...salario })]); assert.equal(await saldo(f), r2(de + 250), "outro ganho, com o nome parecido");
      await grava(f, (d) => [...ops.deleteIncome(d, 3), ...ops.addIncome(d, { ...d.incomes[0], month: DEZ, descricao: "Salário", tipo: "Fixo", valorSistema: null, obs: null, dia: 5, ganhoManual: 2800, ...salario })]); assert.equal(await saldo(f), r2(de + 250), "o ganho anotado de novo");
      // a parte paga, com outro nome: quem diz de que conta ela é, é a marca
      await grava(f, (d) => [...ops.setRecurringPaid(d, 11, DEZ, false), ...ops.addBill(d, { ...gasto(0, DEZ, "Enel", 120, 16, { tipo: "Fixa", previsto: true, parteDe: `rec:11:${DEZ}` }) })]); assert.equal(await saldo(f), r2(de + 250), "parte da luz");
    }, (d) => { d.bills.push(gasto(57, "2026-11", "Mochila", 90, 20, { noCartao: true })); d.faturasPagas = { "2026-12": true }; });
  });
  it("a parte da amiga num gasto antigo, no que te devem: o dinheiro já tinha saído; quando ela devolve, aí entra", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de}`); await f.diz("o mercado foi 106", A({ alvo: "gasto", descricao: "Mercado", valor: 212, valor_novo: 106 })); assert.equal(await saldo(f), de);
      await f.diz("emprestei 106 para Lia"); assert.equal(await saldo(f), de);
      // o outro empréstimo do mesmo valor já não é a parte daquele gasto
      await f.diz("emprestei 106 para Bia"); assert.equal(await saldo(f), r2(de - 106)); await f.diz("desfazer"); assert.equal(await saldo(f), de);
      await f.diz("a Lia me devolveu 106"); assert.equal(await saldo(f), r2(de + 106));
      await f.diz("desfazer"); assert.equal(await saldo(f), de); await f.diz("desfazer"); assert.equal(await saldo(f), de); await f.diz("desfazer"); assert.equal(await saldo(f), de);
      // e o empréstimo de agora sai, mesmo com o mesmo valor
      await f.diz("emprestei 106 para Bia"); assert.equal(await saldo(f), r2(de - 106));
    });
  });
});

describe("a diferença do saldo", () => {
  const corrige = (v: number) => diz(`o mercado foi ${v}`, A({ alvo: "gasto", descricao: "Mercado", valor: 212, valor_novo: v })), lancados = async (f: Pessoa) => (await f.ler()).bills.filter((b) => /Gasto não anotado/.test(b.conta)).map((b) => b.valor);
  it("faltavam 100 e o mercado era 100 a mais: está explicada, e \"lançar diferença\" não cria o gasto de novo", async () => {
    for (const como of ["conversa", "tela"]) await em(async (f, de) => {
      assert.match(await f.diz(`saldo ${de - 100}`), /100,00/); await corrige(312)(f); assert.equal(await saldo(f), r2(de - 100));
      if (como === "conversa") assert.match(await f.diz("lançar diferença"), /já é o que você corrigiu/);
      else assert.match(String((await (await import("../src/app/actions")).lancarDiferencaAction(undefined, campos({ diferenca: -100 })))?.feito), /já é o que você corrigiu/);
      assert.deepEqual(await lancados(f), []); assert.match(await f.diz(`saldo ${de - 100}`), /Bateu/);
    });
  });
  it("explicou só uma parte: lança só o resto, e o saldo fica", async () => {
    for (const como of ["conversa", "tela"]) await em(async (f, de) => {
      await f.diz(`saldo ${de - 100}`); await corrige(272)(f);
      if (como === "conversa") await f.diz("lançar diferença"); else await (await import("../src/app/actions")).lancarDiferencaAction(undefined, campos({ diferenca: -100 }));
      assert.deepEqual(await lancados(f), [40]); assert.equal(await saldo(f), r2(de - 100)); assert.match(await f.diz(`saldo ${de - 100}`), /Bateu/);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.deepEqual(await lancados(f), []); assert.equal(await saldo(f), r2(de - 100));
    });
  });
  it("corrigir para o outro lado, ou mais do que faltava: o saldo fica, e a diferença é a conta toda", async () => {
    // faltaram 100: mercado de 212 para 112, faltam 100 + 100; para 512, - 100 + 300 = 200 a mais
    for (const [v, fica] of [[112, "-R$ 200,00"], [512, "R$ 200,00"]] as const) await em(async (f, de) => {
      await f.diz(`saldo ${de - 100}`); await corrige(v)(f); assert.equal(await saldo(f), r2(de - 100)); const r = await f.diz(`saldo ${de - 100}`);
      assert.ok(r.replace(/\u00a0/g, " ").replace(/\*/g, "").includes(`Diferença: ${fica}.`), r);
    });
  });
  it("lançada dias depois do saldo, e com o nome certo quando ela lembra: o saldo fica", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de - 100}`); await f.dia("2026-12-19"); await f.diz("lançar diferença"); const b = (await f.ler()).bills.at(-1)!; assert.deepEqual([b.valor, b.dia, await saldo(f)], [100, 19, r2(de - 100)]);
      await tela("saveBillAction", { id: b.id, conta: "Presente", dia: 19, tipo: "Variável", pago: "on", valor: "100" })(f); assert.equal((await f.ler()).bills.at(-1)!.conta, "Presente"); assert.equal(await saldo(f), r2(de - 100));
      await f.diz("gastei 20 no uber"); assert.equal(await saldo(f), r2(de - 120));
    });
  });
  it("apagar o que a diferença lançou não devolve dinheiro: a diferença é que volta", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de - 100}`); await f.diz("lançar diferença"); assert.deepEqual(await lancados(f), [100]); assert.equal(await saldo(f), r2(de - 100));
      await tela("deleteBillAction", { id: (await f.ler()).bills.at(-1)!.id })(f); assert.equal(await saldo(f), r2(de - 100)); assert.match(await f.diz(`saldo ${de - 100}`), /R\$ 100,00/);
    });
  });
});

describe("o que sobrou no saldo", () => {
  it("o ganho que \"lançar diferença\" anotou é de antes dele: corrigir ou apagar não mexe no saldo", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de + 100}`); await f.diz("lançar diferença"); const novo = (await f.ler()).incomes.at(-1)!; assert.equal(novo.ganhoManual, 100); assert.equal(await saldo(f), r2(de + 100));
      await tela("deleteIncomeAction", { id: novo.id })(f); assert.equal(await saldo(f), r2(de + 100)); assert.match(await f.diz(`saldo ${de + 100}`), /R\$ 100,00/);
    });
  });
});

describe("quem é quem", () => {
  it("quem nunca informou o saldo: nada novo é guardado, e o que o app calcula é o de sempre", async () => {
    await em(async (f, de) => {
      await DE_ANTES[0][1](f); assert.equal(await saldo(f), r2(de - 100)); await f.diz("não paguei a luz"); await f.diz("paguei a luz"); await f.diz("paguei o oculista"); await f.diz("a comissão caiu hoje");
      assert.doesNotMatch(JSON.stringify(await f.ler()), /pagaEm|caiuEm|soubeEm|saiuEm|jaEra/);
    });
  });
  it("o saldo informado antes desta mudança continua como era, e não pula; o próximo já fica", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de}`); await f.muda((d) => { delete d.saldos[0].jaEra; }); assert.equal(await saldo(f), de);
      await DE_ANTES[1][1](f); assert.equal(await saldo(f), r2(de + 38)); await f.diz("não paguei a luz"); assert.equal(await saldo(f), r2(de + 238)); await f.diz("paguei a luz"); assert.equal(await saldo(f), r2(de + 38));
      await f.diz(`saldo ${de}`); await DE_ANTES[0][1](f); assert.equal(await saldo(f), de);
    });
  });
  it("dois saldos seguidos: vale o último, e só ele guarda o dado novo", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo ${de}`); await f.diz("gastei 50 na feira"); await f.diz(`saldo ${de - 50}`); await f.diz("a feira foi 60", A({ alvo: "gasto", descricao: "Feira", valor: 50, valor_novo: 60 })); assert.equal(await saldo(f), r2(de - 50));
      const { saldos } = await f.ler(); assert.deepEqual(saldos.map((s) => Boolean(s.jaEra)), [false, true]); assert.ok(JSON.stringify(saldos[1].jaEra).length < 200);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.equal(await saldo(f), r2(de - 50), "sem o segundo saldo, a feira é de depois do primeiro");
    });
  });
  it("na virada do mês, e com o saldo de cada banco", async () => {
    await em(async (f, de) => {
      await f.diz(`saldo nubank 500, itaú ${r2(de - 500)}`); assert.equal(await saldo(f), de); await f.dia("2027-01-02");
      await DE_ANTES[0][1](f); assert.equal(await saldo(f), de); await tela("deleteBillAction", { id: 51 })(f); assert.equal(await saldo(f), de);
      await f.diz("gastei 20 no uber"); assert.equal(await saldo(f), r2(de - 20));
    }, undefined, "2026-12-31");
  });
});

// Sorteio: gastos, contas e ganhos anotados, corrigidos, apagados, trocados de dia e de forma, desmarcados e pagos, com saldos novos no meio e
// "desfazer" de qualquer passo. O saldo é refeito aqui, com a regra em uma linha, sem usar nada do app. HISTORIAS=200 roda mais, e SEMENTE muda o sorteio.
interface Item { id: number; v: number; dia: number; cartao: boolean; /** já estava lá quando ela disse o saldo */ antes: boolean }
interface Mensal { v: number; feita: boolean; antes: boolean; /** estava no saldo, e ela disse que não caiu */ tirou?: boolean }
interface Mundo { disse: number; gastos: Item[]; contas: Record<number, Mensal>; ganhos: Record<number, Mensal>; emprestou: number }
it("sorteio: o saldo é o que ela disse, menos o que saiu e mais o que caiu depois dele", async () => {
  let s = Number(process.env.SEMENTE ?? 7); const sorte = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, um = <T>(xs: readonly T[]): T => xs[Math.floor(sorte() * xs.length)];
  const DIA = 16, conta_ = (w: Mundo) => r2(w.disse - w.gastos.filter((g) => !g.antes && !g.cartao && g.dia >= DIA).reduce((t, g) => t + g.v, 0) - Object.values(w.contas).reduce((t, c) => t + (c.feita && !c.antes ? c.v : 0), 0) + Object.values(w.ganhos).reduce((t, c) => t + (c.feita && !c.antes ? c.v : 0), 0) - w.emprestou);
  const usados = new Map<string, number>();
  for (let h = 0; h < Number(process.env.HISTORIAS ?? 14); h++) await em(async (f, de) => {
    const ini = await f.ler(), fez: string[] = [`saldo ${de}`], pilha: Mundo[] = []; await f.diz(`saldo ${de}`);
    let w: Mundo = { disse: de, emprestou: 0, gastos: ini.bills.filter((b) => b.month === DEZ && b.tipo === "Variável").map((b) => ({ id: b.id, v: b.valor, dia: b.dia!, cartao: b.noCartao, antes: true })), contas: { 11: { v: 200, feita: true, antes: true }, 12: { v: 100, feita: false, antes: false } }, ganhos: { 3: { v: 3000, feita: true, antes: true }, 9: { v: 800, feita: false, antes: false } } };
    const NOMES: Record<number, string> = Object.fromEntries([...ini.bills.map((b) => [b.id, b.conta])]), ganhoDe = (id: number) => ini.incomes.find((i) => i.id === id)!;
    for (let k = 1; k <= 12; k++) {
      // (seis minutos entre um passo e outro: nenhum é toque errado)
      await f.dia(HOJE, 12 + k / 10); const era = structuredClone(w), passo = um(["novo", "novo", "ontem", "valor", "valor", "forma", "forma", "apaga", "dia", "conta", "conta", "ganho", "ganho", "valor do ganho", "saldo", "saldo", "empresta", "desfaz", "desfaz", "desfaz"]);
      const g = w.gastos.length ? um(w.gastos) : undefined, salva = (x: Item) => tela("saveBillAction", { id: x.id, conta: NOMES[x.id], dia: x.dia, tipo: "Variável", pago: "on", valor: String(x.v), ...(x.cartao ? { noCartao: "on" } : {}) })(f);
      if (passo === "desfaz") { if (!pilha.length) continue; w = pilha.pop()!; fez.push("desfazer"); await f.diz("desfazer"); }
      else if (passo === "novo" || passo === "ontem") {
        const v = um([13, 27.5, 41, 58]) + k, cartao = sorte() < 0.3, dia = passo === "ontem" ? 15 : DIA, nome = `Coisa ${k}`; await tela("addBillAction", { conta: nome, valor: String(v), data: `${DEZ}-${dia}`, month: DEZ, tipo: "Variável", pago: "on", ...(cartao ? { noCartao: "on" } : {}) })(f);
        const b = (await f.ler()).bills.at(-1)!; assert.equal(b.conta, nome); NOMES[b.id] = nome; w.gastos.push({ id: b.id, v, dia, cartao, antes: false }); fez.push(`${passo} ${v}${cartao ? " no cartão" : ""}`);
      } else if (passo === "conta") { const id = um([11, 12]), c = w.contas[id], nome = id === 11 ? "luz" : "internet"; c.feita = !c.feita; c.antes = false; const fala = `${c.feita ? "" : "não "}paguei a ${nome}`; fez.push(fala); if (sorte() < 0.5) await f.diz(fala); else await tela("toggleRecurringAction", { id, month: DEZ, pago: c.feita ? "1" : "0" })(f); }
      else if (passo === "ganho" || passo === "valor do ganho") {
        const id = um([3, 9]), c = w.ganhos[id], i = ganhoDe(id); // (o saldo batia com ele dentro: marcado de novo no formulário, com o dia de sempre, o app entende que já estava lá, como antes)
        if (passo === "ganho" && c.tirou) continue;
        if (passo === "ganho") { c.tirou = c.feita && c.antes; c.feita = !c.feita; c.antes = false; } else c.v += um([-60, 45]); fez.push(`${i.descricao}: ${c.v}, ${c.feita ? "caiu" : "não caiu"}`);
        await tela("saveIncomeAction", { id, month: DEZ, descricao: i.descricao, tipo: i.tipo, status: c.feita ? "Recebido" : "Pendente", dia: i.dia, ganhoManual: String(c.v) })(f);
      } else if (passo === "saldo") {
        const v = r2(conta_(w) + um([0, 0, -35, 52, -140])); for (const x of [...w.gastos, ...Object.values(w.contas).filter((c) => c.feita), ...Object.values(w.ganhos).filter((c) => c.feita)]) x.antes = true; for (const x of Object.values(w.ganhos)) delete x.tirou;
        w.disse = v; w.emprestou = 0; fez.push(`saldo ${v}`); await f.diz(`saldo ${v}`);
      } else if (passo === "empresta") { w.emprestou += 40 + k; fez.push(`emprestei ${40 + k}`); await f.diz(`emprestei ${40 + k} para Bia`); }
      else {
        if (!g) continue; fez.push(`${passo}: ${NOMES[g.id]} ${g.v}`);
        if (passo === "apaga") { w.gastos = w.gastos.filter((x) => x !== g); await tela("deleteBillAction", { id: g.id })(f); }
        else { if (passo === "valor") g.v = r2(g.v + um([9, 60.3, -6])); else if (passo === "forma") g.cartao = !g.cartao; else g.dia = g.dia === DIA && !g.antes ? 15 : g.antes ? um([3, 11, 14]) : DIA; await salva(g); }
      }
      if (passo !== "desfaz") pilha.push(era);
      usados.set(passo, (usados.get(passo) ?? 0) + 1); assert.equal(await saldo(f), conta_(w), `história ${h}: ${fez.join(" | ")}`);
    }
  });
  if (!process.env.HISTORIAS) assert.ok(usados.size >= 12, JSON.stringify([...usados]));
});
