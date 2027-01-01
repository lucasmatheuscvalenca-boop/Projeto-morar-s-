// Segunda revisão da Operação: cada teste diz o que ERA PARA acontecer, e falha no código da foto1.
// O cérebro é de mentira: o teste diz o que voltou da leitura. (GRAVE, MÉDIA, LEVE no nome de cada um.)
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

// ───────── GRAVE ─────────
test("G1a. \"me devolveu os 50 e já torrei no mercado\": a baixa E o gasto", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [g(50, "Mercado")], comando: "o Bruno me devolveu 50" }], async () => real("o bruno me devolveu os 50 e já torrei tudo no mercado"));
  assert.deepEqual(gastos(await ler()), ["Mercado 50"]);
}, deve(50)));
test("G1b. \"paguei 80 na pizza pro Bruno, cobra ele\": o gasto fica, a cobrança não anota nada", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [g(80, "Pizza")], comando: "cobra 80 do Bruno" }], async () => real("paguei 80 na pizza pro Bruno, cobra ele pra mim?"));
  assert.deepEqual(gastos(await ler()), ["Pizza 80"]);
}));
test("G1c. \"quero guardar 300 todo mês, e o de dezembro já botei\": a meta E os 300 guardados", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [acao({ tipo: "guardar", valor: 300 })], comando: "quero guardar 300 por mês" }], async () => real("quero guardar 300 todo mês, e o de dezembro já botei na poupança hoje"));
  assert.equal((await ler()).months.at(-1).guardado, 300);
}));
test("G1d. \"parcela de 400, e a desse mês já paguei hoje\": a dívida E a parcela paga", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [g(400, "Parcela do empréstimo")], comando: "empréstimo 4.000 a 3% ao mês, parcela 400" }], async () => real("tenho um empréstimo de 4000 a 3% ao mês, parcela de 400, e a desse mês já paguei hoje"));
  const d = await ler(); assert.equal(d.dividas?.length, 1); assert.deepEqual(gastos(d), ["Parcela do empréstimo 400"]);
}));
test("G2. \"comprei o tênis no pix, e gastei 90 no mercado\" (tênis de 100): entram os dois", async () => comPessoa(async ({ ler }) => {
  await real("posso comprar um tênis de 100?");
  await comClaude([{ acoes: [g(90, "Mercado")], comando: "comprei no pix" }], async () => real("comprei o tênis no pix mesmo, e gastei 90 no mercado"));
  assert.deepEqual(gastos(await ler()), ["Mercado 90", "Tênis 100"]);
}));
for (const dito of ["não falta nada, pode gravar", "sem dúvida, pode gravar", "tudo certo, não esqueci nada", "salva aí"])
  test(`G3. "${dito}" grava a lista (antes desta mudança, gravava)`, async () => comPessoa(async ({ ler }) => {
    await comClaude([{ comando: "sim" }], async () => real(dito));
    assert.deepEqual(gastos(await ler()), ["Farmácia 20", "Mercado 60", "Uber 45"]);
  }, lista));
test("G4. cinco gastos e \"emprestei 50 pro Bruno\": a lista que acabou de aparecer continua esperando o sim (já era assim antes)", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: cinco, comando: "emprestei 50 para o Bruno" }], async () => real(`${CINCO}, e emprestei 50 pro Bruno`));
  assert.equal(naLista(await ler()).length, 5);
}));
test("G5a. \"tira o uber e o mercado é 90\": sai o uber, o mercado vira 90, e a lista não some", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ comando: "o 3 é 90; tira o 2" }], async () => real("tira o uber e o mercado é 90"));
  assert.deepEqual(naLista(await ler()), ["Farmácia 20", "Mercado 90"]);
}, lista));
test("G5b. \"tira o 2 e o 3 é 40\": não tira o 3", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ comando: "o 3 é 40; tira o 2" }], async () => real("tira o 2 e o 3 é 40"));
  assert.deepEqual(naLista(await ler()), ["Farmácia 20", "Mercado 40"]);
}, lista));
for (const [dito, segredo] of [["meu cartão é 4111 1111 1111 1111, validade 10/30", /4111/], ["o cartão é 4111111111111111, vence em 10/30", /4111/], ["anota: 52998224725, é da minha mãe", /52998224725/], ["senha do cartão 4821, gastei 50 no mercado", /4821/]] as const)
  test(`G6. segredo seguido de vírgula não sai do app: "${dito}"`, async () => comPessoa(async ({ ler }) => comClaude([{ resposta: "Certo, me conta mais." }], async (ped) => {
    await real(dito); assert.doesNotMatch(saiu(ped), segredo); assert.doesNotMatch(JSON.stringify((await ler()).conversa), segredo);
  })));
for (const [dito, valor] of [["entrou 1200 1350 1400 1500 nos últimos quatro meses", /1200 1350 1400 1500/], ["minhas comissões do ano: 1200 1350 1400 1500 1250 1300 1800 1100 1000 1200 1350 1900", /1200 1350/], ["paguei a agência 2500", /2500/], ["agência 1200, hotel 900", /1200/], ["mandei pix pra ana 150 200 300", /150 200 300/]] as const)
  test(`G7. valor não é segredo, e quem lê precisa dele: "${dito}"`, async () => comPessoa(async () => comClaude([{ resposta: "Certo, me conta mais." }], async (ped) => {
    await real(dito); assert.equal(ped.length, 1); assert.match(saiu(ped), valor);
  })));

// ───────── MÉDIA ─────────
test("M1a. a segunda parte falhou: no app, o aviso aparece na conversa", async () => comPessoa(async ({ ler }) => comClaude([{ acoes: [acao({ tipo: "guardar", valor: 100 })], comando: "emprestei 50 para o Bruno" }], async () => {
  const volta = piscar(/"pessoa": ?"Bruno"/); await real("botei 100 na caixinha e emprestei 50 pro bruno", { source: "app" }); volta();
  assert.match(JSON.stringify((await ler()).conversa), /eu não consegui agora/);
})));
test("M1b. a terceira parte falhou: no WhatsApp, o aviso é mandado", async () => comPessoa(async () => comClaude([{ comando: "emprestei 50 para o Bruno; emprestei 70 para a Ana; emprestei 30 para a Bia" }], async () => {
  const volta = piscar(/"pessoa": ?"Bia"/); const r = await real("emprestei 50 pro bruno, 70 pra ana e 30 pra bia"); volta();
  const { mandarResposta } = await import("../src/lib/zapResposta"); const mandou: string[] = [], f0 = globalThis.fetch;
  globalThis.fetch = (async (_u: unknown, i: any) => { mandou.push(String(i?.body ?? "")); return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200, headers: { "content-type": "application/json" } }); }) as typeof fetch;
  await mandarResposta({ token: "t", appSecret: "s", phoneNumberId: "1", wabaId: null, appId: null, allowedNumber: null, verifyToken: null, pin: null, apiVersion: "v21.0" } as any, "5500000000000", r); globalThis.fetch = f0;
  assert.equal(mandou.length >= 2, true); assert.match(mandou.join("\n"), /eu não consegui agora/);
})));
for (const [dito, certo] of [["paguei 50 no mercado, a senha do cartão é 4821", "Mercado 50"], ["gastei 40 no lanche, o código que chegou é 483920", "Lanche 40"]] as const)
  test(`M2. com o Claude fora do ar, a senha não vira gasto: "${dito}" (já era assim antes)`, async () => comPessoa(async ({ ler }) => {
    await comClaude([{ status: 500 }], async () => real(dito)); assert.deepEqual(gastos(await ler()), [certo]);
  }));
test("M3. pedido recusado que ninguém fez não pode soar como feito", async () => comPessoa(async ({ ler }) => {
  await real("uber 25", { agora: new Date(Date.now() - 86400_000), today: hoje() });
  const antes = gastos(await ler()).length;
  const r = await comClaude([{ comando: "apaga os gastos de hoje", resposta: "Bora, página virada: hoje não conta mais." }], async () => real("risca tudo que eu botei hoje"));
  assert.equal(gastos(await ler()).length, antes); assert.doesNotMatch(limpo(r), /página virada/);
}));
for (const [dito, a, comando] of [["comprei uma tv por 900 no pix", g(900, "TV"), "comprei no pix"], ["ontem o mercado deu 50 e foi no débito", g(50, "Mercado"), "foi no débito"]] as const)
  test(`M4. fez tudo e diz que "uma parte eu não fiz": "${dito}"`, async () => comPessoa(async () => {
    const r = await comClaude([{ acoes: [a], comando }], async () => real(dito)); assert.doesNotMatch(limpo(r), /eu não fiz/);
  }));
for (const [dito, segredo] of [["login ana senha abacate77", /abacate77/], ["troquei minha senha do banco pra abacate77", /abacate77/], ["a senha de 4 dígitos é 4821", /4821/], ["529 982 247 25", /529 982/], ["pode mandar no 11987654321, é minha chave pix", /11987654321/], ["banco inter ag 0001 cc 1234567-8", /1234567/], ["codigo do nubank: 482913, chegou agora", /482913/]] as const)
  test(`M5. segredo escrito de outro jeito comum: "${dito}"`, async () => comPessoa(async () => comClaude([{ resposta: "Certo, me conta mais." }], async (ped) => { await real(dito); assert.doesNotMatch(saiu(ped), segredo); })));
test("M6. \"desfaz\" depois de uma mensagem com duas partes: volta as duas, ou diz que a outra ficou (já era assim antes)", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [acao({ tipo: "guardar", valor: 100 })], comando: "emprestei 50 para o Bruno" }], async () => {
    await real("guardei 100 na caixinha e emprestei 50 pro Bruno"); const r = await real("desfaz"); const d = await ler();
    assert.ok(!d.months.at(-1).guardado || /100/.test(limpo(r)), limpo(r));
  });
}));
test("M7. \"pegar a chave com o corretor 11 98765-4321\": o telefone do compromisso não é chave Pix", async () => {
  const { semSegredos } = await import("../src/lib/segredos");
  for (const t of ["pegar a chave com o corretor 11 98765-4321 amanhã às 10h", "me lembra de pegar a chave na imobiliária (11) 3456-7890 sexta"]) assert.equal(semSegredos(t), t);
});
test("M8. \"tira o 1 e põe 12 de pão\": o pão não some (já era assim antes)", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ acoes: [g(12, "Pão")], comando: "tira o 1" }], async () => real("tira o 1 e põe 12 de pão"));
  assert.match(`${limpo(r)} ${gastos(await ler())} ${naLista(await ler())}`, /p[ãa]o/i);
}, lista));
test("M9. uma lista esperando e chegam mais cinco gastos: a de antes não some calada (já era assim antes)", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ acoes: cinco }], async () => real(CINCO));
  assert.ok(naLista(await ler()).includes("Uber 45") || /lista de antes/.test(limpo(r)), limpo(r));
}, lista));
test("M10. o \"sim\" que falhou no banco pode ser mandado de novo (já era assim antes)", async () => comPessoa(async ({ ler }) => {
  const volta = piscar(/"conta": ?"Uber"/); await real("sim").catch(() => null); volta(); await real("sim").catch(() => null);
  assert.deepEqual(gastos(await ler()), ["Farmácia 20", "Mercado 60", "Uber 45"]);
}, lista));
test("M11. \"peguei a tv em 5x\": o parcelado não vira R$ 900 à vista", async () => comPessoa(async ({ ler }) => {
  await real("posso comprar uma tv de 900?"); await comClaude([{ acoes: [g(900, "TV")], comando: "comprei em 5x" }], async () => real("peguei a tv em 5x"));
  const d = await ler(); assert.equal(d.bills.length, 1); assert.equal(d.bills[0].noCartao, true);
}));

// ───────── LEVE ─────────
test("L1. áudio com \"pode gravar\" e um gasto: o \"Ouvi:\" sai uma vez só", async () => comPessoa(async () => {
  const t = "pode gravar tudo, e teve também 12 de pão"; const r = await comClaude([{ acoes: [g(12, "Pão")], comando: "sim" }], async () => real(t, { rotulo: `Áudio: “${t}”`, prefixo: `Ouvi: “${t}”` }));
  assert.equal(limpo(r).split("Ouvi:").length - 1, 1);
}, lista));
test("L2. no começo guiado, com duas frases, a pergunta do app vem no fim", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ comando: "emprestei 50 para o Bruno; emprestei 70 para a Ana" }], async () => real("emprestei 50 pro bruno e 70 pra ana"));
  // no WhatsApp ela vai na última mensagem; na conversa guardada, é a última fala
  assert.match(limpo(r), /Bruno[^]*Ana/); assert.doesNotMatch(limpo(r), /Passo 1/); assert.match(r.pergunta?.texto ?? "", /Passo 1/);
  assert.match((await ler()).conversa.at(-1).texto, /Passo 1/);
}, (d) => { delete d.comecoFeito; d.settings.comecoEm = hoje(); /* o dia de Recife, como o app grava: de noite, no dia 31, o servidor já está no outro mês */ }));
test("L3. gíria comum que virou \"Quanto foi?\"", async () => {
  const { valorInventado } = await import("../src/lib/quadro");
  for (const [v, m] of [[1500, "o conserto deu um pau e meio"], [50, "lá se foi uma onça na farmácia"], [10.5, "dez pila e cinquenta de lanche"]] as const) assert.equal(valorInventado(v, { mensagem: m, quadro: "" }), false, m);
});
test("L4. a legenda da foto também esconde o CPF", async () => comPessoa(async ({ ler }) => comClaude([{ acoes: [g(50, "Mercado")] }], async (ped) => {
  await real("nota do mercado, meu cpf é 529.982.247-25", { anexo: { base64: Buffer.from("x").toString("base64"), mime: "image/png" } });
  assert.doesNotMatch(saiu(ped), /529\.982/); assert.doesNotMatch(JSON.stringify((await ler()).conversa), /529\.982/);
})));
