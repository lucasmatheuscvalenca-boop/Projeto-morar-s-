// "paguei 500 da tia no cartão" anotava o gasto e a dívida ficava igual ("… da dívida da tia no cartão" descia a dívida, mas tirava do saldo).
// "paguei a luz no cartão" > "foram 190": "Anotei mais de uma coisa na última mensagem". Dívida e contas inventadas, com e sem o Claude.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, pessoa, type Doc } from "./pendente-base";

const acao = (tipo: string, descricao: string | null, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
const cartao = (nome: string, id?: string) => ({ ...(id ? { id } : {}), nome, fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" });
const DIA = "2026-12-12", EM = "2026-11-10T12:00:00.000Z";
const quem = (divida: object = {}, dois = false) => base({ nunca: true, semComissao: true, mexe: (d) => {
  d.settings.cartao = cartao("Nubank") as never; if (dois) d.settings.cartoes = [cartao("Inter", "inter")] as never;
  d.dividas = [{ id: "t1", nome: "Tia", saldo: 6120, juros: 0, em: EM, comeco: 7000, ...divida }] as never; d.dividasPagas = [] as never;
} });
const tem = (d: Doc) => ({ devo: (d.dividas ?? []).map((x) => x.saldo), pagas: (d.dividasPagas ?? []).length, gastos: d.bills.filter((b) => b.tipo !== "Fixa" && b.conta !== "Mercado").map((b) => `${b.conta} ${b.valor}${b.noCartao ? ` ${b.cartaoId ?? "cartão"}` : ""}${b.parcelas ? ` ${b.parcelas}x` : ""}`) });

describe("a dívida paga no cartão: desce, e o saldo fica", () => {
  for (const [x, gasto, leu] of [
    ["paguei 500 da tia no cartão", "Dívida: Tia 500 cartão", { acoes: [acao("gasto", "Tia", { valor: 500, no_cartao: true })] }],
    ["paguei 500 da tia no crédito", "Dívida: Tia 500 cartão", { acoes: [acao("pagar_conta", "Tia", { valor: 500, no_cartao: true })] }],
    ["paguei 500 reais da minha tia ontem no cartão", "Dívida: Tia 500 cartão", { acoes: [acao("gasto", "Minha tia", { valor: 500, no_cartao: true, data: "2026-12-11" })] }],
    ["paguei 500 da dívida da tia no cartão", "Dívida: Tia 500 cartão", { acoes: [], comando: "paguei 500 da dívida da tia no cartão" }],
    ["paguei 500 da tia no cartão em 2x", "Dívida: Tia 500 cartão 2x", { acoes: [acao("gasto", "Tia", { valor: 500, no_cartao: true, parcelas: 2 })] }],
  ] as const) for (const l of [null, leu]) it(`"${x}", ${l ? "com" : "sem"} o Claude`, () => pessoa(quem(), DIA, async (f) => {
    const era = tem(await f.ler()), { saldo } = await f.foto(), r = await f.diz(x, l);
    assert.deepEqual(tem(await f.ler()), { devo: [5620], pagas: 0, gastos: [...era.gastos, gasto] }, r); assert.equal((await f.foto()).saldo, saldo, r); assert.match(r, /no cartão[^\n]*\nFaltam R\$ 5\.620,00\./);
    await f.diz("desfazer"); assert.deepEqual(tem(await f.ler()), era);
  }));
  it("no cartão que ela disse; sem dizer, com dois, o app pergunta em qual", () => pessoa(quem({}, true), DIA, async (f) => {
    const era = tem(await f.ler()).gastos;
    const leu = { acoes: [acao("pagar_conta", "Tia", { valor: 500, no_cartao: true, cartao: "Inter" })] };
    for (const [x, l] of [["paguei 500 da tia no cartão inter", null], ["paguei 500 da tia no crédito do Inter", null], ["paguei 500 da tia no cartão inter", leu]] as const) { await f.diz(x, l); assert.deepEqual(tem(await f.ler()), { devo: [5620], pagas: 0, gastos: [...era, "Dívida: Tia 500 inter"] }, x); await f.diz("desfazer"); }
    assert.match(await f.diz("paguei 500 da tia no cartão"), /Foi em qual cartão\?/); await f.diz("inter"); assert.deepEqual(tem(await f.ler()), { devo: [5620], pagas: 0, gastos: [...era, "Dívida: Tia 500 inter"] });
  }));
  it("corrigir depois leva a dívida junto, e \"foi no pix\" não desce duas vezes", () => pessoa(quem(), DIA, async (f) => {
    await f.diz("paguei 500 da tia no cartão"); await f.diz("foram 450"); assert.deepEqual(tem(await f.ler()).devo, [5670]); await f.diz("desfazer"); assert.deepEqual(tem(await f.ler()).devo, [5620]);
    const { saldo } = await f.foto(); await f.diz("foi no pix"); assert.deepEqual(tem(await f.ler()).devo, [5620]); assert.equal((await f.foto()).saldo, saldo - 500);
  }));
  it("a que acaba com a dívida: quitada, e o desfazer traz de volta", () => pessoa(quem({ saldo: 200 }), DIA, async (f) => {
    assert.match(await f.diz("paguei 200 da tia no cartão"), /Quitada!/); const d = tem(await f.ler()); assert.deepEqual([d.devo, d.pagas], [[], 1]); await f.diz("desfazer"); const e = tem(await f.ler()); assert.deepEqual([e.devo, e.pagas], [[200], 0]);
  }));
  it("com juros e parcela: os juros saem antes, como no Pix", async () => {
    const devo: number[][] = [];
    for (const x of ["paguei 500 do empréstimo no cartão", "paguei 500 do empréstimo"]) await pessoa(quem({ nome: "Empréstimo", juros: 0.02, parcela: 500 }), DIA, async (f) => { await f.diz(x); devo.push(tem(await f.ler()).devo); });
    assert.deepEqual(devo, [[5742.4], [5742.4]]);
  });
  for (const [x, devo] of [["paguei 500 do presente da tia no cartão", 6120], ["gastei 500 com a tia no cartão", 6120], ["paguei 500 no mercado no cartão", 6120], ["paguei 500 da tia", 5620], ["paguei 500 da tia no débito", 5620]] as const)
    it(`"${x}": ${devo === 6120 ? "não é a dívida" : "à vista, segue saindo do saldo"}`, () => pessoa(quem(), DIA, async (f) => {
      const { saldo } = await f.foto(), r = await f.diz(x); assert.deepEqual(tem(await f.ler()).devo, [devo], r); assert.equal((await f.foto()).saldo, devo === 6120 ? saldo : saldo - 500, r);
    }));
  it("quem deve no Crédito pessoal: \"no crédito pessoal\" é o nome, e não o cartão", () => pessoa(quem({ nome: "Crédito pessoal" }), DIA, async (f) => {
    const { saldo } = await f.foto(); await f.diz("paguei 500 no crédito pessoal"); assert.deepEqual(tem(await f.ler()).devo, [5620]); assert.equal((await f.foto()).saldo, saldo - 500);
  }));
});

describe("a conta paga no cartão é uma coisa só: o valor novo é o da compra", () => {
  for (const [x, leu] of [["foram 190", null], ["não, foram 190", null], ["não foi 200, foi 190", null], ["foram 190", { acoes: [acao("corrigir", null, { valor_novo: 190 })] }]] as const)
    it(`"paguei a luz no cartão" > "${x}", ${leu ? "com" : "sem"} o Claude`, () => pessoa(quem(), DIA, async (f) => {
      const era = tem(await f.ler()).gastos, luz = async () => { const d = await f.ler(), b = d.bills.find((y) => y.conta === "Luz")!; return [b?.valor, d.recurringPaid.find((p) => p.month === "2026-12" && p.pago && p.noCartao === b?.id) != null]; };
      await f.diz("paguei a luz no cartão"); assert.deepEqual(await luz(), [200, true]);
      const r = await f.diz(x, leu); assert.match(r, /^Corrigi o gasto Luz de dezembro: R\$ 200,00 → R\$ 190,00\./); assert.deepEqual(await luz(), [190, true], r);
      assert.match(await f.diz("paguei a luz"), /já está paga, no cartão, com R\$ 190,00/);
      await f.diz("desfazer"); assert.deepEqual(await luz(), [200, true]); await f.diz("desfazer"); assert.deepEqual(tem(await f.ler()).gastos, era);
    }));
  it("duas contas na mesma mensagem: continua perguntando qual", () => pessoa(quem(), DIA, async (f) => {
    await f.diz("paguei a luz e a internet no cartão"); const era = await f.ler(); assert.match(await f.diz("foram 190"), /^Anotei mais de uma coisa na última mensagem\. Qual delas é R\$ 190,00\?/); assert.deepEqual((await f.ler()).bills, era.bills);
  }));
});
