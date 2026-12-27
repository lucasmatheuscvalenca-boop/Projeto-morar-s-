// "O que tenho dia 8?", "minha agenda" e "o que vence nos próximos dias?" contam com as contas a pagar, como a tela Agenda: as
// deste mês e as de janeiro, com o relógio em dezembro. E o gasto previsto no cartão. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agenda-conversa-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;
after(() => fs.rmSync(dir, { recursive: true, force: true }));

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

const conta = (id: number, month: string, nome: string, valor: number, dia: number | null, x: Record<string, unknown> = {}) => ({ id, month, conta: nome, tipo: "Variável", dia, valor, pago: false, noCartao: false, origem: "app", createdAt: "2026-12-01T12:00:00Z", ...x });
const deJaneiro = (d: any) => {
  d.months.push({ key: "2027-01", guardado: null });
  d.bills = [conta(1, "2027-01", "Matrícula", 800, 8), conta(2, "2027-01", "IPVA", 1340, 15), conta(3, "2026-12", "Dentista", 90, 29, { pago: true })];
};
const fixas = (d: any) => { d.recurring = [{ id: 1, conta: "Aluguel", valor: 900, dia: 3, inicio: "2026-10", parcelas: null }, { id: 2, conta: "Luz", valor: 120, dia: 20, inicio: "2026-10", parcelas: null }]; };
const fora: Saida = { status: 500 };
/** a pergunta com o Claude fora do ar, e com ele escolhendo a consulta: a resposta é a mesma */
async function pergunta(t: string, today: string, tipo: string, ini: (d: any) => void, ver: (r: string) => void) {
  const dia = t.match(/dia (\d+)/)?.[1];
  for (const s of [fora, { acoes: [acao({ tipo, ...(dia ? { data: `2027-01-${dia.padStart(2, "0")}` } : {}) })] }] as Saida[]) await comPessoa(async ({ manda }) => { ver(limpo(await comClaude([s], () => manda(t, { today })))); }, ini);
}

test("1. a conta de janeiro aparece em dezembro, no dia perguntado, na agenda e no que vence", async () => {
  await pergunta("o que tenho dia 8?", "2026-12-28", "ver_agenda", deJaneiro, (r) => assert.match(r, /Sua agenda · sex, 08\/01\*\nsex, 08\/01 · Matrícula, R\$ 800,00 \(a pagar\)/));
  await pergunta("minha agenda", "2026-12-28", "ver_agenda", deJaneiro, (r) => { assert.match(r, /próximos 14 dias\*\nsex, 08\/01 · Matrícula, R\$ 800,00 \(a pagar\)/); assert.doesNotMatch(r, /IPVA|Dentista/); });
  await pergunta("o que vence nos próximos dias?", "2026-12-28", "contas", deJaneiro, (r) => { assert.match(r, /Vence de 28\/12 a 11\/01\*\n08\/01 · Matrícula: R\$ 800,00/); assert.doesNotMatch(r, /IPVA|Dentista|Não tem conta/); });
  // o 10 é de dias, e não um gasto de R$ 10
  await pergunta("o que vence nos próximos 10 dias?", "2026-12-30", "contas", deJaneiro, (r) => assert.match(r, /Matrícula: R\$ 800,00/));
});

test("2. sem nada nos 14 dias, diz isso e mostra o próximo que vem depois; sem nada mesmo, ensina a marcar", async () => {
  await pergunta("minha agenda", "2026-12-12", "ver_agenda", deJaneiro, (r) => assert.match(r, /Nada na sua agenda nos próximos 14 dias\. Depois disso:\nsex, 08\/01 · Matrícula, R\$ 800,00 \(a pagar\)$/));
  await pergunta("o que vence nos próximos dias?", "2026-12-12", "contas", deJaneiro, (r) => assert.match(r, /Nenhuma conta em aberto vence de 12\/12 a 26\/12\. Depois disso: sex, 08\/01 · Matrícula, R\$ 800,00/));
  await pergunta("minha agenda", "2026-12-12", "ver_agenda", () => {}, (r) => assert.match(r, /Nada na sua agenda nos próximos 14 dias\. Para marcar/));
  await pergunta("o que tenho dia 9?", "2026-12-28", "ver_agenda", deJaneiro, (r) => assert.match(r, /Nada na sua agenda para sáb, 09\/01/));
});

test("3. a conta fixa de janeiro entra sem o mês aberto, junto do compromisso do dia; nada é gravado; a paga não aparece", async () => {
  const ini = (d: any) => { fixas(d); d.compromissos = [{ id: 1, titulo: "Reunião da escola", data: "2027-01-03", hora: "09:00", tipo: "compromisso", criadoEm: "2026-12-01T12:00:00Z" }]; };
  await pergunta("o que tenho dia 3?", "2026-12-28", "ver_agenda", ini, (r) => { assert.match(r, /03\/01 às 9h · Reunião da escola/); assert.match(r, /03\/01 · Aluguel, R\$ 900,00 \(a pagar\)/); });
  await comPessoa(async ({ manda, ler }) => { await comClaude([fora], () => manda("minha agenda", { today: "2026-12-28" })); assert.deepEqual((await ler()).months.map((m: any) => m.key), ["2026-10", "2026-11", "2026-12"]); }, ini);
  await comPessoa(async ({ manda }) => {
    const ver = async () => limpo(await comClaude([fora], () => manda("minha agenda", { today: "2026-12-18" })));
    assert.match(await ver(), /Luz, R\$ 120,00 \(a pagar\)/);
    await comClaude([fora], () => manda("paguei a luz", { today: "2026-12-18" }));
    assert.doesNotMatch(await ver(), /20\/12 · Luz/);
  }, fixas);
});

test("4. a tela e a conversa usam a mesma lista: semanal em cada dia, parcial com o que falta, previsto e sem dia", async () => {
  const { contasNaAgenda } = await import("../src/lib/agendaDoMes");
  const { emptyDoc } = await import("../src/lib/store");
  const { datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const d: any = emptyDoc();
  d.months = [{ key: "2026-12", guardado: null }];
  d.recurring = [{ id: 1, conta: "Academia", valor: 30, dia: null, semana: 1, inicio: "2026-10", parcelas: null }, { id: 2, conta: "Condomínio", valor: 400, dia: 31, inicio: "2026-10", parcelas: null }];
  d.bills = [conta(1, "2026-12", "Escola", 500, 10, { pagoParcial: 200 }), conta(2, "2026-12", "Aniversário", 80, 19, { previsto: true }), conta(3, "2026-12", "Reforma", 60, null), conta(4, "2026-12", "Gás", 100, 5, { pago: true })];
  const l = contasNaAgenda(computeAll(datasetOf(d), "2026-12-12").months[0]).map((x) => [x.nome, x.valor, x.data, x.previsto ?? false]);
  assert.deepEqual(l, [
    ...["07", "14", "21", "28"].map((n) => ["Academia", 30, `2026-12-${n}`, false]), ["Condomínio", 400, "2026-12-31", false],
    ["Escola", 300, "2026-12-10", false], ["Aniversário", 80, "2026-12-19", true], ["Reforma", 60, null, false],
  ]);
  // a tela tira a lista daqui, e não de uma regra dela
  const tela = fs.readFileSync("src/app/agenda/page.tsx", "utf8");
  assert.match(tela, /contasNaAgenda\(m\)/);
  assert.doesNotMatch(tela, /m\.recorrentes|m\.avulsas/);
});

test("5. \"sexta vou comprar um tênis de 200 no cartão\": na agenda de sexta, uma vez só na fatura de janeiro, e some quando a compra é anotada", async () => {
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { mesCalculado } = await import("../src/lib/perguntas");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { contasNaAgenda } = await import("../src/lib/agendaDoMes");
  const mes = (d: any, key: string) => mesCalculado(computeAll(datasetOf(d), "2026-12-14"), datasetOf(d), key, "2026-12-14")!;
  const livre = (d: any) => livreDoMes(mes(d, "2026-12")), fatura = (d: any) => mes(d, "2027-01").fatura?.valor ?? 0;
  const previsto = { acoes: [acao({ tipo: "gasto_previsto", valor: 200, descricao: "Tênis", data: "2026-12-18", no_cartao: true })] };
  const nubank = (d: any) => { d.settings.cartao = { fechamento: 5, vencimento: 12, desde: "2026-10-01", nome: "Nubank" }; };
  for (const [avisa, compra, compraLida, valor] of [
    [fora, "paguei tênis", fora, 200],
    [fora, "comprei o tênis por 200 no cartão", fora, 200],
    [previsto, "comprei o tênis no cartão, saiu 230", { acoes: [acao({ valor: 230, descricao: "Tênis", no_cartao: true })] }, 230],
  ] as [Saida, string, Saida, number][]) await comPessoa(async ({ manda, ler }) => {
    const antes = livre(await ler());
    assert.equal(fatura(await ler()), 0);
    await comClaude([avisa], () => manda("sexta vou comprar um tênis de 200 no cartão"));
    const d = await ler();
    assert.deepEqual([livre(d), fatura(d)], [antes, 200], compra);
    const pergunta = async (t: string) => limpo(await comClaude([fora], () => manda(t)));
    assert.match(await pergunta("o que tenho sexta?"), /sex, 18\/12 · Tênis, R\$ 200,00 \(gasto previsto, no cartão\)/);
    // não é conta a pagar: quem vence é a fatura, com ele dentro
    assert.match(await pergunta("o que vence nos próximos 30 dias?"), /\*\n12\/01 · Fatura Nubank: R\$ 200,00\n\nQuando pagar/);
    const naTela = contasNaAgenda(mes(d, "2026-12"));
    assert.deepEqual(naTela.map((x) => [x.nome, x.data, x.sub, x.noCartao]), [["Tênis", "2026-12-18", "no cartão", true]]);
    // a compra aconteceu
    await comClaude([compraLida], () => manda(compra, { today: "2026-12-18" }));
    const depois = await ler();
    assert.deepEqual([livre(depois), fatura(depois), depois.bills.length, contasNaAgenda(mes(depois, "2026-12")).length], [antes, valor, 1, 0], compra);
  }, nubank);
  // na tela, o "A pagar" do mês não soma o que já está na fatura
  assert.match(fs.readFileSync("src/app/agenda/page.tsx", "utf8"), /soma\(doMes\.filter\(\(i\) => !i\.noCartao\)\)/);
});
