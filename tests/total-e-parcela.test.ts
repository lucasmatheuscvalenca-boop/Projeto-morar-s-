// "Sofá de 1.500 em 5x de 300": o total e a parcela na mesma frase são uma compra só. Se a soma passa do preço, são juros.
// E o que voltou da leitura é conferido com a frase da pessoa. Dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "total-parcela-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
const semRede = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;
globalThis.fetch = semRede;

type D = any;
const HOJE = "2026-12-12";
const liso = (t: unknown) => String(t ?? "").replace(/\u00a0/g, " ");

async function conta(cartao = true): Promise<void> {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await mutate((d: D) => {
    for (const k of ["bills", "incomes", "months", "recurring", "recurringPaid", "fontes", "conversa", "metas", "regrasCategoria", "sent"]) d[k] = [];
    for (const k of ["ultimaCompra", "esperando", "consultaPendente", "esperas", "perguntaCartao", "listaPendente"]) delete d[k];
    d.dicas = { vistas: [], desligadas: true };
    d.zapVideo = "x";
    d.comecoFeito = d.settings.comecoEm = "2026-10-01";
    d.settings.metaGuardar = 0.3;
    d.settings.guardarEscolha = "x";
    delete d.settings.cartoes;
    if (cartao) d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
    else delete d.settings.cartao;
    for (const k of ["2026-11", "2026-12", "2027-01"]) {
      ops.ensureMonth(d, k);
      d.incomes = d.incomes.filter((i: D) => i.month !== k);
      ops.addIncome(d, { month: k, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, dia: 5 } as never);
    }
    d.actions = Array.from({ length: 40 }, (_, i) => ({ id: 5000 + i, source: "whatsapp", summary: `Anotado: gasto ${i}`, undo: null, undone: false, createdAt: "2026-11-01T12:00:00Z" }));
    d.seq = { ...d.seq, income: 500, bill: 5000, recurring: 500, action: 9000 };
  });
}
/** O que ficou gravado: "Sofá 1500 5x cartão" ou "Sofá 5x de 300 todo mês". */
async function grava(texto: string, cartao = true): Promise<{ tem: string[]; diz: string }> {
  await conta(cartao);
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const r = (await runText(texto, { source: "whatsapp", today: HOJE, hora: 12 } as never)) as D;
  const d = (await readDoc()) as D;
  return {
    diz: liso(r.reply),
    tem: [
      ...d.bills.map((b: D) => `${b.conta} ${b.valor}${b.parcelas ? ` ${b.parcelas}x` : ""}${b.noCartao ? " cartão" : ""}`),
      ...d.recurring.map((x: D) => `${x.conta} ${x.parcelas ? `${x.parcelas}x de ` : "todo mês "}${x.valor}`),
    ],
  };
}

describe("sem ninguém para pensar", () => {
  for (const [frase, fica] of [
    ["comprei um sofá de 1.500 em 5x de 300 no cartão", "Sofá 1500 5x cartão"],
    ["comprei uma tv de 2400, 12x de 200", "Tv 2400 12x cartão"],
    ["comprei um sofá em 5x de 300, total 1.500, no cartão", "Sofá 1500 5x cartão"],
    ["paguei 1500 no sofá em 5 parcelas de 300 no cartão", "Sofá 1500 5x cartão"],
    ["comprei um celular de 2 mil em 10x de 200 no nubank", "Celular 2000 10x cartão"],
    ["gastei 199,90 em 3x de 66,63 na farmácia", "Farmácia 199.9 3x cartão"],
    ["tênis 199,90 em 3x de 66,63 no cartão", "Tênis 199.9 3x cartão"],
    // o preço veio redondo: valem as parcelas, e não são juros
    ["geladeira 2.400 em 12x de 199,90 no cartão", "Geladeira 2398.8 12x cartão"],
    ["sofá em 5x de 300 sem juros no cartão", "Sofá 1500 5x cartão"],
    // sem dizer o cartão, como em "sofá em 5x de 300"
    ["sofá em 5x de 300", "Sofá 5x de 300"],
    ["sofá 1500 em 5x de 300", "Sofá 5x de 300"],
    ["sofá 5x de 300, total 1.500", "Sofá 5x de 300"],
    ["sofá 1.500 dividido em 5 de 300", "Sofá 5x de 300"],
    ["sofá mil e quinhentos em cinco vezes de trezentos", "Sofá 5x de 300"],
  ] as const)
    test(`"${frase}": ${fica}`, async () => {
      const r = await grava(frase);
      assert.deepEqual(r.tem, [fica], r.diz);
      assert.doesNotMatch(r.diz, /juros/);
    });

  test("quem não tem cartão: cada parcela no seu mês, com o nome limpo", async () => {
    assert.deepEqual((await grava("comprei uma tv de 2400, 12x de 200", false)).tem, ["Tv 12x de 200"]);
    assert.deepEqual((await grava("gastei 199,90 em 3x de 66,63 na farmácia", false)).tem, ["Farmácia 3x de 66.63"]);
  });

  test("a soma passa do preço: anota as parcelas e diz quanto são os juros", async () => {
    let r = await grava("comprei um sofá de 1.500 em 5x de 350 no cartão");
    assert.deepEqual(r.tem, ["Sofá 1750 5x cartão"], r.diz);
    assert.match(r.diz, /São R\$ 250,00 de juros\./);
    r = await grava("sofá 1500 em 5x de 350");
    assert.deepEqual(r.tem, ["Sofá 5x de 350"], r.diz);
    assert.match(r.diz, /São R\$ 250,00 de juros\./);
    r = await grava("sexta vou comprar um sofá de 1500 no cartão em 5x de 350");
    assert.deepEqual(r.tem, ["Sofá 1750 5x cartão"], r.diz);
    assert.match(r.diz, /São R\$ 250,00 de juros\./);
  });

  test("os números não fecham, ou tem entrada sem dizer como: pergunta, e nada é gravado", async () => {
    for (const t of ["sofá 1500 em 5x de 200", "sofá 5x de 300, total 1.000", "entrada de 500 e 5x de 200", "sofá 5x de 300, entrada de 500", "sofá de 1500 com entrada de 500 e 5x de 200"]) {
      const r = await grava(t);
      assert.deepEqual(r.tem, [], `${t}: ${r.diz}`);
      assert.match(r.diz, /um de cada vez/, t);
    }
  });

  test("a entrada no dia e o resto no cartão são do mesmo sofá", async () => {
    assert.deepEqual((await grava("comprei um sofá com entrada de 500 e 5x de 200 no cartão")).tem, ["Sofá, entrada 500", "Sofá 1000 5x cartão"]);
  });

  test("dinheiro que entra não ganha juros", async () => {
    const { parseMessage } = await import("../src/lib/parser");
    const [i] = parseMessage("recebi 1500 em 5x de 350", HOJE) as D[];
    assert.deepEqual([i.kind, i.valor], ["recebimento", 1500]);
  });

  test("duas compras na mesma mensagem não viram uma", async () => {
    assert.deepEqual((await grava("gastei 500 no mercado, 5x de 300 no sofá")).tem, ["Mercado 500", "Sofá 5x de 300"]);
    assert.deepEqual((await grava("comprei sofá de 1500 em 5x de 300 e tv de 2400 em 12x de 200 no cartão")).tem, ["Sofá 1500 5x cartão", "Tv 2400 12x cartão"]);
  });

  test("a pergunta de compra usa o preço, e não 5 vezes ele", async () => {
    const r = await grava("sofá de 1.500 em 5x de 300, cabe?");
    assert.deepEqual(r.tem, []);
    assert.match(r.diz, /5x de R\$ 300,00/);
    assert.doesNotMatch(r.diz, /7\.500/);
  });
});

describe("a leitura errada é conferida com a frase", () => {
  const acao = (o: Record<string, unknown>) => ({
    tipo: "gasto", valor: null, descricao: "Sofá", data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
    categoria: "Casa", alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
  });
  async function lido(acoes: unknown[], frase: string): Promise<{ tem: string[]; diz: string }> {
    process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    const volta = { acoes, fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
    globalThis.fetch = (async () => new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify(volta) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    try { return await grava(frase); } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
  }
  const COM = "comprei um sofá de 1.500 em 5x de 300 no cartão", SEM = "sofá 1500 em 5x de 300 no carnê da loja";
  test("5 vezes de 1.500, ou só a parcela: volta a ser 1.500 em 5x", async () => {
    for (const valor of [7500, 1500, 300]) assert.deepEqual((await lido([acao({ valor, no_cartao: true, parcelas: 5 })], COM)).tem, ["Sofá 1500 5x cartão"], String(valor));
    assert.deepEqual((await lido([acao({ tipo: "conta_fixa", valor: 1500, parcelas: 5 })], SEM)).tem, ["Sofá 5x de 300"]);
  });
  test("o total e a parcela como duas compras: fica uma", async () => {
    assert.deepEqual((await lido([acao({ valor: 1500, no_cartao: true, parcelas: 5 }), acao({ valor: 300, no_cartao: true })], COM)).tem, ["Sofá 1500 5x cartão"]);
  });
  test("com juros, valem as parcelas", async () => {
    const r = await lido([acao({ valor: 1500, no_cartao: true, parcelas: 5 })], "comprei um sofá de 1.500 em 5x de 350 no cartão");
    assert.deepEqual(r.tem, ["Sofá 1750 5x cartão"], r.diz);
    assert.match(r.diz, /São R\$ 250,00 de juros\./);
  });
  test("a leitura certa não muda", async () => {
    assert.deepEqual((await lido([acao({ valor: 1500, no_cartao: true, parcelas: 5 }), acao({ valor: 40, descricao: "Mercado" })], `${COM} e gastei 40 no mercado`)).tem, ["Sofá 1500 5x cartão", "Mercado 40"]);
  });
});
