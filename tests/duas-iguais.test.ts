// "Diarista 150 dia 8 e dia 22" (pedido 348, de 31/12): são duas contas com o mesmo nome. A segunda entrava por cima da primeira, a resposta dizia
// as duas, e um dos pagamentos sumia sem aviso. E, com as duas, "paguei a diarista" não dizia qual. A pessoa é a de pendente-base.ts, com a luz
// (200, dia 10) e a internet (100, dia 20), sem rede. Dados inventados.
import assert from "node:assert/strict";
import { describe, it, test } from "node:test";
import { diaDaConta, umaPorDia } from "../src/lib/contasIguais";
import { base, conta, pessoa, type Doc } from "./pendente-base";

const DEZ = { inicio: "2026-12-01" }, D8 = conta(41, "Diarista", 150, 8, DEZ), D22 = conta(42, "Diarista", 150, 22, DEZ), ALUGUEL = conta(43, "Aluguel", 900, 5, DEZ);
const acao = (tipo: string, descricao: string, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
type Leitor = Record<string, unknown> | null;
const le = (...acoes: unknown[]): Leitor => ({ acoes }), fixas = (nome: string, ...l: [number, number][]) => le(...l.map(([valor, dia]) => acao("conta_fixa", nome, { valor, dia })));
/** as contas (menos a luz e a internet), as de uma vez só e o que está pago em janeiro */
const tem = (d: Doc) => [
  ...d.recurring.filter((r) => r.id > 12).map((r) => `${r.conta} ${r.valor} dia ${r.dia}${r.valoresMes?.["2027-01"] ? ` (janeiro ${r.valoresMes["2027-01"]})` : ""}${d.recurringPaid.some((p) => p.pago && p.recurringId === r.id && p.month === "2027-01") ? " paga" : ""}`),
  ...d.bills.filter((b) => b.month === "2027-01").map((b) => `${b.conta} ${b.valor} em ${b.dia}/1${b.pago ? " paga" : ""}`),
].sort();
type Passo = [fala: string, leitor: Leitor, ficou: string[], diz?: RegExp] | { dia: string };
/** as contas de dezembro já estão pagas */
const conversa = (nome: string, contas: Doc["recurring"], dia: string, passos: Passo[]) => it(nome, () => pessoa(base({ semComissao: true, mexe: (d) => {
  d.recurring.push(...structuredClone(contas)); for (const r of d.recurring) d.recurringPaid.push({ recurringId: r.id, month: "2026-12", pago: true, paidAt: "2026-12-20T12:00:00Z" } as never);
} }), "2026-12-08", async (f) => {
  await f.dia(dia, 12);
  for (const p of passos) {
    if (!Array.isArray(p)) { await f.dia(p.dia, 12); continue; }
    const r = await f.diz(p[0], p[1]); assert.deepEqual(tem(await f.ler()), [...p[2]].sort(), `${p[0]}: ${r}`); if (p[3]) assert.match(r, p[3], p[0]);
  }
}));
const DUAS = ["Diarista 150 dia 8", "Diarista 150 dia 22"], [A, B] = DUAS;

describe("duas contas na mesma mensagem: as duas ficam", () => {
  const nova = (fala: string, leitor: Leitor, ficam: string[]) => conversa(`"${fala}" (${leitor ? "com o Claude" : "sem o Claude"})`, [ALUGUEL], "2027-01-01", [
    ...(leitor ? [[fala, leitor, ["Aluguel 900 dia 5", ...ficam], /cadastradas/] as Passo] : [[fala, null, ["Aluguel 900 dia 5"], /são contas de todo mês, ou só desta vez\?/] as Passo, ["todo mês", null, ["Aluguel 900 dia 5", ...ficam], /cadastradas/] as Passo]),
    ["desfazer", null, ["Aluguel 900 dia 5"]],
  ]);
  for (const claude of [false, true]) {
    nova("diarista 150 dia 8 e dia 22", claude ? fixas("Diarista", [150, 8], [150, 22]) : null, DUAS);
    nova("faxina 100 dia 5, dia 12 e dia 19", claude ? fixas("Faxina", [100, 5], [100, 12], [100, 19]) : null, ["Faxina 100 dia 5", "Faxina 100 dia 12", "Faxina 100 dia 19"]);
    nova("diarista 150 dia 8 e 170 dia 22", claude ? fixas("Diarista", [150, 8], [170, 22]) : null, [A, "Diarista 170 dia 22"]);
  }
  conversa("\"todo dia 8 e dia 22\" cadastra as duas na hora", [], "2027-01-01", [["diarista 150 todo dia 8 e dia 22", null, DUAS]]);
  conversa("quem leu deu as duas como gasto de dezembro: pergunta, e só desta vez são duas em janeiro", [ALUGUEL], "2027-01-01", [
    ["diarista 150 dia 8 e dia 22", le(acao("gasto", "Diarista", { valor: 150, data: "2026-12-08" }), acao("gasto", "Diarista", { valor: 150, data: "2026-12-22" })), ["Aluguel 900 dia 5"], /ou só desta vez/],
    ["só desta vez", null, ["Aluguel 900 dia 5", "Diarista 150 em 8/1", "Diarista 150 em 22/1"]],
    ["paguei a diarista", null, ["Aluguel 900 dia 5", "Diarista 150 em 8/1 paga", "Diarista 150 em 22/1"], /Diarista \(dia 8\)/],
    ["muda a diarista do dia 22 para dia 23", null, ["Aluguel 900 dia 5", "Diarista 150 em 8/1 paga", "Diarista 150 em 23/1"]],
  ]);
  conversa("quem leu só devolveu uma: a outra o app pergunta, e não some", [ALUGUEL], "2027-01-01", [["diarista 150 dia 8 e dia 22", fixas("Diarista", [150, 8]), ["Aluguel 900 dia 5", A], /Diarista \(R\$ 150,00, dia 22\) é uma conta de todo mês, ou só desta vez\?/]]);
  conversa("com a do dia 8 já nas contas, entra só a outra", [D8], "2027-01-01", [["diarista 150 dia 8 e dia 22", fixas("Diarista", [150, 8], [150, 22]), DUAS]]);
  conversa("a mesma mensagem de novo não repete", [D8, D22], "2027-01-01", [["diarista 150 dia 8 e dia 22", null, DUAS], ["diarista 150 dia 8 e dia 22", fixas("Diarista", [150, 8], [150, 22]), DUAS], ["vou pagar diarista 150 dia 8 e dia 22", null, DUAS]]);
});

describe("com as duas nas contas, o app sabe qual é", () => {
  conversa("\"paguei a diarista\": a que vence primeiro, e depois a outra", [D22, D8], "2027-01-08", [
    ["paguei a diarista", null, [`${A} paga`, B], /Paga: Diarista \(dia 8\)/],
    ["paguei a diarista", null, [`${A} paga`, B], /do dia 8 já está paga\. Se agora foi a do dia 22, mande paguei a diarista do dia 22\./],
    { dia: "2027-01-22" }, ["paguei a diarista", null, [`${A} paga`, `${B} paga`], /Paga: Diarista \(dia 22\)/],
  ]);
  conversa("no dia 22, é a do dia 22, e a resposta diz que a do dia 8 segue em aberto", [D8, D22], "2027-01-22", [["paguei a diarista", null, [A, `${B} paga`], /A do dia 8 segue em aberto\./], ["desfazer", null, DUAS]]);
  for (const leitor of [null, le(acao("pagar_conta", "Diarista")), le(acao("pagar_conta", "Diarista do dia 22"))]) conversa(`"do dia 22" (${JSON.stringify(leitor)?.slice(10, 60)})`, [D8, D22], "2027-01-09", [["paguei a diarista do dia 22", leitor, [A, `${B} paga`]], ["paguei a diarista do dia 22", leitor, [A, `${B} paga`], /já está paga/]]);
  conversa("as duas de uma vez", [D8, D22], "2027-01-22", [["paguei a diarista do dia 8 e a do dia 22", null, [`${A} paga`, `${B} paga`]], ["desfazer", null, DUAS], ["paguei as duas diaristas", null, [`${A} paga`, `${B} paga`]]]);
  conversa("com valores diferentes, o valor diz qual", [D8, conta(42, "Diarista", 170, 22, DEZ)], "2027-01-08", [["paguei a diarista 170", null, [A, "Diarista 170 dia 22 paga"]]]);
  conversa("mudar o dia: a que ela disse; sem dizer, pergunta", [D8, D22], "2027-01-01", [["muda a diarista do dia 22 para dia 23", null, [A, "Diarista 150 dia 23"]], ["muda a diarista para dia 24", null, [A, "Diarista 150 dia 23"], /Você tem 2 contas Diarista: dia 8 e dia 23\. Qual delas mudou\?/]]);
  conversa("mudar o valor: a do dia dito; outro dia, pergunta; mais uma é nova", [D8, D22], "2027-01-01", [
    ["diarista 160 dia 22", null, [A, "Diarista 160 dia 22"]], ["a diarista do dia 8 agora é 155", null, ["Diarista 155 dia 8", "Diarista 160 dia 22"]],
    ["a diarista do dia 22 veio 170", null, ["Diarista 155 dia 8", "Diarista 160 dia 22 (janeiro 170)"]], ["a diarista veio 175", null, ["Diarista 155 dia 8", "Diarista 160 dia 22 (janeiro 170)"], /De qual delas/],
    ["diarista 150 dia 15", null, ["Diarista 155 dia 8", "Diarista 160 dia 22 (janeiro 170)"], /Se é mais uma, mande mais uma diarista 150 todo dia 15\./], ["mais uma diarista 150 todo dia 15", null, ["Diarista 155 dia 8", "Diarista 150 dia 15", "Diarista 160 dia 22 (janeiro 170)"]],
  ]);
  conversa("com uma só, o dia novo muda o dela, e a resposta diz qual era", [D8], "2027-01-01", [["diarista 150 todo dia 22", null, [B], /atualizada \(era dia 8\)/], ["muda a diarista do dia 22 para dia 23", null, ["Diarista 150 dia 23"]]]);
});

test("o que não são duas contas segue como veio", () => {
  for (const x of ["recebo 1500 dia 5 e dia 20", "salário 1500 dia 5 e dia 20", "me lembra de pagar 150 dia 8 e dia 22", "aluguel 900 dia 5", "aluguel 900 dia 5 e luz 200 dia 10", "aluguel 900 dia 5 e dia 5", "cartão 900 dia 5 e dia 10"]) assert.deepEqual(umaPorDia(x), [x]);
  assert.equal(diaDaConta("paguei a luz do dia 10", [D8, D22, conta(11, "Luz", 200, 10)]), null);
  assert.equal(diaDaConta("paguei a diarista do dia 15", [D8, D22]), null);
});
describe("antes do dia, o mercado de dois dias pode ter sido no mês passado: não anota sozinho", () => { conversa("mercado", [], "2027-01-01", [["mercado 100 dia 8 e dia 22", null, []]]); });
