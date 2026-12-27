// O previsto no cartão, depois da releitura (revisor 7c, 27/12): os 7 primeiros testes são dele, e os outros são os casos
// parecidos e a pergunta "Foi dia 25 ou hoje?". Dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "previsto-falhas-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

type D = any;
const HOJE = "2026-12-12", SEXTA = "2026-12-18";
const TENIS = "sexta vou gastar 200 no cartão com o tênis";
const liso = (t: unknown) => String(t ?? "").replace(/\u00a0/g, " ");
const CONTAS = [["Aluguel", 1300, 10], ["Internet", 100, 15], ["Luz", 180, 20], ["Academia", 90, 18], ["Netflix", 45, 22]] as const;
/** Fecha 26 e vence 3: a compra de 18/12 cai na fatura de janeiro. */
const NUBANK = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
/** Fecha 20 e vence 28: a de 18/12 cai na de dezembro. */
const DESTE_MES = { ...NUBANK, fechamento: 20, vencimento: 28 };

/** 4.000 no dia 5, contas de 1.715 e 30% para guardar: 1.085 livres em cada mês. */
async function conta(cartao: D = NUBANK, muda: (d: D) => void = () => {}): Promise<void> {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await mutate((d: D) => {
    for (const k of ["bills", "incomes", "months", "recurring", "recurringPaid", "fontes", "conversa", "metas", "regrasCategoria", "sent"]) d[k] = [];
    for (const k of ["ultimaCompra", "esperando", "consultaPendente", "esperas", "perguntaCartao", "listaPendente", "faturasInformadas", "faturasPagas", "faturasParciais", "semIniciativa"]) delete d[k];
    d.faturasPagas = {};
    d.dicas = { vistas: [], desligadas: true };
    d.zapVideo = "x";
    d.comecoFeito = d.settings.comecoEm = "2026-10-01";
    d.settings.metaGuardar = 0.3;
    d.settings.guardarEscolha = "x";
    delete d.settings.cartoes;
    d.settings.cartao = cartao;
    for (const k of ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]) {
      ops.ensureMonth(d, k);
      d.incomes = d.incomes.filter((i: D) => i.month !== k);
      ops.addIncome(d, { month: k, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: k <= "2026-12" ? "Recebido" : "Pendente", valorRecebido: null, obs: null, dia: 5 } as never);
    }
    CONTAS.forEach(([nome, valor, dia], i) => d.recurring.push({ id: 101 + i, conta: nome, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: i }));
    for (const month of ["2026-10", "2026-11"]) CONTAS.forEach((_, i) => d.recurringPaid.push({ recurringId: 101 + i, month, pago: true }));
    d.actions = Array.from({ length: 40 }, (_, i) => ({ id: 5000 + i, source: "whatsapp", summary: `Anotado: gasto ${i}`, undo: null, undone: false, createdAt: "2026-11-01T12:00:00Z" }));
    d.seq = { ...d.seq, income: 500, bill: 5000, recurring: 500, action: 9000 };
    muda(d);
  });
}
const manda = async (t: string, today = HOJE): Promise<string> => liso((await (await import("../src/lib/commands")).runText(t, { source: "whatsapp", today, hora: 12 } as never) as D).reply);
const doc = async () => (await import("../src/lib/store")).readDoc() as Promise<D>;
/** [fatura, livre] de cada mês pedido. */
async function meses(...ks: string[]): Promise<[number, number][]> {
  const { computeAll } = await import("../src/lib/finance") as D;
  const { datasetOf } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const c = computeAll(datasetOf(await doc()), HOJE);
  return ks.map((k) => { const m = c.months.find((x: D) => x.key === k); return [[m.fatura, ...m.faturasExtras].reduce((s: number, f: D) => s + (f?.valor ?? 0), 0), Math.round(livreDoMes(m).livre * 100) / 100]; });
}

/** O app pergunta às 15h deste dia; a resposta vale como se fosse logo depois. */
async function pergunta(hoje: string): Promise<string> {
  const { mutate } = await import("../src/lib/store");
  await mutate((d: D) => { d.conversa = []; });
  const r = await (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje, hora: 15, agora: new Date(`${hoje}T18:00:00Z`) });
  await mutate((d: D) => { if (d.esperando) d.esperando.em = new Date().toISOString(); d.conversa = []; });
  return liso(r?.texto);
}
const gastos = async () => (await doc()).bills.map((b: D) => [b.conta, b.valor, b.pago]);

describe("revisor 7c: o que ainda quebra", () => {
  test("1. \"paguei 35 no mercado\" antes do dia também não substitui os 200 previstos", async () => {
    for (const t of ["paguei 35 no mercado", "paguei mercado 35", "mercado 35 pago"]) {
      await conta();
      await manda("sexta vou gastar 200 no mercado");
      await manda(t, "2026-12-16");
      assert.deepEqual(await meses("2026-12"), [[0, 850]], t);
    }
  });
  test("2. o \"sim\" vale para a compra perguntada, e não para outra de mesmo nome", async () => {
    await conta();
    await manda("dia 22 vou gastar 200 no cartão no mercado");
    await manda("terça vou gastar 250 no cartão no mercado");
    assert.match(await pergunta("2026-12-16"), /R\$ 250,00/);
    await manda("sim", "2026-12-16");
    assert.deepEqual((await gastos()).filter((x: D) => x[2]), [["Mercado", 250, true]]);
  });
  test("2b. nem para a conta fixa de mesmo nome", async () => {
    await conta();
    await manda("terça vou gastar 150 no cartão com a luz");
    await pergunta("2026-12-16");
    assert.match(await manda("sim", "2026-12-16"), /R\$ 150,00/);
  });
  test("3. fatura informada depois do dia do tênis: o \"sim\" não soma de novo", async () => {
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    await manda("próxima fatura do cartao ta 650", "2026-12-22");
    await pergunta("2026-12-23");
    await manda("sim", "2026-12-23");
    assert.deepEqual(await meses("2027-01"), [[650, 435]]);
  });
  test("4. \"era ele\" com o previsto de janeiro: o gasto de 30/12 conta no hoje", async () => {
    await conta();
    await manda("vou gastar 200 com o tênis dia 02/01", "2026-12-28");
    await manda("gastei 200 no tênis", "2026-12-30");
    await manda("era ele", "2026-12-30");
    assert.match(await manda("quanto gastei hoje?", "2026-12-30"), /Saiu \*R\$ 200,00\* de R\$ 542,50: sobram R\$ 342,50/);
  });
  test("5. o de 25/12 contado em 26/12 com \"gastei 200 no tênis\" fica na mesma fatura do \"paguei tênis\"", async () => {
    await conta();
    await manda("dia 25 vou gastar 200 no cartão com o tênis");
    await manda("gastei 200 no tênis", "2026-12-26");
    assert.deepEqual(await meses("2027-01", "2027-02"), [[200, 885], [0, 1085]]);
  });
  test("6. número solto longe do valor não confirma a compra; o que veio junto do \"sim\" não apaga o \"sim\"", async () => {
    await conta();
    await manda(TENIS);
    await pergunta("2026-12-19");
    await manda("35", "2026-12-19");
    assert.deepEqual(await gastos(), [["Tênis", 200, false]]);
    await conta();
    await manda(TENIS);
    await pergunta("2026-12-19");
    await manda("sim, e gastei 20 no mercado", "2026-12-19");
    assert.deepEqual((await gastos())[0], ["Tênis", 200, true]);
  });
});

const DIA_25 = "dia 25 vou gastar 200 no cartão com o tênis", NATAL = "2026-12-26";
/** Janeiro e fevereiro, com o tênis de 200 numa fatura ou na outra. */
const EM_JANEIRO = [[200, 885], [0, 1085]], EM_FEVEREIRO = [[0, 1085], [200, 885]];
const passo = async (t: string, today: string) => { const r = await (await import("../src/lib/commands")).runText(t, { source: "whatsapp", today, hora: 12 } as never) as D; return { reply: liso(r.reply), botoes: r.botoes?.map((b: D) => b.titulo) }; };
/** O que quem conversa devolveria para esta mensagem, sem rede. */
async function comCerebro<R>(acoes: D[], resposta: string, fn: () => Promise<R>): Promise<R> {
  const semRede = globalThis.fetch, saida = { acoes: acoes.map((a) => ({ tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...a })), fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta };
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  let pedidos = 0;
  globalThis.fetch = (async () => ++pedidos && new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify(saida) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
  try { const r = await fn(); assert.ok(pedidos, "a mensagem passou por quem conversa"); return r; } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
}

describe("a compra prevista para antes da virada da fatura, contada depois", () => {
  test("sem dizer o dia, pergunta com os dois botões e não grava nada; a resposta decide a fatura", async () => {
    for (const t of ["paguei tênis", "gastei 200 no tênis", "tênis 200 no cartão", "comprei o tênis por 200"]) for (const [resposta, fica, dia] of [["dia 25", EM_JANEIRO, 25], ["hoje", EM_FEVEREIRO, 26], ["foi dia 25 mesmo", EM_JANEIRO, 25], ["foi hoje", EM_FEVEREIRO, 26], ["ontem", EM_JANEIRO, 25]] as const) {
      await conta();
      await manda(DIA_25);
      const r = await passo(t, NATAL);
      assert.match(r.reply, /^Foi dia 25 ou hoje\?/, t);
      assert.deepEqual(r.botoes, ["Dia 25", "Hoje"], t);
      assert.deepEqual(await gastos(), [["Tênis", 200, false]], t);
      await manda(resposta, NATAL);
      assert.deepEqual((await doc()).bills.map((b: D) => [b.conta, b.valor, b.pago, b.noCartao, b.dia]), [["Tênis", 200, true, true, dia]], `${t} / ${resposta}`);
      assert.deepEqual(await meses("2027-01", "2027-02"), fica, `${t} / ${resposta}`);
    }
  });
  test("o \"sim\" da pergunta do app segue a mesma regra, e o valor dito não se perde", async () => {
    await conta();
    await manda(DIA_25);
    await pergunta(NATAL);
    assert.match(await manda("sim, 230", NATAL), /^Foi dia 25 ou hoje\?/);
    await manda("dia 25", NATAL);
    assert.deepEqual(await meses("2027-01", "2027-02"), [[230, 855], [0, 1085]]);
  });
  test("quando ela diz o dia, ou não foi no cartão, não pergunta", async () => {
    for (const [t, fica] of [["paguei tênis hoje", EM_FEVEREIRO], ["gastei 200 no tênis hoje", EM_FEVEREIRO], ["gastei 200 no tênis ontem", EM_JANEIRO], ["paguei tênis ontem", EM_JANEIRO], ["paguei tênis no pix", [[0, 1085], [0, 1085]]]] as const) {
      await conta();
      await manda(DIA_25);
      assert.doesNotMatch(await manda(t, NATAL), /ou hoje\?/, t);
      assert.deepEqual(await meses("2027-01", "2027-02"), fica, t);
    }
  });
  test("na mesma fatura, vale o dia previsto, sem perguntar", async () => {
    for (const t of ["paguei tênis", "gastei 200 no tênis"]) {
      await conta();
      await manda(TENIS);
      assert.doesNotMatch(await manda(t, "2026-12-20"), /ou hoje\?/, t);
      assert.deepEqual((await doc()).bills.map((b: D) => [b.month, b.dia, b.pago]), [["2026-12", 18, true]], t);
      // e na virada do mês: 31/12 e 1/1 caem na de fevereiro
      await conta();
      await manda("amanhã vou gastar 200 no cartão com o tênis", "2026-12-30");
      assert.doesNotMatch(await manda(t, "2027-01-01"), /ou hoje\?/, t);
      assert.deepEqual((await doc()).bills.map((b: D) => [b.month, b.dia, b.pago]), [["2026-12", 31, true]], t);
    }
  });
  test("com outra coisa na mensagem, a pergunta diz o nome, e a outra coisa entra", async () => {
    await conta();
    await manda(DIA_25);
    const r = await passo("gastei 200 no tênis e 20 no uber", NATAL);
    assert.match(r.reply, /\*Tênis\*: foi dia 25 ou hoje\?[\s\S]*Anotado: \*R\$ 20,00\* · Uber/);
    assert.deepEqual(r.botoes, ["Dia 25", "Hoje"]);
    await manda("dia 25", NATAL);
    assert.deepEqual(await gastos(), [["Tênis", 200, true], ["Uber", 20, true]]);
  });
  test("\"ainda não comprei\" deixa reservado", async () => {
    await conta();
    await manda(DIA_25);
    await manda("paguei tênis", NATAL);
    assert.match(await manda("não comprei ainda", NATAL), /continua reservado/);
    assert.deepEqual(await gastos(), [["Tênis", 200, false]]);
  });
  test("lido por quem conversa, a pergunta é a mesma, sem frase de compra anotada", async () => {
    await conta();
    await manda(DIA_25);
    const r = await comCerebro([{ valor: 200, descricao: "Tênis", data: NATAL }], "Boa, tênis novo na conta!", () => passo("finalmente peguei aquele tênis, saiu 200", NATAL));
    assert.match(r.reply, /^Foi dia 25 ou hoje\?/);
    const h = await comCerebro([{ valor: 200, descricao: "Tênis", data: NATAL }], "", () => passo("hoje finalmente peguei aquele tênis, saiu 200", NATAL));
    assert.doesNotMatch(h.reply, /ou hoje\?/);
    assert.deepEqual(await meses("2027-01", "2027-02"), EM_FEVEREIRO);
  });
});

describe("a resposta da compra segue a compra perguntada", () => {
  const DOIS = async () => {
    await conta();
    await manda("dia 22 vou gastar 200 no cartão no mercado");
    await manda("terça vou gastar 250 no cartão no mercado");
    assert.match(await pergunta("2026-12-16"), /R\$ 250,00/);
  };
  test("no botão, com outro valor, no \"não\" e lida por quem conversa", async () => {
    for (const [t, fica] of [["paguei mercado", [["Mercado", 200, false], ["Mercado", 250, true]]], ["foi 240", [["Mercado", 200, false], ["Mercado", 240, true]]], ["não", [["Mercado", 200, false]]], ["apaga o gasto mercado", [["Mercado", 200, false]]]] as const) {
      await DOIS();
      await manda(t, "2026-12-16");
      assert.deepEqual(await gastos(), fica, t);
    }
    await DOIS();
    await comCerebro([{ tipo: "pagar_conta", descricao: "Mercado", data: "2026-12-16" }], "", () => manda("fui lá na terça mesmo, deu tudo certo com a compra", "2026-12-16"));
    assert.deepEqual(await gastos(), [["Mercado", 200, false], ["Mercado", 250, true]]);
  });
  test("o botão tocado depois de outra mensagem também", async () => {
    for (const [t, fica] of [["paguei mercado", [["Mercado", 200, false], ["Mercado", 250, true], ["Uber", 20, true]]], ["apaga o gasto mercado", [["Mercado", 200, false], ["Uber", 20, true]]]] as const) {
      const { mutate } = await import("../src/lib/store");
      await conta();
      await manda("dia 22 vou gastar 200 no cartão no mercado");
      await manda("terça vou gastar 250 no cartão no mercado");
      await mutate((d: D) => { d.conversa = []; });
      await (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje: "2026-12-16", hora: 15, agora: new Date("2026-12-16T18:00:00Z") });
      await manda("uber 20", "2026-12-16");
      await manda(t, "2026-12-16");
      assert.deepEqual(await gastos(), fica, t);
    }
  });
  test("o número longe do preço pergunta; a resposta diz de quem ele é", async () => {
    const pede = async () => {
      await conta();
      await manda(TENIS);
      await pergunta("2026-12-19");
      const r = await passo("35", "2026-12-19");
      assert.match(r.reply, /^Esses R\$ 35,00 são do tênis ou de outro gasto\?$/);
      assert.deepEqual(r.botoes, ["Do tênis", "Outro gasto"]);
    };
    for (const t of ["do tênis", "foi o preço dele"]) {
      await pede();
      await manda(t, "2026-12-19");
      assert.deepEqual(await gastos(), [["Tênis", 35, true]], t);
    }
    await pede();
    assert.match(await manda("outro gasto", "2026-12-19"), /o tênis continua reservado\. Com o que foram os R\$ 35,00\?/);
    await manda("padaria 35", "2026-12-19");
    assert.deepEqual(await gastos(), [["Tênis", 200, false], ["Padaria", 35, true]]);
    // parecido com o preço, é ele; e "sim, 35" é ela dizendo
    for (const [t, v] of [["230", 230], ["sim, 35", 35]] as const) {
      await conta();
      await manda(TENIS);
      await pergunta("2026-12-19");
      await manda(t, "2026-12-19");
      assert.deepEqual(await gastos(), [["Tênis", v, true]], t);
    }
  });
  test("o que veio junto entra, e a mesma compra dita de novo não vira duas", async () => {
    for (const [t, fica] of [["sim, e gastei 20 no mercado", [["Tênis", 200, true], ["Mercado", 20, true]]], ["não, e gastei 20 no mercado", [["Mercado", 20, true]]], ["sim, gastei 230 no tênis", [["Tênis", 230, true]]]] as const) {
      await conta();
      await manda(TENIS);
      await pergunta("2026-12-19");
      await manda(t, "2026-12-19");
      assert.deepEqual(await gastos(), fica, t);
    }
  });
});

describe("a fatura informada e o previsto que já tinha passado", () => {
  const informada = async (quando: string) => {
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    await manda("próxima fatura do cartao ta 650", quando);
  };
  test("por qualquer caminho, a fatura continua a do banco, e o desfazer volta tudo", async () => {
    const { pagarPorRef } = await import("../src/lib/contaPorRef");
    for (const como of ["paguei tênis", "gastei 200 no tênis", "aviso"]) {
      await informada("2026-12-20");
      if (como === "aviso") await pagarPorRef(`bill:${(await doc()).bills.find((b: D) => b.conta === "Tênis").id}`, "notificação");
      else await manda(como, "2026-12-21");
      assert.deepEqual(await meses("2027-01"), [[650, 435]], como);
      await manda("desfazer", "2026-12-21");
      assert.deepEqual(await meses("2027-01"), [[850, 235]], como);
    }
  });
  test("informada antes do dia dele, ele soma, e apagar depois só tira a soma", async () => {
    await informada("2026-12-13");
    await manda("paguei tênis", "2026-12-21");
    assert.deepEqual(await meses("2027-01"), [[850, 235]]);
    await manda("apaga o gasto tênis", "2026-12-21");
    assert.deepEqual(await meses("2027-01"), [[650, 435]]);
  });
});

test("na virada, sem cartão: o previsto de 31/12 gasto em 1/1 conta no gasto de hoje", async () => {
  await conta();
  await manda("amanhã vou gastar 200 com o tênis", "2026-12-30");
  await manda("gastei 200 no tênis", "2027-01-01");
  assert.deepEqual(await meses("2026-12", "2027-01"), [[0, 1085], [0, 885]]);
  assert.match(await manda("quanto gastei hoje?", "2027-01-01"), /Saiu \*R\$ 200,00\* de R\$ 35,00/);
});
test("\"paguei 190 no mercado\" antes do dia dos 200: pergunta se era ele, como \"mercado 190\"", async () => {
  await conta();
  await manda("sexta vou gastar 200 no mercado");
  assert.match(await manda("paguei 190 no mercado", "2026-12-16"), /Era o gasto de R\$ 200,00 previsto para 18\/12\?/);
  await manda("era ele", "2026-12-16");
  assert.deepEqual(await meses("2026-12"), [[0, 895]]);
});
