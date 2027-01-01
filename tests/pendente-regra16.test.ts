// A conta de um mês que passou e ficou em aberto: quando ela sai do que dá por dia (30/12, uma linha da tabela por teste). Na lista, na
// Agenda e na pergunta ela aparece sempre. O salário é 3.000 no dia 5, a luz 200 no dia 10 e a internet 100 no dia 20. Contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, gasto, limpo, pessoa, type Doc, type Pessoa } from "./pendente-base";

const HOJE = "quanto posso gastar hoje?", LISTA = "o que falta pagar?", TENIS = "posso comprar um tênis de 300?";
const TIROU = /Tirei também|Já contando/, FICOU = /Este valor ainda não desconta/;
const porDia = async (f: Pessoa) => (await f.foto()).porDia;
/** O salário de janeiro caiu no dia 5, e ela marcou. */
const comSalario = async (f: Pessoa) => { await f.dia("2027-01-05"); await f.diz("recebi o salário"); };
/** Ela não marcou a luz nem a internet de dezembro. Com o mercado de 2.500, o anotado diz que sobram 500: 200, se as duas não foram pagas. */
const nuncaMarca = (mercado = 2500) => base({ nunca: true, semComissao: true, mercado });
const naLista = async (f: Pessoa, nome: string) => {
  assert.match(await f.diz(LISTA), new RegExp(`De dezembro, em aberto[\\s\\S]*${nome}`)); assert.match(limpo(await f.agenda()), new RegExp(`${nome} de dezembro`)); assert.match(await f.quadro(), new RegExp(`De dezembro, ainda em aberto aqui: [^.]*${nome}`));
};

describe("a conta em aberto do mês passado, no que dá por dia", () => {
  it("quem marcou alguma conta em dezembro: sai até ela dizer que pagou, com e sem saldo dito", async () => {
    // na conta, 200 (a luz foi paga). Menos a internet, 100: em 4 dias, 25. Em 8/1: 3.200 − 100 − 300 de janeiro = 2.800 em 28 dias
    for (const saldo of [false, true]) await pessoa(base({ semComissao: true }), "2026-12-31", async (f) => {
      if (saldo) await f.diz("saldo 200");
      await f.dia("2027-01-01"); assert.equal(await porDia(f), 25); assert.match(await f.diz(HOJE), /Tirei também a internet de dezembro \(R\$ 100,00\)/);
      await comSalario(f); await f.dia("2027-01-08"); assert.equal(await porDia(f), 100); await naLista(f, "Internet");
      const r = await f.diz(HOJE); assert.match(r, TIROU); assert.doesNotMatch(r, FICOU);
    });
  });
  it("quem não marca nenhuma e não disse o saldo: sai, porque o anotado ainda tem esse dinheiro", async () => {
    await pessoa(nuncaMarca(), "2026-12-31", async (f) => {
      await f.dia("2027-01-01"); assert.equal(await porDia(f), 50); // 500 − 300 = 200 em 4 dias
      assert.match(await f.diz(HOJE), /50,00[\s\S]*Tirei também a luz \(R\$ 200,00\) e a internet \(R\$ 100,00\), de dezembro/); await naLista(f, "Luz");
      // e não muda no dia 8: 500 + 3.000 − 300 − 300 de janeiro = 2.900, em 29 e em 28 dias
      await comSalario(f); await f.dia("2027-01-07"); assert.equal(await porDia(f), 100);
      await f.dia("2027-01-08"); assert.equal(await porDia(f), 103.57); assert.match(await f.diz(HOJE), TIROU);
      await f.diz("já paguei a luz e a internet de dezembro"); assert.equal(await porDia(f), 103.57); assert.doesNotMatch(await f.diz(HOJE), TIROU);
    });
  });
  it("quem não marca nenhuma e já disse o saldo: sai até o dia 7, e do dia 8 em diante só fica na lista", async () => {
    await pessoa(nuncaMarca(), "2026-12-31", async (f) => {
      await f.diz("saldo 500"); await f.dia("2027-01-01"); assert.equal(await porDia(f), 50); assert.match(await f.diz(HOJE), TIROU);
      await comSalario(f); await f.dia("2027-01-07"); assert.equal(await porDia(f), 100); assert.match(await f.diz(HOJE), TIROU);
      await f.dia("2027-01-08"); assert.equal(await porDia(f), 112.5); await naLista(f, "Internet"); // o livre: 2.700 em 24
      for (const t of [HOJE, "quanto posso gastar?", "posso gastar 50?", TENIS]) {
        const r = await f.diz(t); assert.doesNotMatch(r, TIROU, r);
        assert.match(r, /Este valor ainda não desconta a luz e a internet de dezembro \(R\$ 300,00\), que estão sem resposta\. Já pagou\? Mande paguei a luz e a internet de dezembro\./, r);
      }
      // o que a frase manda dizer funciona, e a frase passa a falar só da que ficou
      await f.diz("paguei a luz de dezembro"); const r = await f.diz(HOJE);
      assert.match(r, /Este valor ainda não desconta a internet de dezembro \(R\$ 100,00\), que está sem resposta\. Já pagou\? Mande paguei a internet de dezembro\./, r);
      await f.diz("paguei a internet de dezembro"); assert.doesNotMatch(await f.diz(HOJE), FICOU);
    });
  });
  it("a frase diz quais e quanto, e a que ela manda dizer marca todas as que a frase disse", async () => {
    const extra = (nomes: string[]) => (d: Doc) => { nuncaMarca()(d); nomes.forEach((n, i) => d.recurring.push(conta(13 + i, n, 50, 15))); };
    for (const [nomes, frase, manda, pagas] of [
      [[], "a luz e a internet de dezembro (R$ 300,00), que estão", "Já pagou? Mande paguei a luz e a internet de dezembro.", 2],
      [["Água"], "a luz, a água e a internet de dezembro (R$ 350,00), que estão", "Já pagou? Mande paguei a luz, a água e a internet de dezembro.", 3],
      // muitas: o total, e a primeira de exemplo
      [["Água", "Gás", "Netflix"], "5 contas de dezembro (R$ 450,00), que estão", "Já pagou? Mande, por exemplo: paguei a luz de dezembro.", 1],
      // com o nome repetido, a frase com todas não saberia qual
      [["Escola", "Escola"], "4 contas de dezembro (R$ 400,00), que estão", "Já pagou? Mande, por exemplo: paguei a luz de dezembro.", 1],
    ] as const) for (const claude of [null, { resposta: "Combinado." }]) await pessoa(extra([...nomes]), "2026-12-31", async (f) => {
      await f.diz("saldo 900"); await comSalario(f); await f.dia("2027-01-08"); const antes = await porDia(f), r = await f.diz(HOJE);
      assert.ok(r.includes(`Este valor ainda não desconta ${frase} sem resposta. ${manda}`), r);
      await f.diz(manda.match(/paguei .*(?=\.$)/)![0], manda.includes("exemplo") ? null : claude); assert.equal((await f.ler()).recurringPaid.filter((p) => p.pago && p.month === "2026-12").length, pagas, manda); assert.equal(await porDia(f), antes);
    });
  });
  it("o saldo dito antes do vencimento não diz nada da conta que ainda ia vencer", async () => {
    // 15/12, depois da luz (dia 10) e antes da internet (dia 20). Em 8/1: 500 + 3.000 − 100 − 300 = 3.100 em 28 = 110,71
    await pessoa(nuncaMarca(), "2026-12-15", async (f) => {
      await f.diz("saldo 500"); await f.dia("2027-01-01"); assert.equal(await porDia(f), 50);
      await comSalario(f); await f.dia("2027-01-08"); assert.equal(await porDia(f), 110.71);
      const r = await f.diz(HOJE); assert.match(r, /Tirei também a internet de dezembro \(R\$ 100,00\)/, r); assert.match(r, /Este valor ainda não desconta a luz de dezembro \(R\$ 200,00\), que está sem resposta/, r);
    });
  });
  it("em fevereiro e em março vale a mesma regra, e a de dezembro não some da lista", async () => {
    for (const [saldo, em] of [[false, { "2027-02-01": 0, "2027-03-01": 0 }], [true, { "2027-02-01": 25, "2027-03-01": 50 }]] as const) await pessoa(nuncaMarca(), "2026-12-31", async (f) => {
      // dois meses bem vividos (sobram 100 em cada). Sem saldo: 500 − 300 + 100 = 300. Com saldo dito em 31/12, só o que não é de dezembro sai
      if (saldo) await f.diz("saldo 0");
      await f.dia("2027-01-10"); await f.vive("2027-01"); await f.dia("2027-02-01"); assert.equal(await porDia(f), saldo ? em["2027-02-01"] : 75); await naLista(f, "Luz");
      await f.dia("2027-02-10"); await f.vive("2027-02"); await f.dia("2027-03-01"); assert.equal(await porDia(f), saldo ? em["2027-03-01"] : 87.1); await naLista(f, "Luz");
    });
  });
});

describe("ela disse que não pagou", () => {
  it("a única conta marcada: \"não paguei\" não aumenta o que dá por dia, e o desfazer volta", async () => {
    for (const saldo of [false, true]) await pessoa(base({ semComissao: true }), "2026-12-31", async (f) => {
      if (saldo) await f.diz("saldo 200");
      await f.dia("2027-01-01"); assert.equal(await porDia(f), 25);
      assert.match(await f.diz("não paguei a luz de dezembro"), /^Voltei Luz de dezembro para em aberto/);
      // sem o saldo do banco: 400 − 300 = 100 em 4 dias. Com ele (#350): os 200 são o que ela viu no banco, e a luz não volta para eles: 200 − 300 não dá nada por dia
      assert.equal(await porDia(f), saldo ? 0 : 25);
      assert.match(await f.diz(HOJE), /Tirei também a luz \(R\$ 200,00\) e a internet \(R\$ 100,00\), de dezembro/);
      await f.diz("desfazer"); assert.equal(await porDia(f), 25); assert.equal((await f.ler()).aindaDevo, undefined);
    });
  });
  it("com saldo dito, continua saindo depois do dia 7: pela conversa, e pelo toque de desmarcar", async () => {
    const acoes = await import("../src/app/actions"), { ops } = await import("../src/lib/repo");
    // o cinema de 90 foi no cartão, e está na fatura de dezembro; a TV de 200 é uma conta de uma vez só, no lugar da luz
    const comFatura = (d: Doc) => { base({ semComissao: true, tudo: true })(d); d.settings.cartao = { fechamento: 1, vencimento: 12, limite: null, desde: "2026-10-01" } as unknown as Doc["settings"]["cartao"]; d.recurringPaid = d.recurringPaid.filter((p) => p.month !== "2026-12"); d.bills.push(gasto(70, "2026-11", "Cinema", 90, 20, { noCartao: true, forma: "credito" as never })); ops.setFaturaPaga(d, "2026-12", true); };
    const avulsa = (d: Doc) => { base({ semComissao: true, tudo: true })(d); d.recurringPaid = d.recurringPaid.filter((p) => p.month !== "2026-12"); d.bills.push(gasto(70, "2026-12", "Conserto", 90, 12, { tipo: "Fixa" })); };
    const form = (x: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(x)) f.set(k, v); return f; };
    const editar = () => acoes.saveBillAction(form({ id: "70", conta: "Conserto", valor: "90", dia: "12", tipo: "Fixa" }));
    const casos: [string, (d: Doc) => void, RegExp, string, () => Promise<unknown>][] = [
      ["luz", base({ semComissao: true }), /^rec:11:2026-12$/, "não paguei a luz de dezembro", () => acoes.toggleRecurringAction(form({ id: "11", month: "2026-12", pago: "0" }))],
      ["fatura", comFatura, /^fatura:2026-12$/, "não paguei a fatura de dezembro", () => acoes.toggleFaturaAction(form({ month: "2026-12", pago: "0" }))],
      ["conserto", avulsa, /^bill:70$/, "não paguei o conserto de dezembro", () => acoes.toggleBillAction(form({ id: "70", pago: "0" }))],
      ["conserto, editado sem o \"pago\"", avulsa, /^bill:70$/, "não paguei o conserto de dezembro", editar],
    ];
    const { tirarDeAntes } = await import("../src/lib/contasAbertas"), { getComputed } = await import("../src/lib/repo");
    for (const [nome, ini, ref, frase, tocar] of casos) for (const pelaTela of [false, true]) await pessoa(ini, "2026-12-31", async (f) => {
      await f.diz("saldo 200"); await comSalario(f); await f.dia("2027-01-08"); const antes = await porDia(f);
      if (pelaTela) await tocar(); else assert.match(await f.diz(frase), /^Voltei/);
      const { c } = await getComputed("2027-01-08"), saem = tirarDeAntes(c, "2027-01-08").map((a) => a.ref);
      assert.ok(saem.some((r) => ref.test(r)), `${nome}, ${pelaTela ? "tela" : "conversa"}: ${saem}`); assert.ok((await porDia(f)) <= antes, `${nome}: ${antes} → ${await porDia(f)}`);
    });
  });
  it("quem não marca nenhuma tocou em \"Paguei\" sem querer e desmarcou: sai só essa, e a outra continua na lista", async () => {
    const acoes = await import("../src/app/actions");
    await pessoa(nuncaMarca(), "2026-12-31", async (f) => {
      await f.diz("saldo 500"); await comSalario(f); await f.dia("2027-01-08"); assert.equal(await porDia(f), 112.5);
      for (const pago of ["1", "0"]) { const t = new FormData(); t.set("id", "12"); t.set("month", "2026-12"); t.set("pago", pago); await acoes.toggleRecurringAction(t); }
      assert.equal(await porDia(f), 110.71); // 3.500 − 100 − 300 de janeiro = 3.100 em 28
      const r = await f.diz(HOJE); assert.match(r, /Tirei também a internet de dezembro/, r); assert.match(r, /Este valor ainda não desconta a luz de dezembro/, r);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.equal(await porDia(f), 112.5); assert.equal((await f.ler()).aindaDevo, undefined);
    });
  });
  it("e a conta deste mês, desmarcada, segue como sempre: só o mês que passou guarda a resposta", async () => {
    await pessoa(base({ tudo: true, semComissao: true }), "2026-12-28", async (f) => {
      await f.diz("não paguei a luz"); assert.equal((await f.ler()).aindaDevo, undefined);
    });
  });
});

describe("quem só marca o salário, e nunca disse o saldo", () => {
  it("1/1: 10,00 por dia, e o tênis de 300 não cabe na conta agora", async () => {
    // na conta, pelo anotado: 3.000 − 2.660 = 340, menos a luz e a internet = 40, em 4 dias
    await pessoa(nuncaMarca(2660), "2026-12-31", async (f) => {
      await f.dia("2027-01-01"); assert.equal(await porDia(f), 10); const r = await f.diz(HOJE); assert.match(r, /Para hoje dá R\$ 10,00[\s\S]*Tirei também a luz/, r);
      const t = await f.diz(TENIS); assert.match(t, /^Cabe no mês, mas não na conta agora[\s\S]*Tirei também a luz/, t);
      await f.dia("2027-01-02"); assert.equal(await porDia(f), 13.33); await f.dia("2027-01-04"); assert.equal(await porDia(f), 40);
    });
  });
});
