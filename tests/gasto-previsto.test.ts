// "Quarta vou gastar 200 no mercado": vira um gasto previsto para quarta (conta a pagar no dia, já separada do livre),
// e não um gasto de hoje. No dia, "gastei 230 no mercado" ou "paguei mercado" marca o previsto como feito, sem contar
// duas vezes e sem comer o valor do dia. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "previsto-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;
delete process.env.ANTHROPIC_API_KEY;

const SEXTA = "2026-12-04";
const QUARTA = "2026-12-09";
let n = 0;

async function comPessoa<R>(fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `previsto${n}`, `senha-previsto-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      d.incomes = [
        { id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 },
      ] as never;
    });
    return fn();
  });
}

async function estado(dia: string) {
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { hojeDoMes, livreDoMes } = await import("../src/lib/diaADia");
  const doc = await readDoc();
  const c = computeAll(datasetOf(doc), dia);
  const m = c.months.find((x) => x.key === dia.slice(0, 7))!;
  return { doc, hoje: hojeDoMes(m, dia), livre: livreDoMes(m).livre };
}

const perto = (a: number, b: number, msg?: string) => assert.ok(Math.abs(a - b) < 0.011, `${msg ?? ""} ${a} ≠ ${b}`);

test("o leitor entende o gasto que ainda vai acontecer (e não confunde com o que já aconteceu)", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const casos: [string, { valor: number; data: string | null; descricao: string }[]][] = [
    ["quarta vou gastar 200 no mercado", [{ valor: 200, data: QUARTA, descricao: "Mercado" }]],
    ["Quarta-feira eu vou gastar 150 com cabelo", [{ valor: 150, data: QUARTA, descricao: "Cabelo" }]],
    ["quarta feira vou gastar 80 na feira", [{ valor: 80, data: QUARTA, descricao: "Feira" }]],
    ["na quarta vou pagar 120 de cabeleireiro", [{ valor: 120, data: QUARTA, descricao: "Cabeleireiro" }]],
    ["sábado vou comprar um tênis de 400", [{ valor: 400, data: "2026-12-05", descricao: "Tênis" }]],
    ["amanhã vou gastar 50 de uber", [{ valor: 50, data: "2026-12-05", descricao: "Uber" }]],
    ["dia 10 vou gastar 300 com presente", [{ valor: 300, data: "2026-12-10", descricao: "Presente" }]],
    ["dia 15/12 vou gastar R$ 1.200,50 com passagem", [{ valor: 1200.5, data: "2026-12-15", descricao: "Passagem" }]],
    ["agenda um gasto de 200 no mercado pra quarta", [{ valor: 200, data: QUARTA, descricao: "Mercado" }]],
    ["mercado 200 pra quarta", [{ valor: 200, data: QUARTA, descricao: "Mercado" }]],
    ["vou ter um gasto de 250 com a oficina na terça", [{ valor: 250, data: "2026-12-08", descricao: "Oficina" }]],
    ["hoje à noite vou gastar 100 no bar", [{ valor: 100, data: SEXTA, descricao: "Bar" }]],
    ["quarta vou gastar 200 no mercado e sexta 100 na farmácia", [{ valor: 200, data: QUARTA, descricao: "Mercado" }, { valor: 100, data: "2026-12-11", descricao: "Farmácia" }]],
    ["vou gastar 200 no mercado e 100 na farmácia na quarta", [{ valor: 200, data: QUARTA, descricao: "Mercado" }, { valor: 100, data: QUARTA, descricao: "Farmácia" }]],
    ["vou gastar 200 no mercado", [{ valor: 200, data: null, descricao: "Mercado" }]],
  ];
  for (const [frase, esperado] of casos) {
    const r = parseMessage(frase, SEXTA);
    assert.deepEqual(r, esperado.map((e) => ({ kind: "gastoPrevisto", ...e })), frase);
  }
  // o que já aconteceu, pergunta e cadastro seguem como eram
  assert.equal(parseMessage("gastei 200 no mercado", SEXTA)[0].kind, "gasto");
  assert.equal(parseMessage("uber 25", SEXTA)[0].kind, "gasto");
  assert.equal(parseMessage("posso gastar 200 na quarta?", SEXTA)[0].kind, "possoGastar");
  assert.equal(parseMessage("quero comprar um celular de 2000", SEXTA)[0].kind, "possoGastar");
  assert.equal(parseMessage("me lembra de pagar o IPVA dia 20, 1.340", SEXTA)[0].kind, "contaAvulsa");
  assert.equal(parseMessage("toda segunda tem 89,90 da academia", SEXTA)[0].kind, "contaFixa");
  // "vou pagar a luz amanhã" ainda não pagou: vira lembrete, não marca a luz como paga hoje
  assert.deepEqual(parseMessage("vou pagar a luz amanhã", SEXTA), [{ kind: "compromisso", tipo: "lembrete", titulo: "Pagar a luz", data: "2026-12-05", hora: null }]);
  // a agenda com "dia 15/12" continua lendo o dia certo
  assert.deepEqual(parseMessage("marca consulta no dentista dia 15/12 às 14h", SEXTA), [{ kind: "compromisso", tipo: "compromisso", titulo: "Consulta no dentista", data: "2026-12-15", hora: "14:00" }]);
});

test("'quarta vou gastar 200 no mercado' anota um previsto para quarta: sai do livre já, não é gasto de hoje", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(async () => {
    const antes = await estado(SEXTA);
    const r = await runText("quarta vou gastar 200 no mercado", { source: "whatsapp", today: SEXTA, hora: 15 });
    assert.ok(r.changed, r.reply);
    assert.match(r.reply, /previsto/i, r.reply);
    assert.match(r.reply, /quarta \(09\/12\)/, r.reply);
    assert.match(r.reply, /Não conta como gasto de hoje/, r.reply);
    const depois = await estado(SEXTA);
    const bill = depois.doc.bills.find((b) => b.conta === "Mercado")!;
    assert.ok(bill, "ficou anotado");
    assert.equal(bill.pago, false, "ainda não foi gasto");
    assert.equal(bill.month, "2026-12");
    assert.equal(bill.dia, 9);
    assert.equal(bill.previsto, true);
    assert.equal(bill.valor, 200);
    assert.equal(depois.hoje.gasto, 0, "não entra no gasto de hoje");
    assert.equal(depois.hoje.itens.length, 0);
    perto(depois.livre, antes.livre - 200, "o livre do mês já separa os 200");
    // na quarta, o aviso fala de gasto previsto
    const { contasAbertasDoMes } = await import("../src/lib/contasAbertas");
    const { computeAll } = await import("../src/lib/finance");
    const { datasetOf } = await import("../src/lib/repo");
    const m = computeAll(datasetOf(depois.doc), QUARTA).months.find((x) => x.key === "2026-12")!;
    const aberta = contasAbertasDoMes(m).find((a) => a.nome === "Mercado")!;
    assert.equal(aberta.data, QUARTA);
    assert.equal(aberta.previsto, true);
  });
});

test("no dia, 'gastei 230 no mercado' vira o previsto (não conta duas vezes) e não come o valor do dia", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(async () => {
    await runText("quarta vou gastar 200 no mercado", { source: "whatsapp", today: SEXTA, hora: 15 });
    const manha = await estado(QUARTA);
    const r = await runText("gastei 230 no mercado", { source: "whatsapp", today: QUARTA, hora: 14 });
    assert.ok(r.changed, r.reply);
    assert.match(r.reply, /Era o gasto previsto/, r.reply);
    const tarde = await estado(QUARTA);
    const mercados = tarde.doc.bills.filter((b) => b.conta === "Mercado");
    assert.equal(mercados.length, 1, "não criou outro gasto");
    assert.equal(mercados[0].pago, true);
    assert.equal(mercados[0].valor, 230);
    assert.equal(mercados[0].dia, 9);
    perto(tarde.livre, manha.livre - 30, "só a diferença saiu do livre");
    perto(tarde.hoje.gasto, 30, "do previsto, só os 30 a mais contam no gasto de hoje");
    perto(tarde.hoje.previsto, 200);
    perto(tarde.hoje.limite, manha.hoje.limite, "o limite de hoje não muda");
    assert.match(r.reply, /R\$\s?30,00 a mais contam no gasto de hoje/, r.reply);
    const q = await runText("quanto gastei hoje?", { source: "whatsapp", today: QUARTA });
    assert.match(q.reply, /Mercado: R\$\s?230,00 \(previsto\)/, q.reply);
    assert.match(q.reply, /já estavam previstos/, q.reply);
    // um gasto de outra coisa no mesmo dia segue normal
    await runText("uber 20", { source: "whatsapp", today: QUARTA, hora: 15 });
    const fim = await estado(QUARTA);
    perto(fim.hoje.gasto, 50);
    perto(fim.hoje.limite, manha.hoje.limite);
  });
});

test("previsto que saiu mais barato: o que sobrou volta para o livre e o limite de hoje não pula", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(async () => {
    await runText("quarta vou gastar 200 no mercado", { source: "whatsapp", today: SEXTA, hora: 15 });
    const manha = await estado(QUARTA);
    const r = await runText("paguei mercado 170", { source: "whatsapp", today: QUARTA, hora: 14 });
    assert.ok(r.changed, r.reply);
    const tarde = await estado(QUARTA);
    perto(tarde.livre, manha.livre + 30, "os 30 que sobraram voltam");
    assert.equal(tarde.hoje.gasto, 0);
    perto(tarde.hoje.previsto, 170);
    perto(tarde.hoje.limite, manha.hoje.limite, "o limite de hoje fica parado");
    // amanhã o que sobrou entra na conta do dia
    const quinta = await estado("2026-12-10");
    perto(quinta.hoje.limite, tarde.livre / 22);
  });
});

test("'paguei mercado' antes do dia marca o previsto como feito no dia em que saiu", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(async () => {
    await runText("quarta vou gastar 200 no mercado", { source: "whatsapp", today: SEXTA, hora: 15 });
    const segunda = "2026-12-07";
    const antes = await estado(segunda);
    const r = await runText("paguei mercado", { source: "whatsapp", today: segunda, hora: 10 });
    assert.ok(r.changed, r.reply);
    const depois = await estado(segunda);
    const bill = depois.doc.bills.find((b) => b.conta === "Mercado")!;
    assert.equal(bill.pago, true);
    assert.equal(bill.dia, 7, "fica no dia em que saiu de verdade");
    assert.equal(depois.hoje.gasto, 0);
    perto(depois.hoje.limite, antes.hoje.limite);
    perto(depois.livre, antes.livre);
  });
});

test("vários previstos de uma vez, e sem dia pergunta quando (sem anotar nada)", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(async () => {
    const r = await runText("quarta vou gastar 200 no mercado e sexta 100 na farmácia", { source: "app", today: SEXTA, hora: 15 });
    assert.ok(r.changed, r.reply);
    const { doc } = await estado(SEXTA);
    const prev = doc.bills.filter((b) => b.previsto).map((b) => `${b.conta} ${b.valor} ${b.dia} ${b.pago}`).sort();
    assert.deepEqual(prev, ["Farmácia 100 11 false", "Mercado 200 9 false"]);

    const s = await runText("vou gastar 80 no salão", { source: "whatsapp", today: SEXTA, hora: 15 });
    assert.equal(s.changed, false);
    assert.match(s.reply, /Para quando é \*Salão\*/, s.reply);
    assert.match(s.reply, /\*salão 80 pra quarta\*/, s.reply);
    // o exemplo da resposta funciona
    const { parseMessage } = await import("../src/lib/parser");
    assert.deepEqual(parseMessage("salão 80 pra quarta", SEXTA), [{ kind: "gastoPrevisto", valor: 80, data: QUARTA, descricao: "Salão" }]);
    const { doc: d2 } = await estado(SEXTA);
    assert.equal(d2.bills.filter((b) => b.conta === "Salão").length, 0);
  });
});

test("previsto que vira o mês: entra no livre de janeiro", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(async () => {
    const r = await runText("dia 2 de janeiro vou gastar 150 com presente", { source: "whatsapp", today: "2026-12-29", hora: 15 });
    assert.ok(r.changed, r.reply);
    assert.match(r.reply, /livre de janeiro/, r.reply);
    const { doc } = await estado("2026-12-29");
    const b = doc.bills.find((x) => x.conta === "Presente")!;
    assert.equal(b.month, "2027-01");
    assert.equal(b.dia, 2);
  });
});

test("o Claude também anota o gasto previsto (e manda o dia da semana de hoje)", async () => {
  const { aiParse } = await import("../src/lib/ai");
  const original = globalThis.fetch;
  let pedido = "";
  const acao = (o: Record<string, unknown>) => ({
    tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
    categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
  });
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    pedido = String(init?.body ?? "");
    const acoes = [
      acao({ tipo: "gasto_previsto", valor: 200, descricao: "Mercado", data: QUARTA }),
      acao({ tipo: "gasto_previsto", valor: 50, descricao: "Pão", data: "2026-12-01" }),
      acao({ tipo: "gasto_previsto", valor: 80, descricao: "Salão", data: null }),
    ];
    return new Response(JSON.stringify({
      id: "msg_teste", type: "message", role: "assistant", model: "claude-haiku-4-5",
      content: [{ type: "text", text: JSON.stringify({ acoes, fontes: [], separa: { dividiu: false, grupos: [], ganhos: [] }, sobre: [], comando: "", retorno: { data: "", pergunta: "" }, resposta: "" }) }],
      stop_reason: "end_turn", stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const r = await aiParse("texto qualquer", { today: SEXTA, contasEmAberto: [], ganhos: [] }, { apiKey: "chave-de-teste", model: "claude-haiku-4-5" });
    assert.deepEqual(r.intents, [
      { kind: "gastoPrevisto", valor: 200, descricao: "Mercado", data: QUARTA },
      // dia que já passou: é gasto feito
      { kind: "gasto", valor: 50, descricao: "Pão", data: "2026-12-01", noCartao: false },
      { kind: "gastoPrevisto", valor: 80, descricao: "Salão", data: null },
    ]);
    assert.match(pedido, /Hoje é 2026-12-04, sexta-feira/);
    assert.match(pedido, /gasto_previsto/);
  } finally {
    globalThis.fetch = original;
  }
});
