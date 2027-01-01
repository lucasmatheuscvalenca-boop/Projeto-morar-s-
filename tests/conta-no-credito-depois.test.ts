// "Paguei a luz no cartão" e, logo depois, "foi no pix" (revisão do pedido 348, em 1/1): é a mesma luz, paga de outro jeito. O app tirava a compra
// da fatura, deixava a luz paga com R$ 0,00 e anotava outro gasto de 200. O total batia na hora, e por isso aqui se olha o que ficou guardado: a
// conta, a compra e o gasto, e não só o dinheiro. E o primeiro "desfazer" não devolvia a compra. Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const JAN = "2027-01", HOJE = "2027-01-10";
const ini = (d: Doc) => {
  d.comecoFeito = "2026-12-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = ["2026-12", JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = ["2026-12", JAN].map((m, i) => ganho(i + 1, m, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Luz", 200, 10, { inicio: "2026-12-01" }), conta(12, "Internet", 100, 20, { inicio: "2026-12-01" }), conta(13, "Faxina", 80, null, { inicio: "2027-01-01", semana: 1 } as never)];
  d.recurringPaid = [11, 12].map((recurringId) => ({ recurringId, month: "2026-12", pago: true, paidAt: "2026-12-20T12:00:00Z" }));
  d.bills = [gasto(50, JAN, "IPVA", 300, 12, { tipo: "Fixa", pago: false, previsto: true }), gasto(51, JAN, "Dentista", 250, 9, { pago: false, previsto: true })];
  d.settings.cartao = { nome: "Cartão", fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" } as never;
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};
/** as contas pagas em janeiro (com a compra de cada uma) e tudo o que saiu, do cartão e da conta */
const tem = (d: Doc) => ({
  pagas: d.recurringPaid.filter((p) => p.pago && p.month === JAN).map((p) => { const compra = p.noCartao == null ? null : d.bills.find((b) => b.id === p.noCartao); return `${d.recurring.find((r) => r.id === p.recurringId)!.conta}${p.noCartao == null ? "" : compra ? ` no cartão ${compra.valor}` : " SEM A COMPRA"}`; }).sort(),
  saiu: d.bills.filter((b) => b.pago).map((b) => `${b.conta} ${b.valor}${b.noCartao ? ` no cartão${(b.parcelas ?? 1) > 1 ? ` em ${b.parcelas}x` : ""}` : ""}`).sort(),
  aberto: d.bills.filter((b) => !b.pago).map((b) => b.conta).sort(),
});
type Tem = ReturnType<typeof tem>;
const ve = async (f: Pessoa) => tem(await f.ler()), AVULSAS = ["Dentista", "IPVA"];
const acao = (tipo: string, descricao: string, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });

test("paga no cartão e, logo depois, no Pix: a mesma conta, uma vez só; um desfazer volta a compra, e dois voltam tudo", async () => {
  await pessoa(ini, HOJE, async (f) => {
    const antes = await ve(f), saldo = (await f.foto()).saldo;
    for (const [frase, nome, v, cartao, pix] of [
      ["paguei a luz no cartão", "luz", 200, { pagas: ["Luz no cartão 200"], saiu: ["Luz 200 no cartão"], aberto: AVULSAS }, { pagas: ["Luz"], saiu: [], aberto: AVULSAS }],
      ["paguei o ipva no cartão", "ipva", 300, { pagas: [], saiu: ["IPVA 300 no cartão"], aberto: ["Dentista"] }, { pagas: [], saiu: ["IPVA 300"], aberto: ["Dentista"] }],
      ["paguei o dentista no cartão", "dentista", 250, { pagas: [], saiu: ["Dentista 250 no cartão"], aberto: ["IPVA"] }, { pagas: [], saiu: ["Dentista 250"], aberto: ["IPVA"] }],
      ["paguei só 50 da luz no cartão", "luz", 50, { pagas: [], saiu: ["Luz 50 no cartão"], aberto: AVULSAS }, { pagas: [], saiu: ["Luz 50"], aberto: AVULSAS }],
    ] as [string, string, number, Tem, Tem][]) for (const depois of ["foi no pix", "não, foi no débito", `a ${nome} foi no pix`, `errei, paguei ${nome === "luz" ? "a" : "o"} ${nome} no pix`, "não foi no cartão, foi no pix"]) {
      await f.diz(frase); assert.deepEqual(await ve(f), cartao, frase);
      const r = await f.diz(depois), em = `${frase}, ${depois} → ${r}`;
      assert.deepEqual(await ve(f), pix, em); assert.equal((await f.foto()).saldo, saldo! - v, em); assert.doesNotMatch(r, /outro gasto|R\$.0,00/, em);
      await f.diz("desfazer"); assert.deepEqual([await ve(f), (await f.foto()).saldo], [cartao, saldo], `${em}: desfeito uma vez`);
      await f.diz("desfazer"); assert.deepEqual([await ve(f), (await f.foto()).saldo], [antes, saldo], `${em}: desfeito duas vezes`);
    }
  });
});

test("paga no cartão e, logo depois, em 2x: a mesma compra, em duas vezes", async () => {
  await pessoa(ini, HOJE, async (f) => {
    const antes = await ve(f);
    for (const [frase, certo] of [
      ["paguei a luz no cartão", { pagas: ["Luz no cartão 200"], saiu: ["Luz 200 no cartão em 2x"], aberto: AVULSAS }], ["paguei o dentista no cartão", { pagas: [], saiu: ["Dentista 250 no cartão em 2x"], aberto: ["IPVA"] }],
    ] as [string, Tem][]) {
      await f.diz(frase); const uma = await ve(f), r = await f.diz("foi em 2x"); assert.deepEqual(await ve(f), certo, `${frase} → ${r}`);
      await f.diz("desfazer"); assert.deepEqual(await ve(f), uma, frase); await f.diz("desfazer"); assert.deepEqual(await ve(f), antes, frase);
    }
  });
});

test("quem leu disse que a luz foi no Pix, como pagamento ou como gasto: é a mesma luz", async () => {
  await pessoa(ini, HOJE, async (f) => {
    const antes = await ve(f), fala = "olha só, a luz na verdade eu acabei passando no pix mesmo";
    for (const a of [acao("pagar_conta", "Luz", { forma: "pix" }), acao("pagar_conta", "Luz", { forma: "pix", valor: 200 }), acao("gasto", "Luz", { forma: "pix", valor: 200 })]) {
      await f.diz("paguei a luz no cartão"); const r = await f.diz(fala, { acoes: [a] }); assert.deepEqual(await ve(f), { pagas: ["Luz"], saiu: [], aberto: AVULSAS }, `${a.tipo} ${a.valor} → ${r}`);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.deepEqual(await ve(f), antes, a.tipo);
    }
  });
});

test("a conta paga no cartão nunca aparece com R$ 0,00, nem duas vezes", async () => {
  const { eventosDoCalendario } = await import("../src/lib/calendario"), { getComputed } = await import("../src/lib/repo");
  await pessoa(ini, HOJE, async (f) => {
    await f.diz("paguei a luz no cartão");
    assert.match(await f.diz("a luz de janeiro é 220"), /já está paga, com R\$.200,00/); await f.diz("deixa como está");
    const casa = await f.diz("quanto gastei em casa?"); assert.equal(casa.match(/Luz/g)?.length, 1, casa); assert.doesNotMatch(casa, /R\$.0,00/);
    const { c, ds } = await getComputed(HOJE), titulos = eventosDoCalendario(c, HOJE, [], ds).map((e) => e.titulo.replace(/\u00a0/g, " ")); assert.ok(titulos.includes("Luz · R$ 200,00 ✓"), titulos.join("; "));
  });
});

test("duas datas, e uma é o dia 31 que ainda não chegou: só pergunta, e não anota um gasto no fim do mês passado", async () => {
  for (const dia of ["2027-03-10", "2026-12-12"]) for (const fala of ["diarista 150 dia 15 e dia 31", "van 250 dia 31 e dia 15"]) await pessoa(ini, dia, async (f) => {
    const n = (await f.ler()).bills.length, r = await f.diz(fala); assert.match(r, /são contas de todo mês, ou só desta vez\?/, fala); assert.equal((await f.ler()).bills.length, n, `${fala} → ${r}`);
    await f.diz("todo mês"); const d = await f.ler(); assert.equal(d.bills.length, n); assert.deepEqual(d.recurring.filter((x) => x.id > 13).map((x) => x.dia).sort(), [15, 31]);
  });
});

test("na lista em que ela marcou o que pagou, a linha com \"falta\" ou \"pendente\" segue em aberto", async () => {
  // a conta que ela ainda não tem: dizer que não pagou nunca vira um gasto pago
  for (const [fala, saiu] of [["van 250 não paguei", []], ["van 250 ❌", []], ["van 250 dia 5 não paguei", []], ["escola 700 pago\nvan 250 não paguei", ["Escola 700"]], ["escola 700 ✅\nvan 250 dia 20 ❌", ["Escola 700"]], ["escola 700 05/01 pago\nvan 250 não paguei", ["Escola 700"]]] as [string, string[]][]) await pessoa(ini, HOJE, async (f) => {
    const r = await f.diz(fala), v = await ve(f); assert.deepEqual([v.saiu, v.pagas], [saiu, []], `${fala} → ${r}`);
  });
  for (const fala of ["escola 700 (pago)\nluz 200 (falta)", "escola 700 ok\nluz 200 pendente", "escola 700 pago\nluz 200 falta pagar"]) await pessoa(ini, HOJE, async (f) => {
    const r = await f.diz(fala); assert.deepEqual(await ve(f), { pagas: [], saiu: ["Escola 700"], aberto: AVULSAS }, `${fala} → ${r}`);
  });
});
