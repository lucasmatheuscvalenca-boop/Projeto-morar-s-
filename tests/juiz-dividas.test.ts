// O que o Juiz achou lendo como cliente: o mesmo dinheiro duas vezes, a dívida de 6.000 quitada com 100 e o empréstimo novo que sumia. Dados inventados.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { N, P, casa, comoEsta, devendo, pagou } from "./dividas-base";
import { comecar, diz, titulos, type Lido } from "./gastos-base";

const CON = "D1 Consignado", MOT = "D2 Moto", TIA = "D3 Empréstimo da tia", CHE = "D4 Cheque especial", C41 = "C41 Consignado";
const TIA_300: [string, Lido] = ["mandei 300 pra tia", P(pagou(TIA, "300 pago; resto"))];
const falta = async (n: string) => (await devendo())[n]?.[0] ?? null;
before(() => comecar());

test("'não, foi pra moto': os 300 mudam de dívida, e não saem duas vezes", async () => {
  for (const [f, dele, resta, saiu, l] of [
    ["não, foi pra moto", "Moto", 2900, 300, P(pagou(MOT, "300 pago; resto"))], ["não, foi pra moto", "Moto", 2900, 300, null], ["não foi a tia, foi a moto", "Moto", 2900, 300, null],
    ["na verdade foi 300 pro cheque especial", "Cheque especial", 1200, 300, P(pagou(CHE, "300 pago; resto"))], ["errei, era do cheque especial", "Cheque especial", 1200, 300, null], ["não, foi 250 pro cheque", "Cheque especial", 1250, 250, null],
  ] as [string, string, number, number, Lido][]) {
    await casa(); const era = (await comoEsta()).saldo!; await diz(...TIA_300); const meio = await comoEsta();
    assert.match(await diz(f, l), new RegExp(`^Troquei: era do Empréstimo da tia, agora é d[oa] ${dele}`), f);
    const e = await comoEsta(); assert.deepEqual([await falta("Empréstimo da tia"), await falta(dele), e.saldo, e.gastos.length], [900, resta, era - saiu, 1], f);
    await diz("desfazer", null); assert.deepEqual(await comoEsta(), meio, f); await diz("desfazer", null); assert.equal((await comoEsta()).saldo, era, f);
  }
});
test("o que não dá para trocar daqui, o app diz, e o dinheiro não sai de novo", async () => {
  for (const [f, l] of [["não, foi pro consignado", P(pagou(CON, "300 pago; resto"))], ["não, foi pro dentista", { acoes: [{ tipo: "gasto", valor: 300, descricao: "Dentista", data: "2026-12-12" }] }]] as [string, Lido][]) {
    await casa(); await diz(...TIA_300); const meio = await comoEsta(); assert.match(await diz(f, l), /^Não mudei nada: os R\$ 300,00 estão no Empréstimo da tia\. Manda desfazer e me conta de novo/, f); assert.deepEqual(await comoEsta(), meio, f);
  }
  // (e estes não são a mesma coisa: outro pagamento, e uma conta que ela não pagou)
  await casa(); await diz(...TIA_300); await diz("mandei 300 pra moto", P(pagou(MOT, "300 pago; resto"))); assert.deepEqual([await falta("Empréstimo da tia"), await falta("Moto")], [600, 2900]);
  await casa(); await diz(...TIA_300); await diz("não paguei a moto", null); assert.equal(await falta("Empréstimo da tia"), 600);
});
test("'opa, quitei com 650' troca os 600, e 'quitei com 650' solto não", async () => {
  for (const f of ["opa, quitei com 650", "não, foi por 650", "foi com 650"]) {
    await casa(); const era = (await comoEsta()).saldo!; await diz("quitei a tia com 600", P(N(TIA, "feito", "sim"), N(TIA, "valor", "600")));
    assert.match(await diz(f, null), /^Troquei: era R\$ 600,00, agora é R\$ 650,00\./, f); assert.deepEqual([(await comoEsta()).saldo, await falta("Empréstimo da tia")], [era - 650, null], f);
  }
});
test("'paguei a parcela e mais 100' não quita os 6.000, lido de qualquer jeito", async () => {
  for (const f of ["paguei a parcela do consignado e mais 100", "paguei a parcela do consignado e 100 a mais"]) for (const l of [
    P(N(CON, "feito", "sim"), pagou(CON, "100 pago; resto")), P(N(CON, "feito", "sim"), pagou(CON, "100 a mais pago; resto")), P(N(C41, "feito", "sim"), pagou(CON, "100 pago; resto")), P(pagou(CON, "parcela pago; 100 pago; resto")),
    P(pagou(CON, "parcela pago; resto"), pagou(CON, "100 pago; resto")), P(pagou(CON, "400 pago; 100 pago; resto")), P(pagou(CON, "parcela pago; resto")),
  ]) {
    await casa(); const era = await comoEsta(), r = await diz(f, l); assert.match(r, /^Anotei: Consignado: R\$ 400,00 da parcela de dezembro e R\$ 100,00 a mais\./, JSON.stringify(l));
    assert.deepEqual([await falta("Consignado"), (await comoEsta()).saldo], [5620, era.saldo! - 500]); await diz("desfazer", null); assert.deepEqual(await comoEsta(), era);
  }
  // (o que ela disse de outra dívida, ou de outro gasto, não é da parcela; e quem quitou, quitou)
  await casa(); await diz("paguei a parcela do consignado e 100 da tia", P(N(CON, "feito", "sim"), pagou(TIA, "100 pago; resto"))); assert.deepEqual([await falta("Consignado"), await falta("Empréstimo da tia")], [5720, 800]);
  await casa(); await diz("quitei o consignado com 5000", P(N(CON, "feito", "sim"), N(CON, "valor", "5000"))); assert.equal(await falta("Consignado"), null);
});
test("'paguei duas parcelas' são 800, e não R$ 2,00", async () => {
  for (const para of ["2 parcelas pago; resto", "duas parcelas pago; resto", "2x400 pago; resto", "parcela pago; parcela pago; resto", "parcela pago; resto", "800 pago; resto"]) {
    await casa(); const era = (await comoEsta()).saldo!; assert.match(await diz("paguei duas parcelas do consignado", P(pagou(CON, para))), /R\$ 400,00 da parcela de dezembro e R\$ 400,00 a mais/, para);
    await diz("[Pode anotar]"); assert.deepEqual([await falta("Consignado"), (await comoEsta()).saldo], [5320, era - 800], para);
  }
});
test("trocar por um empréstimo, dito de outro jeito: o novo entra, e nunca some com a velha", async () => {
  for (const f of ["quitei o cheque especial com um empréstimo de 1500 em 6 de 290", "juntei o cheque especial num empréstimo de 1500 em 6 de 290", "o cheque especial virou um empréstimo de 1500 em 6 de 290", "transformei o cheque especial em empréstimo de 1500, 6 de 290"]) {
    await casa(); const era = (await comoEsta()).saldo; await diz(f, P(N(CHE, "feito", "sim"))); assert.deepEqual([await falta("Cheque especial"), (await devendo())["Empréstimo novo"], (await comoEsta()).saldo], [null, [1500, 290], era], f);
  }
  for (const f of ["juntei o cheque especial e a tia num empréstimo de 2400 em 12 de 250", "quitei o cheque especial e a tia com um empréstimo de 2400 em 12 de 250"]) {
    await casa(); await diz(f, P(N(CHE, "feito", "sim"), N(TIA, "feito", "sim"))); assert.deepEqual(await devendo(), { Consignado: [6000, 400], Moto: [3200, 320], "Empréstimo novo": [2400, 250] }, f);
  }
  // sem dizer de quanto é: pergunta, e não diz "uma dívida a menos"
  await casa(); await diz("renegociei o cheque especial: agora são 6 de 290", P(N(CHE, "feito", "sim"))); assert.match(await diz("[Não foi do meu bolso]"), /^Ainda não mudei nada\. De quanto é o empréstimo novo\? Em 6 de R\$ 290,00/); assert.equal(await falta("Cheque especial"), 1500);
  await diz("[R$ 1.500,00]"); assert.deepEqual([await falta("Cheque especial"), (await devendo())["Empréstimo novo"]], [null, [1500, 290]]);
  // e quem pagou do bolso continua quitando
  await casa(); await diz("quitei o cheque especial", P(N(CHE, "feito", "sim"))); assert.deepEqual(titulos(), ["R$ 1.500,00", "Não foi do meu bolso", "Deixa como está"]); assert.match(await diz("[Não foi do meu bolso]"), /Uma dívida a menos!/);
});
test("uma dívida que não está aqui: a resposta não fala de ITENS", async () => {
  await casa(); const r = await diz("o empréstimo do banco agora tá em 700", P(N("D9 Empréstimo do banco", "valor", "700"))); assert.doesNotMatch(r, /ITENS|D9/);
});
test("'ah, paguei 200 da moto' é outro pagamento, e o da tia fica", async () => {
  for (const [f, v] of [["ah, paguei 200 da moto", 200], ["opa, paguei 200 da moto", 200], ["ah, e mandei 200 pra moto", 200], ["aliás, paguei 200 da moto", 200], ["ah, paguei 300 da moto", 300]] as [string, number][]) {
    await casa(); const era = (await comoEsta()).saldo!; await diz(...TIA_300); await diz(f, P(pagou(MOT, `${v} pago; resto`)));
    assert.deepEqual([await falta("Empréstimo da tia"), await falta("Moto"), (await comoEsta()).saldo], [600, 3200 - v, era - 300 - v], f);
  }
  for (const f of ["ah, e a moto", "opa, paguei a moto"]) { await casa(); await diz(...TIA_300); const meio = await comoEsta(); await diz(f, null); assert.deepEqual(await comoEsta(), meio, f); }
  await casa(); await diz(...TIA_300); await diz("ah, 300 do dentista", { acoes: [{ tipo: "gasto", valor: 300, descricao: "Dentista", data: "2026-12-12" }] }); assert.equal((await comoEsta()).gastos.length, 2);
  // (e com "foi", "era" ou "é", é o mesmo dinheiro)
  for (const f of ["opa, foi pra moto", "ah, era da moto", "opa, é da moto"]) { await casa(); await diz(...TIA_300); assert.match(await diz(f, null), /^Troquei: era do Empréstimo da tia, agora é da Moto/, f); }
});
test("'a parcela e mais 100 pra tia': os 100 saem uma vez só", async () => {
  const gasto = (descricao: string): any => ({ acoes: [{ tipo: "gasto", valor: 100, descricao, data: "2026-12-12" }] });
  for (const p of [N(CON, "feito", "sim"), N(C41, "feito", "sim"), pagou(CON, "parcela pago; resto")]) for (const [fim, l, tia] of [["pra tia", P(p, pagou(TIA, "100 pago; resto")), 800], ["no mercado", { ...P(p), ...gasto("Mercado") }, 900], ["pro rui", { ...P(p), ...gasto("Rui") }, 900]] as [string, Lido, number][]) {
    await casa(); const era = (await comoEsta()).saldo!; await diz(`paguei a parcela do consignado e mais 100 ${fim}`, l);
    assert.deepEqual([await falta("Consignado"), await falta("Empréstimo da tia"), (await comoEsta()).saldo], [5720, tia, era - 500], fim);
  }
});
test("'já paguei 15 parcelas' não quita os 6.000 sem perguntar", async () => {
  await casa(); const era = await comoEsta(); assert.match(await diz("já paguei 15 parcelas do consignado", P(pagou(CON, "15 parcelas pago; resto"))), /^Que bom! Saíram os R\$ 6\.000,00/); assert.deepEqual(await comoEsta(), era);
});
test("com 'Primo' e 'Primo Beto': o nome inteiro troca, e só 'primo' não faz os 300 saírem duas vezes", async () => {
  const dois = (d: any) => { for (const [id, nome, saldo] of [["pri", "Primo", 400], ["bet", "Primo Beto", 700]]) d.dividas.push({ ...d.dividas[2], id: `div-${id}`, nome, saldo, comeco: saldo }); };
  await casa(undefined, dois); await diz(...TIA_300); assert.match(await diz("não, foi pro primo beto", P(pagou("D6 Primo Beto", "300 pago; resto"))), /^Troquei: era do Empréstimo da tia, agora é do Primo Beto/);
  assert.deepEqual([await falta("Empréstimo da tia"), await falta("Primo"), await falta("Primo Beto")], [900, 400, 400]);
  await casa(undefined, dois); await diz(...TIA_300); const meio = await comoEsta(); assert.match(await diz("não, foi pro primo", P(pagou("D5 Primo", "300 pago; resto"))), /^Não mudei nada: os R\$ 300,00 estão no Empréstimo da tia/); assert.deepEqual(await comoEsta(), meio);
});
test("quem disse 'a parcela' não quitou: 'e mais 100 hoje' não fecha os 6.000, de nenhum jeito", async () => {
  const le = (v: string) => P(N(CON, "feito", "sim"), pagou(CON, `${v} pago; resto`));
  for (const f of ["e mais 100 hoje", "e mais 100 ontem", "e dei mais 100", "e mais uns 100", "e 100 pra abater", "e mais 100 de adiantamento", "+ 100", "e mais 100 que sobrou"]) {
    await casa(); const era = await comoEsta(); await diz(`paguei a parcela do consignado ${f}`, le("100")); assert.deepEqual([await falta("Consignado"), (await comoEsta()).saldo], [5620, era.saldo! - 500], f);
    await diz("desfazer", null); assert.deepEqual(await comoEsta(), era, f);
  }
  for (const [f, l, resta, saiu] of [["acabei de pagar a parcela do consignado e mais 100", le("100"), 5620, 500], ["paguei a parcela do consignado, deu 430", le("430"), 5690, 430], ["paguei 400 da parcela do consignado", le("400"), 5720, 400], ["paguei a parcela da moto e a do consignado e mais 100 hoje", P(N(MOT, "feito", "sim"), N(CON, "feito", "sim"), pagou(CON, "100 pago; resto")), 5620, 500], ["paguei 250 da parcela do consignado", le("250"), 5750, 250], ["paguei a parcela do consignado e faltam 5500", P(N(CON, "feito", "sim"), N(CON, "valor", "5500")), 5500, 400]] as [string, Lido, number, number][]) {
    await casa(); const era = (await comoEsta()).saldo!; await diz(f, l); assert.deepEqual([await falta("Consignado"), (await comoEsta()).saldo], [resta, era - saiu], f);
  }
});
