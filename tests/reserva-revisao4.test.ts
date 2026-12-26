// Quarta revisão da Operação: cada teste diz o que ERA PARA acontecer, e falha na foto1 (214ec80).
// NOVO: na versão de antes (fed383a) não acontecia. (já era): acontecia igual.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cerebro-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-14";
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | { status: number };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function comClaude<R>(saidas: Saida[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const s = saidas[Math.min(pedidos.length - 1, saidas.length - 1)] as any;
    if (s.status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: s.status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; }
}
let n = 0;
type F = { manda: (t: string, o?: Record<string, unknown>) => Promise<any>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<unknown> };
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `cerebro${n}`, `senha-cerebro-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 }; // sem isto, um ganho novo pega o número do salário
      extra?.(d);
    });
    let k = 0;
    return fn({ manda: (t, o) => runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000), ...o }), ler: readDoc, muda: (f) => mutate(f) });
  });
}
const limpo = (r: any) => String(r.reply).replace(/ /g, " ");
const vozes = (d: any) => d.conversa.map((m: any) => m.de);


import fsp from "node:fs/promises";
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const g = (valor: number, descricao: string, mais: Record<string, unknown> = {}) => acao({ valor, descricao, categoria: "Mercado", ...mais });
const daLista = (valor: number, descricao: string) => ({ kind: "gasto", valor, descricao, data: hoje(), noCartao: false });
/** 1. Farmácia 20, 2. Uber 45, 3. Mercado 60, esperando o ok */
const lista = (d: any) => { d.listaPendente = { em: new Date().toISOString(), intents: [daLista(20, "Farmácia"), daLista(45, "Uber"), daLista(60, "Mercado")] }; };
const deve = (valor: number) => (d: any) => { d.emprestimos = [{ id: 1, pessoa: "Bruno", valor, data: "2026-12-01", devolvido: 0 }]; };
const gastos = (d: any) => d.bills.map((b: any) => `${b.conta} ${b.valor}`).sort();
const naLista = (d: any) => (d.listaPendente?.intents ?? []).map((i: any) => `${i.descricao} ${i.valor}`);
const real = async (t: string, o: any = {}) => (await import("../src/lib/commands")).runText(t, { source: "whatsapp", ...o });
const saiu = (ped: any[]) => JSON.stringify(ped.map((p) => p.messages));
/** o banco pisca uma vez, na gravação que traria `marca` */
function piscar(marca: RegExp) {
  const orig = fsp.rename; let feito = false;
  (fsp as any).rename = async (...a: any[]) => { if (!feito && marca.test(await fsp.readFile(a[0], "utf8").catch(() => ""))) { feito = true; throw new Error("banco piscou"); } return (orig as any)(...a); };
  return () => { (fsp as any).rename = orig; };
}
const cinco = [g(120, "Mercado"), g(30, "Farmácia"), g(22, "Uber"), g(15, "Padaria"), g(18, "Lanche")];
const CINCO = "hoje foi mercado 120, farmácia 30, uber 22, padaria 15 e lanche 18";
console.error = () => {}; console.warn = () => {};
const audio = (t: string) => ({ rotulo: `Áudio: “${t}”`, prefixo: `Ouvi: “${t}”` });
const daquiA3 = () => new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
const doisMercados = (d: any) => { d.listaPendente = { em: new Date().toISOString(), intents: [daLista(20, "Mercado"), daLista(45, "Uber"), daLista(60, "Mercado")] }; };

// ───────── GRAVE ─────────
test("G1. \"desfaz\" volta a mensagem, e não a vida inteira dela (NOVO)", async () => comPessoa(async ({ ler }) => {
  await real("mercado 80"); await real("uber 25"); await real("farmácia 30");
  await comClaude([{ acoes: [acao({ tipo: "posso_gastar", valor: 500, descricao: "Celular" })], comando: "emprestei 50 para o Bruno", retorno: { data: daquiA3(), pergunta: "E aí, decidiu do celular?" } }],
    async () => real("tô de olho num celular de 500, decido sexta. e emprestei 50 pro Bruno"));
  await real("desfaz");
  assert.deepEqual(gastos(await ler()), ["Farmácia 30", "Mercado 80", "Uber 25"]);
}, (d) => { d.semIniciativa = true; })); // ela já disse "para de me perguntar"
test("G2. senha dita por áudio: não fica na conversa nem sai na mensagem seguinte (já era)", async () => comPessoa(async ({ ler }) => {
  const t = "gastei 50 no mercado e a senha do cartão é 4821";
  await comClaude([{ acoes: [g(50, "Mercado")] }], async () => real(t, audio(t)));
  await comClaude([{ resposta: "Tudo bem! E você?" }], async (ped) => { await real("oi, tudo bem com você?"); assert.equal(ped.length, 1); assert.doesNotMatch(saiu(ped), /4821/); });
  assert.doesNotMatch(JSON.stringify((await ler()).conversa), /4821/);
}));
test("G3a. \"50 no mercado e uma tv por 900 em 5x\": o parcelado é a tv, não o mercado (NOVO)", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [g(50, "Mercado"), g(900, "TV")], comando: "comprei em 5x" }], async () => real("gastei 50 no mercado e comprei uma tv por 900 em 5x"));
  const m = (await ler()).bills.find((b: any) => b.conta === "Mercado"); assert.equal(m.noCartao, false); assert.equal(m.parcelas ?? 1, 1);
}));
test("G3b. \"comprei a geladeira no pix e gastei 40 no mercado\": a geladeira sem preço não some calada (NOVO)", async () => comPessoa(async () => {
  const r = await comClaude([{ acoes: [g(40, "Mercado")], comando: "comprei no pix" }], async () => real("comprei a geladeira no pix e gastei 40 no mercado"));
  assert.match(limpo(r), /geladeira|não fiz/i);
}));
for (const [antes, dito, a, comando] of [
  ["posso comprar um celular de 2000?", "comprei o iphone no pix, saiu por 1900", g(1900, "iPhone"), "comprei no pix"],
  ["posso comprar um presente de 200?", "comprei um perfume no débito, deu 180", g(180, "Perfume"), "comprei no débito"],
] as const) test(`G4. a mesma compra, com outro nome, entra uma vez só: "${dito}" (NOVO)`, async () => comPessoa(async ({ ler }) => {
  await real(antes); await comClaude([{ acoes: [a], comando }], async () => real(dito));
  assert.deepEqual(gastos(await ler()), [`${(a as any).descricao} ${(a as any).valor}`]);
}));
for (const [dito, a, comando, quem] of [
  ["emprestei 200 pro Bruno pagar o aluguel", g(200, "Aluguel"), "emprestei 200 para o Bruno", "NOVO"],
  ["o Bruno me devolveu os 50 por pix", acao({ tipo: "recebimento", valor: 50, descricao: "Pix" }), "o Bruno me devolveu 50", "NOVO"],
  ["emprestei 50 conto pro Bruno", g(50, "Empréstimo Bruno"), "emprestei 50 para o Bruno", "já era"],
] as const) test(`G5. empréstimo não é gasto nem ganho: "${dito}" (${quem})`, async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [a], comando }], async () => real(dito));
  const d = await ler(); assert.deepEqual(gastos(d), []); assert.equal(d.incomes.length, 1);
}, deve(50)));
test("G6. \"o mercado é 90 e tira o uber\": não apaga o mercado (antes, apagava a lista toda)", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ comando: "o 3 é 90; tira o 2" }], async () => real("o mercado é 90 e tira o uber"));
  assert.deepEqual(naLista(await ler()), ["Farmácia 20", "Mercado 90"]);
}, lista));
test("G7. \"não tira o uber\": o uber fica (já era)", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ resposta: "Tudo bem, ele fica. Posso gravar?" }], async () => real("não tira o uber"));
  assert.equal(naLista(await ler()).length, 3);
}, lista));
test("G8. dois mercados na lista, \"tira o mercado de 60\": sai só o de 60 (antes, apagava a lista toda)", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ comando: "tira o 3" }], async () => real("tira o mercado de 60"));
  assert.deepEqual(naLista(await ler()), ["Mercado 20", "Uber 45"]);
}, doisMercados));
for (const [dito, comando, resposta, feito] of [
  ["manda um zap pro Bruno cobrando os 50", "cobra 50 do Bruno dia 10", "Mandei a cobrança pra ele. Quer que eu avise quando ele pagar?", /Mandei a cobrança/],
  ["risca tudo que eu botei hoje", "apaga os gastos de hoje", "Prontinho, dia zerado! Quer começar de novo?", /zerado/],
  ["pode gravar", "sim", "Fechado, tudo gravado por aqui.", /tudo gravado/],
] as const) test(`G9. nada foi feito, e a resposta não pode parecer que foi: "${dito}" (já era)`, async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ comando, resposta }], async () => real(dito));
  assert.equal((await ler()).actions.length, 0); assert.doesNotMatch(limpo(r), feito);
}));
test("G10. \"comprei o tênis no pix, e paguei 40 numa corrida\" (tênis de corrida de 300): o tênis não some (já era)", async () => comPessoa(async ({ ler }) => {
  await real("posso comprar um tênis de corrida de 300?");
  await comClaude([{ acoes: [g(40, "Corrida")], comando: "comprei no pix" }], async () => real("comprei o tênis no pix, e paguei 40 numa corrida"));
  assert.deepEqual((await ler()).bills.map((b: any) => b.valor).sort(), [300, 40]);
}));
for (const [dito, certo] of [["gastei 50 no mercado, cpf 52998224725", "Mercado 50"], ["o código é 482913, gastei 40 no lanche", "Lanche 40"]] as const)
  test(`G11. com o Claude fora do ar, documento e código não viram gasto: "${dito}" (já era)`, async () => comPessoa(async ({ ler }) => {
    await comClaude([{ status: 500 }], async () => real(dito)); assert.deepEqual(gastos(await ler()).filter((x: string) => x !== certo), []);
  }));
test("G12. segredo que ainda sai do app", async () => {
  const { semSegredos } = await import("../src/lib/segredos");
  const escapou = ([
    // NOVO: antes desta mudança eram escondidos
    ["cartão 4111 1111 1111 1111 1030 123", /4111/], ["são dois: 4111 1111 1111 1111 5555 5555 5555 4444", /4111/],
    // já era
    ["4111  1111  1111  1111", /4111/], ["minha senha é 4 8 2 1", /8 2 1/], ["minha senha é 4, 8, 2, 1", /8, 2/], ["minha senha é quatro oito dois um", /oito dois um/], ["a senha do app é 48 21", /48 21/], ["a senha foi 4821", /4821/], ["4821, senha do banco", /4821/],
    ["o código é 482913", /482913/], ["seu código do whatsapp: 482-913", /482-913/], ["minha conta é 12345-6", /12345-6/], ["senha do gov.br: Ana@1234", /Ana@1234/], ["senha do e-mail é Ana@1234", /Ana@1234/], ["529-982-247-25", /529/],
  ] as const).filter(([t, s]) => s.test(semSegredos(t))).map(([t]) => t);
  assert.deepEqual(escapou, []);
});

// ───────── MÉDIA ─────────
test("M1. \"quero guardar 300 por mês, e hoje paguei a luz\": só a meta, nada foi guardado (NOVO)", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [acao({ tipo: "guardar", valor: 300 })], comando: "quero guardar 300 por mês" }], async () => real("quero guardar 300 por mês, e hoje paguei a luz"));
  assert.equal((await ler()).months.at(-1).guardado, null);
}));
test("M2. \"ontem o mercado deu 50 e foi no débito\", com um uber anotado há pouco: o débito é do mercado (já era)", async () => comPessoa(async ({ ler }) => {
  await real("uber 25"); await comClaude([{ acoes: [g(50, "Mercado")], comando: "foi no débito" }], async () => real("ontem o mercado deu 50 e foi no débito"));
  const d = await ler(); assert.notEqual(d.bills.find((b: any) => b.conta === "Uber").forma, "debito");
}));
test("M3. a pergunta livre também vai sem o CPF (já era)", async () => comPessoa(async () => comClaude([{ acoes: [acao({ tipo: "desconhecido" })] }], async (ped) => {
  await real("quanto eu gastei com a loja do cpf 529.982.247-25 esse mês?"); assert.doesNotMatch(saiu(ped), /529\.982/);
})));
test("M4. \"mercado 50, senha 4821\": o gasto entra, ou ela fica sabendo que não entrou (já era)", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ acoes: [g(50, "Mercado")] }], async () => real("mercado 50 senha 4821")); assert.ok(gastos(await ler()).length || /mercado|gasto/i.test(limpo(r)), limpo(r));
}));
test("M5. valor escondido como senha: quem lê precisa dele (já era)", async () => {
  const { semSegredos } = await import("../src/lib/segredos");
  for (const t of ["fui trocar a senha e deixei 120 no estacionamento", "fui ao banco trocar a senha e saquei 500"]) assert.equal(semSegredos(t), t);
});
