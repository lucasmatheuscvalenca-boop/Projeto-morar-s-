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
  for (const q of [comum, TESTE]) await s.mutateDe(q, (d) => { preencher(d); if (q === TESTE) d.testeN = 1; });
});
const zerar = async () => { const { mutateDe } = await loja(); pedidos = []; for (const q of [comum, TESTE]) await mutateDe(q, (d) => { preencher(d); if (q === TESTE) d.testeN = 1; }); };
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
  // (os gastos saem do "Já anotado" e vão, com o código, na lista do que dá para mudar: uma vez só)
  const gastos = "; gasto dez/26 dia 11: Uber 25; gasto dez/26 dia 9: iFood 80"; assert.ok(fora.system[2].text.includes(gastos));
  assert.ok(dentro.system[3].text.startsWith(fora.system[2].text.replace(gastos, "")), "o bloco do dia mudou"); assert.match(dentro.system[3].text, /\nP1 Uber \| 25 \| sex 11\/12 \| Transporte\nP2 iFood \| 80 \| qua 9\/12 \| /);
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
    ["se a comissão não cair até quinta, só vem dia 10", "condicao", "Combinado, se não cair eu passo para o dia 10!", /^Eu ainda não guardo pedido com “se”\. Quando acontecer, me avisa aqui que eu mudo na hora\.$/],
    ["junta a luz com a internet", "juntar", "Juntei as duas.", /^Juntar duas coisas numa só eu ainda não faço\. Dá para tirar uma e mudar o valor da outra\.$/],
    ["faz um pix pro rui de 30", "pagar_por_ela", "Feito!", /^Pagar, transferir e cobrar é com você\. Quando fizer, me avisa que eu marco\.$/],
  ] as const) {
    await zerar();
    const antes = dados(await dela()), r = await manda(msg, { naoDeu, resposta });
    assert.match(r.reply, certo, msg);
    assert.ok(!r.reply.includes(resposta), `${msg}: ${r.reply}`);
    assert.equal(dados(await dela()), antes, msg);
    assert.equal((await dela()).conversa.at(-1)!.texto, r.reply);
  }
});

test("o que não dá, com a coisa perto: uma frase só, a do app, ou a de quem leu quando ela já diz o que não dá; a frase que diz que fez não sai", async () => {
  for (const [msg, naoDeu, resposta, sai] of [
    ["bota a luz só de dois em dois meses", "outro", "Dá para tirar a luz só dos meses em que ela não vem.", false], ["faz um pix pro rui de 30", "pagar_por_ela", "Quando você fizer o Pix, me diz que eu anoto.", false], ["paga tudo aí", "pagar_por_ela", "Você já pagou alguma, ou ainda vai pagar?", false],
    ["junta a luz com a internet", "juntar", "Juntei as duas, posso fazer mais alguma coisa?", false], ["bota a luz só de dois em dois meses", "outro", "Combinado, dá para fazer assim.", false], ["junta a luz com a internet", "juntar", "Um boleto a menos é sempre bom.", false],
    ["junta a luz com a internet", "juntar", "Juntar as duas eu não consigo. Dá para tirar a internet e deixar a luz com o valor das duas.", true],
  ] as const) {
    await zerar(); const antes = dados(await dela()), r = await manda(msg, { naoDeu, resposta }); assert.equal(r.reply.includes(resposta), sai, `${msg}: ${r.reply}`); assert.doesNotMatch(r.reply, /Não mudei nada/, msg); if (!sai) assert.match(r.reply, naoDeu === "pagar_por_ela" ? /^Pagar, transferir e cobrar é com você\. Quando fizer, me avisa que eu marco\.$/ : naoDeu === "outro" ? /^Conta que não vem todo mês eu ainda não faço\. Dá para tirar só o mês em que ela não vem\.$/ : /^Juntar duas coisas numa só eu ainda não faço\. Dá para tirar uma e mudar o valor da outra\.$/); assert.equal(dados(await dela()), antes); assert.equal((await dela()).conversa.at(-1)!.texto, r.reply);
  }
  // com a oferta de todo mês, a frase de gente continua saindo: a mudança já foi feita
  await zerar(); const r = await manda("a luz passa pro dia 22", { mudancas: [linha(LUZ, "dia", "22")], resposta: "Depois do vale fica mais folgado." }); assert.match(liso(r.reply), /^Depois do vale fica mais folgado\.\n\nMudei: Luz.*mande todo mês\.$/s); assert.equal((await dela()).conversa.at(-1)!.texto, r.reply);
  // "deixa como tava": quem leu escolheu "cancela", e a mudança que acabou de ser feita volta
  const { aindaDevo } = await dela(); assert.ok(aindaDevo?.["rec:12:2026-12"]); const c = await manda("desisti, deixa como tava", { comando: "cancela" }); assert.match(c.reply, /[Dd]esf/); assert.equal((await dela()).aindaDevo?.["rec:12:2026-12"], undefined, c.reply);
  // e sem o "cancela": o dia de antes é o que estava lá, duas mudanças atrás, e não pergunta a data
  await zerar(); await manda("a luz passa pro dia 20", { mudancas: [linha(LUZ, "dia", "20")] }); await manda("não pera 20 não 22", { mudancas: [linha(LUZ, "dia", "22")] }); const v = await manda("quer saber, deixa como tava no começo", { mudancas: [linha(LUZ, "dia", "18", { vale: "so_este" })] }); assert.match(liso(v.reply), /Mudei: Luz .*para 18 de dezembro/, v.reply);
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
  assert.match(r.reply, /^Eu ainda não guardo pedido com “se”\. Quando acontecer, me avisa aqui que eu mudo na hora\./); assert.doesNotMatch(r.reply, /Não mudei nada/);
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
  for (const [comando, frase, dela] of [["transforma o freela em meta", "o freela é 550, e transforma em meta", "transforma em meta"], ["emprestei 777 para o Rui", "o freela é 550, e emprestei pro rui", "emprestei pro rui"]]) {
    await zerar();
    const s = await manda(frase, { comando, mudancas: [linha(FREELA, "valor", "550")] }), d = await (await loja()).readDocDe(TESTE);
    assert.ok(s.reply.includes(`Uma parte eu não fiz: *${dela}*`), s.reply); assert.ok(!s.reply.includes(comando), s.reply);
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
    ["a comissão vai ser 4000", [linha(COMISSAO, "valor", "4000")], /(?:Isto eu ainda não mudei|Ainda não mudei nada)\. Entendi:\s+Comissão[^]*Posso mudar\?$/, "pode mudar · Comissão, R$ 4.000,00", (d) => d.incomes.find((i) => i.id === 2)!.ganhoManual === 4000],
    ["tudo que eu tenho pra receber passa pro dia 29", [linha([COMISSAO, FREELA, "G5 Bolo da Rita"], "dia", "29")], /Bolo da Rita é de janeiro: [^]*Mudo também\?$/, "muda também · Bolo da Rita, dia 29", (d) => d.incomes.find((i) => i.id === 5)!.dia === 29],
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
  await comBonus(); const parte = await manda("o bônus ainda não caiu e bota a luz só de dois em dois meses", { mudancas: [linha(BONUS, "feito", "nao")], naoDeu: "outro" }, TESTE, DIA29);
  assert.deepEqual(await marcados(), ["inc:4"]); assert.match(liso(parte.reply), /conta com o bônus.*Uma parte eu não fiz: isso eu ainda não faço/s);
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

test("a parte em dúvida no meio de outros: o que está certo é feito na hora, a pergunta é só do resto, ninguém se perde, e duas dúvidas são uma pergunta depois da outra", async () => {
  const semMudar = "Ainda não mudei nada. ";
  /** Diz `frase`: o que está certo já fica (`feito`), a aula espera a resposta, e dois "desfazer" devolvem tudo. */
  const metade = async (frase: string, resposta: string, plano: Saida, feito: RegExp, fica: () => Promise<unknown>, como: unknown, aula: unknown) => {
    const antes = await tudoDela(), r = await manda(frase, plano, TESTE, DIA29), quem = `${frase} / ${resposta}: ${r.reply}`;
    assert.match(liso(r.reply), feito, quem); assert.ok(liso(r.reply).endsWith(DA_AULA), quem); assert.doesNotMatch(r.reply, /Ainda não mudei nada/, quem); assert.deepEqual([await fica(), await ganho(6)], [como, ["Parcial", 200]], quem);
    await manda(resposta, null, TESTE, DIA29); assert.equal(pedidos.length, 0, quem); assert.deepEqual([await fica(), await ganho(6), (await dela()).esperando], [como, aula, undefined], quem);
    for (let k = 0; k < 2; k++) await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), antes, `${quem}: desfazer`);
  };
  for (const [resposta, aula] of [["caiu", ["Parcial", 200]], ["não", ["Pendente", null]]] as const) {
    // (os outros dois já estavam em aberto: não há o que gravar, e a resposta fala dos três)
    await comBonus(); const a = await respondendo("nada caiu ainda", resposta, semMudar + DA_AULA, naoCaiu(COMISSAO, BONUS, AULA));
    assert.deepEqual([await ganho(6), await marcados()], [aula, ["inc:2", "inc:4", "inc:6"]], resposta); assert.match(liso(a.depois.reply), /Comissão.*Bônus.*Aula da Lara/s);
    await manda("desfazer", {}, TESTE, DIA29); assert.equal(await tudoDela(), a.antes, resposta);
    // a comissão estava como recebida, e é engano: volta na hora
    await comBonus(caida); await metade("a aula e a comissão não caíram, marquei errado", resposta, naoCaiu(AULA, COMISSAO), /^Mudei: Comissão/, () => ganho(2), ["Pendente", null], aula);
    // sem o nome da aula, o "nada" é dela também
    await comBonus(); await metade("ninguém pagou nada, e o bônus agora é 350", resposta, { mudancas: [linha(AULA, "feito", "nao"), linha(BONUS, "valor", "350")] }, /^Mudei: Bônus: de R\$ 300,00 para R\$ 350,00/, async () => (await dela()).incomes.find((i) => i.id === 4)!.ganhoManual, 350, aula);
  }
  // a frase só fala da comissão, e o plano trouxe a aula também: não dá para saber da aula
  await comBonus(caida); await metade("a comissão marquei errado", "caiu", naoCaiu(COMISSAO, AULA), /^Mudei: Comissão/, () => ganho(2), ["Pendente", null], ["Parcial", 200]);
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
    // (quem pagou tudo hoje continua na lista: ouve como está, igual ao ganho que já caiu inteiro)
    for (const b of [NAO_RUI, SIM_RUI]) { const r = await diz(b); assert.equal(liso(r.reply), "Agora está assim: de Rui já voltaram R$ 90,00. Se não foi assim, é só me dizer quanto foi."); assert.equal(pedidos.length, 0); } assert.equal(await tudoDela(), quitado);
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
  // sem dizer: só neste mês, na hora, com o botão "Todo mês". Ela muda de ideia
  const diz = fala("2027-01-04"); await comPensao("2027-01", 700); const p = await diz("a pensão vai vir 850", vale("valor", "850")); assert.deepEqual(p.botoes?.map((b) => b.titulo), ["Todo mês"], p.reply); assert.match(liso(p.reply), /^Mudei: Pensão: de R\$ 700,00 para R\$ 850,00, só em janeiro\..*Se for todo mês, mande todo mês\.$/s);
  assert.deepEqual(await pensao(), ["2027-01-10 850", "2027-02-10 700"]); await diz("não, é todo mês", vale("valor", "850", SEMPRE)); assert.deepEqual(await pensao(), ["2027-01-10 850", "2027-02-10 850"]);
});

test("'é todo mês' com o valor que já é: muda do primeiro mês diferente, e pergunta quando só um mês no meio é diferente", async () => {
  const diz = fala("2027-01-04"), sempre = () => diz("vai ser 850 todo mês agora", vale("valor", "850", SEMPRE)), de = (...v: number[]) => v.map((x, i) => `${MESES[i + 1]}-10 ${x}`);
  // já é de todo mês
  for (const v of [[850], [850, 850, 850]]) { await comPensao("2027-01", ...v); const ini = await tudoDela(); assert.match(liso((await sempre()).reply), /^Pensão já está assim: R\$ 850,00/); assert.equal(await tudoDela(), ini); }
  // só janeiro e só março
  await comPensao("2027-01", 700, 700, 900, 700); await diz("a pensão esse mês vem 850", vale("valor", "850", SO_ESTE)); assert.deepEqual(await pensao(), de(850, 700, 900, 700));
  // (março tinha valor próprio: o app diz, e pergunta se troca também)
  const m = await sempre(); assert.match(liso(m.reply), /Março já tinha valor próprio: R\$ 900,00\. Troco também\?$/); assert.deepEqual(await pensao(), de(850, 700, 900, 700)); await diz(m.botoes![0].texto); assert.deepEqual(await pensao(), de(850, 850, 850, 850));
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

// ───────── as contas (contasPlano.ts) ─────────

const LUZ = "C12 Luz", ALUGUEL = "C10 Aluguel", parteDe = (item: string, para: string) => ({ ...linha(item, "", para), faz: "dividir" });
/** (desmarcar deixa a linha "não paga", como o caminho de sempre: não é dado dela) */
const semMarca = (d: Doc) => dados({ ...d, recurringPaid: d.recurringPaid.filter((p) => p.pago) });
const contasDe = (d: Doc) => ({ contas: d.recurring.map((r) => [r.conta, r.valor, r.valoresMes ?? {}, r.pula ?? []]), pagas: d.recurringPaid.filter((p) => p.pago).map((p) => `${p.recurringId} ${p.month}`).sort(), soltas: d.bills.map((b) => [b.conta, b.month, b.dia, b.valor, b.pago, b.tipo, b.previsto ?? false]) });

test("a conta paga pelo plano deixa a conta, o livre, o por dia e o saldo como o caminho de sempre; a parte paga sai do saldo e do que falta uma vez só", async (t) => {
  const { saldoDeHoje } = await import("../src/lib/saldo"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { porDiaDoResumo } = await import("../src/lib/resumoMes"), { livreDoMes } = await import("../src/lib/diaADia");
  t.mock.timers.enable({ apis: ["Date"], now: AGORA });
  const DIA = "2026-12-21", ve = async (q: string) => { const d = await dela(q), c = computeAll(datasetOf(d), DIA), m = c.overview.atual!, por = porDiaDoResumo(m, DIA); return { ...contasDe(d), saldo: saldoDeHoje(d, c), livre: livreDoMes(m).livre, falta: m.aPagar, pago: m.pago, porDia: por && typeof por === "object" ? por.valor : por, jaSem: d.saldos.at(-1)?.jaSem ?? {} }; };
  const comSaldo = async (q: string, saldo: [string, number] | null) => { if (saldo) { t.mock.timers.setTime(Date.parse(`${saldo[0]}T13:00:00Z`)); await manda(`saldo ${saldo[1]}`, null, q, saldo[0]); } t.mock.timers.setTime(Date.parse(`${DIA}T15:00:00Z`)); };
  for (const saldo of [null, ["2026-12-19", 2000], [DIA, 2000]] as ([string, number] | null)[]) {
    // (a frase seca o app lê sozinho, também no teste: a comparação é com a mesma coisa dita de um jeito que só o cérebro entende)
    for (const [frase, solta, itens] of [["paguei a luz", "opa, da luz já dei conta viu, tá paga", LUZ], ["paguei a luz hoje", "opa, da luz já dei conta hoje, tá paga viu", LUZ], ["paguei a luz de dezembro; paguei o aluguel de dezembro", "opa, da luz e do aluguel de dezembro já dei conta, tão pagos viu", [LUZ, ALUGUEL]]] as [string, string, string | string[]][]) {
      t.mock.timers.setTime(+AGORA); await zerar();
      const ficou: unknown[] = [], disse: string[] = [];
      for (const q of [comum, TESTE]) { await comSaldo(q, saldo); for (const f of q === comum ? frase.split("; ") : [solta]) disse.push(liso((await manda(f, q === comum ? null : { mudancas: [linha(itens, "feito", "sim")] }, q, DIA)).reply)); ficou.push(await ve(q)); }
      assert.ok(pedidos.length === 1, `${solta}: não passou pelo cérebro`);
      assert.deepEqual(ficou[1], ficou[0], `saldo ${saldo}, "${frase}"\n${disse.join("\n")}`);
    }
    // a parte: o livre e o por dia ficam (a conta já estava separada), o saldo desce o que saiu, e o que falta pagar também
    for (const [item, v] of [[LUZ, 100], [ALUGUEL, 500]] as const) {
      t.mock.timers.setTime(+AGORA); await zerar(); await comSaldo(TESTE, saldo);
      const antes = await ve(TESTE), r = await manda(`paguei ${v} de ${item.slice(4)} hoje`, { mudancas: [parteDe(item, `${v} pago; resto`)] }, TESTE, DIA), depois = await ve(TESTE);
      assert.deepEqual([depois.livre, depois.porDia, depois.falta, depois.pago, depois.saldo], [antes.livre, antes.porDia, antes.falta - v, antes.pago + v, antes.saldo == null ? null : antes.saldo - v], `saldo ${saldo}, ${v} de ${item}: ${liso(r.reply)}`);
    }
  }
});

test("paguei 500 do aluguel, pela conversa: diz quanto falta, a conta continua aberta, o resto fecha, e cada 'desfazer' volta um", async () => {
  const zero = semMarca(await dela()), r = await manda("paguei 500 do aluguel hoje", { mudancas: [parteDe(ALUGUEL, "500 pago; resto")], resposta: "Boa." });
  assert.match(liso(r.reply), /Anotei: Aluguel \(R\$ 1\.200,00\): pagos R\$ 500,00, faltam R\$ 700,00, para 30 de dezembro/); const meio = semMarca(await dela());
  await manda("e agora?", { resposta: "Vamos ver." }); assert.match(pedidos[0].system[3].text, /C10 Aluguel \| a pagar 700 de 1200 \| Dez\/26 \| dia 30 \| todo mês/);
  const f = await manda("paguei o resto do aluguel", { mudancas: [linha(ALUGUEL, "feito", "sim")] }); assert.match(liso(f.reply), /Aluguel \(faltavam R\$ 700,00\): paga/);
  await manda("desfazer"); assert.equal(semMarca(await dela()), meio); await manda("desfazer"); assert.equal(semMarca(await dela()), zero);
});

test("dia, valor e outro mês, pela conversa: o botão, o dia que faltava e o desfazer", async () => {
  const luz = async () => (await dela()).recurring.find((r) => r.id === 12)!;
  // o dia novo, sem dizer até quando: faz na hora, só neste mês, e oferece todo mês. O "todo mês" dela não gasta outra leitura
  const inicio = semMarca(await dela()), dias = async () => [(await luz()).dia, (await dela()).aindaDevo?.["rec:12:2026-12"]];
  let r = await manda("a luz agora é dia 22", { mudancas: [linha(LUZ, "dia", "22")] }); assert.match(liso(r.reply), /^Mudei: Luz \(R\$ 180,00\): do dia 18 para 22 de dezembro, só em dezembro\..*Se for todo mês, mande todo mês\.$/s); assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Todo mês"]); assert.deepEqual(await dias(), [18, "2026-12-22"]);
  const so = semMarca(await dela()); r = await manda("todo mês"); assert.equal(pedidos.length, 0); assert.match(liso(r.reply), /Luz .*do dia 18 para 22 de janeiro, de janeiro em diante\. A de dezembro continua no dia 22\./); assert.deepEqual(await dias(), [22, "2026-12-22"]);
  await manda("desfazer"); assert.equal(semMarca(await dela()), so); await manda("desfazer"); assert.equal(semMarca(await dela()), inicio); await zerar();
  // com outra coisa na mensagem, a oferta é a última linha, e o "todo mês" ainda vale; o que ela manda depois não é resposta
  r = await manda("a luz passa pro dia 22 e gastei 30 no mercado", { acoes: [acao({ descricao: "Mercado", valor: 30 })], mudancas: [linha(LUZ, "dia", "22")] }); assert.match(liso(r.reply), /Se for todo mês, mande todo mês\.$/); assert.equal((await dela()).bills.length, 3); await manda("todo mês"); assert.deepEqual(await dias(), [22, "2026-12-22"]); await zerar();
  await manda("a luz passa pro dia 22", { mudancas: [linha(LUZ, "dia", "22")] }); await manda("uber 25"); assert.equal(pedidos.length, 0, "a oferta não é uma pergunta no ar"); assert.deepEqual([...(await dias()), (await dela()).bills.length], [18, "2026-12-22", 3]); await zerar();
  // "20 não, 22": a segunda mensagem acerta o dia, sem perguntar de novo; e quem lê sabe o que ficou no ar
  await manda("passa a luz pro dia vinte", { mudancas: [linha(LUZ, "dia", "20")] }); r = await manda("não pera 20 não 22", { mudancas: [linha(LUZ, "dia", "22")] }); assert.match(pedidos[0].system[3].text, /Se o que mudou só neste mês vale para todos \(Luz, dia 20, só em dezembro\)/);
  assert.match(liso(r.reply), /Mudei: Luz .*do dia 20 para 22 de dezembro, só em dezembro/); assert.deepEqual(await dias(), [18, "2026-12-22"]); await zerar();
  // "joga a luz pra janeiro": agora ele faz, e quem disse que faz é o app
  const zero = semMarca(await dela()); r = await manda("joga a luz pro começo de janeiro", { mudancas: [linha(LUZ, "mes", "2027-01")], resposta: "Passei!" });
  assert.match(liso(r.reply), /Ainda não mudei nada\. Em que dia de janeiro você paga Luz/); assert.doesNotMatch(r.reply, /Passei!/); assert.equal(semMarca(await dela()), zero);
  r = await manda("dia 5", {}); assert.match(liso(r.reply), /Mudei: Luz \(R\$ 180,00\): de 18 de dezembro para 5 de janeiro/); const d = await dela(); assert.deepEqual([d.bills.at(-1)!.conta, d.bills.at(-1)!.month, d.bills.at(-1)!.dia, d.recurring.find((x) => x.id === 12)!.pula], ["Luz de dezembro", "2027-01", 5, ["2026-12"]]);
  await manda("desfazer"); assert.equal(semMarca(await dela()), zero);
});

test("a segunda mensagem corrige a primeira: volta o que era sem perguntar a data, e um nome quase igual pergunta antes de desfazer", async () => {
  // "o aluguel tava certo": o dia de antes não foi dito, e é o que estava lá
  const dia = async (id: number) => (await dela()).recurring.find((x) => x.id === id)!.dia, antes = [await dia(10), await dia(12)];
  await manda("muda o aluguel pro dia 22"); assert.equal(await dia(10), 22, "a frase que o app já conhece muda todo mês");
  let r = await manda("vixe confundi, 22 é a luz. o aluguel tava certo", { mudancas: [linha(ALUGUEL, "dia", "30", { vale: "daqui_em_diante" }), linha(LUZ, "dia", "22", { vale: "daqui_em_diante" })] });
  assert.match(liso(r.reply), /Mudei:\n• Aluguel .*para 30 de dezembro, de dezembro em diante\.\n• Luz .*para 22 de dezembro, de dezembro em diante/, r.reply); assert.deepEqual([await dia(10), await dia(12)], [30, 22]); assert.deepEqual(antes, [30, 18]);
  // um dia que ela não disse, e que nunca foi o dele, continua perguntando
  await zerar(); await manda("muda o aluguel pro dia 22"); r = await manda("vixe confundi, o aluguel tava certo", { mudancas: [linha(ALUGUEL, "dia", "28", { vale: "daqui_em_diante" })] }); assert.match(r.reply, /A data é essa\?/); assert.equal(await dia(10), 22);
  // "rui não, ruy": nada é desfeito antes de ela dizer se é o nome ou outra pessoa
  const deve = async () => { const e = (await dela()).emprestimos![0]; return [e.pessoa, e.devolvido]; };
  const nomes = async () => { await zerar(); const { mutateDe } = await loja(); await mutateDe(TESTE, (d) => { d.emprestimos![0].pessoa = "Dudu"; }); await manda("opa, o dudu me pagou viu", { mudancas: [linha("E1 Dudu", "feito", "sim")] }); assert.deepEqual(await deve(), ["Dudu", 90]); return manda("dudu não, duda", { mudancas: [linha("E1 Dudu", "feito", "nao")] }); };
  r = await nomes(); assert.match(liso(r.reply), /^Ainda não mudei nada\..*Dudu é Duda com o nome errado, ou foi outra pessoa que pagou\?$/s, r.reply); assert.deepEqual(r.botoes?.map((b) => b.titulo), ["O nome é Duda", "Foi outra pessoa", "Deixa como está"]); assert.deepEqual(await deve(), ["Dudu", 90]);
  r = await manda("o nome é Duda"); assert.match(liso(r.reply), /Dudu.*agora é Duda/); assert.deepEqual(await deve(), ["Duda", 90]);
  await nomes(); await manda("foi outra pessoa"); assert.deepEqual(await deve(), ["Dudu", 0]);
  // sem outro nome, "foi engano" desfaz direto
  await zerar(); await manda("opa, o rui me pagou viu", { mudancas: [linha(RUI, "feito", "sim")] }); r = await manda("me enganei, ele não pagou", { mudancas: [linha(RUI, "feito", "nao")] }); assert.deepEqual(await deve(), ["Rui", 0], r.reply);
});

test("o mesmo pagamento vindo do plano e de uma ação, de uma frase ou como gasto entra uma vez só; e o que é outra coisa não some", async () => {
  for (const mais of [{ acoes: [acao({ tipo: "pagar_conta", descricao: "Luz", valor: 180 })] }, { acoes: [acao({ tipo: "gasto", descricao: "Luz", valor: 180 })] }, { comando: "paguei a luz" }, {}] as Saida[]) {
    await zerar(); const r = await manda("opa, da luz já dei conta viu, 180", { ...mais, mudancas: [linha(LUZ, "feito", "sim")] }), d = await dela(); assert.equal(pedidos.length, 1);
    assert.deepEqual([d.bills.length, d.recurringPaid.filter((p) => p.recurringId === 12 && p.pago).length], [2, 1], `${JSON.stringify(mais).slice(0, 80)}: ${r.reply}`);
  }
  for (const mais of [{ acoes: [acao({ tipo: "gasto", descricao: "Luz", valor: 100 })] }, { acoes: [acao({ tipo: "pagar_conta", descricao: "Luz", valor: 100 })] }] as Saida[]) {
    await zerar(); const r = await manda("opa, dei 100 pra luz, falta o resto", { ...mais, mudancas: [parteDe(LUZ, "100 pago; resto")] }), d = await dela(); assert.equal(pedidos.length, 1); assert.deepEqual([d.bills.length, d.bills.at(-1)!.valor, d.recurring.find((x) => x.id === 12)!.valoresMes], [3, 100, { "2026-12": 80 }], r.reply);
  }
  // o plano diz o valor, e a ação diz que pagou
  await zerar(); let r = await manda("a luz veio 214 e eu já paguei", { acoes: [acao({ tipo: "pagar_conta", descricao: "Luz", valor: 214 })], mudancas: [linha(LUZ, "valor", "214", { vale: "so_este" })] }), d = await dela();
  assert.deepEqual([d.recurring.find((x) => x.id === 12)!.valoresMes, d.recurringPaid.some((p) => p.recurringId === 12 && p.pago), d.bills.length], [{ "2026-12": 214 }, true, 2], r.reply);
  // outra coisa junto: as duas acontecem, num desfazer só
  await zerar(); const zero = semMarca(await dela()); r = await manda("opa, da luz já dei conta e gastei 30 no mercado", { acoes: [acao({ descricao: "Mercado", valor: 30 })], mudancas: [linha(LUZ, "feito", "sim")] }); d = await dela(); assert.equal(pedidos.length, 1);
  assert.deepEqual([d.bills.length, d.recurringPaid.some((p) => p.recurringId === 12 && p.pago)], [3, true], r.reply); await manda("desfazer"); assert.equal(semMarca(await dela()), zero);
});

test("na conversa, o valor de um mês que passou, dito pelo nome, sai na primeira vez no modo teste; o de outro nome, não; e para os outros nada muda", async () => {
  const { mutateDe } = await loja(), poe = (d: Doc) => { d.incomes.push(...([["Unhas", 1950], ["Bolos", 730]] as const).map(([descricao, v], i) => ({ ...d.incomes[0], id: 20 + i, month: "2026-11", descricao, tipo: "Outro" as const, ganhoManual: v }))); };
  for (const [quem, resposta, leituras] of [[TESTE, "Com bolo: foram R$ 730,00 em novembro.", 1], [TESTE, "Com bolo: foram R$ 1.950,00 em novembro.", 2], [comum, "Com bolo: foram R$ 730,00 em novembro.", 2]] as const) {
    await zerar(); await mutateDe(quem, poe); const r = await manda("mês passado eu tirei mais com bolo ou com faxina", [{ resposta }, { resposta: "Com bolo." }], quem);
    assert.equal(pedidos.length, leituras, r.reply); if (leituras === 1) assert.match(r.reply, /R\$ 730,00 em novembro/); else assert.doesNotMatch(r.reply, /1\.950/);
  }
});

test("quem pagou hoje continua na lista até o fim do dia: 'foi engano, o rui não pagou' volta o que ele deve", async () => {
  const rui = async () => { const e = (await dela()).emprestimos![0]; return [e.valor, e.devolvido, e.quitadoEm ?? null]; };
  await manda("o rui me pagou", { mudancas: [linha(RUI, "feito", "sim")] }); assert.deepEqual(await rui(), [90, 90, HOJE]);
  const r = await manda("ih, foi engano, o rui não pagou não", { mudancas: [linha(RUI, "feito", "nao")] });
  assert.match(pedidos[0].system[3].text, /\nE1 Rui \| já pagou hoje \| 90 \| Dez\/26 \| dia 22/); assert.deepEqual(await rui(), [90, 0, null], r.reply); assert.match(liso(r.reply), /Rui \(R\$ 90,00\): voltou para o que te devem/);
  // no dia seguinte, sai da lista
  await manda("o rui me pagou", { mudancas: [linha(RUI, "feito", "sim")] }); await manda("oi", { resposta: "Oi." }, TESTE, "2026-12-13"); assert.doesNotMatch(pedidos[0].system[3].text, /E1 Rui/);
});

test("mudou de dezembro em diante: a frase de gente sai, o botão é 'Só em dezembro', e 'só esse mês' vale sem gastar outra leitura", async () => {
  const S = { vale: "daqui_em_diante" }, plano = { mudancas: [linha("C12 Luz", "valor", "200", S)], resposta: "Essa luz não dá sossego." }, luz = async () => { const { ops } = await import("../src/lib/repo"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), d = structuredClone(await dela()); for (const m of ["2027-01", "2027-02"]) ops.ensureMonth(d, m); return computeAll(datasetOf(d), HOJE).months.filter((m) => m.key >= "2026-12").map((m) => m.recorrentes.find((r) => r.recurring.conta === "Luz")?.valor); };
  for (const [resposta, le] of [["só esse mês", 0], ["só em dezembro", 0]] as const) {
    await zerar(); const antes = dados(await dela()), r = await manda("a luz subiu de novo, agora tá 200", plano);
    assert.match(liso(r.reply), /^Essa luz não dá sossego\.\n\nMudei: Luz: de R\$ 180,00 para R\$ 200,00, de dezembro em diante\..*Se for só este mês, mande só em dezembro\.$/s); assert.deepEqual(r.botoes, [{ titulo: "Só em dezembro", texto: "só em dezembro · Luz" }]); assert.deepEqual(await luz(), [200, 200, 200]);
    const s = await manda(resposta, { resposta: "não devia ler" }); assert.equal(pedidos.length, le, resposta); assert.match(liso(s.reply), /^Certo, só em dezembro\. /); assert.deepEqual(await luz(), [200, 180, 180]);
    await manda("desfazer"); assert.deepEqual(await luz(), [200, 200, 200]); await manda("desfazer"); assert.equal(dados(await dela()), antes);
  }
  // dito de outro jeito, quem lê sabe o que está no ar e o que mandar
  await zerar(); await manda("a luz subiu de novo, agora tá 200", plano); await manda("não moça, mês que vem volta ao que era", { mudancas: [linha("C12 Luz", "valor", "180", { ...S, desde: "2027-01" })] });
  assert.match(pedidos[0].system[3].text, /é só deste \(Luz, .*de dezembro em diante\)\. Se ela disser que é só este, mande "mudancas" com o de antes \(valor 180\), "daqui_em_diante" e "desde" 2027-01/); assert.deepEqual(await luz(), [200, 180, 180]);
  // "sim" e "ok" não mudam mais nada
  await zerar(); await manda("a luz subiu de novo, agora tá 200", plano); await manda("ok", { resposta: "Certo." }); assert.deepEqual(await luz(), [200, 200, 200]);
});

test("o plano muda sem perguntar, e a volta vai junto até para quem já anotou bastante; no gasto comum, segue a regra de sempre", async () => {
  const { mutateDe } = await loja(), muitas = (d: Doc) => { d.actions = Array.from({ length: 14 }, (_, k) => ({ id: k + 1, source: "whatsapp", text: "x", summary: "x", createdAt: "2026-12-01T12:00:00Z", undo: [], undone: false })) as never; };
  await mutateDe(TESTE, muitas); const r = await manda("a comissão vem dia 22", { mudancas: [linha(COMISSAO, "dia", "22")] }); assert.match(r.reply, /Errou\? Mande \*desfazer\*\./);
  await zerar(); await mutateDe(TESTE, muitas); const s = await manda("uber 25"); assert.doesNotMatch(s.reply, /Errou\?/);
});

test("o que não dá: a frase de quem leu diz o que não dá e o que é perto; o 'isso eu ainda não faço' não sai repetido", async () => {
  const antes = dados(await dela()), fala = "De dois em dois meses eu não faço. Dá para tirar a luz só dos meses em que ela não vem.";
  const r = await manda("bota a luz só de dois em dois meses", { naoDeu: "outro", resposta: fala }); assert.equal(r.reply, fala); assert.equal(dados(await dela()), antes);
  const s = await manda("bota a luz só de dois em dois meses", { naoDeu: "outro" }); assert.equal(s.reply, "Conta que não vem todo mês eu ainda não faço. Dá para tirar só o mês em que ela não vem.");
  const p = await manda("paga tudo aí", { naoDeu: "pagar_por_ela" }); assert.equal(p.reply, "Pagar, transferir e cobrar é com você. Quando fizer, me avisa que eu marco.");
});

test("o botão de antes, tocado depois de outra mudança ou de outra pergunta: vale só para a dele, sem ler de novo, e a pergunta de agora continua", async () => {
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands"), { ops } = await import("../src/lib/repo");
  const toca = async (b: { texto: string } | undefined) => { assert.ok(b); pedidos = []; const r = await comUsuario(TESTE, () => runText(b.texto, { source: "whatsapp", today: HOJE, hora: 12, agora: AGORA, botao: true })); assert.equal(pedidos.length, 0, "o toque não passa por quem lê"); return r; };
  const { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo");
  const conta = async (nome: string) => { const d = structuredClone(await dela()); ops.ensureMonth(d, "2027-01"); return computeAll(datasetOf(d), HOJE).months.filter((m) => m.key >= "2026-12").map((m) => m.recorrentes.find((r) => r.recurring.conta === nome)!.valor); };
  const veio = (nome: string, cod: string, v: string) => manda(`${nome} veio ${v}`, { mudancas: [linha(cod, "valor", v)] });
  const zero = dados(await dela()), luz = await veio("a luz", "C12 Luz", "214"), aluguel = await veio("o aluguel", "C10 Aluguel", "1250");
  assert.deepEqual([luz.botoes, aluguel.botoes].map((b) => b?.map((x) => x.texto)), [["todo mês · Luz, R$ 214,00"], ["todo mês · Aluguel, R$ 1.250,00"]]);
  const r = await toca(luz.botoes![0]); assert.match(liso(r.reply), /^Mudei: Luz: de R\$ 180,00 para R\$ 214,00, de janeiro em diante/); assert.deepEqual([await conta("Luz"), await conta("Aluguel")], [[214, 214], [1250, 1200]]);
  // tocado de novo, já está; e "todo mês", escrito, é do aluguel, que foi o último
  assert.match(liso((await toca(luz.botoes![0])).reply), /já está assim/i); await manda("todo mês"); assert.equal(pedidos.length, 0); assert.deepEqual([await conta("Luz"), await conta("Aluguel")], [[214, 214], [1250, 1250]]);
  for (let k = 0; k < 4; k++) await manda("desfazer"); assert.equal(dados(await dela()), zero);
  // desfeita a mudança, o botão dela não faz mais nada
  assert.match((await toca(luz.botoes![0])).reply, /^Não mudei nada/); assert.equal(dados(await dela()), zero);
  // com outra pergunta do app no ar ("foi só uma parte?"), a dela continua valendo
  await zerar(); const l2 = await veio("a luz", "C12 Luz", "214"), p = await manda("paguei 500 do aluguel", { acoes: [acao({ tipo: "pagar_conta", descricao: "Aluguel", valor: 500 })] }); assert.match(p.reply, /Foi só uma parte/); assert.ok((await dela()).esperando?.pagou);
  await toca(l2.botoes![0]); assert.deepEqual(await conta("Luz"), [214, 214]); assert.ok((await dela()).esperando?.pagou, "a pergunta do aluguel sumiu"); const pagou = async () => (await dela()).bills.filter((b) => b.conta === "Aluguel").map((b) => b.valor); assert.deepEqual(await pagou(), []); await toca(p.botoes![0]); assert.deepEqual(await pagou(), [500]);
  // e o contrário: o botão do aluguel, com a oferta da luz no ar
  await zerar(); const q = await manda("paguei 500 do aluguel", { acoes: [acao({ tipo: "pagar_conta", descricao: "Aluguel", valor: 500 })] }), l3 = await veio("a luz", "C12 Luz", "214"); await toca(q.botoes![0]); assert.deepEqual([await conta("Luz"), await pagou()], [[214, 180], [500]]); await toca(l3.botoes![0]); assert.deepEqual(await conta("Luz"), [214, 214]);
  // "Pode mudar" e depois "Deixa como está" da mesma pergunta: já mudou, e a resposta não diz que ficou como estava
  await zerar(); const acha = await manda("acho que a luz é 230", { mudancas: [linha("C12 Luz", "valor", "230", { vale: "so_este" })] }), [sim, deixa] = [acha.botoes!.find((b) => b.titulo === "Pode mudar"), acha.botoes!.find((b) => b.titulo === "Deixa como está")];
  await toca(sim); assert.deepEqual(await conta("Luz"), [230, 180]); assert.equal(liso((await toca(deixa)).reply), "Não mudei nada agora: isso você já tinha respondido."); assert.deepEqual(await conta("Luz"), [230, 180]);
});

const COMO_TAVA = { comando: "cancela", resposta: "Pagar antes também é bom." }, oMesDela = async () => { const d = await dela(), { computeAll } = await import("../src/lib/finance"), { datasetOf, ops } = await import("../src/lib/repo"); ops.ensureMonth(d, "2027-01"); ops.ensureMonth(d, "2027-02"); const c = computeAll(datasetOf(d), HOJE); return JSON.stringify([d.aindaDevo ?? {}, c.months.filter((m) => m.key >= "2026-12").map((m) => [m.key, m.recorrentes.map((r) => [r.recurring.conta, r.valor, r.recurring.dia, r.pago]), m.avulsas.map((b) => [b.conta, b.valor, b.dia, b.pago]), m.incomes.filter((x) => !x.auto).map((x) => [x.descricao, x.ganho, x.dia, x.status]).sort()])]); };
test("'deixa como tava', depois de mudar a mesma coisa duas vezes seguidas: volta ao que era antes das duas, e um 'desfazer' devolve de uma vez", async () => {
  const zero = await oMesDela(), par = async (a: Saida, b: Saida) => { await zerar(); const x = await manda("a luz é dia 20", a), um = await oMesDela(), y = await manda("não pera, a luz é dia 22", b), dois = await oMesDela(); assert.notEqual(um, zero, x.reply); assert.notEqual(dois, um, y.reply); return { um, dois }; };
  const M = (...mudancas: unknown[]): Saida => ({ mudancas }), dia = (cod: string, v: string, mais = {}) => linha(cod, "dia", v, mais), LUZ = "C12 Luz", FALAS = ["ah quer saber, deixa como tava que eu vou pagar é amanhã mesmo", "deixa como era", "esquece, deixa quieto", "bota do jeito que tava"];
  for (const [a, b, diz] of [
    ["a luz é dia 20", "não pera, vinte não, vinte e dois", /^[^]*Luz voltou para o dia 18\./], ["a luz deu 200", "não, 210", /Luz voltou para R\$ 180,00\./], ["a comissão é dia 22", "não, dia 23", /Comissão voltou para o dia 20\./], ["a comissão vai ser 900", "aliás, 950", /Comissão voltou para R\$ 800,00\./],
    ["a comissão vem dia 5 de janeiro", "não, dia 10 de janeiro", /Comissão voltou /], ["a comissão chama bônus", "não, chama prêmio", /Prêmio voltou a ser Comissão \(R\$ 800,00, 20 de dezembro\)\./i], ["a luz é dia 20", "e deu 200", /Luz voltou ao que era: R\$ 180,00, 18 de dezembro\./],
    ["a comissão vai ser 900", "e vem metade dia 20 e metade dia 28", /Comissão voltou ao que era: R\$ 800,00, 20 de dezembro\./],
  ] as [string, string, RegExp][]) {
    const G = "G2 Comissão", v = (t: string) => t.match(/\d+(?!.*\d)/)?.[0] ?? "", so = { vale: "so_este" };
    const faz = (t: string, outra: string): unknown => /luz/.test(outra) ? (/deu|210/.test(t) ? linha(LUZ, "valor", v(t)) : dia(LUZ, /vinte e dois/.test(t) ? "22" : v(t))) : /janeiro/.test(t) ? linha(G, "mes", `2027-01-${v(t).padStart(2, "0")}`) : /chama/.test(t) ? linha(G, "nome", t.split(" ").at(-1)!) : /metade/.test(t) ? { ...linha(G, "", t.match(/\d+/g)!.map((x) => `metade 2026-12-${x}`).join("; "), so), faz: "dividir" } : /dia/.test(t) ? dia(G, v(t)) : linha(G, "valor", v(t));
    for (const fala of FALAS.slice(0, /luz é dia 20/.test(a) ? 4 : 1)) {
      await zerar(); const x = await manda(a, M(faz(a, a))), um = await oMesDela(); let seg = faz(b, a) as { itens: string[] };
      if (/chama/.test(b)) { const { itensDoPlano } = await import("../src/lib/mudancas"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), d = await dela(), l = itensDoPlano(d, computeAll(datasetOf(d), HOJE), HOJE).filter((i) => /^(?:Comissão|Bônus)/i.test(i.nome)); seg = { ...seg, itens: [`${l[0].codigo} ${l[0].nome}`] }; }
      const y = await manda(b, M(seg)), dois = await oMesDela(); assert.notEqual(um, zero, `${a}: ${x.reply}`); assert.notEqual(dois, um, `${b}: ${y.reply}`);
      const r = await manda(fala, COMO_TAVA); assert.equal(await oMesDela(), zero, `${a} / ${b} / ${fala}: ${r.reply}`); assert.match(liso(r.reply), diz); assert.doesNotMatch(r.reply, /cancela|não fiz|Marquei|paga\b/);
      // de novo, já está como era; e o "desfazer" volta as duas de uma vez, depois uma de cada vez, como sempre
      assert.match(liso((await manda(fala, COMO_TAVA)).reply), /já está como era/); assert.equal(await oMesDela(), zero);
      await manda("desfazer"); assert.equal(await oMesDela(), dois, r.reply); await manda("desfazer"); assert.equal(await oMesDela(), um); await manda("desfazer"); assert.equal(await oMesDela(), zero);
    }
  }
  // o "todo mês" tocado no meio também volta; "desfazer" ou "cancela", secos, continuam voltando um passo
  await zerar(); await manda("a luz é dia 20", M(dia(LUZ, "20"))); await manda("todo mês"); await manda("deixa como tava", COMO_TAVA); assert.equal(await oMesDela(), zero);
  for (const seco of ["desfazer", "cancela"]) { const { um } = await par(M(dia(LUZ, "20")), M(dia(LUZ, "22"))); await manda(seco, { comando: "desfazer" }); assert.equal(await oMesDela(), um, seco); }
  // sem ninguém para ler, a frase dela basta; e "deixa como está" não volta nada
  await par(M(dia(LUZ, "20")), M(dia(LUZ, "22"))); const s = await manda("deixa como tava", null); assert.equal(await oMesDela(), zero, s.reply); const { dois } = await par(M(dia(LUZ, "20")), M(dia(LUZ, "22"))); await manda("deixa como está", null); assert.equal(await oMesDela(), dois);
  // com uma pergunta no ar, é dela que ela desistiu: o que já tinha mudado fica. E quem lê marcar a luz como paga não vale: ela só vai pagar amanhã
  for (const lido of [COMO_TAVA, null]) { const { dois } = await par(M(dia(LUZ, "20")), M(dia(LUZ, "22"))), p = await manda("acho que o aluguel é 1300", M(linha("C10 Aluguel", "valor", "1300", { vale: "so_este" }))); assert.match(p.reply, /\?/); await manda("deixa como tava", lido); assert.equal(await oMesDela(), dois); assert.equal((await dela()).esperando, undefined); }
  await par(M(dia(LUZ, "20")), M(dia(LUZ, "22"))); const amanha = await manda(FALAS[0], { ...COMO_TAVA, acoes: [acao({ tipo: "pagar_conta", descricao: "Luz", valor: 180, data: "2026-12-13" })] }); assert.equal((await dela()).recurringPaid.some((x) => x.recurringId === 12 && x.pago), false, amanha.reply); assert.equal(await oMesDela(), zero, amanha.reply);
  // junto de outra mudança, na mesma mensagem
  await par(M(dia(LUZ, "20")), M(dia(LUZ, "22"))); const j = await manda("deixa a luz como tava, e o aluguel é dia 28", { comando: "cancela", mudancas: [dia("C10 Aluguel", "28")] }), d = await dela(); assert.deepEqual([d.aindaDevo?.["rec:12:2026-12"], d.aindaDevo?.["rec:10:2026-12"]], [undefined, "2026-12-28"], j.reply);
});
test("'deixa a luz como tava' só mexe na luz: não apaga outra coisa, nem um pagamento por baixo, e um 'desfazer' sempre devolve", async () => {
  const LUZ = "C12 Luz", ALUGUEL = "C10 Aluguel", M = (...mudancas: unknown[]): Saida => ({ mudancas }), gastos = async () => (await dela()).bills.length, zero = await oMesDela(), tinha = await gastos();
  const mercado = () => manda("gastei 50 no mercado", { acoes: [acao({ descricao: "Mercado", valor: 50 })] });
  // a luz não mudou, e o último passo é de outra coisa: o gasto fica, e a resposta diz que não mudou
  for (const lido of [COMO_TAVA, { comando: "desfazer" }, null]) {
    await zerar(); await mercado(); const r = await manda("deixa a luz como tava", lido); assert.equal(await gastos(), tinha + 1, r.reply); assert.match(liso(r.reply), /Não mudei Luz/);
    await zerar(); await manda("o aluguel é 1300", M(linha(ALUGUEL, "valor", "1300"))); const era = await oMesDela(), a = await manda("a luz deixa como tava", lido); assert.equal(await oMesDela(), era, a.reply); assert.match(liso(a.reply), /Não mudei Luz/);
  }
  // junto de outro pedido: só o outro é feito
  await zerar(); await mercado(); const j = await manda("deixa a luz como tava, e o aluguel é 1300", { comando: "cancela", ...M(linha(ALUGUEL, "valor", "1300")) }); assert.equal(await gastos(), tinha + 1, j.reply); assert.match(liso(j.reply), /Não mudei Luz[^]*Aluguel[^]*1\.300,00/);
  // duas numa mensagem só: com o nome de uma, só ela volta, e a resposta diz que a outra fica; sem nome, voltam as duas, e o "desfazer" devolve
  await zerar(); await manda("a luz veio 214 e o aluguel 1300", M(linha(LUZ, "valor", "214"), linha(ALUGUEL, "valor", "1300"))); const duas = await oMesDela(); assert.notEqual(duas, zero);
  const u = await manda("a luz deixa como tava", COMO_TAVA); assert.equal(await oMesDela(), duas.replace('["Luz",214,18,false]', '["Luz",180,18,false]'), u.reply); assert.match(liso(u.reply), /Luz está em R\$ 180,00, dia 18\. O resto fica como você pediu\./); await manda("desfazer"); assert.equal(await oMesDela(), duas);
  await manda("deixa como tava", COMO_TAVA); assert.equal(await oMesDela(), zero); await manda("desfazer"); assert.equal(await oMesDela(), duas);
  // o que ela já pagou da conta não some por baixo da volta do valor
  await zerar(); await manda("paguei 80 da luz, falta o resto", M({ ...linha(LUZ, "", "80 pago; resto"), faz: "dividir" })); const paga80 = await oMesDela(), b = await gastos(); assert.equal(b, tinha + 1);
  await manda("a luz veio 214", M(linha(LUZ, "valor", "214"))); const v = await manda("deixa a luz como tava", COMO_TAVA); assert.deepEqual([await gastos(), await oMesDela()], [b, paga80], v.reply);
  // e o pagamento sozinho, se foi a última coisa, ainda volta
  await zerar(); await manda("paguei a luz", null); const pg = await manda("deixa a luz como tava", COMO_TAVA); assert.equal((await dela()).recurringPaid.some((x) => x.recurringId === 12 && x.month === "2026-12" && x.pago), false, pg.reply); assert.equal(await oMesDela(), zero);
});
test("'deixa como tava' com outra coisa no meio: volta só o último passo, diz o que voltou e pergunta da outra; com o nome, volta a que ela disse", async () => {
  const LUZ = "C12 Luz", dia = (cod: string, v: string): Saida => ({ mudancas: [linha(cod, "dia", v)] }), zero = await oMesDela(), da = async (id: number) => (await dela()).aindaDevo?.[`rec:${id}:2026-12`]?.slice(8) ?? String((await dela()).recurring.find((x) => x.id === id)!.dia);
  const mercado = () => manda("gastei 50 no mercado", { acoes: [acao({ descricao: "Mercado", valor: 50 })] });
  // outra conta no meio
  await manda("a luz é dia 20", dia(LUZ, "20")); await manda("o aluguel é dia 28", dia("C10 Aluguel", "28")); let r = await manda("deixa como tava", COMO_TAVA); assert.deepEqual([await da(12), await da(10)], ["20", "30"], r.reply);
  assert.match(liso(r.reply), /Aluguel voltou para o dia 30\.[^]*Você também mudou Luz, que antes era dia 18\. É para voltar para lá\?$/); assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Volta como era", "Deixa como está"]);
  const meio = await oMesDela(); await manda("sim", null); assert.equal(await oMesDela(), zero); await manda("desfazer"); assert.equal(await oMesDela(), meio);
  // o botão faz o mesmo, sem passar por quem lê; e "deixa como está" não muda nada
  for (const [k, fica] of [[0, zero], [1, meio]] as const) {
    await zerar(); await manda("a luz é dia 20", dia(LUZ, "20")); await manda("o aluguel é dia 28", dia("C10 Aluguel", "28")); r = await manda("deixa como tava", COMO_TAVA); pedidos = [];
    const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands"), t = await comUsuario(TESTE, () => runText(r.botoes![k].texto, { source: "whatsapp", today: HOJE, hora: 12, agora: AGORA, botao: true })); assert.equal(await oMesDela(), fica, t.reply); assert.equal(pedidos.length, 0);
  }
  // um gasto no meio, e a mesma conta antes e depois dele: um passo só, e a pergunta
  await zerar(); await manda("a luz é dia 20", dia(LUZ, "20")); await mercado(); await manda("a luz é dia 22", dia(LUZ, "22")); r = await manda("deixa como tava", COMO_TAVA); assert.equal(await da(12), "20", r.reply); assert.match(liso(r.reply), /Luz voltou para o dia 20\.[^]*Luz, que antes era dia 18\. É para voltar para lá\?$/); await manda("sim", null); assert.deepEqual([await da(12), (await dela()).bills.length], ["18", 3]);
  // o gasto por último: é ele que volta, e a pergunta é da luz
  await zerar(); await manda("a luz é dia 20", dia(LUZ, "20")); await mercado(); r = await manda("deixa como tava", COMO_TAVA); assert.deepEqual([await da(12), (await dela()).bills.length], ["20", 2], r.reply); assert.match(liso(r.reply), /Desfeito: Anotado: R\$ 50,00[^]*Luz, que antes era dia 18/);
  // com o nome, é a luz, e o gasto fica
  await zerar(); await manda("a luz é dia 20", dia(LUZ, "20")); await manda("a luz é dia 22", dia(LUZ, "22")); await mercado(); r = await manda("a luz deixa como tava", COMO_TAVA); assert.deepEqual([await da(12), (await dela()).bills.length], ["18", 3], r.reply);
  // duas depois do gasto: ainda é um passo só, e a pergunta diz de onde ela saiu
  await zerar(); await manda("a luz é dia 20", dia(LUZ, "20")); await mercado(); await manda("a luz é dia 22", dia(LUZ, "22")); await manda("a luz é dia 23", dia(LUZ, "23")); r = await manda("deixa como tava", COMO_TAVA); assert.equal(await da(12), "22", r.reply); assert.match(liso(r.reply), /Luz, que antes era dia 18\./);
  // o dia que ela mudou depois em outra conta fica, e um "desfazer" devolve só a luz
  await zerar(); await manda("a luz é dia 20", dia(LUZ, "20")); await manda("o aluguel é dia 28", dia("C10 Aluguel", "28")); r = await manda("a luz deixa como tava", COMO_TAVA); assert.deepEqual([await da(12), await da(10)], ["18", "28"], r.reply); await manda("desfazer"); assert.deepEqual([await da(12), await da(10)], ["20", "28"]);
  // mudada na tela: o que ela fez lá não volta junto
  const { mutateDe } = await loja(), { ops } = await import("../src/lib/repo"); await zerar(); await manda("a luz é dia 20", dia(LUZ, "20")); await manda("a luz é dia 22", dia(LUZ, "22")); await mutateDe(TESTE, (d) => { ops.log(d, "app", "Luz", ops.mudarValorFixa(d, 12, 190, "2026-12")); });
  const tela = await oMesDela(); r = await manda("deixa a luz como tava", COMO_TAVA); assert.equal(await oMesDela(), tela); assert.match(liso(r.reply), /Não mudei nada: Luz mudou de outro jeito depois disso\. Me diz como era/); r = await manda("deixa como tava", COMO_TAVA); assert.equal((await dela()).recurring.find((x) => x.id === 12)!.valor, 180); assert.equal(await da(12), "22", r.reply);
});
test("'deixa como tava' na conta deste mês já paga: a mudança só valia para a frente, ela volta e o app diz como ficou, e o 'desfazer' devolve", async () => {
  const { mutateDe } = await loja(), { ops } = await import("../src/lib/repo"), LUZ = "C12 Luz", tudo = async () => { const d = await dela(); return JSON.stringify([d.recurring, d.aindaDevo ?? {}, d.bills.length]); };
  const paga = async () => { await zerar(); await mutateDe(TESTE, (d) => { ops.setRecurringPaid(d, 12, "2026-12", true); }); };
  const daqui = { vale: "daqui_em_diante", desde: "2027-01" };
  for (const [frase, faz, diz] of [
    ["a luz agora é 220 todo mês", linha(LUZ, "valor", "220", daqui), /Luz de janeiro voltou para R\$ 180,00\./], ["a luz passou pro dia 25 todo mês", linha(LUZ, "dia", "25", daqui), /Luz de janeiro voltou para o dia 18\./],
    ["tira a luz", { ...linha(LUZ, "", "", daqui), faz: "apagar" }, /Luz voltou ao que era: R\$ 180,00, 18 de janeiro\./],
  ] as [string, unknown, RegExp][]) for (const lido of [{ comando: "cancela" }, null] as (Saida | null)[]) {
    await paga(); const zero = await tudo(), m = await manda(frase, { mudancas: [faz] }), um = await tudo(); assert.notEqual(um, zero, m.reply);
    const r = await manda("deixa como tava", lido); assert.equal(await tudo(), zero, r.reply); assert.match(liso(r.reply), diz); assert.doesNotMatch(liso(r.reply), /Não mudei nada/);
    // de novo, já está; e o "desfazer" devolve a mudança
    assert.match(liso((await manda("deixa como tava", lido)).reply), /já está como era|Não mudei nada|Ainda não mexi|nada/i); assert.equal(await tudo(), zero); await manda("desfazer"); assert.equal(await tudo(), um, r.reply);
  }
  // duas seguidas na mesma conta: volta ao que era antes das duas, e diz o valor
  await paga(); const zero = await tudo(); await manda("a luz agora é 220 todo mês", { mudancas: [linha(LUZ, "valor", "220", daqui)] }); await manda("230 na verdade", { mudancas: [linha(LUZ, "valor", "230", daqui)] });
  const r = await manda("deixa como tava", { comando: "cancela" }); assert.equal(await tudo(), zero, r.reply); assert.match(liso(r.reply), /Luz de janeiro voltou para R\$ 180,00\./);
});
test("volta uma e muda outra na mesma mensagem: primeiro volta o que estava no ar, depois muda, a resposta mostra os dois, e um 'desfazer' devolve os dois", async () => {
  const dia = async (id: number) => { const d = await dela(); return d.aindaDevo?.[`rec:${id}:2026-12`] ?? d.recurring.find((x) => x.id === id)!.dia; }, foto = async () => { const d = await dela(); return semMarca(d) + JSON.stringify(d.aindaDevo ?? {}); }, poe = () => manda("aluguel dia 22", { mudancas: [linha(ALUGUEL, "dia", "22")] }), FRASE = "vixe confundi, 22 é a luz. o aluguel tava certo";
  const zero = await foto(), luz22 = [linha(LUZ, "dia", "22")];
  // o cérebro escreve "cancela" ou "desfazer", numa frase ou numa ação, com a oferta de "todo mês" no ar
  for (const volta of [{ comando: "cancela" }, { comando: "desfazer" }, { comando: "Desfaz." }, { acoes: [acao({ tipo: "desfazer" })] }] as Saida[]) {
    await zerar(); await poe(); const meio = await foto(); assert.notEqual(meio, zero, "o aluguel não mudou");
    const r = await manda(FRASE, { ...volta, mudancas: luz22, resposta: "Com tanta conta, é fácil trocar." }), t = liso(r.reply), onde = `${JSON.stringify(volta).slice(0, 60)}: ${t}`;
    assert.deepEqual([await dia(10), await dia(12)], [30, "2026-12-22"], onde); assert.match(t, /Desfeito: Aluguel .*dia 30 para 22 de dezembro.*\n\nMudei: Luz .*dia 18 para 22 de dezembro, só em dezembro\.[^]*Se for todo mês, mande todo mês\.$/, onde); assert.doesNotMatch(t, /não fiz|cancela|Desfaz\./i, onde); assert.deepEqual(r.botoes?.map((b) => b.texto), ["todo mês · Luz, dia 22"]);
    // o "todo mês" agora é da luz
    const oferta = await foto(); await manda("todo mês"); assert.deepEqual([(await dela()).recurring.find((x) => x.id === 12)!.dia, (await dela()).recurring.find((x) => x.id === 10)!.dia], [22, 30]); await manda("desfazer"); assert.equal(await foto(), oferta);
    // a mensagem inteira volta de uma vez, e a de antes, no outro "desfazer"
    await manda("desfazer"); assert.equal(await foto(), meio, onde); await manda("desfazer"); assert.equal(await foto(), zero, onde);
  }
  // com ações no lugar do plano: "não era o aluguel, era 22 de uber"
  for (const volta of [{ comando: "cancela" }, { comando: "desfazer" }]) {
    await zerar(); await poe(); const meio = await foto(), r = await manda("não, confundi: foi 22 de uber, o aluguel tava certo", { ...volta, acoes: [acao({ descricao: "Uber", valor: 22 })] }); assert.equal(await dia(10), 30, r.reply); assert.equal((await dela()).bills.length, 3); assert.match(liso(r.reply), /Desfeito: Aluguel[^]*Uber/); assert.doesNotMatch(r.reply, /não fiz|cancela/i);
    await manda("desfazer"); assert.equal(await foto(), meio, r.reply);
  }
  // o plano e uma ação junto, e o "todo mês" já tocado: volta a conta como ela era antes das duas
  await zerar(); await poe(); await manda("todo mês"); let r = await manda(`${FRASE}, e gastei 30 no mercado`, { comando: "cancela", mudancas: luz22, acoes: [acao({ descricao: "Mercado", valor: 30 })] }); assert.deepEqual([(await dela()).recurring.find((x) => x.id === 10)!.dia, await dia(10), await dia(12), (await dela()).bills.length], [30, 30, "2026-12-22", 3], r.reply); assert.doesNotMatch(r.reply, /não fiz/);
  // o plano também arruma a que voltou: já está certa, e nada é feito duas vezes
  await zerar(); await poe(); r = await manda(FRASE, { comando: "cancela", mudancas: [linha(ALUGUEL, "dia", "30"), ...luz22] }); assert.deepEqual([await dia(10), await dia(12)], [30, "2026-12-22"], r.reply);
  // com uma pergunta sem resposta, nada tinha mudado: ela sai do ar, e o resto é feito
  await zerar(); await mandaPergunta(); const antes = (await dela()).actions.length; r = await manda("não, deixa a comissão. a luz é que é dia 22", { comando: "cancela", mudancas: luz22 }); assert.deepEqual([(await dela()).incomes.find((i) => i.id === 2)!.ganhoManual, await dia(12), (await dela()).actions.length], [800, "2026-12-22", antes + 1], r.reply); assert.match(r.reply, /ficou como estava/); assert.doesNotMatch(r.reply, /não fiz|cancela/i);
  // sem nada para voltar, ela fica sabendo, sem ler o nome do comando; e o que é de outra conversa não volta
  await zerar(); r = await manda("cancela, a luz é dia 22", { comando: "cancela", mudancas: luz22 }); assert.equal(await dia(12), "2026-12-22"); assert.match(liso(r.reply), /Uma parte eu não fiz: não achei o que é para voltar ao que era/); assert.doesNotMatch(r.reply, /cancela/i);
  const { mutateDe } = await loja(); await zerar(); await poe(); await mutateDe(TESTE, (d) => { const ha = (seg: number) => new Date(Date.now() - seg * 1000).toISOString(); d.actions.at(-1)!.createdAt = ha(90); d.conversa.forEach((m) => { m.at = ha(90); }); d.conversa.push({ de: "voce", texto: "bom dia", at: ha(30), via: "whatsapp" }); });
  r = await manda("cancela, a luz é dia 22", { comando: "cancela", mudancas: luz22 }); assert.deepEqual([await dia(10), await dia(12)], ["2026-12-22", "2026-12-22"], r.reply); assert.match(r.reply, /não achei o que é para voltar/);
  // o nome de um comando nunca aparece: o que não deu para fazer é dito com as palavras dela
  await zerar(); for (const [comando, frase, diz] of [["tira o 2", "a luz é dia 22, e tira o segundo da lista", /não entendi tudo o que você pediu|tira o segundo da lista/], ["sim", "a luz é dia 22, beleza", /não entendi tudo/], ["zera o mercado", "a luz é dia 22 e o mercado zera pra mim", /o mercado zera pra mim/]] as const) { r = await manda(frase, { comando, mudancas: luz22 }); assert.ok(!r.reply.includes(`*${comando}*`), r.reply); if (/não fiz/.test(r.reply)) assert.match(r.reply, diz); }
  // a volta vale mesmo quando o resto precisa de resposta
  await zerar(); await poe(); r = await manda("confundi, o aluguel tava certo, acho que é a comissão que é 4000", { comando: "cancela", mudancas: [linha(COMISSAO, "valor", "4000")] }); assert.equal(await dia(10), 30); assert.match(liso(r.reply), /Desfeito: Aluguel[^]*Isto eu ainda não mudei[^]*Posso mudar\?$/); await manda("sim"); assert.equal((await dela()).incomes.find((i) => i.id === 2)!.ganhoManual, 4000);
});

test("a mesma frase mandada duas vezes seguidas não soma duas vezes: pergunta, e só repete se ela tocar; 'mais 400' e a frase depois de desfazer são feitas na hora", async () => {
  const frase = "paguei 400 do aluguel, falta o resto", plano = { mudancas: [parteDe(ALUGUEL, "400 pago; resto")] }, pagou = async () => (await dela()).bills.filter((b) => b.conta === "Aluguel" && b.pago).map((b) => b.valor), zero = semMarca(await dela());
  await manda(frase, plano); assert.deepEqual(await pagou(), [400]);
  for (const outra of [frase, "Paguei 400 do aluguel,  falta o resto"]) { const r = await manda(outra, plano); assert.deepEqual(await pagou(), [400], r.reply); assert.match(liso(r.reply), /Isso você já me disse agora há pouco, e eu já anotei\. Faço de novo\?$/); assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Faz de novo", "Deixa como está"]); }
  await manda("deixa como está"); assert.deepEqual(await pagou(), [400]);
  let r = await manda(frase, plano); await manda(r.botoes![0].texto); assert.deepEqual(await pagou(), [400, 400]); await manda("desfazer"); assert.deepEqual(await pagou(), [400]);
  // desfeita, a frase de novo é a primeira
  await manda("desfazer"); assert.equal(semMarca(await dela()), zero); r = await manda(frase, plano); assert.deepEqual(await pagou(), [400], r.reply);
  // dita de outro jeito, é mais uma parte
  r = await manda("paguei mais 400 do aluguel", { mudancas: [parteDe(ALUGUEL, "400 pago; resto")] }); assert.deepEqual(await pagou(), [400, 400], r.reply);
});

test("o que não deu é dito uma vez só: com a frase de quem leu, o 'Uma parte eu não fiz' do app não vai junto; se a frase não diz, vai", async () => {
  const naoDa = "Trocar o nome dessa dívida eu não consigo, ela continua como empréstimo da cunhada. Mas quando você falar da Socorro, já sei que é ela.", frase = "aquele empréstimo da cunhada bota o nome dela é socorro", sobre = ["a cunhada que emprestou o dinheiro se chama Socorro"];
  let r = await manda(frase, { sobre, naoDeu: "fora_da_lista", resposta: naoDa }), t = liso(r.reply); assert.ok(t.includes(naoDa), t); assert.match(t, /Socorro\. Vou levar isso em conta/); assert.doesNotMatch(t, /Uma parte eu não fiz|não achei isso/, t); assert.equal((await dela()).sobre?.length, 1);
  // a frase não diz o que ficou de fora: quem diz é o app
  for (const resposta of ["", "Que bom que ela ajudou.", "Não dá para gastar mais nada este mês."]) { await zerar(); r = await manda(frase, { sobre, naoDeu: "fora_da_lista", resposta }); assert.match(liso(r.reply), /Uma parte eu não fiz: não achei isso no que você tem anotado\. Me diz o nome ou o valor\?/, resposta); }
  // com uma mudança feita, e sem mais nada feito
  await zerar(); r = await manda("a luz é dia 22, e bota o nome da dívida de socorro", { mudancas: [linha(LUZ, "dia", "22", { vale: "so_este" })], naoDeu: "outro", resposta: "O nome da dívida eu não troco por aqui." }); t = liso(r.reply); assert.match(t, /O nome da dívida eu não troco por aqui\.[^]*Mudei: Luz/); assert.doesNotMatch(t, /isso eu ainda não faço/, t);
  await zerar(); r = await manda(frase, { naoDeu: "fora_da_lista", resposta: naoDa }); t = liso(r.reply); assert.equal(t, naoDa);
});
const mandaPergunta = () => manda("a comissão vai ser 4000", { mudancas: [linha(COMISSAO, "valor", "4000")] });

test("a conta que ela passou para o mês que vem, paga antes: é ela que fica paga, e não um gasto novo; sem o cérebro também, e fora do modo teste nada muda", async () => {
  const { mutateDe } = await loja(), { ops } = await import("../src/lib/repo"), novo = async () => { await zerar(); for (const q of [comum, TESTE]) await mutateDe(q, (d) => { for (const r of d.recurring) ops.setRecurringPaid(d, r.id, "2026-11", true); }); };
  const luzes = async (quem = TESTE) => (await dela(quem)).bills.filter((b) => /luz/i.test(b.conta)).map((b) => `${b.month} ${b.conta} ${b.valor} ${b.pago ? "paga" : "aberta"}`);
  for (const frase of ["paguei a luz", "paguei a luz de dezembro", "paguei 180 da luz"]) {
    await novo(); await manda("a luz desse mês eu só pago dia 5 de janeiro", { mudancas: [linha(LUZ, "mes", "2027-01-05")] }); assert.deepEqual(await luzes(), ["2027-01 Luz de dezembro 180 aberta"]);
    const r = await manda(frase, null); assert.match(liso(r.reply), /^Paga: Luz de dezembro/, `${frase}: ${r.reply}`); assert.deepEqual(await luzes(), ["2027-01 Luz de dezembro 180 paga"], frase);
    await manda("desfazer", null); assert.deepEqual(await luzes(), ["2027-01 Luz de dezembro 180 aberta"]);
  }
  // uma parte paga e o resto adiado: "paguei a luz" é o resto
  await novo(); await manda("paguei 100 da luz, o resto só dia 5 de janeiro", { mudancas: [parteDe(LUZ, "100 pago; resto 2027-01-05")] }); await manda("paguei a luz", null); assert.ok((await luzes()).includes("2027-01 Luz de dezembro 80 paga"), (await luzes()).join());
  // a avulsa que só tem o mesmo nome, com outro valor, não é ela; e fora do modo teste segue como sempre
  const avulsa = async (quem: string) => mutateDe(quem, (d) => { ops.addBill(d, { month: "2027-01", conta: "Dentista", valor: 200, dia: 5 }); }), dentista = async (quem = TESTE) => (await dela(quem)).bills.filter((b) => b.conta === "Dentista").map((b) => `${b.month} ${b.valor} ${b.pago ? "paga" : "aberta"}`).sort();
  await novo(); await avulsa(TESTE); await manda("paguei 90 do dentista", null); assert.deepEqual(await dentista(), ["2026-12 90 paga", "2027-01 200 aberta"]);
  await novo(); await avulsa(comum); const r = await manda("paguei o dentista", null, comum); assert.match(liso(r.reply), /^Quanto foi\?/); assert.deepEqual(await dentista(comum), ["2027-01 200 aberta"]);
});
