// Quarta revisão da Operação: o "desfaz" que apagava tudo, o segredo que saía do app, a compra que entrava duas vezes, a
// lista que perdia linha e a resposta que parecia feita. Cada teste diz o que tem que acontecer; todos falhavam em 214ec80.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { relogioDe } from "./relogio-de";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cerebro-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

relogioDe("2026-12-14T15:00:00Z"); // as datas daqui são de dezembro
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
test("G1. \"desfaz\" volta a mensagem, e não a vida inteira dela", async () => comPessoa(async ({ ler }) => {
  await real("mercado 80"); await real("uber 25"); await real("farmácia 30");
  await comClaude([{ acoes: [acao({ tipo: "posso_gastar", valor: 500, descricao: "Celular" })], comando: "emprestei 50 para o Bruno", retorno: { data: daquiA3(), pergunta: "E aí, decidiu do celular?" } }],
    async () => real("tô de olho num celular de 500, decido sexta. e emprestei 50 pro Bruno"));
  await real("desfaz");
  assert.deepEqual(gastos(await ler()), ["Farmácia 30", "Mercado 80", "Uber 25"]);
}, (d) => { d.semIniciativa = true; })); // ela já disse "para de me perguntar"
test("G2. senha dita por áudio: não fica na conversa nem sai na mensagem seguinte", async () => comPessoa(async ({ ler }) => {
  const t = "gastei 50 no mercado e a senha do cartão é 4821";
  await comClaude([{ acoes: [g(50, "Mercado")] }], async () => real(t, audio(t)));
  await comClaude([{ resposta: "Tudo bem! E você?" }], async (ped) => { await real("oi, tudo bem com você?"); assert.equal(ped.length, 1); assert.doesNotMatch(saiu(ped), /4821/); });
  assert.doesNotMatch(JSON.stringify((await ler()).conversa), /4821/);
}));
test("G3a. \"50 no mercado e uma tv por 900 em 5x\": o parcelado é a tv, não o mercado", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [g(50, "Mercado"), g(900, "TV")], comando: "comprei em 5x" }], async () => real("gastei 50 no mercado e comprei uma tv por 900 em 5x"));
  const m = (await ler()).bills.find((b: any) => b.conta === "Mercado"); assert.equal(m.noCartao, false); assert.equal(m.parcelas ?? 1, 1);
}));
test("G3b. \"comprei a geladeira no pix e gastei 40 no mercado\": a geladeira sem preço não some calada", async () => comPessoa(async () => {
  const r = await comClaude([{ acoes: [g(40, "Mercado")], comando: "comprei no pix" }], async () => real("comprei a geladeira no pix e gastei 40 no mercado"));
  assert.match(limpo(r), /geladeira|não fiz/i);
}));
for (const [antes, dito, a, comando] of [
  ["posso comprar um celular de 2000?", "comprei o iphone no pix, saiu por 1900", g(1900, "iPhone"), "comprei no pix"],
  ["posso comprar um presente de 200?", "comprei um perfume no débito, deu 180", g(180, "Perfume"), "comprei no débito"],
] as const) test(`G4. a mesma compra, com outro nome, entra uma vez só: "${dito}"`, async () => comPessoa(async ({ ler }) => {
  await real(antes); await comClaude([{ acoes: [a], comando }], async () => real(dito));
  assert.deepEqual(gastos(await ler()), [`${(a as any).descricao} ${(a as any).valor}`]);
}));
for (const [dito, a, comando, quem] of [
  ["emprestei 200 pro Bruno pagar o aluguel", g(200, "Aluguel"), "emprestei 200 para o Bruno", "NOVO"],
  ["o Bruno me devolveu os 50 por pix", acao({ tipo: "recebimento", valor: 50, descricao: "Pix" }), "o Bruno me devolveu 50", "NOVO"],
  ["emprestei 50 conto pro Bruno", g(50, "Empréstimo Bruno"), "emprestei 50 para o Bruno", "já era"],
] as const) test(`G5. empréstimo não é gasto nem ganho: "${dito}"`, async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [a], comando }], async () => real(dito));
  const d = await ler(); assert.deepEqual(gastos(d), []); assert.equal(d.incomes.length, 1);
}, deve(50)));
test("G6. \"o mercado é 90 e tira o uber\": não apaga o mercado", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ comando: "o 3 é 90; tira o 2" }], async () => real("o mercado é 90 e tira o uber"));
  assert.deepEqual(naLista(await ler()), ["Farmácia 20", "Mercado 90"]);
}, lista));
test("G7. \"não tira o uber\": o uber fica", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ resposta: "Tudo bem, ele fica. Posso gravar?" }], async () => real("não tira o uber"));
  assert.equal(naLista(await ler()).length, 3);
}, lista));
test("G8. dois mercados na lista, \"tira o mercado de 60\": sai só o de 60", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ comando: "tira o 3" }], async () => real("tira o mercado de 60"));
  assert.deepEqual(naLista(await ler()), ["Mercado 20", "Uber 45"]);
}, doisMercados));
for (const [dito, comando, resposta, feito] of [
  ["manda um zap pro Bruno cobrando os 50", "cobra 50 do Bruno dia 10", "Mandei a cobrança pra ele. Quer que eu avise quando ele pagar?", /Mandei a cobrança/],
  ["risca tudo que eu botei hoje", "apaga os gastos de hoje", "Prontinho, dia zerado! Quer começar de novo?", /zerado/],
  ["pode gravar", "sim", "Fechado, tudo gravado por aqui.", /tudo gravado/],
] as const) test(`G9. nada foi feito, e a resposta não pode parecer que foi: "${dito}"`, async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ comando, resposta }], async () => real(dito));
  assert.equal((await ler()).actions.length, 0); assert.doesNotMatch(limpo(r), feito);
}));
test("G10. \"comprei o tênis no pix, e paguei 40 numa corrida\" (tênis de corrida de 300): o tênis não some", async () => comPessoa(async ({ ler }) => {
  await real("posso comprar um tênis de corrida de 300?");
  await comClaude([{ acoes: [g(40, "Corrida")], comando: "comprei no pix" }], async () => real("comprei o tênis no pix, e paguei 40 numa corrida"));
  assert.deepEqual((await ler()).bills.map((b: any) => b.valor).sort(), [300, 40]);
}));
for (const [dito, certo] of [["gastei 50 no mercado, cpf 52998224725", "Mercado 50"], ["o código é 482913, gastei 40 no lanche", "Lanche 40"]] as const)
  test(`G11. com o Claude fora do ar, documento e código não viram gasto: "${dito}"`, async () => comPessoa(async ({ ler }) => {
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
test("M1. \"quero guardar 300 por mês, e hoje paguei a luz\": só a meta, nada foi guardado", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [acao({ tipo: "guardar", valor: 300 })], comando: "quero guardar 300 por mês" }], async () => real("quero guardar 300 por mês, e hoje paguei a luz"));
  assert.equal((await ler()).months.at(-1).guardado, null);
}));
test("M2. \"ontem o mercado deu 50 e foi no débito\", com um uber anotado há pouco: o débito é do mercado", async () => comPessoa(async ({ ler }) => {
  await real("uber 25"); await comClaude([{ acoes: [g(50, "Mercado")], comando: "foi no débito" }], async () => real("ontem o mercado deu 50 e foi no débito"));
  const d = await ler(); assert.notEqual(d.bills.find((b: any) => b.conta === "Uber").forma, "debito");
}));
test("M3. a pergunta livre também vai sem o CPF", async () => comPessoa(async () => comClaude([{ acoes: [acao({ tipo: "desconhecido" })] }], async (ped) => {
  await real("quanto eu gastei com a loja do cpf 529.982.247-25 esse mês?"); assert.doesNotMatch(saiu(ped), /529\.982/);
})));
test("M4. \"mercado 50, senha 4821\": o gasto entra, ou ela fica sabendo que não entrou", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ acoes: [g(50, "Mercado")] }], async () => real("mercado 50 senha 4821")); assert.ok(gastos(await ler()).length || /mercado|gasto/i.test(limpo(r)), limpo(r));
}));
test("M5. valor escondido como senha: quem lê precisa dele", async () => {
  const { semSegredos } = await import("../src/lib/segredos");
  for (const t of ["fui trocar a senha e deixei 120 no estacionamento", "fui ao banco trocar a senha e saquei 500"]) assert.equal(semSegredos(t), t);
});
test("M2. \"foi em 5x\" e \"foi tudo no débito\" são dos gastos da mensagem; \"esse foi\" e \"o uber foi\", do que já estava anotado", async () => {
  const roda = (dito: string, acoes: unknown[], comando: string) => comPessoa(async ({ ler }) => {
    await real("uber 25"); await comClaude([{ acoes, comando }], async () => real(dito));
    return (await ler()).bills.map((b: any) => `${b.conta} ${b.valor} ${b.forma ?? "-"} ${b.parcelas ?? 1}x`).sort();
  });
  assert.deepEqual(await roda("comprei um tênis por 300 e foi em 5x", [g(300, "Tênis")], "foi em 5x"), ["Tênis 300 credito 5x", "Uber 25 - 1x"]);
  assert.deepEqual(await roda("mercado 50 e farmácia 30, foi tudo no débito", [g(50, "Mercado"), g(30, "Farmácia")], "foi no débito"), ["Farmácia 30 debito 1x", "Mercado 50 debito 1x", "Uber 25 - 1x"]);
  assert.deepEqual(await roda("esse foi no crédito, e teve 30 de farmácia", [g(30, "Farmácia")], "foi no cartão"), ["Farmácia 30 - 1x", "Uber 25 credito 1x"]);
  assert.deepEqual(await roda("o uber foi no débito e gastei 50 no mercado", [g(50, "Mercado")], "foi no débito"), ["Mercado 50 - 1x", "Uber 25 debito 1x"]);
});
for (const [dito, acoes, certo] of [
  ["mercado 50 senha 4821", [g(50, "Mercado")], ["Mercado 50"]],
  ["luz 120, água 60, senha do gov 482193", [g(120, "Luz"), g(60, "Água")], ["Luz 120", "Água 60"]],
] as const) for (const fora of [false, true]) test(`M4. "${dito}"${fora ? ", com o Claude fora do ar" : ""}: anota os gastos e avisa da senha na mesma resposta`, async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([fora ? { status: 500 } : { acoes: acoes as any }], async (ped) => { const x = await real(dito); assert.doesNotMatch(saiu(ped), /4821/); return x; });
  const d = await ler();
  assert.deepEqual(gastos(d).sort(), [...certo].sort()); assert.match(limpo(r), /senha/i); assert.doesNotMatch(JSON.stringify(d.conversa), /4821/);
}));
test("M4. \"emprestei 50 pro Bruno, senha 4821\", com o Claude fora do ar: o empréstimo é do Bruno, e a senha não fica no nome", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ status: 500 }], async () => real("emprestei 50 pro Bruno, senha 4821"));
  const d = await ler(); assert.deepEqual(d.emprestimos.map((e: any) => e.pessoa), ["Bruno"]); assert.doesNotMatch(JSON.stringify(d), /4821/);
}));
test("M4. duas senhas na mensagem: nada vira gasto e nada sai do app", async () => comPessoa(async ({ ler }) => comClaude([{ resposta: "oi" }], async (ped) => {
  const r = await real("senha antiga 4821 nova 5932");
  assert.equal(ped.length, 0); assert.deepEqual(gastos(await ler()), []); assert.match(limpo(r), /senha/i);
})));
test("M6. um gasto feito e outro pedido que não deu: \"Feito, zerei o resto do dia\" não sai", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ acoes: [g(50, "Mercado")], comando: "zera o dia", resposta: "Feito, zerei o resto do dia." }], async () => real("gastei 50 no mercado e zera o resto do dia"));
  assert.deepEqual(gastos(await ler()), ["Mercado 50"]); assert.match(limpo(r), /não fiz/); assert.doesNotMatch(limpo(r), /zerei/);
}));
for (const dito of ["sim, menos o uber", "pode gravar tudo, só o uber não"]) for (const fora of [false, true])
  test(`M7. "${dito}"${fora ? ", com o Claude fora do ar" : ", lido só como \"sim\""}: o uber não entra, o resto entra`, async () => comPessoa(async ({ ler }) => {
    await comClaude([fora ? { status: 500 } : { comando: "sim" }], async () => real(dito));
    const d = await ler(); assert.deepEqual(gastos(d), ["Farmácia 20", "Mercado 60"]); assert.deepEqual(naLista(d), []);
  }, lista));
test("M7. \"sim, menos o ifood\", que não está na lista: nada é gravado, e ela sabe", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ comando: "sim" }], async () => real("sim, menos o ifood"));
  const d = await ler(); assert.deepEqual(gastos(d), []); assert.equal(naLista(d).length, 3); assert.match(limpo(r), /não gravei/);
}, lista));
test("M7. \"sim, sem problema\" e \"tá certo, mais ou menos\" continuam sendo sim", async () => {
  for (const dito of ["sim, sem problema", "tá certo, mais ou menos"]) await comPessoa(async ({ ler }) => {
    await comClaude([{ comando: "sim" }], async () => real(dito)); assert.equal(gastos(await ler()).length, 3, dito);
  }, lista);
});

// ───────── LEVE ─────────
test("L1. \"tira o 1, 2 e 7\" numa lista de três: saem o 1 e o 2, e nada passa a valer R$ 7", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ status: 500 }], async () => real("tira o 1, 2 e 7")); assert.deepEqual(naLista(await ler()), ["Mercado 60"]);
}, lista));
test("L2. \"salva aí\" grava a lista com o Claude fora do ar", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ status: 500 }], async () => real("salva aí")); assert.equal(gastos(await ler()).length, 3);
}, lista));
test("L3. \"emprestei 50 pro Bruno. quanto posso gastar hoje?\", com o Claude fora do ar: anota o empréstimo do Bruno e responde", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ status: 500 }], async () => real("emprestei 50 pro Bruno. quanto posso gastar hoje?"));
  assert.deepEqual((await ler()).emprestimos.map((e: any) => `${e.pessoa} ${e.valor}`), ["Bruno 50"]); assert.match(limpo(r), /Para hoje dá/);
}));

// ───────── o que a correção não pode estragar ─────────
test("segredo: valor, data, parcela e quantidade ficam como ela escreveu", async () => {
  const { semSegredos } = await import("../src/lib/segredos");
  const mudou = [
    "código 4821 do uber eats, gastei 50", "conta é 120", "minha conta é 350", "conta é 1.200,50", "recebi 1200 1350 1400 1500 de comissão", "2200  2350  2400  2500", "vendi 4000 4500 5200 5300 em quatro meses",
    "paguei 120, senha do banco travou", "gastei 5000, a senha do banco eu esqueci", "recebi 1500, senha do cartão nova chegou", "mercado 350 e a senha do cartão travou", "comprei em 5x de 200 e a senha do wifi eu esqueci",
    "troquei a senha, o aluguel é 1200", "troquei a senha e guardei 300", "troquei a senha e botei 50 de gasolina", "troquei a senha e 120 de luz", "troquei a senha do banco mercado 50, 30 padaria", "perdi a senha hoje. o uber é 250",
    "perdi a senha dia 12, 13 ou 14", "a senha era 30 reais", "comprei 4 pães, 8 ovos, 2 leites e 1 queijo", "parcela 3 de 10 de 250", "paguei a cnh 12.500 e o rg 1.250,00", "tirei a cnh, paguei 1900",
  ].filter((t) => semSegredos(t) !== t);
  assert.deepEqual(mudou, []);
});
test("segredo: a senha some do jeito que ela contar, e o resto da frase fica", async () => {
  const { semSegredos, semSenha } = await import("../src/lib/segredos");
  const escapou = ([
    ["a senha que coloquei no app é 4821", /4821/], ["a senha que ele me mandou é 4821", /4821/], ["minha senha, a do banco, é 4821", /4821/], ["a senha do banco foi 4821", /4821/], ["seu código é 482 913", /913/],
    ["senha do gov.br 482193", /482193/], ["minha senha é 4821 4821", /4821/], ["mercado 350 e a senha do cartão é 4821", /4821/],
  ] as const).filter(([t, s]) => s.test(semSegredos(t))).map(([t]) => t);
  assert.deepEqual(escapou, []);
  assert.match(semSegredos("mercado 350 e a senha do cartão é 4821"), /^mercado 350 /);
  assert.equal(semSegredos("Ouvi: “gastei 50 e a senha é 4821”"), "Ouvi: “gastei 50 e a senha é (senha escondida)”");
  assert.equal(semSenha("4821, senha do banco, uber 25"), "uber 25");
  assert.equal(semSenha("rg 12.345.678-9 e mercado 50"), "mercado 50");
});
test("desfazer: só o grupo da mensagem volta, com registro vazio no meio e outro grupo logo antes", async () => {
  const { ops } = await import("../src/lib/repo");
  const a = (id: number, junto?: string, vazio = false) => ({ id, source: "app", summary: `r${id}`, undo: vazio ? null : [{ op: "deleteBill", id }], undone: false, createdAt: "2026-12-14T12:00:00Z", ...(junto ? { junto } : {}) });
  const d = { bills: [], incomes: [], recurring: [], actions: [a(1), a(2, "x"), a(3, "x"), a(4, "y"), a(5, "y", true), a(6, "y")] } as any;
  assert.equal(ops.undoLast(d), "r6"); assert.equal(ops.undoLast(d, "y"), "r4"); assert.equal(ops.undoLast(d, "y"), null);
  assert.deepEqual(d.actions.filter((x: any) => x.undone).map((x: any) => x.id), [4, 6]);
});
test("compra: o mercado de 90 e a capinha não são a compra que ela fechou", async () => {
  for (const [antes, dito, a, comando, certo] of [
    ["posso comprar um tênis de 100?", "comprei! e gastei 90 no mercado", g(90, "Mercado"), "comprei", ["Mercado 90", "Tênis 100"]],
    ["posso comprar um celular de 2000?", "comprei o celular no pix, e paguei 30 na capinha do celular", g(30, "Capinha do celular"), "comprei no pix", ["Capinha do celular 30", "Celular 2000"]],
    ["posso comprar um celular de 2000?", "comprei o celular no pix, saiu por 900", g(900, "Celular"), "comprei no pix", ["Celular 900"]],
  ] as const) await comPessoa(async ({ ler }) => { await real(antes); await comClaude([{ acoes: [a], comando }], async () => real(dito)); assert.deepEqual(gastos(await ler()), certo, dito); });
});
test("compra sem conversa antes: o 5x vai para a tv, e o pix também vale com o preço depois da vírgula", async () => {
  await comPessoa(async ({ ler }) => {
    const r = await comClaude([{ acoes: [g(50, "Mercado"), g(900, "TV")], comando: "comprei em 5x" }], async () => real("gastei 50 no mercado e comprei uma tv por 900 em 5x"));
    assert.equal((await ler()).bills.find((b: any) => b.conta === "TV").parcelas, 5); assert.doesNotMatch(limpo(r), /não fiz/);
  });
  await comPessoa(async ({ ler }) => {
    const r = await comClaude([{ acoes: [g(900, "Televisão")], comando: "comprei no pix" }], async () => real("comprei uma tv no pix, paguei 900"));
    assert.equal((await ler()).bills[0].forma, "pix"); assert.doesNotMatch(limpo(r), /não fiz/);
  });
});
test("dois valores iguais, ditos duas vezes, são duas coisas", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [g(2000, "Mercado")], comando: "emprestei 2000 para o Bruno" }], async () => real("emprestei 2 paus pro Bruno e mercado 2 paus"));
  const d = await ler(); assert.deepEqual(gastos(d), ["Mercado 2000"]); assert.equal(d.emprestimos.length, 1);
}));
test("meta de guardar: só o que ela guardou mesmo entra no guardado", async () => {
  for (const [dito, certo] of [["quero guardar 300 por mês, e a de luz já paguei", null], ["quero guardar 300 por mês, e hoje botei gasolina", null], ["quero guardar 300 por mês, e o desse mês já mandei pra poupança", 300]] as const) await comPessoa(async ({ ler }) => {
    await comClaude([{ acoes: [acao({ tipo: "guardar", valor: 300 })], comando: "quero guardar 300 por mês" }], async () => real(dito)); assert.equal((await ler()).months.at(-1).guardado, certo, dito);
  });
});
