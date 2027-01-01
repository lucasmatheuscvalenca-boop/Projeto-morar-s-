// O dinheiro das dívidas, com a conta feita por fora: o que o Revisor 2 achou na #347 (parte das dívidas). Um teste por achado. Casa em dividas-base.ts.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, diz, titulos, type Lido } from "./gastos-base";
import { apaga, casa, comoEsta, N, P, pagou } from "./dividas-base";
import type { Doc } from "../src/lib/store";

const CON = "D1 Consignado", MOT = "D2 Moto", TIA = "D3 Empréstimo da tia", LIVRE = 2880, SALDO = 8560;
const liso = (t: string) => t.replace(/\u00a0/g, " "), gasto = (valor: number, descricao: string) => ({ tipo: "gasto" as const, valor, descricao });
const com = (acoes: ReturnType<typeof gasto>[], ...m: Parameters<typeof P>): Lido => ({ acoes, ...P(...m) }) as Lido;
before(comecar);
/** Diz, aperta os botões (sem nada mudar antes do último), confere o livre, o saldo e o que falta, e um "desfazer" devolve tudo. */
async function saiu(frase: string, lido: Lido, botoes: string[], valor: number, livre: number[], falta: Record<string, number | undefined>, mais?: (d: Doc) => void) {
  await casa(undefined, mais); const antes = await comoEsta(); let t = await diz(frase, lido);
  for (const b of botoes) { assert.deepEqual(await comoEsta(), antes, `"${frase}": perguntou e já mexeu`); assert.ok(titulos().includes(b), `${frase}: ${titulos().join()} | ${t}`); t = await diz(`[${b}]`); }
  const agora = await comoEsta();
  assert.equal(agora.saldo, SALDO - valor, `saldo: ${frase} | ${t}`); assert.deepEqual(agora.livre, livre.map((v) => LIVRE + v), `livre: ${frase}`);
  for (const [nome, v] of Object.entries(falta)) assert.equal(agora.devendo[nome]?.[0], v, `${nome}: ${frase}`);
  assert.match(await diz("desfazer"), /^Desfeito/); assert.deepEqual(await comoEsta(), antes, `desfazer: ${frase}`);
  return liso(t);
}

test("o mesmo pagamento, na dívida e na anotação, é um só: \"Tia\" é o Empréstimo da tia", async () => {
  await saiu("paguei 200 pra tia ontem de noite", com([gasto(200, "Tia")], pagou(TIA, "200 pago; resto")), [], 200, [-200, 0, 0, 0], { "Empréstimo da tia": 700 });
  await saiu("mandei 200 no pix pra tia rosa", com([gasto(200, "Pix tia Rosa")], pagou(TIA, "200 pago; resto")), [], 200, [-200, 0, 0, 0], { "Empréstimo da tia": 700 });
  await saiu("ja foi a parcela do consignado", com([gasto(400, "Parcela consignado")], pagou(CON, "parcela pago; resto")), [], 400, [0, 0, 0, 0], { Consignado: 5720 });
});
test("e o outro gasto da mesma mensagem não some, mesmo com o nome da dívida nele", async () => {
  await saiu("ontem mandei 640 da moto e botei 80 de gasolina na moto", com([gasto(80, "Gasolina da moto")], pagou(MOT, "640 pago; resto")), [], 720, [-720, 0, 0, 0], { Moto: 2560 });
  await saiu("mandei 200 do emprestimo pra tia e gastei 200 no presente da tia", com([gasto(200, "Presente da tia")], pagou(TIA, "200 pago; resto")), [], 400, [-400, 0, 0, 0], { "Empréstimo da tia": 700 });
});
test("pagou mais do que faltava, com a parcela do mês em aberto: vale tudo o que saiu, a parcela junto", async () => {
  assert.match(await saiu("ontem mandei os 7000 do consignado pro banco", P(pagou(CON, "7000 pago; resto")), ["Acabou"], 7000, [-6600, 400, 400, 400], { Consignado: undefined }), /quitado com R\$ 7\.000,00/);
  await saiu("ontem mandei os 6000 do consignado pro banco", P(pagou(CON, "6000 pago; resto")), [], 6000, [-5600, 400, 400, 400], { Consignado: undefined });
  await saiu("ontem mandei 500 do consignado pro banco", P(pagou(CON, "500 pago; resto")), [], 500, [-100, 0, 0, 0], { Consignado: 5620 });
});
test("a última parcela: com multa, com menos do que a parcela, e a conta em aberto não fica para trás", async () => {
  const faltam = (v: number) => (d: Doc) => { d.dividas!.find((x) => x.nome === "Consignado")!.saldo = v; };
  await saiu("ontem mandei 450 da ultima do consignado", P(pagou(CON, "450 pago; resto")), ["Acabou"], 450, [-50, 400, 400, 400], { Consignado: undefined }, faltam(400));
  await saiu("foi a ultima do consignado e mais 50", P(pagou(CON, "parcela pago; 50 a mais pago; resto")), ["Acabou"], 450, [-50, 400, 400, 400], { Consignado: undefined }, faltam(390));
  for (const v of [300, 306]) await saiu(`ontem mandei ${v} do consignado pro banco`, P(pagou(CON, `${v} pago; resto`)), [], v, [400 - v, 400, 400, 400], { Consignado: undefined }, faltam(300));
});
test("duas dívidas na mensagem, e uma passou do que faltava: a outra não some", async () => {
  for (const m of [[pagou(TIA, "1200 pago; resto"), pagou(CON, "500 pago; resto")], [pagou(CON, "500 pago; resto"), pagou(TIA, "1200 pago; resto")]]) {
    // (os 500 estão claros, e já entram; os 1.200 passam do que faltava, e a pergunta é só deles)
    await casa(); const antes = await comoEsta(), t = liso(await diz("ontem mandei 1200 pra tia e 500 do consignado pro banco", P(...m))); assert.match(t, /^Anotei: Consignado: [^]*Acabou essa dívida\?$/); assert.deepEqual(titulos(), ["Acabou", "Deixa como está"]);
    let e = await comoEsta(); assert.deepEqual([e.saldo, e.devendo.Consignado[0], e.devendo["Empréstimo da tia"][0]], [SALDO - 500, 5620, 900]);
    await diz("[Acabou]"); e = await comoEsta(); assert.deepEqual([e.saldo, e.livre, e.devendo.Consignado[0], e.devendo["Empréstimo da tia"]], [SALDO - 1700, [LIVRE - 1300, LIVRE, LIVRE, LIVRE], 5620, undefined]);
    await diz("desfazer"); await diz("desfazer"); assert.deepEqual(await comoEsta(), antes);
  }
});
test("a mesma frase de novo, com o número por extenso, também pergunta", async () => {
  await casa(); const p = P(pagou(CON, "1000 a mais pago; resto")); await diz("joguei mil a mais no consignado", p); const uma = await comoEsta(); assert.equal(uma.saldo, SALDO - 1000);
  assert.match(liso(await diz("joguei mil a mais no consignado", p)), /Isso você já me disse agora há pouco, e eu já anotei\. Faço de novo\?$/); assert.deepEqual(await comoEsta(), uma);
});
test("quitada ou tirada, a parcela que ficou em aberto num mês que passou também não se deve mais", async () => {
  const atrasada = (d: Doc) => { d.recurringPaid = d.recurringPaid.filter((p) => !(p.recurringId === 41 && p.month === "2026-11")); };
  for (const [frase, lido] of [["quitei o consignado com 5000", P(N(CON, "feito", "sim"), N(CON, "valor", "5000"))], ["tira o consignado, nunca peguei", P(apaga(CON))]] as [string, Lido][]) {
    await casa(undefined, atrasada); const era = JSON.stringify((await dela()).recurring); assert.match(liso(await diz(frase, lido)), /A de novembro, que estava em aberto, também sai\./, frase);
    assert.equal((await dela()).recurring.find((r) => r.id === 41)!.fim, "2026-10", frase); await diz("desfazer"); assert.equal(JSON.stringify((await dela()).recurring), era, frase);
  }
});
test("a parte da irmã na luz: só sai do banco quando a luz é paga, e apagar a luz não tira nada", async () => {
  const luz = (d: Doc) => { d.recurring.push({ id: 44, conta: "Luz", valor: 100, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia: 20, ordem: 44, categoria: null } as unknown as Doc["recurring"][number]); };
  for (const [depois, saldo] of [["paguei a luz", SALDO - 100], ["apaga a luz", SALDO]] as const) {
    await casa(undefined, luz); await diz("divido a luz com a minha irma", P(N("C44 Luz", "valor", "metade"))); await diz("[Pode anotar]"); assert.equal((await comoEsta()).saldo, SALDO);
    await diz(depois); assert.equal((await comoEsta()).saldo, saldo, depois);
  }
});
