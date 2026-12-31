// "E o aluguel é 900 dia 5" (pedido 346, de 31/12). No dia 1º, o app perguntava se o gasto "já aconteceu em 5/12" e ensinava a responder "vou gastar
// 900 em e o aluguel é". Com a vírgula, dava o aluguel como pago em dezembro. E o "ah", o "então" e o "também" entravam no nome ("Ah e uber"). A
// pessoa é a de pendente-base.ts, com a luz (200, dia 10) e a internet (100, dia 20), sem rede. Dados inventados.
import assert from "node:assert/strict";
import { describe, it, test } from "node:test";
import { perguntaAntes } from "../src/lib/conferir";
import { parseMessage } from "../src/lib/parser";
import { base, conta, pessoa, type Doc } from "./pendente-base";

const DEZ = { inicio: "2026-12-01" }, DIAS = ["2027-01-01", "2027-01-03", "2026-12-12", "2026-12-20"];
const acao = (tipo: string, descricao: string, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
type Leitor = Record<string, unknown> | null;
/** as contas dela, os gastos que entraram e o que ficou pago */
const tem = (d: Doc) => ({ contas: d.recurring.map((r) => `${r.conta} ${r.valor} dia ${r.dia}${Object.keys(r.valoresMes ?? {}).length ? ` ${JSON.stringify(r.valoresMes)}` : ""}`).sort(), gastos: d.bills.map((b) => `${b.conta} ${b.valor} ${b.month}-${b.dia} ${b.pago ? "pago" : "aberto"}`), pagas: d.recurringPaid.filter((p) => p.pago).length });
const BASE = ["Internet 100 dia 20", "Luz 200 dia 10"];
interface Certo { contas?: string[]; gastos?: string[]; diz?: RegExp }
const vira = (contas: Doc["recurring"], falas: string[], certo: Certo, { dias = DIAS, leitores = [null] }: { dias?: string[]; leitores?: Leitor[] } = {}) => it(falas.map((x) => `"${x}"`).join(", "), async () => {
  for (const dia of dias) for (const fala of falas) for (const leitor of leitores) await pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...structuredClone(contas)); } }), "2026-12-08", async (f) => {
    await f.dia(dia, 12); const era = tem(await f.ler()), r = await f.diz(fala, leitor), e = tem(await f.ler()), onde = `${dia} ${fala} (${leitor ? JSON.stringify(leitor).slice(0, 60) : "sem o Claude"}): ${r}`;
    assert.deepEqual(e.contas, [...(certo.contas ?? era.contas)].sort(), onde); assert.deepEqual(e.gastos.slice(era.gastos.length), certo.gastos ?? [], onde); assert.equal(e.pagas, era.pagas, onde);
    if (certo.diz) assert.match(r, certo.diz, onde);
    assert.doesNotMatch(r, /já aconteceu|vou gastar|(?:^|[ \n])(?:e o|e a|aí|ah,|então|também) (?:o |a )?(?:aluguel|academia|natação)/i, onde);
  });
});

describe("quem ainda não tem a conta: cadastra, como em \"aluguel 900 todo dia 5\"", () => {
  vira([], ["e o aluguel é 900 dia 5", "o aluguel é 900 dia 5", "o aluguel é 900, dia 5", "aí o aluguel é 900 dia 5", "ah, o aluguel é 900 dia 5", "então o aluguel é R$ 900,00 dia 5", "também tem o aluguel, 900 dia 5", "aluguel 900 todo dia 5"], { contas: [...BASE, "Aluguel 900 dia 5"], diz: /^Conta cadastrada\nAluguel · R\$ 900,00 · dia 5/ });
  vira([], ["e a academia custa 89,90 dia 18", "também a academia é 89,90, dia 18", "daí a academia é 89,90 e vence dia 18"], { contas: [...BASE, "Academia 89.9 dia 18"] });
  vira([], ["então o plano de saúde é 412 dia 14"], { contas: [...BASE, "Plano de saúde 412 dia 14"] });
});

describe("quem já tem: muda o valor e o dia dela", () => {
  for (const [valor, dia] of [[800, 10], [900, 5]]) vira([conta(31, "Aluguel", valor, dia, DEZ)], ["e o aluguel é 900 dia 5", "o aluguel é 900, dia 5", "ah o aluguel é 900 dia 5", "também tem o aluguel, 900 dia 5", "aluguel 900 vence dia 5"], { contas: [...BASE, "Aluguel 900 dia 5"], diz: /^Conta cadastrada\nAluguel · R\$ 900,00 · dia 5 · atualizada/ });
  vira([conta(31, "Consórcio", 430, 15, DEZ)], ["e o consórcio é 455 dia 9", "então o consórcio, 455 dia 9", "consórcio 455 vence dia 9"], { contas: [...BASE, "Consórcio 455 dia 9"] }, { dias: ["2027-01-01"] });
  // a luz que "vence dia 12" é só a deste mês, como sempre foi
  vira([], ["luz 210 vence dia 12"], { contas: ["Internet 100 dia 20", "Luz 200 dia 10 {\"2027-01\":210}"] }, { dias: ["2027-01-01"] });
  it("e o desfazer volta", () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(conta(31, "Aluguel", 800, 10, DEZ)); } }), "2026-12-08", async (f) => {
    await f.dia("2027-01-01", 12); await f.diz("e o aluguel é 900 dia 5"); await f.diz("desfazer"); assert.deepEqual(tem(await f.ler()).contas, [...BASE, "Aluguel 800 dia 10"].sort());
  }));
});

describe("na dúvida, pergunta se é de todo mês, com o nome limpo", () => {
  vira([], ["e a natação é 150 dia 28", "ah, a natação é 150 dia 28"], { diz: /^Natação de R\$ 150,00: é uma conta de todo mês, ou só desta vez\?\n\nPara confirmar, responda natação 150 todo dia 28 \(Todo mês\) ou vou pagar natação 150 dia 28 \(Só desta vez\)\.$/ });
  vira([], ["aluguel 900 dia 25", "e aluguel 900 vence dia 25"], { diz: /^Aluguel de R\$ 900,00: é uma conta de todo mês, ou só desta vez\?/ });
  vira([], ["e a parcela do carro é 640 dia 26"], { diz: /^Parcela do carro de R\$ 640,00: é uma conta de todo mês/ });
});

describe("com o Claude no ar, ele lê primeiro, e o gasto que ele entender não vira pagamento de dezembro", () => {
  for (const [nome, leitor] of [["conta", { acoes: [acao("conta_fixa", "Aluguel", { valor: 900, dia: 5 })] }], ["gasto", { acoes: [acao("gasto", "Aluguel", { valor: 900, data: "2026-12-05" })] }], ["previsto", { acoes: [acao("gasto_previsto", "Aluguel", { valor: 900, data: "2027-01-05" })] }]] as const) describe(nome, () => {
    vira([], ["e o aluguel é 900 dia 5", "o aluguel é 900, dia 5"], { contas: [...BASE, "Aluguel 900 dia 5"] }, { leitores: [leitor], dias: ["2027-01-01", "2026-12-20"] });
    vira([conta(31, "Aluguel", 800, 10, DEZ)], ["ah, o aluguel é 900 dia 5"], { contas: [...BASE, "Aluguel 900 dia 5"] }, { leitores: [leitor], dias: ["2027-01-01"] });
  });
});

test("o gasto que já aconteceu continua gasto, e a pergunta usa só o nome", () => {
  for (const [fala, nome, v, dia] of [["o mercado deu 90 dia 5", "mercado", "90", 5], ["e o mercado deu 90 dia 5", "mercado", "90", 5], ["uber foi 25 dia 3", "uber", "25", 3], ["aí a farmácia custou 61,40 dia 9", "farmácia", "61,40", 9], ["ah, gastei no açougue 72 dia 8", "açougue", "72", 8]] as const)
    assert.match(perguntaAntes(fala, "2027-01-01")!, new RegExp(`responda \\*${nome} ${v} dia ${dia}/12\\* \\(Foi dia ${dia}/12\\) ou \\*dia ${dia}/01 vou gastar ${v} em ${nome}\\*`), fala);
  // a faxina de toda semana e o sofá em parcelas não mudam assim: segue a pergunta
  const contas = [conta(21, "Faxina", 100, null, { ...DEZ, semana: 5 }), conta(31, "Sofá", 200, 10, { ...DEZ, parcelas: 6 })];
  for (const fala of ["e a faxina é 120 dia 5", "e o sofá é 220 dia 12"]) assert.match(perguntaAntes(fala, "2027-01-01", contas)!, /já aconteceu/, fala);
  for (const [fala, nome] of [["o mercado deu 90 dia 5", "Mercado"], ["uber foi 25 dia 3", "Uber"]]) { const [i] = parseMessage(fala, "2027-01-20"); assert.ok(i.kind === "gasto" && i.descricao === nome, fala); }
});

test("\"ah\", \"então\", \"também\" e \"aí\" não entram no nome", () => {
  for (const x of ["ah, ", "ah ", "então ", "também ", "aí ", "e ", "daí ", "e aí, "]) for (const [frase, nome] of [["padaria 18", "Padaria"], ["gastei 18 na padaria", "Padaria"], ["a padaria 18", "Padaria"]]) { const [i, ...resto] = parseMessage(x + frase, "2027-01-01"); assert.ok(i.kind === "gasto" && i.descricao === nome && i.valor === 18 && !resto.length, `${x}${frase}: ${JSON.stringify(i)}`); }
  const [g] = parseMessage("também recebi 300 da Ana", "2027-01-01"); assert.ok(g.kind === "recebimento" && !/tamb/i.test(g.de), JSON.stringify(g));
});

// Volta 2: a lista. "Aluguel 900 dia 5" e "escola 700 dia 7", uma embaixo da outra, no dia 1º, entravam como pagas em dezembro, sem perguntar.
const AL = conta(31, "Aluguel", 800, 10, DEZ), ES = conta(32, "Escola", 650, 8, DEZ);
const LISTAS = ["aluguel 900 dia 5\nescola 700 dia 7", "aluguel 900 dia 5, escola 700 dia 7", "o aluguel é 900 dia 5 e a escola é 700 dia 7", "bom dia\n- aluguel: R$ 900,00 dia 05\n- escola: R$ 700,00 dia 07", "dia 5 aluguel 900\ndia 7 escola 700"];
const PERGUNTA = /^Aluguel \(R\$ 900,00, dia 5\) e Escola \(R\$ 700,00, dia 7\) são contas de todo mês, ou só desta vez\?$/;
const LEITORES: Leitor[] = [null, { resposta: "Tudo pago, muito bem!", acoes: [acao("gasto", "Aluguel", { valor: 900, data: "2026-12-05" }), acao("gasto", "Escola", { valor: 700, data: "2026-12-07" })] }, { acoes: [acao("conta_fixa", "Aluguel", { valor: 900, dia: 5 }), acao("conta_fixa", "Escola", { valor: 700, dia: 7 })] }, { acoes: [acao("pagar_conta", "Aluguel"), acao("pagar_conta", "Escola")] }];
describe("lista de contas, sem dizer que pagou: nunca entra como paga", () => {
  vira([], LISTAS, { diz: PERGUNTA });
  // quem leu como gasto, ou como pago, sem ela dizer: pergunta. Quem leu como conta de todo mês já respondeu à pergunta: cadastra, e o "desfazer" volta
  vira([], [LISTAS[0]], { diz: PERGUNTA }, { leitores: LEITORES.filter((x) => x !== LEITORES[2]) });
  vira([], [LISTAS[0]], { contas: [...BASE, "Aluguel 900 dia 5", "Escola 700 dia 7"], diz: /^2 contas cadastradas/ }, { leitores: [LEITORES[2]] });
  vira([AL], [LISTAS[0]], { diz: PERGUNTA });
  vira([AL, ES], LISTAS, { contas: [...BASE, "Aluguel 900 dia 5", "Escola 700 dia 7"], diz: /^2 contas cadastradas/ });
  vira([AL, ES], [LISTAS[0]], { contas: [...BASE, "Aluguel 900 dia 5", "Escola 700 dia 7"], diz: /^2 contas cadastradas/ }, { leitores: LEITORES });
  vira([], ["condomínio 310 dia 8\nacademia 95,50 dia 9\nplano de saúde 412 dia 14"], { diz: /^Condomínio \(R\$ 310,00, dia 8\), Academia \(R\$ 95,50, dia 9\) e Plano de saúde \(R\$ 412,00, dia 14\) são contas/ });
  // "minhas contas:" em cima, ou o salário junto, é o cadastro dela, como sempre foi
  vira([], ["minhas contas:\naluguel 900 dia 5\nescola 700 dia 7"], { contas: [...BASE, "Aluguel 900 dia 5", "Escola 700 dia 7"] });
  // uma só, com o mesmo valor, no dia que já passou: também não é o pagamento
  vira([conta(31, "Consórcio", 430, 15, DEZ)], ["consórcio 430 dia 15"], { contas: [...BASE, "Consórcio 430 dia 15"], diz: /Você já pagou o consórcio\?/ }, { dias: ["2026-12-20"] });
});

describe("a resposta: tudo de uma vez, e o desfazer também", () => {
  const JAN = ["Aluguel 900 2027-01-5 aberto", "Escola 700 2027-01-7 aberto"], AS_DUAS = ["Aluguel 900 dia 5", "Escola 700 dia 7"];
  const responde = (contas: Doc["recurring"], resposta: string, certo: { contas: string[]; gastos?: string[] }) => it(`"${resposta}"${contas.length ? ", com o aluguel já cadastrado" : ""}`, async () => {
    for (const dia of DIAS) for (const leitor of [null, { resposta: "Combinado." }]) await pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...structuredClone(contas)); } }), "2026-12-08", async (f) => {
      await f.dia(dia, 12); const era = tem(await f.ler()); await f.diz(LISTAS[0], LEITORES[leitor ? 1 : 0]); assert.deepEqual(tem(await f.ler()), era, "nada antes da resposta");
      const r = await f.diz(resposta, leitor), e = tem(await f.ler()); assert.deepEqual({ contas: e.contas, gastos: e.gastos, pagas: e.pagas }, { contas: [...certo.contas].sort(), gastos: [...era.gastos, ...(certo.gastos ?? [])], pagas: era.pagas }, `${dia}: ${r}`);
      await f.diz("desfazer"); assert.deepEqual(tem(await f.ler()), era, `${dia}: desfazer`);
    });
  });
  responde([], "todo mês", { contas: [...BASE, ...AS_DUAS] });
  responde([], "são de todo mês", { contas: [...BASE, ...AS_DUAS] });
  responde([], "só desta vez", { contas: BASE, gastos: JAN });
  responde([], "todo mês, menos a escola", { contas: [...BASE, AS_DUAS[0]], gastos: [JAN[1]] });
  responde([AL], "todo mês", { contas: [...BASE, ...AS_DUAS] });
  responde([AL], "só desta vez", { contas: [...BASE, "Aluguel 800 dia 10 {\"2027-01\":900}"], gastos: [JAN[1]] });
  it("os botões, o \"sim\" que não diz qual, e a resposta que chega depois de outro assunto", () => pessoa(base({ nunca: true, semComissao: true }), "2026-12-08", async (f) => {
    await f.dia("2027-01-01", 12); await f.diz(LISTAS[0]); const d = await f.ler(); assert.deepEqual(d.conversa.at(-1)!.cartoes?.botoes?.map((b) => [b.titulo, b.texto]), [["Todo mês", "todo mês"], ["Só desta vez", "só desta vez"]]);
    assert.match(await f.diz("sim"), PERGUNTA); assert.deepEqual(tem(await f.ler()).contas, BASE);
    await f.diz("todo mês"); assert.deepEqual(tem(await f.ler()).contas, [...BASE, ...AS_DUAS].sort());
  }));
});

describe("gasto continua gasto", () => {
  vira([], ["mercado 90 dia 5\nuber 25 dia 3"], { gastos: ["Mercado 90 2026-12-5 pago", "Uber 25 2026-12-3 pago"] }, { dias: ["2026-12-12", "2026-12-20"] });
  const E_O_ALUGUEL = /\n\nAluguel \(R\$ 900,00, dia 5\) é uma conta de todo mês, ou só desta vez\?$/;
  vira([], ["aluguel 900 dia 5\nmercado 90 dia 3"], { gastos: ["Mercado 90 2026-12-3 pago"], diz: E_O_ALUGUEL }, { dias: ["2026-12-12", "2026-12-20"] });
  vira([], ["aluguel 900 dia 5\npaguei o mercado 90 dia 3", "o aluguel é 900 dia 5 e o mercado deu 90 dia 3"], { gastos: ["Mercado 90 2026-12-3 pago"], diz: E_O_ALUGUEL }, { dias: ["2027-01-01", "2026-12-12", "2026-12-20"] });
  vira([AL], ["aluguel 900 dia 5\nmercado 90 dia 3"], { contas: [...BASE, "Aluguel 900 dia 5"], gastos: ["Mercado 90 2026-12-3 pago"] }, { dias: ["2026-12-12"] });
  // lista grande: os gastos esperam o "sim", como sempre, e a conta também aparece na conferência
  it("cinco gastos e uma conta", () => pessoa(base({ nunca: true, semComissao: true }), "2026-12-08", async (f) => {
    await f.dia("2026-12-12", 12); const era = tem(await f.ler()), r = await f.diz("mercado 90 dia 3\nuber 25 dia 3\npadaria 18 dia 4\nfarmácia 40 dia 4\nposto 100 dia 5\naluguel 900 dia 5"); assert.match(r, /\n6\. Aluguel · R\$ 900,00 · dia 5\n/); assert.doesNotMatch(r, /desta vez/);
    assert.match(await f.diz("sim"), /\n\nAluguel \(R\$ 900,00, dia 5\) é uma conta de todo mês, ou só desta vez\?$/); await f.diz("todo mês");
    const e = tem(await f.ler()); assert.deepEqual([e.contas, e.gastos.length, e.pagas], [[...BASE, "Aluguel 900 dia 5"].sort(), era.gastos.length + 5, era.pagas]);
  }));
  // no dia 3, o "dia 3" é hoje
  vira([AL], ["aluguel 900 dia 5\nmercado 90 dia 3"], { contas: [...BASE, "Aluguel 900 dia 5"], gastos: ["Mercado 90 2027-01-3 pago"] }, { dias: ["2027-01-03"] });
  vira([], ["paguei:\naluguel 900 dia 5\nescola 700 dia 7", "aluguel 900 dia 5\nescola 700 dia 7\ntudo pago", "já foi:\naluguel 900 dia 5\nescola 700 dia 7"], { gastos: ["Aluguel 900 2026-12-5 pago", "Escola 700 2026-12-7 pago"] }, { dias: ["2027-01-01", "2026-12-12"] });
});

describe("a luz e o que muda todo mês: só a deste mês, a não ser com \"agora\", \"sempre\" ou \"todo dia\"", () => {
  const so = (mes: string) => ["Internet 100 dia 20", `Luz 200 dia 10 {"${mes}":180}`];
  for (const [dia, mes] of [["2027-01-01", "2027-01"], ["2026-12-20", "2026-12"]]) vira([], ["a luz é 180 dia 12", "e a luz é 180 dia 12"], { contas: so(mes) }, { dias: [dia], leitores: [null, { acoes: [acao("conta_fixa", "Luz", { valor: 180, dia: 12 })] }] });
  vira([], ["a luz agora é 180 dia 12", "a luz é sempre 180 dia 12", "a luz é 180 todo dia 12"], { contas: ["Internet 100 dia 20", "Luz 180 dia 12"] });
  vira([], ["e a internet é 120 dia 22 e a luz é 180 dia 12"], { contas: ["Internet 120 dia 22", so("2027-01")[1]] }, { dias: ["2027-01-01"] });
});

describe("\"não é\" não muda nada, e com dois valores o app não monta exemplo com as palavras dela", () => {
  vira([], ["o aluguel não é 900 dia 5", "então o aluguel não é 900"], { diz: /^Certo, não mudei nada\. Qual é o certo\? Mande assim: aluguel é 1\.000 dia 10\.$/ });
  vira([AL], ["o aluguel não é 900 dia 5"], { diz: /^Certo, não mudei nada\. Aluguel está com R\$ 800,00, dia 10\. Qual é o certo\?/ });
  vira([AL], ["aluguel é 1.000 dia 10"], { contas: [...BASE, "Aluguel 1000 dia 10"] });
  test("mercado e uber na mesma linha", () => assert.equal(perguntaAntes("mercado 90 dia 5, uber 25 dia 3", "2027-01-01"), "O dia 3 deste mês ainda não chegou. Esses gastos *já aconteceram* (em 3/12) ou *ainda vão acontecer* (em 3/01)? Mande um de cada vez, com o mês, por exemplo: *mercado 50 dia 3/12*."));
});

// Revisão de 31/12: o que a lista ainda perdia
describe("o nome parecido não é a mesma conta, e nada some da lista", () => {
  const DIA12 = { dias: ["2026-12-12"] };
  for (const [fala, gasto] of [["gás 110 dia 5\ngasolina 200 dia 3", "Gasolina 200 2026-12-3 pago"], ["aluguel 900 dia 5\naluguel da loja 1.500 dia 8", "Aluguel da loja 1500 2026-12-8 pago"], ["escola 700 dia 7\nmaterial da escola 120 dia 3", "Material da escola 120 2026-12-3 pago"], ["celular 60 dia 10\npaguei a capinha do celular 30", "Capinha do celular 30 2026-12-12 pago"], ["internet 99,90 dia 8 e internet da mãe 80 dia 10", "Internet da mãe 80 2026-12-10 pago"]] as const)
    vira(fala.startsWith("internet") ? [AL] : [], [fala], { gastos: [gasto], ...(fala.startsWith("internet") ? { contas: ["Aluguel 800 dia 10", "Internet 99.9 dia 8", "Luz 200 dia 10"] } : { diz: /é uma conta de todo mês, ou só desta vez\?$/ }) }, DIA12);
  // o nome que quem leu escreveu de outro jeito continua sendo a conta, e não vira gasto pago
  vira([], ["financiamento do carro 640 dia 9\nescola 700 dia 7"], { diz: /^Financiamento do carro \(R\$ 640,00, dia 9\) e Escola/ }, { ...DIA12, leitores: [{ acoes: [acao("gasto", "Financiamento carro", { valor: 640, data: "2026-12-09" }), acao("gasto", "Escola", { valor: 700, data: "2026-12-07" })] }] });
  // "luz 180", sem o dia, no meio: é quanto a Luz é neste mês, e não outro gasto além dela
  vira([AL, ES], ["aluguel 900 dia 5\nluz 180\nescola 700 dia 7"], { contas: ["Internet 100 dia 20", "Luz 200 dia 10 {\"2026-12\":180}", "Aluguel 900 dia 5", "Escola 700 dia 7"] }, DIA12);
  it("\"recebi 3000 hoje\" no meio: a conta de baixo não vira dinheiro que entrou", () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(structuredClone(AL), structuredClone(ES)); } }), "2026-12-08", async (f) => {
    for (const dia of ["2026-12-12", "2027-01-02"]) { await f.dia(dia, 12); await f.diz("aluguel 900 dia 5\nrecebi 3000 hoje\nescola 700 dia 7"); const d = await f.ler(); assert.deepEqual(d.incomes.filter((i) => /escola/i.test(i.descricao)), [], dia); assert.deepEqual(tem(d).contas, [...BASE, "Aluguel 900 dia 5", "Escola 700 dia 7"].sort(), dia); }
  }));
});

describe("o botão tocado depois ainda vale, e o \"Certo\" não engana", () => {
  const AS_DUAS = [...BASE, "Aluguel 900 dia 5", "Escola 700 dia 7"].sort(), JAN = ["Aluguel 900 2027-01-5 aberto", "Escola 700 2027-01-7 aberto"];
  const depois = (nome: string, meio: [string, number, string][], botao: string, certo: { contas?: string[]; gastos?: string[] }, diz?: RegExp) => it(nome, () => pessoa(base({ nunca: true, semComissao: true }), "2026-12-08", async (f) => {
    await f.dia("2027-01-01", 12); const era = tem(await f.ler()); await f.diz(LISTAS[0]); for (const [dia, h, t] of meio) { await f.dia(dia, h); if (t) await f.diz(t); }
    const r = await f.diz(botao), e = tem(await f.ler()); assert.deepEqual(e.contas, certo.contas ?? BASE, r); assert.deepEqual(e.gastos.slice(era.gastos.length).filter((x) => !x.startsWith("Uber")), certo.gastos ?? [], r); if (diz) assert.match(r, diz);
  }));
  depois("depois de \"uber 25\"", [["2027-01-01", 13, "uber 25"]], "todo mês", { contas: AS_DUAS });
  depois("\"só desta vez\", depois de \"uber 25\"", [["2027-01-01", 13, "uber 25"]], "só desta vez", { gastos: JAN });
  // no dia 3 (depois das 20 horas), e o dia 5 continua sendo o de janeiro
  depois("no outro dia", [["2027-01-03", 18, ""]], "só desta vez", { gastos: JAN });
  depois("dias depois: diz que não anotou", [["2027-01-06", 12, ""]], "só desta vez", {}, /^Essa pergunta já passou, e não anotei aquelas contas\./);
  for (const minhas of [[], [AL]]) it(`tocado duas vezes, não anota de novo${minhas.length ? ", com o aluguel já cadastrado" : ""}`, () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...structuredClone(minhas)); } }), "2026-12-08", async (f) => {
    await f.dia("2027-01-01", 12); await f.diz(LISTAS[0]); await f.diz("só desta vez"); const era = tem(await f.ler()); assert.equal(await f.diz("só desta vez"), "Certo, só dessa vez."); assert.deepEqual(tem(await f.ler()), era);
  }));
  for (const r of ["não", "as duas", "todas"]) it(`"${r}" não diz qual: pergunta de novo`, () => pessoa(base({ nunca: true, semComissao: true }), "2026-12-08", async (f) => { await f.dia("2027-01-01", 12); await f.diz(LISTAS[0]); assert.match(await f.diz(r), PERGUNTA); }));
});

describe("no dia 1º, com o \"já pagou?\" no ar, e a luz com outro dia", () => {
  it("a lista das contas não ouve \"De qual: Escola de dezembro ou Aluguel de dezembro?\"", () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(structuredClone(AL), structuredClone(ES)); } }), "2026-12-08", async (f) => {
    const { rodarIniciativa } = await import("../src/lib/rodarIniciativa");
    await f.dia("2027-01-01", 13); assert.ok(await rodarIniciativa({ hoje: "2027-01-01", hora: 13, agora: new Date() }), "a pergunta do dia 1º saiu"); await f.dia("2027-01-01", 15); assert.match(await f.diz(LISTAS[0]), /^2 contas cadastradas/);
  }));
  vira([], ["a luz é 180 dia 12"], { contas: ["Internet 100 dia 20", "Luz 200 dia 10 {\"2027-01\":180}"], diz: /O vencimento segue dia 10: se mudou, mande muda a luz para dia 12\./ }, { dias: ["2027-01-01"] });
});

describe("quem está chegando: a primeira lista fica cadastrada na hora, como já era", () => {
  const LISTA = "aluguel 900 dia 5\nluz 180 dia 12\ninternet 99,90 dia 20\nnetflix 39,90 dia 18", QUATRO = ["Aluguel 900 dia 5", "Internet 99.9 dia 20", "Luz 180 dia 12", "Netflix 39.9 dia 18"];
  const lidas = { acoes: [acao("conta_fixa", "Aluguel", { valor: 900, dia: 5 }), acao("conta_fixa", "Luz", { valor: 180, dia: 12 }), acao("conta_fixa", "Internet", { valor: 99.9, dia: 20 }), acao("conta_fixa", "Netflix", { valor: 39.9, dia: 18 })] };
  // com a pergunta, só a Netflix era cadastrada, e as outras três dependiam da resposta
  for (const feito of [false, true]) for (const leitor of [lidas, null]) it(`${feito ? "sem conta nenhuma" : "no começo"}, ${leitor ? "com" : "sem"} o Claude`, () => pessoa((d) => { d.settings.comecoEm = "2027-01-01T10:00:00Z"; if (feito) d.comecoFeito = "2027-01-01T10:00:00Z"; }, "2027-01-01", async (f) => {
    await f.dia("2027-01-01", 12); const r = await f.diz(LISTA, leitor), e = tem(await f.ler()); assert.doesNotMatch(r, /desta vez/); assert.deepEqual(e.contas, QUATRO, r); assert.equal(e.pagas, 0); assert.ok(!e.gastos.some((x) => x.endsWith("pago")), r);
    await f.diz("desfazer"); assert.deepEqual(tem(await f.ler()), { contas: [], gastos: [], pagas: 0 });
  }));
});
