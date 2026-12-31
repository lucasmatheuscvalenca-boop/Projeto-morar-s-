// A parte da conta, segunda volta (30/12): o mês que ela disse, o sinal que fala de outra coisa, o total dito depois de uma parte, a
// resposta curta ("foi 600", "1200", "desfazer"), o botão tocado de novo, duas perguntas abertas e contas de nomes parecidos. Cada caso
// marcava a conta errada, somava duas vezes ou perdia o que ela tinha dito. Com e sem o cérebro, com e sem o modo teste. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "parte-da-conta-")), "dados.json");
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
const manda = async (texto: string, a: unknown[] | null, quem: string) => {
  acoes = a; chamadas = 0;
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  const r = await comUsuario(quem, () => runText(texto, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(`${HOJE}T15:00:00Z`) }));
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
const paguei500 = (quem: string, cerebro: boolean) => manda("paguei 500 do aluguel", cerebro ? [P("Aluguel", 500)] : null, quem);
const saiuFalta = async (quem: string, nome: string, mes?: string) => { const c = await conta(quem, nome, mes); return [c.saiu, c.falta]; };
const NADA = /ão mudei nada/;

test("1. o mês que ela disse, mesmo ainda fechado: a resposta vai para ele, e nunca para o de agora", async () => {
  await casos(async (quem, cerebro, onde) => {
    for (const k of [0, 1] as const) {
      await prepara(quem);
      const r = await manda("paguei 500 do aluguel de janeiro", cerebro ? [P("Aluguel", 500)] : null, quem);
      assert.match(r.texto, /^Aluguel de janeiro aqui é de R\$ 1\.200,00\. Foi só uma parte, ou o aluguel de janeiro ficou em R\$ 500,00\?/, onde);
      const f = await manda(r.botoes![k].texto, null, quem);
      assert.match(f.texto, /Aluguel de janeiro/, onde);
      assert.deepEqual([await saiuFalta(quem, "Aluguel", "2027-01"), await saiuFalta(quem, "Aluguel", "2026-12")], [[500, k ? 0 : 700], [0, 1200]], `${onde}: ${f.texto}`);
      const d = await (await loja()).readDocDe(quem);
      assert.ok(d.bills.filter((b) => b.pago).every((b) => b.month === "2027-01" && b.dia === 15), "a parte de janeiro não fica no dia 12 de janeiro");
    }
  });
  // a conta que só começa em janeiro, com o valor e sem ele
  await casos(async (quem, cerebro, onde) => {
    const r = await manda("paguei 300 da escola de janeiro", cerebro ? [P("Escola", 300)] : null, quem);
    await manda(r.botoes![0].texto, null, quem);
    assert.deepEqual([await saiuFalta(quem, "Escola", "2027-01"), await saiuFalta(quem, "Escola", "2026-12")], [[300, 600], [0, 0]], `${onde}: ${r.texto}`);
  }, nova(30, "Escola", 900, { inicio: "2027-01-01" }));
  // a que não existe naquele mês: diz que não achou, e a deste mês continua em aberto
  await casos(async (quem, cerebro, onde) => {
    for (const [t, v] of [["paguei 300 do curso de janeiro", 300], ["paguei o curso de janeiro", null], ["paguei 300 do curso de setembro", 300]] as const) {
      const antes = await foto(quem), r = await manda(t, cerebro ? [P("Curso", v)] : null, quem);
      assert.match(r.texto, /^Não achei a conta Curso em aberto em (?:janeiro|setembro)(?: 202\d)?, então não mudei nada\./, `${onde}: ${t}`);
      assert.equal(await foto(quem), antes, `${onde}: ${t} → ${r.texto}`);
    }
  }, nova(30, "Curso", 400, { parcelas: 1 }));
});

test("2. o 'só', o 'mais' e o 'falta o resto' de outra coisa não fazem da conta uma parte", async () => {
  const V = { Aluguel: 1200, Internet: 100, Luz: 180 } as Record<string, number>;
  for (const [t, acoes, pagas] of [
    ["paguei o aluguel e mais 150 da luz", [["Aluguel", null], ["Luz", 150]], { Aluguel: 1200, Luz: 150 }], ["paguei 100 da internet mais 1150 do aluguel", [["Internet", 100], ["Aluguel", 1150]], { Internet: 100, Aluguel: 1150 }],
    ["paguei a luz 150 mas ainda falta o resto", [["Luz", 150]], { Luz: 150 }], ["ainda não paguei tudo, mas paguei a luz 150", [["Luz", 150]], { Luz: 150 }], ["paguei uma parte das contas, a luz 150", [["Luz", 150]], { Luz: 150 }],
    ["paguei 150 na luz e o resto vai ficar pra semana que vem", [["Luz", 150]], { Luz: 150 }], ["paguei 150 da luz, falta o resto das contas", [["Luz", 150]], { Luz: 150 }],
  ] as const) await casos(async (quem, cerebro, onde) => {
    // sem o cérebro, a frase com duas contas pede uma de cada vez: não é o que se testa aqui
    if (!cerebro && acoes.length > 1) return;
    const r = await manda(t, cerebro ? acoes.map(([n, v]) => P(n, v)) : null, quem);
    if (!cerebro && !/Paga: /.test(r.texto)) return assert.deepEqual((await saiuFalta(quem, "Luz"))[1], 180, `${onde}: ${t} → ${r.texto}`);
    for (const [n, v] of Object.entries(pagas)) assert.deepEqual(await saiuFalta(quem, n), [v, 0], `${onde}: ${t} → ${r.texto} (${V[n]})`);
  });
  // na dúvida, com a conta de valor certo ou menos da metade, pergunta
  for (const [t, n, v] of [["paguei o aluguel 500 mas ainda falta o resto", "Aluguel", 500], ["ainda não paguei tudo, mas paguei o aluguel 500", "Aluguel", 500], ["paguei a luz 60 mas ainda falta o resto", "Luz", 60], ["não paguei todas as contas, só 150 da luz", "Luz", 150]] as const) await casos(async (quem, cerebro, onde) => {
    if (!cerebro) return;
    const antes = await foto(quem), r = await manda(t, [P(n, v)], quem);
    assert.match(r.texto, /Foi só uma parte, ou/, `${onde}: ${t}`); assert.equal(await foto(quem), antes, `${onde}: ${t}`);
  });
  // o "mais" entre duas contas é "e": com 500 do aluguel já pagos, 600 não são "mais uma parte" sem ela dizer
  await casos(async (quem, cerebro, onde) => {
    if (!cerebro) return;
    await manda("já paguei só 500 do aluguel", [P("Aluguel", 500)], quem);
    const r = await manda("paguei 100 da internet mais 600 do aluguel", [P("Internet", 100), P("Aluguel", 600)], quem);
    assert.match(r.texto, /mais uma parte, ou fecharam a conta\?/, onde); assert.deepEqual([await saiuFalta(quem, "Internet"), await saiuFalta(quem, "Aluguel")], [[100, 0], [500, 700]], `${onde}: ${r.texto}`);
  });
  // "foi parcial", com duas contas, não diz qual; e "de 2026" é o ano, não a conta inteira
  await casos(async (quem, cerebro, onde) => {
    if (!cerebro) return;
    const r = await manda("paguei a internet 100 e o aluguel 500, foi parcial", [P("Internet", 100), P("Aluguel", 500)], quem);
    assert.match(r.texto, /Foi só uma parte, ou o aluguel/, onde); assert.deepEqual([await saiuFalta(quem, "Internet"), await saiuFalta(quem, "Aluguel")], [[100, 0], [0, 1200]], `${onde}: ${r.texto}`);
    const s = await manda("paguei 500 do aluguel de 2026", [P("Aluguel", 500)], quem);
    assert.match(s.texto, /Foi só uma parte, ou o aluguel/, onde); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [0, 1200], `${onde}: ${s.texto}`);
  });
  // e o que é daquela conta continua sendo
  for (const [t, n, v, falta] of [["paguei 500 do aluguel, foi parcial", "Aluguel", 500, 700], ["paguei 500 do aluguel, faltam 700", "Aluguel", 500, 700], ["paguei 100 da luz e ainda devo 80", "Luz", 100, 80], ["paguei 100 da luz e ainda falta o resto", "Luz", 100, 80], ["não paguei a luz toda, foi 100", "Luz", 100, 80], ["paguei 500 do aluguel de 1200", "Aluguel", 500, 700], ["paguei um pedaço do aluguel, 500", "Aluguel", 500, 700]] as const) await casos(async (quem, cerebro, onde) => {
    if (!cerebro) return;
    const r = await manda(t, [P(n, v)], quem);
    assert.deepEqual(await saiuFalta(quem, n), [v, falta], `${onde}: ${t} → ${r.texto}`);
  });
});

test("'paguei metade do aluguel', sem dizer quanto: pergunta o valor, e a conta não fica paga", async () => {
  for (const frase of ["paguei metade do aluguel", "paguei uma parte do aluguel"]) for (const resposta of ["600", "foi 600", "paguei uma parte de aluguel de dezembro, 600"]) await casos(async (quem, cerebro, onde) => {
    const antes = await foto(quem), r = await manda(frase, cerebro ? [P("Aluguel", null)] : null, quem);
    assert.match(r.texto, /^Aluguel de dezembro(?: 2026)? aqui está com R\$ 1\.200,00, em aberto\. Quanto você pagou\? Mande, por exemplo: paguei uma parte de aluguel de dezembro, 600\. Ainda não mudei nada\./, onde);
    assert.equal(await foto(quem), antes, onde);
    await manda(resposta, cerebro ? [] : null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [600, 600], `${onde}: ${resposta}`);
  });
  // "minha parte", de quem divide a casa, é a conta dela inteira
  await casos(async (quem, cerebro, onde) => { await manda("paguei minha parte do aluguel", cerebro ? [P("Aluguel", null)] : null, quem); if (cerebro) assert.deepEqual(await saiuFalta(quem, "Aluguel"), [1200, 0], onde); });
});

test("3. uma parte e depois o total: fecha no total, e não soma os dois", async () => {
  for (const [t, v, total, linha] of [
    ["paguei 1200 do aluguel", 1200, 1200, /R\$ 700,00 \(o resto; R\$ 500,00 já tinham saído\)/], ["paguei o aluguel todo, 1200", 1200, 1200, /R\$ 700,00 \(o resto/], ["paguei 1250 do aluguel", 1250, 1250, /O cadastrado é R\$ 1\.200,00: em dezembro 2026 fica R\$ 1\.250,00/],
    ["paguei 700 do aluguel", 700, 1200, /R\$ 700,00/], ["paguei o resto do aluguel, 700", 700, 1200, /R\$ 700,00/], ["paguei o resto do aluguel, 650", 650, 1150, /em dezembro 2026 fica R\$ 1\.150,00/], ["paguei mais 700 do aluguel", 700, 1200, /R\$ 700,00/],
  ] as const) await casos(async (quem, cerebro, onde) => {
    const era = await conta(quem, "Aluguel");
    await manda("já paguei só 500 do aluguel", null, quem);
    const meio = await foto(quem), r = await manda(t, cerebro ? [P("Aluguel", v)] : null, quem), c = await conta(quem, "Aluguel");
    assert.deepEqual([c.saiu, c.falta, Math.round(c.livre - era.livre)], [total, 0, 1200 - total], `${onde}: ${t} → ${r.texto}`);
    assert.match(r.texto, linha, `${onde}: ${t}`);
    await manda("desfazer", null, quem);
    assert.equal(await foto(quem), meio, `${onde}: ${t}, desfazer`);
  });
  // a conta avulsa também, e duas com o mesmo nome continuam sendo duas
  await casos(async (quem, _c, onde) => {
    await manda("paguei só 150 do dentista", null, quem); await manda("paguei 400 do dentista", null, quem);
    assert.deepEqual(await saiuFalta(quem, "Dentista"), [400, 0], onde);
  });
  await casos(async (quem, _c, onde) => {
    const r = await manda("paguei 400 do dentista", null, quem);
    assert.doesNotMatch(r.texto, /já tinham saído/, onde); assert.deepEqual(await saiuFalta(quem, "Dentista"), [700, 0], `${onde}: ${r.texto}`);
  }, (d) => { d.bills.push({ ...d.bills[0], id: 2, valor: 300, pago: true }); });
  // o que não dá para saber, pergunta: mais uma parte ou o fim, o total ou só o de agora
  for (const [t, v, pergunta, opcoes] of [
    ["paguei 300 do aluguel", 300, /Aluguel é de R\$ 1\.200,00: já saíram R\$ 500,00 e faltam R\$ 700,00\. Os R\$ 300,00 foram mais uma parte, ou fecharam a conta\? Ainda não mudei nada\./, [["Mais uma parte", 800, 400], ["Fechou a conta", 800, 0]]],
    ["paguei 900 do aluguel", 900, /Os R\$ 900,00 são a conta toda \(já com os R\$ 500,00\), ou só o que você pagou agora\? Ainda não mudei nada\./, [["A conta toda", 900, 0], ["Paguei agora", 1400, 0]]],
  ] as const) for (const [titulo, saiu, falta] of opcoes) await casos(async (quem, cerebro, onde) => {
    await manda("já paguei só 500 do aluguel", null, quem);
    const antes = await foto(quem), r = await manda(t, cerebro ? [P("Aluguel", v)] : null, quem);
    assert.match(r.texto, pergunta, onde); assert.equal(await foto(quem), antes, onde); assert.ok(r.botoes!.every((b) => b.titulo.length <= 20));
    const f = await manda(r.botoes!.find((b) => b.titulo === titulo)!.texto, null, quem);
    assert.deepEqual(await saiuFalta(quem, "Aluguel"), [saiu, falta], `${onde}: ${titulo} → ${f.texto}`);
  });
  // "já paguei só 500", dito de novo dias depois, não soma calado
  await casos(async (quem, _c, onde) => {
    await manda("já paguei só 500 do aluguel", null, quem);
    const antes = await foto(quem), r = await manda("já paguei só 500 do aluguel", null, quem);
    assert.match(r.texto, /foram mais uma parte, ou/, onde); assert.equal(await foto(quem), antes, onde);
  });
});

test("4. a resposta curta é da conta perguntada, e não do gasto de antes", async () => {
  for (const [resposta, saiu, falta, diz] of [
    ["foi 600", 0, 1200, /Foi só uma parte, ou o aluguel ficou em R\$ 600,00\?/], ["600", 0, 1200, /ficou em R\$ 600,00\?/], ["na verdade foi 600", 0, 1200, /ficou em R\$ 600,00\?/], ["500", 0, 1200, /Foi só uma parte, ou o aluguel ficou em R\$ 500,00\?/],
    ["1200", 1200, 0, /Paga: Aluguel · R\$ 1\.200,00/], ["foi 1200", 1200, 0, /Paga/], ["ficou em 600", 600, 0, /Paga/], ["só 400", 400, 800, /Faltam/], ["foi parcial", 500, 700, /Faltam/], ["foi só um pedaço", 500, 700, /Faltam/], ["faltam 700", 500, 700, /Faltam/], ["faltam 300", 0, 1200, /ficou em R\$ 500,00\?/],
    // com as palavras da própria pergunta: voltava sempre à mesma pergunta
    // o número do botão não é o valor
    ["1", 500, 700, /Faltam/], ["a primeira", 500, 700, /Faltam/], ["2", 500, 0, /Paga/], ["a segunda", 500, 0, /Paga/],
    ["o aluguel ficou em 500", 500, 0, /Paga: Aluguel · R\$ 500,00/], ["não, o aluguel ficou em R$ 500,00 esse mês", 500, 0, /Paga/], ["ficou em 500 só esse mês", 500, 0, /Paga/],
  ] as const) await casos(async (quem, cerebro, onde) => {
    await manda("gastei 20 no mercado", null, quem);
    await paguei500(quem, cerebro);
    const r = await manda(resposta, cerebro ? [] : null, quem);
    assert.equal(chamadas, 0, `${onde}: ${resposta}: não precisa de quem lê`);
    assert.match(r.texto, diz, `${onde}: ${resposta}`);
    assert.deepEqual([await saiuFalta(quem, "Aluguel"), await saiuFalta(quem, "Mercado"), await saiuFalta(quem, "Gasto")], [[saiu, falta], [20, 0], [0, 0]], `${onde}: ${resposta} → ${r.texto}`);
  });
  // a pergunta refeita com o valor novo: o "só uma parte" é dos 600
  await casos(async (quem, cerebro, onde) => { await paguei500(quem, cerebro); await manda("foi 600", null, quem); await manda("só uma parte", null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [600, 600], onde); });
  // "desfazer": nada foi mudado, e o mercado de antes fica; o segundo é que tira ele
  await casos(async (quem, cerebro, onde) => {
    await manda("gastei 20 no mercado", null, quem);
    await paguei500(quem, cerebro);
    assert.match((await manda("desfazer", null, quem)).texto, /^Eu ainda não tinha marcado nada de Aluguel, então não mudei nada\. Para desfazer o que veio antes, mande desfazer de novo\./, onde);
    assert.deepEqual(await saiuFalta(quem, "Mercado"), [20, 0], onde);
    // a pergunta fechou: "só uma parte" não é mais dela
    await manda("só uma parte", null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [0, 1200], onde);
    await manda("desfazer", null, quem); assert.deepEqual(await saiuFalta(quem, "Mercado"), [0, 0], onde);
  });
  // a mesma mensagem anotou outra coisa: o "desfazer" é dela
  await casos(async (quem, cerebro, onde) => {
    if (!cerebro) return;
    await manda("gastei 20 no mercado e paguei 500 do aluguel", [acao({ tipo: "gasto", descricao: "Mercado", valor: 20, data: HOJE }), P("Aluguel", 500)], quem);
    await manda("desfazer", null, quem); assert.deepEqual([await saiuFalta(quem, "Mercado"), await saiuFalta(quem, "Aluguel")], [[0, 0], [0, 1200]], onde);
  });
});

test("5. o botão tocado de novo, ou o outro da mesma pergunta: marca uma vez só, e desfeito volta a valer", async () => {
  for (const [a, b, saiu, falta, diz] of [
    [0, 0, 500, 700, /^R\$ 500,00 de Aluguel já está marcado aqui, e faltam R\$ 700,00\. Não marquei de novo\.$/m], [0, 1, 500, 700, /Não marquei de novo\. Se a conta ficou em R\$ 500,00, mande desfazer e toque de novo\./],
    [1, 1, 500, 0, /^Aluguel já está paga, com R\$ 500,00\. Não mudei nada\.$/m], [1, 0, 500, 0, /Não mudei nada\. Se foi só uma parte, mande desfazer e toque de novo\./],
  ] as const) await casos(async (quem, cerebro, onde) => {
    const { botoes } = await paguei500(quem, cerebro);
    await manda(botoes![a].texto, null, quem);
    const depois = await foto(quem), r = await manda(botoes![b].texto, cerebro ? [P("Aluguel", 500)] : null, quem), em = `${onde}: ${a} e ${b} → ${r.texto}`;
    assert.match(r.texto, diz, em); assert.equal(await foto(quem), depois, em); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [saiu, falta], em);
    // desfez e tocou de novo: agora vale
    await manda("desfazer", null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [0, 1200], em);
    await manda(botoes![b].texto, null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [500, b ? 0 : 700], em);
  });
  // com outra coisa anotada no meio, "desfazer" seria dela: o app não manda desfazer
  await casos(async (quem, cerebro, onde) => {
    const { botoes } = await paguei500(quem, cerebro);
    await manda("gastei 20 no mercado", null, quem);
    await manda(botoes![0].texto, null, quem); assert.deepEqual([await saiuFalta(quem, "Aluguel"), await saiuFalta(quem, "Mercado")], [[500, 700], [20, 0]], onde);
    await manda("gastei 30 na farmácia", null, quem);
    const r = await manda(botoes![1].texto, null, quem); assert.match(r.texto, /já está marcado aqui/, onde); assert.doesNotMatch(r.texto, /desfazer/, onde);
  });
});

test("duas perguntas abertas, e a primeira de novo: cada botão marca a sua conta, uma vez", async () => {
  for (const ordem of [[0, 1, 0], [1, 0, 1]]) await casos(async (quem, cerebro, onde) => {
    const p = [await paguei500(quem, cerebro), await manda("paguei 60 da luz", cerebro ? [P("Luz", 60)] : null, quem)], textos = [p[0].botoes![0].texto, p[1].botoes![1].texto];
    for (const i of ordem) await manda(textos[i], null, quem);
    assert.deepEqual([await saiuFalta(quem, "Aluguel"), await saiuFalta(quem, "Luz")], [[500, 700], [60, 0]], onde);
  });
  // a pergunta de outra coisa continua no ar depois do botão
  await casos(async (quem, cerebro, onde) => {
    const { botoes } = await paguei500(quem, cerebro); await manda("paguei o mecânico", null, quem);
    await manda(botoes![0].texto, null, quem); await manda("150", null, quem);
    assert.deepEqual([await saiuFalta(quem, "Aluguel"), await saiuFalta(quem, "Mecânico")], [[500, 700], [150, 0]], onde);
  });
  // duas perguntas da mesma conta: o segundo valor não soma calado
  await casos(async (quem, cerebro, onde) => {
    const a = await paguei500(quem, cerebro), b = await manda("foi 600", null, quem);
    await manda(a.botoes![0].texto, null, quem);
    const antes = await foto(quem), r = await manda(b.botoes![0].texto, null, quem);
    assert.match(r.texto, /já saíram R\$ 500,00 e faltam R\$ 700,00\. Os R\$ 600,00 foram mais uma parte, ou fecharam a conta\?/, onde); assert.equal(await foto(quem), antes, onde);
    await manda(r.botoes![0].texto, null, quem); await manda(r.botoes![0].texto, null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [1100, 100], onde);
  });
});

test("uma anotação entre a pergunta e o toque: o botão conta com ela", async () => {
  for (const [meio, k, saiu, falta] of [["já paguei só 500 do aluguel", 0, 500, 700], ["paguei o aluguel", 0, 1200, 0], ["paguei o aluguel", 1, 1200, 0], ["já paguei só 300 do aluguel", 0, 300, 900]] as const) await casos(async (quem, cerebro, onde) => {
    const { botoes } = await paguei500(quem, cerebro);
    await manda(meio, null, quem);
    const antes = await foto(quem), r = await manda(botoes![k].texto, null, quem);
    assert.equal(await foto(quem), antes, `${onde}: ${meio} → ${r.texto}`); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [saiu, falta], `${onde}: ${meio}`);
  });
});

test("a pergunta vale por horas, e vence o que veio antes dela; respondida, acabou", async () => {
  await casos(async (quem, cerebro, onde) => {
    await manda("posso comprar um tênis de 300?", null, quem); await paguei500(quem, cerebro);
    const antes = await foto(quem), r = await manda("esquece", cerebro ? [] : null, quem);
    assert.match(r.texto, /^Certo, fica como está\./, `${onde}: o "esquece" é da pergunta, e não do tênis`); assert.equal(await foto(quem), antes, onde);
  });
  await casos(async (quem, cerebro, onde) => {
    const { mutate } = await import("../src/lib/store"), { comUsuario } = await loja();
    await paguei500(quem, cerebro);
    await comUsuario(quem, () => mutate((d) => { d.esperando!.em = `${HOJE}T10:00:00.000Z`; for (const m of d.conversa) m.at = d.esperando!.em; })); // (a conversa do teste é às 15h)
    await manda("foi só uma parte", null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [500, 700], `${onde}: 5 horas depois`);
    // a segunda parte: não pergunta dos 500 outra vez, e a conta continua sendo de 1.200
    const r = await manda("paguei mais 200 do aluguel", cerebro ? [P("Aluguel", 200)] : null, quem);
    assert.match(r.texto, /Faltam R\$ 500,00 \(de R\$ 1\.200,00\)/, onde); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [700, 500], onde);
  });
  // um gasto pago com o mesmo nome não é uma parte desta conta
  await casos(async (quem, cerebro, onde) => {
    const r = await manda("paguei 1200 do aluguel", cerebro ? [P("Aluguel", 1200)] : null, quem);
    assert.match(r.texto, /Paga: Aluguel · R\$ 1\.200,00(?! \(o resto)/, onde);
  }, (d) => { d.bills.push({ id: 900, month: "2026-12", conta: "Aluguel", valor: 100, dia: 3, pago: true, previsto: true, tipo: "Avulsa", categoria: "Casa", origem: "app", createdAt: "2026-12-03T12:00:00.000Z" } as never); });
});

test("6. 'paguei mais 700', com a pergunta dos 500 sem resposta: os 500 não se perdem", async () => {
  for (const [frase, v, resposta, saiu, falta] of [
    ["paguei mais 700 do aluguel", 700, "", 1200, 0], ["paguei mais 700 do aluguel", 700, "os dois", 1200, 0], ["paguei mais 700 do aluguel", 700, "sim", 1200, 0], ["paguei mais 700 do aluguel", 700, "só os 700", 700, 500], ["paguei mais 700 do aluguel", 700, "não", 0, 1200],
    ["mais 700", 700, "", 1200, 0], ["paguei 700 do aluguel", 700, "", 1200, 0], ["paguei mais 200 do aluguel", 200, "", 700, 500], ["paguei mais 200 do aluguel", 200, "só esses", 200, 1000],
  ] as const) await casos(async (quem, cerebro, onde) => {
    await paguei500(quem, cerebro);
    const antes = await foto(quem), r = await manda(frase, cerebro ? [P("Aluguel", v)] : null, quem), em = `${onde}: ${frase} → ${resposta || "botão"}`;
    assert.match(r.texto, new RegExp(`Antes você me falou de R\\$ 500,00 de Aluguel, que eu ainda não marquei\\. Você pagou os dois \\(R\\$ ${v === 700 ? "1\\.200" : "700"},00\\) ou só R\\$ ${v},00\\? Ainda não mudei nada\\.`), em);
    assert.deepEqual(r.botoes?.map((b) => b.titulo.replace(/\u00a0/g, " ")), ["Paguei os dois", `Só R$ ${v},00`], em); assert.equal(await foto(quem), antes, em);
    const f = await manda(resposta || r.botoes![0].texto, null, quem);
    assert.deepEqual(await saiuFalta(quem, "Aluguel"), [saiu, falta], `${em}: ${f.texto}`);
  });
  // já respondida, desistida ou de outro mês: não pergunta de novo dos 500
  for (const [resposta, frase, saiu, falta] of [["só uma parte", "paguei mais 700 do aluguel", 1200, 0], ["não", "já paguei só 700 do aluguel", 700, 500]] as const) await casos(async (quem, cerebro, onde) => {
    await paguei500(quem, cerebro); await manda(resposta, null, quem);
    const r = await manda(frase, cerebro ? [P("Aluguel", 700)] : null, quem);
    assert.doesNotMatch(r.texto, /Antes você me falou/, onde); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [saiu, falta], `${onde}: ${r.texto}`);
  });
});

test("7. nomes com número e nomes parecidos: a conta é a que ela disse, e a pergunta não se repete", async () => {
  const contas = (d: Doc) => { nova(30, "Carro", 700)(d); nova(31, "Carro 2", 900)(d); nova(32, "IPTU 2026", 600)(d); nova(33, "Aluguel da loja", 2000)(d); };
  for (const [frase, nome, v, inteira] of [["paguei 300 do carro 2", "Carro 2", 300, 900], ["paguei 300 do carro", "Carro", 300, 700], ["paguei 200 do iptu 2026", "IPTU 2026", 200, 600], ["paguei 500 do aluguel da loja", "Aluguel da loja", 500, 2000], ["paguei 500 do aluguel", "Aluguel", 500, 1200]] as const) for (const k of [0, 1]) await casos(async (quem, cerebro, onde) => {
    if (!cerebro && /\d$/.test(nome)) return;
    const r = await manda(frase, cerebro ? [P(nome, v)] : null, quem), f = await manda(r.botoes![k].texto, cerebro ? [P(nome, v)] : null, quem), em = `${onde}: ${frase} → ${f.texto}`;
    assert.deepEqual(await saiuFalta(quem, nome), [v, k ? 0 : inteira - v], em);
    for (const [outra, x] of [["Carro", 700], ["Carro 2", 900], ["IPTU 2026", 600], ["Aluguel da loja", 2000], ["Aluguel", 1200]] as const) if (outra !== nome) assert.deepEqual(await saiuFalta(quem, outra), [0, x], `${em} (${outra})`);
    // com a dela já paga, o botão (e a frase) não passam para a parecida
    if (k) { await manda(r.botoes![0].texto, null, quem); await manda(`paguei o ${nome.toLowerCase()}`, cerebro ? [P(nome, null)] : null, quem); for (const [outra, x] of [["Carro", 700], ["Carro 2", 900], ["Aluguel da loja", 2000], ["Aluguel", 1200]] as const) if (outra !== nome) assert.deepEqual(await saiuFalta(quem, outra), [0, x], `${em}, de novo (${outra})`); }
  }, contas);
});

test("os centavos e o número do nome não se partem: outra conta com a pergunta no ar, e 'curso 2 de janeiro'", async () => {
  // com a pergunta do aluguel no ar, "paguei 914,82 da escola" era lido como "paguei 914" (a resposta) e "82 da escola"
  await casos(async (quem, cerebro, onde) => {
    await paguei500(quem, cerebro);
    const r = await manda("paguei 914,82 da escola", cerebro ? [P("Escola", 914.82)] : null, quem);
    assert.deepEqual([await saiuFalta(quem, "Escola"), await saiuFalta(quem, "Aluguel")], [[914.82, 0], [0, 1200]], `${onde}: ${r.texto}`);
  }, nova(30, "Escola", 914.82));
  // o "2" é do nome, e não o dia 2 de janeiro
  await casos(async (quem, cerebro, onde) => {
    if (!cerebro) return;
    const r = await manda("paguei 400 do curso 2 de janeiro", [P("Curso 2", 400)], quem);
    assert.deepEqual([await saiuFalta(quem, "Curso 2", "2027-01"), await saiuFalta(quem, "Curso 2")], [[400, 0], [0, 400]], `${onde}: ${r.texto}`);
  }, nova(30, "Curso 2", 400));
  // o botão "Ficou em R$ 700,00" é o total, mesmo que uma parte de 500 tenha entrado no meio e faltem justo 700
  await casos(async (quem, cerebro, onde) => {
    const { botoes } = await manda("paguei 700 do aluguel", cerebro ? [P("Aluguel", 700)] : null, quem);
    await manda("já paguei só 500 do aluguel", null, quem); await manda("só os 500", null, quem);
    assert.deepEqual(await saiuFalta(quem, "Aluguel"), [500, 700], onde);
    await manda(botoes![1].texto, null, quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [700, 0], onde);
  });
});

test("mês que o app não tem: não acha a conta, e nunca paga a de agora no lugar", async () => {
  await casos(async (quem, _cerebro, onde) => {
    for (const t of ["paguei uma parte de aluguel de outubro, 500", "paguei aluguel de outubro, ficou em 500", "paguei o resto de aluguel de outubro, 1200"]) {
      const antes = await foto(quem), r = await manda(t, null, quem);
      assert.match(r.texto, /Não achei a conta Aluguel em aberto em outubro/, `${onde}: ${t}`); assert.equal(await foto(quem), antes, `${onde}: ${t}`);
    }
  });
});

test("mensagem gigante: o que se lê aqui não cresce ao quadrado", async () => {
  const { soUmaParte, lerBotaoDaParte, respostaDaParte } = await import("../src/lib/parteDaConta");
  const p = { conta: "Aluguel", valor: 500, data: "2026-12-12", mes: "2026-12", falta: 1200, ja: 0, qual: "parte" as const }, d = { recurring: [{ id: 1, conta: "Aluguel", valor: 1200 }] } as never;
  for (const t of ["1", "1.", " ", "!", "sim, ", "so 500 ", "falta 700 ", "paguei 500 do aluguel "]) {
    const x = `paguei 500 do aluguel ${t.repeat(Math.ceil(40_000 / t.length))}`, i = (descricao: string) => [{ kind: "pagar" as const, descricao, valor: 500, data: "2026-12-12" }], t0 = performance.now();
    soUmaParte(i("Aluguel"), x); soUmaParte(i(x), "paguei só 500 do aluguel"); lerBotaoDaParte(x, d, "2026-12-12"); respostaDaParte(x, p, "2026-12-12", new Date().toISOString());
    assert.ok(performance.now() - t0 < 2_000, `${t}: ${Math.round(performance.now() - t0)} ms`);
  }
});

test("o botão diz o mês: outra conta com o mês no nome não toma o lugar", async () => {
  const { lerBotaoDaParte } = await import("../src/lib/parteDaConta");
  for (const contas of [["Aluguel", "Aluguel de janeiro"], ["Aluguel de janeiro", "Aluguel"]]) {
    const d = { recurring: contas.map((conta, id) => ({ id, conta, valor: 1200 })) } as never, le = (t: string) => { const x = lerBotaoDaParte(t, d, "2026-12-12"); return [x?.descricao, x?.mesCerto]; };
    assert.deepEqual(le("paguei uma parte de aluguel de janeiro, 500"), ["Aluguel", "2027-01"]);
    assert.deepEqual(le("paguei uma parte de aluguel de janeiro de dezembro, 500"), ["Aluguel de janeiro", "2026-12"]);
  }
});

test("na virada do ano: o botão de dezembro tocado em janeiro é de dezembro", async () => {
  for (const [dia, depois, frase, mes] of [
    ["2026-12-28", "2026-12-31", "paguei 500 do aluguel", "2026-12"], ["2026-12-31", "2027-01-01", "paguei 500 do aluguel", "2026-12"], ["2026-12-31", "2027-01-02", "paguei 500 do aluguel", "2026-12"], ["2026-12-31", "2027-01-01", "paguei 500 do aluguel de janeiro", "2027-01"],
    ["2027-01-01", "2027-01-02", "paguei 500 do aluguel de janeiro", "2027-01"], ["2027-01-02", "2027-01-02", "paguei 500 do aluguel de dezembro", "2026-12"],
  ] as const) for (const k of [0, 1]) await casos(async (quem, cerebro, onde) => {
    HOJE = dia;
    const { botoes, texto } = await manda(frase, cerebro ? [P("Aluguel", 500)] : null, quem), outro = mes === "2026-12" ? "2027-01" : "2026-12", em = `${onde}: ${frase}, ${dia} e ${depois}`;
    assert.match(texto, /Foi só uma parte, ou/, em);
    HOJE = depois; await manda("oi", cerebro ? [] : null, quem);
    const f = await manda(botoes![k].texto, null, quem); await manda(botoes![k].texto, null, quem);
    const { comUsuario } = await loja(), { getComputed } = await import("../src/lib/repo"), meses = (await comUsuario(quem, () => getComputed(HOJE))).c.months.map((m) => m.key);
    assert.deepEqual(await saiuFalta(quem, "Aluguel", mes), [500, k ? 0 : 700], `${em} → ${f.texto}`);
    if (meses.includes(outro)) assert.deepEqual(await saiuFalta(quem, "Aluguel", outro), [0, 1200], `${em} → ${f.texto}`);
    HOJE = "2026-12-12";
  });
});

test("'paguei 500 do aluguel, a luz só dia 10': as duas coisas certas, ou pergunta", async () => {
  for (const [frase, dia] of [["paguei 500 do aluguel, a luz só dia 28", 28], ["paguei só 500 do aluguel, a luz só dia 28", 28]] as const) await casos(async (quem, cerebro, onde) => {
    const antes = await foto(quem), r = await manda(frase, cerebro ? [P("Aluguel", 500)] : null, quem), d = await (await loja()).readDocDe(quem);
    const [saiu, falta] = await saiuFalta(quem, "Aluguel"), luz = await saiuFalta(quem, "Luz");
    assert.deepEqual(luz, [0, 180], `${onde}: ${r.texto}`); assert.ok(d.recurring.find((x) => x.conta === "Luz")!.dia === 18, "o dia de todo mês não muda");
    // o aluguel nunca fica pago inteiro: ou só os 500, ou a pergunta com nada mudado
    if (saiu) assert.deepEqual([saiu, falta], [500, 700], `${onde}: ${frase} → ${r.texto}`); else assert.ok(NADA.test(r.texto) || /\?/.test(r.texto) || (await foto(quem)) === antes, `${onde}: ${frase} → ${r.texto}`);
    assert.ok(dia > 0);
  });
});
