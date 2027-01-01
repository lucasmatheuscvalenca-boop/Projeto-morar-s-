// A pergunta que o app faz antes de gravar: só quando a frase deixa dúvida, sem dizer antes o contrário do que ela contou, e com o botão
// dizendo o que faz. E a parte da irmã numa conta, que não é ganho: o livre e o saldo, conferidos com a conta de fora. Tudo inventado.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, diz, HOJE, DEZ, L, livres, M, tira, titulos, zerar, type Lido, type Mud } from "./gastos-base";
import { contradiz, type Rumo } from "../src/lib/contradiz";

beforeEach(comecar);
const SEMPRE = { vale: "daqui_em_diante" }, SO_ESTE = { vale: "so_este" }, com = (m: Mud, vale: object): Mud => ({ ...m, ...vale }), VOLTA: Lido = { comando: "desfazer" };
const paga = (...n: string[]) => M(L(n, "feito", "sim"));
/** mais quatro contas e dois ganhos em aberto, e quem deve a ela */
const casa = (d: import("../src/lib/store").Doc) => {
  d.recurring.push(...([["Gás", 95, 16], ["Escola do Téo", 640, 18], ["Seguro da moto", 88, 20], ["Pilates", 130, 22]] as const).map(([conta, valor, dia], k) => ({ id: 21 + k, conta, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: 21 + k })) as unknown as typeof d.recurring);
  d.incomes.push(...([["Bico do bufê", 420, 18], ["Pensão", 700, 15]] as const).map(([descricao, ganhoManual, dia], k) => ({ id: 31 + k, month: DEZ, descricao, tipo: "Fixo", valorSistema: null, ganhoManual, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 31 + k, dia })) as unknown as typeof d.incomes);
  d.emprestimos = [{ id: 1, pessoa: "Otávio", valor: 160, data: "2026-12-01", devolvido: 0, vence: "2026-12-28" }];
};
const conta = async () => { const { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { saldoPeloAnotado } = await import("../src/lib/saldo"), d = await dela(); return { livre: (await livres()).livre[DEZ], saldo: saldoPeloAnotado(d, computeAll(datasetOf(d), HOJE)) }; };

test("a parte da irmã numa conta: a conta desce uma vez só, o saldo só muda quando ela paga, e o 'desfazer' devolve", async () => {
  for (const [frase, p, oferta] of [["racho a água com a minha irmã", M(L("Água", "valor", "metade")), /Quer que eu anote os R\$ 35,00 da sua irmã no que te devem\?$/], ["a água é meio a meio com o Caio, todo mês", M(com(L("Água", "valor", "metade"), SEMPRE)), /Quer que eu anote os R\$ 35,00 de dezembro, do Caio, no que te devem\?$/]] as [string, Lido, RegExp][]) {
    await zerar(); const era = await conta(); assert.match(await diz(frase, p), oferta);
    // de fora: a água de 70 virou 35 para ela, e nada saiu do banco
    const dividiu = { livre: era.livre + 35, saldo: era.saldo }; assert.deepEqual(await conta(), dividiu, frase);
    assert.match(await diz("[Pode anotar]"), /te deve R\$ 35,00/); assert.deepEqual(await conta(), dividiu, `${frase}: botão`);
    // pagou a conta inteira no banco: 35 dela e 35 emprestados
    await diz("paguei a água", paga("Água")); assert.deepEqual(await conta(), { livre: dividiu.livre, saldo: era.saldo - 70 }, `${frase}: pagou`);
    await diz(/irmã/.test(frase) ? "minha irmã me devolveu 35" : "Caio me devolveu 35", { acoes: [{ tipo: "devolucao", valor: 35, descricao: /irmã/.test(frase) ? "minha irmã" : "Caio" }] });
    assert.deepEqual(await conta(), { livre: dividiu.livre, saldo: era.saldo - 35 }, `${frase}: devolveu`);
    await diz("desfazer"); await diz("desfazer"); await diz("desfazer"); assert.deepEqual(await conta(), dividiu); assert.deepEqual((await dela()).emprestimos ?? [], []);
    await diz("desfazer"); assert.deepEqual(await conta(), era, `${frase}: desfez tudo`);
  }
});

test("'ainda não paguei', lido como pago: dito com todas as letras, fica em aberto sem pergunta; com dúvida, a pergunta vem sem dizer 'paga'; e o que veio junto não se perde", async () => {
  await zerar(casa); const era = await conta(); assert.equal(await diz("o gás eu ainda não paguei", paga("Gás")), "Certo, Gás continua em aberto: R$ 95,00, dia 16."); assert.deepEqual(titulos(), []); assert.deepEqual(await conta(), era);
  await zerar(casa); assert.equal(await diz("acho que o gás eu ainda não paguei", paga("Gás")), "Ainda não mudei nada. Você já pagou Gás, ou ainda não?"); assert.deepEqual(titulos(), ["Já paguei", "Ainda não"]);
  await zerar(casa); assert.equal(await diz("o Otávio não pagou ainda", paga("Otávio")), "Certo, Otávio continua te devendo: R$ 160,00.");
  await zerar(casa); assert.equal(await diz("a pensão ainda não caiu", paga("Pensão")), "Certo, Pensão continua no que falta receber: R$ 700,00, dia 15.");
  // o que ela pagou de verdade continua dito
  await zerar(casa); assert.equal(await diz("o gás paguei, o pilates eu não paguei", paga("Gás", "Pilates")), "Certo, Pilates continua em aberto: R$ 130,00, dia 22.\n\nAnotei: Gás (R$ 95,00): paga.");
  // o valor novo, dito junto, entra com o "ainda não"
  for (const [resposta, feita] of [["[Ainda não]", false], ["ainda não", false], ["[Já paguei]", true]] as const) {
    await zerar(casa); assert.equal(await diz("acho que não paguei o gás ainda, veio 112", M(L("Gás", "feito", "sim"), com(L("Gás", "valor", "112"), SO_ESTE))), "Ainda não mudei nada. Entendi:\nGás: de R$ 95,00 para R$ 112,00, só em dezembro.\n\nVocê já pagou Gás, ou ainda não?");
    await diz(resposta); const d = await dela(); assert.equal(d.recurring.find((r) => r.conta === "Gás")!.valoresMes?.[DEZ], 112, resposta); assert.equal(d.recurringPaid.some((p) => p.recurringId === 21 && p.pago), feita, resposta);
  }
});

test("os textos: 'o que Otávio te deve', 'Sim, de janeiro' e 'o resto' só quando há resto", async () => {
  await zerar(casa); assert.match(await diz("não é pra passar o Otávio pro dia 22", M(L("Otávio", "dia", "22"))), /\n\nÉ para mudar o que Otávio te deve\?$/);
  await zerar(casa); assert.match(await diz("não é pra botar o Otávio em 90", M(L("Otávio", "valor", "90"))), /\n\nOtávio te deve R\$ 90,00 mesmo\?$/);
  await zerar(casa); assert.match(await diz("não é pra passar o gás pro dia 22", M(L("Gás", "dia", "22"))), /\n\nÉ para mudar Gás mesmo\?$/);
  await zerar(casa); await diz("paguei o gás", paga("Gás")); assert.match(await diz("o gás é dia 23 só em dezembro", M(com(L("Gás", "dia", "23"), SO_ESTE))), /Mudo de janeiro em diante\?$/); assert.deepEqual(titulos(), ["Sim, de janeiro", "Deixa como está"]); assert.match(await diz("[Sim, de janeiro]"), /de janeiro em diante/);
  await zerar(casa); await diz("gás 99 e pilates 145 daqui pra frente", M(com(L("Gás", "valor", "99"), SEMPRE), com(L("Pilates", "valor", "145"), SEMPRE)));
  assert.equal(await diz("o gás deixa como tava", VOLTA), "Certo. Gás está em R$ 95,00, dia 16. O resto fica como você pediu."); assert.equal(await diz("o pilates deixa como tava também", VOLTA), "Certo. Pilates está em R$ 130,00, dia 22.");
});

test("'sim' escrito vale o mesmo que o botão, até 24 horas, para 'É Gás que volta ao que era?'", async () => {
  const pergunta = async () => { await zerar(casa); await diz("gás 99 daqui pra frente", M(com(L("Gás", "valor", "99"), SEMPRE))); await diz("gastei 30 no pet", { acoes: [{ tipo: "gasto", valor: 30, descricao: "Pet" }] }); assert.match(await diz("deixa como tava", VOLTA, 61), /^Já faz um tempo\. É Gás que volta ao que era\?$/); }, gas = async () => (await dela()).recurring.find((r) => r.conta === "Gás")!.valor;
  for (const [resposta, min] of [["sim", 2], ["sim", 75], ["pode", 600], ["[Sim]", 75]] as const) { await pergunta(); await diz(resposta, {}, min); assert.equal(await gas(), 95, `${resposta} ${min}`); assert.equal((await dela()).bills.filter((b) => b.conta === "Pet").length, 1); }
  await pergunta(); await diz("sim", {}, 25 * 60); assert.equal(await gas(), 99); await pergunta(); await diz("[Deixa como está]"); assert.equal(await gas(), 99);
});

/** [o que ela escreveu, de qual, o que o cérebro leu] */
type Frase = [string, string, Rumo?];
const CLARAS: Frase[] = [
  ["paguei o gás, o pilates não", "Gás"], ["paguei o gas o pilates nao", "Gás"], ["quitei o seguro da moto a escola do teo ainda nao", "Seguro da moto"], ["recebi a pensao o bico do bufe ainda nao", "Pensão"], ["caiu o bico do bufe a pensao ainda nao", "Bico do bufê"], ["paguei o gas ontem o aluguel nao", "Gás"], ["o otavio me pagou a pensao nao", "Otávio"],
  ["passei no pilates e deixei pago", "Pilates"], ["já deixei o seguro da moto pago", "Seguro da moto"], ["fui na escola do teo e ja deixei quitado", "Escola do Téo"],
  ["o gas ta pago desde quinta, esqueci de avisar", "Gás"], ["a e o pilates eu paguei segunda esqueci de falar", "Pilates"], ["caiu a pensao ontem esqueci de te contar", "Pensão"], ["esqueci de anotar aqui, paguei o seguro da moto", "Seguro da moto"],
  ["nao devo mais nada do pilates", "Pilates"], ["não tô devendo mais nada na escola do téo", "Escola do Téo"], ["o otavio nao me deve mais nada", "Otávio"], ["nao paguei o gas o pilates sim", "Pilates"], ["tira o pilates o seguro da moto nao", "Pilates", "tirar"],
];
/** o contrário de cada um, lido do mesmo jeito: continua perguntando */
const TROCADAS: Frase[] = [
  ["paguei o gás, o pilates não", "Pilates"], ["paguei o gas o pilates nao", "Pilates"], ["quitei o seguro da moto a escola do teo ainda nao", "Escola do Téo"], ["recebi a pensao o bico do bufe ainda nao", "Bico do bufê"], ["o otavio me pagou a pensao nao", "Pensão"], ["ainda não paguei o gás", "Gás"], ["ainda nao paguei o gas o pilates sim", "Gás"],
  ["o gas o pilates nao paguei", "Gás"], ["o gas e o pilates ainda nao", "Gás"], ["o gas com o pilates ainda nao", "Gás"], ["nem o gas nem o pilates", "Gás"],
  ["passei no pilates e nao deixei pago", "Pilates"], ["fui no pilates e deixei de pagar", "Pilates"], ["o pilates deixei pra pagar depois", "Pilates"], ["quase deixei pago o pilates", "Pilates"], ["nao vou deixar pago o pilates", "Pilates"],
  ["o gas eu esqueci de pagar", "Gás"], ["esqueci de falar que o gas eu ainda nao paguei", "Gás"], ["esqueci do gas", "Gás"], ["esqueci de falar com o bufe, o bico nao caiu", "Bico do bufê"],
  ["ainda devo o pilates", "Pilates"], ["nao devo mais nada, so o pilates", "Pilates"], ["nao devo mais nada fora o pilates", "Pilates"], ["nao devo mais nada, falta o pilates", "Pilates"], ["nao devo pagar o pilates hoje", "Pilates"], ["o otavio ainda me deve", "Otávio"], ["tira o pilates o seguro da moto nao", "Seguro da moto", "tirar"],
];
test("frase clara não vira pergunta, e o contrário dela continua virando", async () => {
  await zerar(casa); const { itensDoPlano } = await import("../src/lib/mudancas"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), d = await dela(), { ehConta } = await import("../src/lib/itens"), tudo = itensDoPlano(d, computeAll(datasetOf(d), HOJE), HOJE).map((i) => ({ nome: i.nome, conta: ehConta(i) }));
  const pergunta = ([frase, nome, rumo = "feito"]: Frase) => { const x = tudo.find((i) => i.nome === nome); assert.ok(x, nome); return contradiz(frase, x, tudo.filter((i) => i.nome !== nome), rumo); };
  assert.deepEqual(CLARAS.filter(pergunta).map(([f]) => f), []); assert.deepEqual(TROCADAS.filter((x) => !pergunta(x)).map(([f, n]) => `${f} | ${n}`), []);
  // e na conversa inteira
  for (const [frase, nome, rumo] of CLARAS) { await zerar(casa); const t = await diz(frase, rumo === "tirar" ? M(com(tira(nome), SEMPRE)) : paga(nome)); assert.match(t, /^(?:Anotei|Mudei|Tirei):/, `${frase}: ${t}`); }
  for (const [frase, nome, rumo] of TROCADAS) { await zerar(casa); const antes = JSON.stringify([(await dela()).incomes, (await dela()).recurringPaid, (await dela()).recurring]), t = await diz(frase, rumo === "tirar" ? M(com(tira(nome), SEMPRE)) : paga(nome)); assert.equal(JSON.stringify([(await dela()).incomes, (await dela()).recurringPaid, (await dela()).recurring]), antes, `${frase}: ${t}`); }
});
