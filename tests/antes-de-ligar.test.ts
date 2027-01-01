// O que faltava para mudar, dividir e apagar conversando valer para todos: um teste para cada item da lista, com o número dele no nome. A
// conversa inteira passa pelo app (commands.ts), no modo teste, com um cérebro de mentira. A conferência da frase está em contradiz.test.ts.
// Pessoas e valores inventados.
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "antes-de-ligar-")), "dados.json");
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

test("item 0: o cérebro leu o contrário do que ela disse: pergunta, e só grava o que ela responder", async () => {
  const PERG = /Você já pagou Condomínio, ou ainda não\?$/, BS = ["Já paguei", "Ainda não"];
  // pelo plano, pela ação solta e pela frase pronta: o mesmo cuidado
  for (const r of [feito("Condomínio"), { acoes: [{ tipo: "pagar_conta", descricao: "Condomínio" }] }, { comando: "paguei o condomínio" }] as Lido[]) {
    await zerar(); const antes = await mostra(), t = await diz("ainda não paguei o condomínio", r); assert.deepEqual(await mostra(), antes, t); if (/^Certo: Condomínio de dezembro segue em aberto/.test(t)) continue;
    assert.equal(t, "Certo, Condomínio continua em aberto: R$ 430,00, dia 18."); assert.deepEqual(titulos(), []);
    await zerar(); await soPergunta("acho que ainda não paguei o condomínio", r, PERG, BS); assert.equal(await diz("[Ainda não]"), "Certo, Condomínio continua em aberto."); assert.deepEqual((await mostra())["Condomínio"][0], "12 430 dia 18");
    await zerar(); const era = await mostra(); await soPergunta("acho que ainda não paguei o condomínio", r, PERG, BS); await diz("[Já paguei]"); assert.equal((await mostra())["Condomínio"][0], "12 430 dia 18 paga"); await voltaTudo(era);
  }
  // o que ela tem a receber, e o que é para tirar
  await zerar(); assert.equal(await diz("a diária do buffet não caiu", feito("Diária do buffet")), "Certo, Diária do buffet continua no que falta receber: R$ 360,00, dia 10.");
  await zerar(); await soPergunta("acho que a diária do buffet não caiu", feito("Diária do buffet"), /Diária do buffet já caiu, ou ainda não\?$/, ["Já caiu", "Ainda não"]); assert.equal(await diz("ainda não"), "Certo, Diária do buffet continua no que falta receber.");
  await soPergunta("não tira a natação, viu", M(tira("Natação", SEMPRE)), /É para tirar Natação mesmo\?$/, ["Pode tirar", "Deixa como está"]); assert.equal(await diz("[Deixa como está]"), "Certo, Natação fica.");
  await soPergunta("não tira a natação, viu", { acoes: [{ tipo: "apagar", alvo: "conta_fixa", descricao: "Natação" }] }, /É para tirar Natação mesmo\?/, ["Pode tirar", "Deixa como está"]);
  // uma sim e a outra não: a que está certa vai pelo botão
  // (a parte certa é feita na hora, e a pergunta é só da outra)
  await zerar(); assert.match(await diz("paguei o condomínio mas não o dentista", feito("Condomínio", "Dentista")), /^Anotei: Condomínio \(R\$ 430,00\): paga\.[^]*Isto eu ainda não mudei\. Você já pagou Dentista, ou ainda não\?$/); assert.deepEqual(titulos(), ["Já paguei", "Ainda não"]); let v = await mostra(); assert.deepEqual([v["Condomínio"][0], v.Dentista[0]], ["12 430 dia 18 paga", "12 240 dia 22"]); await diz("[Ainda não]"); v = await mostra(); assert.deepEqual([v["Condomínio"][0], v.Dentista[0]], ["12 430 dia 18 paga", "12 240 dia 22"]);
  // já está paga, e ela diz que não
  await zerar(); await soPergunta("ainda não paguei o gás", feito("Gás"), /^Ainda não mudei nada\. Aqui, Gás está como paga\. Você já pagou, ou ainda não\?$/, ["Ainda não", "Deixa como está"]); await diz("[Ainda não]"); v = await mostra(); assert.equal(v["Gás"][0], "12 95 dia 15");
  // e sem perguntar à toa
  for (const [t, r, nome, fica] of [["não paguei a creche, paguei o condomínio", feito("Condomínio"), "Condomínio", "12 430 dia 18 paga"], ["não vou mais na natação, tira", M(tira("Natação", SEMPRE)), "Natação", undefined], ["vou pagar 1.400 no aluguel a partir de janeiro", M(L("Aluguel", "valor", "1400", { ...SEMPRE, desde: JAN })), "Aluguel", "12 1350 dia 30"], ["não é 410, é 445 o condomínio, só esse mês", M(L("Condomínio", "valor", "445", SO_ESTE)), "Condomínio", "12 445 dia 18"]] as [string, Lido, string, string | undefined][]) {
    await zerar(); const s = await diz(t, r); assert.doesNotMatch(s, /\?$/, t); assert.equal((await mostra())[nome]?.[0], fica, `${t}: ${s}`);
  }
});

test("item 1: 'a partir de fevereiro' e o plano com outro mês: pergunta, no que ela recebe e no que ela paga", async () => {
  for (const [nome, frase, de, para] of [["Ajuda do pai", "a partir de fevereiro a ajuda do pai é 540", "500 dia 20", "540 dia 20"], ["Creche", "a partir de fevereiro a creche é 540", "620 dia 28", "540 dia 28"]]) {
    await zerar(); const era = await mostra(); await soPergunta(frase, M(L(nome, "valor", "540", SEMPRE)), new RegExp(`${nome} muda a partir de (?:fevereiro ou de dezembro|dezembro ou de fevereiro)\\?$`), ["Desde fevereiro", "Desde dezembro", "Deixa como está"].sort((a, b) => titulos().indexOf(a) - titulos().indexOf(b)));
    await diz(`[Desde fevereiro]`); assert.deepEqual((await mostra())[nome], [`12 ${de}`, `01 ${de}`, `02 ${para}`, `03 ${para}`]); await voltaTudo(era);
    // o contrário: o plano põe um mês que ela não disse
    await zerar(); await soPergunta(`${nome.toLowerCase()} agora é 540`, M(L(nome, "valor", "540", { ...SEMPRE, desde: FEV })), new RegExp(`${nome} muda a partir de dezembro ou de fevereiro\\?$`), ["Desde dezembro", "Desde fevereiro", "Deixa como está"]); await diz("[Desde dezembro]"); assert.equal((await mostra())[nome][0], `12 ${para}`); await voltaTudo(era);
  }
});

test("item 2: 'todo mês' com um mês de valor próprio no meio: diz qual é, e pergunta se troca também", async () => {
  const comFevereiro = (d: Doc) => { (d.recurring[2] as { valoresMes?: Record<string, number> }).valoresMes = { [FEV]: 515 }; }, frase = "o condomínio agora é 455 todo mês", plano = M(L("Condomínio", "valor", "455", SEMPRE));
  await zerar(comFevereiro); const era = await mostra(); await soPergunta(frase, plano, /Fevereiro já tinha valor próprio: R\$ 515,00\. Troco também\?$/, ["Troca também", "Fevereiro não", "Deixa como está"]); await diz("[Troca também]"); assert.deepEqual((await mostra())["Condomínio"], ["12 455 dia 18", "01 455 dia 18", "02 455 dia 18", "03 455 dia 18"]); await voltaTudo(era);
  await soPergunta(frase, plano, /Troco também\?$/, ["Troca também", "Fevereiro não", "Deixa como está"]); assert.match(await diz("[Fevereiro não]"), /Condomínio de fevereiro \(R\$ 515,00\): continua assim\./); assert.deepEqual((await mostra())["Condomínio"], ["12 455 dia 18", "01 455 dia 18", "02 515 dia 18", "03 455 dia 18"]);
  // o ganho também; e quem disse que é todos não é perguntado
  await zerar((d) => { [JAN, FEV, "2027-03"].forEach((month, k) => { d.months.push({ key: month, guardado: null } as never); d.incomes.push(g(51 + k, "Ajuda do pai", month === FEV ? 650 : 500, 20, { month, tipo: "Fixo" }) as never); }); }); await soPergunta("a ajuda do pai agora é 560 todo mês", M(L("Ajuda do pai", "valor", "560", SEMPRE)), /Fevereiro já tinha valor próprio: R\$ 650,00\. Troco também\?$/, ["Troca também", "Fevereiro não", "Deixa como está"]);
  await zerar(comFevereiro); assert.doesNotMatch(await diz("o condomínio agora é 455 todo mês, inclusive fevereiro", plano), /\?$/); assert.equal((await mostra())["Condomínio"][2], "02 455 dia 18");
});

test("item 3: duas coisas de mesmo nome, e ela não disse qual: pergunta com o valor e o dia de cada uma", async () => {
  const duas = (d: Doc) => { d.incomes.push(g(22, "Frete", 260, 9) as never, g(23, "Frete", 410, 11) as never); };
  for (const cita of [["G22"], ["G23"], ["G22", "G23"]]) { await zerar(duas); await soPergunta("o frete não caiu, foi engano", naoFeito(...cita), /Aqui tem Frete duas vezes: (?=.*R\$ 260,00, dia 9)(?=.*R\$ 410,00, dia 11).*\. De qual você fala\?$/, null); assert.deepEqual(titulos().filter((x) => /R\$/.test(x)).sort(), ["R$ 260,00", "R$ 410,00"]); }
  // o valor na frase responde, mesmo com o da outra dito antes
  await zerar(duas); await diz("o frete de 260 pagou 70", M(parte("G22", "70 caiu; resto"))); assert.match(await diz("o frete de 410 pagou 90", M(parte("G23", "90 caiu; resto"))), /Frete \(R\$ 410,00\): já caíram R\$ 90,00, faltam R\$ 320,00/); assert.deepEqual((await mostra()).Frete, ["12 260 dia 9 falta 190", "12 410 dia 11 falta 320"]);
});

test("item 4: 'foram 40' depois do 'não caiu', com um gasto no meio: são 40 recebidos, e nunca o valor inteiro, nem o do gasto", async () => {
  const NOME = "Diária do buffet", vai: Lido[] = [M(L(NOME, "valor", "40")), { acoes: [{ tipo: "recebimento", descricao: NOME, valor: 40 }] }, { acoes: [{ tipo: "corrigir", alvo: "ganho", descricao: NOME, valor_novo: 40 }] }, null];
  for (const r of vai) {
    await zerar(); await diz("a diária do buffet pagou 150", M(parte(NOME, "150 caiu; resto"))); await diz("a diária do buffet não pagou nada, foi engano", naoFeito(NOME)); await diz("[Não caiu]"); assert.equal((await mostra())[NOME][0], "12 360 dia 10"); await diz("mercado 22", { acoes: [{ tipo: "gasto", descricao: "Mercado", valor: 22 }] });
    let t = await diz("foram 40", r); if (titulos().includes("É o que caiu")) { assert.match(t, /^Ainda não mudei nada\. Os R\$ 40,00 são o que caiu da Diária do buffet, ou o valor certo de Mercado\?$|^Os R\$ 40,00 são o que caiu/); t = await diz("[É o que caiu]"); } else if (/\?$/.test(t)) t = await diz(`[${titulos()[0]}]`);
    const v = await mostra(); assert.deepEqual([v[NOME][0], v.Mercado], ["12 360 dia 10 falta 320", ["12 22 dia 12 paga"]], `${JSON.stringify(r)}: ${t}`);
  }
});

test("item 5: a pergunta que ficou aberta vai junto com o que ela diz depois, ou ele avisa que ficou de fora", async () => {
  const VAI = ["a garagem vai vir com 60 a menos", M(L("Aluguel da garagem", "valor", "220"))] as const;
  for (const r of [feito("Aluguel da garagem"), { acoes: [{ tipo: "recebimento", descricao: "Aluguel da garagem" }] }, null] as Lido[]) {
    await zerar(); await diz(...VAI); if (!titulos().length || !titulos().some((x) => /mudar/i.test(x))) continue;
    const t = await diz("ele pagou", r); assert.match(t, /Juntei com o que você tinha pedido antes\. O valor está certo\?/); await diz("pode mudar"); assert.deepEqual((await mostra())["Aluguel da garagem"], ["12 220 dia 11 recebido"], t);
  }
  await zerar(); await diz("o gás é 108", M(L("Gás", "valor", "108"))); assert.ok(titulos().length); const t = await diz("não paguei o gás", naoFeito("Gás")); assert.match(t, /O que eu tinha perguntado antes, de Gás \(R\$ 108,00\), eu ainda não mudei\. Se é para mudar, me diz de novo\./); assert.equal((await mostra())["Gás"][0], "12 95 dia 15");
});

test("item 6: 'caiu e voltou' volta a faltar, mesmo lido como recebido; 'não era engano' é que caiu mesmo", async () => {
  const NOME = "Diária do buffet";
  for (const [frase, r] of [["a diária do buffet caiu, mas voltou", feito(NOME)], ["a diária do buffet caiu e voltou", feito(NOME)], ["a diária do buffet caiu e voltou", naoFeito(NOME)], ["a diária do buffet caiu e voltou", null]] as [string, Lido][]) {
    // em aberto: continua em aberto
    await zerar(); const t = await diz(frase, r); assert.equal((await mostra())[NOME][0], "12 360 dia 10", `${frase}: ${t}`);
    // recebido: volta a faltar
    await zerar(); await diz("a diária do buffet caiu", feito(NOME)); let u = await diz(frase, r); if (titulos().includes("Não caiu")) u = await diz("[Não caiu]"); assert.equal((await mostra())[NOME][0], "12 360 dia 10", `${frase}: ${u}`);
  }
  await zerar(); await diz("a diária do buffet pagou 150", M(parte(NOME, "150 caiu; resto"))); const com = await mostra(); await diz("não era engano, a diária do buffet caiu", naoFeito(NOME)); assert.deepEqual(await mostra(), com);
});

test("item 7: 'só em dezembro' numa conta que já está paga: diz que está paga, não grava, e pergunta de janeiro em diante", async () => {
  await zerar(); await soPergunta("o gás é dia 21 só em dezembro", M(L("Gás", "dia", "21", SO_ESTE)), /A de dezembro já está paga\. Mudo de janeiro em diante\?$/, ["Sim, de janeiro", "Deixa como está"]);
  await diz("[Sim, de janeiro]"); assert.deepEqual((await mostra())["Gás"].slice(0, 2).map((x) => x.replace(" paga", "")), ["12 95 dia 15", "01 95 dia 21"]);
});

test("item 8: 'deixa como tava' com uma pergunta no ar é sobre a pergunta, e não sobre a tela", async () => {
  for (const r of [{}, { acoes: [{ tipo: "ajustar_app", descricao: "volta a tela como era" }] }, { comando: "volta a tela como era" }, null] as Lido[]) { await zerar(); const era = await mostra(); await diz("o gás é 108", M(L("Gás", "valor", "108"))); assert.ok(titulos().length); assert.equal(await diz("deixa como tava", r), "Certo, ficou tudo como estava."); assert.deepEqual(await mostra(), era); }
});

test("item 9: 'desfeito' diz como ficou: uma linha para cada, até quatro", async () => {
  await zerar(); await diz("o condomínio veio 455", M(L("Condomínio", "valor", "455", SO_ESTE))); assert.equal(await diz("desfazer"), "Desfeito. Condomínio está em R$ 430,00, dia 18.");
  await diz("o condomínio veio 455", M(L("Condomínio", "valor", "455", SO_ESTE))); await diz("deixa o condomínio como tava"); assert.match(await diz("desfazer"), /^Desfeito\. Condomínio está em R\$ 455,00/);
  await zerar(); await diz("paguei o condomínio", feito("Condomínio")); assert.match(await diz("desfazer"), /^Desfeito\. Condomínio está em aberto: R\$ 430,00/); await diz("a diária do buffet caiu", feito("Diária do buffet")); assert.match(await diz("desfazer"), /^Desfeito\. Diária do buffet ainda não caiu: R\$ 360,00/);
  await diz("tira a natação", M(tira("Natação", SEMPRE))); assert.equal(await diz("desfazer"), "Desfeito. Natação está de volta: R$ 110,00, dia 25."); await diz("a natação agora chama Aquática", M(L("Natação", "nome", "Aquática"))); assert.equal(await diz("desfazer"), "Desfeito. Aquática voltou a se chamar Natação.");
  await diz("aluguel 1400 e condomínio 455 e creche 640", M(L("Aluguel", "valor", "1400", SEMPRE), L("Condomínio", "valor", "455", SEMPRE), L("Creche", "valor", "640", SEMPRE))); assert.equal(await diz("desfazer"), "Desfeito:\n• Condomínio está em R$ 430,00, dia 18\n• Creche está em R$ 620,00, dia 28\n• Aluguel está em R$ 1.350,00, dia 30");
  const cinco = await diz("aluguel 1400, condomínio 455, creche 640, natação 120, ajuda do pai 530", M(L("Aluguel", "valor", "1400", SEMPRE), L("Condomínio", "valor", "455", SEMPRE), L("Creche", "valor", "640", SEMPRE), L("Natação", "valor", "120", SEMPRE), L("Ajuda do pai", "valor", "530", SEMPRE))); if (/\?$/.test(cinco)) await diz(`[${titulos()[0]}]`); assert.match(await diz("desfazer"), /^Desfeito\. Voltaram como eram: (?:[^,]+, ){3}[^,]+ e mais 1\.$/);
});

test("item 10: duas mudanças na mesma mensagem, e volta só a que ela diz", async () => {
  await zerar(); const era = await mostra(); await diz("condomínio 455 e natação 120", M(L("Condomínio", "valor", "455", SEMPRE), L("Natação", "valor", "120", SEMPRE))); const t = await diz("o condomínio deixa como tava"), v = await mostra(); assert.equal(t, "Certo. Condomínio está em R$ 430,00, dia 18. O resto fica como você pediu."); assert.deepEqual([v["Condomínio"], v["Natação"][0]], [era["Condomínio"], "12 120 dia 25"]); await voltaTudo(era);
});

test("item 11: 'volta a natação' logo depois de tirar traz de volta, com cérebro ou sem", async () => {
  for (const [frase, r] of [["volta a natação", {}], ["volta a natação", null], ["coloca a natação de volta", {}]] as [string, Lido][]) { await zerar(); const era = await mostra(); await diz("tira a natação", M(tira("Natação", SEMPRE))); assert.equal((await mostra())["Natação"], undefined); assert.match(await diz(frase, r), /Natação está de volta: R\$ 110,00, dia 25\./); assert.deepEqual(await mostra(), era); }
  // tirou duas: volta só a que ela diz
  await zerar(); const antes = await mostra(); await diz("tira a natação e a creche", M(tira(["Natação", "Creche"], SEMPRE))); if (titulos().includes("Pode mudar")) await diz("[Pode mudar]"); await diz("volta a creche"); const v = await mostra(); assert.deepEqual([v.Creche, v["Natação"]], [antes.Creche, undefined]);
});

test("item 11b: 'deixa como tava' uma hora depois: diz que faz tempo e pergunta, e nunca fala da tela", async () => {
  const condominio = ["o condomínio veio 455", M(L("Condomínio", "valor", "455", SO_ESTE))] as const;
  await zerar(); const era = await mostra(); await diz(...condominio); assert.equal(await diz("deixa como tava", {}, 85), "Condomínio voltou para R$ 430,00."); assert.deepEqual(await mostra(), era);
  await diz(...condominio); await diz("mercado 22", null, 30); assert.match(await diz("deixa como tava", {}, 85), /^Já faz um tempo\. É Condomínio que volta ao que era\?$/); assert.deepEqual(titulos(), ["Sim", "Deixa como está"]); await diz("[Sim]"); assert.deepEqual((await mostra())["Condomínio"], era["Condomínio"]); await zerar();
  await diz(...condominio); await diz("a natação é dia 27", M(L("Natação", "dia", "27", SO_ESTE))); assert.match(await diz("deixa como tava", {}, 85), /^Já faz um tempo, e hoje eu mudei mais de uma coisa\. Qual volta ao que era\?$/); assert.deepEqual(titulos().sort(), ["Condomínio", "Deixa como está", "Natação"]); await diz("[Natação]"); const v = await mostra(); assert.deepEqual([v["Natação"], v["Condomínio"][0]], [era["Natação"], "12 455 dia 18"]);
  await zerar(); assert.equal(await diz("deixa como tava"), "Hoje eu ainda não mudei nada por aqui. Me diz qual conta, e como era?");
});

test("item 11c: a conta adiada, já paga: um mês só no texto", async () => {
  for (const r of [null, "plano"] as const) { await zerar(); await diz("passa o condomínio pra janeiro", M(L("Condomínio", "mes", JAN))); const t = await diz("paguei o condomínio de dezembro", r && feito("Condomínio de dezembro")); assert.match(t, /^Paga: Condomínio de dezembro · R\$ 430,00/); assert.doesNotMatch(t.split("\n")[0], /janeiro/); }
});

test("item 12: pergunta menos: o verbo diz o lado, e o nome dito basta", async () => {
  for (const [t, r, nome, fica] of [["recebi o aluguel da garagem", feito("Aluguel da garagem"), "Aluguel da garagem", "12 280 dia 11 recebido"], ["recebi o aluguel", feito("Aluguel da garagem"), "Aluguel da garagem", "12 280 dia 11 recebido"], ["a comissão do catálogo só cai dia 29", M(L("Comissão do catálogo", "dia", "29")), "Comissão do catálogo", "12 740 dia 29"]] as [string, Lido, string, string][]) { await zerar(); const s = await diz(t, r); assert.doesNotMatch(s, /\?$/, `${t}: ${s}`); assert.equal((await mostra())[nome][0], fica, `${t}: ${s}`); }
});

test("item 13: 'não sei' duas vezes: fica como está, e ele para de perguntar", async () => {
  for (const [a, b] of [["não sei", "acho que não"], ["não lembro", "sei lá"]]) for (const r of [{}, null] as Lido[]) {
    await zerar(); const era = await mostra(); await diz("o gás é 108", M(L("Gás", "valor", "108"))); assert.ok(titulos().length); assert.match(await diz(a, r), /^Sem problema, ainda não mudei nada\. .*Se não souber, eu deixo como está\.$/s, a); assert.equal(await diz(b, r), "Tudo bem, fica como está.", b); assert.deepEqual(titulos(), []); assert.deepEqual(await mostra(), era);
  }
});

test("item 14: depois do botão 'Todo mês', diz em quanto ficou a deste mês, e não que ela 'fica como estava'", async () => {
  await zerar(); await diz("o condomínio veio 455", M(L("Condomínio", "valor", "455"))); const t = await diz("[Todo mês]"); assert.match(t, /de janeiro em diante\. A de dezembro continua em R\$ 455,00\.$/); assert.doesNotMatch(t, /fica como estava/); assert.deepEqual((await mostra())["Condomínio"], ["12 455 dia 18", "01 455 dia 18", "02 455 dia 18", "03 455 dia 18"]);
});

test("item 15: o valor e o nome na mesma frase saem os dois; e 'a partir de fevereiro' fala de janeiro também", async () => {
  await zerar(); let t = await diz("é sempre 530 e chama Ajuda do Otávio, a ajuda do pai", M(L("Ajuda do pai", "valor", "530", SEMPRE), L("Ajuda do pai", "nome", "Ajuda do Otávio"))); assert.match(t, /R\$ 530,00/); assert.match(t, /Ajuda do Otávio/); assert.deepEqual((await mostra())["Ajuda do Otávio"]?.slice(0, 2), ["12 530 dia 20", "01 530 dia 20"], t);
  await zerar(); t = await diz("a partir de fevereiro a creche é 650", M(L("Creche", "valor", "650", { ...SEMPRE, desde: FEV }))); assert.match(t, /de fevereiro em diante\. Até janeiro, fica como estava\.$/); assert.deepEqual((await mostra()).Creche, ["12 620 dia 28", "01 620 dia 28", "02 650 dia 28", "03 650 dia 28"]);
});

test("item 16: 'o resto deixa' não faz listar tudo o que ficou", async () => {
  await zerar(); const t = await diz("o condomínio passa pro dia 26 e o resto deixa", M(L("Condomínio", "dia", "26", SO_ESTE))); assert.doesNotMatch(t, /Fic(?:a|ou|am|aram) como est/); assert.doesNotMatch(t, /Natação|Creche|Dentista/); assert.equal((await mostra())["Condomínio"][0], "12 430 dia 26");
});

test("item 17: o resto sem dia certo não ganha a data de hoje", async () => {
  await zerar(); let t = await diz("a diária do buffet pagou 130, o resto só semana que vem", M(parte("Diária do buffet", "130 caiu; resto"))); assert.match(t, /faltam R\$ 230,00, sem dia certo/); assert.doesNotMatch(t, /12 de dezembro|hoje/);
  await zerar(); await zerar((d) => { d.recurring[0].dia = 8; }); t = await diz("paguei 300 do aluguel, o resto só quando sair o décimo terceiro", M(parte("Aluguel", "300 pago; resto"))); assert.match(t, /faltam R\$ 1\.050,00, sem dia certo/); assert.doesNotMatch(t, /12 de dezembro/);
});

test("item 18: sem o nome na frase, uma pergunta curta com no máximo três opções", async () => {
  await zerar(); const era = await mostra(), t = await diz("agora é 380", M(L("Diária do buffet", "valor", "380"))); assert.match(t, /É Diária do buffet, [^,?]+ ou [^,?]+\? Se for outra coisa, me diz o nome\.$/); assert.ok(titulos().length === 3, titulos().join()); assert.doesNotMatch(t, /Você também tem/); assert.deepEqual(await mostra(), era);
});

test("item 19: a recusa é uma frase só, com o que dá para fazer", async () => {
  const DIZ: [string, string, string][] = [["paga o condomínio pra mim", "pagar_por_ela", "Pagar, transferir e cobrar é com você. Quando fizer, me avisa que eu marco."], ["junta o condomínio com o gás numa conta só", "juntar", "Juntar duas coisas numa só eu ainda não faço. Dá para tirar uma e mudar o valor da outra."], ["a creche é de dois em dois meses", "outro", "Conta que não vem todo mês eu ainda não faço. Dá para tirar só o mês em que ela não vem."], ["passa o dentista pro cartão", "outro", "Passar para o cartão eu ainda não faço. Dá para tirar daqui e mandar de novo, com no cartão no fim."]];
  for (const [t, naoDeu, certo] of DIZ) { await zerar(); const era = await mostra(); assert.equal(await diz(t, { naoDeu }), certo, t); assert.deepEqual(await mostra(), era); }
  // (o nome da dívida já muda, desde o #347: dividas-plano.test.ts)
  await zerar(); assert.match(await diz("o consignado agora chama Banco Azul", M(L("Consignado", "nome", "Banco Azul"))), /^Mudei: Consignado: agora é Banco Azul, e a conta da parcela também\.$/);
});

test("item 20: dividiu com alguém: oferece anotar a metade da outra pessoa, e só anota se ela disser que sim", async () => {
  const frase = "racha o aluguel com a Vera", p = M(L("Aluguel", "valor", "metade", SO_ESTE));
  await zerar(); const era = await mostra(), t = await diz(frase, p); assert.match(t, /Quer que eu anote os R\$ 675,00 da Vera no que te devem\?$/); assert.deepEqual(titulos(), ["Pode anotar", "Não precisa"]); const v = await mostra(); assert.equal(v.Aluguel[0], "12 675 dia 30"); assert.deepEqual(Object.keys(v).sort(), Object.keys(era).sort());
  await diz("[Pode anotar]"); const w = await mostra(), novos = Object.keys(w).filter((k) => !(k in era)); assert.equal(novos.length, 1, novos.join()); assert.equal(`${novos[0]} ${w[novos[0]][0]}`, "Vera deve 675"); await voltaTudo(era);
  await zerar(); await diz(frase, p); await diz("[Não precisa]"); assert.deepEqual(Object.keys(await mostra()).sort(), Object.keys(era).sort());
  // sem dizer com quem, não oferece
  await zerar(); assert.doesNotMatch(await diz("racha o aluguel no meio", p), /Quer que eu anote/);
});
