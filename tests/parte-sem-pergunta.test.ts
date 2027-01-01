// "Paguei a internet com 10% de desconto, 90" fecha na hora; um pouco menos, sem dizer por quê, marca, mostra a diferença e deixa o botão "Foi só
// uma parte"; e a conta de toda semana sai uma semana de cada vez. Com e sem o cérebro, com e sem o modo teste. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { relogioDe } from "./relogio-de";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "parte-sem-pergunta-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "1,1";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

relogioDe("2026-12-12T15:00:00Z"); // as datas daqui são de dezembro
let HOJE = "2026-12-12";
const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
const acao = (x: Record<string, unknown>) => ({
  tipo: "pagar_conta", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null,
  categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x,
});
/** as ações que o cérebro de mentira manda; null: fora do ar */
let acoes: unknown[] | null = [], chamadas = 0, comandoDele = "", pedido = "";
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  const b = JSON.parse(String(init.body)) as { model: string; output_config: { format: { schema: { properties: Record<string, unknown> } } } };
  chamadas++; pedido = String(init.body);
  if (!acoes) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  const tudo: Record<string, unknown> = { ...nada, acoes, comando: comandoDele }, props = b.output_config.format.schema.properties;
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
    d.recurring = [c(10, "Aluguel", 1200, 15), c(11, "Internet", 100, 20), c(12, "Luz", 180, 18), c(13, "Natação", 80, 22), c(14, "Faxina", 100, 1, { semana: 5, dia: null })] as never;
    d.bills = [{ id: 1, month: "2026-12", conta: "Dentista", tipo: "Fixa", dia: 20, valor: 400, pago: false, noCartao: false, origem: "app", previsto: true, createdAt: "2026-12-02T12:00:00.000Z" }] as never;
    d.seq = { ...d.seq, income: 1, bill: 60, recurring: 20 };
    mais(d);
  });
}
export const manda = async (texto: string, a: unknown[] | null, quem: string) => {
  acoes = a; chamadas = 0;
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  const r = await comUsuario(quem, () => runText(texto, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(`${HOJE}T15:00:00Z`) }));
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
/** cada caso nas duas contas, sem o cérebro (null) e com ele */
async function casos(fn: (quem: string, cerebro: boolean, onde: string) => Promise<void>) {
  HOJE = "2026-12-12";
  for (const [quem, onde] of [[comum, "fora do teste"], [TESTE, "modo teste"]] as const) for (const cerebro of [false, true]) { await prepara(quem); await fn(quem, cerebro, `${onde}, ${cerebro ? "com" : "sem"} o cérebro`); }
}
const saiuFalta = async (quem: string, nome: string) => { const c = await conta(quem, nome); return [c.saiu, c.falta]; };

const V = (n: number) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
const PERGUNTOU = /Foi só uma parte, ou/;
/** o que está nas contas agora, e o saldo do banco */
async function numeros(quem: string) {
  const { comUsuario, readDoc } = await loja(), { getComputed } = await import("../src/lib/repo"), { saldoDeHoje } = await import("../src/lib/saldo"), { livreDoMes } = await import("../src/lib/diaADia");
  return comUsuario(quem, async () => { const { c } = await getComputed(HOJE), d = await readDoc(); return { livre: livreDoMes(c.overview.atual!).livre, saldo: saldoDeHoje(d, c), pago: c.overview.atual!.pago }; });
}

test("ela já explicou o valor: fecha na hora, sem pergunta e sem botão, e o mês seguinte fica com o valor de sempre", async () => {
  for (const [frase, nome, v, cheia] of [
    ["paguei a internet com 10% de desconto, 90", "Internet", 90, 100], ["paguei a internet, esse mês foi 85", "Internet", 85, 100], ["paguei a internet, promoção, 79,90", "Internet", 79.9, 100], ["natação paga, 60 esse mês", "Natação", 60, 80],
    ["paguei a natação mais barato, 60", "Natação", 60, 80], ["paguei a natação, veio 60", "Natação", 60, 80], ["paguei a natação, este mês veio 60", "Natação", 60, 80], ["paguei a internet mais barata esse mês, 85", "Internet", 85, 100], ["paguei a internet com 10 reais de desconto, 90", "Internet", 90, 100],
    ["paguei a internet 90, teve promoção", "Internet", 90, 100], ["a internet esse mês foi 85, já paguei", "Internet", 85, 100], ["paguei o aluguel, esse mês foi 1000", "Aluguel", 1000, 1200], ["paguei a natação, ficou 60", "Natação", 60, 80], ["paguei a natação, saiu por 60, deram desconto", "Natação", 60, 80],
  ] as const) await casos(async (quem, cerebro, onde) => {
    const antes = await foto(quem), era = await conta(quem, nome), r = await manda(frase, cerebro ? [P(nome, v)] : null, quem), c = await conta(quem, nome), em = `${onde}: ${frase} → ${r.texto}`;
    assert.deepEqual([c.saiu, c.falta, Math.round((c.livre - era.livre) * 100)], [v, 0, Math.round((cheia - v) * 100)], em);
    assert.doesNotMatch(r.texto.split("\n\n")[0], /\?|aqui era/, em); assert.ok(!r.botoes?.some((b) => /parte/.test(b.titulo)), em);
    const { recurringForMonth } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo");
    assert.equal(recurringForMonth(datasetOf(await (await loja()).readDocDe(quem)), "2027-01", HOJE).find((x) => x.recurring.conta === nome)!.valor, cheia, em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), antes, em);
  });
});

test("o condomínio de 500 que ela diz que esse mês foi 430 fecha; e o que não explica continua perguntando, ou sendo só uma parte", async () => {
  await casos(async (quem, cerebro, onde) => {
    const com = (n: string, v: number) => (cerebro ? [P(n, v)] : null);
    await (await loja()).mutateDe(quem, (d) => { d.recurring.push({ ...d.recurring[0], id: 30, conta: "Condomínio", valor: 500 }); });
    const r = await manda("paguei o condomínio, esse mês foi 430", com("Condomínio", 430), quem);
    assert.deepEqual(await saiuFalta(quem, "Condomínio"), [430, 0], `${onde} → ${r.texto}`);
    for (const [frase, nome, v] of [["paguei o aluguel, 500 esse mês", "Aluguel", 500], ["paguei 500 do aluguel esse mês", "Aluguel", 500], ["paguei a internet sem desconto, 60", "Internet", 60], ["paguei a internet com desconto, 50, o resto dia 20", "Internet", 50]] as const) {
      const f = await foto(quem), x = await manda(frase, com(nome, v), quem);
      assert.equal(await foto(quem), f, `${onde}: ${frase} → ${x.texto}`);
    }
    // "mais 90" e "o resto, 90" não são a conta toda por 90
    for (const frase of ["paguei mais 90 da internet", "paguei o resto da internet, 90"]) { const f = await foto(quem), x = await manda(frase, com("Internet", 90), quem); assert.equal(await foto(quem), f, `${onde}: ${frase} → ${x.texto}`); }
    const p = await manda("paguei só 70 da natação", com("Natação", 70), quem);
    assert.deepEqual(await saiuFalta(quem, "Natação"), [70, 10], `${onde} → ${p.texto}`);
  });
});

test("um pouco menos, sem dizer por quê: marca, mostra a diferença e deixa o botão; 'desfazer' volta", async () => {
  for (const [frase, nome, v, cheia] of [["paguei a internet 90", "Internet", 90, 100], ["paguei 90 da internet", "Internet", 90, 100], ["paguei só 90 na internet", "Internet", 90, 100], ["paguei só a natação, 70", "Natação", 70, 80], ["paguei a internet 70", "Internet", 70, 100], ["paguei o dentista 370", "Dentista", 370, 400]] as const) await casos(async (quem, cerebro, onde) => {
    const antes = await foto(quem), r = await manda(frase, cerebro ? [P(nome, v)] : null, quem), em = `${onde}: ${frase} → ${r.texto}`;
    assert.ok(r.texto.startsWith(`Paga: ${nome} · ${V(v)} (aqui era ${V(cheia)})\n`), em); assert.doesNotMatch(r.texto.split("\n\n")[0], /\?/, em);
    assert.deepEqual(await saiuFalta(quem, nome), [v, 0], em);
    assert.deepEqual(r.botoes, [{ titulo: "Foi só uma parte", texto: `foi só uma parte de ${nome.toLowerCase()} de dezembro, ${v}` }], em);
    // (no WhatsApp a linha vira o recibo, e a diferença vai nele)
    assert.match(r.whatsapp ?? "", /aqui era R\$/, em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), antes, em);
  });
});

test("os limites: até 5% segue como antes, sem botão; mais de 30% ou de R$ 50,00 pergunta; a parcela, a dívida e a luz não mudam", async () => {
  const com = (nome: string, valor: number, x = {}) => (d: Doc) => { d.recurring.push({ ...d.recurring[0], id: 30, conta: nome, valor, ...x }); };
  for (const [quem, onde] of [[comum, "fora do teste"], [TESTE, "modo teste"]] as const) for (const cerebro of [false, true]) for (const [nome, cheia, v, como, x] of [
    ["Clube", 100, 95, "igual", {}], ["Clube", 100, 94.9, "marca", {}], ["Clube", 100, 70, "marca", {}], ["Clube", 100, 69.9, "pergunta", {}], ["Clube", 200, 150, "marca", {}], ["Clube", 200, 149.9, "pergunta", {}], ["Clube", 1200, 1000, "pergunta", {}],
    ["Clube", 200, 180, "pergunta", { parcelas: 10, tipo: "Parcela", inicio: "2026-10-01" }], ["Financiamento", 200, 180, "pergunta", {}], ["Clube", 200, 180, "pergunta", { divida: true }], ["Água", 100, 80, "varia", {}],
  ] as const) {
    await prepara(quem, (d) => { const { divida, ...resto } = x as { divida?: boolean }; com(nome, cheia, resto)(d); if (divida) d.dividas = [{ id: 1, nome: "Loja", saldo: 1000, juros: 0, parcela: 200, conta: 30, em: "2026-12-01T12:00:00.000Z", mes: "2026-12" }] as never; });
    const r = await manda(`paguei ${String(v).replace(".", ",")} d${nome === "Água" ? "a" : "o"} ${nome.toLowerCase()}`, cerebro ? [P(nome, v)] : null, quem), em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${nome} ${v} de ${cheia} → ${r.texto}`;
    assert.equal(PERGUNTOU.test(r.texto) ? "pergunta" : /aqui era/.test(r.texto) ? "marca" : nome === "Água" ? "varia" : "igual", como, em);
    assert.equal(Boolean(r.botoes?.some((b) => b.titulo === "Foi só uma parte")), como === "marca", em);
    assert.deepEqual(await saiuFalta(quem, nome), como === "pergunta" ? [0, cheia] : [v, 0], em);
  }
});

test("no mês seguinte ao de um pouco menos, a conta continua sendo a de valor fixo: marca com o botão, e bem menos pergunta", async () => {
  await casos(async (quem, cerebro, onde) => {
    const com = (v: number) => (cerebro ? [P("Internet", v)] : null); await prepara(quem, (d) => { d.recurring[1].valoresMes = { "2026-11": 90 }; d.recurring[1].inicio = "2026-11-01"; d.recurringPaid = [{ recurringId: 11, month: "2026-11", pago: true }]; });
    const q = await manda("paguei 60 da internet", com(60), quem); assert.match(q.texto, PERGUNTOU, onde); assert.deepEqual(await saiuFalta(quem, "Internet"), [0, 100], onde);
    const r = await manda("paguei a internet 90", com(90), quem); assert.match(r.texto, /Paga: Internet · R\$ 90,00 \(aqui era R\$ 100,00\)/, onde); assert.equal(r.botoes?.[0].titulo, "Foi só uma parte", onde);
  });
});

test("'Foi só uma parte': desfaz o paga e deixa o resto em aberto, sem somar duas vezes, no botão, horas depois, com outra pergunta no ar, tocado de novo e escrito", async () => {
  for (const [frase, nome, v, cheia] of [["paguei a internet 90", "Internet", 90, 100], ["paguei o dentista 370", "Dentista", 370, 400]] as const) await casos(async (quem, cerebro, onde) => {
    const com = (n: string, x: number) => (cerebro ? [P(n, x)] : null);
    await manda("saldo 3000", null, quem);
    const zero = await numeros(quem), limpo = await foto(quem);
    const r = await manda(frase, com(nome, v), quem), paga = await foto(quem), n1 = await numeros(quem), toque = r.botoes![0].texto;
    // outra pergunta no ar ("paguei 500 do aluguel") não atrapalha, nem some
    const outra = await manda("paguei 500 do aluguel", com("Aluguel", 500), quem);
    assert.match(outra.texto, PERGUNTOU, onde);
    const f = await manda(toque, null, quem), em = `${onde}: ${toque} → ${f.texto}`, n2 = await numeros(quem);
    assert.ok(f.texto.startsWith(`Pago: ${V(v)} de ${nome}. Faltam ${V(cheia - v)} (de ${V(cheia)}).`), em);
    assert.deepEqual(await saiuFalta(quem, nome), [v, cheia - v], em);
    assert.deepEqual([n2.livre, n2.saldo, n2.pago], [zero.livre, zero.saldo! - v, n1.pago], em);
    assert.deepEqual([n1.livre - zero.livre, n1.saldo], [cheia - v, zero.saldo! - v], em);
    // de novo: nada muda
    const parte = await foto(quem), dois = await manda(toque, null, quem);
    assert.match(dois.texto, /já está marcado aqui, e faltam/, em); assert.equal(await foto(quem), parte, em);
    // o resto fecha a conta, e o botão velho não mexe mais nela
    await manda(`paguei o resto d${nome === "Internet" ? "a internet" : "o dentista"}, ${cheia - v}`, com(nome, cheia - v), quem);
    assert.deepEqual(await saiuFalta(quem, nome), [cheia, 0], em);
    const fechada = await foto(quem), tres = await manda(toque, null, quem);
    assert.match(tres.texto, /já está paga, com/, `${em} // ${tres.texto}`); assert.equal(await foto(quem), fechada, em);
    // e cada desfazer volta um passo, até o começo
    await manda("desfazer", null, quem); assert.equal(await foto(quem), parte, em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), paga, em); assert.deepEqual(await numeros(quem), n1, em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), limpo, em); assert.deepEqual(await numeros(quem), zero, em);
    // desfeita, o botão marca a parte
    await manda(toque, null, quem); assert.deepEqual(await saiuFalta(quem, nome), [v, cheia - v], em);
  });
  for (const dito of ["foi só uma parte", "Falta o resto.", "faltam 10", "só uma parte", "não foi tudo", "a internet foi só uma parte", "foi só uma parte da internet"]) await casos(async (quem, cerebro, onde) => {
    const era = (await numeros(quem)).livre; await manda("paguei a internet 90", cerebro ? [P("Internet", 90)] : null, quem);
    const r = await manda(dito, cerebro ? [] : null, quem);
    assert.deepEqual([...(await saiuFalta(quem, "Internet")), (await numeros(quem)).livre], [90, 10, era], `${onde}: ${dito} → ${r.texto}`); assert.equal(chamadas, 0, dito);
  });
  // "faltam 30" não é o que falta dela, e "falta o resto" depois de outro assunto também não: a conta fica como está
  await casos(async (quem, _, onde) => { await manda("paguei a internet 90", null, quem); await manda("faltam 30", null, quem); assert.deepEqual(await saiuFalta(quem, "Internet"), [90, 0], onde); await manda("mercado 20", null, quem); await manda("falta o resto", null, quem); assert.deepEqual(await saiuFalta(quem, "Internet"), [90, 0], onde); });
});

test("dito de outro jeito, quem lê recebe a frase certa, e o app faz; sem o botão na última resposta, ela não vale", async () => {
  for (const [quem, onde] of [[comum, "fora do teste"], [TESTE, "modo teste"]] as const) {
    await prepara(quem); await manda("paguei a internet 90", null, quem);
    comandoDele = "foi só uma parte de internet de dezembro, 90"; const r = await manda("ih, pera, eu ainda fiquei devendo um tantinho pra eles viu", [], quem); comandoDele = "";
    assert.match(pedido, /foi só uma parte de internet de dezembro, 90/, onde); assert.deepEqual(await saiuFalta(quem, "Internet"), [90, 10], `${onde} → ${r.texto}`);
    await prepara(quem); comandoDele = "foi só uma parte de internet de dezembro, 90"; await manda("ih, pera, eu ainda fiquei devendo um tantinho pra eles viu", [], quem); comandoDele = "";
    assert.doesNotMatch(pedido, /foi só uma parte de/, onde); assert.deepEqual(await saiuFalta(quem, "Internet"), [0, 100], onde);
  }
});

test("a conta que já saía do saldo do banco: 'foi só uma parte' não devolve nem tira de novo", async () => {
  // paga antes da conferência; e paga depois dela, com o dinheiro que o banco já não mostrava
  for (const quando of ["antes", "já não estava"]) await casos(async (quem, _, onde) => {
    await (await loja()).mutateDe(quem, (d) => { d.recurring.find((r) => r.id === 11)!.dia = 10; });
    if (quando === "antes") { await manda("paguei a internet 90", null, quem); await (await loja()).mutateDe(quem, (d) => { const p = d.recurringPaid.find((x) => x.recurringId === 11)!; p.paidAt = "2026-12-10T12:00:00.000Z"; }); await manda("saldo 3000", null, quem); }
    else { await manda("saldo 3900", null, quem); await manda("paguei a internet 90", null, quem); assert.equal((await numeros(quem)).saldo, 3900, onde); }
    const antes = await numeros(quem), r = await manda("foi só uma parte de internet de dezembro, 90", null, quem), depois = await numeros(quem);
    assert.deepEqual([depois.saldo, depois.pago, ...(await saiuFalta(quem, "Internet"))], [antes.saldo, antes.pago, 90, 10], `${onde}, ${quando} → ${r.texto}`);
    await manda("desfazer", null, quem); assert.deepEqual(await numeros(quem), antes, `${onde}, ${quando}: desfazer`);
  });
});

test("várias contas na mesma mensagem: cada uma marca e diz a diferença; o botão só aparece se for de uma", async () => {
  await casos(async (quem, cerebro, onde) => {
    const r = await manda("paguei a internet 90 e a natação 70", cerebro ? [P("Internet", 90), P("Natação", 70)] : null, quem);
    assert.match(r.texto, /Internet · R\$ 90,00 \(aqui era R\$ 100,00\)[\s\S]*Natação · R\$ 70,00 \(aqui era R\$ 80,00\)/, onde); assert.ok(!r.botoes?.some((b) => /parte/.test(b.titulo)), onde);
    assert.deepEqual([...(await saiuFalta(quem, "Internet")), ...(await saiuFalta(quem, "Natação"))], [90, 0, 70, 0], onde);
    await prepara(quem);
    const u = await manda("paguei a internet 90 e a natação 80", cerebro ? [P("Internet", 90), P("Natação", 80)] : null, quem);
    assert.deepEqual(u.botoes?.map((b) => b.texto), ["foi só uma parte de internet de dezembro, 90"], `${onde} → ${u.texto}`);
  });
});

test("a conta de toda semana sai uma semana de cada vez", async () => {
  // [frase, valor que o cérebro lê, saiu, falta]
  for (const [frase, v, saiu, falta] of [
    ["paguei a faxina 100", 100, 100, 300], ["paguei a faxina 120", 120, 120, 300], ["paguei 100 da faxina", 100, 100, 300], ["paguei a faxina de hoje 100", 100, 100, 300], ["paguei 2 faxinas 200", 200, 200, 200], ["paguei duas semanas da faxina, 200", 200, 200, 200],
    ["paguei só 50 da faxina", 50, 50, 350], ["paguei 250 da faxina", 250, 250, 150], ["paguei a faxina", null, 100, 300], ["paguei a faxina do mês", null, 400, 0], ["paguei 400 da faxina", 400, 400, 0], ["paguei a faxina do mês, 380", 380, 380, 0], ["paguei a faxina do mês, 350", 350, 350, 0], ["paguei a faxina com desconto, 60", 60, 60, 300], ["paguei a faxina completa 100", 100, 100, 300], ["paguei toda a faxina, 380", 380, 380, 0], ["paguei a faxina grande 100", 100, 100, 300],
  ] as const) await casos(async (quem, cerebro, onde) => {
    const antes = await foto(quem), era = await numeros(quem), r = await manda(frase, cerebro ? [P("Faxina", v)] : null, quem), em = `${onde}: ${frase} → ${r.texto}`, n = await numeros(quem);
    assert.deepEqual([...(await saiuFalta(quem, "Faxina")), n.livre - era.livre, n.pago - era.pago], [saiu, falta, 400 - saiu - falta, saiu], em);
    if (falta) assert.ok(r.texto.startsWith(`Pago: ${V(saiu)} de Faxina. Faltam ${V(falta)} (de ${V(saiu + falta)}).`), em);
    else assert.ok(r.texto.startsWith(`Paga: Faxina · ${V(saiu)}`), em);
    await manda("desfazer", null, quem); assert.equal(await foto(quem), antes, em); assert.deepEqual(await numeros(quem), era, em);
  });
});

test("a semana paga que ela desmarca ou apaga na tela: a soma do mês continua a mesma", async () => {
  await casos(async (quem, _, onde) => {
    const { mutateDe, readDocDe } = await loja(), { marcarPaga, mudarCompra } = await import("../src/lib/compraNaFatura");
    await manda("paguei a faxina 100", null, quem); const id = (await readDocDe(quem)).bills.at(-1)!.id;
    await mutateDe(quem, (d) => { marcarPaga(d, id, false); }); assert.deepEqual(await saiuFalta(quem, "Faxina"), [0, 400], onde);
    await mutateDe(quem, (d) => { marcarPaga(d, id, true); }); assert.deepEqual(await saiuFalta(quem, "Faxina"), [100, 300], onde);
    await mutateDe(quem, (d) => { mudarCompra(d, id, null); }); assert.deepEqual(await saiuFalta(quem, "Faxina"), [0, 400], onde);
    // e a parte de uma semana, corrigida: falta o que falta de verdade
    await manda("paguei só 50 da faxina", null, quem); await manda("era 60", null, quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [60, 340], onde);
    // no meio do mês passou a cair uma vez só: o que já saiu conta
    await prepara(quem); await manda("paguei a faxina 100", null, quem); await manda("faxina 350 todo dia 20", null, quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [100, 250], onde);
  });
});

test("a cópia de segurança leva e traz as semanas pagas; e os dados de antes, sem nada disso, abrem com a mesma conta", async () => {
  const { docToBackup, docFromBackup } = await import("../src/lib/backup"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { readDocDe } = await loja();
  const mes = (d: Doc) => { const m = computeAll(datasetOf(d), HOJE).overview.atual!; return [m.contas, m.pago, m.aPagar, m.recorrentes.map((r) => [r.recurring.id, r.valor, r.pago, r.vezes ?? null])]; };
  await casos(async (quem, _, onde) => {
    for (const frase of ["paguei a faxina 100", "paguei só 50 da faxina", "paguei a faxina do mês"]) { await manda(frase, null, quem); await outraHora(quem); const d = await readDocDe(quem); assert.deepEqual(mes(docFromBackup(JSON.parse(JSON.stringify(docToBackup(d))), structuredClone(vazio))), mes(d), `${onde}: ${frase}`); }
    assert.deepEqual(await saiuFalta(quem, "Faxina"), [400, 0], onde);
    await prepara(quem); await manda("paguei a faxina do mês, 380", null, quem); const f380 = await readDocDe(quem); assert.deepEqual(mes(docFromBackup(JSON.parse(JSON.stringify(docToBackup(f380))), structuredClone(vazio))), mes(f380), onde); assert.deepEqual(await saiuFalta(quem, "Faxina"), [380, 0], onde);
    // de antes: a faxina com o mês todo marcado, sem o valor guardado
    await prepara(quem, (d) => { d.recurringPaid = [{ recurringId: 14, month: "2026-12", pago: true, paidAt: "2026-12-04T12:00:00.000Z" }]; });
    assert.deepEqual(await saiuFalta(quem, "Faxina"), [400, 0], onde); const f = await foto(quem), r = await manda("paguei a faxina 100", null, quem);
    assert.match(r.texto, /já está paga, com R\$ 400,00: não anotei de novo/, onde); assert.equal(await foto(quem), f, onde);
  });
});

test("a semana é a deste mês, mesmo com a do mês passado em aberto; no comecinho do mês, antes de ela cair, é a do mês passado", async () => {
  for (const [hoje, mes, outro] of [["2026-12-12", "2026-12", "2026-11"], ["2026-12-01", "2026-12", "2026-11"], ["2026-12-03", "2026-11", "2026-12"]] as const) await casos(async (quem, cerebro, onde) => {
    HOJE = hoje; await prepara(quem, (d) => { Object.assign(d.recurring.find((x) => x.id === 14)!, { inicio: "2026-11-01", semana: hoje === "2026-12-03" ? 1 : 5 }); });
    const cheia = (await conta(quem, "Faxina", mes)).falta, r = await manda("paguei a faxina 100", cerebro ? [P("Faxina", 100)] : null, quem), c = await conta(quem, "Faxina", mes), x = await conta(quem, "Faxina", outro);
    assert.deepEqual([c.saiu, c.falta, x.saiu], [100, cheia - 100, 0], `${onde}, ${hoje} → ${r.texto}`); if (mes < hoje.slice(0, 7)) assert.match(r.texto, /de Faxina de novembro\. Faltam/, onde);
  });
});

test("o calendário marca só a semana paga, e o mês que ainda não existe vem com as semanas dele inteiras", async () => {
  await casos(async (quem, _, onde) => {
    const { comUsuario } = await loja(), { getComputed } = await import("../src/lib/repo"), { eventosDoCalendario } = await import("../src/lib/calendario"), { projecaoSaldo } = await import("../src/lib/projecao");
    const ve = () => comUsuario(quem, async () => { const g = await getComputed(HOJE); return { faxinas: eventosDoCalendario(g.c, HOJE).filter((e) => e.data.startsWith("2026-12") && e.titulo.startsWith("Faxina")).map((e) => [e.data.slice(8), /✓/.test(e.titulo), e.aviso]), porDia: projecaoSaldo(g.c, g.c.overview.atual!, g.doc, HOJE)!, solto: projecaoSaldo({ ...g.c, ds: undefined }, g.c.overview.atual!, g.doc, HOJE)! }; });
    await manda("saldo 2600", null, quem); await (await loja()).mutateDe(quem, (d) => { d.saldos.at(-1)!.em = "2026-12-12T09:00:00.000Z"; }); const antes = await ve();
    await manda("paguei a faxina 100", null, quem); const depois = await ve();
    assert.deepEqual([antes.faxinas.map((x) => x[1]), depois.faxinas], [[false, false, false, false], [["04", true, false], ["11", false, true], ["18", false, true], ["25", false, true]]], onde);
    // uma semana atrasada paga hoje é o mesmo dinheiro: o valor por dia, que também segura a faxina de 1º de janeiro, antes do salário, não muda
    assert.deepEqual([depois.porDia.porDia, depois.porDia.aperto?.proximoMes], [5.83, true], onde); assert.equal(antes.porDia.porDia, 5.83, onde); assert.deepEqual([antes.solto.porDia, depois.solto.porDia], [5.83, 5.83], onde);
    // a parte que falta é da semana dela, e não da última paga
    await prepara(quem); await manda("paguei só 50 da faxina", null, quem); await outraHora(quem); await manda("paguei a faxina 100", null, quem);
    const { contasNaAgenda } = await import("../src/lib/agendaDoMes"), agenda = await comUsuario(quem, async () => contasNaAgenda((await getComputed(HOJE)).c.overview.atual!).filter((x) => x.nome === "Faxina").map((x) => [x.data?.slice(8), x.valor]));
    assert.deepEqual(agenda, [["04", 50], ["18", 100], ["25", 100]], onde);
  });
});

/** o pagamento de agora fica de outra hora: a semana seguinte não é o mesmo recado mandado duas vezes */
const outraHora = async (quem: string) => (await loja()).mutateDe(quem, (d) => { for (const b of d.bills) if (b.daSemana) b.createdAt = new Date(Date.parse(b.createdAt) - 6 * 3600_000).toISOString(); });

test("semana a semana até fechar o mês: a última fecha, o que vier depois não conta de novo, e o mês seguinte vem inteiro", async () => {
  await casos(async (quem, cerebro, onde) => {
    const com = (v: number) => (cerebro ? [P("Faxina", v)] : null), livre = (await numeros(quem)).livre;
    await manda("paguei a faxina 100", com(100), quem);
    // o mesmo recado, logo em seguida
    const eco = await foto(quem), e = await manda("paguei a faxina 100", com(100), quem); assert.match(e.texto, /Já marquei esses R\$ 100,00 de Faxina agora há pouco/, onde); assert.equal(await foto(quem), eco, onde);
    // o de outro dia é outro
    await manda("paguei a faxina 100 dia 4", cerebro ? [P("Faxina", 100, { data: "2026-12-04" })] : null, quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [200, 200], onde); await manda("desfazer", null, quem);
    const mais = e.texto.match(/mande (paguei mais .+?)\./)![1]; await manda(mais, com(100), quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [200, 200], `${onde}: ${mais}`);
    await outraHora(quem); await manda("paguei a faxina 120", com(120), quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [320, 100], onde);
    const r = await manda("paguei a faxina 100", com(100), quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [420, 0], onde); assert.ok(r.texto.startsWith("Paga: Faxina · R$ 100,00 (o resto; R$ 320,00 já tinham saído)"), r.texto);
    assert.equal((await numeros(quem)).livre, livre - 20, onde);
    const fechada = await foto(quem), d = await manda("paguei a faxina 100", com(100), quem); assert.match(d.texto, /já está paga, com R\$ 420,00/, `${onde} → ${d.texto}`); assert.equal(await foto(quem), fechada, onde);
    assert.match((await manda("paguei a faxina", cerebro ? [P("Faxina", null)] : null, quem)).texto, /já estava paga/, onde);
    const { recurringForMonth } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), doc = await (await loja()).readDocDe(quem);
    assert.deepEqual(recurringForMonth(datasetOf(doc), "2027-01", HOJE).filter((x) => x.recurring.id === 14).map((x) => [x.valor, x.vezes, x.pago]), [[500, 5, false]], onde);
  });
});

test("na de toda semana: um pouco menos tem o botão, bem menos pergunta, e a parte de uma semana se completa", async () => {
  await casos(async (quem, cerebro, onde) => {
    const com = (v: number) => (cerebro ? [P("Faxina", v)] : null), livre = (await numeros(quem)).livre, limpo = await foto(quem);
    const r = await manda("paguei a faxina 80", com(80), quem);
    assert.ok(r.texto.startsWith("Pago: R$ 80,00 de Faxina (aqui era R$ 100,00). Faltam R$ 300,00 (de R$ 380,00)."), `${onde} → ${r.texto}`);
    const f = await manda(r.botoes![0].texto, null, quem); assert.deepEqual([...(await saiuFalta(quem, "Faxina")), (await numeros(quem)).livre], [80, 320, livre], `${onde} → ${f.texto}`);
    assert.ok(f.texto.startsWith("Pago: R$ 80,00 de Faxina. Faltam R$ 320,00 (de R$ 400,00)."), f.texto);
    const p = await foto(quem); await manda(r.botoes![0].texto, null, quem); assert.equal(await foto(quem), p, onde);
    await manda("paguei 20 da faxina", com(20), quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [100, 300], onde);
    await manda("desfazer", null, quem); await manda("desfazer", null, quem); await manda("desfazer", null, quem); assert.equal(await foto(quem), limpo, onde);
    for (const [k, saiu, falta] of [[0, 60, 340], [1, 60, 300]] as const) {
      await prepara(quem); const q = await manda("paguei 60 da faxina", com(60), quem);
      assert.match(q.texto, /Faxina aqui é de R\$ 100,00 por semana\. Foi só uma parte, ou a faxina ficou em R\$ 60,00\? Ainda não mudei nada\./, onde);
      const t = await manda(q.botoes![k].texto, null, quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [saiu, falta], `${onde} → ${t.texto}`);
      const uma = await foto(quem); await manda(q.botoes![k].texto, null, quem); assert.equal(await foto(quem), uma, `${onde}: de novo`);
    }
    // a última semana, por um pouco menos
    await prepara(quem); await manda("paguei 300 da faxina", com(300), quem); const u = await manda("paguei a faxina 90", com(90), quem);
    assert.ok(u.texto.startsWith("Paga: Faxina · R$ 90,00 (aqui era R$ 100,00) (o resto; R$ 300,00 já tinham saído)"), `${onde} → ${u.texto}`); assert.deepEqual(await saiuFalta(quem, "Faxina"), [390, 0], onde);
    const v = await manda(u.botoes![0].texto, null, quem); assert.deepEqual(await saiuFalta(quem, "Faxina"), [390, 10], `${onde} → ${v.texto}`); assert.ok(v.texto.startsWith("Pago: R$ 90,00 de Faxina. Faltam R$ 10,00 (de R$ 400,00)."), v.texto);
  });
});

// Sorteio: histórias de pagamentos, partes, semanas, preço novo, apagar e desfazer, com a conta refeita aqui, sem usar nada do app. HISTORIAS=400 roda mais.
interface Conta { nome: string; o: string; cada: number; /** a de toda semana: os dias em que ainda cai, e quanto falta em cada um */ dias?: { data: string; falta: number }[]; aberto: number; saiu: number; menos?: number; semana?: number; /** o único pagamento dela até aqui, e como estava antes dele */ ultima?: { v: number; dias: { data: string; falta: number }[]; aberto: number } }
test("sorteio: a soma das contas, o livre, o valor por dia, o saldo do banco, a agenda e o mês seguinte batem com a conta feita por fora", async () => {
  let s = Number(process.env.SEMENTE ?? 7); const sorte = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, um = <T>(xs: readonly T[]): T => xs[Math.floor(sorte() * xs.length)], r2 = (n: number) => Math.round(n * 100) / 100;
  const { comUsuario, mutateDe } = await loja(), { getComputed, datasetOf } = await import("../src/lib/repo"), { computeAll, recurringForMonth } = await import("../src/lib/finance"), { projecaoSaldo } = await import("../src/lib/projecao"), { contasNaAgenda } = await import("../src/lib/agendaDoMes"), { livreDoMes } = await import("../src/lib/diaADia"), { saldoDeHoje } = await import("../src/lib/saldo"), { proximosMovimentos } = await import("../src/lib/agendaDinheiro");
  HOJE = "2026-12-12"; const passos = new Map<string, number>();
  for (let h = 0; h < Number(process.env.HISTORIAS ?? 40); h++) {
    const quem = h % 2 ? comum : TESTE, cerebro = h % 4 > 1; await prepara(quem, (d) => { d.recurring.push({ ...d.recurring[4], id: 15, conta: "Passadeira", valor: 90, semana: 2 }); d.months.push({ key: "2027-01", guardado: null }); }); await manda("saldo 5000", null, quem); await mutateDe(quem, (d) => { d.saldos.at(-1)!.em = "2026-12-09T09:00:00.000Z"; /* dias antes: o outraHora atrasa cada pagamento, e o que é de antes do saldo não mexe nele */ });
    const dias = (n: number[], v: number) => n.map((x) => ({ data: `2026-12-${String(x).padStart(2, "0")}`, falta: v }));
    let contas: Conta[] = [{ nome: "Internet", o: "a", cada: 100, aberto: 100, saiu: 0 }, { nome: "Natação", o: "a", cada: 80, aberto: 80, saiu: 0 }, { nome: "Faxina", o: "a", cada: 100, dias: dias([4, 11, 18, 25], 100), aberto: 400, saiu: 0, semana: 5 }, { nome: "Passadeira", o: "a", cada: 90, dias: dias([1, 8, 15, 22, 29], 90), aberto: 450, saiu: 0, semana: 2 }];
    const pilha: Conta[][] = [], fez: string[] = [];
    // paga `v` das semanas mais antigas; `porInteiro`: a semana saiu por aquele valor, mesmo que não seja o preço
    const tira = (c: Conta, v: number, porInteiro = false) => { c.saiu = r2(c.saiu + v); for (const x of c.dias!) { if (porInteiro ? x.falta === c.cada : x.falta > 0) { const t = porInteiro ? x.falta : Math.min(v, x.falta); x.falta = r2(x.falta - t); v = r2(v - t); if (porInteiro || v < 0.005) break; } } c.aberto = r2(c.dias!.reduce((a, x) => a + x.falta, 0)); };
    for (let k = 0; k < 6; k++) {
      const antes = structuredClone(contas), c = um(contas), n = c.nome.toLowerCase(); let frase = "", v: number | null = null, muda = true, acoes: unknown[] | null = null;
      const passo = c.dias ? um(["semana", "semana", "cara", "barata", "parte", "fecha", "preço", "desfaz", "volta", "duas", "apaga", "corrige"]) : um(["igual", "menos", "menos", "volta", "volta", "parte", "resto", "desfaz"]);
      if (passo === "desfaz") { if (!pilha.length) continue; frase = "desfazer"; contas = pilha.pop()!; muda = false; }
      else if (passo === "volta") { if (!c.menos) continue; frase = `foi só uma parte de ${n} de dezembro, ${String(c.menos).replace(".", ",")}`; if (c.dias) { const x = c.dias.findLast((y) => y.falta === 0)!; x.falta = r2(c.cada - c.menos); c.aberto = r2(c.dias.reduce((a, y) => a + y.falta, 0)); } else c.aberto = r2(c.cada - c.menos); delete c.menos; }
      else if (c.dias) {
        const livres = c.dias.filter((x) => x.falta === c.cada).length, pela = c.dias.some((x) => x.falta > 0 && x.falta < c.cada);
        if (passo === "preço") { if (!c.aberto || pela || !livres) continue; const novo = c.cada + um([10, 20]); frase = `${n} ${novo} toda ${c.semana === 5 ? "sexta" : "terça"}`; acoes = [acao({ tipo: "conta_fixa", descricao: c.nome, valor: novo, dia_semana: c.semana })]; for (const x of c.dias) if (x.falta) x.falta = novo; c.cada = novo; c.aberto = r2(livres * novo); delete c.menos; delete c.ultima; }
        // apagar a última semana paga devolve a semana; corrigir o valor dela não mexe nas outras
        else if (passo === "apaga" || passo === "corrige") {
          const w = c.ultima; if (!w || w.aberto !== c.aberto) continue;
          if (passo === "apaga") { frase = `apaga a ${n} ${String(w.v).replace(".", ",")}`; acoes = [acao({ tipo: "apagar", alvo: "gasto", descricao: c.nome, valor: w.v })]; c.saiu = r2(c.saiu - w.v); c.dias = w.dias; c.aberto = r2(c.dias.reduce((a, x) => a + x.falta, 0)); }
          else { frase = `corrige a ${n} para ${w.v + 5}`; acoes = [acao({ tipo: "corrigir", alvo: "gasto", descricao: c.nome, valor: w.v, valor_novo: w.v + 5 })]; c.saiu = r2(c.saiu + 5); }
          delete c.menos; delete c.ultima;
        }
        else if (passo === "fecha") { if (!c.aberto) continue; frase = `paguei a ${n} do mês`; c.saiu = r2(c.saiu + c.aberto); for (const x of c.dias) x.falta = 0; c.aberto = 0; delete c.menos; }
        else {
          if (livres < 2 || (pela && passo !== "semana")) continue;
          v = passo === "semana" ? c.cada : passo === "cara" ? c.cada + 20 : passo === "barata" ? r2(c.cada * 0.8) : passo === "duas" ? c.cada * 2 : 50; frase = passo === "parte" ? `paguei só ${v} da ${n}` : `paguei a ${n} ${String(v).replace(".", ",")}`;
          if (passo === "duas" && livres === 2) continue;
          const era = structuredClone(c.dias), sozinha = c.saiu < 0.005; if (passo === "duas" || passo === "parte") tira(c, v); else tira(c, v, true);
          if (sozinha && passo !== "parte" && passo !== "duas") c.ultima = { v, dias: era, aberto: c.aberto }; else delete c.ultima;
          if (passo === "barata") c.menos = v; else delete c.menos;
        }
      } else {
        const jaTem = c.saiu > 0; if (!c.aberto || (passo === "resto") !== jaTem) continue;
        v = passo === "igual" ? c.cada : passo === "resto" ? c.aberto : passo === "parte" ? 30 : r2(c.cada * um([0.7, 0.8, 0.85, 0.9])); frase = passo === "resto" ? `paguei o resto da ${n}, ${String(v).replace(".", ",")}` : passo === "parte" ? `paguei só ${v} da ${n}` : `paguei a ${n} ${String(v).replace(".", ",")}`;
        c.saiu = r2(c.saiu + v); c.aberto = passo === "parte" ? r2(c.cada - v) : 0; if (passo === "menos") c.menos = v; else delete c.menos;
      }
      if (muda) pilha.push(antes);
      fez.push(frase); passos.set(passo, (passos.get(passo) ?? 0) + 1); await outraHora(quem);
      const r = await manda(frase, cerebro ? acoes ?? (v == null && !frase.startsWith("paguei") ? [] : [P(c.nome, v)]) : null, quem), em = `história ${h} (${cerebro ? "com" : "sem"} o cérebro): ${fez.join(" | ")} → ${r.texto.split("\n")[0]}`;
      for (const x of contas) assert.deepEqual([x.nome, ...(await saiuFalta(quem, x.nome)).map(r2)], [x.nome, x.saiu, x.aberto], em);
      // o mês, o saldo e o ano novo
      const { d, comp, doc } = await comUsuario(quem, async () => { const g = await getComputed(HOJE); return { d: g.ds, comp: g.c, doc: g.doc }; }), m = comp.overview.atual!, saiu = contas.reduce((a, x) => a + x.saiu, 0), falta = contas.reduce((a, x) => a + x.aberto, 0);
      assert.equal(livreDoMes(m).livre, r2(4000 * 0.7 - 1200 - 180 - 400 - saiu - falta), em); assert.equal(saldoDeHoje(doc, comp), r2(5000 - saiu), em);
      assert.deepEqual(recurringForMonth(d, "2027-01", HOJE).filter((x) => x.recurring.semana != null).map((x) => x.valor), [contas[2].cada * 5, contas[3].cada * 4], em);
      const agenda = contasNaAgenda(m); for (const x of contas.filter((y) => y.dias)) assert.deepEqual(agenda.filter((y) => y.nome === x.nome).map((y) => [y.data, r2(y.valor)]), x.dias!.filter((y) => y.falta > 0).map((y) => [y.data, y.falta]), em);
      const vem = proximosMovimentos(doc, d, comp, HOJE, 99).filter((x) => x.data <= "2026-12-31"); for (const x of contas) assert.equal(r2(0 - vem.filter((y) => y.nome === x.nome).reduce((a, y) => a + y.valor, 0)), x.aberto, em);
      for (const x of contas.filter((y) => y.dias)) assert.deepEqual(vem.filter((y) => y.nome === x.nome && y.data > HOJE).map((y) => [y.data, r2(-y.valor)]), x.dias!.filter((y) => y.falta > 0 && y.data > HOJE).map((y) => [y.data, y.falta]), em);
      // o valor por dia: o mesmo mês, com cada semana escrita como uma conta de uma vez só
      const solto = structuredClone(doc); solto.recurring = solto.recurring.filter((x) => x.semana == null); solto.recurringPaid = solto.recurringPaid.filter((x) => x.recurringId < 14);
      for (const b of solto.bills) delete b.daSemana;
      let id = 900; const linha = (nome: string, data: string, valor: number, pago: boolean) => solto.bills.push({ ...solto.bills[0], id: id++, conta: nome, valor, dia: Number(data.slice(8)), pago, createdAt: pago ? new Date().toISOString() : "2026-12-02T12:00:00.000Z" });
      for (const x of contas.filter((y) => y.dias)) { for (const y of x.dias!) if (y.falta > 0) linha(x.nome, y.data, y.falta, false); const ja = solto.bills.filter((b) => b.conta === x.nome && b.pago).reduce((a, b) => a + b.valor, 0); if (x.saiu - ja > 0.004) linha(x.nome, HOJE, r2(x.saiu - ja), true); }
      const cs = computeAll(datasetOf(solto), HOJE), a = projecaoSaldo(comp, m, doc, HOJE)!, o = projecaoSaldo(cs, cs.overview.atual!, solto, HOJE)!;
      assert.deepEqual([a.porDia, a.dias.map((x) => x.saldo)], [o.porDia, o.dias.map((x) => x.saldo)], em);
    }
  }
  if (process.env.SAIDA) fs.writeFileSync(process.env.SAIDA, JSON.stringify([...passos], null, 1));
});
