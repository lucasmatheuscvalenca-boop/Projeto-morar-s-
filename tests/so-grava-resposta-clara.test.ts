// Com "Foi só uma parte, ou o aluguel ficou em R$ 500,00?" no ar, só grava o que é claramente resposta. Pergunta ("que parte?"), desabafo ("não sobrou
// nada") e conversa das outras contas ("a outra pago dia 20") abriam, fechavam ou mudavam o dia da conta. Quem lê é o cérebro, com a pergunta ainda no
// ar; sem ele, o app pergunta de novo. O CEO e o Juiz devolveram por isso (31/12). Com e sem o cérebro, com e sem o modo teste. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "so-resposta-clara-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "1,1";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

let HOJE = "2026-12-12";
const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
const acao = (x: Record<string, unknown>) => ({
  tipo: "pagar_conta", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null,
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
const manda = async (texto: string, a: unknown[] | null, quem: string, source: "whatsapp" | "app" = "whatsapp") => {
  acoes = a; chamadas = 0;
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  const r = await comUsuario(quem, () => runText(texto, { source, today: HOJE, hora: 12, agora: new Date(`${HOJE}T15:00:00Z`) }));
  return { ...r, texto: r.reply.replace(/\u00a0/g, " ").replace(/\*/g, "") };
};
/** o que sobra do mês, quanto ainda falta pagar da conta e quanto dela já saiu */
async function conta(quem: string, nome: string, mes = HOJE.slice(0, 7)) {
  const { comUsuario } = await loja(), { getComputed } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia");
  const m = (await comUsuario(quem, () => getComputed(HOJE))).c.months.find((v) => v.key === mes)!;
  const linhas = [...m.recorrentes.map((r) => ({ nome: r.recurring.conta, valor: r.valor, pago: r.pago })), ...m.avulsas.map((b) => ({ nome: b.conta, valor: b.valor, pago: b.pago }))].filter((x) => x.nome === nome);
  const soma = (pago: boolean) => linhas.filter((x) => x.pago === pago).reduce((s, x) => s + x.valor, 0);
  return { falta: soma(false), saiu: soma(true), livre: livreDoMes(m).livre };
}
const foto = async (quem: string) => { const d = await (await loja()).readDocDe(quem); return JSON.stringify([d.bills, d.recurring.map((r) => ({ ...r, valoresMes: r.valoresMes ?? {} })), d.recurringPaid.filter((p) => p.pago)]); };

const P = (descricao: string, valor: number | null, mais = {}) => acao({ descricao, valor, data: HOJE, ...mais });
/** cada caso nas duas contas, sem o cérebro (null) e com ele; `prep`, o que muda no cenário */
async function casos(fn: (quem: string, cerebro: boolean, onde: string) => Promise<void>, prep?: (d: Doc) => void) {
  HOJE = "2026-12-12";
  for (const [quem, onde] of [[comum, "fora do teste"], [TESTE, "modo teste"]] as const) for (const cerebro of [false, true]) { await prepara(quem, prep); await fn(quem, cerebro, `${onde}, ${cerebro ? "com" : "sem"} o cérebro`); }
}
const nova = (id: number, nome: string, valor: number, x: object = {}) => (d: Doc) => { d.recurring.push({ ...d.recurring[0], id, conta: nome, valor, dia: 20, ...x }); };
const saiuFalta = async (quem: string, nome: string, mes?: string) => { const c = await conta(quem, nome, mes); return [c.saiu, c.falta]; };
/** os gastos que apareceram, fora o que saiu da própria conta */
const dela = async (quem: string) => (await loja()).readDocDe(quem);
const gastos = async (quem: string, fora: string) => (await dela(quem)).bills.filter((b) => b.pago && b.conta !== fora).map((b) => `${b.conta} ${b.valor}`);
const quieto = (cerebro: boolean) => (cerebro ? [] : null);
/** as contas, os gastos, os pagamentos e os dias mudados */
const tudo = async (quem: string) => (await foto(quem)) + JSON.stringify(((await dela(quem)) as never as { aindaDevo?: unknown }).aindaDevo ?? {});
const ABRE: Record<string, [string, string, number][]> = {
  "uma parte ou ficou em 500": [["paguei 500 do aluguel", "Aluguel", 500]], "mais uma parte ou fechou": [["paguei só 500 do aluguel", "Aluguel", 500], ["paguei 300 do aluguel", "Aluguel", 300]],
  "a conta toda ou só agora": [["paguei só 500 do aluguel", "Aluguel", 500], ["paguei 900 do aluguel", "Aluguel", 900]], "a de toda semana": [["paguei a faxina 40", "Faxina", 40]],
};
const abre = async (quem: string, cerebro: boolean, forma: string) => { for (const [t, n, v] of ABRE[forma]) await manda(t, cerebro ? [P(n, v)] : null, quem); };
/** um minuto depois: em 15 segundos, tudo ainda é a mesma mensagem */
const umMinuto = async (quem: string) => (await loja()).mutateDe(quem, (d) => { const antes = (x: string) => new Date(Date.parse(x) - 60_000).toISOString(); if (d.esperando) d.esperando.em = antes(d.esperando.em); for (const m of d.conversa) m.at = antes(m.at); });

/** nenhuma é resposta: perguntas, dúvidas, desabafos, o dinheiro dela e as outras contas */
const NAO_RESPONDE = [
  "agora", "e agora",
  "não devo mais nada né", "não devo mais nada ne", "acho que não devo mais nada", "não falta mais nada né", "não falta mais nada ne", "não sobrou nada", "nao sobrou nada", "não sobrou nada esse mês",
  "não sobrou nada pra mim", "não sobrou nada do salário", "não sobrou dinheiro", "não sobrou muito", "não vai sobrar nada", "não resta nada", "não restou nada", "fiquei sem nada",
  "fiquei sem dinheiro", "sobrou nada", "sobrou pouco", "sobrou 340", "vai faltar dinheiro", "foi quase tudo", "paguei quase tudo", "o dinheiro acabou",
  "tudo", "tudo?", "tudo pago", "tudo pago né", "tudo certinho", "que parte?", "por que parte?", "parte de quê?",
  "dá pra pagar o resto dia 20?", "o que falta pagar", "a luz eu ainda não paguei", "a luz ainda falta", "o resto das contas pago dia 10", "falta o resto das contas", "falta o dentista", "beleza, fechou",
  "é parte de quê?", "parte do quê", "que resto?", "qual parte", "qual resto", "como assim uma parte", "como assim ficou em 500", "ficou em 500 por quê",
  "ficou em 500?", "será que ficou em 500", "por que ficou em 500?", "é a conta toda?", "foi a conta toda?", "a conta toda né", "a conta toda é quanto", "foi só uma parte?",
  "foi só uma parte né", "será que foi só uma parte", "acho que foi só uma parte", "falta quanto ainda", "quanto é o resto", "quanto que falta", "faltam 700?", "ainda falta 700 né",
  "falta 700 certo?", "então faltam os 700?", "o resto dia 25?", "posso pagar o resto dia 25?", "dá para deixar o resto pro dia 25?", "dá pra pagar os outros 700 dia 25", "será que pago o resto dia 25", "se der pago o resto dia 25",
  "talvez pague o resto dia 25", "queria pagar o resto dia 25", "e se eu pagar o resto dia 25?", "quando pago o resto", "quando vence o resto", "e o resto", "o resto", "o que falta",
  "o que faltava", "resto", "não pago o resto dia 25", "não vou pagar o resto", "não deu pra pagar o resto", "a outra pago dia 20", "a outra eu pago dia 20", "as outras dia 20",
  "o resto das contas dia 20", "os outros eu pago dia 20", "a outra conta pago dia 20", "falta pagar as outras contas", "faltam as outras", "pago dia 20", "vou pagar dia 20", "amanhã eu pago",
  "pago amanhã", "depois eu pago", "vou pagar tudo dia 20", "não sobrou nem 10", "não sobra nada pra mim", "não sobrou nada depois do aluguel", "não sobrou nada no mês", "sobrou só 340",
  "sobrou 700", "sobraram 700", "só sobrou 700", "faltou dinheiro", "falta dinheiro pro resto", "falta grana", "falta dinheiro todo mês", "tô sem nada",
  "to devendo muito", "devo muito", "tô devendo", "ainda devo", "devo ainda", "falta", "ainda falta", "falta muito ainda",
  "falta pouco", "não devo nada a ninguém", "não devo nada pra ele", "não falta nada na geladeira", "não falta boleto pra pagar", "não falta conta nesse mês", "acabou o dinheiro", "acabou a grana",
  "acabou tudo", "acabou", "já foi tudo", "foi tudo", "foi tudo embora", "tudo foi no aluguel", "tudo caro", "paguei tudo",
  "já paguei tudo", "paguei tudo, os 1200", "paguei tudo, 1200", "foi a conta toda, os 1200", "a conta toda, 1200", "já paguei os 700 que faltavam", "já paguei o resto", "o resto já foi",
  "o resto tá pago", "o resto minha irmã paga", "meu irmão paga o resto", "a parte dele eu não pago", "a parte dela é 700", "a parte da minha irmã é 700", "falta a parte dele", "a minha parte é 500",
  "dividimos o aluguel", "o dono vai dar desconto", "vou pedir desconto", "mês que vem tem desconto", "não teve desconto", "sem desconto", "queria desconto", "a luz ficou nisso",
  "a luz veio nisso", "a luz foi só uma parte", "a luz é uma parte", "da luz foi só uma parte", "a luz não falta nada", "a luz fechou", "pago uma parte dia 20", "vou pagar uma parte dia 20",
  "uma parte dia 20 e outra dia 25", "metade de quê", "metade do mês já foi", "o mês fechou", "fecha o mês", "fechou o mês", "quase fechou", "não fechou",
  "mudou o quê", "mudou alguma coisa", "o valor mudou?", "deu quanto", "deu isso?", "ficou nisso?", "ficou por isso mesmo?", "quitei?",
  "quitei né", "ainda não quitei", "o aluguel tá caro", "aluguel subiu", "esse aluguel me quebra", "não aguento mais pagar aluguel", "kkk", "hum",
  "oi", "ué", "agora não", "depois", "ontem", "hoje", "não entendi", "não entendi a pergunta",
  "o quê", "oi?", "como?", "tanto faz", "sei lá", "não sei", "não lembro", "deixa eu ver",
  "espera", "calma", "vou ver com o dono", "ele ainda não me passou o recibo",
];
for (const forma of Object.keys(ABRE)) test(`${forma}: ${NAO_RESPONDE.length} perguntas e desabafos, e nenhum grava`, async () => {
  for (const frase of NAO_RESPONDE) for (const cerebro of [false, true]) {
    HOJE = "2026-12-12"; await prepara(comum); await abre(comum, cerebro, forma);
    const antes = await tudo(comum), r = await manda(frase, quieto(cerebro), comum);
    assert.equal(await tudo(comum), antes, `${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${r.texto}`);
  }
});
test("no modo teste também", async () => {
  for (const frase of NAO_RESPONDE.filter((_, k) => k % 6 === 0)) for (const cerebro of [false, true]) { await prepara(TESTE); await abre(TESTE, cerebro, "uma parte ou ficou em 500"); const antes = await tudo(TESTE), r = await manda(frase, quieto(cerebro), TESTE); assert.equal(await tudo(TESTE), antes, `${frase} → ${r.texto}`); }
});

for (const frase of ["que parte?", "por que parte?", "não falta mais nada né", "não sobrou nada esse mês", "falta dinheiro", "dá pra pagar o resto dia 20?", "a outra pago dia 20", "já paguei tudo"]) test(`"${frase}": vai para o cérebro, sem ele repete a pergunta, e a resposta que vem depois vale`, async () => {
  await casos(async (quem, cerebro, onde) => {
    await abre(quem, cerebro, "uma parte ou ficou em 500"); await umMinuto(quem); const r = await manda(frase, quieto(cerebro), quem), em = `${onde} → ${r.texto}`;
    assert.ok(chamadas > 0, em); await umMinuto(quem);
    if (!cerebro) { assert.match(r.texto, /^Ainda não mudei nada\. Foi só uma parte, ou o aluguel ficou em R\$ 500,00\?$/, em); assert.equal(r.botoes?.length, 2, em); }
    const x = await manda("foi só uma parte", quieto(cerebro), quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [500, 700], `${em} → ${x.texto}`);
  });
});
test("outro recado no meio fecha a pergunta: \"foi só uma parte\" já não é dela", async () => {
  await casos(async (quem, cerebro, onde) => { await abre(quem, cerebro, "uma parte ou ficou em 500"); await umMinuto(quem); await manda("que parte?", quieto(cerebro), quem); await umMinuto(quem); await manda("mercado 45", null, quem); await umMinuto(quem); await manda("foi só uma parte", quieto(cerebro), quem); assert.deepEqual(await saiuFalta(quem, "Aluguel"), [0, 1200], onde); });
});

for (const frase of ["paguei tudo, os 1200", "paguei tudo, 1200", "foi a conta toda, os 1200", "a conta toda, 1200", "já paguei os 700 que faltavam", "ficou em 500, faltam 700", "não falta mais nada, foi 1200"]) test(`"${frase}": o número não bate com a resposta, então pergunta de novo`, async () => {
  await casos(async (quem, cerebro, onde) => { await abre(quem, cerebro, "uma parte ou ficou em 500"); const antes = await tudo(quem), r = await manda(frase, quieto(cerebro), quem), em = `${onde} → ${r.texto}`; assert.match(r.texto, /Ainda não mudei nada\. Foi só uma parte, ou/, em); assert.equal(await tudo(quem), antes, em); });
});

// sem o cérebro, estas marcavam mais uma semana de R$ 80,00
for (const frase of ["foi só uma parte, faltam 50", "tive desconto de 50", "uma parte, tive desconto", "ainda falta 700 né", "ficou em 80", "não falta mais nada", "falta dinheiro todo mês", "paguei tudo, os 500", "que parte?", "não sobrou dinheiro"]) test(`a semana que ficou paga por um pouco menos: "${frase}" não marca outra`, async () => {
  await casos(async (quem, cerebro, onde) => { await manda("paguei 80 da faxina", cerebro ? [P("Faxina", 80)] : null, quem); const antes = await tudo(quem), r = await manda(frase, quieto(cerebro), quem); assert.equal(await tudo(quem), antes, `${onde} → ${r.texto}`); });
});

// e a resposta clara continua valendo, na hora: [a frase, quanto saiu, quanto falta, o dia novo do que falta]
for (const [frase, saiu, falta, dia] of [
  ["foi só uma parte, tá?", 500, 700], ["só uma parte ainda falta 700", 500, 700], ["foi só uma parte o resto dia 25", 500, 700, "2026-12-25"], ["paguei 500 falta 700", 500, 700], ["o resto eu pago amanhã", 500, 700, "2026-12-13"], ["o resto fica pro dia 25", 500, 700, "2026-12-25"], ["os outros 700 dia 25", 500, 700, "2026-12-25"],
  ["a outra parte eu pago dia 25", 500, 700, "2026-12-25"], ["faltam 700, pago dia 25", 500, 700, "2026-12-25"], ["o que falta eu pago dia 20", 500, 700, "2026-12-20"], ["falta pagar o resto", 500, 700], ["não paguei tudo", 500, 700], ["não deu pra pagar tudo", 500, 700], ["paguei uma parte em dinheiro", 500, 700], ["uma parte e sobra 700", 500, 700],
  ["ficou em 500", 500, 0], ["foi a conta toda", 500, 0], ["não falta mais nada", 500, 0], ["não devo mais nada do aluguel", 500, 0], ["quitei", 500, 0], ["me deram desconto", 500, 0], ["ficou em 500, era 1200", 500, 0], ["ficou em 500 e não 1200", 500, 0],
] as [string, number, number, string?][]) test(`"${frase}": é resposta, e o app marca na hora`, async () => {
  await casos(async (quem, cerebro, onde) => {
    await abre(quem, cerebro, "uma parte ou ficou em 500"); const r = await manda(frase, quieto(cerebro), quem), em = `${onde} → ${r.texto}`;
    assert.equal(chamadas, 0, em); assert.deepEqual([...(await saiuFalta(quem, "Aluguel")), await gastos(quem, "Aluguel")], [saiu, falta, []], em);
    assert.equal((await tudo(quem)).includes(`"rec:10:2026-12":"${dia}"`), Boolean(dia), em);
  });
});
