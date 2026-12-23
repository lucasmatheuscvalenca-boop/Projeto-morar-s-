// Quem chega manda os extratos dos últimos 3 meses e as faturas do cartão, em qualquer ordem, juntos ou repetidos, pelo
// app ou pelo WhatsApp: o app acha o cartão na fatura (banco, modelo, bandeira e final), cadastra e pergunta se é ele,
// põe as compras na fatura do mês certo sem contar duas vezes com o extrato, leva as parcelas adiante e marca como paga
// a fatura cujo pagamento está no extrato. O Claude é de mentira. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "novato-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";

const HOJE = "2026-12-23";
const AGORA = new Date("2026-12-23T18:00:00Z");

type Linha = { tipo: "compra" | "encargo" | "credito" | "pagamento"; data: string; descricao: string; valor: number; parcela_atual: number; parcelas_total: number };
const l = (tipo: Linha["tipo"], data: string, descricao: string, valor: number, a = 0, n = 0): Linha => ({ tipo, data, descricao, valor, parcela_atual: a, parcelas_total: n });
const soma = (ls: Linha[]) => Math.round(ls.reduce((s, x) => s + (x.tipo === "pagamento" ? 0 : x.tipo === "credito" ? -x.valor : x.valor), 0) * 100) / 100;
const fatura = (venc: string, fecha: string, linhas: Linha[], mais: object = {}) => ({ banco: "Nubank", modelo: "Ultravioleta", bandeira: "mastercard", final: "4321", vencimento: venc, fechamento: fecha, total: soma(linhas), limite: 5000, linhas, ...mais });

const F_OUT = fatura("2026-10-10", "2026-10-03", [l("compra", "2026-09-12", "Mercado Bom Preco", 200), l("compra", "2026-08-02", "Loja do Celular", 120, 3, 10), l("compra", "2026-09-20", "Padaria Aurora", 30)]);
const F_NOV = fatura("2026-11-10", "2026-11-03", [l("pagamento", "2026-10-10", "Pagamento recebido", 350), l("compra", "2026-10-12", "Mercado Bom Preco", 250), l("compra", "2026-08-02", "Loja do Celular", 120, 4, 10)]);
const F_DEZ = fatura("2026-12-10", "2026-12-03", [
  l("pagamento", "2026-11-10", "Pagamento recebido", 370), l("compra", "2026-11-08", "Mercado Bom Preco", 310), l("compra", "2026-08-02", "Loja do Celular", 120, 5, 10),
  l("compra", "2026-11-20", "Uber", 45.5), l("compra", "2026-11-21", "Cinema Estrela", 60), l("credito", "2026-11-22", "Estorno Cinema Estrela", 60), l("encargo", "2026-11-25", "IOF compra internacional", 4.5),
]);
const TOTAL_DEZ = 480;

const grupo = (nome: string, tipo: "saida" | "entrada", natureza: string, ocorrencias: { data: string; valor: number }[]) => ({ nome, tipo, natureza, parcela_atual: 0, parcelas_total: 0, ocorrencias });
const lanc = (data: string, descricao: string, valor: number, tipo: string, categoria = "sem_categoria") => ({ data, descricao, valor, entrada: tipo === "entrada", tipo, categoria });
const extrato = (mes: string, faturaPaga: number, lancamentos: object[] = []) => ({
  banco: "Nubank",
  grupos: [
    grupo("Salário Empresa Sol", "entrada", "salario", [{ data: `${mes}-05`, valor: 3200 }]),
    grupo("Aluguel Imobiliária Lua", "saida", "conta", [{ data: `${mes}-08`, valor: 900 }]),
    grupo("Internet Rápida", "saida", "conta", [{ data: `${mes}-15`, valor: 99.9 }]),
    grupo("Pagamento da fatura", "saida", "fatura_cartao", [{ data: `${mes}-10`, valor: faturaPaga }]),
  ],
  lancamentos_do_mes: lancamentos,
  resumo_meses: [{ mes, classe: "gasto", categoria: "Mercado", valores: [80, 40] }],
  saldo_final: 0,
  saldo_data: "",
});
const E_OUT = extrato("2026-10", 350);
const E_NOV = extrato("2026-11", 370);
const E_DEZ = extrato("2026-12", TOTAL_DEZ, [
  lanc("2026-12-05", "Salário Empresa Sol", 3200, "entrada"), lanc("2026-12-08", "Pix enviado Lua Imóveis", 900, "conta", "Casa"), lanc("2026-12-10", "Pagamento da fatura", TOTAL_DEZ, "fatura_cartao"),
  lanc("2026-12-12", "Farmácia Central", 38, "compra", "Saúde"), lanc("2026-12-15", "Internet Rápida", 99.9, "conta", "Casa"),
]);

/** O arquivo "ARQ:F_DEZ" faz o Claude de mentira devolver aquela leitura. */
const LEITURAS: Record<string, object> = {
  F_OUT: { acoes: [], extrato: [], fatura: [F_OUT] }, F_NOV: { acoes: [], extrato: [], fatura: [F_NOV] }, F_DEZ: { acoes: [], extrato: [], fatura: [F_DEZ] },
  E_OUT: { acoes: [], extrato: [E_OUT], fatura: [] }, E_NOV: { acoes: [], extrato: [E_NOV], fatura: [] }, E_DEZ: { acoes: [], extrato: [E_DEZ], fatura: [] },
  TRES: { acoes: [], extrato: [], fatura: [F_DEZ, F_OUT, F_NOV] },
};
const pedidos: { modelo: string; chave: string }[] = [];
let falhar: ((modelo: string, corpo: any) => Response | null) | null = null;
const resposta = (corpo: object, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = (async (url: unknown, init: { body: string }) => {
  if (!String(url).includes("api.anthropic.com")) throw new Error("rede bloqueada no teste");
  const corpo = JSON.parse(String(init.body));
  const b64 = JSON.stringify(corpo.messages).match(/"data":"([^"]+)"/)?.[1] ?? "";
  const chave = Buffer.from(b64, "base64").toString("utf8").match(/ARQ:(\w+)/)?.[1] ?? "";
  pedidos.push({ modelo: corpo.model, chave });
  const f = falhar?.(corpo.model, corpo);
  if (f) return f;
  await new Promise((r) => setTimeout(r, 5 + Math.random() * 25));
  return resposta({ id: "msg_1", type: "message", role: "assistant", model: corpo.model, stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: JSON.stringify(LEITURAS[chave] ?? { acoes: [], extrato: [], fatura: [] }) }], usage: { input_tokens: 1000, output_tokens: 500 } });
}) as never;

type Pergunta = { texto: string; botoes?: { titulo: string; texto: string }[] };
const juntar = (r: { reply: string; botoes?: { titulo: string; texto: string }[]; pergunta?: Pergunta }) => ({ reply: [r.reply, r.pergunta?.texto].filter(Boolean).join("\n\n"), botoes: [...(r.botoes ?? []), ...(r.pergunta?.botoes ?? [])] });
let n = 0;
async function pessoa<T>(fn: (h: { mandar: (chave: string, source?: "app" | "whatsapp") => Promise<{ reply: string; botoes?: { titulo: string; texto: string }[] }>; dizer: (t: string) => Promise<{ reply: string }>; doc: () => Promise<import("../src/lib/store").Doc> }) => Promise<T>, semExtrato = false): Promise<T> {
  const { comUsuario, mutateDe, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { lerArquivo } = await import("../src/lib/arquivoConversa");
  const { runText } = await import("../src/lib/commands");
  const login = `pessoa${++n}`;
  const id = (await criarUsuario(`Pessoa ${n}`, login, "senha-teste-123")).usuario!.id;
  // começou em dezembro (o teste não depende do dia em que roda)
  await mutateDe(id, (d) => { d.settings.comecoEm = HOJE; if (semExtrato) d.semMaisExtratos = d.contasDepois = true; });
  return comUsuario(id, () => fn({
    // a pergunta do começo sai numa mensagem só dela: aqui, junta com a resposta
    mandar: async (chave, source = "app") => juntar(await lerArquivo({ dados: Buffer.from(`%PDF ARQ:${chave}`), nome: `${chave}.pdf`, mime: "application/pdf" }, { source, agora: AGORA })),
    dizer: (t) => runText(t, { source: "whatsapp", today: HOJE }),
    doc: readDoc,
  }));
}

async function conferir(d: import("../src/lib/store").Doc, comExtrato = true) {
  const { computeAll, listaCartoes, faturasDoCartao } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const cartoes = listaCartoes(d.settings);
  assert.equal(cartoes.length, 1, "um cartão só, mesmo com três faturas");
  const c = cartoes[0];
  assert.deepEqual([c.banco, c.modelo, c.bandeira, c.final, c.fechamento, c.vencimento, c.limite], ["nubank", "Ultravioleta", "mastercard", "4321", 3, 10, 5000]);
  const f = faturasDoCartao(d.bills.filter((b) => b.noCartao), c);
  const total = (k: string) => Math.round((f.get(k) ?? []).reduce((s, i) => s + i.valor, 0) * 100) / 100;
  assert.equal(total("2026-12"), TOTAL_DEZ, "a fatura de dezembro é a do banco");
  assert.equal(total("2027-01"), 120, "a parcela 6 de 10 vem em janeiro");
  assert.equal(total("2027-05"), 120, "a última é a 10 de 10, em maio");
  assert.equal(total("2027-06"), 0);
  assert.equal(total("2026-11"), 0, "o que é de antes de começar não entra");
  assert.deepEqual((f.get("2027-01") ?? []).map((i) => i.parcela), ["6/10"]);
  if (!comExtrato) return;
  assert.equal(d.faturasPagas?.["2026-12"], true, "o pagamento está no extrato: a fatura fica paga");
  assert.deepEqual(d.recurring.map((r) => [r.conta, r.valor]).sort(), [["Aluguel Imobiliária Lua", 900], ["Internet Rápida", 99.9]].sort(), "sem repetir, e a fatura não vira conta fixa");
  const dez = computeAll(datasetOf(d), HOJE).months.find((m) => m.key === "2026-12")!;
  assert.equal(dez.contas, 900 + 99.9 + 38 + TOTAL_DEZ, "cada gasto conta uma vez");
  assert.equal(dez.ganhos, 3200, "o salário também");
}

test("a fatura cadastra o cartão com a cara dele, põe as compras no mês e pergunta se é ele", async () => {
  await pessoa(async ({ mandar, dizer, doc }) => {
    const r = await mandar("F_DEZ", "whatsapp");
    assert.match(r.reply, /fatura de \*dezembro\* do \*Nubank\*: \*R\$\s480,00\*, venceu em 10\/12/);
    assert.match(r.reply, /Nubank Ultravioleta\*, Mastercard, final 4321, fecha dia 3 e vence dia 10, limite de R\$\s5\.000,00/);
    assert.match(r.reply, /É esse mesmo\?/);
    assert.match(r.reply, /\*paguei a fatura de dezembro\*/);
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["É esse mesmo", "É outro cartão"]);
    await conferir(await doc(), false);
    assert.equal(pedidos.at(-1)!.modelo, "claude-opus-5-6");
    // o botão "já paguei" e a confirmação
    assert.match((await dizer("paguei a fatura de dezembro")).reply, /fatura/i);
    assert.equal((await doc()).faturasPagas?.["2026-12"], true);
    assert.match((await dizer("é esse mesmo")).reply, /^Fechado! \*Nubank Ultravioleta\*/);
    assert.equal((await doc()).confirmaCartao, undefined);
  }, true);
});

test("três extratos e três faturas, em várias ordens: o mês sai sempre igual", async () => {
  for (const ordem of [["E_OUT", "E_NOV", "E_DEZ", "F_OUT", "F_NOV", "F_DEZ"], ["F_DEZ", "F_NOV", "F_OUT", "E_DEZ", "E_NOV", "E_OUT"], ["F_NOV", "E_DEZ", "F_DEZ", "E_OUT", "F_OUT", "E_NOV"]])
    await pessoa(async ({ mandar, doc }) => {
      for (const c of ordem) await mandar(c, "whatsapp");
      await conferir(await doc());
    });
});

test("tudo ao mesmo tempo, e tudo mandado de novo: não duplica", async () => {
  await pessoa(async ({ mandar, dizer, doc }) => {
    await Promise.all(["E_OUT", "E_NOV", "E_DEZ", "F_OUT", "F_NOV", "F_DEZ"].map((c) => mandar(c, "whatsapp")));
    await conferir(await doc());
    // a lista para conferir junta o que cada arquivo trouxe
    const itens = (await doc()).revisaoExtrato?.itens.map((i) => i.nome).sort();
    assert.deepEqual(itens, ["Aluguel Imobiliária Lua", "Internet Rápida", "Salário"]);
    for (const c of ["E_DEZ", "F_DEZ", "F_NOV", "E_OUT", "F_OUT", "E_NOV"]) await mandar(c);
    await conferir(await doc());
    // o "sim" confere a lista do extrato
    await dizer("sim");
    assert.equal((await doc()).revisaoExtrato, undefined);
  });
  await pessoa(async ({ mandar, doc }) => {
    await mandar("TRES");
    await conferir(await doc(), false);
  });
});

test("não é aquele cartão: a pessoa corrige escrevendo", async () => {
  await pessoa(async ({ mandar, dizer, doc }) => {
    await mandar("F_DEZ");
    assert.match((await dizer("é outro cartão")).reply, /Qual é, então\?/);
    assert.match((await dizer("é o Inter Black final 9876")).reply, /Pronto: \*.*Inter.*\*/);
    const { listaCartoes } = await import("../src/lib/finance");
    const c = listaCartoes((await doc()).settings)[0];
    assert.deepEqual([c.banco, c.modelo, c.final, c.fechamento, c.vencimento], ["inter", "Black", "9876", 3, 10]);
    // e uma mensagem comum não vira resposta do cartão
    await dizer("gastei 20 na padaria");
    assert.ok((await doc()).bills.some((b) => /padaria/i.test(b.conta) && b.valor === 20));
  });
});

test("sem o modelo na fatura, pergunta qual é, com botões", async () => {
  LEITURAS.SEM_MODELO = { acoes: [], extrato: [], fatura: [{ ...F_DEZ, modelo: "" }] };
  await pessoa(async ({ mandar, dizer, doc }) => {
    const r = await mandar("SEM_MODELO", "whatsapp");
    assert.match(r.reply, /Qual é o modelo dele: Roxinho ou Ultravioleta\?/);
    assert.deepEqual(r.botoes?.slice(0, 2).map((b) => b.texto), ["é o Roxinho", "é o Ultravioleta"]);
    await dizer(r.botoes![1].texto);
    assert.equal((await doc()).settings.cartao?.modelo, "Ultravioleta");
  }, true);
});

test("sem vencimento: guarda a fatura, pergunta o dia e põe as compras com a resposta", async () => {
  LEITURAS.PRINT = { acoes: [], extrato: [], fatura: [{ ...F_DEZ, vencimento: "", fechamento: "", total: 0, limite: 0, final: "" }] };
  await pessoa(async ({ mandar, dizer, doc }) => {
    const r = await mandar("PRINT");
    assert.match(r.reply, /Em que dia ela vence\?/);
    assert.equal((await doc()).settings.cartao ?? null, null);
    const r2 = await dizer("fecha dia 3 e vence dia 10");
    assert.match(r2.reply, /fatura de \*dezembro\*/);
    const d = await doc();
    assert.deepEqual([d.settings.cartao?.fechamento, d.settings.cartao?.vencimento], [3, 10]);
    assert.equal(d.faturaPendente, undefined);
  }, true);
});

test("o arquivo CSV da fatura de quem ainda não tem cartão não se perde", async () => {
  const csv = "date,title,amount\n2026-11-20,Uber,\"45,50\"\n2026-11-21,Cinema Estrela,\"60,00\"\n2026-11-28,Mercado Bom Preco,\"310,00\"\n";
  const { lerArquivo } = await import("../src/lib/arquivoConversa");
  await pessoa(async ({ dizer, doc }) => {
    const r = juntar(await lerArquivo({ dados: Buffer.from(csv), nome: "fatura.csv", mime: "text/csv" }, { source: "whatsapp", agora: AGORA }));
    assert.match(r.reply, /Em que dia ela vence\?/);
    assert.match((await dizer("vence dia 10")).reply, /\*dezembro\* do \*Nubank\*: \*R\$\s415,50\*/);
    assert.equal((await doc()).bills.length, 3);
  }, true);
  // o nome que o Nubank dá ao arquivo diz o vencimento: nem pergunta
  await pessoa(async ({ doc }) => {
    const r = juntar(await lerArquivo({ dados: Buffer.from(csv), nome: "Nubank_2026-12-10.csv", mime: "application/octet-stream" }, { source: "app", agora: AGORA }));
    assert.match(r.reply, /\*dezembro\* do \*Nubank\*/);
    assert.equal((await doc()).settings.cartao?.vencimento, 10);
  }, true);
});

test("total que não bate: diferença vira uma linha, e o que passa do total não infla o mês", async () => {
  LEITURAS.FALTA = { acoes: [], extrato: [], fatura: [{ ...F_DEZ, total: 600 }] };
  LEITURAS.SOBRA = { acoes: [], extrato: [], fatura: [{ ...F_DEZ, total: 200 }] };
  const total = async (d: import("../src/lib/store").Doc) => {
    const { faturasDoCartao, listaCartoes } = await import("../src/lib/finance");
    return Math.round((faturasDoCartao(d.bills.filter((b) => b.noCartao), listaCartoes(d.settings)[0]).get("2026-12") ?? []).reduce((s, i) => s + i.valor, 0) * 100) / 100;
  };
  await pessoa(async ({ mandar, doc }) => {
    assert.match((await mandar("FALTA")).reply, /R\$\s120,00 do total eu não achei compra a compra/);
    assert.equal(await total(await doc()), 600);
    // a leitura certa, depois, troca a linha pelas compras
    await mandar("F_DEZ");
    assert.equal(await total(await doc()), TOTAL_DEZ);
  });
  await pessoa(async ({ mandar, doc }) => {
    assert.match((await mandar("SOBRA")).reply, /pus só o total/);
    assert.equal(await total(await doc()), 200);
  });
});

test("a fatura que tinha sido lida como extrato da conta: mandada de novo, as compras saem da conta e vão para o cartão", async () => {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await pessoa(async ({ mandar, doc }) => {
    await mutate((d) => {
      ops.addBill(d, { month: "2026-11", conta: "Uber", dia: 20, valor: 45.5, pago: true, origem: "extrato" });
      ops.addBill(d, { month: "2026-11", conta: "Uber", dia: 21, valor: 45.5, pago: true, origem: "extrato" });
    });
    await mandar("F_DEZ");
    const d = await doc();
    await conferir(d, false);
    assert.deepEqual(d.bills.filter((b) => !b.noCartao).map((b) => b.dia), [21], "só a corrida de outro dia continua na conta");
  });
});

test("desfazer tira a fatura e o cartão que ela cadastrou", async () => {
  await pessoa(async ({ mandar, dizer, doc }) => {
    await mandar("F_DEZ");
    await dizer("desfazer");
    const d = await doc();
    assert.equal(d.bills.length, 0);
    assert.equal(d.settings.cartao ?? null, null);
  });
});

test("o Opus falhou: o reserva lê; os dois falharam ou o PDF tem senha: diz o que fazer, sem falar em foto", async () => {
  await pessoa(async ({ mandar, doc }) => {
    falhar = (m) => (m === "claude-opus-5-6" ? resposta({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, 529) : null);
    await mandar("F_DEZ");
    await conferir(await doc(), false);
    assert.equal(pedidos.at(-1)!.modelo, "claude-sonnet-5-5");
  });
  await pessoa(async ({ mandar, doc }) => {
    // a API recusou o formato da resposta: vai com o formato escrito no pedido
    falhar = (_, corpo) => (corpo.output_config.format ? resposta({ type: "error", error: { type: "invalid_request_error", message: "Schema is too complex" } }, 400) : null);
    await mandar("F_DEZ");
    await conferir(await doc(), false);
  });
  await pessoa(async ({ mandar }) => {
    falhar = () => resposta({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, 529);
    const r = await mandar("F_DEZ");
    assert.match(r.reply, /Mande o arquivo de novo daqui a alguns minutos/);
    falhar = () => resposta({ type: "error", error: { type: "invalid_request_error", message: "The PDF specified is password protected." } }, 400);
    const s = await mandar("F_DEZ");
    assert.match(s.reply, /está com senha/);
    assert.match(s.reply, /Não precisa me dizer a senha/);
  });
  falhar = null;
});
