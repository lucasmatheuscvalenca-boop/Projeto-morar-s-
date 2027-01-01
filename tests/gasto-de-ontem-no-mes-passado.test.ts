// "Apaga o uber" em 1/1, com o uber de 31/12: nos primeiros dias do mês, o gasto de ontem é do mês passado, e o app só procurava no mês
// novo ("Não achei Uber em janeiro"). Sem o mês dito e sem nada com esse nome neste mês, vale o dos últimos 7 dias. Só dados inventados.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, gasto, pessoa, type Doc } from "./pendente-base";
console.warn = () => {}; console.error = () => {};

const ini = (mais: (d: Doc) => void = () => {}) => (d: Doc) => {
  d.comecoFeito = "2026-12-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = ["2026-12", "2027-01"].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [ganho(1, "2026-12", "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }), ganho(2, "2026-12", "Comissão", 400, 30, "Recebido")];
  d.recurring = [conta(11, "Luz", 200, 10, { inicio: "2026-12-01" })];
  d.bills = [gasto(40, "2026-12", "Uber", 22, 12), gasto(41, "2026-12", "Uber", 25, 31), gasto(42, "2026-12", "Padaria", 15, 29)];
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
  mais(d);
};
const acao = (tipo: string, mais = {}) => ({ tipo, valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
const apaga = (descricao: string, alvo = "gasto", mais = {}) => ({ acoes: [acao("apagar", { alvo, descricao, ...mais })] });
const gastos = async (f: { ler(): Promise<Doc> }) => (await f.ler()).bills.map((b) => `${b.conta} ${b.valor}`).sort();
const TODOS = ["Padaria 15", "Uber 22", "Uber 25"];

test("apagar e corrigir o gasto de ontem no dia 1º, com e sem quem lê; desfazer volta", async () => {
  for (const quem of [null, apaga("Uber")]) await pessoa(ini(), "2027-01-01", async (f) => {
    const r = await f.diz("apaga o uber", quem as never);
    assert.match(r, /Apaguei o gasto Uber \(R\$ 25,00, dia 31, dezembro\)/, r);
    assert.deepEqual(await gastos(f), ["Padaria 15", "Uber 22"]);
    await f.diz("desfazer"); assert.deepEqual(await gastos(f), TODOS);
  });
  await pessoa(ini(), "2027-01-01", async (f) => {
    const r = await f.diz("o uber foi 30", { acoes: [acao("corrigir", { alvo: "gasto", descricao: "Uber", valor_novo: 30 })] } as never);
    assert.match(r, /Uber de dezembro: R\$ 25,00 → R\$ 30,00/, r);
    assert.deepEqual(await gastos(f), ["Padaria 15", "Uber 22", "Uber 30"]);
  });
});

test("o que é deste mês vem primeiro; dois nos últimos dias, pergunta qual; passou de 7 dias, não mexe", async () => {
  await pessoa(ini((d) => { d.bills.push(gasto(43, "2027-01", "Uber", 9, 1)); }), "2027-01-02", async (f) => {
    const r = await f.diz("apaga o uber", apaga("Uber") as never);
    assert.match(r, /R\$ 9,00, dia 1, janeiro/, r); assert.deepEqual(await gastos(f), TODOS);
  });
  await pessoa(ini((d) => { d.bills.push(gasto(43, "2026-12", "Uber", 18, 30)); }), "2027-01-01", async (f) => {
    const r = await f.diz("apaga o uber", apaga("Uber") as never);
    assert.match(r, /Achei mais de um/, r); assert.match(r, /R\$ 25,00, dia 31/); assert.match(r, /R\$ 18,00, dia 30/); assert.doesNotMatch(r, /R\$ 22,00/, "o de 12/12 não é dos últimos dias");
    assert.equal((await gastos(f)).length, 4);
  });
  for (const dia of ["2027-01-07", "2027-01-08", "2027-01-20"]) await pessoa(ini(), dia, async (f) => {
    const r = await f.diz("apaga a padaria", apaga("Padaria") as never);
    assert.match(r, /Não achei “Padaria”/, `${dia}: ${r}`); assert.deepEqual(await gastos(f), TODOS);
  });
});

test("o mês que ela disse continua valendo, e conta do mês não é tocada", async () => {
  await pessoa(ini(), "2027-01-01", async (f) => {
    const r = await f.diz("apaga a luz", apaga("Luz", "conta_fixa") as never);
    assert.match(r, /conta fixa \*?Luz/i, r); assert.deepEqual(await gastos(f), TODOS);
  });
  await pessoa(ini(), "2027-01-01", async (f) => {
    const r = await f.diz("apaga o uber de 22 de dezembro", apaga("Uber", "gasto", { valor: 22, data: "2026-12-12" }) as never);
    assert.match(r, /R\$ 22,00, dia 12, dezembro/, r); assert.deepEqual(await gastos(f), ["Padaria 15", "Uber 25"]);
  });
});
