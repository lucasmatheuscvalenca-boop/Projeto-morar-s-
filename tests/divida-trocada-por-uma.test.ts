// A dívida trocada por outra, quando a frase traz mais do que a troca: duas dívidas pela mesma, o número de outra coisa, duas trocas de uma vez e um
// número por resposta. O que entra é uma dívida só, com os números que ela disse dela. Casa inventada de dividas-base.ts: consignado 6.000, moto 3.200,
// tia 900 e cheque especial 1.500.
import { test } from "node:test";
import assert from "node:assert/strict";
import { apaga, casa, devendo, N, P, pagou } from "./dividas-base";
import { comecar, dela, diz, type Lido } from "./gastos-base";

const TIA = "D3 Empréstimo da tia", CON = "D1 Consignado", CHE = "D4 Cheque especial";
const ANTES = { Consignado: [6000, 400], Moto: [3200, 320], "Empréstimo da tia": [900, 0], "Cheque especial": [1500, 0] };
const JUNTAS: [string, Lido][] = [["numa linha", P(N([CHE, TIA], "feito", "sim"))], ["em duas linhas", P(N(CHE, "feito", "sim"), N(TIA, "feito", "sim"))], ["tirando as duas", P(apaga(CHE), apaga(TIA))]];
const sem = (...nomes: string[]) => Object.fromEntries(Object.entries(ANTES).filter(([k]) => !nomes.includes(k)));
const gastos = async () => (await dela()).bills.map((b) => `${b.conta} ${b.valor}`);
test.before(() => comecar());

for (const [como, lido] of JUNTAS) test(`duas dívidas por um empréstimo só (${como}): entra um, e o desfazer devolve as duas`, async () => {
  await casa(); const r = await diz("troquei o cheque especial e a dívida da tia por um empréstimo de 2400 em 12 de 250", lido);
  assert.deepEqual(await devendo(), { ...sem("Cheque especial", "Empréstimo da tia"), "Empréstimo novo": [2400, 250] });
  assert.match(r, /No lugar delas entrou Empréstimo novo: R\$ 2\.400,00, em 12 de R\$ 250,00/); assert.doesNotMatch(r, /Dívida nova|Uma dívida a menos/); assert.equal(r.match(/entrou /g)?.length, 1);
  await diz("desfazer"); assert.deepEqual(await devendo(), ANTES);
});

test("as duas sem os números: pergunta uma vez, e a resposta grava um empréstimo só", async () => {
  for (const [, lido] of JUNTAS) {
    await casa(); await diz("juntei tudo: troquei o cheque especial e a tia por um empréstimo", lido); assert.deepEqual(await devendo(), ANTES);
    await diz("2400 em 12 de 250"); assert.deepEqual(await devendo(), { ...sem("Cheque especial", "Empréstimo da tia"), "Empréstimo novo": [2400, 250] });
  }
});

test("três por uma, com o dia: a parcela entra uma vez nas contas", async () => {
  await casa(); await diz("troquei o cheque especial, a tia e o consignado por um empréstimo de 8400 em 24 de 480 todo dia 5", P(N([CHE, TIA, CON], "feito", "sim")));
  assert.deepEqual(await devendo(), { Moto: [3200, 320], "Empréstimo novo": [8400, 480] });
  assert.deepEqual((await dela()).recurring.filter((r) => r.valor === 480).map((r) => [r.conta, r.dia, r.parcelas]), [["Empréstimo novo", 5, 24]]);
  await diz("desfazer"); assert.deepEqual(await devendo(), ANTES);
});

test("\"quitei as duas com ele\": nenhuma saiu do bolso, e o empréstimo não entra duas vezes", async () => {
  await casa(); await diz("peguei um empréstimo de 2400 em 12 de 250 e quitei o cheque especial e a tia com ele", P(N([CHE, TIA], "feito", "sim")));
  assert.deepEqual(await devendo(), { ...sem("Cheque especial", "Empréstimo da tia"), "Empréstimo novo": [2400, 250] }); assert.deepEqual(await gastos(), []);
});

test("o número de outra coisa não vira o valor do empréstimo", async () => {
  await casa(); let r = await diz("troquei o cheque especial por um empréstimo em 6 de 290, comprei um celular de 1250", { ...P(N(CHE, "feito", "sim")), acoes: [{ tipo: "gasto", valor: 1250, descricao: "Celular", data: "2026-12-12" }] });
  assert.match(r, /De quanto é o empréstimo novo\?/); assert.deepEqual(await devendo(), ANTES); assert.deepEqual(await gastos(), ["Celular 1250"]);
  await diz("1500"); assert.deepEqual(await devendo(), { ...sem("Cheque especial"), "Empréstimo novo": [1500, 290] });
  await casa(); await diz("troquei o cheque especial por um empréstimo e mandei 300 pra tia", P(N(CHE, "feito", "sim"), pagou(TIA, "300 pago; resto")));
  r = await diz("1500 em 6 de 290"); assert.match(r, /R\$ 1\.500,00, em 6 de R\$ 290,00/); assert.deepEqual(await devendo(), { ...sem("Cheque especial"), "Empréstimo da tia": [600, 0], "Empréstimo novo": [1500, 290] });
});

test("o que é do empréstimo continua sendo lido, mesmo depois de vírgula", async () => {
  for (const f of ["por um empréstimo de R$ 1.500,00, em 6 parcelas de R$ 290,00", "por um empréstimo de 1500, vou pagar 290 por mês em 6 vezes", "por um empréstimo, o gerente fez 1500 em 6 de 290", "por um empréstimo de 1500 e ficou em 6 de 290"]) {
    await casa(); await diz(`troquei o cheque especial ${f}`, P(N(CHE, "feito", "sim"))); assert.deepEqual(await devendo(), { ...sem("Cheque especial"), "Empréstimo novo": [1500, 290] }, f);
  }
});

test("duas trocas na mesma frase: uma não leva os números da outra", async () => {
  await casa(); await diz("troquei o cheque especial por um empréstimo de 1500 em 6 de 290 e a tia por um consignado de 900 em 10 de 100", P(N([CHE, TIA], "feito", "sim")));
  const fica = await devendo(), valores = Object.entries(fica).filter(([k]) => !(k in ANTES)).map(([, v]) => v.join("/")).sort();
  assert.ok(!valores.length || valores.join() === "1500/290,900/100", JSON.stringify(fica)); if (!valores.length) assert.deepEqual(fica, ANTES);
});

test("um número por resposta: o valor não conta também como parcela", async () => {
  await casa(); await diz("troquei o cheque especial por um empréstimo", P(N(CHE, "feito", "sim")));
  assert.match(await diz("1500"), /Em quantas parcelas é o empréstimo novo, e de quanto cada uma\?/); assert.match(await diz("6"), /De quanto é cada parcela do empréstimo novo\?/);
  await diz("290"); assert.deepEqual(await devendo(), { ...sem("Cheque especial"), "Empréstimo novo": [1500, 290] }); assert.deepEqual(await gastos(), []);
});

test("a resposta de outra pergunta não vira o valor do empréstimo", async () => {
  for (const resposta of ["900", "foram 900", "900 reais"]) {
    await casa(); await diz("quitei a tia e troquei o cheque especial por um empréstimo", P(N(TIA, "feito", "sim"), N(CHE, "feito", "sim")));
    assert.match(await diz(resposta), /De quanto é o empréstimo novo, em quantas parcelas/); assert.deepEqual(await devendo(), sem("Empréstimo da tia"));
    await diz("1500 em 6 de 290"); assert.deepEqual(await devendo(), { ...sem("Empréstimo da tia", "Cheque especial"), "Empréstimo novo": [1500, 290] }, resposta); assert.deepEqual(await gastos(), ["Dívida: Empréstimo da tia 900"]);
  }
});

test("a dívida perdoada na mesma frase não entra na troca", async () => {
  for (const lido of [P(N(TIA, "feito", "sim; sem dinheiro"), N(CHE, "feito", "sim")), P(apaga(TIA), N(CHE, "feito", "sim"))]) {
    await casa(); const r = await diz("a tia perdoou a dívida e troquei o cheque especial por um empréstimo de 1500 em 6 de 290", lido);
    assert.deepEqual(await devendo(), { ...sem("Empréstimo da tia", "Cheque especial"), "Empréstimo novo": [1500, 290] }); assert.doesNotMatch(r, /No lugar delas/);
  }
});
