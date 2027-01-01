// "paguei 340 do primo no pix" > "errado, paguei 340 do primo no cartão": a dívida descia duas vezes, e a parcela da moto pagava o mês passado junto.
// "Vou pagar o condomínio dia 22" ontem, "já paguei" hoje (ao aviso da luz, que não fica na conversa): pagava o condomínio. Nomes e valores inventados.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, pessoa, type Doc, type Pessoa } from "./pendente-base";
import { repetiuComOutraForma } from "../src/lib/contasConversa";

const acao = (tipo: string, descricao: string, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
const DIA = "2026-12-12", NADA = { acoes: [], comando: "", resposta: "" }, EM = "2026-11-10T12:00:00.000Z";
const quem = (mexe?: (d: Doc) => void) => base({ nunca: true, semComissao: true, mexe: (d) => {
  d.settings.cartao = { nome: "Nubank", fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" } as never;
  d.recurring.push(conta(81, "Condomínio", 410, 20), conta(82, "Moto", 280, 18));
  d.dividas = [{ id: "p1", nome: "Primo", saldo: 1900, juros: 0, em: EM, comeco: 2000 }, { id: "m1", nome: "Moto", saldo: 5600, juros: 0, em: EM, comeco: 7000, parcela: 280, conta: 82, nasContas: true }] as never; d.dividasPagas = [] as never;
  d.recurringPaid.push({ recurringId: 81, month: "2026-11", pago: true, paidAt: "2026-11-20T12:00:00Z" } as never); mexe?.(d);
} });
const luzPaga = (d: Doc) => { d.recurringPaid.push({ recurringId: 11, month: "2026-12", pago: true, paidAt: "2026-12-10T12:00:00Z" } as never); };
/** o que se vê do dinheiro: saldo, as duas dívidas, o que foi anotado (e onde), e os meses pagos da moto e da luz */
const retrato = async (f: Pessoa) => {
  const d = await f.ler();
  return { saldo: (await f.foto()).saldo, primo: d.dividas!.find((x) => x.id === "p1")!.saldo, moto: d.dividas!.find((x) => x.id === "m1")!.saldo,
    gastos: d.bills.filter((b) => b.conta !== "Mercado").map((b) => `${b.conta} ${b.valor} ${b.noCartao ? "fatura" : "conta"} dia ${b.dia}`).sort(), pagas: d.recurringPaid.filter((p) => p.pago && (p.recurringId === 82 || (p.recurringId === 11 && p.month === "2026-12"))).map((p) => `${p.recurringId} ${p.month}`).sort() };
};
const troca = (antes: string, depois: string, certo: (s: number) => Partial<Awaited<ReturnType<typeof retrato>>>, leu: Record<string, unknown> | null = null, hora = 12, mexe?: (d: Doc) => void) => pessoa(quem(mexe), DIA, async (f) => {
  const { saldo } = await retrato(f); await f.diz(antes); const era = await retrato(f); await f.dia(DIA, hora);
  const r = await f.diz(depois, leu), ficou = await retrato(f); assert.deepEqual(ficou.pagas, era.pagas, `${depois}: a mesma conta, do mesmo mês. ${r}`);
  for (const [k, v] of Object.entries(certo(saldo))) assert.deepEqual(ficou[k as keyof typeof ficou], v, `${depois} (${k}): ${r}`);
  await f.diz("desfazer"); assert.deepEqual(await retrato(f), era, `desfazer: ${r}`);
});
const FATURA = (s: number) => ({ saldo: s, primo: 1560, gastos: ["Dívida: Primo 340 fatura dia 12"] }), CONTA = (s: number) => ({ saldo: s - 340, primo: 1560, gastos: ["Dívida: Primo 340 conta dia 12"] });
const MOTO_F = (s: number) => ({ saldo: s, moto: 5320, gastos: ["Moto 280 fatura dia 12"] }), MOTO_C = (s: number) => ({ saldo: s - 280, moto: 5320, gastos: [] });

describe("repetir a frase com outra forma troca só a forma", () => {
  for (const q of ["errado, ", "Errado! ", "não, ", "na verdade ", "não foi isso, "]) it(`"${q.trim()}" na frente: a dívida desce uma vez, e a parcela não paga o mês passado`, async () => {
    await troca("paguei 340 do primo no pix", `${q}paguei 340 do primo no cartão`, FATURA); await troca("paguei 340 do primo no cartão", `${q}paguei 340 do primo no pix`, CONTA);
    await troca("paguei a parcela da moto no cartão", `${q}paguei a parcela da moto no pix`, MOTO_C); await troca("paguei a parcela da moto no pix", `${q}paguei a parcela da moto no cartão`, MOTO_F);
  });
  const c = { no_cartao: true, forma: "credito" }, p = { forma: "pix" };
  for (const [nome, leu] of [["não achou nada", [NADA, NADA]], ["anotou outro pagamento", [{ acoes: [acao("gasto", "Primo", { valor: 340, ...c })] }, { acoes: [acao("pagar_conta", "Primo", { valor: 340, ...p })] }]], ["mandou a frase da dívida", [{ ...NADA, comando: "paguei 340 da dívida do primo" }, { ...NADA, comando: "paguei 340 da dívida do primo" }]],
    ["escolheu a forma e anotou de novo", [{ comando: "foi no cartão", acoes: [acao("gasto", "Primo", { valor: 340, ...c })] }, { comando: "foi no pix", acoes: [acao("gasto", "Primo", { valor: 340, ...p })] }]], ["só disse \"troquei\"", [{ ...NADA, resposta: "Certo, troquei!" }, { ...NADA, resposta: "Certo, troquei!" }]]] as const)
    it(`quem leu ${nome}`, async () => { await troca("paguei 340 do primo no pix", "errado, paguei 340 do primo no cartão", FATURA, leu[0]); await troca("paguei 340 do primo no cartão", "errado, paguei 340 do primo no pix", CONTA, leu[1]); });
  it("quem leu anotou a parcela de novo", async () => {
    await troca("paguei a parcela da moto no cartão", "errado, paguei a parcela da moto no pix", MOTO_C, { acoes: [acao("pagar_conta", "Moto", p)] }); await troca("paguei a parcela da moto no pix", "errado, paguei a parcela da moto no cartão", MOTO_F, { acoes: [acao("pagar_conta", "Moto", c)] });
  });
  it("quem leu perguntou: a pergunta fica, e nada muda", () => pessoa(quem(), DIA, async (f) => {
    await f.diz("paguei 340 do primo no pix"); const era = await retrato(f); assert.match(await f.diz("errado, paguei 340 do primo no cartão", { ...NADA, resposta: "Troco para o cartão?" }), /Troco para o cartão\?/); assert.deepEqual(await retrato(f), era);
  }));
  it("horas depois, no débito, com o nome do cartão, e com o dia", async () => {
    await troca("paguei 340 do primo no pix", "errado, paguei 340 do primo no cartão", FATURA, null, 17); await troca("paguei 340 do primo no cartão", "errado, paguei 340 do primo no cartão de débito", CONTA); await troca("paguei 340 do primo", "errado, paguei R$ 340,00 do primo no cartão Nubank", FATURA);
    await troca("paguei 340 do primo no pix", "errado, paguei 340 do primo no cartão ontem", (s) => ({ ...FATURA(s), gastos: ["Dívida: Primo 340 fatura dia 11"] })); await troca("paguei a parcela da moto no cartão", "errado, paguei a parcela da moto no pix ontem", MOTO_C);
    // a que vence em 3 dias é a de dezembro, mesmo com a de novembro em aberto. Visto do dia 11, seria a de novembro: continua a de dezembro
    await troca("paguei a parcela da moto no cartão", "errado, paguei a parcela da moto no pix ontem", (s) => ({ ...MOTO_C(s), pagas: ["82 2026-12"] }), null, 12, (d) => { d.recurring.find((r) => r.id === 82)!.dia = 15; });
  });
  it("a conta e o gasto comum também", async () => {
    await troca("paguei a luz no cartão", "errado, paguei a luz no pix", (s) => ({ saldo: s - 200, gastos: [] })); await troca("gastei 27 no uber no pix", "errado, gastei 27 no uber no cartão", (s) => ({ saldo: s, gastos: ["Uber 27 fatura dia 12"] })); await troca("uber 27 no cartão", "não, uber 27 no pix", (s) => ({ saldo: s - 27, gastos: ["Uber 27 conta dia 12"] }));
  });
  it("já está assim: não muda nada", () => pessoa(quem(), DIA, async (f) => {
    for (const [a, b] of [["paguei 340 do primo no cartão", "errado, paguei 340 do primo no cartão"], ["paguei a parcela da moto", "errado, paguei a parcela da moto no pix"]]) { await f.diz(a); const era = await retrato(f); assert.match(await f.diz(b), /já está anotado assim/); assert.deepEqual(await retrato(f), era); }
  }));
});

describe("sem a queixa, ou com outro nome ou valor, é outro pagamento", () => {
  for (const [x, primo] of [["paguei 340 do primo no cartão", 1220], ["opa, paguei 340 do primo no cartão", 1220], ["errado, paguei 150 do primo no cartão", 1410], ["não paguei 340 do primo no cartão", 1560], ["na verdade paguei mais 340 do primo no cartão", 1560]] as const) it(`"${x}"`, () => pessoa(quem(), DIA, async (f) => {
    await f.diz("paguei 340 do primo no pix"); const r = await f.diz(x), d = await retrato(f); assert.equal(d.primo, primo, r); assert.ok(d.gastos.includes("Dívida: Primo 340 conta dia 12"), r);
  }));
  it("com duas dívidas parecidas, a outra é a outra", () => pessoa(quem((d) => { d.dividas![0].nome = "Primo Beto"; d.dividas!.push({ ...d.dividas![0], id: "p2", nome: "Primo Caio", saldo: 900 }); }), DIA, async (f) => {
    await f.diz("paguei 340 do primo beto no pix"); const r = await f.diz("errado, paguei 340 do primo caio no cartão"), d = await f.ler(); assert.deepEqual(d.dividas!.map((x) => x.saldo), [1560, 5600, 560], r);
  }));
  it("o app anotou \"Primo Beto\", e ela repete só \"primo\": é o mesmo; se existe um que se chama só \"Primo\", não", async () => {
    for (const outro of ["Primo Caio", "Primo"]) await pessoa(quem((d) => { d.dividas![0].nome = "Primo Beto"; d.dividas!.push({ ...d.dividas![0], id: "p2", nome: outro, saldo: 900 }); }), DIA, async (f) => {
      const x = "errado, paguei 340 do primo no cartão"; await f.diz("paguei 340 do primo beto no pix"); assert.equal(Boolean(repetiuComOutraForma(x, await f.ler(), [])), outro !== "Primo");
      if (outro !== "Primo") { const r = await f.diz(x); assert.deepEqual((await f.ler()).dividas!.map((y) => y.saldo), [1560, 5600, 900], r); }
    });
  });
  it("\"outro dívida: primo 340\", a frase que o app ensina, desce a dívida de novo", () => pessoa(quem(), DIA, async (f) => {
    await f.diz("paguei 340 do primo no cartão"); const { saldo } = await retrato(f), ensina = (await f.diz("paguei 340 do primo no cartão")).match(/mande \*?(outro [^*.\n]+?)\*?\./)?.[1]; assert.ok(ensina);
    const r = await f.diz(ensina!), d = await retrato(f); assert.deepEqual([d.primo, d.saldo, d.gastos], [1220, saldo, ["Dívida: Primo 340 fatura dia 12", "Dívida: Primo 340 fatura dia 12"]], r); await f.diz("desfazer"); assert.equal((await retrato(f)).primo, 1560);
  }));
});

describe("\"já paguei\" só responde ao que o app disse hoje", () => {
  const paga = (d: Doc) => d.recurringPaid.filter((p) => p.pago && p.month === "2026-12").map((p) => p.recurringId), VOU = "vou pagar o condomínio dia 22";
  const cena = (mexe: ((d: Doc) => void) | undefined, de: [string, number], ate: [string, number], x: string, leu: Record<string, unknown> | null, pagou: boolean) => pessoa(quem(mexe), DIA, async (f) => {
    await f.dia(...de); assert.match(await f.diz(VOU), /mande \*?paguei condomínio/); await f.dia(...ate); const era = await f.ler(), r = await f.diz(x, leu), d = await f.ler();
    if (pagou) { assert.ok(paga(d).includes(81), r); return; }
    assert.match(r, /^Qual conta você pagou\? Estas estão em aberto: .*Condomínio/); assert.deepEqual([d.recurringPaid, d.bills], [era.recurringPaid, era.bills], r);
  });
  for (const x of ["já paguei", "paguei sim", "paguei", "paguei ontem", "paguei ela"]) for (const leu of [null, NADA]) it(`"${x}", ${leu ? "com quem leu" : "sem o Claude"}`, async () => {
    await cena(luzPaga, ["2026-12-14", 20], ["2026-12-15", 9], x, leu, false); // no dia seguinte, pergunta
    await cena(luzPaga, ["2026-12-14", 23.84], ["2026-12-15", 0.17], x, leu, true); // passou da meia-noite: é a mesma conversa
    await cena(luzPaga, ["2026-12-14", 20], ["2026-12-14", 22], x, leu, true); // às 21h já é outro dia em UTC
    await cena(undefined, ["2026-12-14", 9], ["2026-12-14", 9.1], x, leu, false); // a luz venceu dia 10, e o condomínio só vence dia 22
  });
  it("mais de 3 horas antes, de um dia para o outro, pergunta", () => cena(luzPaga, ["2026-12-14", 21.5], ["2026-12-15", 1], "já paguei", null, false));
  it("a que vence hoje é das que podem ser; a que ainda não venceu, não", async () => {
    await cena((d) => { luzPaga(d); d.recurring.find((r) => r.id === 82)!.dia = 15; d.recurringPaid.push({ recurringId: 82, month: "2026-11", pago: true, paidAt: EM } as never); }, ["2026-12-15", 9], ["2026-12-15", 10], "já paguei", null, false);
    await cena((d) => { luzPaga(d); d.recurring.find((r) => r.id === 82)!.dia = 16; d.recurringPaid.push({ recurringId: 82, month: "2026-11", pago: true, paidAt: EM } as never); }, ["2026-12-15", 9], ["2026-12-15", 10], "já paguei", null, true);
  });
  it("a que o app disse já venceu: é ela, mesmo com a luz em aberto", () => pessoa(quem((d) => { d.recurring.find((r) => r.id === 81)!.dia = 11; }), DIA, async (f) => {
    await f.diz("o condomínio ainda não paguei"); const r = await f.diz("já paguei"); assert.deepEqual(paga(await f.ler()), [81], r);
  }));
});
