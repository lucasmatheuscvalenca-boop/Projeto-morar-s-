// O que a prova com 100 frases novas achou nas dívidas, um teste por acerto, com outras pessoas, outras palavras e outros valores. Casa em dividas-base.ts.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, diz, titulos, type Lido } from "./gastos-base";
import { apaga, casa, comoEsta, N, P, pagou } from "./dividas-base";
import { livres, mexe } from "./gastos-base";
import { ops } from "../src/lib/repo";

const CON = "D1 Consignado", MOT = "D2 Moto", TIA = "D3 Empréstimo da tia", CHE = "D4 Cheque especial", C41 = "C41 Consignado", C42 = "C42 Moto", BOLSO = "Não foi do meu bolso", quitei = (...i: string[]) => P(...i.map((x) => N(x, "feito", "sim")));
const no = (item: string, desde: string, faz: "mudar" | "apagar" = "mudar") => ({ ...(faz === "mudar" ? N(item, "feito", "sim", "so_este") : { ...apaga(item), vale: "daqui_em_diante" }), desde });
type Fim = Awaited<ReturnType<typeof comoEsta>>;
before(() => comecar());
/** O que muda na casa depois da conversa, só o que ficou diferente; e o "desfazer" devolve tudo (tantas vezes quantas ela mexeu). */
async function fica(falas: string | string[], lido: NonNullable<Lido>, texto: RegExp, muda: Partial<Record<keyof Fim, unknown>>, vezes = 1): Promise<string> {
  await casa(); const antes = await comoEsta(), [frase, ...respostas] = [falas].flat(); let t = await diz(frase, lido); for (const r of respostas) t = await diz(r, { resposta: "Oi?" });
  t = t.replace(/\u00a0/g, " "); assert.match(t, texto, frase); assert.doesNotMatch(t, /undefined|NaN|\{v\}/);
  const agora = await comoEsta(), dif = Object.fromEntries((Object.keys(antes) as (keyof Fim)[]).filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(agora[k])).map((k) => [k, k === "devendo" ? Object.fromEntries(Object.entries({ ...Object.fromEntries(Object.keys(antes.devendo).map((n) => [n, null])), ...agora.devendo }).filter(([n, v]) => JSON.stringify(v) !== JSON.stringify(antes.devendo[n]))) : agora[k]]));
  assert.deepEqual(dif, muda, frase); if (Object.keys(dif).length) { for (let n = 0; n < vezes; n++) assert.match(await diz("desfazer"), /^Desfeito/, frase); assert.deepEqual(await comoEsta(), antes, `desfazer: ${frase}`); }
  return t;
}
const LIVRE = (v: number, depois = 2880) => [v, depois, depois, depois];

test("'ela tirou 250' só desce o que falta; vira pagamento quando a pessoa diz que pagou, e na dúvida o app pergunta", async () => {
  const menos = P(N(TIA, "valor", "-250")), pago = { livre: LIVRE(2630), saldo: 8310, gastos: ["Dívida: Empréstimo da tia 250 2026-12"], devendo: { "Empréstimo da tia": [650, 0] } };
  await fica("dei a bicicleta pra minha tia, ela tirou 250", menos, /^Mudei: Empréstimo da tia: faltavam R\$ 900,00, agora faltam R\$ 650,00\.$/, { devendo: { "Empréstimo da tia": [650, 0] } });
  await fica("eu falei que devia 900 pra tia mas já tinha pago 250", menos, /^Mudei: Empréstimo da tia/, { devendo: { "Empréstimo da tia": [650, 0] } });
  for (const f of ["paguei 250 pra tia", "tira 250 do que devo pra tia, que eu já paguei", "dei 250 pra tia"]) await fica(f, menos, /^Anotei: Empréstimo da tia: você pagou R\$ 250,00\./, pago);
  // (o pagamento e o desconto na mesma frase somam no que falta, e só o pagamento é gasto)
  await fica("paguei 250 pra tia e ela perdoou mais 100", P(pagou(TIA, "250 pago"), N(TIA, "valor", "-100")), /agora faltam R\$ 550,00/, { ...pago, devendo: { "Empréstimo da tia": [550, 0] } });
  // (o cérebro escreveu o mesmo pagamento de dois jeitos: é um só)
  await fica("paguei 250 pra tia", P(pagou(TIA, "250 pago"), N(TIA, "valor", "-250")), /agora faltam R\$ 650,00/, pago);
  await fica("o cheque especial tá 700 depois que paguei", P(N(CHE, "valor", "700")), /^Mudei: Cheque especial: faltavam R\$ 1\.500,00, agora faltam R\$ 700,00\.$/, { devendo: { "Cheque especial": [700, 0] } });
});
test("a resposta de quanto saiu para quitar vale com botão e escrita, mesmo com outra dívida na mesma frase que não muda nada", async () => {
  const lido = P(N(TIA, "mes", "2027-01"), N(CHE, "feito", "sim")), f = "a tia fica pra janeiro e o cheque especial eu quitei", dia = P(N(C41, "feito", "sim"), N(CHE, "feito", "sim"), N(TIA, "mes", "2027-01"));
  const pago = { livre: LIVRE(1380), saldo: 7060, gastos: ["Dívida: Cheque especial 1500 2026-12"], devendo: { "Cheque especial": null } };
  for (const r of ["1500", "[R$ 1.500,00]", "foram 1.500"]) assert.match(await fica([f, r], lido, /Cheque especial quitado com R\$ 1\.500,00/, pago), /Certo, Empréstimo da tia segue com R\$ 900,00 para depois\./);
  await fica(["paguei o consignado e o cheque especial, a tia fica pra janeiro", "1300"], dia, /Cheque especial quitado com R\$ 1\.300,00 \(faltavam R\$ 1\.500,00, R\$ 200,00 de desconto\)/, { livre: LIVRE(1580), saldo: 6860, gastos: ["Dívida: Cheque especial 1300 2026-12"], devendo: { Consignado: [5720, 400], "Cheque especial": null } }, 2);
  // (sem parcela não há dia para guardar, e o app não inventa nenhum)
  for (const [frase, l] of [["a da tia fica pra janeiro", P(N(TIA, "mes", "2027-01"))], ["a da tia fica pra janeiro", P(N(TIA, "mes", "2027-01-01"))]] as const) assert.doesNotMatch(await fica(frase, l, /^Certo, Empréstimo da tia segue com R\$ 900,00 para depois\.$/, {}), /\bdia\b/);
});
test("'Não foi do meu bolso', no botão ou escrito: a dívida e a parcela acabam sem gasto; se ela já disse, nem pergunta", async () => {
  const sem = { livre: [3280, 3280, 3280, 3280], contas: ["Consignado 400 dia 20 20x até 2026-11", "Moto 320 dia 8 20x"], devendo: { Consignado: null } };
  for (const r of [`[${BOLSO}]`, "não saiu do meu bolso", "não foi do meu bolso"]) await fica(["o consignado tá quitado, graças a Deus", r], quitei(CON), /^Anotei: Consignado acabou \(faltavam R\$ 6\.000,00\), e nada saiu do seu dinheiro\. Uma dívida a menos! A parcela de R\$ 400,00 sai das contas, já neste mês\.$/, sem);
  await fica("meu pai quitou o consignado", quitei(CON), /nada saiu do seu dinheiro/, sem);
  for (const [f, l] of [["minha tia perdoou o que eu devia pra ela", P(apaga(TIA))], ["a tia disse que não preciso mais pagar, perdoou", quitei(TIA)]] as const) await fica(f, l, /^Anotei: Empréstimo da tia acabou \(faltavam R\$ 900,00\), e nada saiu do seu dinheiro/, { devendo: { "Empréstimo da tia": null } });
  await fica("meu pai pagou 200 do cheque especial pra mim", P(pagou(CHE, "200 pago")), /agora faltam R\$ 1\.300,00/, { devendo: { "Cheque especial": [1300, 0] } });
  await fica("minha tia perdoou metade", P(N(TIA, "valor", "metade")), /agora faltam R\$ 450,00/, { devendo: { "Empréstimo da tia": [450, 0] } });
  // (a parcela que tinha ficado em aberto também não se deve mais)
  await casa(undefined, (d) => { d.recurringPaid = d.recurringPaid.filter((p) => !(p.recurringId === 41 && p.month === "2026-11")); }); assert.match(await diz("meu pai quitou o consignado", quitei(CON)), /já neste mês\. A de novembro, que estava em aberto, também sai\.$/); assert.equal((await dela()).recurring.find((r) => r.id === 41)!.fim, "2026-10");
  // (com ela junto, ou outra pessoa pagando outra coisa, o dinheiro pode ter saído do bolso dela: pergunta, com os três botões)
  for (const [f, i, v] of [["eu e minha irmã quitamos a moto", MOT, "3.200"], ["a gente quitou a moto", MOT, "3.200"], ["a gente também quitou a moto", MOT, "3.200"], ["minha mãe pagou a luz e eu quitei o cheque especial", CHE, "1.500"]]) { await fica(f, quitei(i), /^Que bom! Quanto saiu para quitar /, {}); assert.deepEqual(titulos(), [`R$ ${v},00`, BOLSO, "Deixa como está"], f); }
  for (const f of ["minha mãe não pagou o cheque especial ainda", "minha mãe vai pagar o cheque especial", "será que minha tia perdoou o cheque especial?"]) await fica(f, quitei(CHE), /^Ainda não mudei nada\./, {});
});
test("três parcelas adiantadas: as três ficam pagas e a dívida desce três vezes, com os juros de cada mês", async () => {
  const t = await fica("adiantei 3 meses do consignado", P(no(C41, "2026-12"), no(C41, "2027-01"), no(C41, "2027-02")), /Consignado de janeiro \(R\$ 400,00\): paga\.[\s\S]*Consignado de fevereiro \(R\$ 400,00\): paga\./, { saldo: 7360, devendo: { Consignado: [5143.09, 400] } });
  assert.match(t, /Dívida Consignado: faltam R\$ 5\.143,09 \(R\$ 343,09 das 3 parcelas foram juros\)/); assert.doesNotMatch(t, /ainda não cheg/);
  for (const f of ["paguei adiantado três parcelas do consignado", "antecipei 3 parcelas do consignado"]) await fica(f, P(no(C41, "2026-12"), no(C41, "2027-01"), no(C41, "2027-02")), /^Anotei/, { saldo: 7360, devendo: { Consignado: [5143.09, 400] } });
  await fica("não adiantei 3 meses do consignado", P(no(C41, "2026-12"), no(C41, "2027-01"), no(C41, "2027-02")), /^Ainda não mudei nada/, {});
  const d = await (async () => { await casa(); await diz("adiantei 3 meses do consignado", P(no(C41, "2026-12"), no(C41, "2027-01"), no(C41, "2027-02"))); return dela(); })();
  assert.deepEqual(d.recurringPaid.filter((p) => p.recurringId === 41 && p.pago).map((p) => p.month).sort(), ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
});
test("a parcela e o dia ditos juntos entram de uma vez nas contas; o dia sem o valor pergunta só o valor", async () => {
  const diz2 = (dia: string) => P(N(TIA, "valor", "parcela 150"), N(TIA, "dia", dia)), deve = { "Empréstimo da tia": [900, 150] }, contas = (dia: number) => ["Consignado 400 dia 20 20x", "Moto 320 dia 8 20x", `Empréstimo da tia 150 dia ${dia} 6x`];
  // (dia 5 já passou, então começa em janeiro; o dia 20 ainda vem neste mês)
  await fica("combinei com a tia 150 por mês, todo dia 5", diz2("5"), /^Mudei: Empréstimo da tia: a parcela é de R\$ 150,00 e ela entrou nas suas contas, todo dia 5, a partir de janeiro de 2027\. Com a parcela de R\$ 150,00, acaba em junho de 2027\.$/, { livre: LIVRE(2880, 2730), contas: contas(5), devendo: deve });
  await fica("combinei com a tia 150 por mês, todo dia 20", diz2("20"), /todo dia 20, a partir de dezembro/, { livre: LIVRE(2730, 2730), contas: contas(20), devendo: deve });
  await fica(["combinei com a tia de pagar todo dia 5", "150"], P(N(TIA, "dia", "5", "daqui_em_diante")), /todo dia 5, a partir de janeiro de 2027/, { livre: LIVRE(2880, 2730), contas: contas(5), devendo: deve });
  await casa(); assert.match(await diz("combinei com a tia de pagar todo dia 5", P(N(TIA, "dia", "5", "daqui_em_diante"))), /De quanto é a parcela do Empréstimo da tia, por mês\? Pode mandar só o valor\.$/);
  await fica("vou pagar a tia dia 20", P(N(TIA, "dia", "20")), /^Certo, Empréstimo da tia segue com R\$ 900,00 para depois\. O dia eu ainda não guardo\.$/, {});
});
test("nenhuma frase que o app ensina cai em falso: sem saber a parcela, ele diz isso, e com ela a conta entra", async () => {
  await casa(); const antes = await comoEsta(); const t = await diz("a parcela da tia não está nas contas, dia 10", { resposta: "Oi?" });
  assert.doesNotMatch(t, /já está nas suas contas/); assert.match(t, /^A parcela do empréstimo da tia eu ainda não sei\. De quanto é, por mês, e que dia\?/); assert.deepEqual(await comoEsta(), antes);
});
test("'acaba em março' é quantas parcelas faltam; se não bate com o que falta, a pergunta que já existe", async () => {
  const pergunta = /^Ainda não mudei nada\. 3 parcelas de R\$ 320,00 são R\$ 960,00, e aqui faltam R\$ 3\.200,00 da Moto\. Mudo o que falta para R\$ 960,00\?$/, muda = { contas: ["Consignado 400 dia 20 20x", "Moto 320 dia 8 13x"], devendo: { Moto: [960, 320] } };
  await fica("a moto termina em março", P(no(C42, "2027-04", "apagar")), pergunta, {}); await fica(["a moto termina em março", "sim"], P(no(C42, "2027-04", "apagar")), /^Mudei: Moto: faltam 3 parcelas\./, muda);
  // (batendo, não há o que mudar; e tirar das contas continua sendo tirar)
  await fica("a última parcela da moto é em outubro", P(no(C42, "2027-11", "apagar")), /^Moto já está assim/, {});
  await fica("tira a moto das contas", P(no(C42, "2027-01", "apagar")), /^Tirei: Moto/, { livre: LIVRE(2880, 3200), contas: ["Consignado 400 dia 20 20x", "Moto 320 dia 8 20x até 2026-12"] });
});
test("o que ela disse que deve e as parcelas não batem: a pergunta mostra a conta dela, e não a de antes", async () => {
  const lido = P(N(MOT, "valor", "4000"), N(MOT, "valor", "15x"), N(MOT, "valor", "parcela 350")), f = "a moto foi refinanciada, devo 4000 em 15 de 350";
  await fica(f, lido, /^Ainda não mudei nada\. Você disse que deve R\$ 4\.000,00, e 15 parcelas de R\$ 350,00 são R\$ 5\.250,00, com os juros\. Guardo que faltam R\$ 5\.250,00\?$/, {});
  await fica([f, "sim"], lido, /faltam 15 parcelas/, { livre: LIVRE(2880, 2850), contas: ["Consignado 400 dia 20 20x", "Moto 350 dia 8 25x"], devendo: { Moto: [5250, 350] } });
});
test("trocar uma dívida por outra: a velha acaba sem gasto e a nova fica na conversa, com o que falta para anotar", async () => {
  const f = "troquei o cheque especial por um empréstimo de 1.500 em 6 vezes de 290", acabou = /^Anotei: Cheque especial acabou \(faltavam R\$ 1\.500,00\), e nada saiu do seu dinheiro\./, so = { devendo: { "Cheque especial": null } }, nova = { devendo: { "Cheque especial": null, "Empréstimo novo": [1500, 290] } };
  assert.match(await fica(f, quitei(CHE), acabou, so), /O empréstimo novo eu ainda não anotei\. Quer que eu anote R\$ 1\.500,00 em 6 de R\$ 290,00 \(uns 4,41% de juros por mês\)\?$/);
  await fica([f, "[Pode anotar]"], quitei(CHE), /^Anotei: Empréstimo novo, falta R\$ 1\.500,00/, nova); await fica([f, "sim"], quitei(CHE), /^Anotei: Empréstimo novo/, nova); await fica([f, "[Não precisa]"], quitei(CHE), /^Certo/, so);
  await fica("troquei o cheque especial por outra dívida mais barata", quitei(CHE), /A dívida nova eu ainda não anotei\. Me diz quanto falta, a parcela e o juro por mês, e eu anoto\.$/, so);
  // (com o nome de uma que já existe, anotar apagaria a de antes)
  await fica("troquei o cheque especial por um consignado de 1500 em 12x de 150", quitei(CHE), /um nome diferente de Consignado, que já está aqui, e eu anoto\.$/, so); assert.deepEqual(titulos().filter((b) => /anotar/i.test(b)), []);
});
test("'mil e' é um número só, com o que vem depois", async () => {
  await fica("o consignado agora tá em 5 mil e 400", P(N(CON, "valor", "5400")), /agora faltam R\$ 5\.400,00/, { contas: ["Consignado 400 dia 20 18x", "Moto 320 dia 8 20x"], devendo: { Consignado: [5400, 400] } });
});
test("tirar só a dívida e deixar a parcela: não pergunta de novo o que ela já disse, na conta dela e na que o app criou", async () => {
  await fica("tira a dívida do consignado mas a parcela fica", P(apaga(CON)), /^Tirei: Consignado \(faltavam R\$ 6\.000,00\) sai das suas dívidas\. A conta Consignado continua\.$/, { devendo: { Consignado: null } });
  await fica("tira só a dívida da moto, deixa a conta", P(apaga(MOT)), /^Tirei: Moto [\s\S]*A conta Moto continua\.$/, { devendo: { Moto: null } });
});
test("a parcela e um tanto a mais na mesma frase: um 'faltam' só, o do fim", async () => {
  for (const [f, i] of [["paguei os 400 do consignado e mais 300 por fora", CON], ["paguei a parcela do consignado e adiantei 300", CON]]) { const t = await fica(f, P(N(C41, "feito", "sim"), pagou(i, "300 a mais pago")), /Dívida Consignado: faltam R\$ 5\.414,00/, { livre: LIVRE(2580), saldo: 7860, gastos: ["Dívida: Consignado 300 2026-12"], contas: ["Consignado 400 dia 20 19x", "Moto 320 dia 8 20x"], devendo: { Consignado: [5414, 400] } }, 1); assert.equal(t.match(/\bfaltam\b/g)?.length, 1, t); }
});

// ───────── os quatro que o Revisor 2 deixou abertos na #347 ─────────

const gasto = (valor: number, descricao: string) => ({ acoes: [{ tipo: "gasto", valor, descricao }] }) as NonNullable<Lido>, TIA_ = "Dívida: Empréstimo da tia", ultimo = async () => { const b = (await dela()).bills.at(-1)!; return [b.conta, b.valor, b.month, b.noCartao ? b.cartaoId ?? "principal" : "", b.parcelas ?? 1]; };
test("a dívida paga no cartão vai para a fatura, e o dinheiro da conta não sai; sem dizer qual cartão, pergunta", async () => {
  const lido = P(pagou(TIA, "250 pago; resto")), deve = { "Empréstimo da tia": [650, 0] }, gastos = [`${TIA_} 250 2026-12`];
  await fica("mandei 250 pra tia no cartão nubank", lido, /você pagou R\$ 250,00 no cartão Nubank\. Faltavam R\$ 900,00, agora faltam R\$ 650,00\. Entra na fatura de dezembro\.$/, { livre: LIVRE(2630), gastos, devendo: deve });
  await fica("mandei 250 pra tia, no crédito do inter", lido, /no cartão Inter\.[\s\S]*Entra na fatura de janeiro de 2027\.$/, { livre: [2880, 2630, 2880, 2880], gastos, devendo: deve });
  await casa(); await diz("passei 250 pra tia no cartão", lido); assert.deepEqual(titulos(), ["Nubank", "Inter", "Deixa como está"]); await diz("[Inter]"); assert.deepEqual(await ultimo(), [TIA_, 250, "2026-12", "c2", 1]); assert.deepEqual((await livres()).fatura, { "Inter 2027-01": 250 });
  await casa(); await diz("mandei 600 pra tia em 3x no cartão nubank", P(pagou(TIA, "600 pago; resto"))); assert.deepEqual((await livres()).fatura, { "Nubank 2026-12": 200, "Nubank 2027-01": 200, "Nubank 2027-02": 200 });
  await fica(["quitei a tia no cartão nubank", "800"], quitei(TIA), /quitado com R\$ 800,00 no cartão Nubank \(faltavam R\$ 900,00, R\$ 100,00 de desconto\)\. Entra na fatura de dezembro\./, { livre: LIVRE(2080), gastos: [`${TIA_} 800 2026-12`], devendo: { "Empréstimo da tia": null } });
  // (a parcela que está nas contas: sai das contas deste mês e entra na fatura, uma vez só)
  for (const l of [quitei(C41), P(pagou(CON, "parcela pago; resto"))]) await fica("paguei a parcela do consignado no cartão nubank", l, /R\$ 400,00 da parcela de dezembro, paga no cartão Nubank\./, { gastos: ["Dívida: Consignado 400 2026-12"], devendo: { Consignado: [5720, 400] } });
  await fica("paguei 100 do consignado no cartão nubank", P(pagou(CON, "100 pago; resto")), /^Não mudei nada: uma parte da parcela do Consignado, no cartão, eu ainda não anoto\.$/, {});
  // (uma que não dá não segura a outra, e o app diz qual ficou)
  await fica("mandei 250 pra tia e 100 do consignado no cartão nubank", P(pagou(TIA, "250 pago; resto"), pagou(CON, "100 pago; resto")), /^Anotei: Empréstimo da tia: você pagou R\$ 250,00\.[\s\S]*Uma parte da parcela do Consignado, no cartão, eu ainda não anoto\.$/, { livre: LIVRE(2630), saldo: 8310, gastos, devendo: deve });
  await fica("mandei 250 pra tia no cartão itaú", lido, /^Não mudei nada: não achei o cartão Itaú\. Os seus são Nubank e Inter\.$/, {});
  // (débito é dinheiro da conta; e o cartão do mercado não é o da tia)
  const conta = { livre: LIVRE(2630), saldo: 8310, gastos, devendo: deve }; await fica("mandei 250 pra tia no cartão de débito", lido, /^Anotei/, conta);
  await casa(); await diz("mandei 250 pra tia e gastei 50 no mercado no cartão nubank", { ...lido, acoes: [{ tipo: "gasto", valor: 50, descricao: "Mercado", no_cartao: true, cartao: "Nubank" }] }); assert.deepEqual(await ultimo(), [TIA_, 250, "2026-12", "", 1]);
  // (quem não tem cartão aqui)
  await casa(); await mexe((d) => { delete d.settings.cartao; d.settings.cartoes = []; }); assert.match(await diz("mandei 250 pra tia no cartão", lido), /no cartão\.[\s\S]*Entra nas contas quando você pagar a fatura\./); assert.equal((await comoEsta()).saldo, 8560);
});
test("a dívida do próprio cartão não é compra no cartão", async () => {
  await casa(); await mexe((d) => { d.dividas!.find((x) => x.nome === "Cheque especial")!.nome = "Rotativo do cartão"; });
  assert.match(await diz("joguei 300 no cartão pra abater", P(pagou("D4 Rotativo do cartão", "300 pago; resto"))), /^Anotei: Rotativo do cartão: você pagou R\$ 300,00\. Faltavam/); assert.equal((await comoEsta()).saldo, 8260);
  // (a dívida com o nome do banco do cartão, também)
  await casa(); await mexe((d) => { d.dividas!.find((x) => x.nome === "Cheque especial")!.nome = "Nubank"; }); await diz("joguei 300 no cartão nubank pra abater", P(pagou("D4 Nubank", "300 pago; resto"))); assert.equal((await comoEsta()).saldo, 8260); assert.deepEqual((await livres()).fatura, {});
});
test("o pagamento de outro dia fica no dia dela, e o app diz qual foi", async () => {
  const lido = P(pagou(TIA, "250 pago; resto")), deve = { "Empréstimo da tia": [650, 0] }, novembro = { saldo: 8310, gastos: [`${TIA_} 250 2026-11`], devendo: deve };
  await fica("em novembro mandei 250 pra tia", lido, /você pagou R\$ 250,00 em novembro\. Faltavam/, novembro); await fica("mês passado mandei 250 pra tia", lido, /em novembro\. Faltavam/, novembro); await fica("mandei 250 pra tia dia 28", lido, /no dia 28\/11\. Faltavam/, novembro);
  await fica("ontem mandei 250 pra tia", lido, /no dia 11\/12\. Faltavam/, { livre: LIVRE(2630), saldo: 8310, gastos: [`${TIA_} 250 2026-12`], devendo: deve });
  await fica("em novembro quitei a tia com 800", P(N(TIA, "feito", "sim"), N(TIA, "valor", "800")), /quitado com R\$ 800,00 em novembro/, { saldo: 7760, gastos: [`${TIA_} 800 2026-11`], devendo: { "Empréstimo da tia": null } });
  // (o dia é do mercado, e não da tia)
  await casa(); await diz("mandei 250 pra tia, e ontem gastei 50 no mercado", { ...lido, acoes: [{ tipo: "gasto", valor: 50, descricao: "Mercado", data: "2026-12-11" }] }); assert.equal((await dela()).bills.find((b) => b.conta === TIA_)!.dia, 12);
  await fica("paguei os 250 da tia que venceram dia 5", lido, /você pagou R\$ 250,00\. Faltavam/, { livre: LIVRE(2630), saldo: 8310, gastos: [`${TIA_} 250 2026-12`], devendo: deve });
  // (em novembro a parcela de dezembro não estava em jogo: a de novembro já está paga, então o app pergunta)
  const mil = P(pagou(CON, "1000 pago; resto")), mais = (v: number, x: number, fica_: number) => ({ saldo: 8560 - v, gastos: [`Dívida: Consignado ${v} 2026-11`], contas: [`Consignado 400 dia 20 ${x}x`, "Moto 320 dia 8 20x"], devendo: { Consignado: [fica_, 400] } });
  await fica("em novembro mandei 1000 do consignado", mil, /^Ainda não mudei nada\. A parcela de novembro do Consignado \(R\$ 400,00\) já está paga aqui\. Os R\$ 1\.000,00 são com ela dentro, ou foram a mais\?$/, {});
  await fica(["em novembro mandei 1000 do consignado", "[Com ela dentro]"], mil, /R\$ 600,00 a mais em novembro\./, mais(600, 18, 5400)); await fica(["em novembro mandei 1000 do consignado", "foi a mais"], mil, /R\$ 1\.000,00 a mais em novembro\./, mais(1000, 17, 5000)); await fica("em novembro mandei 1000 a mais no consignado", P(pagou(CON, "1000 a mais pago; resto")), /a mais em novembro\./, mais(1000, 17, 5000));
  for (const l of [quitei(C41), P({ ...N(C41, "feito", "sim", "so_este"), desde: "2026-11" }), P(pagou(CON, "parcela pago; resto"))]) { await fica("em novembro paguei a parcela do consignado", l, /já está paga aqui\. Os R\$ 400,00 são ela, ou foram a mais\?$/, {}); await fica(["em novembro paguei a parcela do consignado", "é ela"], l, /já está assim/, {}); }
  // (a de novembro ainda em aberto: é ela que fica paga, e a de dezembro continua)
  await casa(undefined, (d) => { d.recurringPaid = d.recurringPaid.filter((p) => !(p.recurringId === 41 && p.month === "2026-11")); }); await diz("em novembro paguei a parcela do consignado", quitei(C41)); assert.deepEqual((await dela()).recurringPaid.filter((p) => p.recurringId === 41 && p.month >= "2026-11").map((p) => p.month), ["2026-11"]);
});
test("o pagamento de antes de ela dizer quanto falta: o app pergunta se já está descontado, e o de antes de começar aqui não é gasto", async () => {
  const lido = P(pagou(TIA, "250 pago; resto")), pergunta = /^Ainda não mudei nada\. Os R\$ 900,00 que faltam do Empréstimo da tia você me disse em 3\/10, depois desse pagamento\. Eles já estão sem os R\$ 250,00\?$/, gastos = [`${TIA_} 250 2026-09`];
  await fica("em setembro mandei 250 pra tia", lido, pergunta, {}); await fica(["em setembro mandei 250 pra tia", "[Já estão sem]"], lido, /você pagou R\$ 250,00 em setembro\.$/, { saldo: 8310, gastos }); await fica(["em setembro mandei 250 pra tia", "ainda não"], lido, /agora faltam R\$ 650,00/, { saldo: 8310, gastos, devendo: { "Empréstimo da tia": [650, 0] } });
  await casa(); await diz("em setembro mandei 250 pra tia", lido); await diz("[Já estão sem]"); assert.deepEqual((await comoEsta()).gastos, gastos); await mexe((d) => { ops.deleteBill(d, d.bills.at(-1)!.id); }); assert.deepEqual([(await comoEsta()).gastos, (await comoEsta()).devendo["Empréstimo da tia"]], [[], [900, 0]]); // (apagar esse pagamento não faz a dívida subir)
  await fica(["em julho mandei 250 pra tia", "[Ainda não]"], lido, /agora faltam R\$ 650,00\.\s+Os R\$ 250,00 foram antes de você começar aqui \(em agosto\): não entram nos seus gastos\.$/, { devendo: { "Empréstimo da tia": [650, 0] } });
});
test("'quitei a tia com 900' de novo, lido como gasto, não anota outros 900; o presente da tia é outra coisa", async () => {
  const f = "quitei a tia com 900", l = P(N(TIA, "feito", "sim"), N(TIA, "valor", "900")), pago = [`${TIA_} 900 2026-12`];
  for (const [de, g] of [[f, gasto(900, "Tia")], [f, gasto(900, "Acerto")], ["paguei os 900 da tia", gasto(900, "Empréstimo da tia")]] as const) { await casa(); await diz(f, l); assert.match(await diz(de, g), /^Já anotei esse agora há pouco/, de); assert.deepEqual((await comoEsta()).gastos, pago, de); }
  await casa(); await diz(f, l); await diz("comprei um presente de 900 pra tia", gasto(900, "Presente da tia")); assert.deepEqual((await comoEsta()).gastos, [...pago, "Presente da tia 900 2026-12"]);
  await casa(); await diz(f, l); await diz("outro tia 900", gasto(900, "Tia")); assert.equal((await comoEsta()).gastos.length, 2);
});
test("o botão de quanto saiu para quitar só tem número desta dívida", async () => {
  const botoes = async (f: string, l = quitei(CON)) => { await casa(); await diz(f, l); return titulos(); }, so = ["R$ 6.000,00", BOLSO, "Deixa como está"];
  for (const f of ["luz 120 dia 20, agua 60 dia 15 e quitei o consignado", "recebi 5000 e quitei o consignado", "gastei 340 no mercado, quitei o consignado"]) assert.deepEqual(await botoes(f), so, f);
  for (const f of ["quitei o consignado, saiu por 5200", "quitei o consignado, foram 5.200 no total", "consegui quitar o consignado por 5200"]) assert.deepEqual(await botoes(f), ["R$ 6.000,00", "R$ 5.200,00", BOLSO], f);
  for (const f of ["quitei a tia, eram 3 de 280", "quitei a tia, eram parcelas de 280", "quitei a dívida da tia de 3 de 280"]) assert.deepEqual(await botoes(f, quitei(TIA)), ["R$ 900,00", BOLSO, "Deixa como está"], f); // (280 é a parcela, e não o que saiu)
  assert.deepEqual(await botoes("mandei 700 pra tia, quitei o cheque especial", P(pagou(TIA, "700 pago; resto"), N(CHE, "feito", "sim"))), ["R$ 1.500,00", BOLSO, "Deixa como está"]);
});
test("'mandei 700 pra tia', lido como o que falta: é o que saiu. Sem estar claro, os dois botões, e nunca duas perguntas iguais", async () => {
  const lido = (v: string) => P(N(TIA, "valor", v)), pago = (v: number, resta: number[] | null) => ({ livre: LIVRE(2880 - v), saldo: 8560 - v, gastos: [`${TIA_} ${v} 2026-12`], devendo: { "Empréstimo da tia": resta } });
  await fica("mandei 700 pra tia", lido("700"), /^Anotei: Empréstimo da tia: você pagou R\$ 700,00\. Faltavam R\$ 900,00, agora faltam R\$ 200,00\.$/, pago(700, [200, 0])); await fica("paguei 900 pra tia", lido("900"), /essa dívida acabou, uma a menos!$/, pago(900, null));
  await fica("paguei 1200 pra tia", lido("1200"), /^Ainda não mudei nada\. Faltavam R\$ 900,00 do Empréstimo da tia, e você pagou R\$ 1\.200,00\. Acabou essa dívida\?$/, {}); await fica(["paguei 1200 pra tia", "[Acabou]"], lido("1200"), /^Anotei: Empréstimo da tia quitado com R\$ 1\.200,00/, pago(1200, null));
  const f = "paguei a tia hoje cedo, 700"; await fica(f, lido("700"), /^Ainda não mudei nada\. R\$ 700,00 do Empréstimo da tia é o que você pagou, ou o que ainda falta\?$/, {}); assert.deepEqual(titulos(), ["Foi o que paguei", "É o que falta", "Deixa como está"]);
  await fica([f, "[Foi o que paguei]"], lido("700"), /^Anotei/, pago(700, [200, 0])); await fica([f, "[É o que falta]"], lido("700"), /^Mudei: Empréstimo da tia: faltavam R\$ 900,00, agora faltam R\$ 700,00\.$/, { devendo: { "Empréstimo da tia": [700, 0] } });
  await fica(["paguei a tia hoje cedo, 700, e quitei o cheque especial", "[É o que falta]", "1500"], P(N(TIA, "valor", "700"), N(CHE, "feito", "sim")), /agora faltam R\$ 700,00/, { livre: LIVRE(1380), saldo: 7060, gastos: ["Dívida: Cheque especial 1500 2026-12"], devendo: { "Empréstimo da tia": [700, 0], "Cheque especial": null } });
  await fica("devo 1200 pra tia, paguei atrasado", lido("1200"), /agora faltam R\$ 1\.200,00/, { devendo: { "Empréstimo da tia": [1200, 0] } });
  for (const x of ["paguei a tia mas com juros tá 950", "paguei a tia atrasado e foi pra 950", "paguei a tia atrasado, subiu pra 950"]) await fica(x, lido("950"), /^Mudei: Empréstimo da tia: faltavam R\$ 900,00, agora faltam R\$ 950,00\.$/, { devendo: { "Empréstimo da tia": [950, 0] } });
  await casa(); await diz("paguei a tia hoje cedo, 700, e quitei o cheque especial", P(N(TIA, "valor", "700"), N(CHE, "feito", "sim"))); await diz("[É o que falta]"); assert.deepEqual(titulos(), ["R$ 1.500,00", BOLSO, "Deixa como está"]);
});
