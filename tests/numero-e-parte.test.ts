// O que o app gravaria calado quando quem lê se engana na conta: o número de outra coisa, a parte como se fosse tudo, o mês errado; e o "sim" e o
// "não" de "já pagou, ou ainda não?", que valem pelo que dizem. Mesma bancada de antes-de-ligar.test.ts. Pessoas e valores inventados.
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "numero-e-parte-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin"; process.env.AUTH_SECRET = "teste"; process.env.ESPERA_CLAUDE_MS = "1,1"; process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {}; console.error = () => {};

const HOJE = "2026-12-12", DEZ = "2026-12", JAN = "2027-01", FEV = "2027-02", MESES = [DEZ, JAN, FEV, "2027-03"];
type Mud = { faz?: string; itens: string[]; campo?: string; para?: string; vale?: string; desde?: string };
type Lido = { acoes?: Record<string, unknown>[]; mudancas?: Mud[]; comando?: string; naoDeu?: string; resposta?: string } | null;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
/** o que o cérebro de mentira responde; null: fora do ar */
let lido: Lido = {};
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  if (!lido) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  const b = JSON.parse(String(init.body)), props = b.output_config.format.schema.properties, tudo: Record<string, unknown> = { ...nada, ...lido };
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(Object.fromEntries(Object.keys(props).map((k) => [k, tudo[k]]))) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const loja = () => import("../src/lib/store");
let TESTE = "";
beforeEach(async () => {
  mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) });
  const s = await loja(); TESTE = s.TESTE;
  await s.mutateDe(s.ADMIN, (d) => { d.ai = { model: "claude-opus-5-5", limitUsd: 100, periodo: "mensal", tetoPessoaUsd: 5 }; d.aiUsage = { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] }; });
});
type Ganho = { id: number; month: string; descricao: string; tipo: string; valorSistema: null; ganhoManual: number; status: string; valorRecebido: null; obs: null; auto: boolean; ordem: number; dia: number | null };
const g = (id: number, descricao: string, ganhoManual: number, dia: number, mais: Partial<Ganho> = {}): Ganho => ({ id, month: DEZ, descricao, tipo: "Outro", valorSistema: null, ganhoManual, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, dia, ...mais });
/** Aluguel, condomínio, natação, creche e a passadeira de toda semana em aberto; o gás já pago; o dentista de uma vez; e o que ela tem a receber. */
const zerar = async (poe?: (d: Doc) => void) => { const s = await loja(); await s.mutateDe(TESTE, (d) => {
  for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
  Object.assign(d, s.emptyDoc(), { semIniciativa: true, comecoFeito: "2026-10-01T12:00:00Z", passeioEm: "2026-10-01T12:00:00Z", testeN: 1 });
  d.settings = { ...d.settings, comecoEm: "2026-10-01", perfil: "clt", recebe: "fixo" }; d.months = [{ key: DEZ, guardado: null }] as never;
  d.incomes = [g(1, "Salário", 5200, 5, { tipo: "Fixo", status: "Recebido" }), g(2, "Diária do buffet", 360, 10), g(3, "Aluguel da garagem", 280, 11), g(4, "Comissão do catálogo", 740, 20), g(5, "Ajuda do pai", 500, 20, { tipo: "Fixo" })] as never;
  const c = (id: number, conta: string, valor: number, dia: number, mais = {}) => ({ id, conta, valor, inicio: `${DEZ}-01`, parcelas: null, tipo: "Fixa" as const, dia, ordem: id, ...mais });
  d.recurring = [c(10, "Aluguel", 1350, 30), c(11, "Gás", 95, 15), c(12, "Condomínio", 430, 18), c(13, "Passadeira", 80, 1, { semana: 5 }), c(14, "Consignado", 310, 20), c(16, "Natação", 110, 25), c(17, "Creche", 620, 28)] as never;
  d.recurringPaid = [{ recurringId: 11, month: DEZ, pago: true, paidAt: `${DEZ}-10T12:00:00Z` }] as never;
  d.bills = [{ id: 1, conta: "Dentista", valor: 240, month: DEZ, dia: 22, pago: false, tipo: "Fixa", previsto: true, ordem: 1, categoria: "Saúde", noCartao: false, createdAt: "2026-12-01T12:00:00Z" }] as never;
  d.dividas = [{ id: "d1", nome: "Consignado", saldo: 3100, juros: 0.02, parcela: 310, em: "2026-12-01" }] as never; d.seq = { ...d.seq, income: 60, recurring: 40, bill: 20 };
  poe?.(d);
}); };
const dela = async () => (await loja()).readDocDe(TESTE);
/** cada coisa, de dezembro a março, pelo que o app mostra: "nome valor dia situação" */
const mostra = async (): Promise<Record<string, string[]>> => {
  const { computeAll } = await import("../src/lib/finance"), { datasetOf, ops } = await import("../src/lib/repo"), d = structuredClone(await dela()), sai: Record<string, string[]> = {}; for (const m of MESES) ops.ensureMonth(d, m);
  for (const m of computeAll(datasetOf(d), HOJE).months.filter((x) => MESES.includes(x.key))) {
    const poe = (nome: string, t: string) => (sai[nome] ??= []).push(`${m.key.slice(5)} ${t}`);
    for (const i of m.incomes) poe(i.descricao, `${i.ganho} dia ${i.dia}${i.falta < 0.005 ? " recebido" : i.falta < i.ganho - 0.005 ? ` falta ${i.falta}` : ""}`); for (const r of m.recorrentes) poe(r.recurring.conta, `${r.valor} dia ${r.vence ? Number(r.vence.slice(8)) : r.recurring.dia}${r.pago ? " paga" : ""}`); for (const b of m.avulsas) poe(b.conta, `${b.valor} dia ${b.dia}${b.pago ? " paga" : ""}`);
  }
  for (const e of d.emprestimos ?? []) (sai[e.pessoa] ??= []).push(`deve ${Math.round((e.valor - e.devolvido) * 100) / 100}`);
  return sai;
};
let botoes: { titulo: string; texto: string }[] = [];
/** o que ela manda (ou o botão, "[Já paguei]"), e o que o cérebro entendeu; `min`: minutos depois da de antes */
const diz = async (texto: string, r: Lido = {}, min = 2): Promise<string> => {
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands"), { itensDoPlano } = await import("../src/lib/mudancas"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo");
  mock.timers.tick(min * 60_000); const d = await dela(), itens = itensDoPlano(d, computeAll(datasetOf(d), HOJE), HOJE), cita = (n: string) => { const i = itens.find((x) => x.codigo === n) ?? itens.find((x) => x.nome === n); assert.ok(i, `${n} não está na lista`); return `${i.codigo} ${i.nome}`; };
  const acao = { tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, vencimento: null, hora: null, codigo_boleto: "" };
  lido = r && { ...r, acoes: (r.acoes ?? []).map((a) => ({ ...acao, ...a })), mudancas: (r.mudancas ?? []).map((m) => ({ faz: "mudar", campo: "", para: "", vale: "", desde: "", ...m, itens: m.itens.map(cita) })) };
  const nome = /^\[(.+)\]$/.exec(texto)?.[1], b = nome ? botoes.find((x) => x.titulo === nome) : undefined; if (nome) assert.ok(b, `${nome} não está em ${JSON.stringify(botoes)}`);
  const x = await comUsuario(TESTE, () => runText(b ? b.texto : texto, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(), ...(b ? { botao: true } : {}) } as never));
  // (sem o rodapé, que é igual em toda resposta que grava)
  botoes = x.botoes ?? []; return x.reply.replace(/\u00a0/g, " ").replace(/\*/g, "").replace(/\n\nLivre no mês[^\n]*(?:\nA (?:pagar|receber)[^\n]*)?|\n\nErrou\?[^\n]*/g, "");
};
const titulos = () => botoes.map((b) => b.titulo);
const L = (nomes: string | string[], campo: string, para: string, mais: Partial<Mud> = {}): Mud => ({ itens: [nomes].flat(), campo, para, ...mais }), M = (...mudancas: Mud[]): Lido => ({ mudancas }), tira = (nomes: string | string[], mais: Partial<Mud> = {}): Mud => ({ faz: "apagar", itens: [nomes].flat(), ...mais }), parte = (nome: string, para: string): Mud => ({ faz: "dividir", itens: [nome], para });
const SEMPRE = { vale: "daqui_em_diante" }, SO_ESTE = { vale: "so_este" }, feito = (...n: string[]) => M(L(n, "feito", "sim")), naoFeito = (...n: string[]) => M(L(n, "feito", "nao"));
/** nada mudou, e ele perguntou */
const soPergunta = async (texto: string, r: Lido, pergunta: RegExp, bs: string[] | null) => { const antes = await mostra(), t = await diz(texto, r); assert.match(t, pergunta, texto); if (bs) assert.deepEqual(titulos(), bs, `${texto}: ${t}`); assert.deepEqual(await mostra(), antes, `${texto}: ${t}`); return t; };
/** "desfazer" até o fim devolve tudo */
const voltaTudo = async (era: Record<string, string[]>) => { for (let k = 0; k < 6; k++) if (/^Não há nada/.test(await diz("desfazer"))) break; assert.deepEqual(await mostra(), era); };
const comRita = (d: Doc) => { d.emprestimos = [{ id: 1, pessoa: "Rita", valor: 220, data: "2026-11-20", devolvido: 0, vence: "2026-12-20" }] as never; };
const V = (nome: string, para: string, mais: Partial<Mud> = {}) => M(L(nome, "valor", para, mais));

test("'já pagou, ou ainda não?': o 'sim' e o 'já' dizem que foi, o 'não' que não, também quando o que está no ar é o 'ainda não'", async () => {
  const casos: [string, Lido, string, string, string][] = [
    ["o gas eu paguei sim", naoFeito("Gás"), "Gás", "12 95 dia 15 paga", "12 95 dia 15"], ["o salario caiu normal", naoFeito("Salário"), "Salário", "12 5200 dia 5 recebido", "12 5200 dia 5"], ["ainda nao paguei o gas", feito("Gás"), "Gás", "12 95 dia 15 paga", "12 95 dia 15"],
  ];
  for (const [frase, r, nome, foi, falta] of casos) for (const [resposta, fica] of [["sim", foi], ["já", foi], [nome === "Salário" ? "já caiu" : "já paguei", foi], ["não", falta], ["ainda não", falta]]) {
    await zerar(); assert.match(await diz(frase, r), /ou ainda não\?$/, frase); const t = await diz(resposta, null); assert.equal((await mostra())[nome][0], fica, `${frase} > ${resposta}: ${t}`);
  }
  // ela já disse que não pagou: a resposta confirma, sem perguntar de novo (o "sim" que vem depois não paga nada)
  for (const [resposta, fica] of [["sim", "12 430 dia 18"], ["não", "12 430 dia 18"], ["ainda não paguei", "12 430 dia 18"]]) { await zerar(); assert.match(await diz("o condominio ainda nao paguei", feito("Condomínio")), /Condomínio\*? continua em aberto/); await diz(resposta, null); assert.equal((await mostra())["Condomínio"][0], fica, resposta); }
});

test("o número é quanto subiu, a multa, uma parte paga ou de outra coisa: pergunta, e nada muda", async () => {
  const casos: [string, Lido][] = [
    ["a creche subiu 40", V("Creche", "40", SO_ESTE)], ["a creche subiu 40 ficou 660", V("Creche", "40", SO_ESTE)], ["a natacao desceu 15", V("Natação", "15", SO_ESTE)], ["o condominio veio com multa de 32", V("Condomínio", "32", SO_ESTE)], ["a comissao do catalogo vai vir menor uns 610", V("Comissão do catálogo", "+610")], ["a ajuda do pai vem com 90 a menos", V("Ajuda do pai", "90", SO_ESTE)],
    ["a rita me pagou 60 dos 220", V("Rita", "60")], ["a rita pegou mais 60", V("Rita", "60")], ["paguei 90 do dentista", V("Dentista", "90")],
    ["a creche veio 640 e a natacao 125", V("Creche", "125", SO_ESTE)], ["paguei 38 na padaria e o condominio e dia 20", V("Condomínio", "38", SO_ESTE)], ["creche 640 condominio 415", V("Creche", "415", SO_ESTE)], ["passa a creche pro dia 26 e a natacao pro 27", M(L("Creche", "dia", "27", SO_ESTE))],
  ];
  for (const [frase, r] of casos) { await zerar(comRita); await soPergunta(frase, r, /mesmo\?$/, null); await diz("não", null); await zerar(comRita); }
});
test("a mesma frase, lida certo, grava na hora", async () => {
  const casos: [string, Lido, string, string][] = [
    ["a creche subiu 40", V("Creche", "+40", SO_ESTE), "Creche", "12 660 dia 28"], ["a creche subiu 40 ficou 660", V("Creche", "660", SO_ESTE), "Creche", "12 660 dia 28"], ["a natacao desceu 15", V("Natação", "-15", SO_ESTE), "Natação", "12 95 dia 25"], ["a rita pegou mais 60", V("Rita", "+60"), "Rita", "deve 280"],
    ["a creche veio 640 e a natacao 125", M(L("Creche", "valor", "640", SO_ESTE), L("Natação", "valor", "125", SO_ESTE)), "Natação", "12 125 dia 25"], ["paguei 38 na padaria e o condominio veio 415", V("Condomínio", "415", SO_ESTE), "Condomínio", "12 415 dia 18"], ["640 da creche e 125 da natacao", M(L("Creche", "valor", "640", SO_ESTE), L("Natação", "valor", "125", SO_ESTE)), "Natação", "12 125 dia 25"],
    ["o condominio foi so 200 esse mes", V("Condomínio", "200", SO_ESTE), "Condomínio", "12 200 dia 18"], ["paguei a outra metade do dentista", feito("Dentista"), "Dentista", "12 240 dia 22 paga"], ["passa a creche pro dia 26 e a natacao pro 27", M(L("Creche", "dia", "26", SO_ESTE), L("Natação", "dia", "27", SO_ESTE)), "Creche", "12 620 dia 26"],
  ];
  for (const [frase, r, nome, fica] of casos) { await zerar(comRita); const t = await diz(frase, r); assert.equal((await mostra())[nome][0], fica, `${frase}: ${t}`); }
  await zerar(); await diz("a natacao veio 118", V("Natação", "118", SO_ESTE)); const t = await diz("121 na verdade", V("Natação", "121", SO_ESTE)); assert.equal((await mostra())["Natação"][0], "12 121 dia 25", t);
});

test("foi só uma parte, e o plano marca tudo: pergunta; 'só uma parte' não marca, e 'paguei tudo' marca", async () => {
  for (const [frase, r, b] of [["paguei 90 do dentista falta 150", feito("Dentista"), "Paguei tudo"], ["paguei metade da creche", feito("Creche"), "Paguei tudo"], ["paguei 300 do aluguel o resto semana que vem", feito("Aluguel"), "Paguei tudo"], ["a rita acertou metade", feito("Rita"), "Pagou tudo"], ["entrou so 200 da comissao do catalogo", feito("Comissão do catálogo"), "Caiu tudo"]] as const) {
    await zerar(comRita); await soPergunta(frase, r, /(?:inteiro|tudo), R\$ [\d.,]+\?$/, [b, "Só uma parte"]); const era = await mostra(); assert.match(await diz("[Só uma parte]", null), /^Certo, ainda não marquei\. Me diz com o valor, assim: [^\n]+\.$/); assert.deepEqual(await mostra(), era); await diz(frase, r); await diz(`[${b}]`, null); assert.notDeepEqual(await mostra(), era);
  }
});

test("não foi, dito de outros jeitos: nada é marcado nem tirado", async () => {
  for (const [frase, r] of [["paguei a creche so que nao kkk", feito("Creche")], ["paguei nada do dentista ainda", feito("Dentista")], ["vou ver se pago a creche na segunda", feito("Creche")], ["o pix do condominio voltou", feito("Condomínio")], ["o banco recusou o pix do aluguel", feito("Aluguel")], ["nao esquece da rita que ela me deve", M(tira("Rita"))], ["cancela a creche nao a natacao", M(tira("Natação", SEMPRE))], ["cancelei a creche a natacao continua", M(tira("Natação", SEMPRE))], ["falaram pra eu cancelar a natacao mas nao vou", M(tira("Natação", SEMPRE))]] as const) { await zerar(comRita); await soPergunta(frase, r as Lido, /\?$/, null); }
  await zerar(comRita); await diz("cancela a creche nao a natacao", M(tira("Creche", SEMPRE))); assert.equal((await mostra()).Creche, undefined);
  await zerar(); await diz("nao esquece de tirar a natacao", M(tira("Natação", SEMPRE))); assert.equal((await mostra())["Natação"], undefined);
});

test("uma hora depois, 'É X que volta ao que era?' aceita o 'sim'; com duas mudanças, a volta diz como ficou, e não a mudança", async () => {
  await zerar(); await diz("a creche veio 655", V("Creche", "655", SO_ESTE)); await diz("padaria 12", null, 30); assert.match(await diz("deixa como tava", { comando: "cancela" }, 70), /É Creche que volta ao que era\?$/); const t = await diz("sim", null); assert.equal((await mostra()).Creche[0], "12 620 dia 28", t);
  await zerar(); await diz("a creche veio 655 e a natacao 118", M(L("Creche", "valor", "655", SO_ESTE), L("Natação", "valor", "118", SO_ESTE))); const v = await diz("deixa como tava", { comando: "cancela" }); assert.match(v, /Creche está em R\$ 620,00/); assert.doesNotMatch(v, /para R\$ 655,00/);
});
