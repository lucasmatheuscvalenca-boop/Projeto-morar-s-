// O mês dito sem o ano: "quanto tenho pra pagar em janeiro?", em dezembro, é o que vem; "quanto gastei em janeiro?" é o que
// passou. Na virada (31/12 e 01/01) também. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseMessage } from "../src/lib/parser";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "semano-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const HOJE = "2026-12-14"; // segunda
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [] as unknown[], ganhos: [] as unknown[] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Volta = Partial<typeof nada> & { status?: number; uso?: Record<string, number> };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function comClaude<R>(voltas: Volta[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const { status, uso, ...s } = voltas[Math.min(pedidos.length - 1, voltas.length - 1)];
    if (status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 0, ...uso } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; }
}
const limpo = (t: unknown) => String(t).replace(/\u00a0/g, " ");
let n = 0;
type F = { diz: (t: string, o?: Record<string, unknown>) => Promise<string>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<unknown>; uid: string };
/** Salário de 2.800 já caído, R$ 840 separados, aluguel vencido no dia 10, internet 15, academia 18, luz 20 e Netflix 22. */
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = (await criarUsuario(`Pessoa ${++n}`, `semano${n}`, `senha-semano-${n}-123`)).usuario!;
  return comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3; d.settings.guardarEscolha = "2026-10-01"; d.dicas = { vistas: [], desligadas: true };
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = ([["Aluguel", 1300, 10], ["Internet", 100, 15], ["Academia", 90, 18], ["Luz", 180, 20], ["Netflix", 45, 22]] as [string, number, number][]).map(([conta, valor, dia], i) => ({ id: 10 + i, conta, tipo: "Fixa", dia, valor, inicio: "2026-10-01", parcelas: null, fim: null, ordem: i }));
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      extra?.(d);
    });
    let k = 0;
    return fn({ uid: u.id, ler: readDoc, muda: (f) => mutate(f), diz: async (t, o = {}) => limpo((await runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000), ...o })).reply) });
  });
}

const semClaude = <R>(fn: () => Promise<R>) => comClaude([{ status: 500 }], fn);
const em = (dia: string) => ({ today: dia, agora: new Date(`${dia}T15:00:00Z`) });
const lido = (t: string, hoje: string) => { const i: any = parseMessage(t, hoje)[0]; return [i.kind, i.tipo, i.mes ?? hoje.slice(0, 7)]; };

test("1. o que ainda vem: janeiro e fevereiro ditos no fim do ano, e mês que vem, na virada também", () => {
  for (const [hoje, janeiro, fevereiro, marco, queVem] of [
    ["2026-11-30", "2027-01", "2027-02", "2027-03", "2026-12"], ["2026-12-14", "2027-01", "2027-02", "2027-03", "2027-01"], ["2026-12-31", "2027-01", "2027-02", "2027-03", "2027-01"], ["2027-01-01", "2027-01", "2027-02", "2027-03", "2027-02"],
  ]) for (const [dito, mes] of [["em janeiro", janeiro], ["em fevereiro", fevereiro], ["em março", marco], ["mês que vem", queVem], ["no próximo mês", queVem]]) {
    for (const t of [`quanto tenho pra pagar ${dito}?`, `quanto tenho para pagar ${dito}?`, `quanto tenho que pagar ${dito}?`, `o que vence ${dito}?`, `quanto falta pagar ${dito}?`]) assert.deepEqual(lido(t, hoje), ["consulta", "contas", mes], `${t} (${hoje})`);
    for (const t of [`quanto tenho pra gastar ${dito}?`, `como tá o saldo ${dito}?`]) assert.deepEqual(lido(t, hoje).slice(1), ["resumo", mes], `${t} (${hoje})`);
    assert.deepEqual(lido(`quanto tenho a receber ${dito}?`, hoje), ["consulta", "receber", mes], `${dito} (${hoje})`);
  }
  for (const [hoje, mes] of [["2026-12-14", "2027-01"], ["2026-12-31", "2027-01"], ["2027-01-01", "2027-01"], ["2027-02-10", "2027-01"], ["2026-10-20", "2027-01"], ["2026-08-10", "2026-01"]]) assert.deepEqual(lido("resumo de janeiro", hoje), ["consulta", "resumo", mes], hoje);
  // dezembro visto de novembro é o que vem; de janeiro, o que acabou
  for (const [hoje, mes] of [["2026-11-30", "2026-12"], ["2026-12-31", "2026-12"], ["2027-01-01", "2026-12"], ["2027-03-05", "2026-12"]]) assert.deepEqual(lido("resumo de dezembro", hoje), ["consulta", "resumo", mes], hoje);
});

test("2. o que já passou continua no passado, e o ano dito vale", () => {
  for (const [t, hoje, mes] of [
    ["quanto gastei em janeiro?", "2026-12-14", "2026-01"], ["quanto gastei em janeiro?", "2026-12-31", "2026-01"], ["quanto gastei em dezembro?", "2027-01-01", "2026-12"], ["quanto gastei em fevereiro?", "2027-01-01", "2026-02"],
    ["quanto sobrou em janeiro?", "2026-12-14", "2026-01"], ["como fechou janeiro?", "2026-12-14", "2026-01"], ["quanto guardei em janeiro?", "2026-12-14", "2026-01"], ["quanto sobrou em novembro?", "2026-12-14", "2026-11"],
    ["resumo de janeiro de 2026", "2026-12-14", "2026-01"], ["resumo do mês passado", "2027-01-01", "2026-12"], ["resumo de setembro", "2026-12-14", "2026-09"], ["resumo de maio", "2026-12-14", "2026-05"], ["contas de novembro", "2026-12-14", "2026-11"],
  ]) assert.equal(lido(t, hoje)[2], mes, `${t} (${hoje})`);
});

test("3. na conversa, sem ninguém para ler: as contas do mês que vem, e nunca \"não tenho janeiro\"", async () => {
  await comPessoa(async ({ diz }) => {
    for (const [t, dia, titulo] of [
      ["quanto tenho pra pagar em janeiro?", "2026-12-14", "Janeiro 2027"], ["quanto tenho pra pagar em janeiro?", "2026-12-31", "Janeiro 2027"], ["quanto tenho pra pagar em fevereiro?", "2026-12-14", "Fevereiro 2027"],
      ["quanto tenho pra pagar mês que vem?", "2026-12-31", "Janeiro 2027"],
    ]) assert.match(await semClaude(() => diz(t, em(dia))), new RegExp(`^\\*Contas em aberto · ${titulo}\\*\\nAluguel: R\\$ 1\\.300,00[\\s\\S]*Total \\*R\\$ 1\\.715,00\\*`), `${t} (${dia})`);
    assert.match(await semClaude(() => diz("resumo de janeiro", em("2026-12-31"))), /^\*Janeiro 2027\*/);
    // antes de ela começar, continua dizendo que não tem
    assert.match(await semClaude(() => diz("quanto sobrou em janeiro?", em("2026-12-14"))), /^Não tenho janeiro de 2026 no app: você começou em outubro\./);
  });
  await comPessoa(async ({ diz }) => {
    for (const [t, titulo] of [["quanto tenho pra pagar em fevereiro?", "Fevereiro 2027"], ["quanto tenho pra pagar mês que vem?", "Fevereiro 2027"], ["quanto tenho pra pagar em janeiro?", "Janeiro 2027"]]) assert.match(await semClaude(() => diz(t, em("2027-01-01"))), new RegExp(`^\\*Contas em aberto · ${titulo}\\*`), t);
  });
});

test("4. com quem lê, que só diz \"contas\" ou \"resumo\": o mês é o que ela pediu, e não o de agora", async () => {
  for (const [t, tipo, dia, titulo] of [
    ["quanto tenho pra pagar em janeiro?", "contas", "2026-12-31", /^\*Contas em aberto · Janeiro 2027\*/], ["me fala as contas de fevereiro aí", "contas", "2027-01-01", /^\*Contas em aberto · Fevereiro 2027\*/],
    ["e mês que vem, como que fica?", "resumo", "2026-12-14", /^\*Janeiro 2027\*/], ["e novembro, como que foi?", "resumo", "2026-12-14", /^\*Novembro 2026\*/], ["o que tenho a receber em janeiro?", "a_receber", "2026-12-14", /^\*A receber · Janeiro 2027\*/],
    ["quanto que eu gastei em novembro?", "gastos_por_categoria", "2027-01-01", /novembro/],
    // o de agora continua o de agora
    ["quero viajar mês que vem, como tá meu mês?", "resumo", "2026-12-14", /^\*Dezembro 2026\*/], ["e as contas, como tão?", "contas", "2026-12-14", /^\*Contas em aberto · Dezembro 2026\*/],
  ] as const) await comPessoa(async ({ diz }) => { assert.match(await comClaude([{ acoes: [acao({ tipo })] }], () => diz(t, em(dia))), titulo, `${t} (${dia})`); });
});
