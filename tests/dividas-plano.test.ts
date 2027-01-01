// Mudar o que ela deve, dito de qualquer jeito, no modo teste e com um cérebro de mentira: um teste por item. Casa em dividas-base.ts.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, diz, pedido, titulos } from "./gastos-base";
import { apaga, casa, comoEsta, N, P, pagou } from "./dividas-base";

const CON = "D1 Consignado", MOT = "D2 Moto", TIA = "D3 Empréstimo da tia", CHE = "D4 Cheque especial", C41 = "C41 Consignado", C42 = "C42 Moto";
const LIVRE = 2880, SALDO = 8560, DEVE = { Consignado: [6000, 400], Moto: [3200, 320], "Empréstimo da tia": [900, 0], "Cheque especial": [1500, 0] } as Record<string, number[]>;
before(comecar);
/** Diz numa casa nova, confere quem ela deve, o livre dos quatro meses e o saldo, e que o "desfazer" devolve tudo. */
async function confere(frase: string, lido: Parameters<typeof diz>[1], texto: RegExp, deve: Record<string, number[] | undefined>, livre: number[], saldo: number, ...respostas: string[]) {
  await casa(); const antes = await comoEsta(); let t = await diz(frase, lido);
  for (const r of respostas) { assert.deepEqual(await comoEsta(), antes, `"${frase}": perguntou e já mexeu`); t = await diz(r); }
  assert.match(t.replace(/\u00a0/g, " "), texto, frase);
  const agora = await comoEsta(), certo = Object.fromEntries(Object.entries({ ...DEVE, ...deve }).filter(([, v]) => v));
  assert.deepEqual(agora.devendo, certo, frase); assert.deepEqual(agora.livre, livre, `livre: ${frase}`); assert.equal(agora.saldo, saldo, `saldo: ${frase}`);
  if (JSON.stringify(agora) !== JSON.stringify(antes)) { assert.match(await diz("desfazer"), /^Desfeito/); assert.deepEqual(await comoEsta(), antes, `desfazer: ${frase}`); }
  return { t, agora };
}
const igual = [LIVRE, LIVRE, LIVRE, LIVRE];

test("quanto falta: diz como era e como ficou, com quando acaba, e a conta da parcela acaba no mesmo mês", async () => {
  const { agora } = await confere("olha, do consignado agora eu devo 5400", P(N(CON, "valor", "5400")), /^Mudei: Consignado: faltavam R\$ 6\.000,00, agora faltam R\$ 5\.400,00\. Com a parcela de R\$ 400,00, acaba em março de 2028\.$/, { Consignado: [5400, 400] }, igual, SALDO);
  assert.ok(agora.contas.includes("Consignado 400 dia 20 18x"));
  await confere("ela me emprestou mais 300, a minha tia", P(N(TIA, "valor", "+300")), /faltavam R\$ 900,00, agora faltam R\$ 1\.200,00/, { "Empréstimo da tia": [1200, 0] }, igual, SALDO);
  await confere("devo 1500 no cheque especial", P(N(CHE, "valor", "1500")), /^Cheque especial já está assim: faltam R\$ 1\.500,00\.$/, {}, igual, SALDO);
  await casa(); await diz("do consignado agora eu devo 5400", P(N(CON, "valor", "5400")));
  assert.match(await diz("deixa como tava"), /Da dívida Consignado faltam R\$\s6\.000,00 de novo/);
});
test("o valor da parcela: na conta que o app criou e na que já era dela, a dívida e a conta andam juntas", async () => {
  await confere("a parcela do consignado subiu pra 450", P(N(CON, "valor", "parcela 450")), /^Mudei: Consignado: a parcela vai de R\$ 400,00 para R\$ 450,00\. Com a parcela de R\$ 450,00, acaba em março de 2028\.$/, { Consignado: [6000, 450] }, [2830, 2830, 2830, 2830], SALDO);
  await confere("a parcela da moto agora é 340", P(N(MOT, "valor", "parcela 340")), /^Mudei: Moto: de R\$ 320,00 para R\$ 340,00, de janeiro em diante/, { Moto: [3200, 340] }, [LIVRE, 2860, 2860, 2860], SALDO);
  // (o cérebro escolheu a conta, e não a dívida: dá no mesmo)
  await confere("consignado agora é 380 todo mês", P(N(C41, "valor", "380", "daqui_em_diante")), /a parcela vai de R\$ 400,00 para R\$ 380,00/, { Consignado: [6000, 380] }, [2900, 2900, 2900, 2900], SALDO);
  await confere("a parcela da moto agora é 340", P(N(C42, "valor", "340", "daqui_em_diante")), /de R\$ 320,00 para R\$ 340,00/, { Moto: [3200, 340] }, [LIVRE, 2860, 2860, 2860], SALDO);
});
test("o dia da parcela muda na conta; a dívida sem parcela nas contas diz o que falta", async () => {
  const { agora } = await confere("a parcela do consignado vence dia 25", P(N(CON, "dia", "25")), /do dia 20 para 25 de dezembro, de dezembro em diante/, {}, igual, SALDO);
  assert.ok(agora.contas.includes("Consignado 400 dia 25 20x"));
  await confere("o cheque especial é dia 15", P(N(CHE, "dia", "15")), /^Certo, Cheque especial segue com R\$ 1\.500,00\. O dia eu ainda não guardo: se for uma parcela de todo mês, me diz o valor dela e o dia\.$/, {}, igual, SALDO);
});
test("quantas faltam: a conta acaba no mês certo; se não bate com o que falta, ela decide", async () => {
  const a = await confere("da moto só faltam 9 parcelas", P(N(MOT, "valor", "9x")), /^Mudei: Moto: faltam 9 parcelas\. Faltavam R\$ 3\.200,00, agora faltam R\$ 2\.880,00\. Com a parcela de R\$ 320,00, acaba em setembro de 2027\.$/, { Moto: [2880, 320] }, igual, SALDO);
  assert.ok(a.agora.contas.includes("Moto 320 dia 8 19x"));
  await confere("ainda tem 10 parcelas de 350 da moto", P(N(MOT, "valor", "10x350")), /a parcela vai de R\$ 320,00 para R\$ 350,00, de janeiro de 2027 em diante e faltam 10 parcelas/, { Moto: [3500, 350] }, [LIVRE, 2850, 2850, 2850], SALDO);
  await casa(); const t = await diz("faltam 6 parcelas da moto", P(N(MOT, "valor", "6x")));
  assert.match(t, /^Ainda não mudei nada\. 6 parcelas de R\$\s320,00 são R\$\s1\.920,00, e aqui faltam R\$\s3\.200,00 da Moto\. Mudo o que falta para R\$\s1\.920,00\?$/);
  await confere("faltam 6 parcelas da moto", P(N(MOT, "valor", "6x")), /faltam 6 parcelas/, { Moto: [1920, 320] }, igual, SALDO, "sim");
  await confere("faltam 5 parcelas do cheque especial", P(N(CHE, "valor", "5x")), /a parcela é de R\$ 350,00 e faltam 5 parcelas/, { "Cheque especial": [1500, 350] }, igual, SALDO, "350");
});
test("o nome novo vai para a dívida, para a conta e para o que já foi pago, e a parcela paga depois ainda desce a dívida", async () => {
  await casa(); await diz("mandei 700 a mais pro consignado", P(pagou(CON, "700 a mais pago")));
  const t = await diz("esse consignado na verdade é o empréstimo do banco", P(N(CON, "nome", "Empréstimo do banco"))), e = await comoEsta();
  assert.match(t, /^Mudei: Consignado: agora é Empréstimo do banco, e a conta da parcela também\.$/);
  assert.deepEqual([e.devendo["Empréstimo do banco"], e.devendo.Consignado], [[5300, 400], undefined]); assert.deepEqual(e.gastos, ["Dívida: Empréstimo do banco 700 2026-12"]);
  assert.match(await diz("a do banco eu já acertei", P(N("C41 Empréstimo do banco", "feito", "sim"))), /^Anotei: Empréstimo do banco/);
  assert.deepEqual((await comoEsta()).devendo["Empréstimo do banco"], [5006, 400]); // 5.300 × 1,02 − 400
  await casa(); const antes = await comoEsta(); await diz("a moto chama biz", P(N(C42, "nome", "Biz")));
  assert.deepEqual((await comoEsta()).devendo.Biz, [3200, 320]);
  assert.match((await diz("desfazer")), /^Desfeito\. Biz voltou a se chamar Moto\.$/); assert.deepEqual(await comoEsta(), antes);
});
test("pagar a parcela, pela dívida ou pela conta: sai do saldo uma vez, e a dívida desce sem os juros", async () => {
  const diz1 = /^Anotei: Consignado \(R\$ 400,00\): paga\.\nDívida Consignado: faltam R\$ 5\.720,00 \(R\$ 120,00 da parcela foram juros\)\.$/;
  await confere("já acertei a parcela do consignado viu", P(pagou(CON, "parcela pago; resto")), diz1, { Consignado: [5720, 400] }, igual, SALDO - 400);
  await confere("já acertei a parcela do consignado viu", P(N(C41, "feito", "sim")), diz1, { Consignado: [5720, 400] }, igual, SALDO - 400);
  await confere("já acertei a parcela do consignado viu", P(pagou(CON, "parcela pago; resto"), N(C41, "feito", "sim")), diz1, { Consignado: [5720, 400] }, igual, SALDO - 400);
  for (const mais of [[], [N(C41, "feito", "sim")], [pagou(C41, "150 pago; resto")]]) await confere("dei 150 no consignado, o resto depois", P(pagou(CON, "150 pago; resto"), ...mais), /pagos R\$ 150,00, faltam R\$ 250,00[^\n]*\nDívida Consignado: faltam R\$ 5\.850,00\.$/, { Consignado: [5850, 400] }, igual, SALDO - 150);
  await confere("paguei a parcela do consignado e agora falta 5500", P(pagou(CON, "parcela pago"), N(CON, "valor", "5500")), /R\$ 400,00 da parcela de dezembro, paga\. Faltavam R\$ 6\.000,00, agora faltam R\$ 5\.500,00/, { Consignado: [5500, 400] }, igual, SALDO - 400);
  // foi engano: não tinha pago
  await confere("a parcela da moto eu não paguei não", P(N(C42, "feito", "nao")), /voltou para o que falta pagar\.\nDívida Moto: faltam R\$ 3\.520,00 de novo\.$/, { Moto: [3520, 320] }, igual, SALDO + 320);
});
test("pagar a mais: o que passa da parcela desce a dívida inteiro, e a parcela já paga pergunta de que mês é", async () => {
  await confere("mandei 700 a mais no consignado", P(pagou(CON, "700 a mais pago")), /^Anotei: Consignado: você pagou R\$ 700,00 a mais\. Faltavam R\$ 6\.000,00, agora faltam R\$ 5\.300,00\. Com a parcela de R\$ 400,00, acaba em março de 2028\.$/, { Consignado: [5300, 400] }, [LIVRE - 700, LIVRE, LIVRE, LIVRE], SALDO - 700);
  await confere("então, mandei novecentos reais pro consignado", P(pagou(CON, "900 pago")), /^Anotei: Consignado: R\$ 400,00 da parcela de dezembro e R\$ 500,00 a mais\. Faltavam R\$ 6\.000,00, agora faltam R\$ 5\.220,00/, { Consignado: [5220, 400] }, [LIVRE - 500, LIVRE, LIVRE, LIVRE], SALDO - 900);
  await confere("dei 200 pra minha tia do que eu devo", P(pagou(TIA, "200 pago; resto")), /^Anotei: Empréstimo da tia: você pagou R\$ 200,00\. Faltavam R\$ 900,00, agora faltam R\$ 700,00\.$/, { "Empréstimo da tia": [700, 0] }, [LIVRE - 200, LIVRE, LIVRE, LIVRE], SALDO - 200);
  await casa(); assert.match(await diz("mandei mais 320 na moto", P(pagou(MOT, "320 pago; resto"))), /^Ainda não mudei nada\. A parcela de dezembro da Moto já está paga\. Os R\$\s320,00 são a de janeiro, ou foram a mais\?$/);
  assert.deepEqual(titulos(), ["A de janeiro", "Foi a mais", "Deixa como está"]);
  await confere("mandei mais 320 na moto", P(pagou(MOT, "320 pago; resto")), /R\$ 320,00 da parcela de janeiro, paga/, { Moto: [2880, 320] }, igual, SALDO - 320, "[A de janeiro]");
  await confere("mandei mais 320 na moto", P(pagou(MOT, "320 pago; resto")), /você pagou R\$ 320,00 a mais/, { Moto: [2880, 320] }, [LIVRE - 320, LIVRE, LIVRE, LIVRE], SALDO - 320, "[Foi a mais]");
  await confere("mandei os 900 da tia", P(pagou(TIA, "900 pago")), /Era o que faltava: essa dívida acabou, uma a menos!$/, { "Empréstimo da tia": undefined }, [LIVRE - 900, LIVRE, LIVRE, LIVRE], SALDO - 900);
});
test("quitar: o que sai do saldo é o que ela pagou, a parcela sai das contas, e sem o valor o app pergunta", async () => {
  await confere("quitei o consignado, me deram 1800 de desconto", P(N(CON, "feito", "sim"), N(CON, "valor", "-1800")), /^Anotei: Consignado quitado com R\$ 4\.200,00 \(faltavam R\$ 6\.000,00, R\$ 1\.800,00 de desconto\)\. Uma dívida a menos! A parcela de R\$ 400,00 sai das contas, já neste mês\.$/, { Consignado: undefined }, [LIVRE - 4200 + 400, 3280, 3280, 3280], SALDO - 4200);
  // (o cérebro pôs os 1.800 como o que ela pagou: a frase diz que foi o desconto)
  await confere("quitei o consignado, me deram 1800 de desconto", P(N(CON, "feito", "sim"), N(CON, "valor", "1800")), /quitado com R\$ 4\.200,00/, { Consignado: undefined }, [LIVRE - 4200 + 400, 3280, 3280, 3280], SALDO - 4200);
  await confere("quitei a moto por 2800", P(N(MOT, "feito", "sim"), N(MOT, "valor", "2800")), /^Anotei: Moto quitada com R\$ 2\.800,00 .*A parcela de R\$ 320,00 sai das contas\.$/, { Moto: undefined }, [LIVRE - 2800, 3200, 3200, 3200], SALDO - 2800);
  await casa(); assert.match(await diz("ufa, zerei o cheque especial", P(N(CHE, "valor", "0"))), /^Que bom! Saíram os R\$\s1\.500,00 que faltavam do Cheque especial\? Se foi outro valor, mande só o número\.$/);
  for (const r of ["1.450", "foram 1450", "1450 reais"]) await confere("ufa, zerei o cheque especial", P(N(CHE, "valor", "0")), /quitado com R\$ 1\.450,00/, { "Cheque especial": undefined }, [LIVRE - 1450, LIVRE, LIVRE, LIVRE], SALDO - 1450, r);
  await confere("ufa, zerei o cheque especial", P(N(CHE, "feito", "sim")), /quitado com R\$ 1\.500,00/, { "Cheque especial": undefined }, [LIVRE - 1500, LIVRE, LIVRE, LIVRE], SALDO - 1500, "[R$ 1.500,00]");
  await confere("ufa, zerei o cheque especial", P(N(CHE, "feito", "sim")), /^Certo, ficou tudo como estava\.$/, {}, igual, SALDO, "deixa como está");
});
test("a que nunca existiu sai com a parcela; a conta que já era dela, só se ela quiser; \"tira\" pergunta se acabou", async () => {
  await confere("eu não peguei esse consignado", P(apaga(CON)), /^Tirei Consignado das suas dívidas, e a parcela de R\$ 400,00, das contas \(faltavam R\$ 6\.000,00\)\.$/, { Consignado: undefined }, [3280, 3280, 3280, 3280], SALDO);
  await casa(); assert.match(await diz("eu nunca fiz essa dívida da moto", P(apaga(MOT))), /Tiro também a conta Moto, de R\$\s320,00 por mês\?$/);
  await confere("eu nunca fiz essa dívida da moto", P(apaga(MOT)), /^Tirei Moto das suas dívidas, e a parcela de R\$ 320,00, das contas \(faltavam R\$ 3\.200,00\)\.$/, { Moto: undefined }, [LIVRE, 3200, 3200, 3200], SALDO, "[Tira as duas]");
  await confere("eu nunca fiz essa dívida da moto", P(apaga(MOT)), /^Tirei Moto das suas dívidas \(faltavam R\$ 3\.200,00\)\. A conta Moto continua\.$/, { Moto: undefined }, igual, SALDO, "[Só a dívida]");
  await casa(); assert.match(await diz("tira o cheque especial daí", P(apaga(CHE))), /Cheque especial acabou, ou foi anotado por engano\? Faltam R\$\s1\.500,00\. Se pagou outro valor, mande só o número\.$/);
  await confere("tira o cheque especial daí", P(apaga(CHE)), /^Tirei Cheque especial das suas dívidas \(faltavam R\$ 1\.500,00\)\.$/, { "Cheque especial": undefined }, igual, SALDO, "[Foi engano]");
  await confere("tira o cheque especial daí", P(apaga(CHE)), /quitado com R\$ 1\.500,00/, { "Cheque especial": undefined }, [LIVRE - 1500, LIVRE, LIVRE, LIVRE], SALDO - 1500, "[Paguei R$ 1.500,00]");
  for (const r of ["1380", "paguei 1.380"]) await confere("tira o cheque especial daí", P(apaga(CHE)), /quitado com R\$ 1\.380,00/, { "Cheque especial": undefined }, [LIVRE - 1380, LIVRE, LIVRE, LIVRE], SALDO - 1380, r);
});
test("na dúvida pergunta, e nada muda antes da resposta", async () => {
  for (const [frase, lido, pergunta] of [
    ["mês que vem eu quito a moto", P(N(MOT, "feito", "sim")), /Você já quitou Moto, ou ainda não\?$/],
    ["não quitei o consignado ainda", P(N(CON, "feito", "sim")), /Você já quitou Consignado, ou ainda não\?$/],
    ["minha tia me deu 200", P(pagou(TIA, "200 pago; resto")), /Esse dinheiro saiu do seu bolso\?$/],
    ["agora devo 400 do consignado", P(N(CON, "valor", "400")), /Faltam R\$\s400,00 mesmo\?$/],
    ["vou mandar 500 a mais pro consignado", P(pagou(CON, "500 a mais pago")), /Você já pagou, ou ainda vai pagar\?$/],
    ["mandei 250 a mais no empréstimo", P(pagou(TIA, "250 a mais pago")), /^Anotei/],
  ] as const) {
    await casa(); const antes = await comoEsta(), t = await diz(frase, lido); assert.match(t, pergunta, frase);
    if (!/^Anotei/.test(t)) { assert.match(t, /^Ainda não mudei nada\./); assert.deepEqual(await comoEsta(), antes, frase); }
  }
  // (duas que servem: ela diz qual)
  const duas = () => casa(undefined, (d) => { d.dividas!.push({ ...d.dividas![2], id: "div-ban", nome: "Empréstimo do banco", saldo: 2000, comeco: 2000 }); });
  await duas(); assert.match(await diz("mandei 250 no empréstimo", P(pagou(TIA, "250 pago"))), /De qual dívida você fala: Empréstimo da tia \(faltam R\$\s900,00\) ou Empréstimo do banco \(faltam R\$\s2\.000,00\)\?$/);
  await diz("[Empréstimo do banco]"); assert.deepEqual([(await comoEsta()).devendo["Empréstimo do banco"], (await comoEsta()).devendo["Empréstimo da tia"]], [[1750, 0], [900, 0]]);
  // (cada uma dita pelo nome: não há o que perguntar)
  await confere("quitei o consignado não, só a moto por 3000", P(N(MOT, "feito", "sim"), N(MOT, "valor", "3000")), /^Anotei: Moto quitada com R\$ 3\.000,00/, { Moto: undefined }, [LIVRE - 3000, 3200, 3200, 3200], SALDO - 3000);
});
test("junto com outras coisas: cada parte é dita, a pergunta vem por último, e um desfazer volta tudo", async () => {
  const ALUGUEL = N("C43 Aluguel", "dia", "12", "daqui_em_diante");
  const a = await confere("aluguel é dia 12 e no cheque especial agora devo 1400", P(ALUGUEL, N(CHE, "valor", "1400")), /^Mudei: Cheque especial: faltavam R\$ 1\.500,00, agora faltam R\$ 1\.400,00\.\n\nMudei: Aluguel \(R\$ 1\.200,00\): do dia 10 para 12 de dezembro/, { "Cheque especial": [1400, 0] }, igual, SALDO);
  assert.equal((a.t.match(/Mudei:/g) ?? []).length, 2);
  await casa(); assert.match((await diz("aluguel é dia 12 e zerei o cheque especial", P(ALUGUEL, N(CHE, "feito", "sim")))), /^Mudei: Aluguel[^]*Que bom! Saíram os R\$\s1\.500,00 que faltavam do Cheque especial\?/);
  await confere("gastei 30 na padaria e mandei 500 a mais no consignado", { acoes: [{ tipo: "gasto", descricao: "Padaria", valor: 30 }, { tipo: "gasto", descricao: "Consignado", valor: 500 }], ...P(pagou(CON, "500 a mais pago")) }, /Padaria[^]*você pagou R\$ 500,00 a mais/, { Consignado: [5500, 400] }, [LIVRE - 530, LIVRE, LIVRE, LIVRE], SALDO - 530);
  await casa(); let t = await diz("zerei a moto e o cheque especial", P(N(MOT, "feito", "sim"), N(CHE, "feito", "sim"))); assert.match(t, /faltavam da Moto\?/);
  // (a resposta de cada uma já entra na hora: o "desfazer" volta uma por vez)
  t = await diz("3000"); assert.match(t, /^Anotei: Moto quitada com[^]*faltavam do Cheque especial\?/); t = await diz("1500"); assert.match(t, /^Anotei: Cheque especial quitado com/);
  await diz("desfazer"); assert.equal((await comoEsta()).devendo.Moto, undefined); await diz("desfazer"); assert.deepEqual((await comoEsta()).devendo, DEVE);
});
test("o cérebro lê as dívidas com a parcela, e o que mudou no meio da conversa não é gravado por cima", async () => {
  await casa(); await diz("oi", { resposta: "Oi!" });
  assert.match(pedido.texto, /^D1 Consignado \| faltam 6000 \| parcela 400, dia 20 \(C41\), 18 para acabar \| 2% ao mês$/m); assert.match(pedido.texto, /^D3 Empréstimo da tia \| faltam 900 \| sem parcela$/m);
  await diz("zerei o cheque especial", P(N(CHE, "feito", "sim"))); const s = await import("../src/lib/store");
  await s.mutateDe(s.TESTE, (d) => { d.dividas = d.dividas!.map((x) => (x.nome === "Cheque especial" ? { ...x, saldo: 1100 } : x)); });
  assert.match(await diz("1500"), /mudou enquanto a gente conversava/); assert.equal((await dela()).dividas!.length, 4);
});
