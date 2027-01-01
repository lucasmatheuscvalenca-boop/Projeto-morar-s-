// O dinheiro que sumia, ou contava duas vezes, quando ela mudava um gasto conversando: o cartão cadastrado depois da compra, o valor novo dito
// junto com a divisão, o botão da oferta tocado de novo, e o "deixa como tava" com a oferta no ar. Mesma bancada de gastos-plano.test.ts
// (gastos-base.ts). Pessoas, lugares e valores inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, DEZ, diz, gasto, JAN, L, livres, M, mexe, mostra, mudou, NO_CARTAO, parte, tira, titulos, zerar, type Lido } from "./gastos-base";

beforeEach(async () => { await comecar(); await zerar(); });
/** o que ela diz, o que mudou nos gastos, e quanto andou cada livre e cada fatura */
const faz = async (texto: string, r: Lido = {}) => {
  const era = await mostra(), a = await livres(), t = await diz(texto, r), b = await livres();
  const andou = (x: Record<string, number>, y: Record<string, number>) => Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((k) => [k, Math.round(((y[k] ?? 0) - (x[k] ?? 0)) * 100) / 100] as const).filter(([, v]) => v));
  return { t, dif: mudou(era, await mostra()), livre: andou(a.livre, b.livre), fatura: andou(a.fatura, b.fatura) };
};
const devem = async () => (await dela()).emprestimos?.map((e) => `${e.pessoa} ${e.valor}`) ?? [];

test("o cartão cadastrado hoje, e a compra é de antes: ela entra na fatura, e não some das contas", async () => {
  // (o caminho que o próprio app ensina: "não achei o cartão Roxo. Para cadastrar…")
  await mexe((d) => { d.settings.cartoes = [...d.settings.cartoes!, { id: "c3", nome: "Roxo", fechamento: 20, vencimento: 27, limite: null, desde: "2026-12-12" }] as never; });
  const era = structuredClone(await dela()), x = await faz("o churrasco foi no crédito do Roxo", M(L("Churrasco", "forma", "credito Roxo")));
  assert.match(x.t, /A fatura do Roxo de dezembro vai de R\$ 0,00 para R\$ 210,00\./); assert.deepEqual([x.livre, x.fatura], [{}, { [`Roxo ${DEZ}`]: 210 }]);
  // em duas vezes, e de um dia mais para trás ainda
  assert.deepEqual((await faz("o churrasco foi dia 2", M(L("Churrasco", "dia", "2026-12-02")))).fatura, {});
  assert.deepEqual((await faz("a hortifruti foi em 2x no Roxo", M(L("Hortifruti", "forma", "credito Roxo 2x")))).fatura, { [`Roxo ${DEZ}`]: 74, [`Roxo ${JAN}`]: 74 });
  for (let k = 0; k < 3; k++) await diz("desfazer");
  const agora = await dela(); assert.deepEqual([agora.bills, agora.settings], [era.bills, era.settings]);
});

test("cadastrou o cartão com o total da fatura: a compra de antes já está nele, não soma de novo, e ele diz", async () => {
  await mexe((d) => { d.settings.cartoes = [...d.settings.cartoes!, { id: "c3", nome: "Roxo", fechamento: 20, vencimento: 27, limite: null, desde: "2026-12-12" }] as never; d.bills.push(gasto(130, "Compras no cartão até agora", 700, "2026-12-12", { ...NO_CARTAO, cartaoId: "c3" })); });
  const x = await faz("o churrasco foi no crédito do Roxo", M(L("Churrasco", "forma", "credito Roxo")));
  assert.match(x.t, /Essa compra já está no total da fatura que você me disse, e não soma de novo\./); assert.deepEqual([x.livre, x.fatura], [{ [DEZ]: 210 }, {}]);
});

test("a compra do cartão não vai para antes de ela começar no app; 'mês passado', sem o dia, cabe no mês", async () => {
  const meses = async () => (await dela()).months.map((m) => m.key), era = await meses(), x = await faz("a papelaria foi dia 20 de julho", M(L("Papelaria", "mes", "2026-07-20")));
  assert.match(x.t, /^Não mudei nada: 20 de julho é antes de você começar no app/); assert.deepEqual([x.dif, x.fatura, await meses()], [[], {}, era]);
  await mexe((d) => { d.bills.push(gasto(131, "Feira", 50, "2026-10-31")); });
  assert.match(await diz("a feira foi em setembro", M(L("Feira", "mes", "2026-09"))), /para 30 de setembro/);
});

test("valor novo e divisão na mesma mensagem: as partes são do valor novo, no que ele diz, no que grava e na oferta", async () => {
  const x = await faz("o hortifruti foi 200 e 60 era da Bia", M(L("Hortifruti", "valor", "200"), parte("Hortifruti", "60 com Bia; resto")));
  assert.match(x.t, /de R\$ 148,00 para R\$ 200,00 e a sua parte fica em R\$ 140,00\.[^]*os R\$ 60,00 de Bia no que te devem\?$/); assert.deepEqual(x.livre, { [DEZ]: 8 });
  await diz("[Pode anotar]"); assert.deepEqual(await devem(), ["Bia 60"]);
  // a linha da divisão pode vir antes da do valor; no cartão, a parte do outro é a do valor novo
  await zerar(); const y = await faz("a papelaria foi 70 e metade era da Bia", M(parte("Papelaria", "metade com Bia; resto"), L("Papelaria", "valor", "70")));
  assert.match(y.t, /a sua parte fica em R\$ 35,00\. A de Bia, R\$ 35,00/); assert.deepEqual([y.dif.filter((l) => l.startsWith("+")).map((l) => l.replace(/ 10\/12.*/, "")), y.fatura], [["+ Papelaria (parte de Bia) 35", "+ Papelaria 35"], { [`Nubank ${DEZ}`]: 14 }]);
  // a parte que passa do valor novo não entra, e a que só cabe nele, sim
  await zerar(); assert.match((await faz("o hortifruti foi 100 e 120 era da Bia", M(L("Hortifruti", "valor", "100"), parte("Hortifruti", "120 com Bia; resto")))).t, /^Não mudei nada: as partes passam dos R\$ 100,00/);
  assert.deepEqual((await faz("o hortifruti foi 300 e 200 era da Bia", M(L("Hortifruti", "valor", "300"), parte("Hortifruti", "200 com Bia; resto")))).livre, { [DEZ]: 48 });
  // muitas partes, com centavos
  await zerar(); assert.match((await faz("o hortifruti foi 200 e dividi em 6 com Ana, Bia, Caio, Davi e Eva", M(L("Hortifruti", "valor", "200"), parte("Hortifruti", "1/6 com Ana; 1/6 com Bia; 1/6 com Caio; 1/6 com Davi; 1/6 com Eva; resto")))).t, /a sua parte fica em R\$ 33,35/);
});

test("nome novo e o grupo que ela disse, que é o de agora: o grupo fica", async () => {
  const x = await faz("o churrasco na verdade foi farmácia, mas deixa em alimentação", M(L("Churrasco", "nome", "Farmácia"), L("Churrasco", "grupo", "Alimentação")));
  assert.deepEqual(x.dif, ["- Churrasco 210 5/12 Alimentação -", "+ Farmácia 210 5/12 Alimentação -"]); assert.doesNotMatch(x.t, /passa de/);
});

test("'Pode anotar' tocado de novo não anota duas vezes; desfeito, o botão volta a valer", async () => {
  await diz("o hortifruti eu rachei com a Bia", M(parte("Hortifruti", "metade com Bia; resto"))); const bs = titulos(); assert.deepEqual(bs, ["Pode anotar", "Não precisa"]);
  const toca = async () => { const { comUsuario, TESTE } = await (await import("./gastos-base")).loja(), { runText } = await import("../src/lib/commands"); return (await comUsuario(TESTE, () => runText("emprestei 74 para Bia", { source: "whatsapp", today: "2026-12-12", hora: 12, agora: new Date(), botao: true } as never))).reply; };
  await toca(); assert.deepEqual(await devem(), ["Bia 74"]);
  assert.match(await toca(), /^Isso eu já anotei\.$/); assert.deepEqual(await devem(), ["Bia 74"]);
  await diz("desfazer"); assert.deepEqual(await devem(), []); await toca(); assert.deepEqual(await devem(), ["Bia 74"]);
  // no cartão, o que ela tem a receber
  await zerar(); await diz("metade da papelaria é da Bia", M(parte("Papelaria", "metade com Bia; resto"))); await diz("[Pode anotar]");
  const { comUsuario, TESTE } = await (await import("./gastos-base")).loja(), { runText } = await import("../src/lib/commands"); await comUsuario(TESTE, () => runText("vou receber 28 de Bia", { source: "whatsapp", today: "2026-12-12", hora: 12, agora: new Date(), botao: true } as never));
  assert.equal((await dela()).incomes.filter((i) => i.descricao === "Bia").length, 1);
});

test("a mesma divisão dita duas vezes: pergunta, em vez de dividir a metade de novo", async () => {
  const r = M(parte("Hortifruti", "metade com Bia; resto")); await diz("o hortifruti eu rachei com a Bia", r); const era = await mostra();
  assert.match(await diz("o hortifruti eu rachei com a Bia", r), /Isso você já me disse agora há pouco, e eu já anotei\. Faço de novo\?$/); assert.deepEqual(await mostra(), era);
});

test("'deixa como tava' com a oferta no ar desfaz a divisão; 'não precisa' só recusa a oferta", async () => {
  for (const [nome, frase] of [["Hortifruti", "o hortifruti"], ["Papelaria", "a papelaria"]] as const) {
    await zerar(); const era = await mostra(); await diz(`${frase} eu rachei com a Bia`, M(parte(nome, "metade com Bia; resto")));
    assert.match(await diz("não, deixa como tava", { comando: "cancela" }), new RegExp(`^${nome} voltou para`)); assert.deepEqual(await mostra(), era);
    await diz(`${frase} eu rachei com a Bia`, M(parte(nome, "metade com Bia; resto"))); const ficou = await mostra(); await diz("[Não precisa]"); assert.deepEqual(await mostra(), ficou);
  }
});

test("dois gastos de uma vez, um no cartão: 'deixa a papelaria como tava' volta só ela", async () => {
  const era = await mostra(); await diz("a papelaria foi 58 e a padaria foi 35", M(L("Papelaria", "valor", "58"), L("Padaria", "valor", "35")));
  assert.match(await diz("deixa a papelaria como tava", { comando: "cancela" }), /^Certo\. Papelaria voltou ao que era: R\$ 56,00, dia 10\. O resto fica como você pediu\./);
  assert.deepEqual(mudou(era, await mostra()), ["- Padaria 32 12/12 Alimentação debito", "+ Padaria 35 12/12 Alimentação debito"]);
});

test("a parcelada com todas as parcelas pagas não muda de dia nem de cartão: voltaria a ser cobrada; o nome e o valor mudam", async () => {
  await mexe((d) => { d.bills.push(gasto(132, "Fogão", 600, "2026-09-10", { ...NO_CARTAO, parcelas: 2 })); d.faturasPagas = { ...d.faturasPagas, "2026-09": true }; }); // faturas de setembro e outubro, as duas pagas
  for (const [frase, l] of [["o fogão foi dia 10 de dezembro", L("Fogão", "dia", "2026-12-10")], ["o fogão foi no Inter", L("Fogão", "forma", "credito Inter")]] as const) {
    const x = await faz(frase, M(l)); assert.match(x.t, /^Não mudei nada: Fogão de 10 de setembro já tem 2 parcelas pagas, e o (?:dia|cartão) eu não mudo mais/, frase); assert.deepEqual([x.dif, x.livre, x.fatura], [[], {}, {}], frase);
  }
  assert.match(await diz("o fogão na verdade é cooktop", M(L("Fogão", "nome", "Cooktop"))), /agora é Cooktop/);
});

test("'deixa como tava' de um gasto do cartão diz o gasto, e não a fatura que anda junto", async () => {
  const era = await mostra(); await diz("a papelaria foi 58", M(L("Papelaria", "valor", "58")));
  assert.match(await diz("deixa como tava", { comando: "cancela" }), /^Papelaria voltou para R\$ 56,00\.$/); assert.deepEqual(await mostra(), era);
  await diz("a padaria foi no Inter", M(L("Padaria", "forma", "credito Inter"))); assert.match(await diz("deixa como tava", { comando: "cancela" }), /^Padaria voltou ao que era: R\$ 32,00/); assert.deepEqual(await mostra(), era);
});

test("a compra de antes de ela começar no app não passa a contar porque o cartão mudou", async () => {
  await mexe((d) => { d.settings.cartoes = [...d.settings.cartoes!, { id: "c3", nome: "Roxo", fechamento: 20, vencimento: 27, limite: null, desde: "2026-12-12" }] as never; d.bills.push(gasto(133, "Fogão", 600, "2026-07-25", { ...NO_CARTAO, parcelas: 4 })); });
  const x = await faz("o fogão foi no Roxo", M(L("Fogão", "forma", "credito Roxo"))); assert.deepEqual([x.livre, x.fatura], [{}, {}], x.t);
});

test("o valor novo de um gasto, e o que voltou para ela, na mesma mensagem: os dois são feitos", async () => {
  const voltou = (valor: number, descricao: string) => ({ tipo: "recebimento", valor, descricao }), entrou = async () => (await dela()).incomes.filter((i) => i.descricao !== "Salário").map((i) => `${i.descricao} ${i.ganhoManual}`);
  const x = await faz("o hortifruti foi 200 e a Bia já me devolveu 50", { acoes: [voltou(50, "Bia")], ...M(L("Hortifruti", "valor", "200")) });
  assert.match(x.t, /Mudei: Hortifruti de 10 de dezembro: de R\$ 148,00 para R\$ 200,00/); assert.deepEqual([x.dif.length, await entrou()], [2, ["Bia 50"]]);
  // quem leu não disse o que voltou: também entra
  await zerar(); assert.equal((await faz("o hortifruti foi 200 e a Bia já me devolveu 50", M(L("Hortifruti", "valor", "200")))).dif.length, 2); assert.deepEqual(await entrou(), ["Estorno (Hortifruti) 50"]);
  // um sai, e o que voltou é de outro
  await zerar(); assert.deepEqual((await faz("tira a lavanderia, e me devolveram 60 do churrasco", { acoes: [voltou(60, "Churrasco")], mudancas: [tira("Lavanderia")] })).dif, ["- Lavanderia 40 6/12 Casa -"]);
  // e o reembolso continua sem mexer no gasto dele: nem a conta que quem leu fez, nem o "apagar"
  await zerar(); assert.deepEqual((await faz("o churrasco foi 210 e me devolveram 60", { acoes: [voltou(60, "Churrasco")], ...M(L("Churrasco", "valor", "150")) })).dif, []);
  await zerar(); assert.deepEqual((await faz("devolvi o churrasco e me reembolsaram os 210", { acoes: [voltou(210, "Churrasco")], mudancas: [tira("Churrasco")] })).dif, []);
});
