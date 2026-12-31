// Mudar o que ela já tem, pelo caminho inteiro da mensagem (mudancas.ts), com a API de mentira. Só no modo teste: para os outros o
// pedido ao cérebro e a resposta são os de sempre. As conversas comuns do revisor (conversas-comuns.json) não podem ouvir "não mudei
// nada": essa frase só sai do que o cérebro marcou, nunca das palavras dela nem dele. Dados inventados.
import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mudancas-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "1,1";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

const HOJE = "2026-12-12", AGORA = new Date("2026-12-12T15:00:00Z");
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
const acao = (x: Record<string, unknown>) => ({ tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, vencimento: null, hora: null, codigo_boleto: "", ...x });
type Saida = Partial<typeof nada> & { mudancas?: unknown[]; naoDeu?: string };
interface Corpo { model: string; system: { text: string; cache_control?: unknown }[]; messages: { role: string; content: string }[]; output_config: { format: { schema: { properties: Record<string, unknown> } } } }
/** o que o cérebro de mentira responde, uma por chamada (a última vale para as seguintes); null: fora do ar */
let respostas: (Saida | null)[] = [{}], parou = "end_turn", soLeve = false, pedidos: Corpo[] = [];
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  const b = JSON.parse(String(init.body)) as Corpo, r = respostas[Math.min(pedidos.length, respostas.length - 1)];
  pedidos.push(b);
  if (!r || (soLeve && /opus/.test(b.model))) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  // como a API de verdade: só vem o que o formato pede
  const tudo: Record<string, unknown> = { ...nada, mudancas: [], naoDeu: "", ...r }, props = b.output_config.format.schema.properties;
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(Object.fromEntries(Object.keys(props).map((k) => [k, tudo[k]]))) }], stop_reason: parou, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const loja = () => import("../src/lib/store");
let comum = "", TESTE = "";
/** A conta das conversas do revisor: salário, comissão, freela, aluguel, luz, uma meta e uma dívida. */
function preencher(d: Doc) {
  for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
  Object.assign(d, structuredClone(vazio), { semIniciativa: true, comecoFeito: "2026-10-01T12:00:00Z", passeioEm: "2026-10-01T12:00:00Z" });
  d.settings = { ...d.settings, comecoEm: "2026-10-01", perfil: "clt", recebe: "fixo" };
  d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null })) as never;
  const g = (id: number, descricao: string, v: number, status: "Recebido" | "Pendente", dia: number, tipo: "Outro" | "Fixo" = "Outro") => ({ id, month: "2026-12", descricao, tipo, valorSistema: null, ganhoManual: v, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia });
  d.incomes = [g(1, "Salário", 3000, "Recebido", 5), g(2, "Comissão", 800, "Pendente", 20), g(3, "Freela do Bruno", 500, "Pendente", 28)] as never;
  const c = (id: number, conta: string, valor: number, dia: number) => ({ id, conta, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa" as const, dia, ordem: id });
  d.recurring = [c(10, "Aluguel", 1200, 30), c(11, "Internet", 100, 15), c(12, "Luz", 180, 18), c(13, "Academia", 90, 10)] as never;
  d.recurringPaid = [{ recurringId: 11, month: "2026-12", pago: true }, { recurringId: 13, month: "2026-12", pago: true }] as never;
  d.bills = [{ id: 1, conta: "Uber", valor: 25, month: "2026-12", dia: 11, pago: true, tipo: "Variável", ordem: 1, categoria: "Transporte", noCartao: false, createdAt: "2026-12-11T12:00:00Z" }, { id: 2, conta: "iFood", valor: 80, month: "2026-12", dia: 9, pago: true, tipo: "Variável", ordem: 2, categoria: "Restaurante", noCartao: false, createdAt: "2026-12-09T12:00:00Z" }] as never;
  d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, prazo: "2027-07", atual: 500 }] as never;
  d.dividas = [{ id: 1, nome: "Banco", saldo: 4000, juros: 0.03, parcela: 400, em: "2026-11-01" }] as never;
  d.emprestimos = [{ id: 1, pessoa: "Rui", valor: 90, data: "2026-12-01", devolvido: 0, vence: "2026-12-22" }] as never;
  d.seq = { ...d.seq, income: 3, recurring: 13, bill: 2, meta: 1 };
}
let vazio: Doc;
beforeEach(async () => {
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  respostas = [{}]; parou = "end_turn"; soLeve = false; pedidos = [];
  const s = await loja();
  TESTE = s.TESTE; vazio = s.emptyDoc();
  if (!comum) {
    const { criarUsuario } = await import("../src/lib/usuarios"), r = await criarUsuario("Pessoa Comum", "comum1", "senha-da-pessoa-comum-1");
    if (!r.usuario) throw new Error(r.erro);
    comum = r.usuario.id;
  }
  await s.mutateDe(s.ADMIN, (d) => { delete d.escuta; d.ai = { model: "claude-opus-5-5", limitUsd: 100, periodo: "mensal", tetoPessoaUsd: 5 }; d.aiUsage = { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] }; delete d.saude; });
  for (const q of [comum, TESTE]) await s.mutateDe(q, preencher);
});
const zerar = async () => { const { mutateDe } = await loja(); pedidos = []; for (const q of [comum, TESTE]) await mutateDe(q, preencher); };
const manda = async (texto: string, r: Saida | null | (Saida | null)[] = {}, quem = TESTE, hoje = HOJE, source: "whatsapp" | "app" = "whatsapp") => {
  respostas = [r].flat(); pedidos = [];
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  return comUsuario(quem, () => runText(texto, { source, today: hoje, hora: 12, agora: hoje === HOJE ? AGORA : new Date(`${hoje}T15:00:00Z`) }));
};
const dela = async (quem = TESTE) => { const { readDocDe } = await loja(); return readDocDe(quem); };
/** o que é dela (o "Saldo do mês anterior" de um mês que nasceu é do app) */
const dados = (d: Doc) => JSON.stringify([d.incomes.filter((i) => !i.auto), d.bills, d.recurring, d.recurringPaid, d.metas, d.emprestimos, d.fontes]);
const linha = (itens: string | string[], campo: string, para: string, mais = {}) => ({ faz: "mudar", itens: [itens].flat(), campo, para, vale: "", desde: "", ...mais });
const liso = (t: string) => t.replace(/\u00a0/g, " ").replace(/\*/g, "");
const COMISSAO = "G2 Comissão", FREELA = "G3 Freela do Bruno", RUI = "E1 Rui";

test("no teste, o quadro não oferece uma frase para o que está em ITENS; fora dele, é o de sempre, e nada mais muda", async () => {
  // em 12/1: a reforma de janeiro passou do dia, e a comissão de dezembro ainda não caiu
  const { mutateDe } = await loja(), HOJE2 = "2027-01-12";
  for (const q of [comum, TESTE]) await mutateDe(q, (d) => { d.months.push({ key: "2027-01", guardado: null } as never); d.incomes.push({ ...d.incomes[1], id: 4, month: "2027-01", descricao: "Reforma da Ana", ganhoManual: 640, dia: 10, ordem: 4 } as never); });
  const FRASE = / Se já caiu, "comando": \*recebi [^*]+\*\./g, sem = (t: string) => t.split("\n\nITENS:")[0];
  await manda("e aí", { resposta: "Oi." }, comum, HOJE2);
  const fora = sem(pedidos[0].system[2].text);
  await manda("e aí", { resposta: "Oi." }, TESTE, HOJE2);
  const dentro = sem(pedidos[0].system[3].text);
  assert.deepEqual([fora.match(FRASE)?.length, dentro.match(/"comando": \*recebi/g)], [2, null], fora);
  assert.match(dentro, /Era para ter caído, e ela não disse se caiu: Reforma da Ana/); assert.match(dentro, /De dezembro, ainda não caiu aqui: Comissão/);
  assert.equal(dentro, fora.replace(FRASE, ""));
});

test("quem não está no modo teste: o pedido e o formato são os de sempre; no teste, entram a instrução e os itens", async () => {
  await manda("a comissão passou pra 900", { resposta: "Certo." }, comum);
  const fora = pedidos[0];
  await manda("a comissão passou pra 900", { resposta: "Certo." });
  const dentro = pedidos[0];
  assert.deepEqual(Object.keys(fora.output_config.format.schema.properties).filter((k) => /mudancas|naoDeu/.test(k)), []);
  assert.equal(fora.system.length, 3);
  assert.doesNotMatch(JSON.stringify(fora), /ITENS|mudancas|naoDeu/);
  // o que é dela também chega igual no teste: os dois primeiros blocos inteiros, e o do dia com os itens no fim
  assert.deepEqual([dentro.system[0], dentro.system[1]], [fora.system[0], fora.system[1]]);
  assert.equal(dentro.system.length, 4);
  assert.ok(dentro.system[3].text.startsWith(fora.system[2].text), "o bloco do dia mudou");
  assert.match(dentro.system[3].text, /\n\nITENS:\nG2 Comissão \| a receber \| 800 \| Dez\/26 \| dia 20\n/);
  assert.ok(dentro.output_config.format.schema.properties.mudancas && dentro.output_config.format.schema.properties.naoDeu);
  assert.ok(dentro.system.filter((b) => b.cache_control).length <= 4, "a API aceita no máximo 4 marcas de cache");
});

test("as conversas comuns do revisor: ninguém ouve 'não mexi em nada' sem motivo, e o modo teste responde o mesmo", async () => {
  const lista = JSON.parse(fs.readFileSync(path.join(__dirname, "conversas-comuns.json"), "utf8")) as [string, string | null, (Saida & { acoes?: Record<string, unknown>[] })?][];
  const falsas: string[] = [], outras: string[] = [], NADA = /n[ãa]o (?:mexi|mudei) (?:em )?nada|ainda n[ãa]o consigo mudar/i;
  for (const [msg, resposta, mais] of lista) {
    await zerar();
    const r = resposta === null ? null : { ...mais, resposta, ...(mais?.acoes ? { acoes: mais.acoes.map((a) => acao(a as Record<string, unknown>)) } : {}) };
    const fora = (await manda(msg, r, comum)).reply, dentro = (await manda(msg, r)).reply;
    if (NADA.test(fora) || NADA.test(dentro)) falsas.push(`${msg} → ${fora} // ${dentro}`);
    if (fora !== dentro) outras.push(`${msg} → ${fora} // ${dentro}`);
  }
  assert.ok(lista.length > 200);
  assert.deepEqual(falsas, []);
  assert.deepEqual(outras, []);
});

test("mudou: grava, conta de quanto para quanto, e 'desfazer' volta; quem deve a ela também", async () => {
  for (const [msg, m, certo, ficou] of [
    ["a comissão passou pra 900", [linha(COMISSAO, "valor", "900")], /^Mudei: Comissão: de R\$ 800,00 para R\$ 900,00\./, (d: Doc) => d.incomes.find((i) => i.id === 2)!.ganhoManual === 900],
    ["o bruno só acerta o freela em 10 de janeiro", [linha(FREELA, "mes", "2027-01-10")], /de 28 de dezembro para 10 de janeiro/, (d: Doc) => d.incomes.some((i) => /Freela/.test(i.descricao) && i.month === "2027-01" && i.dia === 10)],
    ["o rui me deu 40 dos 90", [{ ...linha(RUI, "", "40 caiu; resto"), faz: "dividir" }], /já voltaram R\$ 40,00, faltam R\$ 50,00, para 22 de dezembro/, (d: Doc) => d.emprestimos![0].devolvido === 40],
  ] as const) {
    await zerar();
    const antes = dados(await dela()), r = await manda(msg, { mudancas: [...m], resposta: "" });
    assert.match(liso(r.reply), certo, r.reply);
    assert.ok(ficou(await dela()), msg);
    assert.equal(pedidos.length, 1, "uma chamada só");
    const d = await dela();
    assert.equal(d.conversa.filter((x) => x.de === "voce").length, 1);
    assert.equal(d.conversa.at(-1)!.texto, r.reply);
    const volta = await manda("desfazer");
    assert.match(volta.reply, /[Dd]esf/);
    assert.equal(dados(await dela()), antes, `${msg}: ${volta.reply}`);
  }
});

test("a mesma resposta do cérebro, fora do modo teste, não muda nada: o campo nem existe lá", async () => {
  const antes = dados(await dela(comum)), r = await manda("a comissão passou pra 900", { mudancas: [linha(COMISSAO, "valor", "900")], resposta: "Entendi." }, comum);
  assert.equal(r.reply, "Entendi.");
  assert.equal(dados(await dela(comum)), antes);
});

test("a pergunta e o sim, o não e outro assunto, pela conversa", async () => {
  const pergunta = async () => { await zerar(); const r = await manda("acho que a comissão vai pra 900", { mudancas: [linha(COMISSAO, "valor", "900")] }); assert.match(r.reply, /^Ainda não mudei nada\./); assert.deepEqual(r.botoes!.map((b) => b.titulo), ["Pode mudar", "Deixa como está"]); return dados(await dela()); };
  for (const t of ["sim", "Pode mudar"]) {
    await pergunta();
    const r = await manda(t);
    assert.match(liso(r.reply), /^Mudei: Comissão: de R\$ 800,00 para R\$ 900,00/, t);
    assert.equal(pedidos.length, 0, "o sim não gasta leitura");
    assert.equal((await dela()).esperando, undefined);
  }
  for (const t of ["não", "Deixa como está"]) {
    const antes = await pergunta(), r = await manda(t);
    assert.match(r.reply, /ficou tudo como estava/, t);
    assert.equal(dados(await dela()), antes);
  }
  // outro assunto: quem lê recebe a pergunta no ESPERANDO, e nada muda sozinho
  const antes = await pergunta();
  assert.equal((await manda("e a viagem, dá pra ir em julho?", { resposta: "Dá sim, se você guardar todo mês." })).reply, "Dá sim, se você guardar todo mês.");
  assert.match(pedidos[0].system.at(-1)!.text, /O "sim" dela para uma mudança que ainda não foi feita: Comissão: de R\$ 800,00 para R\$ 900,00/);
  assert.equal(dados(await dela()), antes);
  // confirmou com as palavras dela: o mesmo plano não pergunta duas vezes
  await pergunta();
  assert.match(liso((await manda("isso mesmo, manda bala na comissão", { mudancas: [linha(COMISSAO, "valor", "900")] })).reply), /^Mudei: Comissão/);
});

test("naoDeu: a verdade no lugar da promessa, seja qual for a frase dele, e nada muda", async () => {
  for (const [msg, naoDeu, resposta, certo] of [
    ["se a comissão não cair até quinta, só vem dia 10", "condicao", "Combinado, se não cair eu passo para o dia 10!", /pedido com “se”.*Não mudei nada\./s],
    ["joga a luz pra janeiro", "mover_mes", "Passei a luz para janeiro.", /passar uma conta para outro mês.*Não mudei nada\./si],
    ["faz um pix pro rui de 30", "pagar_por_ela", "Feito!", /sempre com você.*Não mudei nada\./s],
  ] as const) {
    await zerar();
    const antes = dados(await dela()), r = await manda(msg, { naoDeu, resposta });
    assert.match(r.reply, certo, msg);
    assert.ok(!r.reply.includes(resposta), `${msg}: ${r.reply}`);
    assert.equal(dados(await dela()), antes, msg);
    assert.equal((await dela()).conversa.at(-1)!.texto, r.reply);
  }
});

test("na mesma mensagem: o gasto entra, a mudança também, e o que não deu é dito sem negar o resto", async () => {
  const r = await manda("gastei 30 no uber e a comissão virou 900", { acoes: [acao({ valor: 30, descricao: "Uber", data: HOJE })], mudancas: [linha(COMISSAO, "valor", "900")] });
  const d = await dela();
  assert.ok(d.bills.some((b) => b.valor === 30) && d.incomes.find((i) => i.id === 2)!.ganhoManual === 900, r.reply);
  await manda("desfazer");
  const v = await dela();
  assert.ok(!v.bills.some((b) => b.valor === 30) && v.incomes.find((i) => i.id === 2)!.ganhoManual === 800, "um desfazer volta a mensagem inteira");
  await zerar();
  const s = await manda("gastei 30 no uber e junta a comissão com o freela", { acoes: [acao({ valor: 30, descricao: "Uber", data: HOJE })], naoDeu: "juntar" });
  assert.match(s.reply, /Uma parte eu não fiz: juntar/);
  assert.doesNotMatch(s.reply, /Não mudei nada/);
  // o mesmo item vindo dos dois jeitos muda uma vez só
  await zerar();
  await manda("a comissão passa pra 10 de janeiro", { comando: "a comissão passa para 10 de janeiro", mudancas: [linha(COMISSAO, "mes", "2027-01-10")] });
  assert.equal((await dela()).incomes.filter((i) => /Comiss/.test(i.descricao)).length, 1);
});

test("código errado: uma segunda volta, com o motivo; errou de novo, nada muda; número que ela não disse não gasta outra volta", async () => {
  const errado = { mudancas: [linha("G9 Comissão", "valor", "900")] }, certo = { mudancas: [linha(COMISSAO, "valor", "900")] };
  let r = await manda("a comissão passou pra 900", [errado, certo]);
  assert.equal(pedidos.length, 2);
  assert.match(pedidos[1].messages.at(-1)!.content, /Nada foi mudado ainda.*não achei "Comissão"/s);
  assert.match(liso(r.reply), /^Mudei: Comissão/);
  await zerar();
  const antes = dados(await dela());
  r = await manda("a comissão passou pra 900", [errado, errado, errado]);
  assert.equal(pedidos.length, 2, "no máximo duas chamadas");
  assert.match(r.reply, /^Não mudei nada: não achei "Comissão"/);
  assert.equal(dados(await dela()), antes);
  r = await manda("a comissão aumentou", { mudancas: [linha(COMISSAO, "valor", "950")] });
  assert.equal(pedidos.length, 1);
  assert.match(r.reply, /O valor está certo/);
  assert.equal(dados(await dela()), antes);
});

test("resposta cortada no meio não vira mudança; e quem leu foi o modelo leve, o app pergunta antes", async () => {
  const antes = dados(await dela());
  parou = "max_tokens";
  await manda("a comissão passou pra 900", { mudancas: [linha(COMISSAO, "valor", "900")] });
  assert.equal(dados(await dela()), antes);
  parou = "end_turn"; soLeve = true;
  await zerar();
  const r = await manda("a comissão passou pra 900", { mudancas: [linha(COMISSAO, "valor", "900")] });
  assert.match(r.reply, /Entendi certo\?/);
  assert.equal(dados(await dela()), dados(await dela(comum)));
});

test("a reserva: sem o cérebro, o modo teste responde o mesmo que o app de sempre, e o sim pendente ainda vale", async () => {
  for (const msg of ["uber 25", "a comissão só vem dia 10 de janeiro", "muda a comissão pra 900", "quanto posso gastar hoje?", "divide a comissão em duas partes", "se não cair até quinta, só vem dia 10"]) {
    await zerar();
    const a = await manda(msg, null, comum), b = await manda(msg, null);
    assert.equal(b.reply, a.reply, msg);
    assert.equal(dados(await dela()).replace(/"createdAt":"[^"]+"/g, ""), dados(await dela(comum)).replace(/"createdAt":"[^"]+"/g, ""), msg);
  }
  await zerar();
  await manda("acho que a comissão vai pra 900", { mudancas: [linha(COMISSAO, "valor", "900")] });
  assert.match(liso((await manda("sim", null)).reply), /^Mudei: Comissão/);
});

test("o que veio junto com a mudança não some: faz os dois, num desfazer só", async () => {
  // de novo, com o que cada um tem: a frase que o app faz, a anotação e o que é do mesmo item mas é outra coisa
  await zerar();
  let antes = dados(await dela());
  const r = await manda("o rui pagou mas já pediu mais 100 emprestado, devolve dia 30", { comando: "emprestei 100 para o Rui, devolve dia 30", mudancas: [linha(RUI, "feito", "sim")] }), d = await dela();
  assert.equal(d.emprestimos!.length, 2, r.reply);
  assert.deepEqual([d.emprestimos![0].devolvido, d.emprestimos![1].valor, d.emprestimos![1].vence], [90, 100, "2026-12-30"], r.reply);
  assert.match(liso(r.reply), /Rui.*já caiu/s); assert.match(liso(r.reply), /R\$ 100,00/);
  await manda("desfazer");
  assert.equal(dados(await dela()), antes, "um desfazer só volta os dois");
  // a frase que não dá: ela fica sabendo, e a mudança vale
  await zerar();
  const s = await manda("a comissão é 900 e me lembra de ligar pro bruno amanhã às 10h", { comando: "me lembra de ligar pro Bruno amanhã às 10h", mudancas: [linha(COMISSAO, "valor", "900")] });
  assert.match(liso(s.reply), /Mudei: Comissão/); assert.match(s.reply, /Bruno/);
  // o plano muda o valor, e a ação muda o nome do mesmo item: as duas valem
  await zerar();
  const t = await manda("a comissão agora é 900 e chama bônus", { mudancas: [linha(COMISSAO, "valor", "900")], acoes: [acao({ tipo: "corrigir", descricao: "Comissão", descricao_nova: "Bônus", alvo: "ganho" })] }), g = (await dela()).incomes.find((i) => i.id === 2)!;
  assert.deepEqual([g.ganhoManual, g.descricao], [900, "Bônus"], t.reply);
  // o mesmo dinheiro vindo dos dois jeitos entra uma vez só
  for (const mais of [{ acoes: [acao({ tipo: "recebimento", descricao: "Freela do Bruno", valor: 500 })] }, { comando: "recebi 500 do freela do Bruno" }] as Saida[]) {
    await zerar(); antes = "";
    await manda("o bruno pagou o freela, 500", { ...mais, mudancas: [linha(FREELA, "feito", "sim")] });
    const v = await dela();
    assert.deepEqual([v.incomes.filter((i) => /Freela|Bruno|Receb/.test(i.descricao)).length, v.incomes.find((i) => i.id === 3)!.status], [1, "Recebido"]);
  }
});

test("o dinheiro que caiu, pelo plano, segue as regras de sempre: não soma de novo no saldo que ela já mandou", async () => {
  const { comUsuario, mutateDe, TESTE: T } = await loja(), { runText } = await import("../src/lib/commands");
  const conta = async (quem: string, jeito: Saida | null, frase: string) => {
    await zerar();
    await mutateDe(quem, (d) => { d.incomes = [{ ...d.incomes[1], id: 1, descricao: "Salário", tipo: "Fixo", ganhoManual: 3000, dia: 12, status: "Pendente" }] as never; d.emprestimos = []; d.bills = []; d.recurringPaid = []; d.recurring = []; });
    respostas = [null]; pedidos = [];
    await comUsuario(quem, () => runText("saldo 3000", { source: "whatsapp", today: HOJE, hora: 12, agora: AGORA }));
    const r = await manda(frase, jeito, quem);
    const { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { saldoDeHoje } = await import("../src/lib/saldo"), d = await dela(quem);
    return { r, saldo: saldoDeHoje(d, computeAll(datasetOf(d), HOJE)), status: d.incomes[0].status };
  };
  const fora = await conta(comum, null, "recebi o salário"), dentro = await conta(T, { mudancas: [linha("G1 Salário", "feito", "sim")] }, "o salário caiu");
  assert.equal(fora.saldo, 3000, "preparo");
  assert.deepEqual([dentro.saldo, dentro.status], [3000, "Recebido"], dentro.r.reply);
  assert.match(dentro.r.reply, /Não somei/);
});

test("'se…': diz que não guarda o pedido, e o lembrete que quem leu pediu não some calado", async () => {
  const pede = { naoDeu: "condicao", retorno: { data: "2026-12-19", pergunta: "E aí, o Bruno te pagou?" }, resposta: "Justo." };
  const r = await manda("se o bruno não me pagar até sexta o freela vira 550", pede);
  assert.match(r.reply, /pedido com “se”.*Não mudei nada\./s);
  // na conta de teste o app não chama por conta própria: diz isso, e não promete
  assert.match(r.reply, /na conta de verdade.*(?:sábado|19\/12)/i, r.reply);
  assert.equal((await dela()).retornos?.length ?? 0, 0);
});

test("o de um mês que passou: caiu, caiu uma parte ou ganhou outro dia, dito em janeiro", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-12T15:00:00Z") });
  const { mutateDe } = await loja(), ANA = "G4 Reforma da Ana", JAN = "2027-01-12", g = (d: Doc) => d.incomes.filter((i) => /Ana/.test(i.descricao)).map((i) => [i.month, i.dia ?? null, i.status, i.ganhoManual]).sort();
  const casos: [string, Saida, unknown[]][] = [
    ["a ana pagou a reforma", { mudancas: [linha(ANA, "feito", "sim")] }, [["2027-01", 12, "Recebido", 640]]],
    ["a ana me deu 240 da reforma", { mudancas: [{ ...linha(ANA, "", "240 caiu; resto"), faz: "dividir" }] }, [["2026-12", 20, "Pendente", 400], ["2027-01", 12, "Recebido", 240]]],
    ["a ana já tinha pago a reforma em dezembro, dia 27", { mudancas: [linha(ANA, "feito", "2026-12-27")] }, [["2026-12", 27, "Recebido", 640]]],
    ["a reforma da ana só cai dia 20", { mudancas: [linha(ANA, "dia", "20")] }, [["2027-01", 20, "Pendente", 640]]],
    ["a reforma da ana só cai dia 5", { mudancas: [linha(ANA, "dia", "5")] }, [["2027-02", 5, "Pendente", 640]]],
  ];
  for (const [frase, jeito, certo] of casos) {
    await zerar(); await mutateDe(TESTE, (d) => { d.months.push({ key: "2027-01", guardado: null } as never); d.incomes.push({ ...d.incomes[1], id: 4, descricao: "Reforma da Ana", ganhoManual: 640, dia: 20, ordem: 4 } as never); d.seq.income = 4; });
    const antes = dados(await dela()), r = await manda(frase, jeito, TESTE, JAN);
    // o dia 5 deste mês já passou: confirma que é o do que vem
    if (/dia 5$/.test(frase)) { assert.match(liso(r.reply), /5 de fevereiro.*já passou/s); await manda("pode mudar", {}, TESTE, JAN); }
    assert.deepEqual(g(await dela()), certo, `${frase}: ${r.reply}`);
    await manda("desfazer", {}, TESTE, JAN);
    assert.equal(dados(await dela()), antes, `desfazer: ${frase}`);
  }
});

test("o que caiu, pelo plano, deixa a conta e o saldo como o caminho de sempre: hoje, num dia, uma parte, dois juntos, de um mês que passou", async (t) => {
  const { mutateDe } = await loja(), { saldoDeHoje } = await import("../src/lib/saldo"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo");
  t.mock.timers.enable({ apis: ["Date"], now: AGORA });
  const ve = (d: Doc, hoje: string, comDia: boolean) => {
    const u = d.saldos.at(-1), nomes = (o?: Record<string, number>) => Object.entries(o ?? {}).map(([k, v]) => `${d.incomes.find((i) => `inc:${i.id}` === k)?.descricao}: ${v}`).sort();
    return { ganhos: d.incomes.filter((i) => !i.auto).map((i) => [i.month, comDia ? i.dia ?? null : "", i.descricao, i.status, i.ganhoManual, i.valorRecebido].join(" ")).sort(), saldo: saldoDeHoje(d, computeAll(datasetOf(d), hoje)), jaTinha: nomes(u?.jaSem), caiuAntes: nomes(u?.caiuAntes) };
  };
  const ANA = "G4 Reforma da Ana", parte = (item: string, v: number) => ({ mudancas: [{ ...linha(item, "", `${v} caiu; resto`), faz: "dividir" }] }), sim = (...itens: string[]) => ({ mudancas: [linha(itens, "feito", "sim")] });
  const casos: { hoje: string; saldo: [string, number] | null; diz: string; sempre?: string[]; jeito: Saida; mes?: string }[] = [];
  for (const saldo of [null, ["2026-12-21", 5000], ["2026-12-21", 1000], ["2026-12-29", 5000], ["2026-12-12", 1000]] as ([string, number] | null)[]) for (const quando of ["", " hoje", " dia 29", " dia 19"]) {
    const no = quando === " dia 29" ? "2026-12-29" : quando === " dia 19" ? "2026-12-19" : "sim";
    casos.push({ hoje: "2026-12-29", saldo, diz: `recebi a comissão${quando}`, jeito: { mudancas: [linha(COMISSAO, "feito", no)] } });
    if (no === "sim") casos.push({ hoje: "2026-12-29", saldo, diz: `recebi 300 da comissão${quando}`, jeito: parte(COMISSAO, 300) }, { hoje: "2026-12-29", saldo, diz: `recebi a comissão e o freela${quando}`, sempre: [`recebi a comissão${quando}`, `recebi o freela${quando}`], jeito: sim(COMISSAO, FREELA) });
  }
  for (const [hoje, mes] of [["2026-12-12", "2026-11"], ["2027-01-12", "2026-12"]] as const) for (const v of [0, 5000]) for (const quando of ["", " hoje"]) casos.push({ hoje, mes, saldo: v ? [hoje, v] : null, diz: `recebi a reforma da Ana${quando}`, jeito: sim(ANA) }, { hoje, mes, saldo: v ? [hoje, v] : null, diz: `recebi 240 da reforma da Ana${quando}`, jeito: parte(ANA, 240) });
  const erros: string[] = [];
  for (const k of casos) {
    t.mock.timers.setTime(+AGORA);
    await zerar();
    if (k.mes) for (const q of [comum, TESTE]) await mutateDe(q, (d) => { d.incomes.push({ ...d.incomes[1], id: 4, month: k.mes!, descricao: "Reforma da Ana", ganhoManual: 640, dia: 20, ordem: 4 } as never); d.seq.income = 4; });
    const ficou: unknown[] = [], disse: string[] = [];
    for (const q of [comum, TESTE]) {
      if (k.saldo) { t.mock.timers.setTime(Date.parse(`${k.saldo[0]}T13:00:00Z`)); await manda(`saldo ${k.saldo[1]}`, null, q, k.saldo[0]); }
      t.mock.timers.setTime(Date.parse(`${k.hoje}T15:00:00Z`));
      for (const f of q === comum ? k.sempre ?? [k.diz] : [k.diz]) disse.push((await manda(f, q === comum ? null : k.jeito, q, k.hoje)).reply);
      // (o plano guarda o dia que ela disse; o caminho de sempre, o de costume)
      ficou.push(ve(await dela(q), k.hoje, !/ dia /.test(k.diz)));
    }
    try { assert.deepEqual(ficou[1], ficou[0]); } catch { erros.push(`${k.hoje}, saldo ${k.saldo ?? "nenhum"}, "${k.diz}": ${JSON.stringify(ficou[1])} e era ${JSON.stringify(ficou[0])} · ${liso(disse.at(-1)!)}`); }
  }
  assert.ok(casos.length > 45); assert.equal(erros.length, 0, `${erros.length} de ${casos.length}:\n${erros.slice(0, 5).join("\n")}`);
});

test("a pergunta do plano continua de pé com outra coisa na mesma mensagem, e o que não deu é dito", async () => {
  // o valor grande pergunta antes; o empréstimo, que não tem dúvida, entra
  const r = await manda("a comissão vai ser 4000, e emprestei 100 pra lu até dia 30", { comando: "emprestei 100 para a Lu, devolve dia 30", mudancas: [linha(COMISSAO, "valor", "4000")] });
  assert.match(liso(r.reply), /ainda não mudei\. Entendi:\s+Comissão/); assert.doesNotMatch(r.reply, /não mudei nada/i); assert.ok(r.botoes?.length, r.reply);
  assert.equal((await dela()).emprestimos!.length, 2, r.reply);
  await manda("pode mudar");
  assert.equal((await dela()).incomes.find((i) => i.id === 2)!.ganhoManual, 4000);
  // frase que não é do app, e número que ela não disse: não faz, e diz qual
  for (const [comando, frase] of [["transforma o freela em meta", "o freela é 550, e transforma em meta"], ["emprestei 777 para o Rui", "o freela é 550, e emprestei pro rui"]]) {
    await zerar();
    const s = await manda(frase, { comando, mudancas: [linha(FREELA, "valor", "550")] }), d = await dela();
    assert.match(s.reply, /Uma parte eu não fiz: /, s.reply); assert.ok(s.reply.includes(comando), s.reply);
    assert.deepEqual([d.incomes.find((i) => i.id === 3)!.ganhoManual, d.emprestimos!.length], [550, 1]);
  }
  // o mesmo dinheiro com outro valor não entra duas vezes, e ela fica sabendo
  await zerar();
  const t = await manda("o bruno pagou o freela, 450", { mudancas: [linha(FREELA, "feito", "sim")], acoes: [acao({ tipo: "recebimento", descricao: "Freela do Bruno", valor: 450 })] });
  assert.match(liso(t.reply), /Uma parte eu não fiz: R\$ 450,00 de Freela do Bruno/); assert.equal((await dela()).incomes.length, 3);
});

test("com outra coisa na mensagem, a pergunta do plano é a última coisa que ela lê, com os botões; no WhatsApp, no app e na conversa guardada", async () => {
  const { mutateDe } = await loja(), erros: string[] = [];
  const junto: [string, Saida, RegExp | null][] = [
    ["", {}, null], [", e paga o aluguel pra mim", { naoDeu: "pagar_por_ela" }, /eu não f(?:aço|iz): /],
    [", e gastei 25 no uber", { acoes: [acao({ descricao: "Uber", valor: 25, data: HOJE })] }, /Uber/], [", e emprestei 100 pra lu até dia 30", { comando: "emprestei 100 para a Lu, devolve dia 30" }, /Lu/],
    [", e gastei 25 no uber e emprestei 100 pra lu até dia 30", { acoes: [acao({ descricao: "Uber", valor: 25, data: HOJE })], comando: "emprestei 100 para a Lu, devolve dia 30" }, /Uber[^]*Lu/], [". quanto dá pra gastar amanhã?", { comando: "quanto dá pra gastar amanhã?" }, /Amanhã/],
    [", e gastei 700 no mercado", { acoes: [acao({ descricao: "Mercado", valor: 700, data: HOJE })] }, /Mercado/],
    [", e gastei 25 no uber dia 31 de novembro", { acoes: [acao({ descricao: "Uber", valor: 25, data: "2026-11-31" })] }, null],
  ];
  const perguntas: [string, unknown[], RegExp, string, (d: Doc) => boolean][] = [
    ["a comissão vai ser 4000", [linha(COMISSAO, "valor", "4000")], /(?:Isto eu ainda não mudei|Ainda não mudei nada)\. Entendi:\s+Comissão[^]*Posso mudar\?$/, "pode mudar", (d) => d.incomes.find((i) => i.id === 2)!.ganhoManual === 4000],
    ["tudo que eu tenho pra receber passa pro dia 29", [linha([COMISSAO, FREELA, "G5 Bolo da Rita"], "dia", "29")], /Bolo da Rita é de janeiro: [^]*Mudo também\?$/, "muda também", (d) => d.incomes.find((i) => i.id === 5)!.dia === 29],
  ];
  for (const source of ["whatsapp", "app"] as const) for (const [frase, mudancas, fim, sim, certo] of perguntas) for (const [mais, saida, antes] of junto) {
    await zerar();
    await mutateDe(TESTE, (d) => { d.months.push({ key: "2027-01", guardado: null } as never); d.incomes.push({ ...d.incomes[1], id: 5, month: "2027-01", descricao: "Bolo da Rita", ganhoManual: 200, dia: 15, ordem: 5 } as never); d.seq.income = 5; });
    const r = await manda(`${frase}${mais}`, { mudancas, ...saida }, TESTE, HOJE, source), t = liso(r.reply), d = await dela(), falas = d.conversa.filter((x) => x.de === "banqueiro"), ult = falas.at(-1)!, partes = r.partes ?? [r], onde = `${source} · ${frase}${mais}`;
    try {
      assert.match(t, fim); if (antes) assert.match(t.slice(0, t.search(/Isto eu ainda|Bolo da Rita é de/) < 0 ? undefined : t.search(/Isto eu ainda|Bolo da Rita é de/)), antes);
      assert.equal(t.match(/Posso mudar\?|Mudo também\?/g)?.length, 1, "uma vez só");
      // no WhatsApp cada parte é uma mensagem: os botões vão na última, que é a da pergunta
      assert.match(liso(partes.at(-1)!.reply), fim); assert.equal(partes.at(-1)!.botoes?.[0].texto, sim); assert.ok(partes.slice(0, -1).every((p) => !p.botoes?.some((b) => b.texto === sim)));
      if (r.whatsapp) assert.match(liso(r.whatsapp), fim);
      if (source === "whatsapp") assert.ok(!partes.at(-1)!.recibos?.length && !partes.at(-1)!.ritmo, "o cartão em imagem sairia depois da pergunta, ou levaria os botões dela");
      assert.match(liso(ult.texto), fim); assert.equal(ult.cartoes?.botoes?.[0].texto, sim); assert.ok(falas.slice(0, -1).every((x) => !/Posso mudar|Mudo também/.test(x.texto) && !x.cartoes?.botoes?.some((b) => b.texto === sim)));
      assert.ok(falas.every((x) => x.texto.trim())); assert.equal(d.conversa.filter((x) => x.de === "voce").length, 1);
      await manda(sim, {}, TESTE, HOJE, source);
      assert.ok(certo(await dela()), "o sim não valeu");
    } catch (x) { erros.push(`${onde} >> ${String((x as Error).message).slice(0, 200)}\n${t}\n--- partes: ${partes.map((p) => JSON.stringify([liso(p.reply).slice(-60), p.botoes?.length ?? 0])).join(" ")}`); }
  }
  assert.equal(erros.length, 0, `${erros.length} de 32:\n${erros.slice(0, 6).join("\n\n")}`);
});

test("o \"sim\" que era de outra pergunta vale para ela, e não para o plano que acabou de perguntar", async () => {
  const { mutateDe } = await loja();
  await mutateDe(TESTE, (d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: "emprestei 50 para o Caio" }; });
  const r = await manda("sim. e a comissão vai ser 4000", { comando: "sim", mudancas: [linha(COMISSAO, "valor", "4000")] }), d = await dela();
  assert.equal(d.incomes.find((i) => i.id === 2)!.ganhoManual, 800, r.reply); assert.ok(d.emprestimos!.some((e) => e.pessoa === "Caio" && e.valor === 50), r.reply);
  assert.match(liso(r.reply), /Caio[^]*Isto eu ainda não mudei[^]*Posso mudar\?$/); assert.ok(d.esperando?.plano);
  await manda("sim"); assert.equal((await dela()).incomes.find((i) => i.id === 2)!.ganhoManual, 4000);
});

test("quem não vai pagar: sai do que devem a ela, e o saldo dela continua sem esse dinheiro; anotado por engano, volta", async () => {
  const { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { saldoDeHoje } = await import("../src/lib/saldo"), { abertos, emAberto } = await import("../src/lib/emprestimos");
  const W = "E2 Wesley", tira = { mudancas: [{ ...linha(W, "", ""), faz: "apagar" }] }, parte = { mudancas: [{ ...linha(W, "", "40 caiu; resto"), faz: "dividir" }] };
  const ve = async () => { const d = await dela(), w = abertos(d).find((e) => e.pessoa === "Wesley"); return [saldoDeHoje(d, computeAll(datasetOf(d), HOJE)), w ? emAberto(w) : 0]; };
  const casos: [string, [string, Saida][], number[]][] = [
    ["não vai pagar", [["o wesley não vai pagar, deixa pra lá", tira]], [1900, 0]],
    ["deu errado", [["deu errado com o wesley, ele não vai pagar", tira]], [1900, 0]],
    ["pagou 40 e o resto não vem", [["o wesley me deu 40", parte], ["o resto do wesley deixa pra lá", tira]], [1940, 0]],
    ["só vai pagar 60", [["o wesley só vai conseguir pagar 60 dos 100", { mudancas: [linha(W, "valor", "60")] }]], [1900, 60]],
    ["eram 60", [["na verdade foram 60 que o wesley pegou", { mudancas: [linha(W, "valor", "60")] }]], [1940, 60]],
    ["foi engano", [["apaga o wesley, anotei errado", tira]], [2000, 0]],
  ];
  for (const [nome, passos, certo] of casos) {
    await zerar(); await manda("saldo 2000", null); await manda("emprestei 100 para o Wesley", null);
    assert.deepEqual(await ve(), [1900, 100], "preparo");
    let r = { reply: "" };
    for (const [frase, jeito] of passos) r = await manda(frase, jeito);
    assert.deepEqual(await ve(), certo, `${nome}: ${r.reply}`);
    for (const _ of passos) await manda("desfazer");
    assert.deepEqual(await ve(), [1900, 100], `${nome}: desfazer`);
  }
});

test("dinheiro emprestado que sai da lista ou diminui: o normal é não voltar ao saldo, só volta quando ela não emprestou ou anotou errado, e a resposta diz", async () => {
  const { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { saldoDeHoje } = await import("../src/lib/saldo");
  const W = "E2 Wesley", saldo = async () => { const d = await dela(); return saldoDeHoje(d, computeAll(datasetOf(d), HOJE)); };
  const tira: Saida = { mudancas: [{ ...linha(W, "", ""), faz: "apagar" }] }, vira = (v: string): Saida => ({ mudancas: [linha(W, "valor", v)] });
  const casos: [string, Saida, number, RegExp][] = [
    // sem uma palavra de perdão: é o normal
    ["tira o wesley da lista", tira, 1900, /O seu saldo não muda, porque esse dinheiro saiu de verdade/],
    ["o wesley sumiu", tira, 1900, /O seu saldo não muda/],
    ["combinei com o wesley que ele me paga 60 e pronto", vira("60"), 1900, /O seu saldo não muda, porque os R\$ 40,00 saíram de verdade/],
    ["o wesley vai pagar 60 e o resto esquece", vira("60"), 1900, /O seu saldo não muda/],
    ["o wesley pegou 100 e só me devolve 60", vira("60"), 1900, /O seu saldo não muda/],
    // "errei", mas o dinheiro foi
    ["errei em emprestar pro wesley, ele não vai pagar", tira, 1900, /O seu saldo não muda/],
    ["o wesley me enganou, não vai pagar nada, tira", tira, 1900, /O seu saldo não muda/],
    ["anotei errado, o wesley não vai me pagar nada", tira, 1900, /O seu saldo não muda/],
    // não saiu
    ["apaga o wesley, não emprestei nada pra ele", tira, 2000, /Os R\$ 100,00 voltam para o seu saldo, porque não saíram/],
    ["tira o wesley, foi engano meu", tira, 2000, /voltam para o seu saldo/],
    ["o wesley me deve 60, anotei errado", vira("60"), 1940, /Os R\$ 40,00 voltam para o seu saldo/],
    ["só emprestei 60 pro wesley", vira("60"), 1940, /Os R\$ 40,00 voltam para o seu saldo/],
  ];
  for (const [frase, jeito, fica, diz] of casos) {
    await zerar(); await manda("saldo 2000", null); await manda("emprestei 100 para o Wesley", null);
    let r = await manda(frase, jeito);
    if (/Ainda não mudei nada/.test(r.reply)) r = await manda("pode mudar");
    assert.equal(await saldo(), fica, `${frase}: ${r.reply}`);
    assert.match(liso(r.reply), diz, frase);
    await manda("desfazer"); assert.equal(await saldo(), 1900, `${frase}: desfazer`);
  }
});

test("o salário caiu hoje e a partir de janeiro muda: o de dezembro fica recebido, janeiro espera com o valor novo, e desfazer volta os dois", async () => {
  const G = "G1 Salário", ver = async () => (await dela()).incomes.filter((i) => i.descricao === "Salário").map((i) => [i.month, i.ganhoManual, i.status]).sort();
  const { mutateDe } = await loja();
  // anotado uma vez só, não tem o de janeiro: diz isso, e não mexe no de dezembro
  await zerar(); const antes = await ver(), so = await manda("o salário caiu hoje e a partir de janeiro vai ser 3500", { mudancas: [linha(G, "feito", "sim"), { ...linha(G, "valor", "3500"), vale: "daqui_em_diante", desde: "2027-01" }] });
  assert.match(liso(so.reply), /Não mudei nada: Salário está anotado só em dezembro, e não todo mês/); assert.deepEqual(await ver(), antes);
  await mutateDe(TESTE, (d) => { d.incomes.find((i) => i.id === 1)!.tipo = "Fixo"; });
  const era = await ver(); assert.equal(era.length, 1);
  await manda("o salário não caiu ainda", { mudancas: [linha(G, "feito", "nao")] });
  const r = await manda("o salário caiu hoje e a partir de janeiro vai ser 3500", { mudancas: [linha(G, "feito", "sim"), { ...linha(G, "valor", "3500"), vale: "daqui_em_diante", desde: "2027-01" }] });
  assert.deepEqual(await ver(), [["2026-12", era[0][1], "Recebido"], ["2027-01", 3500, "Pendente"]], r.reply);
  assert.match(liso(r.reply), /já caiu.*para R\$ 3\.500,00, de janeiro em diante/s);
  await manda("desfazer"); assert.deepEqual((await ver())[0], ["2026-12", era[0][1], "Pendente"]);
});

test("o ganho que vai para uma meta: 'foi engano' tira de lá, o valor corrigido acompanha, e dividir não muda para onde ele vai", async () => {
  const meta = async () => (await dela()).metas[0].atual, livre = (r: { reply: string }) => liso(r.reply).match(/Livre no mês: (R\$ [\d.,]+)/)?.[1];
  await manda("a comissão é para a viagem", null);
  const caiu = await manda("a comissão caiu", { mudancas: [linha(COMISSAO, "feito", "sim")] });
  assert.equal(await meta(), 1300, caiu.reply);
  const menos = await manda("a comissão que caiu foi 700", { mudancas: [linha(COMISSAO, "valor", "700")] });
  assert.equal(await meta(), 1200);
  assert.match(liso(menos.reply), /de R\$ 800,00 para R\$ 700,00\.\nDa meta Viagem saíram R\$ 100,00: agora R\$ 1\.200,00/);
  await manda("desfazer"); assert.equal(await meta(), 1300);
  const mais = await manda("a comissão que caiu foi 900", { mudancas: [linha(COMISSAO, "valor", "900")] });
  assert.equal(await meta(), 1400, mais.reply);
  await manda("desfazer"); assert.equal(await meta(), 1300);
  const nao = await manda("a comissão não caiu não, foi engano", { mudancas: [linha(COMISSAO, "feito", "nao")] });
  assert.equal(await meta(), 500);
  assert.match(liso(nao.reply), /Da meta Viagem saíram R\$ 800,00: agora R\$ 500,00/);
  await manda("agora a comissão caiu", { mudancas: [linha(COMISSAO, "feito", "sim")] });
  assert.equal(await meta(), 1300);
  await manda("desfazer"); await manda("desfazer"); assert.equal(await meta(), 1300);
  // uma parte caiu, e o resto vem em duas: cada parte continua da viagem, e o livre não se mexe
  await zerar(); await manda("a comissão é para a viagem", null);
  const uma = await manda("caiu 300 da comissão", { mudancas: [{ ...linha(COMISSAO, "", "300 caiu; resto"), faz: "dividir" }] });
  const duas = await manda("o resto da comissão vem metade dia 20 e metade dia 28", { mudancas: [{ ...linha(COMISSAO, "", "metade 2026-12-20; metade 2026-12-28"), faz: "dividir" }] });
  assert.equal(livre(duas), livre(uma), duas.reply);
  const partes = (await dela()).incomes.filter((i) => /Comissão \(/.test(i.descricao));
  assert.deepEqual(partes.map((i) => [i.ganhoManual, i.dono?.meta, i.dono?.guardado]), [[250, 1, 0], [250, 1, 0]]);
  await manda("a comissão 1 caiu", { mudancas: [linha(`G${partes[0].id} ${partes[0].descricao}`, "feito", "sim")] });
  if ((await dela()).esperando?.plano) await manda("pode mudar");
  if ((await dela()).esperando?.plano) await manda(`é ${partes[0].descricao}`);
  assert.equal(await meta(), 1050);
});

test("'sim, menos o bônus': tira o bônus e faz o resto, sem perguntar outra vez; com o cérebro, sem ele, e com outras palavras", async () => {
  const dois = { mudancas: [{ ...linha([COMISSAO, FREELA], "", ""), faz: "apagar" }] }, ficou = async () => (await dela()).incomes.map((i) => i.descricao);
  for (const [frase, jeito] of [["sim, menos o freela", { resposta: "Certo." }], ["sim, menos o do Bruno", null], ["tudo menos o freela", null], ["só a primeira", { mudancas: [{ ...linha(COMISSAO, "", ""), faz: "apagar" }] }]] as [string, Saida | null][]) {
    await zerar();
    assert.match((await manda("tira a comissão e o freela", dois)).reply, /Tiro todos\?/);
    const r = await manda(frase, jeito);
    assert.match(liso(r.reply), /^Tirei: Comissão/, `${frase}: ${r.reply}`);
    assert.deepEqual(await ficou(), ["Salário", "Freela do Bruno"], frase);
  }
  // falou de outra coisa, ou ainda está em dúvida: não vale como sim
  for (const [frase, jeito] of [["sim, menos o aluguel", { resposta: "Qual?" }], ["será que eu tiro só a comissão?", { mudancas: [{ ...linha(COMISSAO, "", ""), faz: "apagar" }] }]] as [string, Saida][]) {
    await zerar(); await manda("tira a comissão e o freela", dois); await manda(frase, jeito);
    assert.deepEqual(await ficou(), ["Salário", "Comissão", "Freela do Bruno"], frase);
  }
});

test("\"ainda não caiu\", lido como mudança no que falta receber: guarda como no caminho de sempre, e desfazer volta; o que caiu por engano segue no plano", async () => {
  // (o dia 20 já passou: antes dele, não ter caído é o esperado, e nada muda)
  const DIA = "2026-12-21", nao = { mudancas: [linha(COMISSAO, "feito", "nao")] };
  // igual a quem não está no teste, com a frase lida pelo app
  await manda("a comissão ainda não caiu", {}, comum, DIA); const fora = (await dela(comum)).aindaDevo;
  const r = await manda("a comissão ainda não caiu", nao, TESTE, DIA);
  assert.ok(fora && "inc:2" in fora); assert.deepEqual((await dela()).aindaDevo, fora);
  assert.doesNotMatch(r.reply, /já está no que falta receber/);
  await manda("desfazer", {}, TESTE, DIA); assert.equal((await dela()).aindaDevo, undefined);
  // o que já estava recebido volta para o que falta, pelo plano
  await manda("foi engano, o salário não caiu", { mudancas: [linha("G1 Salário", "feito", "nao")] }, TESTE, DIA);
  assert.equal((await dela()).incomes.find((i) => i.id === 1)!.status, "Pendente");
  // e o dia novo, pelo plano, encerra o "não caiu"
  await zerar(); await manda("a comissão ainda não caiu", nao, TESTE, DIA); await manda("a comissão vai cair dia 28", { mudancas: [linha(COMISSAO, "dia", "2026-12-28")] }, TESTE, DIA);
  const d = await dela(); assert.deepEqual([d.incomes.find((i) => i.id === 2)!.dia, d.aindaDevo], [28, undefined]);
  await manda("desfazer", {}, TESTE, DIA); const v = await dela(); assert.deepEqual([v.incomes.find((i) => i.id === 2)!.dia, v.aindaDevo], [20, fora]);
});

// ───────── "não caiu": o que já estava como recebido volta a faltar, o que ainda falta ganha a marca, item por item (naoCaiuNoPlano.ts) ─────────

const BONUS = "G4 Bônus", AULA = "G6 Aula da Lara", DIA29 = "2026-12-29";
/** A conta de sempre, com um bônus (dia 22) que não caiu e uma aula (dia 18) em que caíram R$ 200 de R$ 600. */
const comBonus = async (mais: (d: Doc) => void = () => {}) => {
  const { mutateDe } = await loja();
  for (const q of [comum, TESTE]) await mutateDe(q, (d) => { preencher(d); d.incomes.push({ ...d.incomes[1], id: 4, descricao: "Bônus", ganhoManual: 300, dia: 22, ordem: 4 }, { ...d.incomes[1], id: 6, descricao: "Aula da Lara", ganhoManual: 600, status: "Parcial", valorRecebido: 200, dia: 18, ordem: 6 }); d.seq = { ...d.seq, income: 7 }; mais(d); });
};
const ganho = async (id: number, quem = TESTE) => { const i = (await dela(quem)).incomes.find((x) => x.id === id); return i && [i.status, i.valorRecebido]; };
const marcados = async (quem = TESTE) => Object.keys((await dela(quem)).aindaDevo ?? {}).sort();
const caida = (d: Doc) => { Object.assign(d.incomes[1], { status: "Recebido", marcou: true }); };

test("engano e 'ainda não caiu' na mesma frase: quem diz de qual ela fala é o plano, a resposta fala dos dois, e desfazer volta tudo", async () => {
  const nao = (...itens: string[]) => ({ mudancas: [linha(itens, "feito", "nao")] });
  for (const [frase, plano] of [["a comissão não caiu, marquei errado, e o bônus ainda não caiu", nao(COMISSAO, BONUS)], ["A comissão eu marquei errado. O bônus ainda não caiu", { mudancas: [linha(COMISSAO, "feito", "nao"), linha(BONUS, "feito", "nao")] }]] as [string, Saida][]) {
    await comBonus(caida); const antes = dados(await dela());
    const r = await manda(frase, plano, TESTE, DIA29);
    assert.deepEqual([await ganho(2), await ganho(4), await marcados()], [["Pendente", null], ["Pendente", null], ["inc:2", "inc:4"]], frase);
    assert.match(liso(r.reply), /já conta com o bônus.*Mudei: Comissão \(R\$ 800,00\): voltou para o que falta receber/s, frase);
    await manda("desfazer", {}, TESTE, DIA29);
    assert.deepEqual([dados(await dela()), await marcados()], [antes, []], `${frase}: desfazer`);
  }
  // dois salários: o engano é no do dia 5, e o do dia 20, que ela não citou, não ganha marca
  await comBonus((d) => { Object.assign(d.incomes[0], { tipo: "Fixo", marcou: true }); d.incomes.push({ ...d.incomes[0], id: 7, ganhoManual: 1000, status: "Pendente", marcou: undefined, dia: 20, ordem: 7 }); });
  await manda("o salário não caiu, marquei errado", nao("G1 Salário"), TESTE, DIA29);
  assert.deepEqual([await ganho(1), await ganho(7), await marcados()], [["Pendente", null], ["Pendente", null], ["inc:1"]]);
});

test("'ainda não caiu' de dois, junto de outra mudança ou de um pedido que o app não faz: marca o que é do plano, e o que não era para ter caído fica como está", async () => {
  const nao = linha([COMISSAO, BONUS], "feito", "nao");
  await comBonus(); const antes = dados(await dela()), dois = await manda("a comissão e o bônus ainda não caíram", { mudancas: [nao] }, TESTE, DIA29);
  assert.deepEqual(await marcados(), ["inc:2", "inc:4"]); assert.equal(dados(await dela()), antes);
  assert.match(liso(dois.reply), /ainda não caíram: Comissão \(R\$ 800,00\) e Bônus \(R\$ 300,00\)/);
  await manda("desfazer", {}, TESTE, DIA29); assert.deepEqual(await marcados(), []);
  // com outra mudança
  const valor = await manda("a comissão ainda não caiu e o bônus agora é 350", { mudancas: [linha(COMISSAO, "feito", "nao"), linha(BONUS, "valor", "350")] }, TESTE, DIA29);
  assert.deepEqual([await marcados(), (await dela()).incomes.find((i) => i.id === 4)!.ganhoManual], [["inc:2"], 350]);
  assert.match(liso(valor.reply), /conta com a comissão.*Mudei: Bônus: de R\$ 300,00 para R\$ 350,00/s);
  // com uma parte que o app não faz
  await comBonus(); const parte = await manda("o bônus ainda não caiu e muda a luz pra dia 20 só esse mês", { mudancas: [linha(BONUS, "feito", "nao")], naoDeu: "mudar_dia" }, TESTE, DIA29);
  assert.deepEqual(await marcados(), ["inc:4"]); assert.match(liso(parte.reply), /conta com o bônus.*Uma parte eu não fiz: mudar o dia/s);
  // com a data nova, é ela que vale
  await comBonus(); await manda("a comissão ainda não caiu, só vem dia 30", { mudancas: [linha(COMISSAO, "feito", "nao"), linha(COMISSAO, "dia", "30")] }, TESTE, DIA29);
  assert.deepEqual([await marcados(), (await dela()).incomes.find((i) => i.id === 2)!.dia], [[], 30]);
  // o cérebro trocou o código: ninguém ganha a marca, nem o do plano nem o da frase
  await comBonus(); const trocado = await manda("a comissão ainda não caiu", { mudancas: [linha(BONUS, "feito", "nao")] }, TESTE, DIA29);
  assert.deepEqual(await marcados(), []); assert.match(liso(trocado.reply), /Bônus já está no que falta receber/);
  // antes do dia, não ter caído é o esperado; se ela diz que vai atrasar, não é
  await comBonus(); const cedo = await manda("a comissão e o bônus ainda não caíram", { mudancas: [nao] });
  assert.deepEqual(await marcados(), []); assert.match(liso(cedo.reply), /Comissão já está no que falta receber\.\nBônus já está/);
  await manda("o bônus vai atrasar", { mudancas: [linha(BONUS, "feito", "nao")] }, TESTE, "2026-12-21"); assert.deepEqual(await marcados(), ["inc:4"]);
});

test("'não caiu, foi engano': o que volta a faltar não conta no valor por dia até cair, como no 'ainda não caiu'; antes do dia dele, volta como estava", async () => {
  const caiu = { mudancas: [linha(COMISSAO, "feito", "sim")] }, engano = { mudancas: [linha(COMISSAO, "feito", "nao")] }, gastar = async () => liso((await manda("quanto posso gastar hoje?", null, TESTE, DIA29)).reply);
  // (sem mais nada marcado como recebido, o app conta o que passou do dia: é aí que o valor por dia subia)
  const so = (d: Doc) => { d.incomes = d.incomes.filter((i) => i.id === 2 || i.id === 3); Object.assign(d.incomes[1], { status: "Recebido", dia: 10 }); d.recurring = []; d.bills = []; };
  await comBonus(so); await manda("a comissão ainda não caiu", engano, TESTE, DIA29); const certo = await gastar();
  assert.match(certo, /Não contei a comissão \(R\$ 800,00\)/);
  await comBonus(so); await manda("a comissão caiu", caiu, TESTE, DIA29); const era = dados(await dela());
  await manda("a comissão não caiu não, foi engano", engano, TESTE, DIA29);
  assert.deepEqual([await ganho(2), await marcados()], [["Pendente", null], ["inc:2"]]); assert.equal(await gastar(), certo);
  await manda("desfazer", {}, TESTE, DIA29); assert.deepEqual([dados(await dela()), await marcados()], [era, []]);
  // caiu de verdade depois: a marca sai
  await manda("a comissão não caiu não, foi engano", engano, TESTE, DIA29); await manda("agora a comissão caiu", caiu, TESTE, DIA29);
  assert.deepEqual([await ganho(2), await marcados()], [["Recebido", null], []]);
  await comBonus(); const antes = dados(await dela()); await manda("a comissão caiu", caiu); await manda("a comissão não caiu não, foi engano", engano);
  assert.deepEqual([dados(await dela()), await marcados()], [antes, []]);
});

test("depois de um 'ainda não caiu', o pedido certo passa: caiu, não vem mais e o resto em janeiro, sem mexer na marca dos outros, e desfazer volta", async () => {
  const CONTA = "rec:12:2026-12", nao = (x: string) => ({ mudancas: [linha(x, "feito", "nao")] }), apagar = (x: string) => ({ mudancas: [{ ...linha(x, "", ""), faz: "apagar" }] });
  for (const [frase, plano, ficam] of [
    ["a comissão caiu", { mudancas: [linha(COMISSAO, "feito", "sim")] }, ["inc:4", CONTA]], ["a comissão não vem mais, pode tirar", apagar(COMISSAO), ["inc:4", CONTA]], ["o bônus não vem mais", apagar(BONUS), ["inc:2", CONTA]],
    ["a comissão só vem dia 10 de janeiro", { mudancas: [linha(COMISSAO, "mes", "2027-01-10")] }, ["inc:4", CONTA]], ["da comissão caiu 300 e o resto vem dia 10 de janeiro", { mudancas: [{ ...linha(COMISSAO, "", "300 caiu; resto 2027-01-10"), faz: "dividir" }] }, ["inc:4", CONTA]],
    ["a comissão agora é 900", { mudancas: [linha(COMISSAO, "valor", "900")] }, ["inc:2", "inc:4", CONTA]],
  ] as [string, Saida, string[]][]) {
    await comBonus();
    await manda("a comissão ainda não caiu", nao(COMISSAO), TESTE, DIA29);
    await (await loja()).mutateDe(TESTE, (d) => { d.aindaDevo = { ...d.aindaDevo, [CONTA]: "2026-12-30" }; });
    await manda("o bônus ainda não caiu", nao(BONUS), TESTE, DIA29);
    const antes = await dela(), r = await manda(frase, plano, TESTE, DIA29);
    assert.doesNotMatch(r.reply, /Não mudei nada/, frase); assert.deepEqual(await marcados(), ficam, frase);
    await manda("desfazer", {}, TESTE, DIA29); const volta = await dela();
    assert.deepEqual([JSON.parse(dados(volta))[0].filter((i: { id: number }) => i.id <= 6).sort((a: { id: number }, b: { id: number }) => a.id - b.id), volta.aindaDevo], [JSON.parse(dados(antes))[0], antes.aindaDevo], `${frase}: desfazer`);
  }
});

test("'o resto ainda não caiu', de quem já recebeu uma parte: o que caiu fica, só o resto é marcado, e o app não pergunta nada", async () => {
  const nao = { mudancas: [linha(AULA, "feito", "nao")] };
  for (const frase of ["o resto da aula da lara ainda não caiu", "a aula da lara ainda não caiu", "o restante da aula da lara atrasou", "não recebi mais nada da aula da lara",
    "não caiu nada do que faltava da aula", "a lara não pagou os 400", "a segunda parte da aula não caiu", "a aula da lara não caiu tudo"]) {
    await comBonus(); const antes = dados(await dela()), r = await manda(frase, nao, TESTE, "2026-12-21");
    assert.equal(dados(await dela()), antes, frase); assert.deepEqual(await marcados(), ["inc:6"], frase); assert.match(liso(r.reply), /aula da Lara/, frase);
    assert.equal((await dela()).esperando, undefined, frase);
    await manda("desfazer", {}, TESTE, "2026-12-21"); assert.deepEqual(await marcados(), [], frase);
  }
  // cada um com o que ela disse dele: o engano é da comissão, e não da aula
  for (const frase of ["a aula da lara ainda não caiu, e a comissão eu marquei errado", "a comissão marquei errado, e a professora ainda não pagou"]) {
    await comBonus(caida); await manda(frase, { mudancas: [linha([AULA, COMISSAO], "feito", "nao")] }, TESTE, DIA29);
    assert.deepEqual([await ganho(6), await ganho(2), await marcados()], [["Parcial", 200], ["Pendente", null], ["inc:2", "inc:6"]], frase);
  }
  // quem deve a ela, igual: o que voltou, voltou
  await comBonus((d) => { d.emprestimos![0].devolvido = 40; });
  const rui = await manda("o resto do rui ainda não caiu", { mudancas: [linha(RUI, "feito", "nao")] }, TESTE, DIA29);
  assert.equal((await dela()).emprestimos![0].devolvido, 40); assert.match(liso(rui.reply), /Rui já está no que falta receber/);
});

// ───────── já tinha entrado uma parte, e ela diz "nada" ou "foi engano": o app não adivinha se a parte caiu, pergunta (30/12) ─────────

const DA_AULA = "Da Aula da Lara, R$ 200,00 já estavam como recebidos. Esse dinheiro caiu mesmo?", DO_RUI = "De Rui, R$ 40,00 já estavam como devolvidos. Esse dinheiro voltou mesmo?";
const SIM_AULA = "os R$ 200,00 da Aula da Lara (18/12) caíram, sim", NAO_AULA = "os R$ 200,00 da Aula da Lara (18/12) não caíram", SIM_RUI = "os R$ 40,00 de Rui (22/12) voltaram, sim", NAO_RUI = "os R$ 40,00 de Rui (22/12) não voltaram";
const FICA_AULA = "Certo: os R$ 200,00 ficam. Da Aula da Lara ainda faltam R$ 400,00.", FICA_RUI = "Certo: os R$ 40,00 ficam. De Rui ainda faltam R$ 50,00.";
const naoCaiu = (...itens: string[]) => ({ mudancas: [linha(itens, "feito", "nao")] });
const devolveu40 = (d: Doc) => { d.emprestimos![0].devolvido = 40; };
const tudoDela = async () => { const d = await dela(); return JSON.stringify([dados(d), d.aindaDevo ?? {}, d.saldos]); };
/** O que já foi dito passa a ter acontecido há tantos segundos. */
const ha = async (segundos: number) => {
  const { mutateDe } = await loja(), em = new Date(Date.parse(`${DIA29}T15:00:00Z`) - segundos * 1000).toISOString();
  await mutateDe(TESTE, (d) => { if (d.esperando) d.esperando.em = em; for (const m of d.conversa) m.at = em; });
};
/** Diz `frase`, confere que o app só perguntou, e responde. */
const respondendo = async (frase: string, resposta: string, pergunta = DA_AULA, plano = naoCaiu(AULA), hoje = DIA29) => {
  const antes = await tudoDela(), r = await manda(frase, plano, TESTE, hoje);
  assert.ok(liso(r.reply).endsWith(pergunta), `${frase}: ${r.reply}`); assert.equal(await tudoDela(), antes, `${frase}: gravou antes da resposta`);
  // (a resposta é do app: vale com o cérebro fora do ar, e não custa nada)
  const depois = await manda(resposta, null, TESTE, hoje); assert.equal(pedidos.length, 0, resposta);
  return { r, depois, antes };
};

test("já entrou uma parte e ela diz 'nada' ou 'foi engano': o app pergunta, nada muda antes da resposta, e desfazer volta tudo", async () => {
  // (do revisor: nas sete primeiras a parte não caiu, nas outras caiu. O texto é parecido, e por isso quem diz é ela)
  for (const frase of ["marquei que caiu uma parte da aula, mas foi engano", "a aula não caiu eu só marquei errado", "a lara não me pagou nada, nem metade", "vi hoje que a lara não me pagou nada", "até essa semana a lara não tinha pagado nada", "a lara nunca me pagou nada", "não caiu nem metade da aula, marquei errado",
    "na sexta não caiu nada da aula da lara", "além dos 200, não caiu nada da aula", "desde o dia 20 a lara não pagou nada", "a lara não pagou nada essa semana", "errei, a aula caiu apenas 200", "me enganei, os outros 400 da aula não caíram", "foi engano, a lara me pagou só 200"]) {
    await comBonus(); const sim = await respondendo(frase, SIM_AULA);
    assert.deepEqual(sim.r.botoes, [{ titulo: "Caiu, sim", texto: SIM_AULA }, { titulo: "Não caiu", texto: NAO_AULA }], frase); assert.equal(liso(sim.depois.reply), FICA_AULA, frase);
    assert.deepEqual([await ganho(6), await marcados(), (await dela()).esperando], [["Parcial", 200], ["inc:6"], undefined], `${frase}: caiu`);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), sim.antes, `${frase}: caiu, desfazer`);
    const nao = await respondendo(frase, NAO_AULA);
    assert.deepEqual([await ganho(6), await marcados(), (await dela()).esperando], [["Pendente", null], ["inc:6"], undefined], `${frase}: não caiu`);
    assert.match(liso(nao.depois.reply), /Aula da Lara.*faltam R\$ 600,00/, frase);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), nao.antes, `${frase}: não caiu, desfazer`);
  }
  // quem deve a ela, igual
  for (const frase of ["o rui não me pagou nada, foi engano", "o rui não me pagou nada essa semana", "o rui não me pagou nem metade"]) {
    await comBonus(devolveu40); const nao = await respondendo(frase, "não voltou", DO_RUI, naoCaiu(RUI));
    assert.deepEqual(nao.r.botoes, [{ titulo: "Voltou, sim", texto: SIM_RUI }, { titulo: "Não voltou", texto: NAO_RUI }]);
    assert.equal((await dela()).emprestimos![0].devolvido, 0); assert.match(liso(nao.depois.reply), /Rui.*faltam R\$ 90,00/);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), nao.antes, frase);
    const sim = await respondendo(frase, "voltou, sim", DO_RUI, naoCaiu(RUI)); assert.equal(await tudoDela(), sim.antes, frase); assert.equal(liso(sim.depois.reply), FICA_RUI);
  }
  // ela diz a parte, que foi engano, e mais nada: não há o que perguntar
  for (const frase of ["os 200 da aula eu marquei errado", "marquei errado os R$ 200,00 da aula da lara", "os duzentos da aula foram engano"]) { await comBonus(); await manda(frase, naoCaiu(AULA), TESTE, DIA29); assert.deepEqual(await ganho(6), ["Pendente", null], frase); }
  for (const frase of ["errei, só os 200 da aula caíram", "tirando os 200, a aula marquei errado", "os 200 da aula não caíram"]) { await comBonus(); await respondendo(frase, "deixa"); assert.deepEqual([await ganho(6), await marcados()], [["Parcial", 200], []], frase); }
});

test("'Esse dinheiro caiu mesmo?': com as palavras dela, com outro assunto no meio, e sem uma resposta clara", async () => {
  for (const [caiu, respostas] of [[true, ["sim", "caiu", "Esses caíram", "os 200 caíram", "Caiu, sim", "caiu mesmo"]], [false, ["não", "foi engano", "Não caiu nada", "não, foi engano", "nem esses", "caiu não", "claro que não"]]] as [boolean, string[]][])
    for (const resposta of respostas) { await comBonus(); await respondendo("a lara não me pagou nada", resposta); assert.deepEqual([await ganho(6), await marcados()], [caiu ? ["Parcial", 200] : ["Pendente", null], ["inc:6"]], resposta); }
  // quem leu foi o modelo leve, que pergunta tudo antes de mudar: esta já foi respondida, e não vira duas
  await comBonus(); soLeve = true; await manda("a lara não me pagou nada", naoCaiu(AULA), TESTE, DIA29); soLeve = false; assert.ok((await dela()).esperando?.plano?.parte); assert.equal((await dela()).esperando!.plano!.opcoes[1].pedido.leve, true);
  await manda("não", null, TESTE, DIA29); assert.deepEqual([await ganho(6), (await dela()).esperando], [["Pendente", null], undefined]);
  // não ficou claro: não grava nenhum dos dois lados, e pergunta de novo
  for (const resposta of ["não foi engano", "não, caiu sim", "a lara não pagou", "não, o resto é que não caiu"]) {
    await comBonus(); const antes = await tudoDela(); await manda("a lara não me pagou nada", naoCaiu(AULA), TESTE, DIA29);
    const r = await manda(resposta, naoCaiu(AULA), TESTE, DIA29); assert.ok(liso(r.reply).endsWith(DA_AULA), `${resposta}: ${r.reply}`); assert.equal(await tudoDela(), antes, resposta);
  }
  // respondeu e disse mais: a resposta vale, e o cérebro só lê o resto
  for (const [resposta, fica] of [["sim, e o bônus também não caiu", ["Parcial", 200]], ["não, e o bônus também não caiu", ["Pendente", null]]] as const) {
    await comBonus(); await manda("a lara não me pagou nada", naoCaiu(AULA), TESTE, DIA29); await manda(resposta, naoCaiu(BONUS), TESTE, DIA29);
    assert.equal(pedidos.length, 1); assert.deepEqual([await ganho(6), await marcados(), (await dela()).esperando], [fica, ["inc:4", "inc:6"], undefined], resposta);
  }
  // outro assunto no meio: ele segue o caminho dele, e o "não caiu" de depois pode ser desta. O app pergunta de novo, e só grava com a resposta
  for (const depois of ["não", "não caiu", "ela não me pagou esses 200", "sim"]) {
    await comBonus(); await manda("a lara não me pagou nada", naoCaiu(AULA), TESTE, DIA29); await ha(60);
    assert.match(liso((await manda("uber 25", {}, TESTE, DIA29)).reply), /Anotado: R\$ 25,00/); const antes = await tudoDela();
    const r = await manda(depois, null, TESTE, DIA29); assert.equal(liso(r.reply), DA_AULA, depois); assert.equal(await tudoDela(), antes, depois);
    await manda(NAO_AULA, null, TESTE, DIA29); assert.deepEqual([await ganho(6), await marcados()], [["Pendente", null], ["inc:6"]], depois);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), antes, depois);
  }
});

test("a parte em dúvida no meio de outros: tudo espera a resposta, ninguém se perde, e duas dúvidas são uma pergunta depois da outra", async () => {
  const semMudar = "Ainda não mudei nada. ";
  for (const [resposta, aula] of [["caiu", ["Parcial", 200]], ["não", ["Pendente", null]]] as const) {
    await comBonus(); const a = await respondendo("nada caiu ainda", resposta, semMudar + DA_AULA, naoCaiu(COMISSAO, BONUS, AULA));
    assert.deepEqual([await ganho(6), await marcados()], [aula, ["inc:2", "inc:4", "inc:6"]], resposta); assert.match(liso(a.depois.reply), /Comissão.*Bônus.*Aula da Lara/s);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), a.antes, resposta);
    // a comissão estava como recebida, e é engano: também espera
    await comBonus(caida); const b = await respondendo("a aula e a comissão não caíram, marquei errado", resposta, semMudar + DA_AULA, naoCaiu(AULA, COMISSAO));
    assert.deepEqual([await ganho(6), await ganho(2), await marcados()], [aula, ["Pendente", null], ["inc:2", "inc:6"]], resposta);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), b.antes, resposta);
    // sem o nome da aula, o "nada" é dela também
    await comBonus(); await respondendo("ninguém pagou nada, e o bônus agora é 350", resposta, semMudar + DA_AULA, { mudancas: [linha(AULA, "feito", "nao"), linha(BONUS, "valor", "350")] });
    assert.deepEqual([await ganho(6), (await dela()).incomes.find((i) => i.id === 4)!.ganhoManual], [aula, 350], resposta);
  }
  // a frase só fala da comissão, e o plano trouxe a aula também: não dá para saber da aula
  await comBonus(caida); await respondendo("a comissão marquei errado", "caiu", semMudar + DA_AULA, naoCaiu(COMISSAO, AULA)); assert.deepEqual([await ganho(6), await ganho(2)], [["Parcial", 200], ["Pendente", null]]);
  // na segunda pergunta, ela volta atrás na primeira: pergunta de novo, e não fica com o sim de antes
  await comBonus(devolveu40); await respondendo("ninguém me pagou nada", "sim", semMudar + DA_AULA, naoCaiu(AULA, RUI)); const meio = await tudoDela();
  assert.ok(liso((await manda("na verdade a aula também foi engano", naoCaiu(AULA), TESTE, DIA29)).reply).endsWith(DA_AULA)); assert.equal(await tudoDela(), meio);
  for (const [um, dois, aula, rui] of [["sim", "não", ["Parcial", 200], 0], ["não", "sim", ["Pendente", null], 40], ["não", "não", ["Pendente", null], 0]] as const) {
    await comBonus(devolveu40); const a = await respondendo("ninguém me pagou nada", um, semMudar + DA_AULA, naoCaiu(AULA, RUI));
    assert.ok(liso(a.depois.reply).endsWith(DO_RUI), a.depois.reply); assert.equal(await tudoDela(), a.antes);
    await ha(60); const fim = await manda(dois, {}, TESTE, DIA29); assert.deepEqual([await ganho(6), (await dela()).emprestimos![0].devolvido, (await dela()).esperando], [aula, rui, undefined], `${um}, ${dois}: ${fim.reply}`);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), a.antes, `${um}, ${dois}: desfazer`);
  }
});

// ───────── a resposta à pergunta, pelo botão e escrita: nunca grava o lado errado, nem o de outro (30/12) ─────────

const emParte = (d: Doc) => { devolveu40(d); Object.assign(d.incomes.find((i) => i.id === 4)!, { status: "Parcial", valorRecebido: 100 }); };
const rui = async () => (await dela()).emprestimos![0].devolvido;
const DO_BONUS = "Do Bônus, R$ 100,00 já estavam como recebidos. Esse dinheiro caiu mesmo?";

test("o botão diz de qual dinheiro é: tocado duas vezes, ou trocado, só mexe naquele, e o último toque vale", async () => {
  for (const source of ["whatsapp", "app"] as const) {
    const diz = (t: string, r: Saida | null = null) => manda(t, r, TESTE, DIA29, source);
    // com a pergunta do outro no ar: a do outro continua, e a resposta dele não é adivinhada
    for (const [outro, pergunta] of [[RUI, DO_RUI], [BONUS, DO_BONUS]] as const) for (const [um, dois, aula] of [[NAO_AULA, NAO_AULA, ["Pendente", null]], [SIM_AULA, SIM_AULA, ["Parcial", 200]], [SIM_AULA, NAO_AULA, ["Pendente", null]], [NAO_AULA, SIM_AULA, ["Parcial", 200]]] as const) {
      await comBonus(emParte); const antes = await tudoDela(), quem = `${source} ${outro}: ${um} / ${dois}`;
      await diz("ninguém pagou nada", naoCaiu(AULA, outro)); await diz(um); const r = await diz(dois);
      assert.ok(liso(r.reply).endsWith(pergunta), `${quem}: ${r.reply}`); assert.equal(await tudoDela(), antes, quem);
      await diz(outro === RUI ? SIM_RUI : "os R$ 100,00 do Bônus (22/12) caíram, sim"); assert.deepEqual([await ganho(6), await rui(), await ganho(4)], [aula, 40, ["Parcial", 100]], quem);
      await diz("desfazer"); assert.equal(await tudoDela(), antes, `${quem}: desfazer`);
    }
    // já gravado: o último toque vale, o mesmo toque não muda nada, e o "desfazer" ainda é o da resposta
    for (const [frase, item, sim, nao, le, fica, volta] of [["a lara não me pagou nada", AULA, SIM_AULA, NAO_AULA, () => ganho(6), ["Parcial", 200], ["Pendente", null]], ["o rui não me pagou nada", RUI, SIM_RUI, NAO_RUI, rui, 40, 0]] as const) {
      await comBonus(emParte); const antes = await tudoDela(); await diz(frase, naoCaiu(item)); await diz(sim); const so = await tudoDela();
      await diz(sim); assert.equal(await tudoDela(), so, `${source} ${sim} duas vezes`);
      await diz(nao); assert.deepEqual(await le(), volta, `${source} sim e depois não`);
      const jaEsta = await diz(nao); assert.match(liso(jaEsta.reply), /^Já está anotado que não (?:caiu|voltou): d.* ainda faltam R\$ \d+,00\. Se (?:caiu|voltou), é só me dizer quanto foi\.$/); assert.deepEqual(await le(), volta);
      await diz("desfazer"); assert.deepEqual(await le(), fica); assert.equal(await tudoDela(), so, `${source}: desfazer`);
      await comBonus(emParte); await diz(frase, naoCaiu(item)); await diz(nao); await diz(sim); assert.deepEqual(await le(), fica, `${source} não e depois sim`);
      await diz("desfazer"); await diz("desfazer"); assert.equal(await tudoDela(), antes, `${source}: os dois desfazer`);
    }
    // a pergunta de outro pedido no ar: o toque na de antes não responde por ela, e ela continua valendo
    await comBonus(emParte); await diz("a lara não me pagou nada", naoCaiu(AULA)); await diz(SIM_AULA); await diz("do bônus não veio nada", naoCaiu(BONUS)); await diz(NAO_AULA);
    assert.deepEqual([await ganho(6), await ganho(4), (await dela()).esperando?.plano?.parte?.nome], [["Pendente", null], ["Parcial", 100], "Bônus"], source);
    // um dia depois, ou com o valor já outro: pergunta de novo. Já caiu tudo, ou já saiu da lista: não mexe em nada, e nunca vira gasto
    await comBonus(emParte); await diz("a lara não me pagou nada", naoCaiu(AULA)); await ha(26 * 3600); const antes = await tudoDela();
    assert.equal(liso((await diz(NAO_AULA)).reply), DA_AULA); assert.equal(await tudoDela(), antes);
    await diz("não, foram 150"); const r150 = await diz(NAO_AULA); assert.equal(liso(r150.reply), DA_AULA.replace("200", "150")); assert.deepEqual(await ganho(6), ["Parcial", 150]);
    await diz("não, foram 600"); assert.equal((await ganho(6))![0], "Recebido"); const tudo = await tudoDela();
    for (const b of [NAO_AULA, SIM_AULA]) assert.equal(liso((await diz(b)).reply), "Agora está assim: da Aula da Lara já caíram R$ 600,00. Se não foi assim, é só me dizer quanto foi.");
    assert.equal(await tudoDela(), tudo);
    await comBonus(emParte); await diz("o rui não me pagou nada", naoCaiu(RUI)); await diz("não, foram 90"); const quitado = await tudoDela();
    for (const b of [NAO_RUI, SIM_RUI]) { const r = await diz(b); assert.match(r.reply, /^Isso mudou depois que eu perguntei, e não mexi em nada\./); assert.equal(pedidos.length, 0); } assert.equal(await tudoDela(), quitado);
  }
});

test("'não' nunca vira 'caiu': enquanto ela não respondeu daquele, o app pergunta de novo", async () => {
  for (const source of ["whatsapp", "app"] as const) {
    const diz = (t: string, r: Saida | null = null) => manda(t, r, TESTE, DIA29, source);
    // os dois de uma vez, cada um com o seu
    for (const [resposta, aula, dele] of [["a lara sim, o rui não", ["Parcial", 200], 0], ["o rui sim, a lara não", ["Pendente", null], 40], ["a lara não e o rui sim", ["Pendente", null], 40], ["nenhum dos dois", ["Pendente", null], 0], ["os dois não", ["Pendente", null], 0], ["nem um nem outro", ["Pendente", null], 0], ["os dois sim", ["Parcial", 200], 40]] as const) {
      await comBonus(devolveu40); const antes = await tudoDela(); await diz("ninguém me pagou nada", naoCaiu(AULA, RUI)); const r = await diz(resposta);
      assert.equal(pedidos.length, 0, resposta); assert.deepEqual([await ganho(6), await rui(), (await dela()).esperando], [aula, dele, undefined], `${resposta}: ${r.reply}`);
      if (dele) assert.ok(liso(r.reply).includes(FICA_RUI), r.reply); if (aula[0] === "Parcial") assert.ok(liso(r.reply).includes(FICA_AULA), r.reply);
      await diz("desfazer"); assert.equal(await tudoDela(), antes, `${resposta}: desfazer`);
    }
    // só de um: o outro ainda é perguntado
    await comBonus(devolveu40); await diz("ninguém me pagou nada", naoCaiu(AULA, RUI)); assert.ok(liso((await diz("o rui não")).reply).endsWith(DA_AULA)); await diz("caiu"); assert.deepEqual([await ganho(6), await rui()], [["Parcial", 200], 0]);
    // o mesmo "não" chegou duas vezes: o segundo não responde pelo Rui
    await comBonus(devolveu40); const antes = await tudoDela(); await diz("ninguém me pagou nada", naoCaiu(AULA, RUI)); await diz("não"); assert.ok(liso((await diz("não")).reply).endsWith(DO_RUI)); assert.equal(await tudoDela(), antes);
    // 26 h depois, escrito: com e sem o cérebro
    for (const frase of ["não", "não caiu", "ela não pagou"]) for (const r of [null, naoCaiu(AULA)]) { await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); await ha(26 * 3600); const so = await tudoDela(); assert.equal(liso((await diz(frase, r)).reply), DA_AULA, frase); assert.equal(await tudoDela(), so, frase); }
    // o cérebro leu "não caiu" e a pergunta já tinha dado lugar a outro assunto: pergunta de novo, e não supõe que é só do que falta
    let meio = "";
    const { mutateDe } = await loja(), outroAssunto = async () => { await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); await ha(60); await diz("uber 25", {}); await mutateDe(TESTE, (d) => { delete d.esperando; }); meio = await tudoDela(); };
    for (const frase of ["a aula ainda não caiu", "não caiu mesmo"]) { await outroAssunto(); assert.ok(liso((await diz(frase, naoCaiu(AULA))).reply).endsWith(DA_AULA), frase); assert.equal(await tudoDela(), meio, frase); }
    // (o que é claramente do que falta não tem dúvida)
    for (const frase of ["o resto da aula ainda não caiu", "os 400 da lara não caíram"]) { await outroAssunto(); await diz(frase, naoCaiu(AULA)); assert.deepEqual([await ganho(6), await marcados(), (await dela()).esperando], [["Parcial", 200], ["inc:6"], undefined], frase); await diz("desfazer"); assert.equal(await tudoDela(), meio, frase); }
    // respondeu "caiu, sim", e voltou atrás
    for (const frase of ["na verdade não caiu", "não, não caiu", "não caiu não"]) { await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); await diz(SIM_AULA); const sim = await tudoDela(); await diz(frase, naoCaiu(AULA)); assert.deepEqual(await ganho(6), ["Pendente", null], frase); await diz("desfazer"); assert.equal(await tudoDela(), sim, frase); }
    await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); await diz(SIM_AULA); assert.equal(liso((await diz("a aula ainda não caiu", naoCaiu(AULA))).reply), DA_AULA);
    // de três: "nenhum dos dois" não diz quais, e "nenhum dos três" diz
    await comBonus(emParte); const tres = await tudoDela(); await diz("ninguém me pagou nada", naoCaiu(AULA, RUI, BONUS)); assert.ok(liso((await diz("nenhum dos dois", naoCaiu(AULA, RUI, BONUS))).reply).endsWith(DA_AULA)); assert.equal(await tudoDela(), tres);
    await diz("nenhum dos três"); assert.deepEqual([await ganho(6), await rui(), await ganho(4)], [["Pendente", null], 0, ["Pendente", null]]); await diz("desfazer"); assert.equal(await tudoDela(), tres);
    // o cérebro fora do ar: o mesmo cuidado, e o que é de outro segue o caminho dele
    await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); await diz(SIM_AULA); const sim = await tudoDela(); await diz("na verdade não caiu"); assert.deepEqual(await ganho(6), ["Pendente", null]); await diz("desfazer"); assert.equal(await tudoDela(), sim);
    await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); const antes2 = await tudoDela(); assert.equal(liso((await diz("a aula ainda não caiu")).reply), DA_AULA); assert.equal(await tudoDela(), antes2);
    await diz("a comissão ainda não caiu"); assert.deepEqual([await ganho(6), await marcados()], [["Parcial", 200], ["inc:2"]]);
  }
});

test("'não, foram 150': é no lugar do que estava, e não a mais; na dúvida, o app confere antes", async () => {
  const CONFERE = "Ainda não mudei nada. Então da Aula da Lara caíram R$ 150,00, e não R$ 200,00?", recebeu = (valor: number, descricao = "Aula da Lara") => ({ acoes: [acao({ tipo: "recebimento", descricao, valor })] }), divide = (quem: string, para: string) => ({ ...linha(quem, "", para), faz: "dividir" });
  for (const source of ["whatsapp", "app"] as const) {
    const diz = (t: string, r: Saida | null = null) => manda(t, r, TESTE, DIA29, source), pergunta = async (mais?: (d: Doc) => void) => { await comBonus(mais); const antes = await tudoDela(); await diz("a lara não me pagou nada", naoCaiu(AULA)); return antes; };
    for (const [frase, fica] of [["foram 150", 150], ["não, foram 150", 150], ["caiu 150 só", 150], ["não, caiu só R$ 150,00", 150], ["sim, mas foram 150", 150], ["não, foram 250", 250], ["não, foram cento e cinquenta", 150]] as const) {
      const antes = await pergunta(), r = await diz(frase); assert.equal(pedidos.length, 0, frase); assert.deepEqual([await ganho(6), (await dela()).esperando], [["Parcial", fica], undefined], `${frase}: ${r.reply}`); assert.ok(liso(r.reply).includes(`faltam R$ ${600 - fica},00`), r.reply);
      await diz("desfazer"); assert.equal(await tudoDela(), antes, `${frase}: desfazer`);
    }
    // caiu tudo, ou mais do que se esperava
    await pergunta(); await diz("não, foram 600"); assert.deepEqual([(await ganho(6))![0], (await dela()).incomes.find((i) => i.id === 6)!.ganhoManual], ["Recebido", 600]);
    await pergunta(); await diz("não, foram 700"); await diz("da Aula da Lara caíram R$ 700,00, só isso"); assert.deepEqual([(await ganho(6))![0], (await dela()).incomes.find((i) => i.id === 6)!.ganhoManual], ["Recebido", 700]);
    // de todo mês: a resposta é do que caiu neste, e não pergunta se é todo mês
    await pergunta((d) => { d.incomes.find((i) => i.id === 6)!.tipo = "Fixo"; }); await diz("não, foram 150"); assert.deepEqual([await ganho(6), (await dela()).esperando], [["Parcial", 150], undefined]);
    // quem deve a ela, igual
    await comBonus(devolveu40); const antes = await tudoDela(); await diz("o rui não me pagou nada", naoCaiu(RUI)); await diz("não, foram 30"); assert.equal(await rui(), 30); await diz("desfazer"); assert.equal(await tudoDela(), antes);
    // não ficou claro, e o cérebro manda dividir, o valor ou um recebimento: confere, e as duas respostas têm botão
    for (const [frase, plano] of [["acho que foram 150", { mudancas: [divide(AULA, "150 caiu; resto")] }], ["acho que foram 150", { mudancas: [linha(AULA, "feito", "nao"), divide(AULA, "150 caiu; resto")] }], ["a lara pagou 150", recebeu(150)], ["acho que foram 150", { mudancas: [linha(AULA, "valor", "150")] }]] as [string, Saida][])
      for (const [k, fica] of [[0, 150], [1, 350]]) {
        const ini = await pergunta(), r = await diz(frase, plano); assert.equal(liso(r.reply), CONFERE, frase); assert.equal(await tudoDela(), ini, frase);
        assert.deepEqual(r.botoes!.map((b) => b.titulo), ["Sim, só isso", "Não, é a mais"]); const botao = r.botoes![k].texto; await diz(botao); assert.deepEqual([await ganho(6), (await dela()).esperando], [["Parcial", fica], undefined], `${frase}: ${botao}`);
        // (tocado de novo, não soma de novo)
        assert.ok(liso((await diz(botao)).reply).startsWith(`Agora está assim: da Aula da Lara já caíram R$ ${fica},00 e faltam`)); assert.equal(pedidos.length, 0);
        await diz("desfazer"); assert.equal(await tudoDela(), ini, `${frase}: desfazer`);
      }
    // depois do "caiu, sim", um valor pode ser dinheiro novo: confere também, e o que já estava anotado do resto continua
    await pergunta(); await diz(SIM_AULA); const sim = await tudoDela(), depois = await diz("a lara pagou 150", recebeu(150)); assert.equal(liso(depois.reply), CONFERE);
    await diz(depois.botoes![0].texto); assert.deepEqual([await ganho(6), await marcados()], [["Parcial", 150], ["inc:6"]]); await diz("desfazer"); assert.equal(await tudoDela(), sim);
    // a confirmação, escrita
    for (const [escrito, fica] of [["sim", 150], ["só isso", 150], ["é a mais", 350], ["não", 200]] as const) { await pergunta(); await diz("acho que foram 150", recebeu(150)); await diz(escrito); assert.equal(pedidos.length, 0); assert.deepEqual([await ganho(6), (await dela()).esperando], [["Parcial", fica], undefined], escrito); }
    // o cérebro fora do ar, depois do "caiu, sim": confere também
    await pergunta(); await diz(SIM_AULA); assert.equal(liso((await diz("foram 150")).reply), CONFERE);
    // "mais 150" soma, como sempre
    await pergunta(); await diz("caiu mais 150", recebeu(150)); assert.deepEqual(await ganho(6), ["Parcial", 350]);
    // sem a pergunta, um recebimento é um recebimento
    await comBonus(); await diz("a lara pagou 150", recebeu(150)); assert.deepEqual(await ganho(6), ["Parcial", 350]);
  }
});

test("a resposta que vem junto com outra coisa: as duas são feitas, e nada se perde calado", async () => {
  const uber = { acoes: [acao({ descricao: "uber", valor: 30 })] }, bonus = { mudancas: [linha(BONUS, "valor", "350")] }, valor = async () => (await dela()).incomes.find((i) => i.id === 4)!.ganhoManual;
  for (const source of ["whatsapp", "app"] as const) {
    const diz = (t: string, r: Saida | null = null) => manda(t, r, TESTE, DIA29, source), gastos = async () => (await dela()).bills.length;
    for (const [frase, r, aula] of [["não, e gastei 30 no uber", uber, ["Pendente", null]], ["não, e gastei 30 no uber", null, ["Pendente", null]], ["sim. gastei 30 no uber", uber, ["Parcial", 200]], ["não caiu e gastei 30 no uber", uber, ["Pendente", null]], ["não, foram 150, e gastei 30 no uber", uber, ["Parcial", 150]],
      ["não, e o bônus agora é 350", bonus, ["Pendente", null]], ["sim, e o bônus agora é 350", bonus, ["Parcial", 200]], ["não, mas o bônus agora é 350", bonus, ["Pendente", null]]] as [string, Saida | null, unknown][]) {
      await comBonus(); const antes = await tudoDela(), tinha = await gastos(); await diz("a lara não me pagou nada", naoCaiu(AULA)); const fala = await diz(frase, r);
      assert.deepEqual([await ganho(6), (await dela()).esperando], [aula, undefined], `${frase}: ${fala.reply}`); assert.deepEqual([await gastos() - tinha, await valor()], r === bonus ? [0, 350] : [1, 300], `${frase}: ${fala.reply}`);
      await diz("desfazer"); assert.equal(await tudoDela(), antes, `${frase}: um desfazer volta as duas`);
    }
    // de dois em dúvida: o gasto entra, e a pergunta do outro vai por último, com os botões
    await comBonus(devolveu40); await diz("ninguém me pagou nada", naoCaiu(AULA, RUI)); const dois = await diz("não, e gastei 30 no uber", uber);
    assert.match(liso(dois.reply), /Anotado: R\$ 30,00.*Isto eu ainda não mudei\. De Rui, R\$ 40,00 já estavam como devolvidos\. Esse dinheiro voltou mesmo\?$/s); assert.deepEqual(dois.botoes?.map((b) => b.texto), [SIM_RUI, NAO_RUI]);
    await diz(SIM_RUI); assert.deepEqual([await ganho(6), await rui()], [["Pendente", null], 40]);
    // depois de outro assunto, o "não" pode ser dele: a outra coisa é feita, e a pergunta volta
    await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); await ha(60); await diz("uber 25", {}); assert.ok(liso((await diz("não, e o bônus agora é 350", bonus)).reply).endsWith(DA_AULA)); assert.deepEqual([await ganho(6), await valor()], [["Parcial", 200], 350]);
    // não deu para separar: a outra coisa é feita (ou espera junto), e a pergunta volta
    await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); const g = await diz("não sei e gastei 30 no uber", uber); assert.match(liso(g.reply), /Anotado: R\$ 30,00/); assert.ok(liso(g.reply).endsWith(DA_AULA), g.reply);
    await comBonus(); await diz("a lara não me pagou nada", naoCaiu(AULA)); assert.ok(liso((await diz("não sei, mas o bônus agora é 350", bonus)).reply).endsWith(DA_AULA)); await diz(NAO_AULA); assert.deepEqual([await ganho(6), await valor()], [["Pendente", null], 350]);
  }
});

test("a comissão de dezembro caiu, dito em janeiro: grava o mesmo que o caminho comum, e não diz que ela costuma marcar", async () => {
  const JAN2 = "2027-01-02", recebeu = async (quem: string) => { const i = (await dela(quem)).incomes.find((x) => x.id === 2)!; return [i.month, i.dia, i.status, i.marcou]; };
  await manda("a comissão de dezembro caiu", { acoes: [acao({ tipo: "recebimento", descricao: "Comissão de dezembro" })] }, comum, JAN2);
  await manda("a comissão de dezembro caiu", { mudancas: [linha(COMISSAO, "feito", "sim")] }, TESTE, JAN2);
  assert.deepEqual(await recebeu(comum), ["2027-01", 2, "Recebido", false]); assert.deepEqual(await recebeu(TESTE), await recebeu(comum));
});

// ───────── o recebimento que ficou do mês passado ─────────

/** O relógio no dia da conversa (o app guarda a hora de cada mensagem), e 40 s de uma para a outra. */
const fala = (hoje: string, source: "whatsapp" | "app" = "whatsapp") => {
  mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: Date.parse(`${hoje}T15:00:00Z`) });
  return async (texto: string, r: Saida | null = null) => {
    mock.timers.tick(40_000); respostas = [r]; pedidos = [];
    const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
    return comUsuario(TESTE, () => runText(texto, { source, today: hoje, hora: 12, agora: new Date() }));
  };
};
afterEach(() => mock.timers.reset());
const JANEIRO = "2027-01-02", PLANTAO = "G22 Plantão", VIDRO = "E9 Téo";
/** De dezembro: um plantão de 480 e um empréstimo de 210. `parte`: quanto já caiu, e em que mês (12, no próprio ganho; 1, em 02/01). */
const comPlantao = async (parte = 120, entrou: 12 | 1 = 12, mais: (d: Doc) => void = () => {}) => {
  await zerar(); const { mutateDe } = await loja(), emJaneiro = entrou === 1 && parte > 0;
  await mutateDe(TESTE, (d) => {
    const g = { ...d.incomes[1], id: 22, descricao: "Plantão", dia: 27, ordem: 22, ganhoManual: 480 - (emJaneiro ? parte : 0), ...(!emJaneiro && parte ? { status: "Parcial" as const, valorRecebido: parte } : {}) };
    d.months.push({ key: "2027-01", guardado: null } as never); d.seq.income = 40;
    d.incomes = [d.incomes[0], g, ...(emJaneiro ? [{ ...g, id: 31, month: "2027-01", dia: 2, ordem: 31, ganhoManual: parte, status: "Recebido", movidoDe: "2026-12" }] : [])] as never;
    d.emprestimos = [{ id: 9, pessoa: "Téo", valor: 210, data: "2026-12-01", devolvido: 45, vence: "2026-12-28" }] as never;
    mais(d);
  });
};
/** Contado por fora: cada lançamento do plantão, quanto já caiu ao todo, em que mês, e o livre dos dois meses. */
const comoEsta = async (hoje = JANEIRO) => {
  const d = await dela(), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia");
  const c = computeAll(datasetOf(d), hoje), livre = (m: string) => { const x = c.months.find((k) => k.key === m); return x ? Math.round(livreDoMes(x).livre * 100) / 100 : null; };
  const caiu = (i: Doc["incomes"][number]) => (i.status === "Recebido" ? i.ganhoManual ?? 0 : i.status === "Parcial" ? i.valorRecebido ?? 0 : 0), dele = d.incomes.filter((i) => i.descricao === "Plantão");
  return { linhas: dele.map((i) => `${i.id} ${i.month}-${i.dia} ${i.ganhoManual} ${caiu(i)}`).sort(), caiu: dele.reduce((s, i) => s + caiu(i), 0), dezembro: livre("2026-12"), janeiro: livre("2027-01") };
};
const botoesDo = (v: number, dia: string) => [`os R$ ${v},00 do Plantão (${dia}) caíram, sim`, `os R$ ${v},00 do Plantão (${dia}) não caíram`];
const NADA_DELE = "o plantão não pagou nada, foi engano", DO_PLANTAO = "Do Plantão, R$ 120,00 já estavam como recebidos. Esse dinheiro caiu mesmo?";

test("a parte que caiu em dezembro, respondida em janeiro: 'caiu, sim' deixa como estava, 'foram 90' troca no mês dela, e nada vai para janeiro", async () => {
  const [SIM, NAO] = botoesDo(120, "27/12");
  for (const source of ["whatsapp", "app"] as const) for (const hoje of [JANEIRO, "2027-01-31", "2027-02-01"]) {
    const diz = fala(hoje, source), pergunta = async () => { await comPlantao(); const p = await diz(NADA_DELE, naoCaiu(PLANTAO)); assert.equal(liso(p.reply), DO_PLANTAO); assert.deepEqual(p.botoes?.map((b) => b.texto), [SIM, NAO]); };
    await comPlantao(); const ini = await comoEsta(hoje), com = (v: number) => ({ ...ini, linhas: [`22 2026-12-27 480 ${v}`], caiu: v, dezembro: Math.round((ini.dezembro! + (v - 120) * 0.7) * 100) / 100 });
    assert.deepEqual(ini, com(120));
    // o toque
    await pergunta(); for (const [b, v] of [[NAO, 0], [SIM, 120], [SIM, 120], [SIM, 120], [NAO, 0], [NAO, 0], [SIM, 120]] as const) { await diz(b); assert.deepEqual({ ...await comoEsta(hoje), dezembro: 0 }, { ...com(v), dezembro: 0 }, `${hoje} ${b}`); }
    assert.deepEqual(await comoEsta(hoje), ini, "não, sim, sim…: igual ao que era");
    // escrito
    await pergunta(); for (const [t, v] of [["não", 0], ["caiu, sim", 120], ["caiu, sim", 120], ["na verdade não caiu", 0], ["na verdade caiu os 120", 120]] as const) { await diz(t); assert.equal((await comoEsta(hoje)).caiu, v, `${hoje} ${t}`); }
    assert.deepEqual(await comoEsta(hoje), ini);
    // o valor certo é no lugar do que estava, no dia e no mês em que estava, e o "desfazer" volta
    for (const t of ["não, foram 90", "só 90", "caiu só 90"]) { await pergunta(); await diz(t); assert.deepEqual([(await comoEsta(hoje)).linhas, (await comoEsta(hoje)).janeiro], [com(90).linhas, ini.janeiro], `${hoje} ${t}`); await diz("desfazer"); assert.deepEqual(await comoEsta(hoje), ini); }
    await pergunta(); const confere = await diz("90"); await diz(confere.botoes![0].texto); assert.deepEqual([(await comoEsta(hoje)).linhas, (await comoEsta(hoje)).janeiro], [com(90).linhas, ini.janeiro]);
    // "caiu, sim", escrito: vale o último valor que a parte teve
    await pergunta(); await diz("foram 90"); await diz("não caiu"); assert.equal((await comoEsta(hoje)).caiu, 0); await diz("caiu, sim"); assert.deepEqual((await comoEsta(hoje)).linhas, com(90).linhas);
    // "foram 90", depois do "não": a mesma parte volta, com o valor novo. E tudo de uma vez: "foram 480"
    await pergunta(); await diz(NAO); await diz("na verdade foram 90"); assert.deepEqual((await comoEsta(hoje)).linhas, com(90).linhas);
    await pergunta(); await diz("não, foram 480"); assert.deepEqual([(await comoEsta(hoje)).linhas, (await comoEsta(hoje)).janeiro], [com(480).linhas, ini.janeiro]);
  }
});

test("a parte que entrou em janeiro, de um plantão de dezembro: 'não pagou nada, foi engano' pergunta, e a resposta mexe só nela", async () => {
  const [SIM, NAO] = botoesDo(120, "2/01"), recebeu = { acoes: [acao({ tipo: "recebimento", descricao: "Plantão", valor: 120 })] };
  for (const source of ["whatsapp", "app"] as const) {
    const diz = fala(JANEIRO, source);
    // dita na conversa, desde o começo: antes, "Tudo bem. Quando cair, é só me contar." deixava os 120 como recebidos
    await comPlantao(0); const sem = await comoEsta(); await diz("o plantão pagou 120", recebeu); const com = await comoEsta(); assert.deepEqual([com.caiu, com.linhas.length], [120, 2]);
    assert.equal(liso((await diz(NADA_DELE, naoCaiu(PLANTAO))).reply), DO_PLANTAO); assert.deepEqual(await comoEsta(), com, "perguntar não muda nada");
    await diz(NAO); assert.deepEqual(await comoEsta(), sem);
    for (const b of [SIM, SIM, SIM]) { await diz(b); assert.deepEqual(await comoEsta(), com, "o mesmo lançamento, no mesmo dia"); }
    await diz(NAO); assert.deepEqual(await comoEsta(), sem); await diz("desfazer"); assert.deepEqual(await comoEsta(), com);
    // o cérebro cita a parte, ou as duas: é a mesma pergunta
    for (const citou of [[PLANTAO], ["G31 Plantão"], [PLANTAO, "G31 Plantão"]]) {
      await comPlantao(120, 1); const ini = await comoEsta(), p = await diz(NADA_DELE, naoCaiu(...citou)); assert.ok(liso(p.reply).endsWith(DO_PLANTAO), `${citou}: ${p.reply}`);
      await diz("não, foram 90"); assert.deepEqual((await comoEsta()).linhas, ["22 2026-12-27 390 0", "31 2027-01-2 90 90"], `${citou}`);
      await diz("desfazer"); assert.deepEqual(await comoEsta(), ini);
    }
    // o modelo leve confirma antes ("Entendi certo?"), e a resposta seguinte ainda é da mesma parte
    await comPlantao(120, 1); soLeve = true; await diz(NADA_DELE, naoCaiu(PLANTAO)); const entendi = await diz("foram 90", { acoes: [acao({ tipo: "recebimento", descricao: "Plantão", valor: 90 })] }); if (entendi.botoes?.some((b) => b.titulo === "Pode mudar")) await diz("pode mudar");
    await diz("caiu, sim", { acoes: [acao({ tipo: "recebimento", descricao: "Plantão", valor: 90 })] }); assert.deepEqual((await comoEsta()).linhas, ["22 2026-12-27 390 0", "31 2027-01-2 90 90"]); soLeve = false;
    // "o resto não caiu" é só do que falta: não pergunta, e a parte fica
    await comPlantao(120, 1); const ini = await comoEsta(), resto = await diz("o resto do plantão ainda não caiu", naoCaiu(PLANTAO)); assert.equal(resto.botoes?.some((b) => b.texto === NAO) ?? false, false); assert.deepEqual(await comoEsta(), ini);
  }
});

test("duas partes, uma em dezembro e outra em janeiro: cada resposta mexe só na parte da pergunta", async () => {
  const [SIM12, NAO12] = botoesDo(120, "27/12"), [SIM1, NAO1] = botoesDo(150, "2/01");
  const duas = () => comPlantao(120, 12, (d) => { const x = d.incomes[1]; x.ganhoManual = 330; d.incomes.push({ ...x, id: 31, month: "2027-01", dia: 2, ordem: 31, ganhoManual: 150, status: "Recebido", valorRecebido: null, movidoDe: "2026-12" } as never); });
  const estado = (falta12: number, em12: number, em1: number) => [`22 2026-12-27 ${falta12} ${em12}`, ...(em1 ? [`31 2027-01-2 ${em1} ${em1}`] : [])];
  await duas(); assert.deepEqual((await comoEsta()).linhas, estado(330, 120, 150));
  const ini = await comoEsta(), diz = fala(JANEIRO);
  const textos = [liso((await diz(NADA_DELE, naoCaiu(PLANTAO))).reply)], primeira = textos[0].includes("R$ 120,00") ? "12" : "1";
  // a pergunta de cada uma, uma depois da outra, com o valor dela
  const seguinte = await diz(primeira === "12" ? SIM12 : SIM1); textos.push(liso(seguinte.reply)); assert.match(textos.join(" "), /R\$ 120,00.*R\$ 150,00|R\$ 150,00.*R\$ 120,00/s);
  await diz(primeira === "12" ? NAO1 : NAO12); assert.deepEqual((await comoEsta()).linhas, primeira === "12" ? estado(480, 120, 0) : estado(330, 0, 150));
  for (const [b, linhas] of primeira === "12" ? [[SIM1, estado(330, 120, 150)], [NAO12, estado(330, 0, 150)], [SIM12, estado(330, 120, 150)], [SIM12, estado(330, 120, 150)]] as const : [[SIM12, estado(330, 120, 150)], [NAO1, estado(480, 120, 0)], [SIM1, estado(330, 120, 150)], [SIM1, estado(330, 120, 150)]] as const) { await diz(b); assert.deepEqual((await comoEsta()).linhas, linhas, b); }
  assert.deepEqual(await comoEsta(), ini);
  // (com duas partes, a pergunta diz de qual mês é)
  assert.match(textos.join(" "), /R\$ 150,00 já estavam como recebidos em 2 de janeiro\. Esse dinheiro caiu mesmo\?/);
  // escrito, "não caiu" é só da última pergunta: a parte já respondida não muda
  for (const r of [null, naoCaiu(PLANTAO)]) {
    await duas(); await diz(NADA_DELE, naoCaiu(PLANTAO)); await diz("foram 90"); await diz("não caiu", r); assert.equal((await comoEsta()).caiu, 90);
    await diz("não caiu", r); assert.equal((await comoEsta()).caiu, 90, "a segunda vez não mexe na outra");
  }
});

test("a dívida do mês passado, já devolvida em parte: 'voltou, sim' não soma, e 'foram 30' fica no lugar", async () => {
  const SIM = "os R$ 45,00 de Téo (28/12) voltaram, sim", NAO = "os R$ 45,00 de Téo (28/12) não voltaram", teo = async () => { const e = (await dela()).emprestimos!; assert.equal(e.length, 1); return [e[0].devolvido, e[0].valor, e[0].vence]; };
  for (const hoje of [JANEIRO, "2027-02-01"]) for (const source of ["whatsapp", "app"] as const) {
    const diz = fala(hoje, source), ini = [45, 210, "2026-12-28"];
    await comPlantao(); const p = await diz("o téo não devolveu nada, foi engano", naoCaiu(VIDRO)); assert.deepEqual(p.botoes?.map((b) => b.texto), [SIM, NAO]);
    for (const [b, v] of [[NAO, 0], [SIM, 45], [SIM, 45], [NAO, 0], [SIM, 45]] as const) { await diz(b); assert.deepEqual(await teo(), [v, 210, "2026-12-28"], b); }
    await comPlantao(); await diz("o téo não devolveu nada, foi engano", naoCaiu(VIDRO)); await diz("não, foram 30"); assert.deepEqual(await teo(), [30, 210, "2026-12-28"]); await diz("desfazer"); assert.deepEqual(await teo(), ini);
  }
});

test("a parte não existe mais (desfeita ou apagada) e ela toca no botão: nada é gravado, e a resposta diz como está", async () => {
  const MUDOU = /^Isso mudou depois que eu perguntei, e não mexi em nada\./, recebeu = { acoes: [acao({ tipo: "recebimento", descricao: "Plantão", valor: 120 })] }, diz = fala(JANEIRO), { mutateDe } = await loja();
  // desfeita: o "desfazer" tirou o recebimento, com a pergunta ainda na tela
  for (const resposta of ["botão", "caiu, sim", "foram 90"]) {
    await comPlantao(0); await diz("o plantão pagou 120", recebeu); const p = await diz(NADA_DELE, naoCaiu(PLANTAO)); await diz("desfazer"); const antes = await comoEsta(); assert.equal(antes.caiu, 0);
    const r = await diz(resposta === "botão" ? p.botoes![0].texto : resposta); assert.match(r.reply, MUDOU, resposta); assert.match(liso(r.reply), /Agora está assim: do Plantão faltam R\$ 480,00/); assert.deepEqual(await comoEsta(), antes, resposta);
  }
  // apagada na tela, em dezembro e em janeiro
  for (const entrou of [12, 1] as const) {
    await comPlantao(120, entrou); const p = await diz(NADA_DELE, naoCaiu(PLANTAO)); await mutateDe(TESTE, (d) => { d.incomes = d.incomes.filter((i) => i.descricao !== "Plantão"); }); const antes = await tudoDela();
    for (const b of p.botoes!) { assert.match((await diz(b.texto)).reply, MUDOU); assert.equal(await tudoDela(), antes); }
  }
  // devolvida pela resposta, e o plantão apagado depois
  await comPlantao(120, 1); const p = await diz(NADA_DELE, naoCaiu(PLANTAO)); await diz(p.botoes![1].texto); await mutateDe(TESTE, (d) => { d.incomes = d.incomes.filter((i) => i.descricao !== "Plantão"); }); const antes = await tudoDela();
  assert.match((await diz(p.botoes![0].texto)).reply, MUDOU); assert.equal(await tudoDela(), antes);
});

test("a pergunta da parte, com outra coisa no meio: o valor do gasto não vira o do recebimento, e o app não pergunta duas vezes", async () => {
  for (const [hoje, entrou] of [["2026-12-29", 12], [JANEIRO, 12], [JANEIRO, 1]] as const) {
    const diz = fala(hoje), pergunta = async () => { await comPlantao(120, entrou); await diz(NADA_DELE, naoCaiu(PLANTAO)); };
    // "foram 95" é do mercado, que veio depois da pergunta
    await pergunta(); await diz("mercado 90", { acoes: [acao({ descricao: "Mercado", valor: 90 })] }); await diz("foram 95", { acoes: [acao({ tipo: "corrigir", alvo: "gasto", descricao: "Mercado", valor_novo: 95 })] });
    assert.deepEqual([(await dela()).bills.at(-1)!.valor, (await comoEsta(hoje)).caiu], [95, 120], hoje);
    // sem o cérebro, não dá para saber de qual é: nada muda, e o app pergunta de novo
    await pergunta(); await diz("mercado 90", { acoes: [acao({ descricao: "Mercado", valor: 90 })] }); assert.equal(liso((await diz("foram 95")).reply), DO_PLANTAO); assert.deepEqual([(await dela()).bills.at(-1)!.valor, (await comoEsta(hoje)).caiu], [90, 120], hoje);
    // "recebi 300", sem dizer de quem: confere antes
    await pergunta(); const r = await diz("recebi 300"); assert.equal(liso(r.reply), "Ainda não mudei nada. Então do Plantão caíram R$ 300,00, e não R$ 120,00?"); assert.equal((await comoEsta(hoje)).caiu, 120);
    // a resposta e um comentário: uma vez só
    await pergunta(); const f = await diz("caíram 120 mas ainda falta", naoCaiu(PLANTAO)); assert.match(liso(f.reply), /^Certo: os R\$ 120,00 ficam\. Do Plantão ainda faltam R\$ 360,00\./); assert.equal(f.reply.match(/Certo: os/g)?.length, 1, f.reply); assert.doesNotMatch(f.reply, /caiu mesmo\?/); assert.equal((await dela()).esperando, undefined); assert.equal((await comoEsta(hoje)).caiu, 120);
  }
  // "não" e um comentário: a parte já não está como recebida, e o app não diz que ela fica
  for (const entrou of [12, 1] as const) {
    const diz = fala(JANEIRO); await comPlantao(120, entrou); await diz(NADA_DELE, naoCaiu(PLANTAO)); const r = await diz("não. vou cobrar amanhã", naoCaiu(PLANTAO));
    assert.equal((await comoEsta()).caiu, 0, r.reply); assert.doesNotMatch(liso(r.reply), /R\$ 0,00 ficam|ficam\./, r.reply);
  }
  // nomes quase iguais: o botão já diz de qual é
  for (const hoje of ["2026-12-29", JANEIRO]) {
    const diz = fala(hoje); await comPlantao(120, 12, (d) => { d.incomes[1].descricao = "Turma 3"; d.incomes.push({ ...d.incomes[1], id: 23, descricao: "Turma 4", valorRecebido: 100 }); });
    const p = await diz("a turma 3 não pagou nada, foi engano", naoCaiu("G22 Turma 3")); for (const [k, v] of [[1, null], [0, 120], [0, 120], [1, null]] as const) { const r = await diz(p.botoes![k].texto); assert.doesNotMatch(r.reply, /Qual dele/, r.reply); assert.deepEqual([(await ganho(22))![1] ?? null, (await ganho(23))![1]], [v, 100], hoje); }
  }
});

// ───────── "só este mês", e depois "é todo mês" ─────────

const PENSAO = "G22 Pensão", MESES = ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04"];
/** A pensão de todo mês, dia 10: um valor por mês, a partir do mês dado (o primeiro é o G22). */
const comPensao = async (desde: string, ...valores: number[]) => {
  await zerar(); const { mutateDe } = await loja(), i0 = MESES.indexOf(desde);
  await mutateDe(TESTE, (d) => {
    const g = { ...d.incomes[1], descricao: "Pensão", tipo: "Fixo", dia: 10, status: "Pendente", valorRecebido: null };
    for (const key of MESES.slice(1, i0 + valores.length)) d.months.push({ key, guardado: null } as never);
    d.incomes = [d.incomes[0], ...valores.map((v, i) => ({ ...g, id: 22 + i, ordem: 22 + i, month: MESES[i0 + i], ganhoManual: v }))] as never; d.seq.income = 40; d.emprestimos = [] as never;
  });
};
const pensao = async () => (await dela()).incomes.filter((i) => i.descricao === "Pensão").sort((a, b) => a.month.localeCompare(b.month)).map((i) => `${i.month}-${i.dia} ${i.ganhoManual}`);
const vale = (campo: string, para: string, quando = "", desde = "") => ({ mudancas: [linha(PENSAO, campo, para, { vale: quando, desde })] });
const SO_ESTE = "so_este", SEMPRE = "daqui_em_diante";

test("'só este mês' e depois 'é todo mês': os meses que vêm mudam também, e não só a resposta 'já está assim'", async () => {
  for (const [hoje, mes, seguinte, nomes] of [["2027-01-04", "2027-01", "2027-02", ["janeiro", "fevereiro"]], ["2027-01-20", "2027-01", "2027-02", ["janeiro", "fevereiro"]], ["2026-12-08", "2026-12", "2027-01", ["dezembro", "janeiro"]]] as const) {
    const diz = fala(hoje);
    // o valor
    await comPensao(mes, 700); await diz("a pensão esse mês vem 850", vale("valor", "850", SO_ESTE)); assert.deepEqual(await pensao(), [`${mes}-10 850`, `${seguinte}-10 700`], hoje);
    const r = await diz("vai ser 850 todo mês agora", vale("valor", "850", SEMPRE)); assert.deepEqual(await pensao(), [`${mes}-10 850`, `${seguinte}-10 850`], hoje);
    assert.match(liso(r.reply), new RegExp(`^Mudei: Pensão: de R\\$ 700,00 para R\\$ 850,00, de ${nomes[1]} em diante\\. O de ${nomes[0]} fica como estava\\.`));
    // dito outra vez, já é de todo mês
    const ini = await tudoDela(); assert.match(liso((await diz("vai ser 850 todo mês agora", vale("valor", "850", SEMPRE))).reply), /^Pensão já está assim: R\$ 850,00/); assert.equal(await tudoDela(), ini);
    await diz("desfazer"); assert.deepEqual(await pensao(), [`${mes}-10 850`, `${seguinte}-10 700`], hoje);
    // o dia
    await comPensao(mes, 700); await diz("a pensão esse mês é dia 25", vale("dia", "25", SO_ESTE)); await diz("na verdade vai ser sempre dia 25 agora", vale("dia", "25", SEMPRE)); assert.deepEqual(await pensao(), [`${mes}-25 700`, `${seguinte}-25 700`], hoje);
  }
  // o botão, e ela muda de ideia
  const diz = fala("2027-01-04"); await comPensao("2027-01", 700); const p = await diz("a pensão vai vir 850", vale("valor", "850")), so = p.botoes?.find((b) => /^Só em janeiro/i.test(b.titulo)); assert.ok(so, p.reply);
  await diz(so.texto); assert.deepEqual(await pensao(), ["2027-01-10 850", "2027-02-10 700"]); await diz("não, é todo mês", vale("valor", "850", SEMPRE)); assert.deepEqual(await pensao(), ["2027-01-10 850", "2027-02-10 850"]);
});

test("'é todo mês' com o valor que já é: muda do primeiro mês diferente, e pergunta quando só um mês no meio é diferente", async () => {
  const diz = fala("2027-01-04"), sempre = () => diz("vai ser 850 todo mês agora", vale("valor", "850", SEMPRE)), de = (...v: number[]) => v.map((x, i) => `${MESES[i + 1]}-10 ${x}`);
  // já é de todo mês
  for (const v of [[850], [850, 850, 850]]) { await comPensao("2027-01", ...v); const ini = await tudoDela(); assert.match(liso((await sempre()).reply), /^Pensão já está assim: R\$ 850,00/); assert.equal(await tudoDela(), ini); }
  // só janeiro e só março
  await comPensao("2027-01", 700, 700, 900, 700); await diz("a pensão esse mês vem 850", vale("valor", "850", SO_ESTE)); assert.deepEqual(await pensao(), de(850, 700, 900, 700)); await sempre(); assert.deepEqual(await pensao(), de(850, 850, 850, 850));
  await diz("desfazer"); assert.deepEqual(await pensao(), de(850, 700, 900, 700));
  // fevereiro já está; março em diante, não
  await comPensao("2027-01", 850, 850, 700, 700); let r = await sempre(); if (r.botoes?.length) r = await diz(r.botoes[0].texto); assert.deepEqual(await pensao(), de(850, 850, 850, 850)); assert.match(liso(r.reply), /de março em diante/);
  // março é diferente e abril já não é: pode ser assim de propósito
  await comPensao("2027-01", 850, 850, 900, 850); const ini = await tudoDela(), p = await sempre(); assert.match(liso(p.reply), /^Ainda não mudei nada\. .*de R\$ 900,00 para R\$ 850,00, de março em diante.*Posso mudar\?/s); assert.equal(await tudoDela(), ini);
  await diz(p.botoes![1].texto); assert.deepEqual(await pensao(), de(850, 850, 900, 850)); const q = await sempre(); await diz(q.botoes![0].texto); assert.deepEqual(await pensao(), de(850, 850, 850, 850));
});

// ───────── dois ganhos de mesmo nome, com uma parte que entrou no mês seguinte ─────────

const AULA_480 = "G22 Aula", AULA_300 = "G23 Aula", ENGANO = "a aula não pagou nada, foi engano";
/** Duas aulas de dezembro, 480 e 300, as duas em aberto. `parte`: 120 da de 300 já em janeiro, sem nada no registro. */
const comAulas = async (parte = false) => {
  await comPlantao(0); const { mutateDe } = await loja();
  await mutateDe(TESTE, (d) => {
    const g = { ...d.incomes[1], descricao: "Aula", dia: 10 };
    d.incomes = [d.incomes[0], g, { ...g, id: 23, ordem: 23, dia: 18, ganhoManual: parte ? 180 : 300 }, ...(parte ? [{ ...g, id: 31, ordem: 31, month: "2027-01", dia: 2, ganhoManual: 120, status: "Recebido", movidoDe: "2026-12" }] : [])] as never;
  });
};
/** Cada aula: "id mês valor quanto caiu". */
const aulas = async () => (await dela()).incomes.filter((i) => i.descricao === "Aula").map((i) => `${i.id} ${i.month} ${i.ganhoManual} ${i.status === "Recebido" ? i.ganhoManual : 0}`).sort();
const pagou = (quem: string, quanto: number) => ({ mudancas: [{ ...linha(quem, "", `${quanto} caiu; resto`), faz: "dividir" }] });

test("duas aulas de mesmo nome, e a de 300 pagou 120 em janeiro: 'não caiu' devolve para a de 300, e nunca para a outra", async () => {
  const diz = fala(JANEIRO), ANTES = ["22 2026-12 480 0", "23 2026-12 300 0"];
  for (const citadas of [[AULA_300], [AULA_480, AULA_300], ["G41 Aula"]]) {
    await comAulas(); await diz("a aula de 300 pagou 120", pagou(AULA_300, 120)); const com = await aulas(); assert.deepEqual(com, ["22 2026-12 480 0", "23 2026-12 180 0", "41 2027-01 120 120"]);
    const p = await diz(ENGANO, naoCaiu(...citadas)); assert.match(liso(p.reply), /Da Aula, R\$ 120,00 já estavam como recebidos\. Esse dinheiro caiu mesmo\?$/, citadas.join()); assert.deepEqual(await aulas(), com);
    await diz(p.botoes![1].texto); assert.deepEqual(await aulas(), ANTES, citadas.join()); await diz(p.botoes![0].texto); assert.deepEqual(await aulas(), com, citadas.join());
    await diz("desfazer"); assert.deepEqual(await aulas(), ANTES);
    // "foram 90"
    await comAulas(); await diz("a aula de 300 pagou 120", pagou(AULA_300, 120)); await diz(ENGANO, naoCaiu(...citadas)); await diz("foram 90"); assert.deepEqual(await aulas(), ["22 2026-12 480 0", "23 2026-12 210 0", "41 2027-01 90 90"], citadas.join());
  }
});

test("as duas aulas pagaram uma parte: cada parte volta para a sua, mesmo devolvidas na mesma resposta", async () => {
  const diz = fala(JANEIRO); await comAulas(); await diz("a aula de 480 pagou 100", pagou(AULA_480, 100)); await diz("a aula de 300 pagou 120", pagou(AULA_300, 120));
  const com = await aulas(); assert.deepEqual(com, ["22 2026-12 380 0", "23 2026-12 180 0", "41 2027-01 100 100", "42 2027-01 120 120"]);
  const p1 = await diz(ENGANO, naoCaiu(AULA_480, AULA_300)), p2 = await diz(p1.botoes![1].texto); assert.deepEqual(await aulas(), com); await diz(p2.botoes![1].texto); assert.deepEqual(await aulas(), ["22 2026-12 480 0", "23 2026-12 300 0"]);
  await diz(p1.botoes![0].texto); await diz(p2.botoes![0].texto); assert.deepEqual(await aulas(), com);
});

test("a aula que não é parte de outra: a que caiu inteira, a que já pagou tudo e a que o registro não diz ficam fora do valor da outra", async () => {
  const diz = fala(JANEIRO), naoCaiuMesmo = async (r: { botoes?: { titulo: string; texto: string }[] }) => { const b = r.botoes?.find((x) => /^(Não caiu|Pode mudar)$/.test(x.titulo)); if (b) await diz(b.texto); };
  const de480 = async () => (await aulas()).find((x) => x.startsWith("22 "));
  for (const citadas of [[AULA_480], [AULA_300], [AULA_480, AULA_300], ["G41 Aula"]]) {
    // a de 300 caiu inteira, em janeiro
    if (citadas[0] !== "G41 Aula") { await comAulas(); await diz("a aula de 300 caiu", { mudancas: [linha(AULA_300, "feito", "sim")] }); await naoCaiuMesmo(await diz(ENGANO, naoCaiu(...citadas))); assert.equal(await de480(), "22 2026-12 480 0", citadas.join()); }
    // pagou 120, e depois o resto
    await comAulas(); await diz("a aula de 300 pagou 120", pagou(AULA_300, 120)); await diz("e agora pagou o resto", { mudancas: [linha(AULA_300, "feito", "sim")] }); await naoCaiuMesmo(await diz(ENGANO, naoCaiu(...citadas))); assert.equal(await de480(), "22 2026-12 480 0", citadas.join());
  }
  // sem o registro (já saiu das últimas 300 mudanças): o app não adivinha
  await comAulas(true); await naoCaiuMesmo(await diz(ENGANO, naoCaiu("G31 Aula"))); assert.deepEqual((await aulas()).slice(0, 2), ["22 2026-12 480 0", "23 2026-12 180 0"]);
});
