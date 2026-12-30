// O salário contado duas vezes no saldo (Lucas, 30/12, item D): ela manda o saldo já com o salário, e só depois diz que ele caiu. É o
// espelho da conta paga antes do saldo (jaNoSaldo.ts, tiraDoSaldo.ts): não soma de novo, a resposta conta, e "põe no saldo" volta.
// Em dezembro sobram 60 na conta: 3.000 − 300 − 2.640. O salário de janeiro, 3.000, é no dia 5. Contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, pessoa, toque, type Pessoa } from "./pendente-base";

const so = (mais: Parameters<typeof base>[0] = {}) => base({ tudo: true, semComissao: true, mercado: 2640, ...mais });
const NAO = /Não somei o salário ao saldo de R\$ 3\.060,00: o dinheiro já estava nele/;
const saldo = async (f: Pessoa) => (await f.foto()).saldo;
const em = (dia: string, fn: (f: Pessoa) => Promise<void>, mais = {}) => pessoa(so(mais), "2026-12-31", async (f) => { await f.dia(dia); await fn(f); });

describe("o saldo já veio com o salário", () => {
  it("\"saldo 3060\" e depois \"recebi o salário\": continua 3.060, e o livre é o mesmo dos dois jeitos", async () => {
    for (const antes of [false, true]) await pessoa(so(), "2026-12-31", async (f) => {
      if (antes) await f.diz("saldo 60"); // com uma conferência de antes, ou sendo a primeira
      await f.dia("2027-01-05"); const s = await f.diz("saldo 3060"); assert.match(s, /do salário, que aqui ainda não caiu\. Já caiu\?/, s); assert.doesNotMatch(s, /lançar diferença/, s);
      const r = await f.diz("recebi o salário"); assert.match(r, NAO, r); assert.match(r, /põe no saldo/);
      const x = await f.foto(); assert.deepEqual([x.livre, x.saldo, x.porDia], [2700, 3060, 89.03], String(antes)); // 3.060 − 300 = 2.760 em 31 dias
      await f.dia("2027-01-09"); assert.match(await f.diz("saldo 3060"), /Bateu/);
    });
  });
  it("e pelo toque da Agenda e pelo formulário do ganho", async () => {
    const acoes = await import("../src/app/actions");
    for (const como of ["agenda", "form"] as const) await em("2027-01-05", async (f) => {
      await f.diz("saldo 3060");
      if (como === "agenda") { const campos = toque(await f.agenda(), /Salário como recebido/i); assert.ok(campos); await acoes.receiveIncomeAction(campos!); }
      else { const i = (await f.ler()).incomes.find((x) => x.month === "2027-01")!, campos = new FormData(); for (const [k, v] of Object.entries({ id: i.id, month: "2027-01", descricao: "Salário", tipo: "Fixo", ganhoManual: "3000", status: "Recebido", dia: "5" })) campos.set(k, String(v)); await acoes.saveIncomeAction(campos); }
      assert.equal(await saldo(f), 3060, como);
    });
  });
  it("e com o dia dito, de antes do saldo", async () => {
    await em("2027-01-08", async (f) => {
      await f.diz("saldo 3060"); await f.diz("recebi o salário dia 5"); assert.equal(await saldo(f), 3060);
    });
  });
  it("\"põe no saldo\" soma, uma vez só, e o \"desfazer\" volta", async () => {
    await em("2027-01-05", async (f) => {
      await f.diz("saldo 3060"); await f.diz("recebi o salário");
      const r = await f.diz("põe no saldo"); assert.match(r, /Somei o salário ao saldo de R\$ 3\.060,00/, r); assert.equal(await saldo(f), 6060);
      assert.match(await f.diz("põe o salário no saldo"), /já somou/); assert.equal(await saldo(f), 6060);
      await f.diz("desfazer"); assert.equal(await saldo(f), 3060);
      await f.diz("desfazer"); const x = await f.foto(); assert.deepEqual([x.saldo, x.livre], [3060, 2700]);
      assert.equal((await f.ler()).incomes.find((i) => i.month === "2027-01")!.status, "Pendente");
      await f.diz("recebi o salário"); assert.equal(await saldo(f), 3060);
    });
  });
  it("depois de marcar, a diferença não é mais lançada como ganho", async () => {
    await em("2027-01-05", async (f) => {
      await f.diz("saldo 3060"); await f.diz("recebi o salário"); const r = await f.diz("lançar diferença");
      assert.match(r, /já é o dinheiro do salário/, r); assert.equal((await f.foto()).ganhos, 3000);
    });
  });
  it("em cada virada: a comissão de dezembro que já estava no saldo entra em janeiro sem somar de novo", async () => {
    for (const dia of ["2027-01-01", "2027-01-08", "2027-01-31", "2027-02-01", "2027-03-01"]) await pessoa(base(), "2026-12-31", async (f) => {
      await f.dia(dia); const de = await saldo(f); await f.diz(`saldo ${de + 800}`);
      const r = await f.diz("a comissão caiu"); assert.match(r, /Não somei a comissão/, `${dia}: ${r}`); assert.equal(await saldo(f), de + 800, dia); assert.equal(await f.livre("2026-12"), 100, dia);
      await f.diz("desfazer"); assert.equal(await f.livre("2026-12"), 900, dia); assert.equal(await saldo(f), de + 800, dia);
    });
  });
});

describe("o dinheiro que caiu depois do saldo continua somando", () => {
  it("saldo antes do dia dele, no mesmo dia sem o dinheiro, e com o dia dito", async () => {
    await em("2027-01-04", async (f) => { await f.diz("saldo 60"); await f.dia("2027-01-05"); const r = await f.diz("recebi o salário"); assert.doesNotMatch(r, /Não somei/, r); assert.equal(await saldo(f), 3060); });
    await em("2027-01-05", async (f) => { await f.diz("saldo 60"); const r = await f.diz("recebi o salário"); assert.doesNotMatch(r, /Não somei/, r); assert.equal(await saldo(f), 3060); });
    await em("2027-01-08", async (f) => { await f.diz("saldo 60"); await f.dia("2027-01-09"); await f.diz("recebi o salário dia 9"); assert.equal(await saldo(f), 3060); });
  });
  it("um ganho que não era esperado soma: \"recebi 500 de freela\"", async () => {
    await em("2027-01-08", async (f) => { await f.diz("recebi o salário"); await f.diz("saldo 3060"); await f.diz("recebi 500 de freela"); assert.equal(await saldo(f), 3560); });
  });
  it("quem marca antes de mandar o saldo não vê diferença nenhuma", async () => {
    await em("2027-01-05", async (f) => { const r = await f.diz("recebi o salário"); assert.doesNotMatch(r, /Não somei/); const s = await f.diz("saldo 3060"); assert.match(s, /Bateu/, s); assert.equal(await saldo(f), 3060); assert.equal((await f.foto()).porDia, 89.03); });
  });
  it("sem saldo nenhum mandado, \"põe no saldo\" não inventa nada", async () => {
    await em("2027-01-05", async (f) => { const antes = JSON.stringify((await f.ler()).incomes); await f.diz("põe no saldo"); const d = await f.ler(); assert.equal(JSON.stringify(d.incomes), antes); assert.equal(d.saldos.length, 0); });
  });
});

it("os dois juntos: o saldo que já veio com o salário e já sem o aluguel", async () => {
  // 60 + 3.000 − 200 (a luz, paga no dia 8) = 2.860
  await em("2027-01-04", async (f) => {
    await f.diz("saldo 60"); await f.dia("2027-01-12");
    await f.diz("saldo 2860"); await f.diz("recebi o salário"); await f.diz("paguei a luz dia 8");
    assert.equal(await saldo(f), 2860); await f.dia("2027-01-13"); assert.match(await f.diz("saldo 2860"), /Bateu/);
  });
});
