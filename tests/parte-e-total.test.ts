// Com uma parte da conta já paga, o valor que a pessoa diz depois é o da conta toda ("aluguel veio 1200"), e a parte corrigida ("era 600") ou
// apagada muda o que falta. O app somava os dois: 500 já pagos e mais 1.200 em aberto. Com e sem o cérebro, com e sem o modo teste. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "parte-e-total-")), "dados.json");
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
/** cada caso nas duas contas, sem o cérebro (null) e com ele */
async function casos(fn: (quem: string, cerebro: boolean, onde: string) => Promise<void>) {
  HOJE = "2026-12-12";
  for (const [quem, onde] of [[comum, "fora do teste"], [TESTE, "modo teste"]] as const) for (const cerebro of [false, true]) { await prepara(quem); await fn(quem, cerebro, `${onde}, ${cerebro ? "com" : "sem"} o cérebro`); }
}
const saiuFalta = async (quem: string, nome: string) => { const c = await conta(quem, nome); return [c.saiu, c.falta]; };
const corrige = (alvo: string, descricao: string, valor_novo: number, valor: number | null = null) => [acao({ tipo: "corrigir", alvo, descricao, valor, valor_novo })];
/** os 500 do aluguel de 1.200 já pagos; devolve como estava antes e depois deles */
async function parte(quem: string, cerebro: boolean, nome = "Aluguel", v = 500) {
  await manda(`paguei só ${v} do ${nome.toLowerCase()}`, cerebro ? [P(nome, v)] : null, quem);
  return { foto: await foto(quem), livre: (await conta(quem, nome)).livre };
}

test("o valor da conta dito depois de uma parte é o da conta toda, e desfazer devolve", async () => {
  await casos(async (quem, cerebro, onde) => {
    const antes = await parte(quem, cerebro);
    const r = await manda("o aluguel veio 1300", cerebro ? corrige("conta_fixa", "Aluguel", 1300) : null, quem);
    assert.deepEqual(await saiuFalta(quem, "Aluguel"), [500, 800], `${onde}: ${r.texto}`);
    assert.equal((await conta(quem, "Aluguel")).livre, antes.livre - 100, onde);
    await manda("desfazer", null, quem);
    assert.equal(await foto(quem), antes.foto, onde);
  });
  // a avulsa guarda o valor nela mesma (com o cérebro ela é um lançamento, e o app pergunta qual dos dois)
  await casos(async (quem, cerebro, onde) => {
    if (cerebro) return;
    await (await loja()).mutateDe(quem, (d) => { d.bills[0].conta = "IPVA"; });
    await parte(quem, cerebro, "IPVA", 100);
    const r = await manda("ipva veio 450", null, quem);
    assert.deepEqual(await saiuFalta(quem, "IPVA"), [100, 350], `${onde}: ${r.texto}`);
  });
});

test("paga em duas vezes, o total dito de novo não soma: nem na hora, nem com a frase que o app manda", async () => {
  await casos(async (quem, cerebro, onde) => {
    await parte(quem, cerebro);
    await manda("paguei o resto do aluguel", cerebro ? [P("Aluguel", null)] : null, quem);
    const antes = await foto(quem);
    const r = await manda("paguei 1200 do aluguel", cerebro ? [P("Aluguel", 1200)] : null, quem);
    assert.match(r.texto, /já está paga, com R\$ 1\.200,00: não anotei de novo/, onde);
    await manda("aluguel veio 1200", cerebro ? corrige("conta_fixa", "Aluguel", 1200) : null, quem);
    assert.equal(await foto(quem), antes, onde);
    const f = await manda("aluguel veio 1250", null, quem);
    assert.deepEqual(await saiuFalta(quem, "Aluguel"), [1250, 0], `${onde}: ${f.texto}`);
  });
});

test("a parte corrigida ou apagada muda o que falta, e a conta continua do mesmo tamanho", async () => {
  for (const [frase, novo] of [["era 600", 600], ["não, foi 600", 600], ["apaga o aluguel de 500", 0]] as const) await casos(async (quem, cerebro, onde) => {
    const antes = await parte(quem, cerebro);
    const r = await manda(frase, cerebro ? (novo ? corrige("gasto", "Aluguel", novo, 500) : [acao({ tipo: "apagar", alvo: "gasto", descricao: "Aluguel", valor: 500 })]) : null, quem);
    assert.deepEqual(await saiuFalta(quem, "Aluguel"), [novo, 1200 - novo], `${onde}, ${frase}: ${r.texto}`);
    assert.equal((await conta(quem, "Aluguel")).livre, antes.livre, `${onde}, ${frase}`);
    await manda("desfazer", null, quem);
    assert.equal(await foto(quem), antes.foto, `${onde}, ${frase}`);
  });
});

test("sem parte nenhuma, o valor da conta vale como sempre", async () => {
  await casos(async (quem, cerebro, onde) => {
    await manda("a luz veio 210", cerebro ? corrige("conta_fixa", "Luz", 210) : null, quem);
    assert.deepEqual(await saiuFalta(quem, "Luz"), [0, 210], onde);
    await manda("paguei a luz", cerebro ? [P("Luz", null)] : null, quem);
    await manda("a luz veio 230", null, quem);
    assert.deepEqual(await saiuFalta(quem, "Luz"), [230, 0], onde);
  });
});

test("a parcela de uma dívida: uma parte e depois o valor inteiro fecha a parcela, e não soma", async () => {
  // "só" depende do cérebro para saber que é a conta; a frase do botão, não
  for (const [frase, le] of [["paguei só 200 do empréstimo", true], ["paguei uma parte de empréstimo, 200", false], ["paguei 200 do empréstimo", false]] as const) await casos(async (quem, cerebro, onde) => {
    if (le && !cerebro) return;
    await (await loja()).mutateDe(quem, (d) => {
      d.recurring.push({ ...d.recurring[0], id: 40, conta: "Empréstimo", valor: 420, dia: 20 });
      d.dividas = [{ id: "d1", nome: "Empréstimo", saldo: 5000, juros: 0.03, parcela: 420, nasContas: true, conta: 40, em: "2026-12-01", mes: "2026-12" }] as never;
    });
    const livre = (await conta(quem, "Empréstimo")).livre;
    await manda(frase, cerebro ? [P("Empréstimo", 200)] : null, quem);
    const antes = await foto(quem);
    const r = await manda("paguei 420 do empréstimo", cerebro ? [P("Empréstimo", 420)] : null, quem);
    assert.equal((await conta(quem, "Empréstimo")).livre, livre, `${onde}, ${frase}: ${r.texto}`);
    assert.equal((await conta(quem, "Empréstimo")).falta, 0, `${onde}, ${frase}`);
    await manda("desfazer", null, quem);
    assert.equal(await foto(quem), antes, `${onde}, ${frase}`);
  });
});
