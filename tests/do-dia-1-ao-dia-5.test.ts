// Depois da resposta do dia 1º (pedido 344, de 31/12). Em 1/1 ela diz "vou pagar tudo dia 5", o app pede "quando pagar, mande *paguei aluguel*", e no
// dia 5 a frase marcava o aluguel de JANEIRO, que vence no mesmo dia. "Gás hoje", "academia segunda" e "academia cancelei", no meio da resposta, davam
// baixa. "Já paguei todas", no dia combinado, procurava uma conta chamada "todas". O aviso dizia "Aluguel" duas vezes. E cinco contas para o dia 5
// eram a mesma frase cinco vezes. A pessoa é a de pendente-base.ts, sem rede, com a luz (200, dia 10) e a internet (100, dia 20). Dados inventados.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

const DEZ = { inicio: "2026-12-01" }, DIA1 = "2027-01-01";
const ALUGUEL = conta(31, "Aluguel", 1200, 5, DEZ), ESCOLA = conta(32, "Escola", 700, 7, DEZ), GAS = conta(33, "Gás", 130, 8, DEZ), CONSORCIO = conta(34, "Consórcio", 450, 9, DEZ), ACADEMIA = conta(35, "Academia", 99, 12, DEZ);
const FAXINA = conta(21, "Faxina", 100, null, { ...DEZ, semana: 5 });
const acao = (tipo: string, descricao: string, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
type Leitor = Record<string, unknown> | null;
/** sem o Claude, com ele só conversando, e com ele lendo as contas */
const SEM: Leitor = null, COM: Leitor = { resposta: "Combinado." }, leu = (...nomes: string[]): Leitor => ({ acoes: nomes.map((n) => acao("pagar_conta", n)) });

/** o que mudou: "Gás 12" (paga), "Mesmo 55 01" (anotado), "Gás → 2027-01-10" (o dia novo) */
const mudou = (era: Doc, e: Doc): string[] => {
  const nome = (d: Doc, id: number) => d.recurring.find((r) => r.id === id)!.conta;
  const l = (d: Doc) => [
    ...d.recurringPaid.filter((p) => p.pago).map((p) => `${nome(d, p.recurringId)} ${p.month.slice(5)}`), ...d.bills.map((b) => `${b.conta} ${b.valor} ${b.month.slice(5)}`), ...Object.entries(d.faturasPagas ?? {}).filter(([, v]) => v).map(([k]) => `Fatura ${k.slice(5, 7)}`),
    ...Object.entries(d.aindaDevo ?? {}).filter(([k, v]) => k.startsWith("rec:") && v).map(([k, v]) => `${nome(d, Number(k.split(":")[1]))} → ${v}`),
  ];
  const antes = l(era); return l(e).filter((x) => { const i = antes.indexOf(x); if (i >= 0) antes.splice(i, 1); return i < 0; }).sort();
};
/** a pergunta do dia 1º no ar, às 13h; ela responde às 15h */
const pergunta = async (f: Pessoa) => { await f.dia("2026-12-26"); await f.dia(DIA1, 13); assert.ok(await (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje: DIA1, hora: 13, agora: new Date() })); await f.dia(DIA1, 15); };
/** o que ela combinou no dia 1º, e o dia em que ela volta */
const combina = (fala = "vou pagar tudo dia 5", volta = "2027-01-05") => async (f: Pessoa) => { await pergunta(f); assert.match(await f.diz(fala), /para 05\/01/); await f.dia(volta, 12); };
interface Cena { contas: Doc["recurring"]; pagas?: number[]; vai?: (f: Pessoa) => Promise<unknown>; mexe?: (d: Doc) => void }
const abre = ({ contas, pagas = [], mexe }: Cena) => base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...structuredClone(contas)); for (const id of pagas) d.recurringPaid.push({ recurringId: id, month: "2026-12", pago: true, paidAt: "2026-12-20T12:00:00Z" } as Doc["recurringPaid"][number]); mexe?.(d); } });
const fica = (cena: Cena, falas: string[], certo: string[], { leitores = [SEM, COM], diz, naoDiz }: { leitores?: Leitor[]; diz?: RegExp; naoDiz?: RegExp } = {}) => it(falas.map((x) => `"${x}"`).join(", "), async () => {
  for (const fala of falas) for (const leitor of leitores) await pessoa(abre(cena), "2026-12-08", async (f) => {
    await (cena.vai ?? pergunta)(f);
    const era = await f.ler(), r = await f.diz(fala, leitor), onde = `${fala} (${leitor === SEM ? "sem o Claude" : leitor === COM ? "com o Claude" : "o Claude leu"}): ${r}`;
    assert.deepEqual(mudou(era, await f.ler()), [...certo].sort(), onde); if (diz) assert.match(r, diz, onde); if (naoDiz) assert.doesNotMatch(r, naoDiz, onde);
    if (!certo.length) return;
    assert.match(await f.diz("desfazer", leitor), /^Desfeito/, onde); assert.deepEqual(mudou(era, await f.ler()), [], `desfazer: ${onde}`);
  });
});

describe("1. \"paguei aluguel\", depois de ela passar o de dezembro para o dia 5: é o de dezembro", () => {
  const contas = [ALUGUEL, ESCOLA], DE_DEZ = /^Paga: Aluguel de dezembro 2026 · R\$ 1\.200,00\nA de janeiro segue em aberto\./;
  // adiantado, no dia, atrasado
  for (const dia of ["2027-01-02", "2027-01-03", "2027-01-05", "2027-01-08", "2027-01-20"]) fica({ contas, vai: combina(undefined, dia) }, ["paguei aluguel", "paguei o aluguel", "o aluguel já paguei", "paguei aluguel 1200"], ["Aluguel 12"], { leitores: [SEM, COM, leu("Aluguel")], diz: DE_DEZ });
  const vai = combina();
  fica({ contas, vai }, ["aluguel pago", "já paguei o aluguel", "paguei o aluguel hoje", "paguei o aluguel no pix", "quitei o aluguel", "acabei de pagar o aluguel"], ["Aluguel 12"], { leitores: [SEM, leu("Aluguel")], diz: DE_DEZ });
  fica({ contas, vai }, ["paguei o aluguel e a luz", "paguei aluguel, luz"], ["Aluguel 12", "Luz 12"], { leitores: [SEM, leu("Aluguel", "Luz")], diz: /Luz de dezembro 2026[^]*A de janeiro segue em aberto/ });
  fica({ contas, vai }, ["paguei escola", "a escola eu paguei"], ["Escola 12"], { leitores: [SEM, leu("Escola")] });
  fica({ contas, vai: combina("o aluguel eu pago dia 5") }, ["paguei aluguel"], ["Aluguel 12"], { diz: DE_DEZ });
  // a de janeiro, dita
  fica({ contas, vai }, ["paguei o aluguel de janeiro", "paguei o aluguel desse mês", "paguei o aluguel deste mês", "o aluguel desse mês já paguei"], ["Aluguel 01"], { leitores: [SEM], diz: /^Paga: Aluguel de janeiro/ });
  fica({ contas, vai }, ["paguei o aluguel de dezembro"], ["Aluguel 12"]);
  // o aluguel de janeiro subiu para 1.250: o valor diz de qual é
  const subiu = { contas: [conta(31, "Aluguel", 1200, 5, { ...DEZ, valoresMes: { "2027-01": 1250 } })], vai };
  fica(subiu, ["paguei aluguel 1250", "paguei 1250 do aluguel"], ["Aluguel 01"]); fica(subiu, ["paguei aluguel 1200", "paguei aluguel"], ["Aluguel 12"], { diz: DE_DEZ });
  // "paguei 500 do aluguel": pergunta, e do mês certo
  fica({ contas, vai }, ["paguei 500 do aluguel"], [], { diz: /^Aluguel de dezembro aqui é de R\$ 1\.200,00/ });
  // dezembro já pago, ou sem nada combinado: é janeiro, como sempre
  fica({ contas, vai: async (f) => { await vai(f); await f.diz("paguei aluguel"); } }, ["paguei o aluguel de janeiro"], ["Aluguel 01"], { leitores: [SEM] });
  // a mesma frase duas vezes no mesmo dia: a segunda não é a de janeiro
  for (const frase of ["já paguei o gás", "paguei o gás", "o gás já paguei", "já paguei gás 130"]) for (const vaiAntes of [pergunta, combina()]) it(`"${frase}", mandada duas vezes`, async () => {
    for (const leitor of [SEM, leu("Gás")]) await pessoa(abre({ contas: [GAS] }), "2026-12-08", async (f) => {
      await vaiAntes(f); const era = await f.ler(); assert.match(await f.diz(frase, leitor), /^Paga: Gás de dezembro/); assert.deepEqual(mudou(era, await f.ler()), ["Gás 12"]);
      const depois = await f.ler(), r = await f.diz(frase, leitor); assert.deepEqual(mudou(depois, await f.ler()), [], r); assert.equal(r, "Gás de dezembro já está paga. Se foi a de janeiro, mande paguei gás de janeiro.");
      if (leitor === SEM) { await f.diz("paguei gás de janeiro"); assert.deepEqual(mudou(depois, await f.ler()), ["Gás 01"]); }
    });
  });
  // sem a pergunta, o app ensina "era a de janeiro", que troca. Antes ele pedia para mandar de novo, e as duas ficavam pagas
  it("quando era a de janeiro, a frase que o app ensina troca, e a mesma frase de novo não paga a segunda calada", () => pessoa(abre({ contas: [GAS] }), "2026-12-08", async (f) => {
    await f.dia("2027-01-02", 12); const era = await f.ler(), r = await f.diz("paguei o gás"); assert.match(r, /Se era a de janeiro, mande era a de janeiro\./); assert.doesNotMatch(r, /mande de novo/);
    await f.diz("paguei gas"); assert.deepEqual(mudou(era, await f.ler()), ["Gás 12"]);
    await f.diz("era a de janeiro"); assert.deepEqual(mudou(era, await f.ler()), ["Gás 01"]);
  }));
  it("com o de dezembro já pago, \"paguei aluguel\" no dia seguinte é o de janeiro", () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await vai(f); await f.diz("paguei aluguel"); await f.dia("2027-01-06", 12); const era = await f.ler(), r = await f.diz("paguei aluguel"); assert.deepEqual(mudou(era, await f.ler()), ["Aluguel 01"], r); assert.match(r, /^Paga: Aluguel/);
  }));
  fica({ contas, pagas: [31], vai }, ["paguei aluguel"], ["Aluguel 01"], { leitores: [SEM, leu("Aluguel")] });
  fica({ contas, vai: async (f) => { await pergunta(f); await f.dia("2027-01-05", 12); } }, ["paguei aluguel"], ["Aluguel 01"], { diz: /A de dezembro também está em aberto/ });
  // muito depois do dia combinado, é a de agora
  fica({ contas, vai: combina(undefined, "2027-01-30") }, ["paguei aluguel"], ["Aluguel 01"]);
  // vale o dia mais perto: em 20/1 a internet de janeiro vence hoje, e o próprio aviso pede "paguei internet". Dava baixa na de dezembro
  fica({ contas, vai: combina(undefined, "2027-01-20") }, ["paguei internet", "paguei a internet", "internet paga"], ["Internet 01"], { leitores: [SEM, leu("Internet")], diz: /^Paga: Internet · R\$ 100,00\nA de dezembro também está em aberto\. Já pagou\? Mande: paguei internet de dezembro/ });
  fica({ contas, vai: combina(undefined, "2027-01-20") }, ["vou pagar a internet só dia 25"], ["Internet → 2027-01-25"], { leitores: [SEM], diz: /^Certo: Internet de janeiro fica para 25\/01/ });
  fica({ contas, vai: combina(undefined, "2027-01-20") }, ["não paguei a internet"], [], { leitores: [SEM], diz: /^Certo: Internet de janeiro segue em aberto/ });
  fica({ contas, vai: combina(undefined, "2027-01-10") }, ["paguei a luz"], ["Luz 01"]);
  // "vou pagar tudo dia 20", e em 5/1 e em 5/2 ela paga o aluguel que vence no dia
  for (const [dia, mes] of [["2027-01-05", "01"], ["2027-02-05", "02"]]) fica({ contas, vai: async (f) => { await pergunta(f); await f.diz("vou pagar tudo dia 20"); await f.dia(dia, 12); } }, ["paguei aluguel"], [`Aluguel ${mes}`]);
  // a fatura também: a de janeiro vence hoje
  it("a fatura de janeiro, no dia dela, com a de dezembro combinada para o dia 5", () => pessoa(abre({ contas, mexe: (d) => {
    d.settings.cartao = { nome: "Nubank", fechamento: 1, vencimento: 18 } as Doc["settings"]["cartao"];
    d.bills.push(gasto(71, "2026-11", "Geladeira", 300, 20, { noCartao: true }), gasto(72, "2026-12", "Tênis", 260, 20, { noCartao: true }));
  } }), "2026-12-08", async (f) => {
    await pergunta(f); await f.muda((d) => { d.aindaDevo = { "fatura:2026-12": "2027-01-05" }; }); await f.dia("2027-01-18", 12);
    const era = await f.ler(), r = await f.diz("paguei a fatura"); assert.deepEqual(mudou(era, await f.ler()), ["Fatura 01"], r);
  }));
  // a de toda semana, no mesmo dia: "paguei faxina de janeiro" daria baixa no mês inteiro (R$ 500,00). O app pede com o valor de uma vez
  it("a faxina, depois de fechar a de dezembro: a frase que o app pede marca uma semana", () => pessoa(abre({ contas: [FAXINA] }), "2026-12-08", async (f) => {
    await pergunta(f); await f.diz("já paguei tudo"); const era = await f.ler(), r = await f.diz("paguei a faxina"), pede = r.match(/mande (paguei faxina[^.]*)\./)?.[1];
    assert.deepEqual(mudou(era, await f.ler()), [], r); assert.ok(pede, r); await f.diz(pede); assert.deepEqual(mudou(era, await f.ler()), ["Faxina 100 01"], `${r} → ${pede}`);
  }));
  // "vou pagar só dia 10" e "não paguei", no dia 5: também é o de dezembro
  fica({ contas, vai }, ["vou pagar o aluguel só dia 10"], ["Aluguel → 2027-01-10"], { leitores: [SEM], diz: /^Certo: Aluguel de dezembro fica para 10\/01/ });
  fica({ contas, vai }, ["não paguei o aluguel"], [], { leitores: [SEM], diz: /^Certo: Aluguel de dezembro segue em aberto/ });

  it("o botão \"Paguei\" do aviso marca a conta que o aviso mostrou", () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await vai(f); const { pagarPorRef } = await import("../src/lib/contaPorRef");
    for (const [mes, certo] of [["2026-12", "Aluguel 12"], ["2027-01", "Aluguel 01"]] as const) { const era = await f.ler(); await pagarPorRef(`rec:31:${mes}`, "app"); assert.deepEqual(mudou(era, await f.ler()), [certo]); }
  }));
  it("a fatura de dezembro, combinada para o dia 5", () => pessoa(abre({ contas, mexe: (d) => {
    d.settings.cartao = { nome: "Nubank", fechamento: 1, vencimento: 8 } as Doc["settings"]["cartao"];
    d.bills.push(gasto(71, "2026-11", "Geladeira", 300, 20, { noCartao: true }), gasto(72, "2026-12", "Tênis", 260, 20, { noCartao: true }));
  } }), "2026-12-08", async (f) => {
    await pergunta(f); await f.muda((d) => { d.aindaDevo = { "fatura:2026-12": "2027-01-05" }; }); await f.dia("2027-01-05", 12);
    const era = await f.ler(), r = await f.diz("paguei a fatura");
    assert.deepEqual(mudou(era, await f.ler()), ["Fatura 12"], r); assert.match(r, /^Paga: Fatura Nubank de dezembro 2026 · R\$ 300,00\nA de janeiro segue em aberto\./);
  }));
});

const TODAS5 = ["Academia", "Consórcio", "Escola", "Gás", "Internet", "Luz"], CASA: Cena = { contas: [ESCOLA, GAS, CONSORCIO, ACADEMIA] }, SEM_PERGUNTA: Cena = { ...CASA, vai: (f) => f.dia("2027-01-02", 12) };
describe("2. o que ela ainda vai pagar não sai como pago", () => {
  for (const cena of [CASA, SEM_PERGUNTA]) {
    fica(cena, ["já paguei a escola dia 30, gás hoje", "já paguei a escola dia 28, o gás é hoje", "gás hoje, já paguei a escola dia 30"], ["Escola 12"], { diz: /Gás de dezembro segue em aberto/ });
    fica(cena, ["gás hoje consórcio já paguei", "consórcio já paguei gás hoje", "gás hoje o consórcio já paguei"], ["Consórcio 12"], { diz: /Gás de dezembro segue em aberto/ });
    fica(cena, ["academia segunda, consórcio já paguei", "consórcio já paguei na quarta, academia na segunda", "academia segunda consórcio já paguei", "academia na segunda e o consórcio já paguei"], ["Consórcio 12", "Academia → 2027-01-04"]);
    fica(cena, ["paguei o consórcio dia 5, gás dia 10", "paguei a escola dia 7, a luz dia 10, a academia dia 12", "academia quinta, consórcio já paguei"], [], { leitores: [SEM], diz: /^Qual: / });
    fica(cena, ["paguei o consórcio dia 5, gás dia 10", "academia quinta, consórcio já paguei"], [], { leitores: [COM] });
    fica(cena, ["hoje pago a luz", "hoje eu pago a luz", "hoje vou pagar a luz", "pago a luz hoje", "hoje pago a luz e a internet", "hj pago o gás", "a luz pago hoje", "a luz e a internet pago hoje"], [], { naoDiz: /Paga:/ });
    // o valor e o dia do que ela ainda vai pagar, e a sexta que pode ser hoje ou ontem: pergunta
    fica(cena, ["gás 90 dia 10, consórcio já paguei", "consórcio já paguei, gás 90,50 dia 10", "gás 90 segunda, consórcio já paguei", "gás de 90 dia 10, consórcio já paguei", "gás 90 hoje, consórcio já paguei", "gás sexta, consórcio já paguei"], []);
    // o que ela pagou continua sendo baixa
    fica(cena, ["hoje paguei a luz", "paguei a luz hoje", "luz paga hoje", "a luz paga hoje"], ["Luz 12"], { leitores: [SEM] });
    fica(cena, ["paguei o consórcio ontem, o gás hoje", "paguei o consórcio e o gás hoje", "paguei o consórcio na quarta e o gás ontem"], ["Consórcio 12", "Gás 12"], { leitores: [SEM] });
  }
  // sem a pergunta, "tudo" não tem dono: não grava
  fica(SEM_PERGUNTA, ["tudo pago, academia hoje", "paguei todas, só o gás que é hoje"], []);
  const menos = (n: string) => TODAS5.filter((x) => x !== n).map((x) => `${x} 12`);
  fica(CASA, ["paguei todas, só o gás que é hoje", "tudo pago, gás hoje", "paguei tudo, só o gás hoje", "paguei todas, menos o gás que é hoje", "tudo pago, só falta o gás hoje"], menos("Gás"), { diz: /Gás de dezembro segue em aberto/ });
  fica(CASA, ["tudo pago, academia hoje", "paguei todas, a academia eu pago hoje"], menos("Academia"));
  fica(CASA, ["hoje pago tudo", "hoje vou pagar todas"], [], { diz: /^Certo, fica como está\./ });
});

describe("3. pergunta, dívida e cancelamento não são pagamento", () => {
  const cenas: Cena[] = [{ contas: [ALUGUEL, ACADEMIA, FAXINA] }, { contas: [ALUGUEL, ACADEMIA, FAXINA], vai: (f) => f.dia("2027-01-02", 12) }];
  for (const cena of cenas) {
    fica(cena, ["o aluguel já paguei?", "a luz eu já paguei?", "aluguel paguei?", "já paguei o aluguel?", "a luz e a internet já paguei?", "luz paga?", "o aluguel já foi pago?"], []);
    fica(cena, ["o aluguel já paguei?"], [], { leitores: [leu("Aluguel")] });
    fica(cena, ["academia cancelei", "cancelei a academia", "a academia foi cancelada", "a faxina tô devendo uma", "tô devendo a faxina", "paguei tudo, a academia cancelei", "paguei todas, a faxina tô devendo uma"], []);
    fica(cena, ["luz já paguei, academia cancelei", "academia cancelei, luz já paguei", "paguei a luz, a faxina tô devendo uma", "a faxina tô devendo uma, luz já paguei"], ["Luz 12"], { leitores: [SEM], naoDiz: /Pag[ao]: (?:Academia|R\$ [\d.,]+ de Faxina|Faxina)/ });
    fica(cena, ["a luz já paguei, e a internet?"], ["Luz 12"]);
    // "quanto sobrou?" não é uma conta
    fica(cena, ["paguei a luz, quanto sobrou?", "paguei a luz, quanto falta?"], ["Luz 12"], { leitores: [SEM], naoDiz: /Não achei/ });
    // "ainda devo a internet": essa não, e a outra ela pagou
    fica(cena, ["paguei a luz mas ainda devo a internet", "paguei a luz, ainda devo a internet", "paguei a luz e ainda devo a internet e a academia", "ainda devo a internet, a luz paguei", "ainda devo a academia e a internet, a luz paguei"], ["Luz 12"], { leitores: [SEM], diz: /Internet de dezembro segue em aberto/ });
    fica(cena, ["paguei a academia que tava devendo", "paguei a academia, cancelei o cartão"], ["Academia 12"], { leitores: [SEM] });
    // a que só pede um ok conta
    fica(cena, ["luz já paguei, tá?"], ["Luz 12"], { leitores: [SEM] });
  }
  it("perguntar não tira a pergunta do ar: o \"sim\" de depois ainda responde", () => pessoa(abre({ contas: [] }), "2026-12-08", async (f) => {
    await pergunta(f); const era = await f.ler(); await f.diz("a luz já paguei?"); assert.deepEqual(mudou(era, await f.ler()), []);
  }));
});

describe("4. no dia combinado", () => {
  const contas = [ALUGUEL, ESCOLA], todas = ["Aluguel 12", "Escola 12", "Internet 12", "Luz 12"];
  fica({ contas, vai: combina() }, ["já paguei todas", "paguei todas", "paguei tudo", "tudo pago", "todas pagas", "paguei todas as contas", "paguei tudo hoje"], todas);
  fica({ contas, vai: combina(undefined, "2027-01-08") }, ["já paguei todas"], todas);
  for (const dia of ["2027-01-03", "2027-01-05"]) fica({ contas, vai: combina(undefined, dia) }, ["paguei tudo de dezembro", "já paguei todas de dezembro", "paguei todas as contas de dezembro", "tudo pago de dezembro", "paguei tudo do mês passado"], todas);
  // só as que ela passou para o dia
  fica({ contas, vai: combina("o aluguel eu pago dia 5") }, ["já paguei todas"], ["Aluguel 12"]);
  // antes do dia, ou sem nada combinado, não dá para saber de quais ela fala
  fica({ contas, vai: combina(undefined, "2027-01-03") }, ["já paguei todas"], []);
  fica({ contas, vai: async (f) => { await pergunta(f); await f.dia("2027-01-05", 12); } }, ["já paguei todas"], []);
  // ela anotou outra coisa antes, e a resposta terminava com "Errou? Mande desfazer": não é pergunta
  for (const antes of [["mercado 45", "uber 20"], ["paguei a luz"]]) it(`"já paguei todas", depois de "${antes.join(", ")}"`, () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await combina()(f); const era = await f.ler(); for (const x of antes) assert.match(await f.diz(x), /Errou\? Mande/); const r = await f.diz("já paguei todas");
    assert.deepEqual(mudou(era, await f.ler()).filter((x) => / 12$/.test(x)), todas, r);
  }));
  it("com outra pergunta no ar, \"paguei tudo\" é a resposta dela", () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await combina()(f); await f.diz("comprei um tênis com a minha irmã", { resposta: "Que bom! Você pagou tudo ou ela dividiu?" });
    const era = await f.ler(), r = await f.diz("paguei tudo", COM); assert.deepEqual(mudou(era, await f.ler()), [], r);
  }));
  it("os avisos dizem o mês de cada aluguel", () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await combina()(f); const { getComputed } = await import("../src/lib/repo"), { contasDaManha } = await import("../src/lib/quatroAvisos"), { c, ds, doc } = await getComputed("2027-01-05");
    const t = contasDaManha(c, c.overview.atual!, ds, doc.sent, "2027-01-05").texto.replace(/\u00a0/g, " ");
    assert.match(t, /Aluguel de dezembro \(R\$ 1\.200,00\)/, t); assert.match(t, /Aluguel de janeiro \(R\$ 1\.200,00\)/, t); assert.doesNotMatch(t, /Aluguel \(/, t);
    // a luz também, que em janeiro vence em outro dia: a frase que o aviso pede tem que marcar a de dezembro
    assert.match(t, /Luz de dezembro \(R\$ 200,00\)/, t);
  }));
});

describe("5. sem o Claude, com a pergunta no ar", () => {
  const menos = (n: string) => TODAS5.filter((x) => x !== n).map((x) => `${x} 12`);
  fica(CASA, ["só falta o gás", "agora só falta o gás", "só faltou o gás"], menos("Gás"), { leitores: [SEM], diz: /Gás de dezembro segue em aberto/ });
  fica(CASA, ["já foi tudo pago mês passado", "foi tudo pago no mês passado", "tudo pago mês passado", "já paguei tudo mês passado", "já foi tudo pago"], TODAS5.map((x) => `${x} 12`), { leitores: [SEM] });
  fica(CASA, ["gás hoje, o resto dia 5", "gás hoje e o resto dia 5", "gás hoje, as outras só dia 5", "gás hoje, o resto pago dia 5"], TODAS5.filter((x) => x !== "Gás").map((x) => `${x} → 2027-01-05`), { leitores: [SEM], diz: /Gás de dezembro segue em aberto/ });
  // quem pagou foi outra pessoa: não dá para saber se saiu do dinheiro dela
  fica(CASA, ["a escola meu marido pagou", "meu marido já pagou a escola", "minha mãe pagou a luz"], []);
  // sem a pergunta, ou com o Claude só conversando, "só falta o gás" pode ser de outro assunto
  fica(CASA, ["só falta o gás"], [], { leitores: [COM] }); fica(SEM_PERGUNTA, ["só falta o gás", "já foi tudo pago mês passado", "gás hoje, o resto dia 5"], []);
});

describe("6. todas para o mesmo dia: uma linha só", () => {
  const cinco = { contas: [ALUGUEL, ESCOLA, ACADEMIA] }, dia5 = ["Academia", "Aluguel", "Escola", "Internet", "Luz"].map((x) => `${x} → 2027-01-05`), vezes = (r: string) => r.split("Nos outros meses, o dia é o de sempre.").length - 1;
  fica(cinco, ["vou pagar tudo dia 5", "não paguei nada ainda, vou pagar tudo dia 5"], dia5, { diz: /^Certo: as cinco de dezembro ficam para 05\/01: Aluguel, Escola, Luz, Academia e Internet\. Nos outros meses, o dia é o de sempre\. Quando pagar, mande "paguei" e o nome da conta\.\n/, naoDiz: /fica para/ });
  // só duas: continua uma linha para cada, e "nos outros meses" sai uma vez
  fica({ contas: [] }, ["vou pagar tudo dia 5"], ["Internet → 2027-01-05", "Luz → 2027-01-05"], { diz: /^Certo: Luz de dezembro fica para 05\/01[^]*Nos outros meses[^]*Internet de dezembro fica para 05\/01/, naoDiz: /Nos outros meses[^]*Nos outros meses/ });
  // a de toda semana não muda de dia, e diz por quê
  fica({ contas: [FAXINA, GAS] }, ["vou pagar tudo dia 5"], ["Gás → 2027-01-05", "Internet → 2027-01-05", "Luz → 2027-01-05"], { diz: /as três de dezembro ficam para 05\/01: Gás, Luz e Internet\.[^]*Faxina de dezembro é de toda semana/ });
  // só algumas: cada uma diz o dia dela, e "nos outros meses" sai uma vez
  it("\"a luz e a internet só pago dia 5\"", () => pessoa(abre(cinco), "2026-12-08", async (f) => { await pergunta(f); const r = await f.diz("a luz e a internet só pago dia 5"); assert.match(r, /Luz de dezembro fica para 05\/01[^]*Internet de dezembro fica para 05\/01/); assert.equal(vezes(r), 1, r); }));
});

describe("7. \"55 mesmo\", depois de \"A fatura toda deu R$ 55,00?\"", () => {
  const cartao = (d: Doc) => { d.settings.cartao = { nome: "Nubank", fechamento: 28, vencimento: 5 } as Doc["settings"]["cartao"]; d.bills.push(gasto(71, "2026-12", "Geladeira", 873.4, 2, { noCartao: true })); };
  const vai = async (f: Pessoa) => { await f.dia("2026-12-12", 12); await f.muda((d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), frase: "fatura de janeiro {v}", tinha: 873.4, confere: "fatura de janeiro 55" }; }); };
  for (const fala of ["55 mesmo", "deu 55 mesmo", "isso, 55 mesmo", "é 55 mesmo", "sim, 55 mesmo", "55 reais mesmo", "55 sim", "foi 55 mesmo"]) it(`"${fala}"`, async () => {
    for (const leitor of [SEM, { acoes: [] }]) await pessoa(abre({ contas: [], mexe: cartao }), "2026-12-08", async (f) => {
      await vai(f); const r = await f.diz(fala, leitor), d = await f.ler();
      assert.ok(!d.bills.some((b) => b.valor === 55 && !b.ajusteFatura), r); assert.match(r, /55,00/, r); assert.equal(d.esperando, undefined, r);
    });
  });
  it("\"55 mesmo?\" pergunta, e não troca", () => pessoa(abre({ contas: [], mexe: cartao }), "2026-12-08", async (f) => { await vai(f); const era = JSON.stringify((await f.ler()).bills); await f.diz("55 mesmo?", COM); assert.equal(JSON.stringify((await f.ler()).bills), era); }));
});

describe("8. a frase que o app ensina marca a conta de que ele falou", () => {
  const contas = [ALUGUEL, ESCOLA], some = (d: Doc, foto: Doc) => { for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k]; Object.assign(d, structuredClone(foto)); };
  // em 6/1, "Escola vence amanhã… mande paguei escola", com a de dezembro combinada para o dia 5, marcava a de dezembro
  for (const dia of ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-12", "2027-01-20"]) it(`os avisos de ${dia.slice(8)}/01`, () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await combina()(f); const foto = structuredClone(await f.ler()), { rodarLembretes } = await import("../src/lib/lembretes"), { buildDailyAlerts } = await import("../src/lib/notify"), { getComputed } = await import("../src/lib/repo"), { contasDaManha } = await import("../src/lib/quatroAvisos");
    await f.dia(dia, 9); const { c, ds, doc } = await getComputed(dia), textos = [contasDaManha(c, c.overview.atual!, ds, doc.sent, dia).texto, ...(await buildDailyAlerts(dia)).map((p) => `${p.payload.title}: ${p.payload.body}`)];
    for (const hora of [8, 14]) { await f.dia(dia, hora); textos.push((await rodarLembretes({ hoje: dia, hora, simular: true })).enviado ?? ""); }
    const frases = [...new Set(textos.flatMap((t) => t.match(/[Mm]ande "(paguei [^"]+)"/)?.[1] ?? []))]; assert.ok(frases.length, textos.join("\n"));
    for (const frase of frases) {
      const mes = frase.match(/^paguei .+ de (dezembro|janeiro)$/)?.[1]; assert.ok(mes, frase);
      await f.muda((d) => some(d, foto)); await f.dia(dia, 15); const era = await f.ler(), r = await f.diz(frase);
      assert.match(mudou(era, await f.ler()).join(), mes === "dezembro" ? /^\S+ 12$/ : /^\S+ 01$/, `${frase}: ${r}`);
    }
  }));
  it("quem não combinou nada continua com o aviso de sempre", () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await pergunta(f); await f.dia("2027-01-06", 14); const { rodarLembretes } = await import("../src/lib/lembretes");
    assert.match((await rodarLembretes({ hoje: "2027-01-06", hora: 14, simular: true })).enviado ?? "", /^Escola vence amanhã.*mande "paguei escola"\.$/s);
  }));
  // "já paguei o aluguel?" → "Aluguel de janeiro: ainda em aberto… mande paguei aluguel", que marcava o de dezembro
  it("a resposta de \"já paguei o aluguel?\"", () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await combina(undefined, "2027-01-03")(f); const r = await f.diz("já paguei o aluguel?"), frase = r.match(/mande (paguei [^.]+)\./)?.[1]; assert.match(r, /^Aluguel de janeiro: ainda em aberto/); assert.equal(frase, "paguei aluguel de janeiro");
    const era = await f.ler(); await f.diz(frase!); assert.deepEqual(mudou(era, await f.ler()), ["Aluguel 01"]);
  }));
  // ela diz o mês, e depois manda a frase do aviso: é a deste mês. O app respondia "Aluguel de dezembro já está paga" e não gravava
  for (const antes of ["paguei o aluguel de dezembro", "paguei o aluguel do mês passado"]) for (const vaiAntes of [combina(), async (f: Pessoa) => { await f.dia("2027-01-05", 12); }]) it(`"${antes}" e, depois, "paguei aluguel"`, () => pessoa(abre({ contas }), "2026-12-08", async (f) => {
    await vaiAntes(f); const era = await f.ler(); await f.diz(antes); assert.deepEqual(mudou(era, await f.ler()), ["Aluguel 12"]);
    const r = await f.diz("paguei aluguel"); assert.deepEqual(mudou(era, await f.ler()), ["Aluguel 01", "Aluguel 12"], r); await f.diz("desfazer"); assert.deepEqual(mudou(era, await f.ler()), ["Aluguel 12"]);
  }));
});
