// "Já paguei só 500 do aluguel", com o Aluguel de 1.200 em aberto: só os 500 ficam pagos, e o app diz quanto falta. Antes a conta inteira
// saía como paga, com e sem o cérebro. Sem o "só", o app pergunta: "Foi só uma parte, ou o aluguel ficou em R$ 500,00?". Vale para todos, com e sem o modo teste, pelo caminho inteiro da mensagem. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "so-parte-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "1,1";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

const HOJE = "2026-12-12", AGORA = new Date("2026-12-12T15:00:00Z");
const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
const acao = (x: Record<string, unknown>) => ({
  tipo: "pagar_conta", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null,
  categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x,
});
/** as ações que o cérebro de mentira manda; null: fora do ar */
let acoes: unknown[] | null = [], chamadas = 0;
/** o que mais ele manda, e o último pedido que chegou a ele */
let resposta = "", comandoDele = "", pedido = "";
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  const b = JSON.parse(String(init.body)) as { model: string; output_config: { format: { schema: { properties: Record<string, unknown> } } } };
  chamadas++; pedido += String(init.body);
  if (!acoes) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  const tudo: Record<string, unknown> = { ...nada, acoes, resposta, comando: comandoDele }, props = b.output_config.format.schema.properties;
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(Object.fromEntries(Object.keys(props).map((k) => [k, tudo[k]]))) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const loja = () => import("../src/lib/store");
let comum = "", TESTE = "", vazio: Doc;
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
async function prepara(quem: string, mais: (d: Doc) => void = () => {}) {
  await (await loja()).mutateDe(quem, (d) => {
    for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
    Object.assign(d, structuredClone(vazio), { semIniciativa: true, comecoFeito: "2026-10-01T12:00:00Z", passeioEm: "2026-10-01T12:00:00Z" });
    d.settings = { ...d.settings, comecoEm: "2026-10-01", perfil: "clt", recebe: "fixo" } as never;
    d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null })) as never;
    d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as never;
    const c = (id: number, conta: string, valor: number, dia: number, x = {}) => ({ id, conta, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa" as const, dia, ordem: id, ...x });
    d.recurring = [c(10, "Aluguel", 1200, 15), c(11, "Internet", 100, 20), c(12, "Luz", 180, 18), c(13, "Natação", 80, 22), c(14, "Faxina", 100, 1, { semana: 5 })] as never;
    d.bills = [{ id: 1, month: "2026-12", conta: "Dentista", tipo: "Fixa", dia: 20, valor: 400, pago: false, noCartao: false, origem: "app", previsto: true, createdAt: "2026-12-02T12:00:00.000Z" }] as never;
    d.seq = { ...d.seq, income: 1, bill: 60, recurring: 20 };
    mais(d);
  });
}
const manda = async (texto: string, a: unknown[] | null, quem: string) => {
  acoes = a; chamadas = 0;
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  const r = await comUsuario(quem, () => runText(texto, { source: "whatsapp", today: HOJE, hora: 12, agora: AGORA }));
  return { ...r, texto: r.reply.replace(/\u00a0/g, " ").replace(/\*/g, "") };
};
/** o que sobra do mês, quanto ainda falta pagar da conta e quanto dela já saiu */
async function conta(quem: string, nome: string) {
  const { comUsuario } = await loja(), { getComputed } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia");
  const m = (await comUsuario(quem, () => getComputed(HOJE))).c.overview.atual!;
  const linhas = [...m.recorrentes.map((r) => ({ nome: r.recurring.conta, valor: r.valor, pago: r.pago })), ...m.avulsas.map((b) => ({ nome: b.conta, valor: b.valor, pago: b.pago }))].filter((x) => x.nome === nome);
  const soma = (pago: boolean) => linhas.filter((x) => x.pago === pago).reduce((s, x) => s + x.valor, 0);
  return { falta: soma(false), saiu: soma(true), livre: livreDoMes(m).livre };
}
const foto = async (quem: string) => { const d = await (await loja()).readDocDe(quem); return JSON.stringify([d.bills, d.recurring.map((r) => ({ ...r, valoresMes: r.valoresMes ?? {} })), d.recurringPaid.filter((p) => p.pago)]); };
/** uma conta a mais, em aberto neste mês; `x`, o que ela tem de diferente */
const mais = (nome: string, valor: number, x: object = {}) => (d: Doc) => { d.recurring.push({ ...d.recurring[0], id: 30, conta: nome, valor, dia: 20, inicio: "2026-10-01", ...x }); d.recurringPaid.push(...["2026-10", "2026-11"].map((month) => ({ recurringId: 30, month, pago: true }))); };
const deNovembro = (valor: number) => ({ valoresMes: { "2026-11": valor } });
const TODOS = async () => [[comum, "fora do teste"], [TESTE, "modo teste"]] as const;

test("só uma parte: os 500 saem, faltam 700, o livre não muda e desfazer volta; sem o cérebro e com ele", async () => {
  for (const [quem, onde] of await TODOS()) for (const [frase, nome, valor, inteira] of [
    ["já paguei só 500 do aluguel", "Aluguel", 500, 1200], ["paguei apenas 500 do aluguel", "Aluguel", 500, 1200], ["só paguei 500 do aluguel", "Aluguel", 500, 1200], ["consegui pagar só 500 do aluguel", "Aluguel", 500, 1200],
    ["já paguei só quinhentos reais do aluguel", "Aluguel", 500, 1200], ["paguei uma parte do aluguel, 500", "Aluguel", 500, 1200], ["já paguei 500 do aluguel, falta o resto", "Aluguel", 500, 1200], ["paguei só 500 do aluguel, tá?", "Aluguel", 500, 1200],
    ["paguei o aluguel só 500", "Aluguel", 500, 1200], ["já paguei só 40 da natação", "Natação", 40, 80], ["paguei só 90 da internet", "Internet", 90, 100], ["paguei só 150 do dentista", "Dentista", 150, 400],
  ] as const) for (const cerebro of [false, true]) {
    await prepara(quem);
    const em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${frase}`, antes = await foto(quem), era = await conta(quem, nome);
    const r = await manda(frase, cerebro ? [acao({ descricao: nome, valor, data: HOJE })] : null, quem), fica = await conta(quem, nome);
    assert.deepEqual([fica.saiu, fica.falta, fica.livre], [valor, inteira - valor, era.livre], `${em} → ${r.texto}`);
    assert.match(r.texto, new RegExp(`Pago: R\\$ ${valor},00 de ${nome}\\. Faltam R\\$ ${inteira - valor},00`), em);
    await manda("desfazer", null, quem);
    assert.equal(await foto(quem), antes, `${em}: desfazer`);
  }
});

test("o resto com dia, ou '500 de 1200': com o cérebro, marca a parte; sem ele, não marca nada (pede uma coisa de cada vez)", async () => {
  for (const [quem, onde] of await TODOS()) for (const [frase, nome, valor, falta] of [["paguei 500 do aluguel, o resto eu pago dia 20", "Aluguel", 500, 700], ["paguei 500 de 1200 do aluguel", "Aluguel", 500, 700], ["paguei 500 de 1200 do aluguel", "Aluguel", 1200, 700], ["já paguei só 40 da natação de 80", "Natação", 40, 40]] as const) for (const [cerebro, certo] of [[true, [nome === "Natação" ? 40 : 500, falta]], [false, [0, nome === "Natação" ? 80 : 1200]]] as const) {
    await prepara(quem);
    const r = await manda(frase, cerebro ? [acao({ descricao: nome, valor, data: HOJE })] : null, quem), c = await conta(quem, nome);
    assert.deepEqual([c.saiu, c.falta], certo, `${onde}: ${frase} → ${r.texto}`);
  }
});

test("o que não é uma parte continua como era: preço, conta inteira, pergunta, a parte de quem divide a casa", async () => {
  for (const [quem, onde] of await TODOS()) for (const [frase, nome, saiu, falta] of [
    ["paguei só o aluguel", "Aluguel", 1200, 0], ["paguei o aluguel", "Aluguel", 1200, 0], ["paguei 95 na internet", "Internet", 95, 0], ["paguei só 96 na internet", "Internet", 96, 0], ["paguei 1150 do aluguel", "Aluguel", 1150, 0],
    ["já paguei só 500 do aluguel?", "Aluguel", 0, 1200], ["paguei só 1200 do aluguel", "Aluguel", 1200, 0], ["paguei 200 da luz", "Luz", 200, 0],
  ] as const) {
    await prepara(quem);
    const r = await manda(frase, null, quem), fica = await conta(quem, nome);
    assert.deepEqual([fica.saiu, fica.falta], [saiu, falta], `${onde}: ${frase} → ${r.texto}`);
  }
});

test("duas contas na mesma frase: a parte é só de quem ela disse; na de toda semana, sai só aquela semana", async () => {
  for (const [quem, onde] of await TODOS()) {
    await prepara(quem);
    const r = await manda("paguei só 500 do aluguel e a luz deu 180 certinho, paga", [acao({ descricao: "Aluguel", valor: 500, data: HOJE }), acao({ descricao: "Luz", valor: 180, data: HOJE })], quem);
    const [a, l] = [await conta(quem, "Aluguel"), await conta(quem, "Luz")];
    assert.deepEqual([a.saiu, a.falta, l.saiu, l.falta], [500, 700, 180, 0], `${onde} → ${r.texto}`);
    const f = await manda("paguei só 100 da faxina", null, quem), x = await conta(quem, "Faxina");
    assert.match(f.texto, /Pago: R\$ 100,00 de Faxina\. Faltam R\$ 300,00 \(de R\$ 400,00\)/, onde); assert.deepEqual([x.saiu, x.falta], [100, 300], onde);
  }
});

test("na dúvida de qual conta é, a resposta 'é essa conta' também marca só a parte", async () => {
  for (const [quem, onde] of await TODOS()) {
    await prepara(quem);
    const r = await manda("paguei só 500 do aluguel do carro", null, quem), sim = r.texto.match(/responda (.+?) \(É essa conta\)/)?.[1];
    assert.deepEqual([(await conta(quem, "Aluguel")).saiu, Boolean(sim)], [0, true], `${onde} → ${r.texto}`);
    const f = await manda(sim!, null, quem), c = await conta(quem, "Aluguel");
    assert.deepEqual([c.saiu, c.falta], [500, 700], `${onde}: ${sim} → ${f.texto}`);
  }
});

test("a segunda parte abate do que falta, e o resto inteiro fecha a conta", async () => {
  for (const [quem, onde] of await TODOS()) {
    await prepara(quem);
    await manda("já paguei só 500 do aluguel", null, quem);
    const r = await manda("paguei só mais 300 do aluguel", [acao({ descricao: "Aluguel", valor: 300, data: HOJE })], quem);
    const c = await conta(quem, "Aluguel");
    assert.deepEqual([c.saiu, c.falta], [800, 400], `${onde} → ${r.texto}`);
    await manda("paguei o aluguel", null, quem);
    const f = await conta(quem, "Aluguel");
    assert.deepEqual([f.saiu, f.falta], [1200, 0], onde);
  }
});

const P = (descricao: string, valor: number, mais = {}) => acao({ descricao, valor, data: HOJE, ...mais });
const PERGUNTA = /Foi só uma parte, ou [ao]s? .+ fic(?:ou|aram) em R\$ [\d.,]+\?/;

test("'paguei 500 do aluguel', sem dizer se é uma parte: pergunta com dois botões, nada muda antes, e cada resposta faz a sua", async () => {
  for (const [quem, onde] of await TODOS()) for (const [frase, nome, valor, inteira] of [
    ["paguei 500 do aluguel", "Aluguel", 500, 1200], ["paguei o aluguel 500", "Aluguel", 500, 1200], ["paguei 1100 do aluguel", "Aluguel", 1100, 1200], ["paguei a luz 80", "Luz", 80, 180], ["paguei só 1100 no aluguel", "Aluguel", 1100, 1200], ["paguei 60 da internet", "Internet", 60, 100], ["paguei 150 do dentista", "Dentista", 150, 400],
  ] as const) for (const cerebro of [false, true]) for (const [k, respostas] of [[0, ["", "só uma parte", "foi só uma parte", "não, uma parte", "não foi tudo", "falta o resto"]], [1, ["", `ficou em ${valor}`, "teve desconto", "a conta toda", "ficou nesse valor", "o valor mudou"]]] as const) for (const resposta of cerebro ? respostas.slice(0, 1) : respostas) {
    await prepara(quem);
    const em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${resposta || `botão ${k + 1}`}`, antes = await foto(quem), era = await conta(quem, nome);
    const r = await manda(frase, cerebro ? [P(nome, valor)] : null, quem);
    assert.match(r.texto, PERGUNTA, em); assert.match(r.texto, /Ainda não mudei nada\.$/, em); assert.equal(await foto(quem), antes, em);
    assert.deepEqual(r.botoes?.map((b) => b.titulo.replace(/\u00a0/g, " ")), ["Só uma parte", `Ficou em R$ ${valor === 1100 ? "1.100" : valor},00`], em); assert.ok(r.botoes!.every((b) => b.titulo.length <= 20), em);
    const f = await manda(resposta || r.botoes![k].texto, null, quem), fica = await conta(quem, nome);
    assert.deepEqual([fica.saiu, fica.falta, Math.round(fica.livre - era.livre)], k ? [valor, 0, inteira - valor] : [valor, inteira - valor, 0], `${em}: ${f.texto}`);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), antes, `${em}: desfazer`);
  }
});

test("quem já disse que é a conta toda não ouve a pergunta", async () => {
  for (const [quem, onde] of await TODOS()) for (const [frase, valor] of [["paguei o aluguel, ficou em 500", 500], ["paguei o aluguel todo, 500", 500], ["paguei 900 no aluguel com desconto", 900], ["quitei o aluguel por 1000", 1000], ["esse mês o aluguel saiu por 1000 e já paguei", 1000]] as const) for (const cerebro of [false, true]) {
    await prepara(quem);
    const r = await manda(frase, cerebro ? [P("Aluguel", valor)] : null, quem), c = await conta(quem, "Aluguel");
    assert.deepEqual([c.saiu, c.falta], [valor, 0], `${onde}: ${frase} → ${r.texto}`);
  }
  // o "tudo" e o "veio 500" de outra coisa não contam: pergunta
  for (const frase of ["já recebi tudo e paguei 500 do aluguel", "veio 500 de freela e paguei 500 do aluguel", "caiu 2000 e já paguei 500 do aluguel"]) { await prepara(comum); assert.match((await manda(frase, [P("Aluguel", 500)], comum)).texto, PERGUNTA, frase); assert.equal((await conta(comum, "Aluguel")).saiu, 0, frase); }
  // e o contrário: "não paguei tudo" é uma parte
  await prepara(comum); await manda("não paguei o aluguel todo, foi 500", [P("Aluguel", 500)], comum); const c = await conta(comum, "Aluguel"); assert.deepEqual([c.saiu, c.falta], [500, 700]);
});

test("'sim' não diz qual das duas, 'não' deixa como está, e outro valor ou outro assunto não vira resposta", async () => {
  for (const [quem, onde] of await TODOS()) {
    await prepara(quem); const antes = await foto(quem);
    const pergunta = () => manda("paguei 500 do aluguel", null, quem);
    await pergunta(); const s = await manda("sim", null, quem); assert.match(s.texto, /Ainda não mudei nada\. Foi só uma parte, ou o aluguel ficou em R\$ 500,00\?/, onde); assert.equal(s.botoes?.length, 2); assert.equal(await foto(quem), antes);
    await manda("só uma parte", null, quem); assert.equal((await conta(quem, "Aluguel")).falta, 700, onde); await manda("desfazer", null, quem);
    await pergunta(); assert.match((await manda("não", null, quem)).texto, /^Certo, fica como está\./, onde); assert.equal(await foto(quem), antes, onde);
    for (const outra of ["não ficou em 500", "não foi só uma parte"]) { await prepara(quem); await pergunta(); await manda(outra, null, quem); assert.equal((await conta(quem, "Aluguel")).saiu, 0, `${onde}: ${outra}`); }
    await prepara(quem); await pergunta(); await manda("gastei 20 no mercado", null, quem); assert.deepEqual([(await conta(quem, "Mercado")).saiu, (await conta(quem, "Aluguel")).saiu], [20, 0], onde);
    // a resposta com mais uma coisa junto: as duas entram
    await prepara(quem); await pergunta(); await manda("só uma parte, e gastei 20 no mercado", null, quem); assert.deepEqual([(await conta(quem, "Mercado")).saiu, (await conta(quem, "Aluguel")).saiu, (await conta(quem, "Aluguel")).falta], [20, 500, 700], onde);
  }
});

test("duas contas na mesma mensagem: cada uma com as suas frases, e sem botão que não diz de qual é", async () => {
  for (const [quem, onde] of await TODOS()) {
    await prepara(quem); const antes = await foto(quem), r = await manda("paguei 500 do aluguel e 60 da luz", [P("Aluguel", 500), P("Luz", 60)], quem);
    assert.equal(await foto(quem), antes, r.texto); assert.equal(r.botoes?.length ?? 0, 0, onde);
    const frases = [...r.texto.matchAll(/mande (paguei .+?) ou (paguei .+?)\.(?:\n|$)/g)].map((m) => [m[1], m[2]]); assert.deepEqual(frases, [["paguei uma parte de aluguel de dezembro, 500", "paguei aluguel de dezembro, ficou em 500"], ["paguei uma parte de luz de dezembro, 60", "paguei luz de dezembro, ficou em 60"]], r.texto);
    await manda("só uma parte", null, quem); assert.equal(await foto(quem), antes, `${onde}: uma parte de qual?`);
    await manda(frases[0][0], null, quem); await manda(frases[1][1], null, quem);
    const [a, l] = [await conta(quem, "Aluguel"), await conta(quem, "Luz")]; assert.deepEqual([a.saiu, a.falta, l.saiu, l.falta], [500, 700, 60, 0], onde);
    // com um gasto junto: o gasto entra, e a pergunta fica com os botões
    await prepara(quem); const g = await manda("gastei 20 no mercado e paguei 500 do aluguel", [acao({ tipo: "gasto", descricao: "Mercado", valor: 20, data: HOJE }), P("Aluguel", 500)], quem);
    assert.equal((await conta(quem, "Mercado")).saiu, 20, g.texto); assert.match(g.texto, /Essa eu ainda não marquei/); assert.equal(g.botoes?.length, 2, onde);
  }
});

test("a do mês passado, que venceu: a pergunta diz o mês, e a resposta vai para ele", async () => {
  for (const [quem, onde] of await TODOS()) for (const [k, certo] of [[0, "parte"], [1, "toda"]] as const) {
    await prepara(quem, (d) => { d.settings = { ...d.settings, comecoEm: "2026-10-01" }; d.recurring.find((r) => r.conta === "Aluguel")!.inicio = "2026-11-01"; d.recurring.find((r) => r.conta === "Aluguel")!.dia = 12; }); // a de dezembro vence hoje, e também está em aberto
    const r = await manda("paguei 500 do aluguel de novembro", null, quem); assert.match(r.texto, /Aluguel de novembro aqui é de R\$ 1\.200,00\. Foi só uma parte, ou o aluguel de novembro ficou em R\$ 500,00\?/, onde);
    await manda(r.botoes![k].texto, null, quem);
    const d = await (await loja()).readDocDe(quem), rec = d.recurring.find((x) => x.conta === "Aluguel")!, paga = d.recurringPaid.some((p) => p.recurringId === rec.id && p.month === "2026-11" && p.pago);
    assert.deepEqual([rec.valoresMes?.["2026-11"], paga, rec.valoresMes?.["2026-12"]], certo === "parte" ? [700, false, undefined] : [500, true, undefined], onde);
  }
});

test("quem lê a mensagem sabe da pergunta, responde com uma das duas frases, e a frase dele não sai por cima da pergunta", async () => {
  for (const [quem, onde] of await TODOS()) for (const [comando, saiu, falta] of [["paguei uma parte de aluguel, 500", 500, 700], ["paguei aluguel, ficou em 500", 500, 0]] as const) {
    await prepara(quem); resposta = "Boa, menos uma."; const r = await manda("o aluguel eu já dei 500 pro dono", [P("Aluguel", 500)], quem); resposta = "";
    assert.doesNotMatch(r.texto, /Boa/, onde); assert.match(r.texto, PERGUNTA, onde);
    comandoDele = comando; pedido = ""; await manda("então, foi o que deu pra acertar com ele agora", [], quem); comandoDele = "";
    assert.match(pedido, /paguei uma parte de aluguel de dezembro, 500\* ou \*paguei aluguel de dezembro, ficou em 500/, onde);
    const c = await conta(quem, "Aluguel"); assert.deepEqual([c.saiu, c.falta], [saiu, falta], `${onde}: ${comando}`);
  }
  // a resposta exata não precisa dele
  for (const [r, falta] of [["só uma parte", 700], ["ficou em 500", 0]] as const) { await prepara(comum); await manda("paguei 500 do aluguel", [P("Aluguel", 500)], comum); await manda(r, [], comum); assert.equal(chamadas, 0, r); assert.equal((await conta(comum, "Aluguel")).falta, falta, r); }
  // sem a pergunta no ar, a frase não vale nem está nas instruções
  await prepara(comum); comandoDele = "paguei uma parte de aluguel, 500"; pedido = ""; await manda("então, foi o que deu pra acertar com ele agora", [], comum); comandoDele = "";
  assert.doesNotMatch(pedido, /uma parte de aluguel/); assert.equal((await conta(comum, "Aluguel")).saiu, 0);
});

test("a de toda semana, sem o 'só': sai o que ela pagou, e o mês não vira pago", async () => {
  for (const [quem, onde] of await TODOS()) { await prepara(quem); const r = await manda("paguei 100 da faxina", null, quem), x = await conta(quem, "Faxina"); assert.match(r.texto, /Pago: R\$ 100,00 de Faxina\. Faltam R\$ 300,00/, onde); assert.deepEqual([x.saiu, x.falta], [100, 300], onde); }
  // nem a do gás, que varia
  await prepara(comum, mais("Gás", 100, { semana: 5 })); const r = await manda("paguei 300 do gás", null, comum), x = await conta(comum, "Gás"); assert.match(r.texto, /Pago: R\$ 300,00 de Gás\. Faltam R\$ 100,00/); assert.deepEqual([x.saiu, x.falta], [300, 100]);
});

test("a conta 'Cartão de crédito', que é só a previsão da fatura: nunca vira paga inteira, e o caminho que o app diz funciona", async () => {
  for (const [quem, onde] of await TODOS()) for (const frase of ["paguei 300 da fatura", "paguei só 300 da fatura"]) {
    await prepara(quem, (d) => { d.settings.cartao = { fechamento: 5, vencimento: 20, desde: "2026-10-01", nome: "Cartão" } as never; d.recurring.push({ ...d.recurring[0], id: 20, conta: "Cartão de crédito", valor: 500, dia: 20, inicio: "2026-10-01", valoresMes: { "2026-11": 450 } }); d.recurringPaid.push(...["2026-10", "2026-11"].map((month) => ({ recurringId: 20, month, pago: true }))); }); // em novembro veio outro valor
    const antes = await foto(quem), r = await manda(frase, null, quem); assert.match(r.texto, /só a previsão da fatura \(R\$ 500,00\)\. Ainda não mudei nada/, onde); assert.equal(await foto(quem), antes, onde);
    const [veio, paguei] = [...r.texto.matchAll(/(fatura de dezembro 500|paguei 300 da fatura)(?=,|\.)/g)].map((m) => m[1]);
    await manda(veio, null, quem); assert.match((await manda(paguei, null, quem)).texto, /Pago: R\$ 300,00 da Fatura do cartão .*Faltam R\$ 200,00 \(de R\$ 500,00\)/, onde);
  }
});

test("a conta que varia paga por menos é a que veio mais barata: fica paga por aquele valor, sem pergunta, e desfazer volta", async () => {
  for (const [quem, onde] of await TODOS()) for (const [nome, frase, valor, inteira, x] of [
    ["Luz", "paguei a luz 150", 150, 180, null], ["Luz", "paguei 90 da luz", 90, 180, null], ["Água", "paguei a água 45", 45, 80, {}], ["Gás", "paguei o gás 100", 100, 125, {}], ["Conta de energia", "paguei a conta de energia 120", 120, 200, {}], ["Telefone", "paguei o telefone 40", 40, 60, {}],
    // já veio com outro valor em novembro
    ["Condomínio", "paguei o condomínio 430", 430, 500, deNovembro(440)], ["Condomínio", "paguei o condomínio 300", 300, 500, deNovembro(520)],
  ] as const) for (const cerebro of [false, true]) {
    await prepara(quem, x ? mais(nome, inteira, x) : undefined);
    const em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${frase}`, antes = await foto(quem), era = await conta(quem, nome), r = await manda(frase, cerebro ? [P(nome, valor)] : null, quem), c = await conta(quem, nome);
    assert.doesNotMatch(r.texto, PERGUNTA, em); assert.deepEqual([c.saiu, c.falta, Math.round(c.livre - era.livre)], [valor, 0, inteira - valor], `${em} → ${r.texto}`);
    assert.match(r.texto, new RegExp(`Paga: ${nome} · R\\$ ${valor},00\\nO cadastrado é R\\$ ${inteira},00: em dezembro 2026 fica R\\$ ${valor},00, nos outros meses não muda\\.`), em); assert.match(r.texto, /desfazer/, em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), antes, `${em}: desfazer`);
  }
  // a conta de luz que só veio uma vez, sem se repetir todo mês
  await prepara(comum, (d) => { d.recurring = d.recurring.filter((r) => r.conta !== "Luz"); d.bills.push({ ...d.bills[0], id: 2, conta: "Luz", valor: 180, dia: 18 }); });
  const r = await manda("paguei a luz 150", null, comum), c = await conta(comum, "Luz"); assert.doesNotMatch(r.texto, PERGUNTA); assert.deepEqual([c.saiu, c.falta], [150, 0], r.texto);
});

test("a conta que varia ainda pergunta abaixo da metade, e o 'só' continua sendo uma parte nela também", async () => {
  for (const [quem, onde] of await TODOS()) {
    for (const [frase, x] of [["paguei 89 da luz", undefined], ["paguei só 150 na luz", undefined], ["paguei o condomínio 249", mais("Condomínio", 500, deNovembro(440))]] as const) { await prepara(quem, x); const antes = await foto(quem), r = await manda(frase, null, quem); assert.match(r.texto, PERGUNTA, `${onde}: ${frase}`); assert.equal(await foto(quem), antes, frase); }
    for (const valor of [100, 150]) { await prepara(quem); const r = await manda(`paguei só ${valor} da luz`, null, quem), c = await conta(quem, "Luz"); assert.deepEqual([c.saiu, c.falta], [valor, 180 - valor], `${onde}: ${r.texto}`); }
    // com uma parte já paga neste mês, ela sabe quanto é: 60 dos 80 que faltam não fecham a conta calados
    await prepara(quem); await manda("paguei só 100 da luz", null, quem); const r = await manda("paguei 60 da luz", null, quem); assert.match(r.texto, /já saíram R\$ 100,00 e faltam R\$ 80,00\. Os R\$ 60,00 foram mais uma parte, ou fecharam a conta\?/, onde); assert.deepEqual([(await conta(quem, "Luz")).saiu, (await conta(quem, "Luz")).falta], [100, 80], onde);
  }
});

test("a de valor certo pergunta mesmo com o nome ou o passado parecido com o de uma que varia", async () => {
  for (const [quem, onde] of await TODOS()) for (const [nome, frase, valor, x] of [
    ["Escola", "paguei 700 da escola", 900, {}], ["Academia", "paguei 60 da academia", 90, {}], ["Condomínio", "paguei o condomínio 430", 500, {}], ["Parcela do celular", "paguei 150 da parcela do celular", 200, {}], ["Seguro do celular", "paguei 30 do seguro do celular", 50, {}], ["Telefone", "paguei o telefone 150", 200, { parcelas: 10 }],
    // um mês com desconto não faz da escola uma conta que varia
    ["Escola", "paguei 700 da escola", 900, deNovembro(850)],
  ] as const) { await prepara(quem, mais(nome, valor, x)); const antes = await foto(quem), r = await manda(frase, null, quem); assert.match(r.texto, PERGUNTA, `${onde}: ${nome} → ${r.texto}`); assert.equal(await foto(quem), antes, nome); }
  // novembro pago em duas vezes (300 e 200) é o mesmo valor de sempre
  await prepara(comum, (d) => { mais("Condomínio", 500, deNovembro(300))(d); d.bills.push({ ...d.bills[0], id: 3, month: "2026-11", conta: "Condomínio", valor: 200, pago: true }); }); assert.match((await manda("paguei o condomínio 430", null, comum)).texto, PERGUNTA);
  // a conta do celular que é a parcela de uma dívida (o aparelho, comprado na loja)
  await prepara(comum, (d) => { mais("Celular", 200)(d); d.dividas = [{ id: 1, nome: "Loja", saldo: 1000, juros: 0, parcela: 200, conta: 30, em: "2026-12-01T12:00:00.000Z", mes: "2026-12" }] as never; }); assert.match((await manda("paguei 150 do celular", null, comum)).texto, PERGUNTA);
});
