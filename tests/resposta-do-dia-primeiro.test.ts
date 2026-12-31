// A resposta ao "Dezembro acabou, e ficou sem resposta", do dia 1º (pedido 343, de 31/12). "Paguei a faxina", com a pergunta de OUTRA conta no ar,
// fechava o mês inteiro. "Já paguei uma faxina de dezembro" também. "Gás hoje, consórcio já paguei" dava baixa no gás. "A faxina já paguei",
// depois de ela já ter respondido pela luz, ia para janeiro. "Não paguei nada ainda, vou pagar tudo dia 5" não era entendido. E "a faxina
// agora é 120" virava R$ 120,00 por mês. A pessoa é a de pendente-base.ts, sem rede, com a luz (200, dia 10) e a internet (100, dia 20).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, pessoa, type Doc, type Pessoa } from "./pendente-base";

const DEZ = { inicio: "2026-12-01" }, semanal = (id: number, nome: string, valor: number, semana: number) => conta(id, nome, valor, null, { ...DEZ, semana });
const acao = (tipo: string, descricao: string, mais = {}) => ({ acoes: [{ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais }] });
type Leitor = Record<string, unknown> | null;
/** o Claude no ar, só dizendo "Combinado.": o que muda é o app que faz */
const COM: Leitor = { resposta: "Combinado." }, DIA1 = "2027-01-01", J10 = "2027-01-10";

/** o que mudou: "Gás 12" (paga), "Faxina 100 12" (uma parte), "Gás → 2027-01-10" (o dia novo) */
const mudou = (era: Doc, e: Doc): string[] => {
  const nome = (d: Doc, id: number) => d.recurring.find((r) => r.id === id)!.conta;
  const l = (d: Doc) => [
    ...d.recurringPaid.filter((p) => p.pago).map((p) => `${nome(d, p.recurringId)} ${p.month.slice(5)}`), ...d.bills.map((b) => `${b.conta} ${b.valor} ${b.month.slice(5)}`),
    ...Object.entries(d.aindaDevo ?? {}).filter(([k, v]) => k.startsWith("rec:") && v).map(([k, v]) => `${nome(d, Number(k.split(":")[1]))} → ${v}`),
  ];
  const antes = l(era); return l(e).filter((x) => { const i = antes.indexOf(x); if (i >= 0) antes.splice(i, 1); return i < 0; }).sort();
};
/** a pergunta do dia 1º no ar, às 13h; ela responde às 15h */
const pergunta = async (f: Pessoa) => { await f.dia("2026-12-26"); await f.dia(DIA1, 13); assert.ok(await (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje: DIA1, hora: 13, agora: new Date() })); await f.dia(DIA1, 15); };
/** um minuto depois: a mensagem de antes já não é a de agora */
const umMinuto = (f: Pessoa) => f.muda((d) => { const antes = (x: string) => new Date(Date.parse(x) - 60_000).toISOString(); if (d.esperando) d.esperando.em = antes(d.esperando.em); for (const m of d.conversa) m.at = antes(m.at); });
interface Cena { contas: Doc["recurring"]; /** já pagas em dezembro */ pagas?: number[]; vai?: (f: Pessoa) => Promise<void>; depoisDe?: string }
const fica = ({ contas, pagas = [], vai = pergunta, depoisDe }: Cena, falas: string[], certo: string[], { leitores = [null, COM], diz }: { leitores?: Leitor[]; diz?: RegExp } = {}) => it(falas.map((x) => `"${x}"`).join(", "), async () => {
  for (const fala of falas) for (const leitor of leitores) await pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...structuredClone(contas)); for (const id of pagas) d.recurringPaid.push({ recurringId: id, month: "2026-12", pago: true, paidAt: "2026-12-20T12:00:00Z" } as Doc["recurringPaid"][number]); } }), "2026-12-08", async (f) => {
    await vai(f); if (depoisDe) { await umMinuto(f); await f.diz(depoisDe); await umMinuto(f); }
    const era = await f.ler(), r = await f.diz(fala, leitor), onde = `${fala} (${leitor === null ? "sem o Claude" : leitor === COM ? "com o Claude" : "o Claude leu"}): ${r}`;
    assert.deepEqual(mudou(era, await f.ler()), [...certo].sort(), onde); if (diz) assert.match(r, diz, onde);
    if (!certo.length) return;
    assert.match(await f.diz("desfazer", leitor), /^Desfeito/, onde); assert.deepEqual(mudou(era, await f.ler()), [], `desfazer: ${onde}`);
  });
});
const leu = (nome: string): Leitor[] => [null, acao("pagar_conta", nome)];

describe("1. com a pergunta de outra conta no ar, a de toda semana é uma semana só", () => {
  const FAXINA: Cena = { contas: [semanal(21, "Faxina", 100, 5)], pagas: [21] };
  fica(FAXINA, ["paguei a faxina", "já paguei a faxina", "a faxina já paguei", "paguei uma semana da faxina", "paguei a faxina hoje", "a faxina tá paga", "acabei de pagar a faxina", "paguei a faxina no pix"], ["Faxina 100 01"], { leitores: leu("Faxina"), diz: /^Pago: R\$ 100,00 de Faxina\. Faltam R\$ 400,00/ });
  fica(FAXINA, ["paguei a luz e a faxina"], ["Luz 12", "Faxina 100 01"]);
  fica(FAXINA, ["paguei a faxina do mês", "paguei todas as faxinas", "quitei a faxina"], ["Faxina 01"], { leitores: leu("Faxina") });
  // 2/1 cedo, com a pergunta ainda no ar
  fica({ ...FAXINA, vai: async (f) => { await pergunta(f); await f.dia("2027-01-02", 8); } }, ["paguei a faxina"], ["Faxina 100 01"], { leitores: leu("Faxina") });
  // duas de toda semana: a pergunta é de uma, e ela fala da outra
  const DUAS: Cena = { contas: [semanal(21, "Faxina da loja", 140, 5), semanal(22, "Faxina da casa", 90, 5)], pagas: [21] };
  fica(DUAS, ["paguei a faxina da loja"], ["Faxina da loja 140 01"], { leitores: leu("Faxina da loja") });
  fica(DUAS, ["paguei a faxina da casa", "a faxina da casa já paguei"], ["Faxina da casa 12"], { leitores: leu("Faxina da casa") });
  // a pergunta dela mesma continua sendo o mês de dezembro
  fica({ contas: [semanal(21, "Passadeira", 110, 2)] }, ["paguei a passadeira", "a passadeira já paguei", "já paguei a passadeira"], ["Passadeira 12"], { leitores: leu("Passadeira") });
  // a pergunta do cadastro ("Você já pagou a academia?"), em 17/12
  fica({ contas: [semanal(21, "Faxina", 100, 5)], vai: async (f) => { await f.dia("2026-12-17", 9); await f.diz("pago 90 de academia todo dia 15"); assert.deepEqual((await f.ler()).esperando?.um, ["paguei academia"]); await f.dia("2026-12-17", 11); } }, ["paguei a faxina"], ["Faxina 100 12"], { leitores: leu("Faxina") });
});

describe("2. \"uma faxina de dezembro\" é uma semana, e \"a faxina de dezembro\" é o mês", () => {
  const CENAS: Cena[] = [{ contas: [semanal(21, "Faxina", 100, 5)] }, { contas: [semanal(21, "Faxina", 100, 5)], vai: (f) => f.dia("2026-12-28", 11) }, { contas: [semanal(21, "Faxina", 100, 5)], vai: (f) => f.dia("2027-01-02", 11) }];
  for (const cena of CENAS) {
    fica(cena, ["já paguei uma faxina de dezembro", "paguei uma faxina de dezembro", "paguei só uma faxina de dezembro", "paguei uma das faxinas de dezembro", "paguei a última faxina de dezembro", "paguei uma semana da faxina de dezembro", "paguei a faxina de uma semana de dezembro", "quitei uma faxina de dezembro", "paguei a faxina uma vez em dezembro"], ["Faxina 100 12"], { leitores: leu("Faxina") });
    fica(cena, ["paguei duas faxinas de dezembro", "paguei 2 faxinas de dezembro", "já paguei duas semanas da faxina de dezembro"], ["Faxina 200 12"], { leitores: leu("Faxina") });
    fica(cena, ["paguei a faxina de dezembro", "já paguei a faxina de dezembro", "paguei todas as faxinas de dezembro", "paguei as faxinas de dezembro", "paguei a faxina de dezembro inteira", "quitei a faxina de dezembro"], ["Faxina 12"], { leitores: leu("Faxina") });
  }
  // sem o mês, com a pergunta de dezembro no ar: é uma semana dele
  fica(CENAS[0], ["já paguei uma faxina", "paguei uma semana da faxina"], ["Faxina 100 12"], { leitores: leu("Faxina") });
  fica({ contas: [semanal(23, "Diarista", 140, 3)] }, ["já paguei uma diarista de dezembro", "paguei uma semana da diarista em dezembro"], ["Diarista 140 12"], { leitores: leu("Diarista") });
  // a conta do mês não muda: "a primeira parcela" não é uma semana
  fica({ contas: [conta(31, "Curso", 260, 8, DEZ)] }, ["paguei uma parcela do curso de dezembro", "paguei o curso de dezembro"], ["Curso 12"], { leitores: leu("Curso") });
});

describe("2b. \"paguei a faxina, a segunda do mês\" é uma semana (marcava o mês inteiro, R$ 400,00)", () => {
  const contas = [semanal(21, "Faxina", 100, 5), conta(31, "Gás", 130, 8, DEZ)], em18: Cena = { contas, vai: (f) => f.dia("2026-12-18", 11) }, em5: Cena = { contas, vai: (f) => f.dia("2027-01-05", 11) };
  fica(em18, ["paguei a faxina, a segunda do mês", "paguei a faxina, a primeira do mês", "paguei a faxina, a última do mês", "paguei a primeira faxina do mês", "paguei a faxina, foi a segunda de dezembro"], ["Faxina 100 12"], { leitores: leu("Faxina"), diz: /^Pago: R\$ 100,00 de Faxina\. Faltam R\$ 300,00/ });
  fica(em18, ["a faxina dessa semana, a terceira do mês", "foi a segunda de dezembro"], ["Faxina 100 12"], { leitores: [acao("pagar_conta", "Faxina")] });
  fica(em5, ["paguei a faxina, a segunda de dezembro", "paguei a faxina, foi a última de dezembro"], ["Faxina 100 12"], { leitores: leu("Faxina") });
  // "a do mês" e "o mês na segunda-feira" continuam sendo o mês
  fica(em18, ["paguei a faxina, a do mês", "paguei a faxina do mês na segunda", "paguei a faxina de dezembro na segunda"], ["Faxina 12"], { leitores: leu("Faxina") });
  fica(em18, ["paguei o gás, a segunda do mês"], ["Gás 12"], { leitores: leu("Gás") });
});

describe("3. \"hoje\", \"amanhã\" e \"dia 10\", sem o \"paguei\", é quando ela vai pagar", () => {
  const CASA = [conta(31, "Gás", 130, 8, DEZ), conta(32, "Consórcio", 450, 9, DEZ), conta(33, "Escola", 700, 7, DEZ)], CLUBE = [conta(41, "Condomínio", 380, 6, DEZ), conta(42, "Natação", 95, 12, DEZ), conta(43, "Plano de saúde", 510, 20, DEZ)];
  const na: Cena = { contas: CASA }, em28: Cena = { contas: CASA, vai: (f) => f.dia("2026-12-28", 12) };
  const HOJE = [
    "gás hoje, consórcio já paguei", "consórcio já paguei, gás hoje", "gás hoje e consórcio já paguei", "gas hj, consorcio ja paguei", "o consórcio eu já paguei e o gás é hoje", "consórcio já paguei ontem, gás hoje", "gás só hoje, consórcio já paguei",
    "gás hoje à noite, consórcio já paguei", "hoje o gás, consórcio já paguei", "consórcio pago, gás hoje", "gás hoje\nconsórcio já paguei", "paguei o consórcio, o gás é hoje", "gás hoje, paguei o consórcio ontem", "pago o gás hoje, consórcio já paguei",
  ];
  fica(na, [...HOJE, "consórcio já paguei dia 30, gás hoje", "gás é hoje, consórcio já foi"], ["Consórcio 12"], { diz: /Gás de dezembro segue em aberto/ });
  // sem a pergunta, com o Claude no ar, ele lê primeiro
  fica(em28, HOJE, ["Consórcio 12"], { diz: /Gás de dezembro segue em aberto/ });
  const DIA10 = ["consórcio já paguei dia 30, gás dia 10", "gás dia 10, consórcio já paguei dia 30", "consórcio já paguei dia 30 e o gás dia 10", "paguei o consórcio dia 30, gás dia 10", "consórcio foi dia 30, gás dia 10", "consórcio já paguei dia 5, gás dia 10", "consórcio já paguei dia 30/12, gás dia 10/01", "consórcio já paguei dia 30 de dezembro, gás dia 10 de janeiro", "consórcio já paguei dia 28, gás é dia 10"];
  fica(na, DIA10, ["Consórcio 12", `Gás → ${J10}`]);
  fica({ ...em28, vai: (f) => f.dia("2027-01-02", 12) }, DIA10, ["Consórcio 12", `Gás → ${J10}`]);
  fica(na, ["gás amanhã, consórcio já paguei", "consórcio já paguei dia 30, gás amanhã", "gás é amanhã, consórcio já paguei"], ["Consórcio 12", "Gás → 2027-01-02"]);
  fica(na, ["gás hoje, escola amanhã, consórcio já paguei"], ["Consórcio 12", "Escola → 2027-01-02"]);
  fica(na, ["gás e escola hoje, consórcio já paguei", "gás hoje, escola hoje, consórcio já paguei"], ["Consórcio 12"]);
  fica(na, ["gás hoje, o resto já paguei"], ["Consórcio 12", "Escola 12", "Internet 12", "Luz 12"]);
  fica({ contas: CLUBE }, ["natação hoje, plano de saúde já paguei", "plano de saúde já paguei dia 29, natação hoje"], ["Plano de saúde 12"]);
  fica({ contas: CLUBE }, ["plano de saúde já paguei dia 31, condomínio dia 8, natação dia 10"], ["Plano de saúde 12", "Condomínio → 2027-01-08", `Natação → ${J10}`]);
  fica({ contas: CLUBE }, ["natação já paguei, luz hoje e internet dia 7"], ["Natação 12", "Internet → 2027-01-07"]);
  // o dia 1º, dito no dia 1º: pagou, ou vai pagar? Pergunta
  fica(na, ["gás dia 1, consórcio já paguei"], [], { leitores: [null], diz: /^Qual: / });
  // a lista do que ela já pagou continua sendo baixa
  for (const cena of [na, em28]) fica(cena, ["paguei o consórcio e o gás hoje", "paguei o consórcio ontem, o gás hoje", "paguei o consórcio ontem e o gás hoje", "consórcio já paguei hoje, gás já paguei ontem", "hoje paguei o consórcio e o gás", "gás hoje já paguei, consórcio já paguei"], ["Consórcio 12", "Gás 12"]);
  fica(na, ["consórcio já paguei dia 30, gás já paguei dia 28", "consórcio já paguei dia 30, gás dia 28"], ["Consórcio 12", "Gás 12"]);
});

describe("4. \"a faxina já paguei\", em 1/1, depois de ela já ter respondido por outra conta", () => {
  const FAXINA = [semanal(21, "Faxina", 100, 5)], depoisDe = "paguei a luz", JA = ["a faxina já paguei", "já paguei a faxina", "faxina já paguei", "a faxina eu já paguei", "já paguei a faxina também", "a faxina também paguei", "a faxina tá paga", "sim, a faxina já paguei"];
  fica({ contas: FAXINA, depoisDe }, JA, ["Faxina 12"], { leitores: leu("Faxina"), diz: /^Paga: Faxina de dezembro/ });
  fica({ contas: FAXINA, depoisDe: "vou pagar a internet dia 10" }, JA.slice(0, 2), ["Faxina 12"], { leitores: leu("Faxina") });
  fica({ contas: FAXINA, depoisDe }, ["já paguei uma faxina"], ["Faxina 100 12"], { leitores: leu("Faxina") });
  // com o dia, ou sem o "já", é a de agora, como antes
  fica({ contas: FAXINA, depoisDe }, ["paguei a faxina", "já paguei a faxina de hoje", "já paguei a faxina dessa semana"], ["Faxina 100 01"], { leitores: leu("Faxina") });
  // "dia 1", "de sexta", "hoje cedo" também são o dia: fechava dezembro inteiro (R$ 400,00) no lugar da faxina de R$ 100,00 daquele dia
  fica({ contas: FAXINA, depoisDe }, ["já paguei a faxina dia 1", "já paguei a faxina do dia 1", "já paguei a faxina 01/01", "a faxina de sexta já paguei", "já paguei a faxina dessa sexta", "já paguei a primeira faxina do ano", "já paguei a faxina de manhã"], ["Faxina 100 01"], { leitores: leu("Faxina") });
  fica({ contas: [conta(35, "Aluguel", 1200, 1, DEZ)], depoisDe }, ["já paguei o aluguel dia 1"], ["Aluguel 01"], { leitores: leu("Aluguel") });
  // a de dezembro já paga: é a de janeiro
  fica({ contas: FAXINA, pagas: [21], depoisDe }, JA.slice(0, 4), ["Faxina 100 01"], { leitores: leu("Faxina") });
  // sem a pergunta do dia 1º, nada muda
  fica({ contas: FAXINA, vai: (f) => f.dia(DIA1, 15), depoisDe }, ["a faxina já paguei"], ["Faxina 100 01"], { leitores: leu("Faxina") });
  // a do mês que vence no dia 1º também
  fica({ contas: [conta(35, "Aluguel", 1200, 1, DEZ)], depoisDe }, ["o aluguel já paguei", "já paguei o aluguel"], ["Aluguel 12"], { leitores: leu("Aluguel") });
  // nome parecido não é a mesma conta: a dela está paga em dezembro, e a outra está em aberto (dizia "de dezembro já estava paga", e não anotava)
  fica({ contas: [conta(36, "Plano do celular", 60, 1, DEZ), conta(37, "Plano de saúde", 510, 20, DEZ)], pagas: [36], depoisDe }, ["já paguei o plano do celular", "o plano do celular já paguei"], ["Plano do celular 01"], { leitores: leu("Plano do celular") });
  fica({ contas: [conta(38, "Escola", 700, 7, DEZ), conta(39, "Escola de inglês", 320, 1, DEZ)], pagas: [39], depoisDe }, ["já paguei a escola de inglês"], ["Escola de inglês 01"], { leitores: leu("Escola de inglês") });
});

describe("5. sem o Claude: \"não paguei nada ainda, vou pagar tudo dia 5\" e \"o gás é dia 10… e o aluguel eu já paguei\"", () => {
  const contas = [conta(31, "Gás", 130, 8, DEZ), conta(32, "Aluguel", 1200, 5, DEZ)], TODAS = ["Aluguel", "Gás", "Internet", "Luz"].map((x) => `${x} → 2027-01-05`);
  fica({ contas }, ["não paguei nada ainda, vou pagar tudo dia 5", "ainda não paguei nada, vou pagar tudo dia 5", "não paguei nada, pago tudo dia 5", "não paguei nenhuma, vou pagar todas dia 5", "nada ainda, vou pagar tudo dia 5", "vou pagar tudo dia 5", "vou pagar todas as contas dia 5", "não paguei nada ainda, só pago dia 5"], TODAS);
  fica({ contas }, ["não paguei nada ainda, vou pagar tudo amanhã"], TODAS.map((x) => x.replace("-05", "-02")));
  // "não vou pagar tudo dia 5" é o contrário: não passa nenhuma para o dia 5
  fica({ contas }, ["não vou pagar tudo dia 5", "não vou conseguir pagar tudo dia 5", "ainda não vou pagar todas dia 5"], []);
  fica({ contas }, ["o gás é dia 10… e o aluguel eu já paguei", "o gás é dia 10... e o aluguel eu já paguei", "o gás é dia 10 e o aluguel eu já paguei", "o gás é dia 10, aluguel já paguei", "o aluguel eu já paguei… o gás é dia 10", "o aluguel eu já paguei. o gás é dia 10", "o gas e dia 10 e o aluguel ja paguei", "o gás vai ser dia 10, o aluguel já paguei"], ["Aluguel 12", `Gás → ${J10}`]);
});

describe("7. \"a faxina agora é 120\", e quem leu não diz o dia da semana: continua sendo de toda semana", () => {
  const contas = [semanal(21, "Faxina", 100, 5), semanal(22, "Passadeira", 110, 2), conta(33, "Academia", 99, 10, DEZ)];
  const vale = (fala: string, nome: string, valor: number, certo: [number, number | null], mais = {}) => it(`"${fala}"`, () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...structuredClone(contas)); } }), "2026-12-28", async (f) => {
    const r = await f.diz(fala, acao("conta_fixa", nome, { valor, ...mais })), x = (await f.ler()).recurring.find((y) => y.conta === nome)!;
    assert.deepEqual([x.valor, x.semana ?? null], certo, r);
  }));
  for (const [fala, nome, v] of [["a faxina agora é 120", "Faxina", 120], ["a faxina subiu para 130", "Faxina", 130], ["a faxina passou para 90", "Faxina", 90], ["a faxina agora custa 120", "Faxina", 120], ["a faxina aumentou pra 115", "Faxina", 115], ["mudou o preço da faxina, 120", "Faxina", 120], ["a diária da faxina agora é 120", "Faxina", 120], ["a faxina agora é 120 toda semana", "Faxina", 120], ["a faxina é 100", "Faxina", 100]] as const) vale(fala, nome, v, [v, 5]);
  vale("a faxina agora é 120, vou pagar dia 8", "Faxina", 120, [120, 5]); vale("a faxina agora é 120 a partir do mês que vem", "Faxina", 120, [120, 5], { data: "2027-01-01" });
  vale("a passadeira agora é 125", "Passadeira", 125, [125, 2]);
  // com "por mês", o dia do mês ou as parcelas, ela mudou de jeito
  vale("a faxina agora é 450 por mês", "Faxina", 450, [450, null]); vale("a faxina agora é 450 todo dia 10", "Faxina", 450, [450, null], { dia: 10 }); vale("faxina 3x de 120", "Faxina", 120, [120, null], { parcelas: 3 });
  for (const [fala, v] of [["a faxina agora é 480 no total", 480], ["a faxina agora é 480 ao todo", 480], ["a faxina agora é 240 de 15 em 15", 240], ["a faxina agora é 240 a cada duas semanas", 240]] as const) vale(fala, "Faxina", v, [v, null]);
  // o preço do mês, dito de outro jeito ou sem dizer: R$ 480,00 por semana dava R$ 2.400,00 em janeiro
  for (const fala of ["a faxina agora é 480 mensais", "a faxina agora são 480 mensais", "coloca faxina 480 nas contas fixas"]) vale(fala, "Faxina", 480, [480, null]);
  vale("a academia agora é 120", "Academia", 120, [120, null]);
});
