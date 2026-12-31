// "O cartão fechou em 1.435,20": é o total da fatura, e ele troca o que estava informado. Antes somava: a de 1.260,00 virava 2.695,20,
// com uma compra nova de 1.435,20. Vale para todos, com e sem o modo teste, pelo caminho inteiro da mensagem. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fatura-total-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "1,1";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

const HOJE = "2026-12-12", AGORA = new Date("2026-12-12T15:00:00Z");
const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
const cartao = (x: Record<string, unknown>) => ({
  tipo: "cartao", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null,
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
const CARTAO = { fechamento: 11, vencimento: 28, limite: null, desde: "2026-10-01", nome: "Cartão" };
const compra = (id: number, dia: number, conta: string, valor: number, mais: Record<string, unknown> = {}) => ({
  id, month: "2026-12", conta, tipo: "Variável", dia, valor, pago: true, noCartao: true, origem: "app", createdAt: `2026-12-${String(dia).padStart(2, "0")}T12:00:00.000Z`, forma: "credito", ...mais,
});
/** a fatura de dezembro que ela já tinha informado (fechou no dia 11, vence no dia 28) */
const informada = (d: Doc, valor: number, anotado = 0) => {
  d.bills.push(compra(50, 10, "Outras compras no cartão", valor - anotado, { categoria: "Fatura do cartão", ajusteFatura: "2026-12" }) as never);
  d.faturasInformadas = { "2026-12": { valor, em: "2026-12-11T12:00:00.000Z", dia: "2026-12-11" } };
};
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
async function prepara(quem: string, mais: (d: Doc) => void) {
  await (await loja()).mutateDe(quem, (d) => {
    for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
    Object.assign(d, structuredClone(vazio), { semIniciativa: true, comecoFeito: "2026-10-01T12:00:00Z", passeioEm: "2026-10-01T12:00:00Z" });
    d.settings = { ...d.settings, comecoEm: "2026-10-01", perfil: "clt", recebe: "fixo", cartao: { ...CARTAO } } as never;
    d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null })) as never;
    d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as never;
    d.seq = { ...d.seq, income: 1, bill: 60 };
    mais(d);
  });
}
const manda = async (texto: string, a: unknown[] | null, quem: string) => {
  acoes = a; chamadas = 0;
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  const r = await comUsuario(quem, () => runText(texto, { source: "whatsapp", today: HOJE, hora: 12, agora: AGORA }));
  return { ...r, texto: r.reply.replace(/\u00a0/g, " ").replace(/\*/g, "") };
};
const dela = async (quem: string) => (await loja()).readDocDe(quem);
/** quanto dá a fatura do mês, somando as linhas dela, e as compras que há no cartão */
async function fatura(quem: string, mes = "2026-12", cart = "principal") {
  const { faturasDoCartao, cartaoDaCompra, listaCartoes } = await import("../src/lib/finance");
  const d = await dela(quem), cartoes = listaCartoes(d.settings), c = cartoes.find((x) => x.id === cart)!;
  const itens = faturasDoCartao(d.bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === cart) as never, c, d.regrasCategoria).get(mes) ?? [];
  return Math.round(itens.reduce((s, i) => s + i.valor, 0) * 100) / 100;
}
const foto = async (quem: string) => { const d = await dela(quem); return JSON.stringify([d.bills, d.recurring, d.settings.cartao, d.settings.cartoes, d.faturasInformadas, d.faturasPagas]); };
const FECHOU = "o cartão fechou em mil quatrocentos e trinta e cinco e vinte", TOTAL = [cartao({ valor: 1435.2 })];
const todos = async (nome: string, mais: (d: Doc) => void, fn: (quem: string, onde: string) => Promise<void>) => { for (const [quem, onde] of [[comum, "fora do teste"], [TESTE, "modo teste"]]) { await prepara(quem, mais); await fn(quem, `${nome}, ${onde}`); } };

test("o total dito troca o que estava informado: 1.260,00 vira 1.435,20, diz de quanto para quanto, e desfazer volta", async () => {
  await todos("informada", (d) => {
    informada(d, 1260);
    d.recurring = [{ id: 7, conta: "Fatura do cartão", valor: 1260, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia: 28, ordem: 7 }] as never;
  }, async (quem, onde) => {
    const antes = await foto(quem), r = await manda(FECHOU, TOTAL, quem);
    assert.equal(await fatura(quem), 1435.2, `${onde}: ${r.texto}`);
    assert.equal((await dela(quem)).bills.length, 1, `${onde}: nasceu uma compra`);
    assert.match(r.texto, /dezembro: de R\$ 1\.260,00 para R\$ 1\.435,20/, onde);
    await manda("desfazer", TOTAL, quem);
    assert.equal(await foto(quem), antes, `${onde}: desfazer`);
  });
});

test("com compras anotadas uma a uma, o total é o total: só a diferença entra, e a segunda correção troca a primeira", async () => {
  await todos("uma a uma", (d) => { d.bills = [compra(1, 2, "Mercado", 600), compra(2, 8, "Farmácia", 300)] as never; }, async (quem, onde) => {
    await manda(FECHOU, TOTAL, quem);
    assert.equal(await fatura(quem), 1435.2, onde);
    const r = await manda("aliás o cartão fechou foi em 1.100", [cartao({ valor: 1100 })], quem);
    assert.equal(await fatura(quem), 1100, `${onde}: ${r.texto}`);
    assert.match(r.texto, /de R\$ 1\.435,20 para R\$ 1\.100,00/, onde);
    assert.deepEqual((await dela(quem)).bills.map((b) => [b.conta, b.valor]), [["Mercado", 600], ["Farmácia", 300], ["Outras compras no cartão", 200]], onde);
  });
});

test("o total que veio no cadastro do cartão também é trocado, para mais e para menos, e com as datas corrigidas junto", async () => {
  for (const [a, total] of [[cartao({ valor: 1435.2 }), 1435.2], [cartao({ valor: 900 }), 900], [cartao({ valor: 1300, dia: 3 }), 1300], [cartao({ valor: 1300, dia: 20, vencimento: 28 }), 1300], [cartao({ valor: 700, data: "2026-12-12" }), 700]] as const) {
    await todos(`cadastro e depois ${total}`, (d) => { delete (d.settings as { cartao?: unknown }).cartao; }, async (quem, onde) => {
      await manda("meu cartão fecha dia 11 e vence dia 28, a fatura tá 1260", [cartao({ valor: 1260, dia: 11, vencimento: 28 })], quem);
      assert.equal(await fatura(quem), 1260, onde);
      const antes = await foto(quem), r = await manda("a fatura não é essa não", [a], quem);
      assert.deepEqual([await fatura(quem), await fatura(quem, "2027-01")], [total, 0], `${onde}: ${r.texto}`);
      assert.match(r.texto, new RegExp(`de R\\$ 1\\.260,00 para R\\$ ${total === 1435.2 ? "1\\.435,20" : total === 1300 ? "1\\.300,00" : `${total},00`}`), onde);
      if (a.dia) assert.match(r.texto, new RegExp(`fecha dia ${a.dia} e vence dia 28 \\(antes: fecha dia 11`), onde);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, `${onde}: desfazer`);
    });
  }
});

test("a fatura já está paga: pergunta de qual mês é, sem mudar nada, e a resposta acerta sem somar nem desmarcar", async () => {
  await todos("paga", (d) => { informada(d, 1260); d.faturasPagas = { "2026-12": "2026-12-11" } as never; }, async (quem, onde) => {
    const antes = await foto(quem), r = await manda(FECHOU, TOTAL, quem);
    assert.match(r.texto, /fatura de dezembro já está paga aqui\. Os R\$ 1\.435,20 são dela ou da de janeiro\?/, onde);
    assert.equal(await foto(quem), antes, onde);
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Dezembro", "Janeiro"], onde);
    await manda(r.botoes![0].texto, null, quem);
    assert.deepEqual([await fatura(quem), Boolean((await dela(quem)).faturasPagas?.["2026-12"])], [1435.2, true], onde);
    // o mesmo valor de novo: não há o que perguntar
    const igual = await manda(FECHOU, TOTAL, quem);
    assert.match(igual.texto, /já está com R\$ 1\.435,20, e paga/, onde);
    await manda("desfazer", null, quem);
    await manda(r.botoes![1].texto, null, quem);
    assert.deepEqual([await fatura(quem), await fatura(quem, "2027-01")], [1260, 1435.2], onde);
  });
});

test("dois cartões: pergunta qual, e cada botão acerta o seu; com o nome ou as datas de um deles, não pergunta", async () => {
  const outro = { id: "c1", nome: "Loja Azul", fechamento: 5, vencimento: 15, limite: null, desde: "2026-10-01" };
  await todos("dois cartões", (d) => { informada(d, 1260); d.settings.cartao!.nome = "Nubank"; d.settings.cartoes = [outro] as never; }, async (quem, onde) => {
    const antes = await foto(quem), r = await manda(FECHOU, TOTAL, quem);
    assert.match(r.texto, /De qual cartão é a fatura de R\$ 1\.435,20: Nubank ou Loja Azul\?/, onde);
    assert.equal(await foto(quem), antes, onde);
    for (const [i, certo] of [[0, [1435.2, 0]], [1, [1260, 1435.2]]] as const) {
      const f = await manda(r.botoes![i].texto, null, quem);
      assert.deepEqual([await fatura(quem), await fatura(quem, "2026-12", "c1")], certo, `${onde}: ${r.botoes![i].texto} → ${f.texto}`);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, onde);
    }
    for (const x of [{ cartao: "Loja Azul" }, { dia: 5 }]) {
      const f = await manda("o da loja fechou em 1.435,20", [cartao({ valor: 1435.2, ...x })], quem);
      assert.deepEqual([await fatura(quem), await fatura(quem, "2026-12", "c1")], [1260, 1435.2], `${onde}: ${f.texto}`);
      await manda("desfazer", null, quem);
    }
  });
  // os dois do mesmo banco: o nome que chega é "Itaú", que serve para os dois; o app não escolhe um por ela
  await todos("mesmo banco", (d) => { d.settings.cartao!.nome = "Itaú Click"; d.settings.cartoes = [{ ...outro, nome: "Itaú Black" }] as never; }, async (quem, onde) => {
    const r = await manda("o itaú black fechou em 1.435,20", [cartao({ valor: 1435.2, cartao: "Itaú Black" })], quem);
    assert.match(r.texto, /Itaú Click ou Itaú Black\?/, onde);
    const f = await manda(r.botoes![1].texto, null, quem);
    assert.deepEqual([await fatura(quem), await fatura(quem, "2026-12", "c1")], [0, 1435.2], `${onde}: ${f.texto}`);
  });
});

test("total menor que as compras anotadas: pergunta e não muda nada", async () => {
  await todos("menor", (d) => { d.bills = [compra(1, 2, "Mercado", 900), compra(2, 8, "Pneu", 700)] as never; }, async (quem, onde) => {
    const antes = await foto(quem), r = await manda(FECHOU, TOTAL, quem);
    assert.match(r.texto, /de dezembro somam R\$ 1\.600,00, mais que R\$ 1\.435,20\. .*\? Ainda não mudei nada/, onde);
    assert.equal(await foto(quem), antes, onde);
  });
});

test("sem o cérebro, a mesma frase não grava compra nem soma", async () => {
  await todos("fora do ar", (d) => informada(d, 1260), async (quem, onde) => {
    for (const t of [FECHOU, "o cartão fechou em 1.435,20", "a fatura tá em 1435", "a fatura fechou em 1435,20"]) {
      const r = await manda(t, null, quem);
      assert.equal(await fatura(quem), 1260, `${onde}: ${t} → ${r.texto}`);
    }
  });
});

// ── "a fatura aumentou 100": a diferença soma ou tira; só "pra 1.360" é o total ──

const N = (t: string) => (/\bcem\b/.test(t) ? 100 : Number(t.match(/\d[\d.]*/)![0].replace(".", "")));
const SOMA = [["a fatura aumentou 100", 1360], ["a fatura veio 200 a mais", 1460], ["mais 50 na fatura", 1310], ["a fatura subiu 80", 1340], ["a fatura do cartão subiu 80", 1340], ["a fatura aumentou cem reais", 1360]] as const;
const TIRA = [["a fatura diminuiu 100", 1160], ["a fatura veio 100 a menos", 1160], ["tira 100 da fatura", 1160], ["a fatura caiu 100", 1160]] as const;
const TROCA = [["a fatura aumentou para 1.360", 1360], ["a fatura subiu pra 1.360", 1360], ["a fatura foi pra 1.360", 1360], ["a fatura do cartão foi pra 1.360", 1360], ["a fatura baixou pra 900", 900]] as const;

test("aumentou 100 soma, diminuiu 100 tira, foi pra 1.360 troca: com o cérebro e sem ele, e desfazer volta", async () => {
  await todos("mudou", (d) => informada(d, 1260), async (quem, onde) => {
    const antes = await foto(quem);
    for (const [t, certo] of [...SOMA, ...TIRA, ...TROCA]) for (const a of [[cartao({ valor: N(t) })], null]) {
      const r = await manda(t, a, quem), caso = `${onde}, ${a ? "com" : "sem"} o cérebro: ${t} → ${r.texto}`;
      assert.equal(await fatura(quem), certo, caso);
      assert.equal((await dela(quem)).bills.length, 1, caso);
      assert.match(r.texto, /de R\$ 1\.260,00 para R\$/, caso);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, `${caso}: desfazer`);
    }
  });
});

test("as mesmas falas de outros jeitos, com o cérebro mandando só o número", async () => {
  await todos("jeitos", (d) => informada(d, 1260), async (quem, onde) => {
    for (const [t, certo] of [["subiu 80", 1340], ["o cartão aumentou 100", 1360], ["deu 100 a mais na fatura do que eu pensava", 1360], ["põe 100 na fatura", 1360], ["caiu mais 100 na fatura", 1360], ["teve um aumento de 100 na fatura", 1360],
      ["a fatura ficou 100 mais barata", 1160], ["estornaram 100 da fatura", 1160], ["a fatura tá mais ou menos 1300", 1300], ["a fatura deu pelo menos 1360", 1360], ["a fatura aumentou, agora tá 1360", 1360], ["a fatura aumentou 100 semana passada", 1360]] as const) {
      const r = await manda(t, [cartao({ valor: N(t) })], quem);
      assert.equal(await fatura(quem), certo, `${onde}: ${t} → ${r.texto}`);
      await manda("desfazer", null, quem);
    }
    // quem lê já fez a conta, ou o texto traz a diferença e o total: vale o total
    for (const [t, valor] of [["a fatura aumentou 100", 1360], ["a fatura aumentou 100, foi pra 1.360", 1360], ["a fatura aumentou de 1.260 pra 1.360", 1360], ["a fatura aumentou bastante, 1360", 1360], ["a fatura foi pra mil trezentos e sessenta", 1360], ["o salário caiu, e a fatura 1360", 1360]] as const) {
      const r = await manda(t, [cartao({ valor })], quem);
      assert.equal(await fatura(quem), 1360, `${onde}: ${t} → ${r.texto}`);
      await manda("desfazer", null, quem);
    }
    // o número falado, sem "reais"
    for (const [t, valor, certo] of [["a fatura aumentou duzentos e cinquenta", 250, 1510], ["a fatura aumentou cento e vinte e cinco e cinquenta", 125.5, 1385.5]] as const) for (const a of [[cartao({ valor })], null]) {
      const r = await manda(t, a, quem);
      assert.equal(await fatura(quem), certo, `${onde}: ${r.texto}`);
      await manda("desfazer", null, quem);
    }
    // de um jeito que a leitura não conhece: a fatura que "aumentou" nunca cai de 1.260 para 100, e a que "baixou" nunca sobe
    const antes = await foto(quem);
    for (const [t, valor] of [["a fatura aumentou aí uns bons 100", 100], ["a fatura baixou bem, 1.500", 1500]] as const) {
      const r = await manda(t, [cartao({ valor })], quem);
      assert.match(r.texto, /está com R\$ 1\.260,00 aqui\. Quanto ela deu no total\?/, `${onde}: ${t}`);
      assert.equal(await foto(quem), antes, `${onde}: ${t}`);
    }
  });
});

test("a diferença parte das compras anotadas, quando ela nunca disse o total", async () => {
  await todos("uma a uma", (d) => { d.bills = [compra(1, 2, "Mercado", 600), compra(2, 8, "Farmácia", 300)] as never; }, async (quem, onde) => {
    await manda("a fatura veio 200 a mais", [cartao({ valor: 200 })], quem);
    assert.equal(await fatura(quem), 1100, onde);
    const antes = await foto(quem), r = await manda("a fatura diminuiu 500", [cartao({ valor: 500 })], quem);
    assert.match(r.texto, /somam R\$ 900,00, mais que R\$ 600,00.*Ainda não mudei nada/, onde);
    assert.equal(await foto(quem), antes, onde);
  });
});

test("a fatura de um mês dito também soma e tira; sem valor nenhum, pergunta quanto deu", async () => {
  await todos("mês dito", (d) => informada(d, 1260), async (quem, onde) => {
    const antes = await foto(quem);
    for (const a of [[cartao({ valor: 80, data: "2026-12-01" })], null]) {
      const r = await manda("a fatura de dezembro subiu 80", a, quem);
      assert.equal(await fatura(quem), 1340, `${onde}: ${r.texto}`);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, onde);
    }
    const r = await manda("a fatura de janeiro aumentou 100", null, quem);
    assert.match(r.texto, /A fatura de janeiro está sem valor aqui\. Quanto ela deu no total\? Mande, por exemplo: fatura de janeiro 900\./, onde);
    assert.equal(await foto(quem), antes, onde);
    await manda("fatura de janeiro 900", null, quem);
    await manda("a fatura de janeiro aumentou 100", null, quem);
    assert.deepEqual([await fatura(quem), await fatura(quem, "2027-01")], [1260, 1000], onde);
    await manda("põe 1.800 na fatura de janeiro", null, quem);
    assert.equal(await fatura(quem, "2027-01"), 1800, `${onde}: o valor do mês dito continua sendo o valor dela`);
  });
});

test("não dá para saber o total: comparou com outro mês, ou a diferença é maior que a fatura. Pergunta, sem mudar nada", async () => {
  await todos("dúvida", (d) => informada(d, 1260), async (quem, onde) => {
    const antes = await foto(quem);
    for (const t of ["a fatura veio 200 a mais que o mês passado", "a fatura subiu 1360", "a fatura diminuiu 1.260"]) for (const a of [[cartao({ valor: N(t) })], null]) {
      const r = await manda(t, a, quem);
      assert.match(r.texto, /A fatura de dezembro está com R\$ 1\.260,00 aqui\. Quanto ela deu no total\? Mande, por exemplo: fatura de dezembro 1\.400\. Ainda não mudei nada/, `${onde}: ${t} → ${r.texto}`);
      assert.equal(await foto(quem), antes, `${onde}: ${t}`);
    }
    await manda("fatura de dezembro 1.400", null, quem);
    assert.equal(await fatura(quem), 1400, `${onde}: a frase oferecida resolve`);
  });
});

test("aumentou 100 com a fatura já paga ou com dois cartões: pergunta de qual é, e o botão soma na certa", async () => {
  const outro = { id: "c1", nome: "Loja Azul", fechamento: 5, vencimento: 15, limite: null, desde: "2026-10-01" }, MAIS100 = [cartao({ valor: 100 })];
  await todos("paga", (d) => { d.bills.push(compra(1, 12, "Mercado", 300) as never); informada(d, 1260); d.faturasPagas = { "2026-12": "2026-12-11" } as never; }, async (quem, onde) => {
    const antes = await foto(quem), r = await manda("a fatura aumentou 100", MAIS100, quem);
    assert.match(r.texto, /de dezembro já está paga aqui\. Os R\$ 100,00 a mais são dela ou da de janeiro\?/, onde);
    assert.equal(await foto(quem), antes, onde);
    for (const [i, certo] of [[0, [1360, 300]], [1, [1260, 400]]] as const) {
      await manda(r.botoes![i].texto, null, quem);
      assert.deepEqual([await fatura(quem), await fatura(quem, "2027-01")], certo, `${onde}: ${r.botoes![i].texto}`);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, onde);
    }
    // tocado duas vezes: soma uma vez só
    for (const _ of [1, 2]) await manda(r.botoes![0].texto, null, quem);
    assert.equal(await fatura(quem), 1360, `${onde}: tocado duas vezes`);
  });
  await todos("dois cartões", (d) => {
    d.bills.push(compra(1, 2, "Mercado", 300, { cartaoId: "c1" }) as never);
    informada(d, 1260); d.settings.cartao!.nome = "Nubank"; d.settings.cartoes = [outro] as never;
  }, async (quem, onde) => {
    const antes = await foto(quem);
    for (const [t, certos] of [["a fatura aumentou 100", [[1360, 300], [1260, 400]]], ["a fatura diminuiu 100", [[1160, 300]]]] as const) {
      const r = await manda(t, MAIS100, quem);
      assert.match(r.texto, /De qual cartão é a fatura que mudou R\$ 100,00: Nubank ou Loja Azul\?/, onde);
      for (const [i, certo] of certos.entries()) {
        const f = await manda(r.botoes![i].texto, null, quem);
        assert.deepEqual([await fatura(quem), await fatura(quem, "2026-12", "c1")], certo, `${onde}: ${r.botoes![i].texto} → ${f.texto}`);
        await manda("desfazer", null, quem);
        assert.equal(await foto(quem), antes, onde);
      }
    }
    const r = await manda("a fatura aumentou 100", MAIS100, quem);
    for (const _ of [1, 2]) await manda(r.botoes![1].texto, null, quem);
    assert.deepEqual([await fatura(quem), await fatura(quem, "2026-12", "c1")], [1260, 400], `${onde}: tocado duas vezes`);
  });
});

test("a fatura que é conta fixa, sem cartão no app: aumentou 100 muda só este mês, e não vira pergunta do vencimento", async () => {
  await todos("conta fixa", (d) => {
    delete (d.settings as { cartao?: unknown }).cartao;
    d.recurring = [{ id: 7, conta: "Fatura do cartão", valor: 1260, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 28, ordem: 7 }] as never;
  }, async (quem, onde) => {
    const antes = await foto(quem);
    for (const a of [[cartao({ valor: 100 })], null]) {
      const r = await manda("a fatura aumentou 100", a, quem), d = await dela(quem);
      assert.deepEqual([d.recurring[0].valor, d.recurring[0].valoresMes, d.cartaoPendente], [1260, { "2026-12": 1360 }, undefined], `${onde}: ${r.texto}`);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, onde);
    }
  });
});

test("o cartão ainda sem nome, e ela diz o banco: é ele, o total troca (antes dobrava) e ele ganha o nome", async () => {
  await todos("sem nome", (d) => { informada(d, 1260); delete (d.settings.cartao as { nome?: string }).nome; }, async (quem, onde) => {
    const antes = await foto(quem);
    for (const [t, valor, certo] of [["o nubank fechou em 1.435,20 esse mês", 1435.2, 1435.2], ["a fatura do nubank aumentou 100", 100, 1360]] as const) {
      const r = await manda(t, [cartao({ valor, descricao: "Nubank" })], quem);
      assert.deepEqual([await fatura(quem), (await dela(quem)).settings.cartao?.nome], [certo, "Nubank"], `${onde}: ${r.texto}`);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, onde);
    }
  });
});

// ── o total só é trocado quando a frase diz que é o total daquele cartão; na dúvida, pergunta e não muda nada (30/12) ──
const DEU = /A fatura de dezembro está com R\$ 1\.260,00 aqui\. Quanto ela deu no total\?.*Ainda não mudei nada/, nomes = async (quem: string) => { const s = (await dela(quem)).settings; return [s.cartao?.nome ?? null, (s.cartoes ?? []).map((x) => x.nome)]; };
const semNome = (d: Doc) => { informada(d, 1260); delete (d.settings.cartao as { nome?: string }).nome; }, INTER = [cartao({ valor: 300, descricao: "Inter" })];

test("acréscimo dito com outra palavra soma, com o cérebro e sem ele: juros, anuidade, +100, esqueci 100 (antes virava o total)", async () => {
  await todos("acréscimo", (d) => informada(d, 1260), async (quem, onde) => {
    const antes = await foto(quem);
    for (const [t, valor, certo] of [["acrescentaram 100 na minha fatura", 100, 1360], ["+100 na fatura", 100, 1360], ["cobraram 100 de juros na fatura", 100, 1360], ["veio anuidade de 50 na fatura", 50, 1310], ["a fatura fechou com 100 de acréscimo", 100, 1360],
      ["esqueci 100 na fatura", 100, 1360], ["faltou contar 100 na fatura", 100, 1360], ["joga 100 na fatura", 100, 1360]] as const) for (const a of [[cartao({ valor })], null]) {
      const r = await manda(t, a, quem), caso = `${onde}, ${a ? "com" : "sem"} o cérebro: ${t} → ${r.texto}`;
      assert.equal(await fatura(quem), certo, caso);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, `${caso}: desfazer`);
    }
    // compra posta na fatura e duas compras somadas por quem leu
    for (const [t, valor, certo] of [["50 de mercado na fatura", 50, 1310], ["comprei mais 2 coisas no cartão, 50 e 30", 80, 1340]] as const) {
      const r = await manda(t, [cartao({ valor })], quem);
      assert.equal(await fatura(quem), certo, `${onde}: ${t} → ${r.texto}`);
      await manda("desfazer", null, quem);
    }
  });
});

test("o que não é o total nem uma diferença clara pergunta quanto deu, sem mudar nada, e o número sozinho responde", async () => {
  await todos("sobra", (d) => informada(d, 1260), async (quem, onde) => {
    const antes = await foto(quem);
    for (const [t, valor] of [["tira o netflix da fatura", 55], ["o mínimo da fatura é 180", 180], ["parcelei a fatura em 3x de 450", 450], ["parcelei 700 da fatura", 700], ["passa 200 da fatura pra janeiro", 200], ["a fatura fechou 100 de um jeito que ninguém entende", 100], ["300 cartão", 300]] as const) {
      const r = await manda(t, [cartao({ valor })], quem);
      assert.match(r.texto, DEU, `${onde}: ${t}`);
      assert.equal(await foto(quem), antes, `${onde}: ${t}`);
    }
    const r = await manda("1.205", null, quem);
    assert.equal(await fatura(quem), 1205, `${onde}: ${r.texto}`);
    assert.equal((await dela(quem)).bills.length, 1, `${onde}: o número virou um gasto`);
    await manda("desfazer", null, quem);
    // da metade para cima, o valor solto é o total
    await manda("1300 cartão", [cartao({ valor: 1300 })], quem);
    assert.equal(await fatura(quem), 1300, onde);
  });
});

test("sem o cérebro, tirar da fatura o que não está nela não apaga o total; o que está nela sai, e apagar a fatura continua valendo", async () => {
  await todos("tira", (d) => informada(d, 1260), async (quem, onde) => {
    const antes = await foto(quem);
    for (const t of ["tira o netflix da fatura", "apaga a fatura do inter", "o mínimo da fatura é 180", "parcelei a fatura em 3x de 450", "passa 200 da fatura pra janeiro"]) {
      const r = await manda(t, null, quem);
      assert.equal(await fatura(quem), 1260, `${onde}: ${t} → ${r.texto}`);
      await prepara(quem, (d) => informada(d, 1260));
    }
    assert.equal(await foto(quem), antes, onde);
    await manda("apaga a fatura", null, quem);
    assert.equal(await fatura(quem), 0, onde);
  });
  await todos("tira a compra", (d) => { informada(d, 1260, 55); d.bills.push(compra(55, 10, "Netflix", 55) as never); }, async (quem, onde) => {
    const r = await manda("tira o netflix da fatura", null, quem);
    assert.deepEqual((await dela(quem)).bills.map((b) => b.id), [50], `${onde}: ${r.texto}`);
  });
});

test("a do inter tá 300, com um cartão sem nome já em 1.260: pergunta se é o mesmo, e cada resposta acerta sem somar duas vezes", async () => {
  await todos("outro nome", semNome, async (quem, onde) => {
    const antes = await foto(quem), pergunta = async () => {
      const r = await manda("a do inter tá 300", INTER, quem);
      assert.match(r.texto, /A fatura de R\$ 300,00 do Inter é do cartão que já está aqui com R\$ 1\.260,00, ou é de outro\? Ainda não mudei nada/, onde);
      assert.deepEqual(r.botoes?.map((b) => b.titulo), ["É o mesmo", "É outro"], onde);
      assert.equal(await foto(quem), antes, onde);
      return r.botoes!;
    };
    for (const [n, escrito, total, nome] of [[0, "é o mesmo", 300, "Inter"], [1, "é outro", 1560, null], [1, "é outro cartão", 1560, null]] as const) for (const resposta of [null, escrito]) {
      const b = await pergunta(), texto = resposta ?? b[n].texto, r = await manda(texto, null, quem);
      assert.deepEqual([await fatura(quem), (await nomes(quem))[0]], [total, nome], `${onde}: ${texto} → ${r.texto}`);
      if (!resposta) { await manda(texto, null, quem); assert.equal(await fatura(quem), total, `${onde}: tocado duas vezes`); await manda("desfazer", null, quem); }
      await prepara(quem, semNome);
    }
    // com o mês dito, também pergunta: o cartão daqui pode ser outro
    const m = await manda("a fatura do inter de dezembro é 300", null, quem);
    assert.deepEqual([await foto(quem), m.botoes?.map((b) => b.titulo)], [antes, ["É o mesmo", "É outro"]], `${onde}: ${m.texto}`);
    await manda(m.botoes![1].texto, null, quem);
    assert.equal(await fatura(quem), 1560, onde);
    await prepara(quem, semNome);
    // o botão não gasta uma chamada ao cérebro
    const { texto } = (await pergunta())[0];
    // nem quando ela toca muito depois, com a pergunta já esquecida
    await (await loja()).mutateDe(quem, (d) => { delete d.esperando; });
    for (const vez of ["uma vez", "duas vezes"]) { await manda(texto, INTER, quem); assert.deepEqual([await fatura(quem), chamadas], [300, 0], `${onde}: ${vez}`); }
  });
});

test("o outro cartão nunca apaga o primeiro: com a palavra outro, com duas faturas na mesma mensagem, com as datas e sem elas", async () => {
  await todos("outro", semNome, async (quem, onde) => {
    const antes = await foto(quem), um = (valor: number, descricao: string | null = null) => cartao({ valor, descricao });
    for (const [t, a, total, nome] of [
      ["meu outro cartão, o inter, fechou em 300", INTER, 1560, null], ["meu outro cartão fechou em 300", [um(300)], 1560, null], ["o segundo cartão deu 300", [um(300)], 1560, null],
      ["tenho dois cartões, um 1300 e o outro 300", [um(1300), um(300)], 1600, null], ["o nubank fechou em 1.435,20 e o inter em 300", [um(1435.2, "Nubank"), um(300, "Inter")], 1435.2, "Nubank"], ["o inter fechou em 300 e o nubank em 1.435,20", [um(300, "Inter"), um(1435.2, "Nubank")], 1435.2, "Nubank"],
    ] as const) {
      const r = await manda(t, [...a], quem);
      assert.deepEqual([await fatura(quem), (await nomes(quem))[0]], [total, nome], `${onde}: ${t} → ${r.texto}`);
      if (nome) assert.match(r.texto, /Para o cartão Inter, me diga o fechamento e o vencimento juntos/, `${onde}: ${t}`);
      await manda("desfazer", null, quem);
      assert.equal(await foto(quem), antes, `${onde}: ${t}: desfazer`);
    }
    // quase o mesmo valor é o mesmo cartão, sem perguntar; e com as datas dele, é um cartão novo ao lado
    await manda("o nubank fechou em 1.435,20", [um(1435.2, "Nubank")], quem);
    assert.deepEqual([await fatura(quem), await nomes(quem)], [1435.2, ["Nubank", []]], onde);
    await manda("o outro cartão, o inter, fecha dia 5, vence dia 15 e tá 300", [cartao({ valor: 300, descricao: "Inter", dia: 5, vencimento: 15 })], quem);
    const outro = (await dela(quem)).settings.cartoes?.[0];
    assert.deepEqual([await fatura(quem), outro?.nome, await fatura(quem, "2026-12", outro?.id)], [1435.2, "Inter", 300], onde);
  });
  await todos("dois de uma vez", (d) => { delete (d.settings as { cartao?: unknown }).cartao; }, async (quem, onde) => {
    const r = await manda("tenho dois cartões, um 650 fecha 28 vence 4, o outro 300 fecha 5 e vence 12", [cartao({ valor: 650, dia: 28, vencimento: 4 }), cartao({ valor: 300, dia: 5, vencimento: 12 })], quem), outro = (await dela(quem)).settings.cartoes?.[0];
    assert.deepEqual([await fatura(quem, "2027-01"), outro ? await fatura(quem, "2026-12", outro.id) : 0], [650, 300], `${onde}: ${r.texto}`);
  });
});

test("o cartão anotado sem nome e sem o cérebro, e depois a do inter tá 300: a de 650 fica até ela responder", async () => {
  await todos("começo", (d) => { delete (d.settings as { cartao?: unknown }).cartao; }, async (quem, onde) => {
    await manda("a fatura tá 650, fecha 28 e vence 4", null, quem);
    assert.equal(await fatura(quem, "2027-01"), 650, onde);
    const r = await manda("a do inter tá 300", INTER, quem);
    assert.equal(await fatura(quem, "2027-01"), 650, `${onde}: ${r.texto}`);
    await manda(r.botoes!.find((b) => b.titulo === "É outro")!.texto, null, quem);
    assert.equal(await fatura(quem, "2027-01"), 950, onde);
  });
});

test("dois cartões com o nome quase igual: a fatura de um mês dito vai para o cartão dito, e na dúvida pergunta (antes apagava a do outro)", async () => {
  const dois = (a: string, b: string) => (d: Doc) => { informada(d, 1260); d.settings.cartao!.nome = a; d.settings.cartoes = [{ id: "c1", nome: b, fechamento: 5, vencimento: 15, limite: null, desde: "2026-10-01" }] as never; };
  for (const [a, b] of [["Itaú", "Itaú Black"], ["Nubank", "Nubank PJ"], ["Cartão", "Cartão 2"], ["Itaú Black", "Itaú"], ["Itaú Black", "Itaú Click"]]) await todos(`${a} e ${b}`, dois(a, b), async (quem, onde) => {
    const as = async () => [await fatura(quem), await fatura(quem, "2026-12", "c1")];
    for (const t of [`a fatura do ${b} de dezembro é 300`, `fatura do cartão ${b} de dezembro 300`]) {
      const r = await manda(t, null, quem);
      assert.deepEqual(await as(), [1260, 300], `${onde}: ${t} → ${r.texto}`);
      await prepara(quem, dois(a, b));
    }
    await manda(`fatura do cartão ${a} de dezembro 1.400`, null, quem);
    assert.deepEqual(await as(), [1400, 0], onde);
  });
  await todos("Itaú, com dois Itaú", dois("Itaú Black", "Itaú Click"), async (quem, onde) => {
    for (const t of ["a fatura do itaú de dezembro é 300", "próxima fatura do itaú 300"]) {
      const antes = await foto(quem), r = await manda(t, null, quem);
      assert.match(r.texto, /De qual cartão é a fatura de R\$ 300,00: Itaú Black ou Itaú Click\? Ainda não mudei nada/, `${onde}: ${t}`);
      assert.equal(await foto(quem), antes, `${onde}: ${t}`);
      await manda(r.botoes![1].texto, null, quem);
      assert.deepEqual([await fatura(quem), await fatura(quem, "2026-12", "c1")], [1260, 300], `${onde}: ${r.botoes![1].texto}`);
      await prepara(quem, dois("Itaú Black", "Itaú Click"));
    }
  });
  // a pergunta do total também volta para o cartão certo
  await todos("o número sozinho", dois("Itaú", "Itaú Black"), async (quem, onde) => {
    await manda("fatura do cartão Itaú Black de dezembro 900", null, quem);
    const r = await manda("a fatura do cartão Itaú Black de dezembro veio 200 a mais que mês passado", null, quem);
    assert.match(r.texto, /Quanto ela deu no total\?/, onde);
    await manda("1.100", null, quem);
    assert.deepEqual([await fatura(quem), await fatura(quem, "2026-12", "c1")], [1260, 1100], onde);
  });
});

// O botão que soma leva o total pronto e a diferença: com duas perguntas abertas, o segundo toque apagava o que o primeiro tinha somado
test("duas perguntas abertas: o segundo toque soma no que o primeiro deixou, e o toque repetido não soma de novo", async () => {
  const semNome = (d: Doc) => { informada(d, 1260); delete d.settings.cartao!.nome; }, um = (d: Doc) => { informada(d, 1260); d.settings.cartao!.nome = "Nubank"; };
  const doisCartoes = (d: Doc) => { um(d); d.settings.cartoes = [{ id: "c1", nome: "Inter", fechamento: 5, vencimento: 15, limite: null, desde: "2026-10-01" }] as never; };
  const A: [string, unknown[]] = ["a do renner tá 410", [cartao({ valor: 410, descricao: "Renner" })]], B: [string, unknown[]] = ["a do c6 tá 95", [cartao({ valor: 95, descricao: "C6" })]];
  const C: [string, unknown[]] = ["a fatura aumentou 410", [cartao({ valor: 410 })]], D: [string, unknown[]] = ["tira 95 da fatura", [cartao({ valor: 95 })]];
  for (const [nome, prep, p, q, botao, final] of [
    ["outro cartão", semNome, A, B, "É outro", 1765], ["dois cartões", doisCartoes, C, D, "Nubank", 1575], ["já paga", (d: Doc) => { um(d); d.faturasPagas = { "2026-12": true }; }, C, D, "Dezembro", 1575],
  ] as const) for (const ordem of [[0, 1], [1, 0]]) await todos(nome, prep, async (quem, onde) => {
    const perguntas = [await manda(p[0], p[1] as unknown[], quem), await manda(q[0], q[1] as unknown[], quem)];
    assert.equal(await fatura(quem), 1260, onde);
    const toca = (i: number) => manda(perguntas[i].botoes!.find((b) => b.titulo === botao)!.texto, null, quem);
    await toca(ordem[0]);
    const primeiro = await fatura(quem);
    await toca(ordem[0]);
    assert.equal(await fatura(quem), primeiro, `${onde}: tocado duas vezes`);
    const r = await toca(ordem[1]);
    assert.equal(await fatura(quem), final, `${onde}: ${r.texto}`);
    await manda("desfazer", null, quem);
    assert.equal(await fatura(quem), primeiro, `${onde}: desfazer`);
  });
  // a compra anotada entre a pergunta e o toque continua contando
  await todos("compra no meio", semNome, async (quem, onde) => {
    const r = await manda(A[0], A[1], quem);
    await (await loja()).mutateDe(quem, (d) => { d.bills.push(compra(60, 9, "Mercado", 80) as never); });
    await manda(r.botoes![1].texto, null, quem);
    assert.equal(await fatura(quem), 1750, onde);
  });
});

// "Quanto ela deu no total?" e só o valor do que saiu dela ("55"): trocava a fatura inteira por R$ 55,00
test("o número bem menor que a fatura, depois de 'Quanto ela deu no total?': confirma uma vez antes de trocar", async () => {
  const PEDE = /^A fatura toda deu R\$ 55,00\? Aqui ela está com R\$ 873,40\. Ainda não mudei nada\./;
  for (const cerebro of [false, true]) for (const [resposta, final] of [["sim", 55], ["botão 0", 55], ["55", 55], ["botão 1", 873.4], ["não", 873.4], ["820", 820], ["deixa como está", 873.4]] as const) await todos(`${cerebro ? "com" : "sem"} o cérebro, ${resposta}`, (d) => informada(d, 873.4), async (quem, onde) => {
    const antes = await foto(quem), q = await manda("tira o netflix da fatura", [cartao({ valor: 55 })], quem);
    assert.match(q.texto, /está com R\$ 873,40 aqui\. Quanto ela deu no total\?/, onde);
    const r = await manda("55", cerebro ? [] : null, quem);
    assert.match(r.texto, PEDE, onde); assert.equal(await foto(quem), antes, onde);
    assert.deepEqual(r.botoes?.map((b) => b.titulo.replace(/\u00a0/g, " ")), ["Sim, deu R$ 55,00", "Não, deixa assim"], onde);
    const k = resposta.match(/^botão (\d)$/)?.[1], f = await manda(k ? r.botoes![Number(k)].texto : resposta, cerebro ? [{ ...cartao({ valor: final }), tipo: "cartao" }] : null, quem);
    assert.equal(await fatura(quem), final, `${onde}: ${f.texto}`);
    if (final === 873.4) assert.equal(await foto(quem), antes, onde);
  });
  // metade ou mais: troca direto, como antes
  await todos("440", (d) => informada(d, 873.4), async (quem, onde) => {
    await manda("tira o netflix da fatura", [cartao({ valor: 55 })], quem); await manda("440", null, quem); assert.equal(await fatura(quem), 440, onde);
  });
});
// a mesma pergunta, respondida com mais alguma coisa: "foi só uma parte, ainda falta 700" anotava um gasto de R$ 700,00 ("Parte e ainda falta")
for (const [resposta, final, outros = [], pergunta] of [
  ["sim, 55", 55], ["sim, não falta nada", 55], ["sim, desconto de 818,40", 55], ["sim, e mercado 45", 55, ["Mercado 45"]], ["não, foi só uma parte", 873.4], ["não, foi só uma parte, faltam 300", 873.4], ["foi só uma parte, ainda falta 700", 873.4], ["não, faltam 300", 873.4],
  ["não, 820", 820], ["não, e gastei 20 na farmácia", 873.4, ["Farmácia 20"]], ["sim, minha irmã paga 818,40", 55], ["sim, faltam 300", 873.4, [], true], ["sim, tive estorno de 100", 873.4, [], true], ["sim, o resto dia 25", 873.4, [], true],
] as [string, number, string[]?, boolean?][]) test(`"A fatura toda deu R$ 55,00?" e "${resposta}": ${final}${outros.length ? ` e ${outros[0]}` : ""}${pergunta ? ", e pergunta de novo" : ""}`, async () => {
  for (const cerebro of [false, true]) await todos(cerebro ? "com o cérebro" : "sem o cérebro", (d) => informada(d, 873.4), async (quem, onde) => {
    await manda("tira o netflix da fatura", [cartao({ valor: 55 })], quem); await manda("55", cerebro ? [] : null, quem);
    const eram = new Set((await dela(quem)).bills.map((b) => b.id)), r = await manda(resposta, cerebro ? [] : null, quem), em = `${onde} → ${r.texto}`;
    assert.deepEqual([await fatura(quem), (await dela(quem)).bills.filter((b) => !eram.has(b.id) && !b.ajusteFatura).map((b) => `${b.conta} ${b.valor}`)], [final, outros], em);
    if (pergunta) { assert.match(r.texto, /^A fatura toda deu R\$ 55,00\? Aqui ela está com R\$ 873,40\. Ainda não mudei nada\./, em); await manda("sim", cerebro ? [] : null, quem); assert.equal(await fatura(quem), 55, em); }
  });
});
// "não sobrou nada" e "não falta mais nada né" trocavam a fatura de R$ 873,40 por R$ 55,00
test("a mesma pergunta, e ela pergunta de volta ou desabafa: a fatura fica como está, e nada é anotado", async () => {
  for (const frase of ["sim, 55?", "sim, não falta nada né", "não falta mais nada né", "não sobrou nada", "não sobrou dinheiro", "sobrou 700", "ainda falta 700 né", "foi só uma parte, ainda falta 700?", "acho que falta 300", "será que falta 700", "é a fatura toda?", "que fatura?", "por que 55?"]) for (const cerebro of [false, true]) await todos(cerebro ? "com o cérebro" : "sem o cérebro", (d) => informada(d, 873.4), async (quem, onde) => {
    await manda("tira o netflix da fatura", [cartao({ valor: 55 })], quem); await manda("55", cerebro ? [] : null, quem);
    const antes = await foto(quem), r = await manda(frase, cerebro ? [] : null, quem); assert.equal(await foto(quem), antes, `${onde}: ${frase} → ${r.texto}`);
  });
});
// "sim?" e "deu 55?" trocavam a fatura de R$ 873,40 por R$ 55,00: pergunta não grava. Com "tá?" ou "ok?" no fim, a resposta é ela
test("a mesma pergunta, respondida com outra pergunta: a fatura não muda, e o sim de depois ainda vale", async () => {
  const PERGUNTAS = ["sim?", "deu 55?", "55?", "foi?", "isso?", "isso mesmo?", "foi 55 mesmo?", "deu 55 reais?", "certo?", "pode?", "ok?", "deu?", "é 55?"], VALEM = ["sim, tá?", "sim, ok?", "deu 55"];
  for (const cerebro of [false, true]) for (const frase of [...PERGUNTAS, ...VALEM]) await todos(cerebro ? "com o cérebro" : "sem o cérebro", (d) => informada(d, 873.4), async (quem, onde) => {
    await manda("tira o netflix da fatura", [cartao({ valor: 55 })], quem); await manda("55", cerebro ? [] : null, quem);
    const antes = await foto(quem), r = await manda(frase, cerebro ? [] : null, quem), em = `${onde}: ${frase} → ${r.texto}`;
    if (VALEM.includes(frase)) return assert.equal(await fatura(quem), 55, em);
    assert.equal(await foto(quem), antes, em); assert.doesNotMatch(r.texto, /^(?:Anotad|Atualiz|Pronto)/, em);
    { await manda("sim", cerebro ? [] : null, quem); assert.equal(await fatura(quem), 55, `${em}, e depois sim`); }
  });
});
test("mensagem gigante: o fim do botão \"(+410)\" não relê o texto a cada espaço", async () => {
  const { SOMA_DO_BOTAO } = await import("../src/lib/parser");
  assert.deepEqual("fatura de janeiro 1.130 (+410)".match(SOMA_DO_BOTAO)?.slice(1), ["+", "410"]);
  assert.deepEqual("fatura do Nubank de janeiro 1.130,50 (-1.095,20)".match(SOMA_DO_BOTAO)?.slice(1), ["-", "1.095,20"]);
  for (const x of ["fatura de janeiro 1.130", "uber 25 (+410)", "fatura de janeiro\nuber 25 (+410)", "a fatura (+410) subiu", "minhafatura 1.130 (+410)"]) assert.equal(x.match(SOMA_DO_BOTAO), null, x);
  const grande = "me explica a fatura com calma ".repeat(13_000), t = performance.now();
  assert.equal(SOMA_DO_BOTAO.test(grande), false);
  assert.ok(performance.now() - t < 1_000, `levou ${Math.round(performance.now() - t)} ms`);
});
