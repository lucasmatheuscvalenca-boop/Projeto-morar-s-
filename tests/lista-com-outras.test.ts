// A lista de contas com mais coisa no meio (Juiz, 31/12). "Fatura nubank 260 dia 6" ficava com os 900 do aluguel, e as outras contas sumiam; "natação 150 dia 7",
// que o app não conhece como conta, entrava como paga em dezembro; "contas de janeiro:", "tenho que pagar" e "1)" ficavam no nome da primeira, que também entrava
// como paga ou sumia. E o "desfazer" repetia as instruções. A pessoa é a de pendente-base.ts, com a luz (200, dia 10) e a internet (100, dia 20). Dados inventados.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, pessoa, type Doc } from "./pendente-base";
import { contasFaladas, listaSemComeco } from "../src/lib/conferir";
import { fold } from "../src/lib/text";

const acao = (tipo: string, descricao: string, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
type Leitor = Record<string, unknown> | null;
const tem = (d: Doc) => ({ contas: d.recurring.map((r) => `${r.conta} ${r.valor} dia ${r.dia}${Object.keys(r.valoresMes ?? {}).length ? ` ${JSON.stringify(r.valoresMes)}` : ""}`).sort(), gastos: d.bills.map((b) => `${b.conta} ${b.valor} ${b.month}-${b.dia} ${b.pago ? "pago" : "aberto"}`).sort(), pagas: d.recurringPaid.filter((p) => p.pago).map((p) => `${p.recurringId} ${p.month}`).sort() });
const AL = conta(31, "Aluguel", 900, 5, { inicio: "2026-12-01" }), LUZ = "Luz 200 dia 10", NET = "Internet 100 dia 20", ALUGUEL = "Aluguel 900 dia 5";
type Fala = [texto: string, certo: { contas?: string[]; gastos?: string[]; diz?: RegExp; naoDiz?: RegExp }, leitor?: Leitor];
/** `contas` e `gastos`: como fica depois da fala (sem dizer, igual a antes). Nada fica pago sem ela dizer, e um "desfazer" devolve tudo. */
const conversa = (nome: string, minhas: Doc["recurring"], falas: Fala[], { dia = "2027-01-01", volta = true } = {}) => it(nome, () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...structuredClone(minhas)); } }), "2026-12-08", async (f) => {
  await f.dia(dia, 12);
  for (const [i, [texto, certo, leitor = null]] of falas.entries()) {
    const era = tem(await f.ler()), r = await f.diz(texto, leitor), e = tem(await f.ler());
    assert.deepEqual(e, { contas: certo.contas ? [...certo.contas].sort() : era.contas, gastos: [...era.gastos, ...(certo.gastos ?? [])].sort(), pagas: era.pagas }, `${texto}: ${r}`);
    if (certo.diz) assert.match(r, certo.diz, texto);
    if (certo.naoDiz) assert.doesNotMatch(r, certo.naoDiz, texto);
    if (volta && i === falas.length - 1 && JSON.stringify(e) !== JSON.stringify(era)) { await f.diz("desfazer"); assert.deepEqual(tem(await f.ler()), era, `${texto}: desfazer`); }
  }
}));
const TRES = /^Aluguel \(R\$ 900,00, dia 5\), Escola \(R\$ 700,00, dia 7\) e Luz \(R\$ 180,00, dia 12\) são contas de todo mês, ou só desta vez\?$/;

describe("a fatura no meio das contas", () => {
  const LISTA = "contas de janeiro\naluguel 900 dia 5\nfatura nubank 260 dia 6\nluz 190 dia 10\ninternet 100 dia 20", FICA = { contas: [ALUGUEL, NET, 'Luz 200 dia 10 {"2027-01":190}'], diz: /A fatura de R\$ 260,00 eu não anotei: se ainda vai pagar, mande próxima fatura nubank 260; se já pagou, paguei a fatura nubank 260\./, naoDiz: /Fatura Nubank de janeiro|Outras compras/ };
  conversa("não fica com o valor do aluguel, e as outras contas não somem", [AL], [[LISTA, FICA]]);
  conversa("com quem leu dando a fatura como gasto", [AL], [[LISTA, FICA, { acoes: [acao("conta_fixa", "Aluguel", { valor: 900, dia: 5 }), acao("gasto", "Fatura Nubank", { valor: 260, data: "2026-12-06" }), acao("conta_fixa", "Luz", { valor: 190, dia: 10 }), acao("conta_fixa", "Internet", { valor: 100, dia: 20 })] }]]);
  conversa("a frase ensinada anota os 260", [AL], [[LISTA, FICA], ["próxima fatura nubank 260", { gastos: ["Fatura Nubank 260 2027-01-null aberto"] }]]);
  for (const x of ["cartão 260 dia 6", "nubank 260 dia 6", "a fatura do nubank é 260 dia 6"]) conversa(`"${x}" não entra como pago em dezembro`, [AL], [[`aluguel 900 dia 5\n${x}\nluz 190 dia 10`, { contas: [ALUGUEL, NET, 'Luz 200 dia 10 {"2027-01":190}'], diz: /A fatura de R\$ 260,00 eu não anotei/, naoDiz: /Nubank \(R\$/ }]]);
  conversa("sozinha, ou com o mês, continua valendo", [AL], [["a fatura de janeiro vai ser 1.800", { gastos: ["Fatura do cartão 1800 2027-01-null aberto"] }]]);
});

describe("o nome que o app não conhece como conta", () => {
  const LISTA = "aluguel 900 dia 5\nnatação 150 dia 7\ngás 110 dia 8\ngasolina 200 dia 3", PERGUNTA = /Aluguel \(R\$ 900,00, dia 5\), Natação \(R\$ 150,00, dia 7\) e Gás \(R\$ 110,00, dia 8\) são contas de todo mês, ou só desta vez\?$/, GASOLINA = /^Gasolina \(R\$ 200,00, dia 3\) eu não anotei: se já foi, mande gastei 200 em gasolina dia 3\/12; se ainda vai ser, vou gastar 200 em gasolina dia 3\/01\./;
  const GASTOS = { acoes: [["Aluguel", 900, "05"], ["Natação", 150, "07"], ["Gás", 110, "08"], ["Gasolina", 200, "03"]].map(([n, v, d]) => acao("gasto", String(n), { valor: v, data: `2026-12-${d}` })) };
  for (const leitor of [null, GASTOS]) {
    conversa(`entra na mesma pergunta, e a gasolina não é anotada${leitor ? ", com quem leu dando tudo como gasto" : ""}`, [AL], [[LISTA, { diz: PERGUNTA }, leitor], ["todo mês", { contas: [ALUGUEL, LUZ, NET, "Natação 150 dia 7", "Gás 110 dia 8"] }]]);
    conversa(`"só desta vez"${leitor ? ", com quem leu dando tudo como gasto" : ""}`, [AL], [[LISTA, { diz: GASOLINA }, leitor], ["só desta vez", { gastos: ["Natação 150 2027-01-7 aberto", "Gás 110 2027-01-8 aberto"] }]]);
  }
  conversa("a gasolina que ainda vai ser, com a frase ensinada", [AL], [[LISTA, {}], ["vou gastar 200 em gasolina dia 3/01", { gastos: ["Gasolina 200 2027-01-3 aberto"] }]]);
  conversa("a gasolina que já foi, com a frase ensinada", [AL], [[LISTA, {}], ["gastei 200 em gasolina dia 3/12", { gastos: ["Gasolina 200 2026-12-3 pago"] }]]);
  // com uma conta só na lista, o mercado do dia 3 entrava como pago em dezembro; no ar, numa linha só, o app perguntava
  for (const x of ["aluguel 900 dia 5\nmercado 90 dia 3", "mercado 90 dia 3, aluguel 900 dia 5"]) for (const leitor of [null, { acoes: [acao("gasto", "Mercado", { valor: 90, data: "2026-12-03" }), acao("conta_fixa", "Aluguel", { valor: 900, dia: 5 })] }]) for (const minhas of [[], [AL]])
    conversa(`"${x.replace(/\n/g, " / ")}", no dia 1º${leitor ? ", com quem leu dando como gasto" : ""}${minhas.length ? ", com o aluguel já cadastrado" : ""}`, minhas, [[x, { ...(minhas.length || leitor ? { contas: [ALUGUEL, LUZ, NET] } : {}), diz: /Mercado \(R\$ 90,00, dia 3\) eu não anotei: se já foi, mande gastei 90 em mercado dia 3\/12; se ainda vai ser, vou gastar 90 em mercado dia 3\/01\./ }, leitor]]);
  conversa("dois do dia a dia: uma frase só", [AL], [["mercado 90 dia 3\nuber 25 dia 4\naluguel 900 dia 5\nluz 180 dia 12", { contas: [ALUGUEL, NET, 'Luz 200 dia 10 {"2027-01":180}'], diz: /Mercado \(R\$ 90,00, dia 3\) e Uber \(R\$ 25,00, dia 4\) eu não anotei: já foram ou ainda vão ser\?/ }]]);
  conversa("o dia que já chegou é gasto, como sempre foi", [AL], [["aluguel 900 dia 5\nluz 180 dia 12\nmercado 90 dia 3", { contas: [ALUGUEL, NET, 'Luz 200 dia 10 {"2027-01":180}'], gastos: ["Mercado 90 2027-01-3 pago"] }]], { dia: "2027-01-04" });
});

describe("o que vem antes da lista não é nome de conta", () => {
  for (const x of ["contas de janeiro: aluguel 900 dia 5; escola 700 dia 7; luz 180 dia 12", "tenho que pagar aluguel 900 dia 5, escola 700 dia 7 e luz 180 dia 12", "as contas são: aluguel 900 dia 5, escola 700 dia 7 e luz 180 dia 12", "em janeiro: aluguel 900 dia 5\nescola 700 dia 7\nluz 180 dia 12", "1) aluguel 900 dia 5\n2) escola 700 dia 7\n3) luz 180 dia 12", "bom dia! aluguel 900 dia 5, escola 700 dia 7, luz 180 dia 12"])
    for (const dia of ["2027-01-01", "2027-01-05"]) conversa(`"${x.replace(/\n/g, " / ")}", em ${dia}`, [], [[x, { diz: TRES }]], { dia });
  conversa("\"vou pagar\" de contas que ela já tem não cria outra", [AL], [["vou pagar aluguel 900 dia 5, internet 100 dia 20", { contas: [ALUGUEL, LUZ, NET] }]], { volta: false });
  conversa("\"vou pagar\" com uma conta só conhecida: a diarista não entra como paga", [], [["vou pagar aluguel 900 dia 5, diarista 180 dia 6", { diz: /^Aluguel \(R\$ 900,00, dia 5\) e Diarista \(R\$ 180,00, dia 6\) são contas/ }]]);
  conversa("a conta depois de um gasto sem número no fim", [AL], [["aluguel 900 dia 5, gastei 60 no mercado, luz 190 dia 10", { contas: [ALUGUEL, NET, 'Luz 200 dia 10 {"2027-01":190}'], gastos: ["Mercado 60 2027-01-1 pago"] }]]);
  conversa("\"também\" não vai na frase ensinada", [AL], [["a internet também, 99,90 dia 15", { diz: /vou gastar 99,90 em internet \(/, naoDiz: /em internet também/ }]]);
});

it("o \"desfazer\" depois de \"só desta vez\" diz só o que voltou", () => pessoa(base({ nunca: true, semComissao: true }), "2026-12-08", async (f) => {
  await f.dia("2027-01-01", 12); const era = tem(await f.ler()); await f.diz("luz 180 dia 12\ncondomínio 420 dia 10\nbalé 160 dia 6"); await f.diz("só desta vez");
  assert.equal(tem(await f.ler()).gastos.length, era.gastos.length + 2);
  const r = await f.diz("desfazer"); assert.match(r, /^Desfeito: Luz de janeiro em R\$ 180,00 \| Condomínio · R\$ 420,00 · vence 10\/01 \| Balé · R\$ 160,00 · vence 06\/01\n/); assert.doesNotMatch(r, /mande|aviso no dia|cadastrado é/);
  assert.deepEqual(tem(await f.ler()), era);
}));

// Revisão de 31/12, com quem leu acertando: o app punha por cima a conta que ele mesmo tirou da frase
describe("o que quem leu sabe não vira outra conta", () => {
  const LUZ190 = 'Luz 200 dia 10 {"2027-01":190}', luz = acao("conta_fixa", "Luz", { valor: 190, dia: 10 });
  const ganhos = (d: Doc) => d.incomes.filter((i) => i.month === "2027-01" && !/Sal[aá]rio|Saldo/.test(i.descricao)).map((i) => `${i.descricao} ${i.ganhoManual}`);
  // "quinzena 1500 dia 20" entrava como ganho e, junto, como conta a pagar todo mês. Quem está chegando nem era perguntado
  for (const chega of [false, true]) for (const [texto, nome, valor, dia] of [["quinzena 1500 dia 20, luz 190 dia 10", "Quinzena", 1500, 20], ["esse mês tenho inquilino 900 dia 5 e luz 190 dia 10", "Inquilino", 900, 5], ["mesada 100 dia 8\nluz 190 dia 10\naluguel 900 dia 5", "Mesada", 100, 8]] as const)
    it(`${chega ? "quem chega: " : ""}"${texto.replace(/\n/g, " / ")}": é dinheiro que entra, e não conta`, () => pessoa(chega ? (d) => { d.settings.comecoEm = "2027-01-01T10:00:00Z"; } : base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(structuredClone(AL)); } }), chega ? "2027-01-01" : "2026-12-08", async (f) => {
      await f.dia("2027-01-01", 12);
      const r = await f.diz(texto, { acoes: [acao("ganho_fixo", nome, { valor, dia }), luz, ...(texto.includes("aluguel") ? [acao("conta_fixa", "Aluguel", { valor: 900, dia: 5 })] : [])] }), d = await f.ler();
      assert.deepEqual(ganhos(d), [`${nome} ${valor}`], r); assert.ok(!d.recurring.some((x) => fold(x.conta).includes(fold(nome))), r); assert.doesNotMatch(r, new RegExp(`${nome} \\(R\\$`)); assert.match(JSON.stringify(d.recurring), /190/, r);
    }));
  it("o que é guardado não vira conta", () => pessoa(base({ nunca: true, semComissao: true }), "2026-12-08", async (f) => {
    await f.dia("2027-01-01", 12); const r = await f.diz("cofrinho 100 dia 8, luz 190 dia 10", { acoes: [acao("guardar", "Cofrinho", { valor: 100, data: "2027-01-01" }), luz] }); assert.deepEqual(tem(await f.ler()).contas, [NET, LUZ190].sort(), r); assert.match(r, /Guardado: R\$ 100,00/);
  }));
  // "boletos: aluguel 917 dia 5": cadastrava outro aluguel, "Boletos aluguel", junto do que ela já tinha
  const lidas = { acoes: [acao("conta_fixa", "Aluguel", { valor: 917, dia: 5 }), acao("conta_fixa", "Internet", { valor: 110, dia: 20 }), luz] }, FICA = { contas: ["Aluguel 917 dia 5", "Internet 110 dia 20", LUZ190] };
  for (const x of ["boletos: ", "seguinte: ", "minha lista: ", "bom dia, segue ", "nós temos ", "pendente: ", "põe na lista "]) conversa(`"${x}…" não é nome de conta, com o Claude`, [AL], [[`${x}aluguel 917 dia 5, internet 110 dia 20, luz 190 dia 10`, FICA, lidas]]);
  for (const x of ["gastos fixos: ", "meus gastos fixos são ", "todo mês pago "]) for (const leitor of [null, lidas]) it(`"${x}…", ${leitor ? "com" : "sem"} o Claude: não cria outro aluguel`, () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(structuredClone(AL)); } }), "2026-12-08", async (f) => {
    await f.dia("2027-01-01", 12); const r = await f.diz(`${x}aluguel 917 dia 5, internet 110 dia 20, luz 190 dia 10`, leitor), d = await f.ler(); assert.deepEqual(d.recurring.map((c) => c.conta).sort(), ["Aluguel", "Internet", "Luz"], r); assert.equal(d.recurring.find((c) => c.conta === "Aluguel")!.valor, 917, r); assert.ok(!d.recurringPaid.some((p) => p.pago && p.recurringId === 31), r);
  }));
  for (const x of ["contas a pagar: ", "a pagar: ", "pagar "]) conversa(`"${x}…", sem o Claude, não dá o aluguel como pago`, [AL], [[`${x}aluguel 917 dia 5, internet 110 dia 20, luz 190 dia 10`, FICA]]);
  conversa("\"material da escola\" continua sendo outra coisa", [AL, conta(32, "Escola", 700, 7, { inicio: "2026-12-01" })], [["material da escola 350 dia 15, luz 190 dia 10", { contas: [ALUGUEL, "Escola 700 dia 7", NET, LUZ190], diz: /Material da escola \(R\$ 350,00, dia 15\) é uma conta de todo mês, ou só desta vez\?$/ }, { acoes: [acao("gasto", "Escola", { valor: 350, data: "2026-12-15" }), luz] }], ["só desta vez", { contas: [ALUGUEL, "Escola 700 dia 7", NET, LUZ190], gastos: ["Material da escola 350 2027-01-15 aberto"] }]]);
  conversa("\"reserva de emergência\" não perde o nome", [AL], [["reserva de emergência 200 dia 5, luz 190 dia 10", { diz: /^Reserva de emergência \(R\$ 200,00, dia 5\) e Luz/ }]]);
  // Prova de 31/12 com quem nunca viu as frases: quem leu acertou, e o app desfazia
  const alu = acao("conta_fixa", "Aluguel", { valor: 950, dia: 5 }), esc = conta(32, "Escola", 700, 7, { inicio: "2026-12-01" }), A950 = "Aluguel 950 dia 5";
  conversa("o que ele tratou à parte (guardar) não vira conta", [AL, esc], [["guardo 300 dia 6, aluguel 950 dia 5, escola 720 dia 7", { contas: [A950, "Escola 720 dia 7", LUZ, NET] }, { acoes: [alu, acao("conta_fixa", "Escola", { valor: 720, dia: 7 })] }]]);
  conversa("a quinzena que ele perguntou não vira conta, e a pergunta dele sai", [AL], [["quinzena 1500 dia 20, aluguel 950 dia 5, luz 190 dia 10", { contas: [A950, LUZ190, NET], diz: /^Conta cadastrada[\s\S]+\nA quinzena é além do salário\?$/, naoDiz: /todo mês, ou só/ }, { resposta: "A quinzena é além do salário?", acoes: [alu, luz] }]]);
  conversa("a de todo mês e a de uma vez só ficam como ele leu, sem pergunta", [AL], [["aluguel 950 dia 5, terapia 200 dia 14, dentista 250 dia 16", { contas: [A950, LUZ, NET, "Terapia 200 dia 14"], gastos: ["Dentista 250 2027-01-16 aberto"], naoDiz: /todo mês, ou só/ }, { acoes: [alu, acao("conta_fixa", "Terapia", { valor: 200, dia: 14 }), acao("conta_avulsa", "Dentista", { valor: 250, data: "2027-01-16" })] }]]);
  for (const fim of ["já tá tudo pago", "tudo pago", "as duas já foram pagas"]) it(`"${fim}" no fim: nenhuma fica em aberto`, () => pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(structuredClone(AL), structuredClone(esc)); } }), "2026-12-08", async (f) => {
    await f.dia("2027-01-10", 12); const r = await f.diz(`aluguel 950 dia 5 e escola 720 dia 7 ${fim}`, { acoes: [["Aluguel", 950], ["Escola", 720]].map(([n, v]) => acao("pagar_conta", String(n), { valor: v, data: "2027-01-10" })) }), d = await f.ler(); assert.deepEqual(d.recurringPaid.filter((p) => p.pago && p.month === "2027-01").map((p) => p.recurringId).sort(), [31, 32], r);
  }));
  it("quem chega: o dentista de uma vez só não vira conta de todo mês", () => pessoa((d) => { d.settings.comecoEm = "2027-01-01T10:00:00Z"; }, "2027-01-01", async (f) => {
    await f.dia("2027-01-01", 12); const r = await f.diz("dentista 200 dia 28, luz 190 dia 10", { acoes: [acao("conta_avulsa", "Dentista", { valor: 200, data: "2027-01-28" }), luz] }), e = tem(await f.ler()); assert.deepEqual([e.contas, e.gastos], [["Luz 190 dia 10"], ["Dentista 200 2027-01-28 aberto"]], r);
  }));
});

// Revisão de 31/12: "só esse mês" mudava a conta de todos os meses, com a frase de quem leu dizendo o contrário ("Certo, só em janeiro. Os outros meses ficam como estão, tá?")
describe("só esse mês não muda os outros", () => {
  const esc = conta(32, "Escola", 700, 7, { inicio: "2026-12-01" }), JAN = { contas: ['Aluguel 900 dia 5 {"2027-01":950}', 'Escola 700 dia 7 {"2027-01":720}', LUZ, NET] };
  const uma = (t: string) => ({ resposta: "Certo, só em janeiro. Os outros meses ficam como estão, tá?", acoes: [["Aluguel", 950, "05"], ["Escola", 720, "07"]].map(([n, v, d]) => acao(t, String(n), { valor: v, data: `${t === "gasto" ? "2026-12" : "2027-01"}-${d}` })) });
  for (const x of ["só esse mês: aluguel 950 dia 5, escola 720 dia 7", "só neste mês, aluguel 950 dia 5 e escola 720 dia 7", "aluguel 950 dia 5\nescola 720 dia 7\nsó desta vez"]) {
    conversa(`"${x.replace(/\n/g, " / ")}", com quem leu dando como de uma vez só`, [AL, esc], [[x, { ...JAN, diz: /Aluguel de janeiro: R\$ 950,00 \(o cadastrado é R\$ 900,00 e nos outros meses não muda\)/, naoDiz: /atualizada/ }, uma("conta_avulsa")]]);
    conversa(`"${x.replace(/\n/g, " / ")}", com quem leu dando como gasto`, [AL, esc], [[x, JAN, uma("gasto")]]);
    conversa(`"${x.replace(/\n/g, " / ")}", sem o Claude: não muda os outros meses`, [AL, esc], [[x, JAN]]);
  }
  for (const x of ["em janeiro o aluguel é 950 dia 5 e a escola é 720 dia 7", "esse mês aluguel 950 dia 5, escola 720 dia 7"]) conversa(`"${x}", que quem leu deu como de uma vez só`, [AL, esc], [[x, JAN, uma("conta_avulsa")]]);
  conversa("a que ela não tem fica só neste mês, sem pergunta", [AL], [["só esse mês: aluguel 950 dia 5, natação 150 dia 9", { contas: ['Aluguel 900 dia 5 {"2027-01":950}', LUZ, NET], gastos: ["Natação 150 2027-01-9 aberto"], naoDiz: /todo mês, ou só/ }, { acoes: [acao("gasto", "Aluguel", { valor: 950, data: "2026-12-05" }), acao("gasto", "Natação", { valor: 150, data: "2026-12-09" })] }]]);
  conversa("\"mas só desta vez\", dado como gasto previsto, não vira conta de todo mês", [AL], [["o condomínio é 420 dia 10, mas só desta vez", { gastos: ["Condomínio 420 2027-01-10 aberto"] }, { acoes: [acao("gasto_previsto", "Condomínio", { valor: 420, data: "2027-01-10" })] }]]);
  conversa("sem \"só\", continua sendo de todo mês", [AL, esc], [["esse mês tenho aluguel 950 dia 5, escola 720 dia 7", { contas: ["Aluguel 950 dia 5", "Escola 720 dia 7", LUZ, NET] }]]);
  for (const x of ["falta pagar tudo: ", "falta tudo: "]) conversa(`"${x}…", sem o Claude: "Tudo aluguel" não é nome`, [AL, esc], [[`${x}aluguel 950 dia 5, escola 720 dia 7`, { contas: ["Aluguel 950 dia 5", "Escola 720 dia 7", LUZ, NET], naoDiz: /Tudo/ }]]);
});
describe("a conta que quem leu esqueceu", () => {
  const esc = conta(32, "Escola", 700, 7, { inicio: "2026-12-01" }), so = { acoes: [acao("conta_fixa", "Escola", { valor: 720, dia: 7 })] }, LISTA = "aluguel 950 dia 5, escola 720 dia 7";
  conversa("sem dizer nada dela, não some", [AL, esc], [[LISTA, { contas: ["Aluguel 950 dia 5", "Escola 720 dia 7", LUZ, NET] }, so]]);
  conversa("a que ela ainda não tem: o app pergunta", [esc], [[LISTA, { contas: ["Escola 720 dia 7", LUZ, NET], diz: /Aluguel \(R\$ 950,00, dia 5\) é uma conta de todo mês, ou só desta vez\?$/ }, so]]);
  conversa("com \"só esse mês\", a pergunta dele sobre a outra também sai", [AL, esc], [["só esse mês: " + LISTA, { contas: ['Aluguel 900 dia 5 {"2027-01":950}', "Escola 700 dia 7", LUZ, NET], diz: /^Aluguel de janeiro: R\$ 950,00[\s\S]+\nE a escola, também é só neste mês\?$/ }, { resposta: "E a escola, também é só neste mês?", acoes: [acao("conta_avulsa", "Aluguel", { valor: 950, data: "2027-01-05" })] }]]);
  conversa("a que ele perguntou fica com a pergunta dele", [AL, esc], [[LISTA, { contas: [ALUGUEL, "Escola 720 dia 7", LUZ, NET], diz: /^Conta cadastrada[\s\S]+\nO aluguel subiu mesmo\?$/ }, { ...so, resposta: "O aluguel subiu mesmo?" }]]);
});

// a regra que separa "gastei 60 no mercado, luz 190 dia 10" voltava a mensagem inteira a cada letra: 13 segundos com 6 mil letras, e o servidor preso com 390 mil (tetos.test.ts)
it("mensagem comprida não prende o servidor", () => {
  const ate = (t: string, n: number) => t.repeat(Math.ceil(n / t.length)).slice(0, n), minhas = [AL];
  for (const t of ["aluguel 900 dia 5 e ", "gastei 10 no pao e ", "gastei 1 e a 2 b ", "eu queria entender melhor ", "nao esta tudo ", "mes - ", " ", "9"]) for (const n of [3_900, 390_000]) {
    const antes = performance.now(); contasFaladas(ate(t, n), minhas, "2027-01-01"); listaSemComeco(ate(t, n), minhas, "2027-01-01");
    const ms = performance.now() - antes; assert.ok(ms < 1_500, `${JSON.stringify(t)} com ${n} letras: ${ms.toFixed(0)} ms`);
  }
});
