// As respostas que confundem (#351), a começar pela que fazia pagar a mesma conta duas vezes: com a de dezembro em aberto, "paguei a internet" em janeiro
// paga a de dezembro, e o app dizia "se era a deste mês, mande de novo". Quem mandava ficava com as duas pagas. Tudo inventado, sem rede.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { conta, ganho, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01", EM = "2026-11-10T12:00:00.000Z", DESDE = { inicio: "2026-12-01" };
type O = { dia?: string; /** as que ficaram em aberto em dezembro */ abertas?: number[]; mexe?: (d: Doc) => void };
const abre = (o: O, fn: (f: Pessoa) => Promise<void>) => pessoa((d) => {
  d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = [DEZ, JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [ganho(1, DEZ, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }), ganho(2, JAN, "Salário", 3000, 5, "Pendente", { tipo: "Fixo" })];
  d.recurring = [conta(11, "Luz", 200, 10, DESDE), conta(12, "Internet", 100, 20, DESDE)];
  d.recurringPaid = [11, 12].filter((x) => !(o.abertas ?? [12]).includes(x)).map((recurringId) => ({ recurringId, month: DEZ, pago: true, paidAt: "2026-12-20T12:00:00Z" })) as never;
  d.bills = [gasto(42, DEZ, "Mercado", 1900, 10)];
  d.settings.cartao = { id: "nu", nome: "Nubank", fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" } as never;
  d.seq = { ...d.seq, income: 80, bill: 80, recurring: 80, action: 80 };
  o.mexe?.(d);
}, "2026-12-31", async (f) => { await f.dia(o.dia ?? "2027-01-02", 12); await fn(f); });

const acao = (tipo: string, descricao: string, x: Record<string, unknown> = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x });
/** quem lê escolheu a frase do app */
const frase = (comando: string) => ({ comando });
/** o que está pago, o que vai para a fatura e o dinheiro na conta */
const comoEsta = async (f: Pessoa) => {
  const d = await f.ler();
  return {
    pagas: d.recurringPaid.filter((p) => p.pago && !(p.month === DEZ && p.paidAt?.startsWith("2026-12-20"))).map((p) => `${d.recurring.find((r) => r.id === p.recurringId)!.conta} ${p.month.slice(5)}`).sort(),
    gastos: d.bills.filter((b) => b.id !== 42).map((b) => `${b.conta} ${b.valor} ${b.month.slice(5)}${b.noCartao ? " cartão" : b.pago ? "" : " em aberto"}`).sort(),
    saldo: (await f.foto()).saldo,
  };
};
const ultima = async (f: Pessoa) => (await f.ler()).conversa.filter((m) => m.de === "banqueiro").at(-1)!;
const botoes = async (f: Pessoa) => ((await ultima(f)).cartoes?.botoes ?? []).map((b) => b.texto);
const tia = (saldo: number) => (d: Doc) => { d.dividas = [{ id: "t1", nome: "Tia", saldo, juros: 0, em: EM, comeco: 3000 }] as never; d.dividasPagas = []; };

describe("1. a internet de dezembro em aberto, paga em janeiro", () => {
  for (const [forma, fala, pagou, saldo] of [["pix", "paguei a internet", { pagas: ["Internet 01"], gastos: [] as string[] }, 800], ["cartão", "paguei a internet no cartão", { pagas: ["Internet 01"], gastos: ["Internet 100 01 cartão"] }, 900]] as const)
    for (const [quem, leu] of [["com quem lê", frase("era a de janeiro")], ["sem quem lê", null]] as const)
      it(`no ${forma}, a frase que o app ensina troca: uma internet só, na mesma forma (${quem})`, () => abre({}, async (f) => {
        const r = await f.diz(fala); assert.match(r, /^Paga: Internet de dezembro 2026[^]*Se era a de janeiro, mande era a de janeiro\./); assert.doesNotMatch(r, /de novo/);
        assert.deepEqual(await botoes(f), ["era a de janeiro"]);
        const antes = await comoEsta(f), t = await f.diz("era a de janeiro", leu);
        assert.match(t, /^Paga: Internet de janeiro 2027[^]*Troquei: a de dezembro voltou a ficar em aberto\./);
        assert.deepEqual(await comoEsta(f), { ...pagou, saldo });
        await f.diz("desfazer"); assert.deepEqual(await comoEsta(f), antes);
      }));
  it("a mesma frase de novo, ou \"paguei a internet de janeiro\" logo depois, pergunta: nunca paga a segunda calada", () => abre({}, async (f) => {
    await f.diz("paguei a internet"); const antes = await comoEsta(f);
    assert.equal(antes.saldo, 800);
    const r = await f.diz("paguei a internet de janeiro");
    assert.match(r, /Internet de dezembro já está paga\. Você pagou as duas, ou era só a de janeiro\?/); assert.deepEqual(await botoes(f), ["paguei as duas", "era a de janeiro"]);
    assert.deepEqual(await comoEsta(f), antes);
    await f.diz("paguei internet"); assert.deepEqual(await comoEsta(f), antes);
    await f.diz("paguei a internet de janeiro"); await f.diz("paguei as duas"); assert.deepEqual(await comoEsta(f), { pagas: ["Internet 01", "Internet 12"], gastos: [], saldo: 700 });
  }));
  it("duas diaristas, com a do dia 22 de dezembro em aberto", () => abre({ abertas: [], mexe: (d) => { d.recurring.push(conta(21, "Diarista", 150, 8, DESDE), conta(22, "Diarista", 150, 22, DESDE)); d.recurringPaid.push({ recurringId: 21, month: DEZ, pago: true, paidAt: "2026-12-20T12:00:00Z" } as never); } }, async (f) => {
    const era = (await comoEsta(f)).saldo; await f.diz("paguei a diarista"); assert.deepEqual((await comoEsta(f)).pagas, ["Diarista 12"]);
    await f.diz("era a de janeiro"); const d = await comoEsta(f); assert.deepEqual(d.pagas, ["Diarista 01"]); assert.equal(d.saldo, era - 150);
  }));
  it("a conta de uma vez só, prevista nos dois meses", () => abre({ abertas: [], mexe: (d) => { for (const [id, m] of [[70, DEZ], [71, JAN]] as const) d.bills.push(gasto(id, m, "IPTU", 300, 28, { tipo: "Fixa", pago: false, previsto: true } as never)); } }, async (f) => {
    await f.diz("paguei o iptu"); assert.deepEqual((await comoEsta(f)).gastos, ["IPTU 300 01 em aberto", "IPTU 300 12"]);
    await f.diz("era a de janeiro"); assert.deepEqual((await comoEsta(f)).gastos, ["IPTU 300 01", "IPTU 300 12 em aberto"]);
  }));
  it("a fatura", () => abre({ abertas: [], mexe: (d) => { d.settings.cartao = { nome: "Nubank", fechamento: 10, vencimento: 20 } as never; d.bills.push(gasto(71, "2026-11", "Geladeira", 300, 20, { noCartao: true }), gasto(72, DEZ, "Tênis", 260, 20, { noCartao: true })); } }, async (f) => {
    const r = await f.diz("paguei a fatura"); assert.match(r, /^Paga: Fatura Nubank de dezembro 2026[^]*mande era a de janeiro\./);
    const era = (await comoEsta(f)).saldo; assert.match(await f.diz("era a de janeiro"), /^Paga: Fatura Nubank[^]*Troquei: a de dezembro voltou/); assert.equal((await comoEsta(f)).saldo, era! + 300 - 260);
  }));
  it("depois da troca, \"foi no cartão\" leva a de janeiro para a fatura, e a de dezembro continua em aberto", () => abre({}, async (f) => {
    await f.diz("paguei a internet"); await f.diz("era a de janeiro"); await f.diz("foi no cartão");
    assert.deepEqual(await comoEsta(f), { pagas: ["Internet 01"], gastos: ["Internet 100 01 cartão"], saldo: 900 });
  }));
});

describe("2. corrigir o pagamento de uma dívida diz quanto falta", () => {
  it("a dívida quitada que reabre", () => abre({ mexe: tia(200), dia: "2027-01-05" }, async (f) => {
    assert.match(await f.diz("paguei 200 da tia"), /Quitada!/);
    assert.equal(primeira(await f.diz("não, foram 150")), "Corrigi: você pagou R$ 150,00 da Tia, e não R$ 200,00. A dívida voltou: faltam R$ 50,00.");
    assert.equal((await f.ler()).dividas![0].saldo, 50);
  }));
  it("a que continua", () => abre({ mexe: tia(2000), dia: "2027-01-05" }, async (f) => {
    await f.diz("paguei 500 da tia"); assert.equal(primeira(await f.diz("não, foram 450")), "Corrigi: você pagou R$ 450,00 da Tia, e não R$ 500,00. Faltam R$ 1.550,00.");
  }));
  it("a parcela, que é uma conta do mês", () => abre({ dia: "2027-01-19", mexe: (d) => { d.recurring.push(conta(51, "Empréstimo", 500, 20, { inicio: "2027-01-01" })); d.dividas = [{ id: "e1", nome: "Empréstimo", saldo: 3000, juros: 0, em: EM, comeco: 7000, parcela: 500, conta: 51, nasContas: true }] as never; d.dividasPagas = []; } }, async (f) => {
    await f.diz("paguei a parcela do empréstimo"); const r = await f.diz("não, foram 450"), falta = (await f.ler()).dividas![0].saldo;
    assert.equal(falta, 2550); assert.match(r, /Da dívida, faltam R\$ 2\.550,00\./);
  }));
});
const primeira = (r: string) => r.split("\n")[0];

it("3. \"foi no pix\", depois de pagar a tia, não parece um segundo pagamento", () => abre({ mexe: tia(2000), dia: "2027-01-05" }, async (f) => {
  await f.diz("paguei 500 da tia"); const r = await f.diz("foi no pix");
  assert.equal(primeira(r), "Certo, os R$ 500,00 da Tia foram no Pix. Continuam faltando R$ 1.500,00."); assert.doesNotMatch(r, /Anotado/);
  assert.equal((await ultima(f)).recibos, undefined); assert.deepEqual((await comoEsta(f)).gastos, ["Dívida: Tia 500 01"]);
}));

it("4. a internet paga no cartão que foi no Pix, e o contrário: diz o que mudou", () => abre({ abertas: [], dia: "2027-01-05" }, async (f) => {
  await f.diz("paguei a internet no cartão");
  assert.equal(primeira(await f.diz("foi no pix")), "Certo, a Internet foi no Pix: R$ 100,00 saíram da conta, e não vão mais para a fatura.");
  assert.deepEqual(await comoEsta(f), { pagas: ["Internet 01"], gastos: [], saldo: 700 });
  assert.equal(primeira(await f.diz("foi no cartão")), "Certo, a Internet foi no cartão: R$ 100,00 voltaram para a conta, e vão para a fatura.");
  assert.deepEqual(await comoEsta(f), { pagas: ["Internet 01"], gastos: ["Internet 100 01 cartão"], saldo: 800 });
}));

it("5. desfazer o \"foi no cartão\" fala só do que voltou, e não dos 500 que continuam anotados", () => abre({}, async (f) => {
  await f.diz("recebi 500 da ana e gastei 32 na padaria"); await f.diz("foi no cartão"); const r = await f.diz("desfazer");
  assert.match(r, /Voltou o de antes: R\$ 32,00 · Padaria/); assert.doesNotMatch(r, /500/); assert.equal((await comoEsta(f)).saldo, 1368);
}));

describe("a lista com uma conta já paga no meio, de quem não tem nada cadastrado", () => {
  const semContas = (d: Doc) => { d.recurring = []; d.recurringPaid = []; };
  const fixa = (nome: string, valor: number, dia: number) => acao("conta_fixa", nome, { valor, dia }), paga = acao("pagar_conta", "Luz", { valor: 180 });
  const lista = (total?: string) => `aluguel 900 dia 5\nluz 180 dia 10 paga\nescola 450 dia 12${total ? `\ntotal ${total}` : ""}`;
  it("6. o total não soma a luz duas vezes", () => abre({ mexe: semContas }, async (f) => {
    const leu = { acoes: [fixa("Aluguel", 900, 5), fixa("Luz", 180, 10), paga, fixa("Escola", 450, 12)] };
    assert.doesNotMatch(await f.diz(lista("1530"), { acoes: [...leu.acoes, acao("gasto", "Total", { valor: 1530 })] }), /de total/);
  }));
  it("6. o total que não bate continua avisando, com a soma certa", () => abre({ mexe: semContas }, async (f) => {
    assert.match(await f.diz(lista("1630"), { acoes: [fixa("Aluguel", 900, 5), fixa("Luz", 180, 10), paga, fixa("Escola", 450, 12), acao("gasto", "Total", { valor: 1630 })] }), /Você escreveu R\$ 1\.630,00 de total, e a soma do que eu li deu R\$ 1\.530,00/);
  }));
  it("7. diz que a luz entrou só como paga, e a frase ensinada põe ela todo mês, sem cobrar janeiro de novo", async () => {
    for (const leu of [null, { acoes: [acao("conta_fixa", "Luz", { valor: 180, dia: 10, data: "2027-02-01" })] }]) await abre({ mexe: semContas }, async (f) => {
      const r = await f.diz(lista(), { acoes: [fixa("Aluguel", 900, 5), paga, fixa("Escola", 450, 12)] });
      const ensinada = r.match(/A Luz entrou só como paga\. Para contar todo mês, mande (.+)\./)?.[1]; assert.equal(ensinada, "luz 180 todo dia 10 a partir de fevereiro", r);
      const livre = (await f.foto()).livre; await f.diz(ensinada!, leu);
      const d = await f.ler(), luz = d.recurring.find((x) => x.conta === "Luz")!; assert.deepEqual([luz.valor, luz.dia], [180, 10]); assert.equal((await f.foto()).livre, livre);
      assert.match(await f.diz("o que tenho para pagar em fevereiro?"), /Luz: R\$ 180,00/);
    });
  });
  it("7. com as contas separadas por vírgula, o dia ensinado é o da luz", () => abre({ mexe: semContas }, async (f) => {
    assert.match(await f.diz("minhas contas: aluguel 900 dia 5, luz 180 dia 10 paga, escola 450 dia 12"), /mande luz 180 todo dia 10/);
  }));
  it("7. quem já tem a luz cadastrada, e o gasto comum no meio das contas, não recebem a frase", async () => {
    await abre({}, async (f) => assert.doesNotMatch(await f.diz(lista()), /só como paga/));
    await abre({ mexe: semContas }, async (f) => assert.doesNotMatch(await f.diz("aluguel 900 dia 5\nescola 450 dia 12\ngastei 32 na padaria"), /só como paga/));
  });
});

it("8. o cartão da conversa diz o mês quando a conta não é a deste", async () => {
  const como = async (fala: string, o: O = {}) => { let c: string | undefined; await abre(o, async (f) => { await f.diz(fala, null, "app"); c = (await ultima(f)).recibos?.[0].como; }); return c; };
  assert.equal(await como("paguei a internet no cartão"), "de dezembro 2026 · no cartão");
  assert.equal(await como("paguei a internet de dezembro"), "de dezembro 2026");
  assert.equal(await como("paguei a internet"), "de dezembro 2026");
  assert.equal(await como("paguei a internet no cartão", { abertas: [] }), "no cartão");
  assert.equal(await como("paguei a internet", { abertas: [] }), undefined);
});
