// A conversa inteira sobre o que ela já gastou, no modo teste, com um cérebro de mentira: usada por gastos-plano.test.ts e gastos-sorteio.test.ts.
// Pessoas, lugares e valores inventados.
import { mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Bill } from "../src/lib/finance";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gastos-plano-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin"; process.env.AUTH_SECRET = "teste"; process.env.ESPERA_CLAUDE_MS = "1,1"; process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
if (!process.env.FALA) { console.warn = () => {}; console.error = () => {}; }

export const HOJE = "2026-12-12", NOV = "2026-11", DEZ = "2026-12", JAN = "2027-01";
export type Mud = { faz?: string; itens: string[]; campo?: string; para?: string; vale?: string; desde?: string };
export type Lido = { acoes?: Record<string, unknown>[]; mudancas?: Mud[]; comando?: string; naoDeu?: string; resposta?: string } | null;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
let lido: Lido = {};
/** o que foi no pedido para o cérebro, da última vez */
export const pedido = { texto: "" };
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  if (!lido) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  const b = JSON.parse(String(init.body)), props = b.output_config.format.schema.properties, tudo: Record<string, unknown> = { ...nada, ...lido };
  pedido.texto = (b.system as { text: string }[]).map((x) => x.text).join("\n");
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(Object.fromEntries(Object.keys(props).map((k) => [k, tudo[k]]))) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

export const loja = () => import("../src/lib/store");
let TESTE = "";
/** o dia da conversa */
let dia = HOJE;
export const comecar = async (hoje: unknown = HOJE) => {
  dia = typeof hoje === "string" ? hoje : HOJE; mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${dia}T15:00:00Z`) });
  const s = await loja(); TESTE = s.TESTE;
  await s.mutateDe(s.ADMIN, (d) => { d.ai = { model: "claude-opus-5-5", limitUsd: 100, periodo: "mensal", tetoPessoaUsd: 5 }; d.aiUsage = { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] }; });
};
/** um gasto à vista; `mais`: no cartão, de outro mês, do extrato */
export const gasto = (id: number, conta: string, valor: number, data: string, mais: Partial<Bill> = {}): Bill => ({ id, conta, valor, month: data.slice(0, 7), dia: Number(data.slice(8)), pago: true, tipo: "Variável", noCartao: false, origem: "whatsapp", createdAt: `${data}T13:00:${String(id % 60).padStart(2, "0")}.000Z`, ...mais });
export const NO_CARTAO: Partial<Bill> = { noCartao: true, forma: "credito" };
/** Dois cartões (Nubank, que fecha dia 20, e Inter, que fecha dia 5), as contas do mês e os gastos de novembro e dezembro. */
export const zerar = async (poe?: (d: Doc) => void) => { const s = await loja(); await s.mutateDe(TESTE, (d) => {
  for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
  Object.assign(d, s.emptyDoc(), { semIniciativa: true, comecoFeito: "2026-08-01T12:00:00Z", passeioEm: "2026-08-01T12:00:00Z", testeN: 1 });
  d.settings = { ...d.settings, comecoEm: "2026-08-01", perfil: "clt", recebe: "fixo", metaGuardar: 0, cartao: { nome: "Nubank", fechamento: 20, vencimento: 27, desde: "2026-08-01" }, cartoes: [{ id: "c2", nome: "Inter", fechamento: 5, vencimento: 12, desde: "2026-08-01" }] } as never;
  d.months = [NOV, DEZ].map((key) => ({ key, guardado: null })) as never;
  const ganho = (id: number, month: string, status: string) => ({ id, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4800, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia: 5 });
  d.incomes = [ganho(1, NOV, "Recebido"), ganho(2, DEZ, "Recebido")] as never;
  d.recurring = [{ id: 10, conta: "Aluguel", valor: 1100, inicio: "2026-08-01", parcelas: null, tipo: "Fixa", dia: 28, ordem: 10 }, { id: 11, conta: "Água", valor: 70, inicio: "2026-08-01", parcelas: null, tipo: "Fixa", dia: 15, ordem: 11 }] as never;
  d.recurringPaid = [{ recurringId: 10, month: NOV, pago: true, paidAt: `${NOV}-28T12:00:00Z` }, { recurringId: 11, month: NOV, pago: true, paidAt: `${NOV}-15T12:00:00Z` }] as never;
  d.bills = [
    gasto(101, "Cabeleireiro", 95, "2026-11-20", { forma: "pix" }), gasto(102, "Ferragens", 66, "2026-11-27"),
    gasto(103, "Tênis", 480, "2026-09-22", { ...NO_CARTAO, parcelas: 6 }), // no Nubank: faturas de outubro a março
    gasto(104, "Churrasco", 210, "2026-12-05"), gasto(105, "Lavanderia", 40, "2026-12-06"), gasto(106, "Sapataria", 130, "2026-12-07", { ...NO_CARTAO, origem: "fatura", faturaDoBanco: DEZ }),
    gasto(107, "Livraria", 75, "2026-12-08", { origem: "extrato", forma: "debito", banco: "Caixa" }), gasto(108, "Estacionamento", 22, "2026-12-09"), gasto(109, "Hortifruti", 148, "2026-12-10", { forma: "dinheiro" }),
    gasto(110, "Papelaria", 56, "2026-12-10", NO_CARTAO), gasto(111, "Luminária", 300, "2026-12-10", { ...NO_CARTAO, cartaoId: "c2", parcelas: 3 }), gasto(112, "Estacionamento", 14, "2026-12-11"), gasto(113, "Padaria", 32, "2026-12-12", { forma: "debito" }),
  ];
  d.faturasPagas = { "2026-10": true, "2026-11": true }; d.seq = { ...d.seq, income: 60, recurring: 40, bill: 200 };
  poe?.(d);
}); };
export const dela = async () => (await loja()).readDocDe(TESTE);
export const mexe = async (f: (d: Doc) => void) => { await (await loja()).mutateDe(TESTE, f); };
const quanto = (v: number) => String(Math.round(v * 100) / 100);
/** os gastos como estão gravados: "Padaria 32 12/12 Alimentação débito" */
export const mostra = async (): Promise<string[]> => {
  const d = await dela(), { categoriaDe } = await import("../src/lib/categorias");
  return d.bills.map((b) => `${b.conta} ${quanto(b.valor)}${(b.parcelas ?? 1) > 1 ? ` ${b.parcelas}x` : ""}${(b.parcelaDe ?? 1) > 1 ? ` da ${b.parcelaDe}ª` : ""} ${b.dia}/${Number(b.month.slice(5))} ${categoriaDe(b, d.regrasCategoria)} ${b.noCartao ? `cartão ${b.cartaoId ?? "principal"}` : b.forma ?? "-"}`).sort();
};
/** o que saiu e o que entrou nos gastos, entre duas olhadas */
export const mudou = (antes: string[], depois: string[]) => { const tira = (a: string[], b: string[]) => { const l = [...b]; return a.filter((x) => { const k = l.indexOf(x); if (k >= 0) l.splice(k, 1); return k < 0; }); }; return [...tira(antes, depois).map((x) => `- ${x}`), ...tira(depois, antes).map((x) => `+ ${x}`)]; };
/** o livre de cada mês e o total de cada fatura, como o app mostra */
export const livres = async () => {
  const { computeAll, faturasDoCartao, listaCartoes, cartaoDaCompra } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia"), d = await dela(), cartoes = listaCartoes(d.settings);
  return { livre: Object.fromEntries(computeAll(datasetOf(d), HOJE).months.map((m) => [m.key, livreDoMes(m).livre])), fatura: Object.fromEntries(cartoes.flatMap((c) => [...faturasDoCartao(d.bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === c.id), c)].map(([k, l]) => [`${c.nome} ${k}`, Math.round(l.reduce((s, i) => s + i.valor, 0) * 100) / 100]))) };
};
let botoes: { titulo: string; texto: string }[] = [];
export const titulos = () => botoes.map((b) => b.titulo);
/** o que ela manda (ou o botão, "[Pode tirar]"), e o que o cérebro entendeu. O gasto é citado pelo nome, ou pelo código quando há dois. */
export const diz = async (texto: string, r: Lido = {}, min = 2): Promise<string> => {
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands"), { itensDoPlano } = await import("../src/lib/mudancas"), { gastosDela } = await import("../src/lib/gastosPlano"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo");
  mock.timers.tick(min * 60_000);
  const d = await dela(), itens: { codigo: string; nome: string }[] = [...gastosDela(d), ...itensDoPlano(d, computeAll(datasetOf(d), dia), dia)], cita = (n: string) => { const i = itens.find((x) => x.codigo === n) ?? itens.find((x) => x.nome === n); return i ? `${i.codigo} ${i.nome}` : n; };
  const acao = { tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, vencimento: null, hora: null, codigo_boleto: "" };
  lido = r && { ...r, acoes: (r.acoes ?? []).map((a) => ({ ...acao, ...a })), mudancas: (r.mudancas ?? []).map((m) => ({ faz: "mudar", campo: "", para: "", vale: "", desde: "", ...m, itens: m.itens.map(cita) })) };
  const nome = /^\[(.+)\]$/.exec(texto)?.[1], b = nome ? botoes.find((x) => x.titulo === nome) : undefined; if (nome) assert.ok(b, `${nome} não está em ${JSON.stringify(botoes)}`);
  const x = await comUsuario(TESTE, () => runText(b ? b.texto : texto, { source: "whatsapp", today: dia, hora: 12, agora: new Date(), ...(b ? { botao: true } : {}) } as never));
  botoes = x.botoes ?? []; return x.reply.replace(/\u00a0/g, " ").replace(/\*/g, "").replace(/\n\nLivre no mês[^\n]*(?:\nA (?:pagar|receber)[^\n]*)?|\n\nErrou\?[^\n]*/g, "");
};
export const L = (nomes: string | string[], campo: string, para: string): Mud => ({ itens: [nomes].flat(), campo, para }), M = (...mudancas: Mud[]): NonNullable<Lido> => ({ mudancas }), tira = (...nomes: string[]): Mud => ({ faz: "apagar", itens: nomes }), parte = (nome: string, para: string): Mud => ({ faz: "dividir", itens: [nome], para });
