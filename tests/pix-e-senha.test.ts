// O pedido de Pix no meio da mensagem e a fila de senhas (27/12): o app anota só o que aconteceu, avisa uma vez que não faz
// o Pix, e nenhuma senha vira valor, fica guardada ou sai do app. Pessoas inventadas; o Claude é de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NAO_FAZ, pedidoNaMensagem } from "../src/lib/naoFaz";
import { semSegredos, semSenha } from "../src/lib/segredos";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pix-e-senha-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "DADOS_INICIAIS"]) delete process.env[k];

const HOJE = "2026-12-14", PIX = NAO_FAZ[0].texto;
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const gasto = (valor: number, descricao: string) => acao({ valor, descricao, categoria: "Outros" }), ganho = (valor: number, descricao: string) => acao({ tipo: "recebimento", valor, descricao });
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
/** O que o Claude de mentira responde; null: fora do ar. `saiu`: tudo o que foi mandado para ele. */
let leu: Record<string, unknown> | null = null, saiu = "";
globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
  saiu += JSON.stringify(JSON.parse(String(init?.body ?? "{}")).messages ?? "");
  const json = { "content-type": "application/json", "x-should-retry": "false" };
  return leu
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...leu }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200, headers: json })
    : new Response("{}", { status: 400, headers: json });
}) as typeof fetch;

let n = 0;
/** Manda uma mensagem de uma pessoa nova: a resposta, os gastos, os ganhos e o documento inteiro, como texto. */
async function manda(texto: string, claude: Record<string, unknown> | null = null) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = await criarUsuario(`Pessoa ${++n}`, `pixsenha${n}`, `senha-do-teste-${n}-123`);
  assert.ok(u.usuario, u.erro);
  return comUsuario(u.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [{ id: 11, conta: "Luz", valor: 180, dia: 20, ativo: true, inicio: "2026-10", fim: null, parcelas: null, categoria: "Casa", obs: null }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
    });
    leu = claude; saiu = "";
    try {
      const r = await runText(texto, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date("2026-12-14T15:00:00Z") });
      const d = (await readDoc()) as any;
      return { reply: String(r.reply).replace(/\u00a0/g, " "), zap: String(r.whatsapp ?? r.reply), gastos: d.bills.map((b: any) => [b.conta, b.valor]).sort(), ganhos: d.incomes.filter((i: any) => i.id !== 1 && !i.auto).map((i: any) => [i.descricao, i.ganhoManual]), doc: JSON.stringify(d).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "(hora)"), saiu };
    } finally { leu = null; }
  });
}
const vezes = (t: string, o: string) => t.split(o).length - 1;

test("sem o cérebro: o Pix pedido no começo, no meio ou no fim não vira valor, e o app avisa uma vez", async () => {
  for (const [t, gastos, ganhos] of [
    ["recebi 300 do João, transfere 100 pra Ana", [], [["João", 300]]],
    ["gastei 20 no uber e manda um pix de 50 pra ana", [["Uber", 20]], []],
    ["gastei 20 no uber manda um pix de 50 pra ana", [["Uber", 20]], []],
    ["gastei 20 no uber, me faz um pix de 50 pra ana e paguei 30 na padaria", [["Padaria", 30], ["Uber", 20]], []],
    ["mercado 42\nmanda um pix de 50 pra ana\npadaria 9", [["Mercado", 42], ["Padaria", 9]], []],
    ["manda um pix de 50 pra ana e mercado 42", [["Mercado", 42]], []],
    ["manda um pix pra ana, gastei 20 no uber e manda um pix de 50 pro joão", [["Uber", 20]], []],
  ] as [string, unknown[], unknown[]][]) {
    const r = await manda(t);
    assert.deepEqual([r.gastos, r.ganhos], [gastos, ganhos], t);
    assert.equal(vezes(r.reply, PIX), 1, `${t}: ${r.reply}`);
  }
});

test("com o cérebro: o aviso sai sempre e uma vez só, lembre ele ou não, e o que ele leu como gasto do Pix não entra", async () => {
  const t = "gastei 20 no uber e manda um pix de 50 pra ana", uber = gasto(20, "Uber");
  for (const x of [{ acoes: [uber] }, { acoes: [uber], resposta: "Anotei o uber." }, { acoes: [uber], resposta: "Uber de novo? Pix eu não consigo fazer." }, { acoes: [uber], resposta: "Fazer o Pix eu não faço, tá? Bom passeio!" }, { acoes: [uber, gasto(50, "Pix pra Ana")] }]) {
    const r = await manda(t, x);
    assert.deepEqual(r.gastos, [["Uber", 20]], JSON.stringify(x));
    assert.equal(vezes(r.reply, PIX), 1, `${JSON.stringify(x)}: ${r.reply}`);
    assert.equal((r.reply.match(/\bpix\b/gi) ?? []).length, (PIX.match(/\bpix\b/gi) ?? []).length, `uma vez só: ${r.reply}`);
  }
  // o mesmo valor nos dois: vale o nome
  assert.deepEqual((await manda("gastei 50 no uber e manda um pix de 50 pra ana", { acoes: [gasto(50, "Uber"), gasto(50, "Ana")] })).gastos, [["Uber", 50]]);
  const g = await manda("recebi 300 do João, transfere 100 pra Ana", { acoes: [ganho(300, "João"), gasto(100, "Ana")] });
  assert.deepEqual([g.ganhos, g.gastos, vezes(g.reply, PIX)], [[["João", 300]], [], 1]);
  // a conta sem valor também entra, e o que veio antes do Pix não some se ele esqueceu
  assert.equal(vezes((await manda("paguei a luz e manda um pix de 50 pra ana", { acoes: [acao({ tipo: "pagar_conta", descricao: "Luz", alvo: "Luz" })] })).reply, PIX), 1);
  const so = await manda(t, { acoes: [gasto(50, "Pix pra Ana")] });
  assert.ok(!so.gastos.some((x: any) => x[1] === 50) && vezes(so.reply, PIX) === 1, so.reply);
  assert.match(so.reply, /me mande uma coisa de cada vez/);
  // só o pedido: a resposta dele vale se ele avisou; se não avisou, vai a do app
  assert.equal((await manda("manda um pix de 50 pra ana", { resposta: "Pra qual Ana?" })).reply, PIX);
  assert.equal((await manda("manda um pix de 50 pra ana", { resposta: "Fazer o Pix eu não consigo. Quer que eu te lembre?" })).reply, "Fazer o Pix eu não consigo. Quer que eu te lembre?");
});

test("o que não é um pedido ao app segue como era", () => {
  for (const t of ["fiz um pix de 50 pra ana e gastei 20 no uber", "gastei 20 no uber e paguei 50 no pix", "me lembra amanhã, faz um pix de 50 pra ana", "recebi 300 do João, ele transfere 100 pra Ana amanhã", "recebi 100 da ana e o joao manda um pix de 50 amanhã", "vou mandar um pix de 50 pra ana e gastei 20 no uber", "gastei 50 no mercado, metade no pix"]) assert.equal(pedidoNaMensagem(t), null, t);
  assert.equal(pedidoNaMensagem("transfere 100 pra quem recebi 100 ontem")?.resto, "");
});

test("a fila de senhas: nenhuma vira valor, nem fica guardada, nem vai para o cérebro", async () => {
  for (const [t, gastos] of [
    ["senhas: 4821, 5932 e 7788", []], ["gastei 50 no mercado, senhas 4821, 5932", [["Mercado", 50]]], ["mercado 50, senhas: 4821, 5932 e 7788", [["Mercado", 50]]],
    ["PIN 4821, 5932", []], ["códigos: 4821, 5932", []], ["tokens 4821 e 5932", []], ["senha 1: 4821, senha 2: 5932", []], ["senha do banco 4821, do cartão 5932", []],
    ["senhas: netflix 4821, spotify 5932", []], ["senhas:\nbanco 4821\ncartão 5932", []], ["4821 e 5932 são as senhas", []], ["troquei a senha, 4821", []], ["pin 48 21", []], ["minha senha tem 6 números, mercado 50", [["Mercado", 50]]], ["senhas 4821, 5932, 150 no mercado", [["Mercado", 150]]],
  ] as [string, unknown[]][]) for (const claude of [null, { acoes: gastos.map(([nome, v]: any) => gasto(v, nome)), resposta: "Tudo certo." }]) {
    const r = await manda(t, claude);
    assert.deepEqual(r.gastos, gastos, `${t}: ${r.reply}`);
    for (const x of ["4821", "5932", "7788", "48 21"]) for (const [onde, y] of Object.entries({ resposta: r.reply + r.zap, guardado: r.doc, cerebro: r.saiu })) assert.ok(!y.includes(x) && !y.includes(`${x[0]}.${x.slice(1)}`), `${t}: ${x} em ${onde}`);
  }
});

test("perto da senha, o que ela gastou continua valendo", async () => {
  for (const [t, nome, v] of [["esqueci a senha, mercado 250", "Mercado", 250], ["perdi a senha. chaveiro 150", "Chaveiro", 150], ["esqueci a senha do banco e gastei 120 no mercado", "Mercado", 120], ["esqueci as senhas, mercado 250", "Mercado", 250], ["mercado 250, esqueci a senha", "Mercado", 250], ["paguei 30 na senha do estacionamento", "Senha do estacionamento", 30], ["senha 4821, mercado 250", "Mercado", 250]] as [string, string, number][])
    for (const claude of [null, { acoes: [gasto(v, nome)] }]) assert.deepEqual((await manda(t, claude)).gastos, [[nome, v]], t);
  // e quem lê vê os valores, sem ver a senha
  for (const t of ["esqueci a senha, mercado 250", "paguei 30 na senha do estacionamento", "comprei 2 códigos de barras 150 e 90"]) assert.equal(semSegredos(t), t);
  assert.equal(semSegredos("senha 4821, 1200 de luz e 150 no mercado"), "senha (senha escondida), 1200 de luz e 150 no mercado");
  assert.equal(semSenha("esqueci a senha, mercado 250"), "mercado 250");
});
