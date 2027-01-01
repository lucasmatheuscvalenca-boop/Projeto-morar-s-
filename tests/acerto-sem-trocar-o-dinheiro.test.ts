// Revisão de "errado! …", "paguei sim" e do que é pago no cartão: a queixa fazia o cartão se perder (a conta saía do saldo) e criava o gasto "Não e no uber";
// "paguei sim" dias depois pagava a conta da última mensagem; a segunda corrida do dia mudava a primeira. Nomes e valores inventados, sem o Claude.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, pessoa, type Doc } from "./pendente-base";

const DIA = "2026-12-12", CARTAO = { nome: "Nubank", fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" };
const quem = (mexe?: (d: Doc) => void) => base({ nunca: true, semComissao: true, mexe: (d) => { d.settings.cartao = { ...CARTAO } as never; d.recurring.push(conta(81, "Condomínio", 400, 20), conta(83, "Academia", 90, 20, { inicio: "2026-12-01" })); mexe?.(d); } });
const comCarro = quem((d) => { d.recurring.push(conta(82, "Carro", 500, 15)); d.dividas = [{ id: "c1", nome: "Carro", saldo: 6000, juros: 0, em: "2026-11-10T12:00:00.000Z", comeco: 7000, parcela: 500, conta: 82, nasContas: true }] as never; d.dividasPagas = [] as never; });
const gastos = (d: Doc) => d.bills.filter((b) => b.tipo === "Variável" && b.conta !== "Mercado").map((b) => `${b.conta} ${b.valor} ${b.noCartao ? "cartão" : b.forma ?? "conta"}`).sort();
const paga = (d: Doc, id: number, mes = "2026-12") => d.recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago);
const fatura = (d: Doc, nome: string) => d.bills.filter((b) => b.noCartao && b.conta === nome).map((b) => b.valor);

describe("a queixa não troca o dinheiro de lugar", () => {
  it("\"errado, paguei a academia no cartão\": vai para a fatura, e o saldo fica", () => pessoa(quem(), DIA, async (f) => {
    await f.diz("gastei 32 na padaria"); const { saldo } = await f.foto(), r = await f.diz("errado, paguei a academia no cartão"), d = await f.ler();
    assert.ok(paga(d, 83), r); assert.deepEqual(fatura(d, "Academia"), [90], r); assert.equal((await f.foto()).saldo, saldo, r);
    await f.diz("desfazer"); assert.ok(!paga(await f.ler(), 83)); assert.deepEqual(gastos(await f.ler()), ["Padaria 32 conta"]);
  }));
  it("com outro nome e outro valor, pergunta: não nasce o gasto \"Não e no uber\"", () => pessoa(quem(), DIA, async (f) => {
    await f.diz("gastei 32 na padaria");
    for (const x of ["não foi isso, gastei 50 no uber", "não foi isso, gastei 38 na padaria"]) { const r = await f.diz(x); assert.deepEqual(gastos(await f.ler()), ["Padaria 32 conta"], r); }
  }));
  it("só o valor: corrige o último", async () => {
    for (const x of ["errado, deu 38", "errado, custou 38", "errado, paguei 38", "errado, gastei R$ 38,00", "não foi isso, paguei 38 reais"]) await pessoa(quem(), DIA, async (f) => {
      await f.diz("gastei 32 na padaria"); const r = await f.diz(x); assert.deepEqual(gastos(await f.ler()), ["Padaria 38 conta"], `${x}: ${r}`);
      await f.diz("desfazer"); assert.deepEqual(gastos(await f.ler()), ["Padaria 32 conta"], x);
    });
  });
});

describe("\"paguei sim\" só responde ao que o app acabou de dizer", () => {
  for (const [quando, dia] of [["5 dias depois", "2026-12-17"], ["no mês seguinte", "2027-01-03"]] as const) for (const x of ["paguei sim", "já paguei", "paguei sim, 380", "paguei ontem"]) it(`${quando}, "${x}" não paga nada`, () => pessoa(quem(), DIA, async (f) => {
    await f.diz("o condomínio ainda não paguei"); await f.dia(dia, 9); const era = (await f.ler()).recurringPaid.length, r = await f.diz(x), d = await f.ler();
    assert.equal(d.recurringPaid.length, era, r); assert.deepEqual(gastos(d), [], r);
  }));
  // (na manhã seguinte ela pode estar respondendo ao aviso do celular, que não fica na conversa: o app pergunta qual)
  it("passou da meia-noite, ainda vale; na manhã seguinte, pergunta", async () => {
    for (const [hora, valeu] of [[0.5, true], [9, false]] as const) await pessoa(quem(), DIA, async (f) => {
      await f.diz("paguei a luz"); await f.dia(DIA, 22); await f.diz("o condomínio ainda não paguei"); await f.dia("2026-12-13", hora); const r = await f.diz("paguei sim"); assert.equal(paga(await f.ler(), 81), valeu, r); if (!valeu) assert.match(r, /^Qual conta você pagou\?/);
    });
  });
});

describe("a segunda corrida do dia é outra corrida", () => {
  it("\"paguei o uber de 25 no cartão\" horas depois anota outra; logo depois, acerta a primeira", async () => {
    for (const [hora, certo] of [[20, ["Uber 25 cartão", "Uber 25 conta"]], [12, ["Uber 25 cartão"]]] as const) await pessoa(quem(), DIA, async (f) => {
      await f.diz("uber 25"); await f.dia(DIA, hora); const r = await f.diz("paguei o uber de 25 no cartão"); assert.deepEqual(gastos(await f.ler()), [...certo], r);
    });
  });
  it("\"o uber foi no crédito\" continua acertando o de antes", () => pessoa(quem(), DIA, async (f) => {
    await f.diz("uber 25"); await f.dia(DIA, 20); const r = await f.diz("o uber foi no crédito"); assert.deepEqual(gastos(await f.ler()), ["Uber 25 cartão"], r);
  }));
});

describe("a parcela paga no cartão", () => {
  for (const x of ["paguei a parcela do carro no cartão", "já paguei a parcela do carro no crédito", "paguei a parcela de 500 do carro no cartão", "paguei 500 da parcela do carro no cartão"]) it(`"${x}": desce a dívida, entra na fatura e o saldo fica`, () => pessoa(comCarro, DIA, async (f) => {
    const { saldo } = await f.foto(), r = await f.diz(x), d = await f.ler();
    assert.ok(paga(d, 82), r); assert.deepEqual(fatura(d, "Carro"), [500], r); assert.equal(d.dividas![0].saldo, 5500, r); assert.equal((await f.foto()).saldo, saldo, r);
    await f.diz("foi no pix"); const e = await f.ler(); assert.deepEqual([fatura(e, "Carro"), e.dividas![0].saldo, (await f.foto()).saldo], [[], 5500, saldo - 500]);
    await f.diz("desfazer"); await f.diz("desfazer"); const g = await f.ler(); assert.ok(!paga(g, 82)); assert.equal(g.dividas![0].saldo, 6000); assert.equal((await f.foto()).saldo, saldo);
  }));
  it("no débito sai do saldo, e sem a conta no mês não inventa nada", async () => {
    await pessoa(comCarro, DIA, async (f) => { const { saldo } = await f.foto(), r = await f.diz("paguei a parcela do carro no cartão de débito"); assert.deepEqual(fatura(await f.ler(), "Carro"), [], r); assert.equal((await f.foto()).saldo, saldo - 500, r); });
    await pessoa(quem(), DIA, async (f) => { const { saldo } = await f.foto(), r = await f.diz("paguei a parcela da tv no cartão"); assert.deepEqual(gastos(await f.ler()), [], r); assert.equal((await f.foto()).saldo, saldo, r); });
  });
});
