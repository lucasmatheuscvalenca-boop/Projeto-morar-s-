// A revisão dos dois consertos de 1/1. (1) "Apaga o uber" nos primeiros dias do mês vale para o de ontem, mas "o uber de hoje", "o de janeiro", "o de
// sábado" e "o mercado livre" não são o Uber nem o Mercado de dezembro. (2) "Paguei a luz do dia 15" diz o vencimento, e não quando pagou: depois de
// "foi no cartão", a compra é de hoje. E o "hoje" dito agora vale mais que o "ontem" de antes. Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, gasto, pessoa, type Doc } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01";
const ini = (d: Doc) => {
  d.comecoFeito = "2026-12-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = [DEZ, JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [DEZ, JAN].map((m, i) => ganho(i + 1, m, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Luz", 200, 15, { inicio: "2026-12-01" })];
  d.bills = [gasto(40, DEZ, "Uber", 25, 31), gasto(41, DEZ, "Mercado", 180, 29), gasto(42, DEZ, "TV", 1200, 30, { noCartao: true, parcelas: 12 })];
  // fecha dia 20 e vence dia 27
  d.settings.cartao = { nome: "Cartão", fechamento: 20, vencimento: 27, limite: null, desde: "2026-10-01" } as never;
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};
const acao = (tipo: string, mais = {}) => ({ acoes: [{ tipo, valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais }] });
const gastos = (d: Doc) => d.bills.map((b) => `${b.conta} ${b.valor}`).sort(), TODOS = ["Mercado 180", "TV 1200", "Uber 25"];

test("nos primeiros dias do mês, só a mesma coisa: outro nome, hoje, este mês e outro dia não mexem em dezembro", async () => {
  for (const [fala, quem] of [
    ["apaga o uber de hoje", null], ["apaga o uber de janeiro", null], ["apaga o uber deste mês", null], ["apaga o uber de sábado", null], ["apaga o uber do trabalho", null], ["apaga o mercado livre", null],
    ["apaga o mercado livre", acao("apagar", { alvo: "gasto", descricao: "Mercado Livre" })], ["o mercado livre foi 90", acao("corrigir", { alvo: "gasto", descricao: "Mercado Livre", valor_novo: 90 })],
  ] as const) await pessoa(ini, "2027-01-01", async (f) => {
    const r = await f.diz(fala, quem as never); assert.deepEqual(gastos(await f.ler()), TODOS, `${fala} → ${r}`);
  });
  for (const [fala, sai] of [["apaga o uber", "Uber 25"], ["apaga o uber de ontem", "Uber 25"], ["apaga o uber de dezembro", "Uber 25"], ["apaga o uber que anotei ontem", "Uber 25"], ["apaga a compra da tv", "TV 1200"], ["apaga o de 180", "Mercado 180"]]) await pessoa(ini, "2027-01-01", async (f) => {
    const r = await f.diz(fala); assert.deepEqual(gastos(await f.ler()), TODOS.filter((x) => x !== sai), `${fala} → ${r}`);
    await f.diz("desfazer"); assert.deepEqual(gastos(await f.ler()), TODOS, fala);
  });
});

test("\"a luz foi 230\", em janeiro, não muda o pedaço da luz pago em dezembro", async () => {
  await pessoa(ini, "2026-12-31", async (f) => {
    await f.diz("paguei só 50 da luz"); await f.dia("2027-01-01", 12);
    const r = await f.diz("a luz foi 230", acao("corrigir", { alvo: "gasto", descricao: "Luz", valor_novo: 230 }) as never);
    assert.deepEqual((await f.ler()).bills.filter((b) => b.conta === "Luz").map((b) => b.valor), [50], r);
  });
});

test("\"foi no cartão\": a compra é do dia em que pagou, e não do vencimento; o \"hoje\" dito agora vale", async () => {
  const luz = (data: string, descricao = "Luz") => acao("pagar_conta", { descricao, data });
  for (const [hoje, falas, dia] of [
    ["2026-12-21", ["paguei a luz do dia 15", "foi no cartão"], "2026-12-21"], ["2026-12-21", ["paguei a luz que vence dia 15", "foi no cartão"], "2026-12-21"],
    ["2026-12-21", [["paguei a luz do dia 15", luz("2026-12-15")], "foi no cartão"], "2026-12-21"], ["2027-01-01", [["paguei a luz de dezembro", luz("2026-12-01")], "foi no cartão"], "2027-01-01"],
    ["2026-12-20", ["paguei a luz ontem", "paguei a luz no cartão hoje"], "2026-12-20"],
    ["2026-12-20", ["paguei a luz do dia 15 ontem", "foi no cartão"], "2026-12-19"], ["2026-12-21", ["paguei a luz no dia 18", "foi no cartão"], "2026-12-18"], ["2026-12-21", ["paguei a luz sexta", "foi no cartão"], "2026-12-18"],
    ["2026-12-20", ["paguei a luz ontem", "foi no cartão", "não, foi no pix", "foi no cartão"], "2026-12-19"],
  ] as const) await pessoa(ini, hoje, async (f) => {
    const n = (await f.foto()).livre; let r = "";
    for (const x of falas) r = typeof x === "string" ? await f.diz(x) : await f.diz(x[0], x[1] as never);
    assert.deepEqual((await f.ler()).bills.filter((b) => b.conta === "Luz").map((b) => `${b.month}-${String(b.dia).padStart(2, "0")} ${b.valor} ${b.noCartao}`), [`${dia} 200 true`], `${falas.map(String).join(" > ")} → ${r}`);
    for (let k = 0; k < falas.length; k++) await f.diz("desfazer");
    assert.equal((await f.foto()).livre, n, "desfazer volta o livre"); assert.deepEqual((await f.ler()).bills.filter((b) => b.conta === "Luz"), []);
  });
});
