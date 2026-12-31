// A resposta à pergunta do app com mais alguma coisa: "foi só uma parte, ainda falta 700", "uma parte, o resto dia 25", "ficou em 500, tive desconto".
// O app marcava a parte e anotava um gasto de R$ 700,00 que não existe ("Ainda falta"). E mais dois: o valor que ela já pagou por essa conta num dos
// três últimos meses não é pergunta, e "paguei a faxina", sem o valor, é uma semana. Com e sem o cérebro, com e sem o modo teste. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "resposta-da-parte-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "1,1";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

let HOJE = "2026-12-12";
const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
const acao = (x: Record<string, unknown>) => ({
  tipo: "pagar_conta", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null,
  categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x,
});
/** as ações que o cérebro de mentira manda; null: fora do ar */
let acoes: unknown[] | null = [], chamadas = 0;
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  const b = JSON.parse(String(init.body)) as { model: string; output_config: { format: { schema: { properties: Record<string, unknown> } } } };
  chamadas++;
  if (!acoes) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  const tudo: Record<string, unknown> = { ...nada, acoes }, props = b.output_config.format.schema.properties;
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(Object.fromEntries(Object.keys(props).map((k) => [k, tudo[k]]))) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const loja = () => import("../src/lib/store");
let comum = "", TESTE = "", vazio: Doc;
beforeEach(async () => {
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  const s = await loja();
  TESTE = s.TESTE; vazio = s.emptyDoc();
  if (!comum) {
    const { criarUsuario } = await import("../src/lib/usuarios"), r = await criarUsuario("Pessoa Comum", "comum1", "senha-da-pessoa-comum-1");
    if (!r.usuario) throw new Error(r.erro);
    comum = r.usuario.id;
  }
  await s.mutateDe(s.ADMIN, (d) => { delete d.escuta; d.ai = { model: "claude-opus-5-5", limitUsd: 100, periodo: "mensal", tetoPessoaUsd: 5 }; d.aiUsage = { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] }; delete d.saude; });
});
async function prepara(quem: string, mais: (d: Doc) => void = () => {}) {
  await (await loja()).mutateDe(quem, (d) => {
    for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
    Object.assign(d, structuredClone(vazio), { semIniciativa: true, comecoFeito: "2026-10-01T12:00:00Z", passeioEm: "2026-10-01T12:00:00Z" });
    d.settings = { ...d.settings, comecoEm: "2026-10-01", perfil: "clt", recebe: "fixo" } as never;
    d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null })) as never;
    d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as never;
    const c = (id: number, conta: string, valor: number, dia: number, x = {}) => ({ id, conta, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa" as const, dia, ordem: id, ...x });
    d.recurring = [c(10, "Aluguel", 1200, 15), c(11, "Internet", 100, 20), c(12, "Luz", 180, 18), c(13, "Natação", 80, 22), c(14, "Faxina", 100, 1, { semana: 5 })] as never;
    d.bills = [{ id: 1, month: "2026-12", conta: "Dentista", tipo: "Fixa", dia: 20, valor: 400, pago: false, noCartao: false, origem: "app", previsto: true, createdAt: "2026-12-02T12:00:00.000Z" }] as never;
    d.seq = { ...d.seq, income: 1, bill: 60, recurring: 20 };
    mais(d);
  });
}
const manda = async (texto: string, a: unknown[] | null, quem: string, source: "whatsapp" | "app" = "whatsapp") => {
  acoes = a; chamadas = 0;
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  const r = await comUsuario(quem, () => runText(texto, { source, today: HOJE, hora: 12, agora: new Date(`${HOJE}T15:00:00Z`) }));
  return { ...r, texto: r.reply.replace(/\u00a0/g, " ").replace(/\*/g, "") };
};
/** o que sobra do mês, quanto ainda falta pagar da conta e quanto dela já saiu */
async function conta(quem: string, nome: string, mes = HOJE.slice(0, 7)) {
  const { comUsuario } = await loja(), { getComputed } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia");
  const m = (await comUsuario(quem, () => getComputed(HOJE))).c.months.find((v) => v.key === mes)!;
  const linhas = [...m.recorrentes.map((r) => ({ nome: r.recurring.conta, valor: r.valor, pago: r.pago })), ...m.avulsas.map((b) => ({ nome: b.conta, valor: b.valor, pago: b.pago }))].filter((x) => x.nome === nome);
  const soma = (pago: boolean) => linhas.filter((x) => x.pago === pago).reduce((s, x) => s + x.valor, 0);
  return { falta: soma(false), saiu: soma(true), livre: livreDoMes(m).livre };
}
const foto = async (quem: string) => { const d = await (await loja()).readDocDe(quem); return JSON.stringify([d.bills, d.recurring.map((r) => ({ ...r, valoresMes: r.valoresMes ?? {} })), d.recurringPaid.filter((p) => p.pago)]); };

const P = (descricao: string, valor: number | null, mais = {}) => acao({ descricao, valor, data: HOJE, ...mais });
/** cada caso nas duas contas, sem o cérebro (null) e com ele; `prep`, o que muda no cenário */
async function casos(fn: (quem: string, cerebro: boolean, onde: string) => Promise<void>, prep?: (d: Doc) => void) {
  HOJE = "2026-12-12";
  for (const [quem, onde] of [[comum, "fora do teste"], [TESTE, "modo teste"]] as const) for (const cerebro of [false, true]) { await prepara(quem, prep); await fn(quem, cerebro, `${onde}, ${cerebro ? "com" : "sem"} o cérebro`); }
}
const nova = (id: number, nome: string, valor: number, x: object = {}) => (d: Doc) => { d.recurring.push({ ...d.recurring[0], id, conta: nome, valor, dia: 20, ...x }); };
const saiuFalta = async (quem: string, nome: string, mes?: string) => { const c = await conta(quem, nome, mes); return [c.saiu, c.falta]; };
/** os gastos que apareceram, fora o que saiu da própria conta */
const dela = async (quem: string) => (await loja()).readDocDe(quem);
const gastos = async (quem: string, fora: string) => (await dela(quem)).bills.filter((b) => b.pago && b.conta !== fora).map((b) => `${b.conta} ${b.valor}`);
const PERGUNTA = /Ainda não mudei nada\. Foi só uma parte, ou o aluguel ficou em R\$ 500,00\?$/;
const SO_ISSO = "O resto da mensagem eu não entendi, e não mudei mais nada.";
/** o cérebro responde sem anotar nada: o que for gravado, foi o app que leu */
const quieto = (cerebro: boolean) => (cerebro ? [] : null);
const prazo = async (quem: string, id = "rec:10:2026-12") => JSON.stringify(((await dela(quem)) as never as { aindaDevo?: Record<string, unknown> }).aindaDevo?.[id] ?? null);

// [o que ela responde a "Foi só uma parte, ou o aluguel ficou em R$ 500,00?", quanto saiu, quanto falta, o que mais entrou, a data nova]
const RESPOSTAS: [string, number, number, string[]?, string?][] = [
  // as sete do pedido
  ["foi só uma parte, ainda falta 700", 500, 700], ["uma parte, faltam 700", 500, 700], ["o resto 700 dia 25", 500, 700, [], "2026-12-25"], ["uma parte, o resto dia 25", 500, 700, [], "2026-12-25"],
  ["uma parte, paguei 500", 500, 700], ["ficou em 500, desconto de 700", 500, 0], ["ficou em 500, tive desconto", 500, 0],
  // ditas de outro jeito
  ["só uma parte, faltam 700 ainda", 500, 700], ["uma parte e faltam 700", 500, 700], ["foi uma parte, resta 700", 500, 700], ["uma parte, os outros 700 eu pago dia 25", 500, 700, [], "2026-12-25"], ["uma parte. o resto amanhã", 500, 700, [], "2026-12-13"],
  ["uma parte, o resto mês que vem", 500, 700], ["ainda falta 700", 500, 700], ["faltam 700", 500, 700], ["falta o resto", 500, 700], ["ficou em 500, não falta nada", 500, 0], ["ficou em 500 com desconto", 500, 0], ["uma parte, paguei 600", 600, 600],
  // o que tem o nome de outra coisa, e o valor, é outra coisa
  ["uma parte, mercado 45", 500, 700, ["Mercado 45"]], ["uma parte, e gastei 20 na farmácia", 500, 700, ["Farmácia 20"]], ["ficou em 500, mercado 45", 500, 0, ["Mercado 45"]], ["uma parte, ainda falta 700, e gastei 20 na farmácia", 500, 700, ["Farmácia 20"]],
];
for (const [frase, saiu, falta, mais = [], dia] of RESPOSTAS) test(`"${frase}": marca ${saiu}, faltam ${falta}, e ${mais.length ? `anota ${mais.join(", ")}` : "não anota mais nada"}`, async () => {
  for (const canal of ["whatsapp", "app"] as const) await casos(async (quem, cerebro, onde) => {
    const p = await manda("paguei 500 do aluguel", cerebro ? [P("Aluguel", 500)] : null, quem, canal); assert.match(p.texto, /Foi só uma parte, ou o aluguel ficou em R\$ 500,00\?/);
    const r = await manda(frase, quieto(cerebro), quem, canal), em = `${canal}, ${onde} → ${r.texto}`;
    assert.deepEqual([...(await saiuFalta(quem, "Aluguel")), await gastos(quem, "Aluguel")], [saiu, falta, mais], em);
    if (dia) { assert.match(await prazo(quem), new RegExp(dia), em); assert.match(r.texto, /Certo: Aluguel de dezembro fica para/, em); }
    assert.equal((await dela(quem)).esperando?.pagou, undefined, em); assert.ok(!r.texto.includes(SO_ISSO), em);
  });
});

for (const frase of ["uma parte, faltam 300", "uma parte, falta 900", "ficou em 500, falta 700", "ficou em 500, desconto de 100", "uma parte, tive desconto", "uma parte, o resto já paguei", "faltam 300"]) test(`"${frase}": não bate, então pergunta de novo sem gravar`, async () => {
  for (const canal of ["whatsapp", "app"] as const) await casos(async (quem, cerebro, onde) => {
    await manda("paguei 500 do aluguel", cerebro ? [P("Aluguel", 500)] : null, quem, canal); const antes = await foto(quem);
    const r = await manda(frase, quieto(cerebro), quem, canal), em = `${canal}, ${onde} → ${r.texto}`;
    assert.match(r.texto, PERGUNTA, em); assert.equal(r.botoes?.length, 2, em); assert.equal(await foto(quem), antes, em);
    // e a pergunta continua valendo
    await manda("só uma parte", quieto(cerebro), quem, canal); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [500, 700], em);
  });
});

for (const frase of ["não ficou em 500", "não foi só uma parte"]) test(`"${frase}": não diz qual das duas, e nada muda`, async () => {
  await casos(async (quem, cerebro, onde) => { await manda("paguei 500 do aluguel", cerebro ? [P("Aluguel", 500)] : null, quem); const antes = await foto(quem), r = await manda(frase, quieto(cerebro), quem); assert.equal(await foto(quem), antes, `${onde} → ${r.texto}`); });
});

for (const frase of ["uma parte, meu irmão paga o resto", "uma parte, o resto no cartão", "uma parte, e o gás eu pago amanhã"]) test(`"${frase}": o que não dá para ler vai para o cérebro; sem ele, marca a parte e diz que não entendeu o resto`, async () => {
  await casos(async (quem, cerebro, onde) => {
    await manda("paguei 500 do aluguel", cerebro ? [P("Aluguel", 500)] : null, quem); const r = await manda(frase, quieto(cerebro), quem), em = `${onde} → ${r.texto}`;
    // (o cérebro de mentira está fora do ar ou não disse nada: aí vale o que o app leu)
    assert.ok(chamadas > 0, em);
    assert.deepEqual([...(await saiuFalta(quem, "Aluguel")), await gastos(quem, "Aluguel")], [500, 700, []], em); assert.ok(r.texto.includes(SO_ISSO), em);
  });
});

// tem cara de lançamento, mas fala da mesma conta: virava um gasto de R$ 700,00 ("Minha irmã pagou") ou de R$ 1.200,00 ("Mês que vem volta"), sem o cérebro ser chamado
for (const [frase, saiu, falta] of [
  ["ficou em 500 esse mês, mês que vem volta pra 1200", 500, 0], ["ficou em 500, antes pagava 1200", 500, 0], ["ficou em 500, minha irmã pagou 700", 500, 0], ["ficou em 500, 700 a menos", 500, 0], ["ficou em 500, mais 20 de multa", 500, 0],
  ["uma parte, minha irmã paga 700", 500, 700], ["uma parte, transfiro 700 amanhã", 500, 700], ["uma parte, combinei de pagar 700 no dia 20", 500, 700], ["só uma parte, com multa de 50", 500, 700], ["uma parte, parcelei em 2", 500, 700],
] as [string, number, number][]) test(`"${frase}": não inventa gasto, e quem lê é o cérebro`, async () => {
  for (const canal of ["whatsapp", "app"] as const) await casos(async (quem, cerebro, onde) => {
    await manda("paguei 500 do aluguel", cerebro ? [P("Aluguel", 500)] : null, quem, canal); const r = await manda(frase, quieto(cerebro), quem, canal), em = `${canal}, ${onde} → ${r.texto}`;
    if (cerebro) assert.ok(chamadas > 0, em);
    assert.deepEqual([...(await saiuFalta(quem, "Aluguel")), await gastos(quem, "Aluguel")], [saiu, falta, []], em);
  });
});

test('"Os 900 são a conta toda?" e "foi só uma parte": não fecha a conta, pergunta de novo', async () => {
  for (const frase of ["foi só uma parte", "uma parte, no pix", "foi metade"]) await casos(async (quem, cerebro, onde) => {
    for (const v of [500, 900]) { await manda(v === 500 ? "paguei só 500 do aluguel" : "paguei 900 do aluguel", cerebro ? [P("Aluguel", v)] : null, quem); }
    const r = await manda(frase, quieto(cerebro), quem), em = `${onde}, ${frase} → ${r.texto}`;
    assert.match(r.texto, /Ainda não mudei nada\. Os R\$ 900,00 são a conta toda/, em); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [500, 700], em);
  });
});

test('"uma parte, e paguei a luz": as duas contas, como antes', async () => {
  await casos(async (quem, cerebro, onde) => {
    await manda("paguei 500 do aluguel", cerebro ? [P("Aluguel", 500)] : null, quem); const r = await manda("uma parte, e paguei a luz", quieto(cerebro), quem);
    assert.deepEqual([...(await saiuFalta(quem, "Aluguel")), ...(await saiuFalta(quem, "Luz"))], [500, 700, 180, 0], `${onde} → ${r.texto}`); assert.ok(!r.texto.includes(SO_ISSO), onde);
  });
});

// as outras formas da pergunta: [o que veio antes, a pergunta, [resposta, saiu, falta, o que mais entrou]]
const FORMAS: [string, [string, number][], RegExp, string, [string, number, number, string[]?][]][] = [
  ["mais uma parte ou fechou", [["paguei só 500 do aluguel", 500], ["paguei 300 do aluguel", 300]], /mais uma parte, ou fecharam a conta\?/, "Aluguel", [
    ["mais uma parte, faltam 400", 800, 400], ["mais uma parte, o resto dia 25", 800, 400], ["mais uma parte, 300", 800, 400], ["faltam 400", 800, 400], ["fechou, não falta nada", 800, 0], ["fechou a conta, tive desconto de 400", 800, 0], ["fechou, mercado 45", 800, 0, ["Mercado 45"]],
    ["mais uma parte, faltam 100", 500, 700], ["fechou a conta, tive desconto de 100", 500, 700]]],
  ["a conta toda ou só agora", [["paguei só 500 do aluguel", 500], ["paguei 900 do aluguel", 900]], /são a conta toda/, "Aluguel", [
    ["a conta toda, desconto de 300", 900, 0], ["a conta toda, com os 500", 900, 0], ["a conta toda, não falta nada", 900, 0], ["paguei agora, e mercado 45", 1400, 0, ["Mercado 45"]], ["a conta toda, faltam 300", 500, 700]]],
  ["os dois ou só este", [["paguei 500 do aluguel", 500], ["paguei mais 700 do aluguel", 700]], /os dois/, "Aluguel", [
    ["os dois, não falta nada", 1200, 0], ["os dois, 1200", 1200, 0], ["só os 700, faltam 500", 700, 500], ["só os 700, o resto dia 25", 700, 500], ["só esse, e mercado 45", 700, 500, ["Mercado 45"]], ["os dois, faltam 300", 0, 1200]]],
  ["a de uma vez só", [["paguei o dentista 100", 100]], /Foi só uma parte/, "Dentista", [
    ["uma parte, faltam 300", 100, 300], ["uma parte, o resto dia 25", 100, 300], ["ficou em 100, tive desconto de 300", 100, 0], ["uma parte, faltam 200", 0, 400]]],
  ["a de toda semana", [["paguei a faxina 40", 40]], /Foi só uma parte/, "Faxina", [
    ["só uma parte, ainda falta 60", 40, 360], ["uma parte, o resto dia 25", 40, 360], ["ficou em 40, desconto de 60", 40, 300], ["uma parte, mercado 45", 40, 360, ["Mercado 45"]], ["uma parte, falta 30", 0, 400]]],
  ["a que ficou paga por um pouco menos", [["paguei a internet 80", 80]], /aqui era R\$ 100,00/, "Internet", [
    ["foi só uma parte, ainda falta 20", 80, 20], ["foi só uma parte, o resto dia 25", 80, 20], ["só uma parte, mercado 45", 80, 20, ["Mercado 45"]], ["falta 20, e gastei 20 na farmácia", 80, 20, ["Farmácia 20"]]]],
];
for (const [forma, antes, pergunta, nome, respostas] of FORMAS) for (const [frase, saiu, falta, mais = []] of respostas) test(`${forma}: "${frase}"`, async () => {
  await casos(async (quem, cerebro, onde) => {
    let p = { texto: "" };
    for (const [t, v] of antes) p = await manda(t, cerebro ? [P(nome, v)] : null, quem);
    assert.match(p.texto, pergunta, onde);
    const r = await manda(frase, quieto(cerebro), quem), em = `${onde} → ${r.texto}`;
    assert.deepEqual([...(await saiuFalta(quem, nome)), await gastos(quem, nome)], [saiu, falta, mais], em);
  });
});
for (const frase of ["foi só uma parte, faltam 50", "tive desconto de 20", "ficou em 80, desconto de 20"]) test(`a que ficou paga por um pouco menos: "${frase}" não muda nem anota nada`, async () => {
  await casos(async (quem, cerebro, onde) => { await manda("paguei a internet 80", cerebro ? [P("Internet", 80)] : null, quem); const antes = await foto(quem), r = await manda(frase, quieto(cerebro), quem); assert.equal(await foto(quem), antes, `${onde} → ${r.texto}`); if (!cerebro) assert.match(r.texto, /já está paga, com R\$ 80,00\. Não mudei nada/, onde); });
});
// "Qual resto você pagou: o de novembro ou o de dezembro?"
for (const [frase, nov, dez, mais] of [["o de novembro, 700", [1200, 0], [500, 700], []], ["o de novembro, o outro pago dia 25", [1200, 0], [500, 700], []], ["o de novembro, mercado 45", [1200, 0], [500, 700], ["Mercado 45"]], ["o de novembro, faltam 300", [500, 700], [500, 700], []]] as const) test(`qual resto: "${frase}"`, async () => {
  await casos(async (quem, cerebro, onde) => {
    for (const m of ["novembro", "dezembro"]) await manda(`paguei uma parte de aluguel de ${m}, 500`, null, quem);
    const p = await manda("paguei o resto do aluguel", cerebro ? [P("Aluguel", null)] : null, quem); assert.match(p.texto, /Qual resto de Aluguel você pagou/, onde);
    const r = await manda(frase, quieto(cerebro), quem), em = `${onde} → ${r.texto}`;
    assert.deepEqual([await saiuFalta(quem, "Aluguel", "2026-11"), await saiuFalta(quem, "Aluguel"), await gastos(quem, "Aluguel")], [[...nov], [...dez], [...mais]], em);
  }, (d) => { d.recurring[0].inicio = "2026-11-01"; });
});

// ───── o valor que ela já pagou por essa conta ─────
const pagouAntes = (valores: Record<string, number | null>) => (d: Doc) => {
  d.recurring[0].inicio = "2026-08-01"; d.months = ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null })) as never;
  d.recurringPaid = Object.entries(valores).map(([month, valor]) => ({ recurringId: 10, month, pago: true, paidAt: `${month}-15T12:00:00.000Z`, ...(valor == null ? {} : { valor }) })) as never;
};
for (const [nome, valores, frase, v, pergunta] of [
  ["no mês passado foi 1.100", { "2026-11": 1100 }, "paguei 1100 do aluguel", 1100, false], ["há três meses foi 1.100", { "2026-09": 1100, "2026-10": null, "2026-11": null }, "paguei o aluguel 1100", 1100, false], ["diferença de centavos", { "2026-11": 1100.4 }, "paguei 1100 do aluguel", 1100, false],
  ["bem menos, e igual ao mês passado", { "2026-11": 700 }, "paguei 700 do aluguel", 700, false],
  ["há quatro meses não vale", { "2026-08": 1100 }, "paguei 1100 do aluguel", 1100, true], ["o de antes foi outro valor", { "2026-11": 1000 }, "paguei 1100 do aluguel", 1100, true], ["nunca pagou assim", { "2026-11": null }, "paguei 1100 do aluguel", 1100, true],
] as [string, Record<string, number | null>, string, number, boolean][]) test(`o valor de sempre, abaixo do cadastrado: ${nome} → ${pergunta ? "pergunta" : "fecha sem perguntar"}`, async () => {
  await casos(async (quem, cerebro, onde) => {
    const antes = await foto(quem), r = await manda(frase, cerebro ? [P("Aluguel", v)] : null, quem), em = `${onde} → ${r.texto}`;
    if (pergunta) { assert.match(r.texto, /Foi só uma parte, ou/, em); assert.equal(await foto(quem), antes, em); return; }
    assert.ok(!/Foi só uma parte/.test(r.texto), em); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [v, 0], em); assert.match(r.texto, /^Paga: Aluguel · R\$ /, em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), antes, em);
  }, pagouAntes(valores));
});
test("o valor de sempre: com uma parte já paga neste mês, ou com \"só\", continua sendo parte", async () => {
  await casos(async (quem, cerebro, onde) => { await manda("paguei só 700 do aluguel", cerebro ? [P("Aluguel", 700)] : null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [700, 500], onde); }, pagouAntes({ "2026-11": 700 }));
});

// ───── a conta de toda semana, sem o valor ─────
for (const [frase, saiu, falta] of [
  ["paguei a faxina", 100, 300], ["já paguei a faxina", 100, 300], ["paguei a faxina ontem", 100, 300], ["paguei a faxina de hoje", 100, 300], ["a faxina tá paga", 100, 300], ["paguei duas semanas da faxina", 200, 200], ["paguei 2 faxinas", 200, 200], ["paguei a faxina duas vezes", 200, 200], ["paguei três semanas de faxina", 300, 100],
  ["paguei a faxina do mês", 400, 0], ["paguei o mês todo da faxina", 400, 0], ["o mês todo da faxina eu paguei", 400, 0], ["paguei todas as faxinas", 400, 0], ["paguei as faxinas", 400, 0], ["paguei a faxina de dezembro", 400, 0], ["quitei a faxina", 400, 0], ["paguei quatro semanas da faxina", 400, 0],
] as [string, number, number][]) test(`"${frase}": saem ${saiu}, faltam ${falta}`, async () => {
  await casos(async (quem, cerebro, onde) => {
    const antes = await foto(quem), r = await manda(frase, cerebro ? [P("Faxina", null)] : null, quem), em = `${onde} → ${r.texto}`;
    assert.deepEqual([...(await saiuFalta(quem, "Faxina")), await gastos(quem, "Faxina")], [saiu, falta, []], em);
    if (falta) assert.ok(r.texto.startsWith(`Pago: R$ ${saiu},00 de Faxina. Faltam R$ ${falta},00 (de R$ 400,00).`), em); else assert.match(r.texto, /^Paga: Faxina/, em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), antes, em);
  });
});
test("\"paguei a faxina\" vale a semana mais antiga em aberto, a mesma de \"paguei a faxina 100\"", async () => {
  await casos(async (quem, cerebro, onde) => {
    const semHora = async () => (await foto(quem)).replace(/"createdAt":"[^"]*"/g, "").replace(/"id":\d+/g, "");
    await manda("paguei a faxina 100", cerebro ? [P("Faxina", 100)] : null, quem); const com = await semHora();
    await prepara(quem); await manda("paguei a faxina", cerebro ? [P("Faxina", null)] : null, quem); assert.equal(await semHora(), com, onde);
  });
});
test("a resposta ao \"já pagou?\" do dia 1º continua sendo a conta do mês; a conta de uma vez por mês não muda", async () => {
  await casos(async (quem, cerebro, onde) => {
    await (await loja()).mutateDe(quem, (d) => { d.esperando = { nome: "", entrada: false, em: new Date(`${HOJE}T14:59:00Z`).toISOString(), um: ["paguei Aluguel de dezembro", "paguei Faxina de dezembro"], comoFicou: true } as never; });
    const r = await manda("a faxina já paguei", quieto(cerebro), quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [400, 0], `${onde} → ${r.texto}`);
    // a pergunta de duas semanas atrás, sem resposta, não conta mais
    await prepara(quem); await (await loja()).mutateDe(quem, (d) => { d.esperando = { nome: "", entrada: false, em: "2026-12-01T12:00:00.000Z", um: ["paguei Faxina de novembro"], comoFicou: true } as never; });
    await manda("paguei a faxina", cerebro ? [P("Faxina", null)] : null, quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [100, 300], onde);
    await prepara(quem); await manda("paguei a luz", cerebro ? [P("Luz", null)] : null, quem); assert.deepEqual(await saiuFalta(quem, "Luz"), [180, 0], onde);
  });
});
