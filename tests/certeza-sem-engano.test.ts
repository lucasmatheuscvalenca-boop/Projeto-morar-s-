// O acerto do que acabou de entrar e o "deixa como tava" (modo teste): o dia não é o cartão, um gasto novo não troca o de antes, o que já voltou não
// entra de novo, e a resposta não diz que ficou tudo como estava quando uma parte foi anotada.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { casa, comoEsta, devendo, N, P, pagou } from "./dividas-base";
import { comecar, dela, diz, gasto, type Lido } from "./gastos-base";

const CON = "D1 Consignado", TIA = "D3 Empréstimo da tia", CHE = "D4 Cheque especial";
const ANTES = { Consignado: [6000, 400], Moto: [3200, 320], "Empréstimo da tia": [900, 0], "Cheque especial": [1500, 0] } as Record<string, number[]>;
const sem = (...n: string[]) => Object.fromEntries(Object.entries(ANTES).filter(([k]) => !n.includes(k)));
const umCartao = (d: Parameters<NonNullable<Parameters<typeof casa>[1]>>[0]) => { d.settings.cartoes = []; d.bills = [gasto(1, "Padaria", 12, "2026-12-01")]; };
const bills = async () => (await dela()).bills.filter((b) => b.conta !== "Padaria").map((b) => `${b.conta} ${b.valor} ${b.month}-${String(b.dia).padStart(2, "0")}${b.noCartao ? " cartão" : ""}`);
const TIA_300 = ["mandei 300 pra tia", P(pagou(TIA, "300 pago; resto"))] as const, GASTO = (v: number): Lido => ({ acoes: [{ tipo: "gasto", valor: v, descricao: "Gasto", data: "2026-12-12" }] });
before(() => comecar());

test("'foi no dia 10' é o dia, e não o cartão: o dinheiro continua tendo saído da conta", async () => {
  for (const [f, dia] of [["foi no dia 10", "2026-12-10"], ["não, foi no dia 5", "2026-12-05"], ["foi no domingo passado", "2026-12-06"], ["foi no dia 30", "2026-11-30"]] as const) {
    await casa(undefined, umCartao); await diz(...TIA_300); await diz(f, null);
    assert.deepEqual(await bills(), [`Dívida: Empréstimo da tia 300 ${dia}`], f); assert.deepEqual((await devendo())["Empréstimo da tia"], [600, 0], f);
  }
  await casa(undefined, umCartao); await diz(...TIA_300); await diz("foi no cartão", null);
  assert.deepEqual(await bills(), ["Dívida: Empréstimo da tia 300 2026-12-12 cartão"]);
});

test("'gastei 50' depois de um pagamento é outro gasto; 'não, foram 50' é o acerto", async () => {
  for (const f of ["gastei 50", "paguei 50", "mandei 50", "e 50"]) for (const lido of [GASTO(50), null]) {
    await casa(); await diz(...TIA_300); await diz(f, lido);
    assert.deepEqual((await devendo())["Empréstimo da tia"], [600, 0], f); assert.deepEqual((await bills()).map((b) => b.match(/\d+/)![0]), ["300", "50"], f);
  }
  for (const f of ["não, foram 50", "foram 50", "errei, paguei 50", "o certo é 50"]) { await casa(); await diz(...TIA_300); await diz(f, null); assert.deepEqual([(await devendo())["Empréstimo da tia"], (await bills()).length], [[850, 0], 1], f); }
});

test("o que já voltou não entra de novo quando ela repete o nome", async () => {
  const juntas = ["paguei 200 da tia e 300 do cheque", P(pagou(TIA, "200 pago; resto"), pagou(CHE, "300 pago; resto"))] as const;
  await casa(); await diz(...juntas); await diz("deixa como tava"); assert.deepEqual(await devendo(), ANTES);
  for (const f of ["a tia deixa como tava", "o cheque especial deixa como tava"]) { assert.match(await diz(f), /como era antes\. Não mudei nada\./, f); assert.deepEqual([await devendo(), await bills()], [ANTES, []], f); }
  await casa(); await diz(...juntas); await diz("a tia deixa como tava");
  assert.match(await diz("a tia deixa como tava"), /já está como era antes\. Não mudei nada\./);
  assert.deepEqual([await devendo(), await bills()], [{ ...ANTES, "Cheque especial": [1200, 0] }, ["Dívida: Cheque especial 300 2026-12-12"]]);
  await diz("o cheque deixa como tava"); assert.deepEqual([await devendo(), await bills()], [ANTES, []]);
});

test("trocou por um empréstimo e o app pediu o dia da parcela: 'deixa como estava' e 'cancela' desfazem a troca", async () => {
  for (const f of ["deixa como estava", "o cheque especial deixa como estava", "volta a dívida do cheque especial", "cancela"]) {
    await casa(); const era = await comoEsta(); await diz("troquei o cheque especial por um empréstimo de 1500 em 6 de 290", P(N(CHE, "feito", "sim")));
    assert.deepEqual(await devendo(), { ...sem("Cheque especial"), "Empréstimo novo": [1500, 290] }); const r = await diz(f);
    assert.match(r, /está de volta: faltam R\$ 1\.500,00/, f); assert.deepEqual(await comoEsta(), era, f);
  }
});

test("uma parte foi anotada e a outra tem pergunta: deixar como está não diz que ficou tudo como estava", async () => {
  for (const f of ["[Deixa como está]", "deixa como estava", "cancela"]) {
    await casa(); await diz("mandei 700 pra tia, quitei o cheque especial", P(pagou(TIA, "700 pago; resto"), N(CHE, "feito", "sim")));
    assert.match(await diz(f), /isso ficou como estava\. O que eu já tinha anotado continua\./, f); assert.deepEqual(await devendo(), { ...ANTES, "Empréstimo da tia": [200, 0] }, f);
  }
  await casa(); await diz("quitei o cheque especial", P(N(CHE, "feito", "sim"))); assert.match(await diz("[Deixa como está]"), /ficou tudo como estava/);
});

test("'a parcela e mais 100' não quita a dívida inteira com 100 reais", async () => {
  for (const f of ["paguei a parcela do consignado e mais 100", "paguei 100 a mais do consignado e a parcela"]) {
    await casa(); await diz(f, P(N(CON, "feito", "sim"), pagou(CON, "100 a mais pago; resto")));
    assert.deepEqual([await devendo(), await bills()], [{ ...ANTES, Consignado: [5620, 400] }, ["Dívida: Consignado 100 2026-12-12"]], f);
  }
});

test("duas dívidas trocadas por dois empréstimos na mesma mensagem: entram os dois", async () => {
  await casa(); const era = await comoEsta();
  await diz("troquei o cheque especial por um empréstimo de 1500 em 6 de 290 e a tia por um empréstimo de 900 em 5 de 200", P(N(CHE, "feito", "sim"), N(TIA, "feito", "sim")));
  assert.deepEqual(await devendo(), { ...sem("Cheque especial", "Empréstimo da tia"), "Empréstimo novo": [1500, 290], "Empréstimo 2": [900, 200] });
  assert.equal(new Set((await dela()).dividas!.map((x) => x.id)).size, 4); await diz("desfazer"); assert.deepEqual(await comoEsta(), era);
});
