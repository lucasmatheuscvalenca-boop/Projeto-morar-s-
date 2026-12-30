// A passagem começa em dezembro de 2026 (30/12): o que ficou sem marcar de agosto a novembro já tinha saído da frente da pessoa pela regra
// antiga, e não volta em lugar nenhum. Quem nunca marcou nada não acorda com "Luz de agosto… mais 8 contas".
// Salário de 3.000 no dia 5, luz de 200 no dia 10, internet de 100 no dia 20 e mercado de 2.600 por mês. Em outubro, uma reforma de 800.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, gasto, limpo, pessoa, trecho, type Doc } from "./pendente-base";

const MESES = ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"], ANTES = /de (?:agosto|setembro|outubro|novembro)/i;
const agosto = (marca: boolean) => (d: Doc) => {
  base({ semComissao: true })(d); d.settings.comecoEm = d.comecoFeito = "2026-08-01T12:00:00Z";
  d.months = MESES.map((key) => ({ key, guardado: 0 }));
  d.incomes = MESES.flatMap((m, i) => [ganho(i + 1, m, "Salário", 3000, 5, marca ? "Recebido" : "Pendente", { tipo: "Fixo" }), ganho(20 + i, m, "Saldo do mês anterior", 0, null, "Pendente", { tipo: "Saldo anterior", auto: true, ganhoManual: null })]);
  d.incomes.push(ganho(9, "2026-10", "Reforma", 800, 22, "Pendente"));
  d.recurring = [conta(11, "Luz", 200, 10, { inicio: "2026-08-01" }), conta(12, "Internet", 100, 20, { inicio: "2026-08-01" })];
  // quem marca, marca só a luz: a internet fica em aberto todo mês
  d.recurringPaid = marca ? MESES.map((month) => ({ recurringId: 11, month, pago: true, paidAt: `${month}-10T12:00:00Z` })) : [];
  d.bills = MESES.map((m, i) => gasto(40 + i, m, "Mercado", 2600, 10));
};
const FALTA = "o que falta pagar?", RECEBER = "o que falta receber?", HOJE = "quanto posso gastar hoje?";
const pede = (html: string) => limpo(trecho(html, "Pede atenção", "</section>"));

describe("quem nunca marcou nada desde agosto", () => {
  it("em 30/12: os números, a lista, a Agenda e o ícone são os de antes da mudança", async () => {
    await pessoa(agosto(false), "2026-12-30", async (f) => {
      // 3.000 + 800 da reforma (pelo "Saldo do mês anterior", que vale até dezembro) − 300 − 2.600 = 900, em 2 dias
      const x = await f.foto(); assert.deepEqual([x.livre, x.ganhos, x.contas, x.porDia, x.icone], [900, 3800, 2900, 450, 2]);
      assert.match(await f.diz(FALTA), /Contas em aberto · Dezembro 2026\s+Luz: R\$ 200,00 · vencida\s+Internet: R\$ 100,00 · vencida\s+Total R\$ 300,00\s+Quando pagar, mande "paguei" e o nome da conta\.$/);
      const agenda = limpo(await f.agenda()); assert.match(agenda, /Vencidas R\$ 300,00 Luz venceu qui, 10 de dez\. − R\$ 200,00 Internet venceu dom, 20 de dez\. − R\$ 100,00 ‹/);
      for (const t of [agenda, limpo(await f.mes()), await f.quadro(), await f.diz(RECEBER), await f.diz(HOJE), await f.diz("resumo")]) assert.doesNotMatch(t, ANTES);
    });
  });
  it("em 2/1 aparecem só as de dezembro, e em 9/1 e em fevereiro também", async () => {
    for (const dia of ["2027-01-02", "2027-01-09", "2027-02-02"]) await pessoa(agosto(false), "2026-12-30", async (f) => {
      await f.dia(dia); const lista = await f.diz(FALTA);
      assert.match(lista, /De dezembro, em aberto\s+Luz: R\$ 200,00 · venceu 10\/12\s+Internet: R\$ 100,00 · venceu 20\/12/, `${dia}: ${lista}`);
      for (const t of [lista, limpo(await f.agenda()), pede(await f.mes()), await f.quadro(), await f.diz(RECEBER), await f.diz(HOJE)]) assert.doesNotMatch(t, ANTES, dia);
      if (dia === "2027-01-02") assert.equal((await f.foto()).icone, 2);
    });
  });
  it("a mensagem da virada fala só do que é de dezembro", async () => {
    const { rodarIniciativa } = await import("../src/lib/rodarIniciativa");
    await pessoa(agosto(false), "2026-12-30", async (f) => {
      await f.dia("2027-01-01", 11); const r = await rodarIniciativa({ hoje: "2027-01-01", hora: 11, agora: new Date() });
      assert.match(r!.texto.replace(/\u00a0/g, " "), /^Dezembro acabou e você não me disse se pagou \*a luz\* \(R\$ 200,00\) e \*a internet\* \(R\$ 100,00\) nem se recebeu \*o salário\* \(R\$ 3\.000,00\)\./); assert.doesNotMatch(r!.texto, ANTES);
      // "já paguei todas" são as duas de dezembro
      await f.diz("já paguei todas"); assert.deepEqual([...new Set((await f.ler()).recurringPaid.map((p) => p.month))], ["2026-12"]);
    });
    // e em 1/12 não há mensagem de novembro: ele já tinha saído da frente
    await pessoa((d) => { agosto(false)(d); d.months.pop(); d.incomes = d.incomes.filter((i) => i.month < "2026-12"); d.bills.pop(); }, "2026-11-30", async (f) => {
      await f.dia("2026-12-01", 11); assert.equal(await rodarIniciativa({ hoje: "2026-12-01", hora: 11, agora: new Date() }), null);
    });
  });
});

it("quem marca, com a internet em aberto desde agosto: em janeiro, só a de dezembro sai do que dá por dia", async () => {
  // na conta: 3.000 − 200 − 2.730 = 70 por mês, 350 em cinco; menos a internet de dezembro (100): 250 em três dias, até 4/1
  await pessoa((d) => { agosto(true)(d); for (const b of d.bills) b.valor = 2730; }, "2026-12-30", async (f) => {
    await f.dia("2027-01-02"); assert.equal((await f.foto()).porDia, 83.33);
  });
});

describe("dizer o que caiu ou o que pagou não mexe em agosto a novembro", () => {
  it("\"recebi o salário\" e \"paguei a luz\", em janeiro: o de dezembro ou o deste mês", async () => {
    await pessoa(agosto(false), "2026-12-30", async (f) => {
      await f.dia("2027-01-05"); await f.diz("recebi o salário"); await f.diz("paguei a luz"); const d = await f.ler();
      assert.deepEqual(d.incomes.filter((i) => i.status !== "Pendente" && !i.auto).map((i) => i.month), ["2027-01"]);
      assert.ok(d.recurringPaid.every((p) => p.month >= "2026-12"));
    });
    // quem marca quase tudo, e deixou desde agosto o salário e a internet: em 1/1 são os de dezembro, e não os de agosto
    await pessoa((d) => { agosto(true)(d); for (const i of d.incomes) if (i.descricao === "Salário") i.status = "Pendente"; for (const [k, m] of MESES.entries()) d.incomes.push(ganho(30 + k, m, "Pensão", 500, 3, "Recebido", { tipo: "Fixo" })); }, "2026-12-30", async (f) => {
      await f.dia("2027-01-01"); await f.diz("recebi o salário"); await f.diz("paguei a internet"); const d = await f.ler();
      assert.deepEqual(d.incomes.filter((i) => i.descricao === "Salário" && i.status === "Recebido").map((i) => i.month), ["2026-12"]);
      assert.deepEqual(d.recurringPaid.filter((p) => p.recurringId === 12 && p.pago).map((p) => p.month), ["2026-12"]);
    });
  });
  it("a reforma de outubro, marcada pela tela em janeiro: fica em outubro, e janeiro não ganha 800", async () => {
    const acoes = await import("../src/app/actions");
    await pessoa(agosto(false), "2026-12-30", async (f) => {
      await f.dia("2027-01-02"); const antes = await f.livre("2027-01"), campos = new FormData(); campos.set("id", "9"); await acoes.receiveIncomeAction(campos);
      const i = (await f.ler()).incomes.find((x) => x.id === 9)!; assert.deepEqual([i.month, i.status], ["2026-10", "Recebido"]); assert.equal(await f.livre("2027-01"), antes);
    });
  });
});

describe("cada lugar que olha os meses de antes para em dezembro", () => {
  // um valor só de cada mês, para a diferença do saldo dizer de qual conta (ou de qual dinheiro) se fala
  const so = (d: Doc) => { agosto(false)(d); d.bills.push(...[["2026-10", "Seguro de outubro", 77], ["2026-12", "Dentista", 55]].map(([m, nome, v], k) => gasto(50 + k, m as string, nome as string, v as number, 15, { tipo: "Fixa", pago: false }))); d.incomes.push(ganho(8, "2026-12", "Freela", 640, 18, "Pendente")); };
  const saldos = (mes: string, depois: number) => async (f: import("./pendente-base").Pessoa) => { await f.diz("saldo 2000"); await f.dia(`${mes}-02`); return f.diz(`saldo ${2000 + depois}`); };
  it("faltou no saldo: a pergunta \"já pagou?\" é da conta de dezembro, em janeiro e em fevereiro, e nunca da de outubro", async () => {
    for (const mes of ["2027-01", "2027-02"]) {
      await pessoa(so, "2026-12-30", async (f) => { const r = await saldos(mes, -55)(f); assert.match(r, /entista/, `${mes}: ${r}`); });
      await pessoa(so, "2026-12-30", async (f) => { const r = await saldos(mes, -77)(f); assert.doesNotMatch(r, /eguro/, `${mes}: ${r}`); assert.equal((await f.ler()).saldos.at(-1)!.pergunta, undefined); });
    }
  });
  it("sobrou no saldo: a pergunta \"já caiu?\" é do freela de dezembro, e nunca da reforma de outubro", async () => {
    for (const mes of ["2027-01", "2027-02"]) {
      await pessoa(so, "2026-12-30", async (f) => { const r = await saldos(mes, 640)(f); assert.match(r, /[Ff]reela/, `${mes}: ${r}`); });
      await pessoa(so, "2026-12-30", async (f) => { const r = await saldos(mes, 800)(f); assert.doesNotMatch(r, /[Rr]eforma/, `${mes}: ${r}`); });
    }
  });
  it("\"não paguei a luz de outubro\" não vira conta de agora; a de dezembro, sim", async () => {
    for (const [mes, guarda] of [["outubro", undefined], ["dezembro", { "rec:11:2026-12": "" }]] as const) await pessoa(agosto(false), "2026-12-30", async (f) => {
      await f.dia("2027-01-02"); await f.diz(`não paguei a luz de ${mes}`); assert.deepEqual((await f.ler()).aindaDevo, guarda, mes);
    });
  });
  it("\"vou pagar a luz de outubro dia 10\" também não; a de dezembro, sim", async () => {
    for (const [mes, guarda] of [["outubro", undefined], ["dezembro", { "rec:11:2026-12": "2027-01-10" }]] as const) await pessoa(agosto(false), "2026-12-30", async (f) => {
      await f.dia("2027-01-02"); await f.diz(`vou pagar a luz de ${mes} dia 10`); assert.deepEqual((await f.ler()).aindaDevo, guarda, mes);
    });
  });
});
