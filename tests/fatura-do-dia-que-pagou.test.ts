// "Paguei a luz ontem" e, hoje, "foi no cartão" (o CEO, no pedido 348): a compra é de ontem, e a fatura de ontem já fechou. O app punha a
// compra com a data de hoje, e ela caía na fatura do mês seguinte. O certo é o mesmo de dizer tudo numa frase só. Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, gasto, limpo, pessoa, type Doc } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12";
const ini = (d: Doc) => {
  d.comecoFeito = "2026-12-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = [DEZ, "2027-01"].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [DEZ, "2027-01"].map((m, i) => ganho(i + 1, m, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Luz", 200, 22, { inicio: "2026-12-01" })];
  d.bills = [gasto(50, DEZ, "IPVA", 300, 23, { tipo: "Fixa", pago: false, previsto: true })];
  // fecha dia 20 e vence dia 27: a compra de 19/12 é da fatura de dezembro; a de 20/12 em diante, da de janeiro
  d.settings.cartao = { nome: "Cartão", fechamento: 20, vencimento: 27, limite: null, desde: "2026-10-01" } as never;
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};
const compra = (d: Doc) => d.bills.filter((b) => b.noCartao).map((b) => `${b.conta} ${b.valor} ${b.month}-${String(b.dia).padStart(2, "0")}`);

test("a conta paga ontem e depois 'foi no cartão' entra na fatura de ontem, igual a dizer tudo numa frase", async () => {
  for (const [hoje, duas, uma, dia] of [
    ["2026-12-20", ["paguei a luz ontem", "foi no cartão"], "paguei a luz no cartão ontem", "Luz 200 2026-12-19"],
    ["2026-12-21", ["paguei o ipva dia 18", "foi no crédito"], "paguei o ipva no crédito dia 18", "IPVA 300 2026-12-18"],
  ] as const) {
    let livre = 0;
    await pessoa(ini, hoje, async (f) => { await f.diz(uma); assert.deepEqual(compra(await f.ler()), [dia], uma); livre = (await f.foto()).livre; });
    await pessoa(ini, hoje, async (f) => {
      const antes = JSON.stringify((await f.ler()).recurringPaid);
      for (const x of duas) await f.diz(x);
      assert.deepEqual(compra(await f.ler()), [dia], duas.join(" > "));
      assert.equal((await f.foto()).livre, livre, "o livre é o mesmo da frase só");
      await f.diz("desfazer"); await f.diz("desfazer");
      const d = await f.ler(); assert.deepEqual(compra(d), []); assert.deepEqual(d.recurringPaid.filter((p) => p.pago), JSON.parse(antes).filter((p: { pago: boolean }) => p.pago));
    });
  }
});

test("sem dia dito, a compra é de hoje; e a conta aberta na tela mostra o valor dela, e não R$ 0,00", async () => {
  await pessoa(ini, "2026-12-20", async (f) => {
    await f.diz("paguei a luz"); await f.diz("foi no cartão");
    assert.deepEqual(compra(await f.ler()), ["Luz 200 2026-12-20"]);
    const tela = limpo(await f.mes());
    assert.match(tela, /Tipo ?Conta fixa todo mês ?Valor ?R\$ 200,00/, tela.slice(0, 200)); assert.doesNotMatch(tela, /Tipo ?Conta fixa todo mês ?Valor ?R\$ 0,00/);
  });
});
