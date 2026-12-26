// A pergunta livre: o leitor entende, o app faz a conta, e o Claude só traduz as que sobram (com limite por mês).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pergunta-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-12";
const limpa = (s: string) => s.replace(/\u00a0/g, " ");

let montado = false;
async function contaDeMentira() {
  const store = await import("../src/lib/store");
  if (montado) return store;
  montado = true;
  await store.mutate((d) => {
    d.months = ["2026-09", "2026-10", "2026-11", "2026-12"].map((key, i) => ({ key, guardado: [null, 200, 300, 100][i] }) as never);
    let id = 1;
    const gasto = (dia: string, conta: string, valor: number, extra: object = {}) =>
      d.bills.push({ id: id++, month: dia.slice(0, 7), conta, tipo: "Variável", dia: Number(dia.slice(8)), valor, pago: true, noCartao: false, origem: "app", createdAt: `${dia}T15:00:00Z`, ...extra } as never);
    gasto("2026-09-10", "Uber", 15);
    gasto("2026-10-03", "Uber", 20);
    gasto("2026-10-17", "Uber", 30);
    gasto("2026-10-20", "iFood", 100);
    gasto("2026-11-05", "Uber", 40);
    gasto("2026-11-07", "Supermercado Bom Preço", 250);
    gasto("2026-11-14", "iFood", 60, { forma: "pix" });
    gasto("2026-11-20", "Farmácia Vida", 45);
    gasto("2026-12-05", "iFood", 80);
    gasto("2026-12-08", "Uber", 25);
    gasto("2026-12-10", "Mercado", 120, { forma: "pix" });
    gasto("2026-12-28", "Presente", 90, { pago: false });
    d.recurring.push({ id: 1, conta: "Academia", valor: 100, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 5, ordem: 1 } as never);
    d.recurringPaid.push({ recurringId: 1, month: "2026-10", pago: true, updatedAt: "" } as never, { recurringId: 1, month: "2026-11", pago: true, updatedAt: "" } as never);
    const ganho = (month: string, descricao: string, valor: number, dia: number, extra: object = {}) =>
      d.incomes.push({ id: id++, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: valor, obs: null, auto: false, ordem: 1, dia, ...extra } as never);
    ganho("2026-10", "Salário", 3000, 5);
    ganho("2026-11", "Salário", 3000, 5);
    ganho("2026-11", "Ana", 200, 18);
    ganho("2026-12", "Salário", 3200, 5);
    ganho("2026-12", "Bônus", 500, 20, { status: "Pendente", valorRecebido: null });
  });
  return store;
}

async function pergunta(q: string): Promise<string> {
  await contaDeMentira();
  const { runText } = await import("../src/lib/commands");
  const antes = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("não era para chamar o Claude");
  }) as never;
  try {
    const r = await runText(q, { source: "app", today: HOJE });
    assert.equal(r.claude, false, `${q}: respondida sem o Claude`);
    assert.equal(r.changed, false, `${q}: pergunta não muda nada`);
    return limpa(r.reply);
  } finally {
    globalThis.fetch = antes;
  }
}

test("a conta do período inteiro, mês a mês, com a média dos meses fechados", async () => {
  const r = await pergunta("Quanto eu gastei com Uber desde outubro?");
  assert.match(r, /\*Gastos com Uber desde outubro: R\$ 115,00\* em 4 lançamentos\./);
  assert.match(r, /out ▓+░* R\$ 50,00\nnov ▓+░* R\$ 40,00\ndez ▓+░* R\$ 25,00/);
  assert.match(r, /média é R\$ 45,00 por mês/);
});

test("sem um nome: gastos do dia a dia, e as contas fixas à parte", async () => {
  const r = await pergunta("quanto gastei de outubro a novembro?");
  assert.match(r, /\*Gastos de outubro a novembro: R\$ 545,00\*/);
  assert.match(r, /contas fixas do mesmo período somam mais R\$ 200,00/);
});

test("um pedaço do mês: os números da pergunta são datas, não gastos", async () => {
  const store = await contaDeMentira();
  const n = (await store.readDoc()).bills.length;
  const r = await pergunta("quanto gastei entre 5 e 14 de novembro?");
  assert.match(r, /\*Gastos de 05\/11 a 14\/11: R\$ 350,00\* em 3 lançamentos/);
  assert.equal((await store.readDoc()).bills.length, n, "nada foi lançado");
});

test("quantas vezes, última vez, médias e dia da semana", async () => {
  assert.match(await pergunta("quantas vezes pedi iFood desde outubro?"), /\*3 vezes com iFood desde outubro\*: R\$ 240,00 no total, R\$ 80,00 por vez/);
  assert.match(await pergunta("qual foi a última vez que usei Uber?"), /\*A última vez com Uber foi terça, 08\/12\*: R\$ 25,00\.\nFaz 4 dias\.\nAntes: 05\/11/);
  assert.match(await pergunta("quando paguei a academia?"), /última vez com Academia foi quinta, 05\/11/);
  assert.match(await pergunta("quanto gasto em média com Uber?"), /Em média, você gastou R\$ 35,00 por mês com Uber\* \(setembro a novembro\)/);
  assert.match(await pergunta("em que dia da semana eu gasto mais?"), /Você gasta mais no sábado/);
});

test("comparar, maiores, meses e cortar", async () => {
  assert.match(await pergunta("gastei mais com uber em outubro ou novembro?"), /\*Você gastou mais com Uber em outubro\*: R\$ 50,00, contra R\$ 40,00 em novembro \(25% a mais\)/);
  assert.match(await pergunta("eu gastei mais com uber ou ifood esse ano?"), /\*Você gastou mais com iFood neste ano\*: R\$ 240,00, contra R\$ 130,00 com Uber/);
  assert.match(await pergunta("qual o maior gasto do ano?"), /Supermercado Bom Preço · \*R\$ 250,00\* · 07\/11/);
  assert.match(await pergunta("em qual mês gastei mais com ifood?"), /foi outubro\*: R\$ 100,00/);
  // média de setembro (0), outubro (100) e novembro (60): 53,33
  const r = await pergunta("se eu cortar metade do iFood, quanto economizo?");
  assert.match(r, /Cortando pela metade o que vai em iFood, ficam R\$ 26,67 por mês com você/);
  assert.match(r, /Em um ano, são \*R\$ 320,04\*/);
});

test("ganhos: só o que caiu; guardado; quem pagou", async () => {
  assert.match(await pergunta("quanto recebi esse ano?"), /\*Você recebeu neste ano: R\$ 9\.400,00\*/);
  assert.match(await pergunta("quanto recebi da Ana desde outubro?"), /\*Você recebeu de Ana desde outubro: R\$ 200,00\*/);
  assert.match(await pergunta("quanto guardei esse ano?"), /Você guardou R\$ 600,00 neste ano/);
  assert.match(await pergunta("quem me pagou em novembro?"), /Quem mais te pagou em novembro\*\n1\. Salário/);
});

test("forma de pagar, sem uma coisa, fim de semana e o que não existe", async () => {
  assert.match(await pergunta("quanto gastei no pix desde outubro?"), /\*Gastos no Pix desde outubro: R\$ 180,00\*/);
  assert.match(await pergunta("quanto gastei com mercado sem contar o bom preço esse ano?"), /\*Gastos com Mercado, sem Bom Preço neste ano: R\$ 120,00\*/);
  assert.match(await pergunta("quanto gastei nos fins de semana desde novembro?"), /nos fins de semana desde novembro: R\$ 390,00\*/);
  assert.match(await pergunta("quanto gastei com pet shop esse ano?"), /Não achei nenhum gasto com Pet shop neste ano/);
  assert.match(await pergunta("quanto gastei com farmácia esse mês sem contar o mercado?"), /Nada com/);
});

test("de antes das anotações: diz de quando em diante contou", async () => {
  assert.match(await pergunta("quanto gastei com uber desde janeiro?"), /anotações aqui começam em setembro/);
});

test("as perguntas de sempre continuam iguais", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const kind = (t: string) => parseMessage(t, HOJE)[0].kind;
  assert.equal(kind("quanto gastei com mercado?"), "consulta");
  assert.equal(kind("quanto gastei com uber essa semana?"), "consulta");
  assert.equal(kind("quanto gastei com mercado nos últimos 3 meses?"), "pergunta");
  assert.equal(kind("quais os meus 3 maiores gastos?"), "pergunta");
  assert.equal(kind("compara com o mês passado"), "pergunta");
  assert.equal(kind("gastei 50 no mercado"), "gasto");
  assert.equal(kind("recebi 900 da Ana"), "recebimento");
  assert.equal(kind("paguei a luz"), "pagar");
  assert.equal(kind("quando vence a luz?"), "contaStatus");
  assert.equal(kind("posso gastar 200 num jantar?"), "possoGastar");
});

test("o Claude traduz a que sobrou, a conta é do app, e o limite do mês vale para quem não cuida do app", async () => {
  const store = await contaDeMentira();
  const { runText } = await import("../src/lib/commands");
  const { FORMATOS } = await import("../src/lib/ai");
  const { PERGUNTAS_POR_MES } = await import("../src/lib/perguntaLivre");
  assert.ok(Object.keys(FORMATOS.Pergunta.shape).length <= 16);
  const pedidos: string[] = [];
  const antes = globalThis.fetch;
  const responde = (o: object) => {
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
      // quem conversa lê primeiro; aqui ele falha, para ver a tradução da pergunta
      if (/"acoes"/.test(String(init?.body ?? ""))) return new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } });
      pedidos.push(String(init?.body ?? ""));
      const vazio = { entendi: true, fonte: "gastos", medida: "total", com: "", com_b: "", sem: "", de: "", ate: "", periodo: "", de_b: "", ate_b: "", periodo_b: "", media_por: "mes", quantos: 0, corte_por_cento: 0, fim_de_semana: false };
      return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: JSON.stringify({ ...vazio, ...o }) }], usage: { input_tokens: 900, output_tokens: 100 } }), { status: 200, headers: { "content-type": "application/json" } });
    }) as never;
  };
  try {
    responde({ com: "ifood", de: "2026-11-01", ate: "2026-11-15", periodo: "na primeira quinzena de novembro" });
    const r = await runText("quanto gastei com ifood na primeira quinzena de novembro?", { source: "app", today: HOJE });
    assert.equal(r.claude, true);
    assert.match(limpa(r.reply), /Gastos com iFood na primeira quinzena de novembro: R\$ 60,00/);
    assert.doesNotMatch(pedidos[0], /Bom Preço|3000|R\$ ?60/, "os lançamentos não vão para o Claude");
    assert.equal((await store.readDoc()).perguntasLivres?.n, 1);
    // data inventada: não responde número nenhum e não lança nada
    responde({ de: "2026-02-31", ate: "2026-03-01", periodo: "x" });
    const ruim = await runText("quanto gastei 3 dias antes do feriado?", { source: "app", today: HOJE });
    assert.equal(ruim.changed, false);
    assert.doesNotMatch(limpa(ruim.reply), /R\$/);
    // o limite do mês vale para quem não cuida do app; as que o app entende sozinho seguem
    const { criarUsuario } = await import("../src/lib/usuarios");
    const bruno = (await criarUsuario("Bruno Teste", "brunoteste", "senha-do-bruno-1")).usuario!;
    await store.comUsuario(bruno.id, async () => {
      await store.mutate((d) => {
        d.bills.push({ id: 1, month: "2026-12", conta: "Uber", tipo: "Variável", dia: 3, valor: 18, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-03T15:00:00Z" } as never);
        d.perguntasLivres = { mes: "2026-12", n: PERGUNTAS_POR_MES };
      });
      const n = pedidos.length;
      const cheio = await runText("quanto gastei com uber na primeira quinzena?", { source: "app", today: HOJE });
      assert.equal(pedidos.length, n, "passou do limite: o Claude não é chamado");
      assert.match(cheio.reply, /Elas voltam em .*1/);
      assert.match(limpa((await runText("quantas vezes usei uber esse mês?", { source: "app", today: HOJE })).reply), /1 vez com Uber neste mês/);
      // no mês seguinte recomeça
      responde({ com: "uber", de: "2027-01-01", ate: "2027-01-15", periodo: "na primeira quinzena" });
      await runText("quanto gastei com uber na primeira quinzena?", { source: "app", today: "2027-01-20" });
      assert.deepEqual((await store.readDoc()).perguntasLivres, { mes: "2027-01", n: 1 });
    });
  } finally {
    globalThis.fetch = antes;
  }
});
