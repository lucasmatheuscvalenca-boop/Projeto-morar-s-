// "fatura de janeiro 1800" em dezembro, com a fatura de dezembro já paga: o valor vai para a fatura de janeiro, não vira
// gasto de dezembro (era o defeito: o app punha como se a fatura de janeiro fosse paga em dezembro). Dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fatura-mes-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
// nada sai para a rede
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const HOJE = "2026-12-09";

let n = 0;
async function comPessoa<R>(prep: (d: any) => void, fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `pessoa${n}`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      d.incomes = [inc(1, "2026-12", 5000, "Recebido"), inc(2, "2027-01", 5000, "Pendente"), inc(3, "2027-02", 5000, "Pendente")];
      d.seq.income = 3;
      prep(d);
    });
    return fn();
  });
}

const inc = (id: number, month: string, valor: number, status: string) => ({
  id, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: id,
});
const bill = (id: number, data: string, conta: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month: data.slice(0, 7), conta, tipo: "Variável", dia: Number(data.slice(8, 10)), valor, pago: true, noCartao: false, origem: "app", createdAt: `${data}T12:00:00.000Z`, ...extra,
});

/** Os meses calculados de agora, e o hoje de dezembro. */
async function meses() {
  const { readDoc } = await import("../src/lib/store");
  const { datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { livreDoMes, hojeDoMes } = await import("../src/lib/diaADia");
  const doc = await readDoc();
  const c = computeAll(datasetOf(doc), HOJE);
  const m = (k: string) => c.months.find((v) => v.key === k)!;
  return { doc, m, livre: (k: string) => livreDoMes(m(k)).livre, hoje: () => hojeDoMes(m("2026-12"), HOJE) };
}

async function manda(texto: string) {
  const { runText } = await import("../src/lib/commands");
  return runText(texto, { source: "app", today: HOJE });
}

const cartao = (d: any, extra: Record<string, unknown> = {}) => {
  d.settings.cartao = { fechamento: 1, vencimento: 8, limite: null, desde: "2026-11-01", ...extra };
  d.faturasPagas = { "2026-12": true };
};

describe("o leitor entende a fatura de um mês", () => {
  test("o mês dito, o mês que vem e a próxima; o mês não vira nome de cartão", async () => {
    const { parseMessage } = await import("../src/lib/parser");
    const p = (t: string) => parseMessage(t, HOJE);
    for (const t of ["fatura de janeiro 1800", "a fatura de janeiro vai ser 1.800", "a fatura do cartão de janeiro é 1800", "cartão de janeiro 1800",
      "fatura do mês que vem 1800", "a fatura que vence em janeiro é 1800", "vou pagar 1800 de fatura em janeiro", "fatura janeiro/27 1800",
      "fatura de janeiro de 1.800 reais", "tenho que pagar a fatura de janeiro, 1800"])
      assert.deepEqual(p(t), [{ kind: "faturaMes", mes: "2027-01", valor: 1800 }], t);
    assert.deepEqual(p("próxima fatura 1800"), [{ kind: "faturaMes", mes: null, valor: 1800 }]);
    assert.deepEqual(p("a fatura vai ser 1800"), [{ kind: "faturaMes", mes: null, valor: 1800 }]);
    assert.deepEqual(p("a fatura do nubank de janeiro ficou 1.800"), [{ kind: "faturaMes", mes: "2027-01", valor: 1800, cartao: "Nubank" }]);
    assert.deepEqual(p("a fatura do itaú de fevereiro vai ser 900"), [{ kind: "faturaMes", mes: "2027-02", valor: 900, cartao: "Itaú" }]);
    assert.deepEqual(p("a fatura desse mês é 1500"), [{ kind: "faturaMes", mes: "2026-12", valor: 1500 }]);
  });

  test("o que não é a fatura de um mês continua como era", async () => {
    const { parseMessage } = await import("../src/lib/parser");
    const kind = (t: string) => parseMessage(t, HOJE).map((i) => i.kind).join(",");
    // outras contas, pagamento, conta fixa, o mês passado e o cadastro do cartão
    // a conta de outro mês não é um gasto de hoje: quem lê é o Claude (sem ele, o app diz que não entendeu, em vez de inventar)
    assert.equal(kind("fatura da claro de janeiro 120"), "desconhecido");
    assert.equal(kind("fatura de luz de janeiro 200"), "desconhecido");
    assert.equal(kind("paguei a fatura de dezembro 1500"), "pagar");
    assert.notEqual(kind("a partir de janeiro a fatura é 1800"), "faturaMes");
    assert.notEqual(kind("fatura de novembro 1500"), "faturaMes");
    assert.equal(kind("a fatura do cartão tá 650 e fecha dia 5"), "cartao");
    assert.equal(kind("quanto vai ser a fatura de janeiro?").includes("faturaMes"), false);
    // a compra no cartão não pega "janeiro" como nome do cartão
    const g = parseMessage("gastei 200 no cartão de janeiro", HOJE)[0] as { kind: string; cartao?: string };
    assert.equal(g.kind, "gasto");
    assert.equal(g.cartao, undefined);
  });
});

describe("com o cartão cadastrado", () => {
  test("fatura de janeiro 1800: entra em janeiro, dezembro (já paga) não muda e não é gasto de hoje", async () => {
    await comPessoa((d) => cartao(d), async () => {
      const antes = await meses();
      const dezAntes = antes.livre("2026-12");
      const r = await manda("fatura de janeiro 1800");
      assert.match(r.reply, /janeiro\*: \*R\$ 1\.800,00\*, vence 08\/01/);
      assert.match(r.reply, /Dezembro não muda/);
      const { m, livre, hoje } = await meses();
      assert.equal(m("2027-01").fatura?.valor, 1800);
      assert.equal(m("2026-12").fatura?.valor ?? 0, 0);
      assert.equal(livre("2026-12"), dezAntes);
      // o valor da fatura não é um gasto de hoje
      assert.equal(hoje().itens.length, 0);
      assert.equal(hoje().gasto, 0);
    });
  });

  test("mandar de novo troca o valor (não soma) e desfazer volta", async () => {
    await comPessoa((d) => cartao(d), async () => {
      await manda("fatura de janeiro 1800");
      await manda("a fatura de janeiro na verdade é 2.000");
      let { m } = await meses();
      assert.equal(m("2027-01").fatura?.valor, 2000);
      await manda("desfazer");
      ({ m } = await meses());
      assert.equal(m("2027-01").fatura?.valor, 1800);
    });
  });

  test("com compras já anotadas, só o resto entra; compra nova depois soma na fatura", async () => {
    await comPessoa((d) => {
      cartao(d);
      d.bills = [bill(1, "2026-12-05", "Mercado", 300, { noCartao: true, forma: "credito" })];
      d.seq.bill = 1;
    }, async () => {
      const r = await manda("fatura de janeiro 1800");
      assert.match(r.reply, /já tinha anotado R\$ 300,00/);
      let { m } = await meses();
      assert.equal(m("2027-01").fatura?.valor, 1800);
      await manda("uber 50 no cartão");
      ({ m } = await meses());
      assert.equal(m("2027-01").fatura?.valor, 1850);
    });
  });

  test("compras anotadas acima do valor dito: avisa e não põe valor negativo", async () => {
    await comPessoa((d) => {
      cartao(d);
      d.bills = [bill(1, "2026-12-05", "Notebook", 2500, { noCartao: true, forma: "credito" })];
      d.seq.bill = 1;
    }, async () => {
      const r = await manda("fatura de janeiro 1800");
      assert.match(r.reply, /somam R\$ 2\.500,00, mais que R\$ 1\.800,00/);
      const { m } = await meses();
      assert.equal(m("2027-01").fatura?.valor, 2500);
    });
  });

  test("fecha 3 e vence 10: a de dezembro ainda não venceu, mas já foi paga; a próxima é a de janeiro", async () => {
    await comPessoa((d) => cartao(d, { fechamento: 3, vencimento: 10 }), async () => {
      const r = await manda("a próxima fatura é 1800");
      assert.match(r.reply, /janeiro\*: \*R\$ 1\.800,00\*, vence 10\/01/);
      const { m } = await meses();
      assert.equal(m("2027-01").fatura?.valor, 1800);
      assert.equal(m("2026-12").fatura?.valor ?? 0, 0);
    });
  });

  test("a de dezembro ainda como a pagar aqui: lembra de marcar como paga", async () => {
    await comPessoa((d) => {
      d.settings.cartao = { fechamento: 1, vencimento: 8, limite: null, desde: "2026-11-01" };
      d.bills = [bill(1, "2026-11-20", "Farmácia", 120, { noCartao: true, forma: "credito" })];
      d.seq.bill = 1;
    }, async () => {
      const r = await manda("fatura de janeiro 1800");
      assert.match(r.reply, /A fatura de dezembro \(R\$ 120,00\) ainda está como a pagar aqui\. Se já pagou, mande \*paguei a fatura\*/);
    });
  });

  test("com a previsão da fatura maior (conta fixa Fatura Nubank 2.000), janeiro fica com o valor dito", async () => {
    await comPessoa((d) => {
      cartao(d, { nome: "Nubank" });
      d.recurring = [{ id: 1, conta: "Fatura Nubank", valor: 2000, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 8, ordem: 1 }];
      d.seq.recurring = 1;
    }, async () => {
      await manda("fatura de janeiro 1800");
      const { m } = await meses();
      const jan = m("2027-01");
      const daFatura = [...jan.avulsas.filter((b) => b.fatura), ...jan.recorrentes.filter((r) => /fatura/i.test(r.recurring.conta))].reduce((s, x) => s + x.valor, 0);
      assert.equal(daFatura, 1800);
      // fevereiro continua com a previsão
      assert.equal((await meses()).doc.recurring[0].valor, 2000);
    });
  });
});

describe("sem cartão cadastrado", () => {
  test("com a fatura como conta fixa: muda só janeiro", async () => {
    await comPessoa((d) => {
      d.recurring = [{ id: 1, conta: "Fatura Nubank", valor: 1500, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 8, ordem: 1 }];
      d.recurringPaid = [{ recurringId: 1, month: "2026-12", pago: true }];
      d.seq.recurring = 1;
    }, async () => {
      const antes = (await meses()).livre("2026-12");
      const r = await manda("a próxima fatura é 1800");
      assert.match(r.reply, /\*Fatura Nubank\* de \*janeiro\*: \*R\$ 1\.800,00\*, vence dia 8\. Só janeiro muda; nos outros meses continua R\$ 1\.500,00/);
      const { m, livre } = await meses();
      const valor = (k: string) => m(k).recorrentes.find((x) => x.recurring.id === 1)?.valor;
      assert.equal(valor("2026-12"), 1500);
      assert.equal(valor("2027-01"), 1800);
      assert.equal(livre("2026-12"), antes);
      const { valorNoMes } = await import("../src/lib/finance");
      const fixa = (await meses()).doc.recurring[0];
      assert.equal(valorNoMes(fixa, "2027-02"), 1500);
    });
  });

  test("sem nada: vira uma conta a pagar em janeiro, e a tentativa que caiu em dezembro sai", async () => {
    await comPessoa((d) => {
      d.bills = [
        // a tentativa de antes (o defeito): "Fatura de janeiro" anotada como gasto de dezembro
        { ...bill(1, "2026-12-09", "Fatura de janeiro", 1800, { origem: "whatsapp" }), createdAt: new Date().toISOString() },
        // a de dezembro, paga de verdade: fica
        bill(2, "2026-12-08", "Fatura do cartão", 1500, { origem: "whatsapp" }),
      ];
      d.seq.bill = 2;
    }, async () => {
      const r = await manda("fatura de janeiro 1800");
      assert.match(r.reply, /Tirei \*Fatura de janeiro\* \(R\$ 1\.800,00\) de dezembro/);
      const { doc, m } = await meses();
      assert.deepEqual(doc.bills.filter((b) => b.month === "2026-12").map((b) => b.conta), ["Fatura do cartão"]);
      const jan = m("2027-01").avulsas.filter((b) => !b.pago && /fatura/i.test(b.conta));
      assert.deepEqual(jan.map((b) => b.valor), [1800]);
      // mandar de novo troca o valor
      await manda("fatura de janeiro 1900");
      const jan2 = (await meses()).m("2027-01").avulsas.filter((b) => !b.pago && /fatura/i.test(b.conta));
      assert.deepEqual(jan2.map((b) => b.valor), [1900]);
    });
  });
});

test("o Claude também manda a fatura de um mês que vem para aquele mês", async () => {
  const { aiParse } = await import("../src/lib/ai");
  const original = globalThis.fetch;
  let pedido = "";
  const acao = (o: Record<string, unknown>) => ({
    tipo: "cartao", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
    categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
  });
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    pedido = String(init?.body ?? "");
    const acoes = [
      acao({ valor: 1800, data: "2027-01-01", cartao: "Nubank" }),
      // sem o mês (ou o mês de agora): continua sendo o cartão de sempre
      acao({ valor: 650, data: HOJE }),
    ];
    return new Response(JSON.stringify({
      id: "msg_teste", type: "message", role: "assistant", model: "claude-haiku-4-5",
      content: [{ type: "text", text: JSON.stringify({ acoes, fontes: [], separa: { dividiu: false, grupos: [], ganhos: [] }, sobre: [], comando: "", retorno: { data: "", pergunta: "" }, resposta: "" }) }],
      stop_reason: "end_turn", stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const r = await aiParse("texto qualquer", { today: HOJE, contasEmAberto: [], ganhos: [] }, { apiKey: "chave-de-teste", model: "claude-haiku-4-5" });
    assert.deepEqual(r.intents, [
      { kind: "faturaMes", mes: "2027-01", valor: 1800, cartao: "Nubank" },
      { kind: "cartao", fechamento: null, vencimento: null, fatura: 650 },
    ]);
    assert.match(pedido, /fatura de janeiro 1800/);
  } finally {
    globalThis.fetch = original;
  }
});
