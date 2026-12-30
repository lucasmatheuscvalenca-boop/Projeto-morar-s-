// O mesmo fato dito ou contado duas vezes (revisor, 30/12): "recebi o salário" repetido, e a conta adiada para outro mês, que saía do
// mês dela e de novo no dia novo. A pessoa é a de pendente-base.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

/** o salário de dezembro sem marcar */
const semDezembro = (d: Doc) => { base({ tudo: true, semComissao: true })(d); d.incomes.find((i) => i.month === "2026-12")!.status = "Pendente"; };
const estado = async (f: Pessoa) => (await f.ler()).incomes.filter((i) => i.descricao === "Salário" && i.month >= "2026-12").map((i) => `${i.month} ${i.status}`);

describe("\"recebi o salário\", dito duas vezes", () => {
  it("a segunda não marca o de dezembro: diz que já está, e pergunta do outro", async () => {
    await pessoa(semDezembro, "2026-12-30", async (f) => {
      await f.dia("2027-01-05"); await f.diz("saldo 900"); await f.dia("2027-01-06");
      // 900 não é um saldo que já tem os 3.000: caiu depois, e soma
      const r = await f.diz("recebi o salário"); assert.doesNotMatch(r, /Não somei/, r); assert.equal((await f.foto()).saldo, 3900);
      const de = await f.foto(), r2 = await f.diz("recebi o salário");
      assert.match(r2, /Salário já está como recebido\.\s+O de dezembro também está sem marcar\. Já caiu\? Mande: recebi salário de dezembro\./, r2);
      assert.deepEqual(await f.foto(), de); assert.deepEqual(await estado(f), ["2026-12 Pendente", "2027-01 Recebido"]);
      await f.diz("recebi salário de dezembro"); assert.deepEqual(await estado(f), ["2026-12 Recebido", "2027-01 Recebido"]);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.deepEqual(await estado(f), ["2026-12 Pendente", "2027-01 Pendente"]); assert.equal((await f.foto()).saldo, 900);
    });
  });
  it("a comissão deste mês marcada agora, e dita de novo, também não marca a de dezembro", async () => {
    const duas = base({ mexe: (d) => { d.recurringPaid.push({ recurringId: 12, month: "2026-12", pago: true, paidAt: "2026-12-20T12:00:00Z" } as never); } });
    await pessoa(duas, "2026-12-30", async (f) => {
      await f.dia("2027-01-22"); await f.muda((d) => { d.incomes.push(ganho(50, "2027-01", "Comissão", 700, 22, "Pendente")); });
      await f.diz("recebi a comissão"); const uma = (await f.ler()).incomes.filter((i) => i.descricao === "Comissão" && i.status === "Recebido").length; assert.equal(uma, 1);
      await f.diz("recebi a comissão"); assert.equal((await f.ler()).incomes.filter((i) => i.descricao === "Comissão" && i.status === "Recebido").length, 1);
      // e noutro dia, sem dizer qual, é a que falta
      await f.dia("2027-01-25"); await f.diz("recebi a comissão"); assert.equal((await f.ler()).incomes.filter((i) => i.descricao === "Comissão" && i.status === "Recebido").length, 2);
    });
  });
});

describe("a conta adiada para outro mês sai uma vez só no \"posso comprar\"", () => {
  // 1.500 no dia 5 e 1.500 no dia 20; aluguel de 900 no dia 18, luz de 200 no dia 10 e internet de 100 no dia 20
  const duas = (d: Doc) => {
    base({ tudo: true, semComissao: true })(d); const ms = ["2026-10", "2026-11", "2026-12"];
    d.incomes = ms.flatMap((m, i) => [ganho(1 + i * 2, m, "Salário (dia 5)", 1500, 5, "Recebido", { tipo: "Fixo" }), ganho(2 + i * 2, m, "Salário (dia 20)", 1500, 20, "Recebido", { tipo: "Fixo" })]);
    d.recurring.push(conta(13, "Aluguel", 900, 18)); d.recurringPaid.push(...ms.map((month) => ({ recurringId: 13, month, pago: true }) as never)); for (const b of d.bills) b.valor = 1200;
  };
  const dias = async () => {
    const { getComputed } = await import("../src/lib/repo"), { contextoDoCoordenador } = await import("../src/lib/coordenadorConversa"), { livreEm } = await import("../src/lib/possoComprar"), { doc, ds, c } = await getComputed("2027-01-08");
    return Object.fromEntries(livreEm(contextoDoCoordenador(doc, ds, c, "2027-01-08")).map((x) => [x.data, x.livre]));
  };
  it("com e sem saldo: do dia novo em diante, o mesmo dinheiro de antes de adiar", async () => {
    for (const saldo of [true, false]) await pessoa(duas, "2026-12-31", async (f) => {
      await f.dia("2027-01-08"); await f.muda((d) => { for (const i of d.incomes) if (i.month === "2027-01" && i.dia === 5) i.status = "Recebido"; d.recurringPaid.push({ recurringId: 11, month: "2027-01", pago: true } as never); });
      if (saldo) await f.diz("saldo 1000");
      const antes = await dias(), compra = await f.diz("posso comprar um sofá de 300 à vista?");
      assert.match(await f.diz("vou pagar o aluguel só dia 10 de fevereiro"), /10\/02/);
      const depois = await dias(); assert.equal(depois["2027-02-20"], antes["2027-02-20"], JSON.stringify([saldo, antes, depois]));
      for (const [dia, v] of Object.entries(antes)) assert.ok(depois[dia] >= v - 0.005, `${dia}: ${JSON.stringify([antes, depois])}`);
      const agora = await f.diz("posso comprar um sofá de 300 à vista?"), quando = (t: string) => /20 de fevereiro|20\/02|20 de março|20\/03/.exec(t)?.[0]; assert.equal(quando(agora), quando(compra), agora);
      // e no que quem conversa lê: ela não está paga
      assert.doesNotMatch(await f.quadro(), /As contas deste mês já estão todas pagas/);
    });
  });
});
