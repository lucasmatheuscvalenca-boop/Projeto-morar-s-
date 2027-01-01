// O pagamento de uma dívida no cartão, noutro mês ou corrigido logo depois: o que a última revisão do #347 achou. No modo teste, com um cérebro de
// mentira; a conta é feita à mão, por fora. Pessoas e valores inventados.
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { casa, comoEsta, devendo, N, pagou, P } from "./dividas-base";
import { comecar, dela, diz, HOJE, livres, loja } from "./gastos-base";
import type { Lido } from "./gastos-base";

beforeEach(() => comecar());
const TIA = "D3 Empréstimo da tia", CHE = "D4 Cheque especial", C41 = "C41 Consignado", mandou = (v: number) => P(pagou(TIA, `${v} pago; resto`)), quitei = (d: string) => P(N(d, "feito", "sim"));
const parcela = (...meses: string[]) => P(...meses.map((desde) => ({ ...N(C41, "feito", "sim"), vale: "so_este", desde })));
const TRES = { "Inter 2027-01": 100, "Inter 2027-02": 100, "Inter 2027-03": 100 }, novembroAberto = (d: Awaited<ReturnType<typeof dela>>) => { d.recurringPaid = d.recurringPaid.filter((x) => !(x.recurringId === 41 && x.month === "2026-11")); };
/** nada foi gravado, e a resposta diz por quê */
const nada = async (frase: string, lido: Lido, diz_: RegExp) => { const era = await comoEsta(), deve = await devendo(); assert.match(await diz(frase, lido), diz_, frase); assert.deepEqual([await comoEsta(), await devendo()], [era, deve], frase); };

test("em 3 vezes no cartão, dito de qualquer jeito, são três faturas, e não uma", async () => {
  for (const f of ["paguei 300 da tia no cartão inter em 3x", "paguei 300 da tia, no cartão inter, em 3x", "paguei 300 da tia em 3 parcelas no cartão inter", "paguei 300 da tia no cartão inter em 3 parcelas", "paguei 300 da tia no cartão inter parcelado em 3", "paguei 300 da tia no cartão inter, 3x de 100", "paguei 300 da tia no cartão inter. dividi em 3x", "mandei 300 pra tia. foi no cartão inter. em 3 parcelas"]) {
    await casa(); assert.match(await diz(f, mandou(300)), /no cartão Inter, em 3x\. Faltavam R\$ 900,00, agora faltam R\$ 600,00\./, f); assert.deepEqual((await livres()).fatura, TRES, f); assert.deepEqual((await comoEsta()).livre, [2880, 2780, 2780, 2780], f);
  }
  await casa(); await diz("quitei a tia, no cartão inter, em 3 parcelas", quitei(TIA)); await diz("[R$ 900,00]"); assert.deepEqual((await livres()).fatura, { "Inter 2027-01": 300, "Inter 2027-02": 300, "Inter 2027-03": 300 });
  // as vezes da outra compra não são desta
  await casa(); await diz("mandei 200 pra tia no cartão nubank e 90 no mercado em 3x", { ...mandou(200), acoes: [] }); assert.deepEqual((await livres()).fatura, { "Nubank 2026-12": 200 });
});
test("em 12 vezes, com os centavos que sobram na última: grava", async () => {
  await casa(); assert.match(await diz("mandei 200 pra tia no cartão nubank em 12x", mandou(200)), /em 12x\./); const f = Object.values((await livres()).fatura); assert.equal(f.length, 12); assert.equal(Math.round(f.reduce((s, v) => s + v, 0) * 100) / 100, 200);
  await diz("desfazer"); assert.deepEqual((await livres()).fatura, {}); assert.equal((await devendo())["Empréstimo da tia"][0], 900);
});
test("'do que ela me emprestou em novembro' é de quando veio: o pagamento é de hoje", async () => {
  for (const f of ["mandei 200 pra tia, do que ela me emprestou em novembro", "mandei 200 pra tia do empréstimo que peguei em outubro", "paguei 200 da tia que venceu em novembro"]) { await casa(); assert.match(await diz(f, mandou(200)), /você pagou R\$ 200,00\. Faltavam/, f); assert.deepEqual((await comoEsta()).livre, [2680, 2880, 2880, 2880], f); }
  for (const f of ["em novembro mandei 200 pra tia", "os 200 que mandei pra tia em novembro", "mandei 200 pra tia em novembro, do que ela me emprestou em outubro"]) { await casa(); assert.match(await diz(f, mandou(200)), /R\$ 200,00 em novembro\./, f); assert.deepEqual((await comoEsta()).gastos, ["Dívida: Empréstimo da tia 200 2026-11"], f); }
});
test("dois pagamentos em meses diferentes, na mesma frase: não vai tudo para o mês errado", async () => {
  for (const l of [P(pagou(TIA, "200 pago; resto"), pagou(TIA, "100 pago; resto")), P(pagou(TIA, "200 pago; 100 pago; resto"))]) { await casa(); await nada("em novembro mandei 200 pra tia e hoje mandei mais 100", l, /^Não mudei nada: os pagamentos do Empréstimo da tia foram em meses diferentes\./); }
});
test("mais de uma parcela no cartão, ou a de outro mês: não sai metade da fatura e metade da conta", async () => {
  const NAO = /do Consignado, no cartão, eu só anoto a parcela de dezembro, uma de cada vez\.$/i;
  await casa(); await nada("paguei 3 parcelas adiantadas do consignado no cartão nubank", parcela("2026-12", "2027-01", "2027-02"), NAO);
  await casa(undefined, novembroAberto); await nada("paguei a parcela de novembro do consignado no cartão nubank", parcela("2026-11"), NAO);
  await casa(); await nada("paguei a parcela de janeiro do consignado no cartão nubank", parcela("2027-01"), NAO);
  // e a deste mês, ou a próxima, continuam indo para a fatura
  await casa(); await diz("paguei a parcela do consignado no cartão nubank", parcela("2026-12")); assert.deepEqual((await livres()).fatura, { "Nubank 2026-12": 400 });
  await casa(); await diz("paguei a parcela do consignado", quitei(C41)); await diz("paguei a parcela de janeiro do consignado no cartão nubank", parcela("2027-01")); assert.deepEqual((await livres()).fatura, { "Nubank 2026-12": 400 });
});
test("'não, foram 250' e 'foi no pix', logo depois: trocam o pagamento que acabou de entrar, e não anotam outro", async () => {
  for (const l of [mandou(250), P(N(TIA, "valor", "250"))]) for (const f of ["não, foram 250", "foram 250", "errei, foi 250"]) { await casa(); await diz("mandei 300 pra tia", mandou(300)); assert.match(await diz(f, l), /^Troquei: era R\$ 300,00, agora é R\$ 250,00\.\nEmpréstimo da tia: você pagou R\$ 250,00\. Faltavam R\$ 900,00, agora faltam R\$ 650,00\./, f); assert.deepEqual([(await comoEsta()).gastos, (await devendo())["Empréstimo da tia"][0]], [["Dívida: Empréstimo da tia 250 2026-12"], 650], f); }
  await casa(); await diz("mandei 300 pra tia no cartão inter", mandou(300)); assert.match(await diz("não, foi no pix", P(N(TIA, "forma", "pix"))), /^Troquei: /); assert.deepEqual([(await livres()).fatura, (await comoEsta()).gastos, (await devendo())["Empréstimo da tia"][0]], [{}, ["Dívida: Empréstimo da tia 300 2026-12"], 600]);
  // outro pagamento de verdade continua entrando
  await diz("mandei mais 100 pra tia", mandou(100)); assert.equal((await devendo())["Empréstimo da tia"][0], 500);
});
test("duas perguntas no ar: quitar a primeira não estraga o botão da segunda, e o botão tocado de novo não fala difícil", async () => {
  const { comUsuario, TESTE } = await loja(), { runText } = await import("../src/lib/commands"), toca = async (texto: string) => { mock.timers.tick(60_000); return (await comUsuario(TESTE, () => runText(texto, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(), botao: true } as never))).reply.replace(/\u00a0/g, " ").replace(/\*/g, ""); };
  await casa(); await diz("quitei a tia", quitei(TIA)); await diz("quitei o cheque especial", quitei(CHE)); await toca("saíram R$ 900,00 · Empréstimo da tia");
  assert.match(await toca("saíram R$ 1.500,00 · Cheque especial"), /Cheque especial quitado com R\$ 1\.500,00/); assert.deepEqual((await comoEsta()).gastos, ["Dívida: Empréstimo da tia 900 2026-12", "Dívida: Cheque especial 1500 2026-12"]);
  const era = await comoEsta(), t = await toca("saíram R$ 900,00 · Empréstimo da tia"); assert.doesNotMatch(t, /ITENS|D3/); assert.match(t, /^Não mudei nada: Empréstimo da tia já não está nas suas dívidas\./); assert.deepEqual(await comoEsta(), era);
});
