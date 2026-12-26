// Quando não há ninguém para pensar, o app só anota o que está claro; e as conversas de duas mensagens ("foi no cartão",
// "3.500" depois de "quanto custa?") continuam a mesma história. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clara-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-14"; // segunda
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | { status: number };
/** o Claude de mentira: responde o que o teste mandar, um pedido de cada vez, e guarda o que recebeu */
async function comClaude<R>(saidas: Saida[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const original = globalThis.fetch;
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const s = saidas[Math.min(pedidos.length - 1, saidas.length - 1)] as any;
    if (s.status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: s.status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: pedidos[pedidos.length - 1].model, content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = original; }
}
// fora do Claude de mentira, nada sai para a internet
globalThis.fetch = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
let n = 0;
async function comPessoa<R>(fn: (f: { manda: (t: string, agora?: Date) => Promise<any>; ler: () => Promise<any> }) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `clara${n}`, `senha-viva-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.nextId = 50;
      extra?.(d);
    });
    let k = 0;
    return fn({ manda: (t, agora) => runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: agora ?? new Date(AGORA.getTime() + ++k * 60_000) }), ler: readDoc });
  });
}
const limpo = (r: any) => String(r.reply).replace(/ /g, " ");

import { anotacaoClara, lerComCerteza, valoresDaFrase } from "../src/lib/anotacaoClara";
import { contaEPergunta, emendaDoCartao, fechouACompra } from "../src/lib/compraNaDuvida";
import { compraSemPreco, numeroQueNaoEDinheiro } from "../src/lib/conversaLivre";
import { lerFontesInteiro } from "../src/lib/fontes";
import { parseMessage } from "../src/lib/parser";
import { valorInventado } from "../src/lib/quadro";

const ler = (t: string) => parseMessage(t, HOJE);
const certo = (t: string) => lerComCerteza(t, ler(t), ler);
const resumo = (t: string) => certo(t)?.map((i: any) => [i.kind, i.descricao ?? i.de ?? i.conta ?? "", i.valor]);

test("anota sozinho só o que está claro", () => {
  for (const [t, esperado] of [
    ["padaria 14", [["gasto", "Padaria", 14]]],
    ["gastei uns 50 na feira", [["gasto", "Feira", 50]]],
    ["almoco 22 janta 35 e uber 18,90", [["gasto", "Almoco", 22], ["gasto", "Janta", 35], ["gasto", "Uber", 18.9]]],
    ["xerox 7,50 busao 9,60 e rango 18", [["gasto", "Xerox", 7.5], ["gasto", "Busao", 9.6], ["gasto", "Rango", 18]]],
    ["coloca 300 na reserva do hotel", [["gasto", "Reserva do hotel", 300]]],
    ["o bico deu 200", [["recebimento", "Bico", 200]]],
  ] as [string, unknown][]) assert.deepEqual(resumo(t), esperado, t);
  // dito por extenso
  assert.equal((certo("faturei quatrocentos e vinte hj")![0] as any).valor, 420);
  // o que ela contou e o que já saiu, na mesma frase
  assert.deepEqual(certo("recebi 2800 mas ja gastei 900")!.map((i: any) => [i.kind, i.valor]), [["recebimento", 2800], ["gasto", 900]]);
  // duas unidades num preço só
  assert.deepEqual(certo("comprei 2 pastel 16")!.map((i: any) => i.valor), [16]);
});

test("na dúvida, pergunta: nada vai errado para as contas", () => {
  for (const t of ["esse mês vem 500", "o seu zé pagou os 45", "comprei 3 camisas de 60", "meu pai deposita 400 pra mim", "13o", "recebo toda quinzena 1400", "gastei 45 no lanche, 30 de uber e a geladeira pifou, o técnico vem sexta ver quanto fica"]) assert.equal(certo(t), null, `${t} → ${JSON.stringify(ler(t))}`);
  assert.deepEqual(valoresDaFrase("dia 15 às 14h paguei 30 em 3x de 10"), [30, 10]);
  assert.equal(anotacaoClara("almoço 28 janta 35", [{ kind: "gasto", valor: 28, descricao: "Almoço", data: HOJE, noCartao: false } as any]), false);
  for (const t of ["meu score é 620", "meu numero da sorte é 7", "minha conta termina em 5678"]) assert.ok(numeroQueNaoEDinheiro(t), t);
  assert.equal(numeroQueNaoEDinheiro("meu almoço foi 20"), null);
});

test("receber por semana ou por quinzena, sem o dia: conta o mês inteiro", () => {
  const f = (t: string) => { const x = lerFontesInteiro(t)?.fontes[0]; return x && [x.nome, x.de, x.ate]; };
  assert.deepEqual(f("recebo 350 por semana"), ["Pagamento da semana", 1400, 1400]);
  assert.deepEqual(f("tiro de 300 a 500 por semana"), ["Pagamento da semana", 1200, 2000]);
  assert.deepEqual(f("recebo toda quinzena 1400"), ["Pagamento da quinzena", 2800, 2800]);
  assert.deepEqual(f("recebo por plantão, 220 cada, faço uns 6 por mês"), ["Plantão", 1320, 1320]);
  assert.equal(lerFontesInteiro("gasto 80 por semana com feira"), null);
});

test("não é \"posso gastar?\": viver com, receber, guardar, 13º e aposta", () => {
  for (const t of ["consigo viver com 50 por dia?", "e se eu receber 2 mil de comissão?", "e se eu usar o 13?", "consigo guardar 100 por mês?", "e se eu der 1000 de entrada?", "posso apostar 100 no tigrinho?"]) assert.ok(!ler(t).some((i) => i.kind === "possoGastar"), t);
  assert.deepEqual(ler("posso gastar 200 num jantar?").map((i) => i.kind), ["possoGastar"]);
});

test("quer comprar e não disse o preço: pergunta, e o valor sozinho responde", async () => {
  assert.equal(compraSemPreco("posso comprar um ps5?"), "o ps5");
  assert.equal(compraSemPreco("Dá pra trocar de celular agora?"), "celular");
  assert.equal(compraSemPreco("posso comprar um iphone 16?"), "o iphone 16");
  for (const t of ["posso comprar um lanche 16?", "posso comprar uma tv de 2000?", "quero comprar mais coisas", "posso pagar a luz?", "quero comprar mas tenho medo"]) assert.equal(compraSemPreco(t), null, t);
  await comPessoa(async ({ manda, ler }) => {
    const r = await manda("posso comprar um ps5?");
    assert.match(limpo(r), /Quanto custa o ps5\?/);
    const d = await manda("uns 3500");
    assert.match(limpo(d), /R\$ 3\.500,00/); assert.ok(d.coordenador, limpo(d));
    const doc = await ler();
    assert.equal(doc.bills.length, 0, "não virou gasto"); assert.equal(doc.esperando, undefined);
  });
  // falou de outra coisa no meio: o número volta a ser um gasto comum
  await comPessoa(async ({ manda, ler }) => {
    await manda("posso comprar um ps5?");
    await manda("padaria 14");
    assert.equal((await ler()).bills.length, 1);
  });
});

test("\"foi no cartão\" e \"em 3x\" emendam o gasto que acabou de ser anotado, uma vez só", async () => {
  assert.deepEqual(emendaDoCartao("foi no cartão"), { noCartao: true, parcelas: null });
  assert.equal(emendaDoCartao("em 3x")?.parcelas, 3);
  assert.equal(emendaDoCartao("mercado no cartão"), null);
  await comPessoa(async ({ manda, ler }) => {
    await manda("mercado 90"); await manda("foi no cartão");
    let d = await ler();
    assert.deepEqual(d.bills.map((b: any) => [b.conta, b.valor, Boolean(b.noCartao)]), [["Mercado", 90, true]]);
    await manda("em 3x");
    d = await ler();
    assert.equal(d.bills.filter((b: any) => b.conta === "Mercado").length, 1, "não repete");
  });
});

test("conta e pergunta na mesma mensagem: anota o que contou e responde", async () => {
  const x = contaEPergunta("recebo 1.800 dia 5 e pago 700 de aluguel, posso comprar um celular de 1.000?");
  assert.ok(x); assert.match(x!.pergunta, /posso comprar um celular/); assert.match(x!.conta, /700 de aluguel/);
  assert.equal(contaEPergunta("posso comprar um celular de 1.000 em 10x sem juros?"), null);
});

test("valor que ninguém disse não vira lançamento", () => {
  const sabe = { quadro: "Livre no mês: R$ 245,00. Aluguel R$ 1.300,00 dia 10.", mensagem: "paguei o mercado e a farmácia", conversa: "" };
  assert.equal(valorInventado(87.4, sabe), true);
  assert.equal(valorInventado(1300, sabe), false, "é o valor da conta que ela tem");
  assert.equal(valorInventado(45, { ...sabe, mensagem: "gastei 45 no mercado" }), false);
  assert.equal(valorInventado(120, { ...sabe, mensagem: "3 camisas de 40" }), false, "a soma do que ela disse");
});

test("sem ninguém para pensar, aposta, guardar por mês e um dinheiro desconhecido têm resposta que faz sentido", async () => {
  await comPessoa(async ({ manda, ler }) => {
    assert.match(limpo(await manda("posso apostar 100 no tigrinho?")), /a casa ganhar/);
    assert.match(limpo(await manda("consigo guardar 100 por mês?")), /Neste mês cabe/);
    assert.match(limpo(await manda("e a participação, quando vem?")), /Desse eu ainda não sei: \*participação\*/);
    assert.match(limpo(await manda("me avisa um dia antes do aluguel vencer")), /já aviso antes de vencer/);
    const d = await ler();
    assert.equal(d.bills.length, 0); assert.equal(d.incomes.length, 1);
  });
});

test("salário em dois dias é certo: entra no mês, um ganho para cada dia", async () => {
  const f = (t: string) => lerFontesInteiro(t)?.fontes.map((x) => [x.nome, x.dias, x.de]);
  assert.deepEqual(f("recebo o salário em duas vezes, 40% dia 20 e 60% dia 5, total 2800"), [["Salário", [5], 1680], ["Salário (dia 20)", [20], 1120]]);
  assert.deepEqual(f("recebo 3000 em duas vezes, dia 5 e dia 20"), [["Salário", [5, 20], 1500]]);
  await comPessoa(async ({ manda, ler }) => {
    const r = limpo(await manda("recebo 1200 dia 5 e 1200 dia 20"));
    assert.match(r, /dia 5, R\$ 1\.200,00, todo mês/); assert.match(r, /dia 20, R\$ 1\.200,00, todo mês/); assert.match(r, /Livre no mês/);
    let d = await ler();
    assert.deepEqual(d.incomes.filter((i: any) => i.month === "2026-12" && !i.auto && i.tipo === "Fixo").map((i: any) => [i.descricao, i.ganhoManual, i.dia]), [["Salário", 1200, 5], ["Salário (dia 20)", 1200, 20]]);
    assert.equal((d.fontes ?? []).length, 0, "não conta duas vezes");
    await manda("recebi 1200 de salário"); await manda("recebi o salário");
    d = await ler();
    assert.equal(d.incomes.filter((i: any) => i.month === "2026-12" && i.tipo === "Fixo" && i.status === "Recebido").length, 2);
  }, (d) => { d.incomes = []; });
});

test("\"parcelei em 5x\" depois do conselho anota a compra de que se falava", async () => {
  const u = { descricao: "Ps5", preco: 3500, vezes: 10 };
  assert.equal(fechouACompra("parcelei em 5x", u), "comprei ps5 3500 em 5x no cartão");
  assert.equal(fechouACompra("comprei à vista", u), "comprei ps5 3500");
  assert.equal(fechouACompra("parcelei", u), "comprei ps5 3500 em 10x no cartão");
  for (const t of ["comprei pão", "vou comprar", "comprei um tênis 200", "peguei uber"]) assert.equal(fechouACompra(t, u), null, t);
  await comPessoa(async ({ manda, ler }) => {
    await manda("posso comprar um ps5 de 3500?"); await manda("parcelei em 5x");
    const d = await ler();
    assert.deepEqual(d.bills.map((b: any) => [b.conta, b.valor, b.noCartao, b.parcelas]).slice(0, 1), [["PS5", 3500, true, 5]]);
    assert.equal(d.ultimaCompra, undefined);
  });
});
