// As duas metades juntas, no modo teste: a parte de uma conta (parteDaConta.ts) e as mudanças pelo plano (mudancas.ts). O que uma grava, a outra
// tem de entender: o pagamento da semana, a parte já paga, a que fechou só pelo preço, a parcela da dívida. Nomes e valores inventados.
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc } from "../src/lib/store";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "parte-plano-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin"; process.env.AUTH_SECRET = "teste"; process.env.ESPERA_CLAUDE_MS = "1,1"; process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {}; console.error = () => {};

const HOJE = "2026-12-12", DEZ = "2026-12", JAN = "2027-01";
type Saida = { acoes?: unknown[]; mudancas?: unknown[]; comando?: string } | null;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
/** o que o cérebro de mentira responde; null: fora do ar */
let resposta: Saida = {};
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  const b = JSON.parse(String(init.body)), props = b.output_config.format.schema.properties, tudo: Record<string, unknown> = { ...nada, ...resposta };
  if (!resposta) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(Object.fromEntries(Object.keys(props).map((k) => [k, tudo[k]]))) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;
const loja = () => import("../src/lib/store");
let TESTE = "";
beforeEach(async () => {
  mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) });
  const s = await loja(); TESTE = s.TESTE;
  await s.mutateDe(s.ADMIN, (d) => { d.ai = { model: "claude-opus-5-5", limitUsd: 100, periodo: "mensal", tetoPessoaUsd: 5 }; d.aiUsage = { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] }; });
  await zerar();
});
/** Aluguel, luz, faxina de toda sexta (4 em dezembro), a parcela de uma dívida e uma conta avulsa, tudo em aberto. */
const zerar = async () => { const s = await loja(); await s.mutateDe(TESTE, (d) => {
  for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k];
  Object.assign(d, s.emptyDoc(), { semIniciativa: true, comecoFeito: "2026-10-01T12:00:00Z", passeioEm: "2026-10-01T12:00:00Z", testeN: 1 });
  d.settings = { ...d.settings, comecoEm: "2026-10-01", perfil: "clt", recebe: "fixo" }; d.months = [{ key: DEZ, guardado: null }] as never;
  d.incomes = [{ id: 1, month: DEZ, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 5000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as never;
  const c = (id: number, conta: string, valor: number, dia: number, mais = {}) => ({ id, conta, valor, inicio: `${DEZ}-01`, parcelas: null, tipo: "Fixa" as const, dia, ordem: id, ...mais });
  d.recurring = [c(10, "Aluguel", 1200, 30), c(12, "Luz", 180, 18), c(13, "Faxina", 100, 1, { semana: 5 }), c(14, "Empréstimo do banco", 400, 20)] as never;
  d.bills = [{ id: 1, conta: "Oculista", valor: 360, month: DEZ, dia: 22, pago: false, tipo: "Fixa", previsto: true, ordem: 1, categoria: "Saúde", noCartao: false, createdAt: "2026-12-01T12:00:00Z" }] as never;
  d.dividas = [{ id: "d1", nome: "Empréstimo do banco", saldo: 4000, juros: 0.02, parcela: 400, em: "2026-12-01" }] as never; d.seq = { ...d.seq, income: 3, recurring: 20, bill: 5 };
}); };
const NOMES: Record<string, string> = { Aluguel: "C10", Luz: "C12", Faxina: "C13", "Empréstimo do banco": "C14", Oculista: "A1" };
const linha = (nome: string, campo: string, para: string, vale = "", desde = "") => ({ faz: "mudar", itens: [`${NOMES[nome]} ${nome}`], campo, para, vale, desde }), M = (...mudancas: unknown[]): Saida => ({ mudancas });
const parte = (nome: string, para: string) => ({ ...linha(nome, "", para), faz: "dividir" }), pagou = (nome: string, valor?: string) => [linha(nome, "feito", "sim"), ...(valor ? [linha(nome, "valor", valor)] : [])];
const acao = (descricao: string, valor: number | null) => ({ tipo: "pagar_conta", valor, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, vencimento: null, hora: null, codigo_boleto: "" });
let botoes: { titulo: string; texto: string }[] = [];
/** manda, dois minutos depois da de antes; "#0" é o primeiro botão */
const manda = async (texto: string, r: Saida = {}) => {
  resposta = r; mock.timers.tick(240_000);
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands"), b = /^#(\d)$/.exec(texto);
  const x = await comUsuario(TESTE, () => runText(b ? botoes[Number(b[1])].texto : texto, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(), ...(b ? { botao: true } : {}) } as never));
  botoes = x.botoes ?? []; return x.reply.replace(/\u00a0/g, " ").replace(/\*/g, "");
};
const dela = async () => (await loja()).readDocDe(TESTE);
/** cada conta de dezembro ("falta de total, dia"), o preço em janeiro, e a dívida */
const vejo = async (): Promise<Record<string, string>> => {
  const { computeAll } = await import("../src/lib/finance"), { datasetOf, ops } = await import("../src/lib/repo"), { linhasDasContas } = await import("../src/lib/contasPlano"), d = structuredClone(await dela()); ops.ensureMonth(d, JAN);
  const l = linhasDasContas(d, HOJE), c = computeAll(datasetOf(d), HOJE).months.find((m) => m.key === DEZ)!, o: Record<string, string> = { mes: `${c.aPagar} de ${c.contas}`, divida: String(d.dividas![0].saldo) };
  for (const x of l.filter((y) => y.mes === DEZ)) o[x.nome] = `${o[x.nome] ? `${o[x.nome]} + ` : ""}${x.falta} de ${x.total}, dia ${x.combinou?.slice(8) ?? x.dia}`;
  for (const x of l.filter((y) => y.mes === JAN)) o[`${x.nome} em janeiro`] = String(x.total);
  return o;
};
const mudou = (a: Record<string, string>, b: Record<string, string>) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).map((k) => [k, b[k] ?? "saiu"]));
/** as frases, uma atrás da outra; o que ficou diferente; e "desfazer", uma vez por frase que gravou, devolve tudo */
const passa = async (passos: [string, Saida?][], fica: Record<string, string>, diz?: RegExp) => {
  await zerar(); const era = await vejo(); let r = "", gravou = 0; const onde: string[] = [];
  for (const [t, s] of passos) { const antes = (await dela()).actions.length; r = await manda(t, s === undefined ? {} : s); gravou += (await dela()).actions.length - antes; onde.push(`> ${t}\n< ${r}`); }
  assert.deepEqual(mudou(era, await vejo()), fica, onde.join("\n")); if (diz) assert.match(r, diz, onde.join("\n"));
  for (let k = 0; k < gravou; k++) await manda("desfazer"); assert.deepEqual(mudou(era, await vejo()), {}, `desfeito: ${onde.join("\n")}`);
};
const CANCELA: Saida = { comando: "cancela" }, LUZ20 = linha("Luz", "dia", "20", "so_este");

test("'paguei 500 do aluguel e a luz passou para o dia 20': a parte é a do aluguel, e a luz só muda de dia", async () => {
  const FRASE = "paguei 500 do aluguel e a luz passou para o dia 20", FICA = { mes: "2040 de 2540", Aluguel: "700 de 1200, dia 30", Luz: "180 de 180, dia 20" };
  await passa([[FRASE, M(...pagou("Aluguel", "500"), LUZ20)]], { Luz: "180 de 180, dia 20" }, /Luz.*20 de dezembro[^]*Os R\$ 500,00 foram uma parte, ou a conta toda/); // a parte certa entra na hora, e a pergunta é só do aluguel
  await passa([[FRASE, M(...pagou("Aluguel", "500"), LUZ20)], ["#0"]], FICA, /Aluguel.*pagos R\$ 500,00, faltam R\$ 700,00/);
  await passa([["paguei só 500 do aluguel e a luz passou para o dia 20", M(parte("Aluguel", "500 pago; resto"), LUZ20)]], FICA);
  // o pagamento fora do plano: a luz muda, e a pergunta do aluguel continua no ar
  await passa([[FRASE, { acoes: [acao("Aluguel", 500)], ...M(LUZ20) }]], { Luz: "180 de 180, dia 20" }, /Foi só uma parte, ou o aluguel ficou em R\$ 500,00/);
  await passa([[FRASE, { acoes: [acao("Aluguel", 500)], ...M(LUZ20) }], ["foi só uma parte"]], FICA);
  await passa([["paguei só 500 do aluguel e a luz passou para o dia 20", { acoes: [acao("Aluguel", 500)], ...M(LUZ20) }]], FICA);
  // um pouco menos é o preço deste mês, dos dois jeitos
  await passa([["já acertei a luz, 140", M(...pagou("Luz", "140"))]], { mes: "2360 de 2500", Luz: "0 de 140, dia 18" });
  await passa([["já acertei o aluguel, 1170", M(...pagou("Aluguel", "1170"))]], { mes: "1340 de 2510", Aluguel: "0 de 1170, dia 30" });
});

test("a faxina de toda semana: 'paguei a faxina' é uma semana, venha como vier, e o plano não dá o mês inteiro por pago", async () => {
  const UMA = { mes: "2440 de 2540", Faxina: "300 de 400, dia 1" };
  for (const r of [M(...pagou("Faxina")), { acoes: [acao("Faxina", null)] }, M(...pagou("Faxina", "100")), { acoes: [acao("Faxina", 100)], ...M(...pagou("Faxina")) }, { comando: "paguei a faxina", ...M(...pagou("Faxina")) }] as Saida[]) await passa([["a moça da faxina veio hoje e eu já acertei com ela", r]], UMA, /^Pago: R\$ 100,00 de Faxina\. Faltam R\$ 300,00 \(de R\$ 400,00\)\.\n+Livre/);
  for (const r of [M(...pagou("Faxina"), LUZ20), { acoes: [acao("Faxina", null)], ...M(LUZ20) }] as Saida[]) await passa([["paguei a faxina e a luz passou para o dia 20", r]], { ...UMA, Luz: "180 de 180, dia 20" });
  await passa([["dei 50 da faxina, o resto depois", M(parte("Faxina", "50 pago; resto"))]], { mes: "2490 de 2540", Faxina: "350 de 400, dia 1" });
  // a que só começa em janeiro: sem ela falar de janeiro, nada de lá fica pago; falando, é o mês de lá (a regra de quantasSemanas)
  const pagas = async (frase: string, valor?: string) => { await zerar(); await (await loja()).mutateDe(TESTE, (d) => { d.recurring.find((x) => x.id === 13)!.inicio = `${JAN}-01`; }); const r = await manda(frase, M(...pagou("Faxina", valor))); const d = await dela(); return [r, [...d.bills, ...d.recurringPaid].filter((b) => b.pago).map((b) => b.month)] as const; };
  const [semMes, nenhuma] = await pagas("a moça da faxina veio e já acertei com ela"), [comMes, deJaneiro] = await pagas("já acertei a faxina de janeiro");
  const [cem, noMes] = await pagas("paguei 100 da faxina", "100"); assert.deepEqual(noMes, [DEZ], cem);
  assert.deepEqual(nenhuma, [], semMes); assert.deepEqual(deJaneiro, [JAN], comMes); assert.match(comMes, /Faxina de janeiro/);
  // o mês, quando ela diz o mês
  await passa([["já acertei a faxina do mês todo", M(...pagou("Faxina"))]], { mes: "2140 de 2540", Faxina: "0 de 400, dia 1" });
  const TODAS: [string, Saida] = ["paguei todas as contas", M({ ...linha("Faxina", "feito", "sim"), itens: Object.entries(NOMES).map(([n, c]) => `${c} ${n}`) })];
  await passa([TODAS], {}, /São 5 de uma vez/); await passa([TODAS, ["#0"]], { mes: "0 de 2540", divida: "3680", Aluguel: "0 de 1200, dia 30", Luz: "0 de 180, dia 18", Faxina: "0 de 400, dia 1", "Empréstimo do banco": "0 de 400, dia 20", Oculista: "0 de 360, dia 22" });
});

test("'a faxina agora é 120' com uma semana já paga: as três que faltam vão a 120, e a paga fica por 100", async () => {
  const PAGUEI: [string, Saida] = ["paguei a faxina 100", null], FICA = { mes: "2500 de 2600", Faxina: "360 de 460, dia 1", "Faxina em janeiro": "600" }, UMA = { mes: "2440 de 2540", Faxina: "300 de 400, dia 1" };
  await passa([PAGUEI, ["a faxina agora é 120", M(linha("Faxina", "valor", "120", "daqui_em_diante"))]], FICA); await passa([PAGUEI, ["a faxina agora é 120", null]], FICA);
  // e "deixa como tava" volta o preço, e não o pagamento
  await passa([PAGUEI, ["a faxina agora é 120", M(linha("Faxina", "valor", "120", "daqui_em_diante"))], ["deixa a faxina como tava", CANCELA]], UMA);
  // só o pagamento: esse volta
  await passa([PAGUEI, ["deixa a faxina como tava", CANCELA]], {});
  // o dia, que ainda não dá para mudar nela: diz, e não mexe
  await passa([PAGUEI, ["a faxina passa pro dia 15", M(linha("Faxina", "dia", "15"))]], UMA, /^Não mudei nada: Faxina é de toda semana/);
});

test("'foi engano, a faxina eu não paguei': volta a semana paga; com duas, não escolhe uma", async () => {
  const PAGUEI: [string, Saida] = ["paguei a faxina 100", null], NAO: [string, Saida] = ["foi engano, a faxina eu não paguei", M(linha("Faxina", "feito", "nao"))];
  await passa([PAGUEI, NAO], {}); await passa([["paguei a faxina do mês todo", null], NAO], {});
  await passa([PAGUEI, ["paguei mais 100 da faxina", null], NAO], { mes: "2340 de 2540", Faxina: "200 de 400, dia 1" }, /^Não mudei nada: Faxina tem 2 pagamentos marcados em dezembro/);
});

test("'deixa como tava' depois de uma parte: volta a parte se ela foi a última coisa; por baixo de outra mudança, ela fica", async () => {
  const JEITOS: [string, Saida][] = [["paguei só 80 da luz", null], ["paguei só 80 da luz", M(parte("Luz", "80 pago; resto"))]], VEIO: [string, Saida] = ["a luz veio 214", M(linha("Luz", "valor", "214"))], COM80 = { mes: "2460 de 2540", Luz: "100 de 180, dia 18" };
  for (const paguei of JEITOS) for (const volta of ["deixa a luz como tava", "deixa como tava"]) { await passa([paguei, [volta, CANCELA]], {}); await passa([paguei, VEIO, [volta, CANCELA]], COM80); }
  // a que fechou só porque o preço já estava todo pago: volta o preço, e ela reabre com a parte
  // (e o pagamento não é "outra coisa que você mudou")
  for (const paguei of JEITOS) await passa([paguei, ["a luz agora é 80", null], ["deixa como tava", CANCELA]], COM80, /^Desfeito: (?![^]*Você também mudou)/);
  await passa([JEITOS[1], ["a luz agora é 80", null], ["deixa a luz como tava", CANCELA]], { mes: "2360 de 2440", Luz: "0 de 80, dia 18", "Luz em janeiro": "80" }, /^Não mudei nada: Luz mudou de outro jeito/);
  // a parte que nasceu de "foi só uma parte" também é da conta
  await passa([["paguei 320 do oculista", null], ["foi só uma parte", null], ["o oculista ficou em 400", M(linha("Oculista", "valor", "400"))]], { mes: "2260 de 2580", Oculista: "80 de 400, dia 22" });
});

test("a conta que já tem uma parte paga: dividir, passar o resto e mudar o preço, sem perder a parte", async () => {
  const PAGUEI: [string, Saida] = ["paguei só 500 do aluguel", null], RESTO: [string, Saida] = ["paguei o resto do aluguel", null], preco = (v: string): [string, Saida] => [`o aluguel desse mês é ${v}`, M(linha("Aluguel", "valor", v, "so_este"))];
  await passa([PAGUEI, ["divide o que falta do aluguel em duas, dia 20 e dia 30", M(parte("Aluguel", "metade 2026-12-20; metade 2026-12-30"))]], { mes: "2040 de 2540", Aluguel: "350 de 850, dia 20", "Aluguel (2 de 2)": "350 de 350, dia 30" });
  await passa([PAGUEI, ["o resto do aluguel fica para janeiro", M(linha("Aluguel", "mes", JAN))]], { mes: "1340 de 1840", Aluguel: "0 de 500, dia 12", "Aluguel de dezembro em janeiro": "700" });
  // o que falta dá o valor de sempre: a parte continua sendo dela
  await passa([PAGUEI, preco("1700")], { mes: "2540 de 3040", Aluguel: "1200 de 1700, dia 30" }); await passa([PAGUEI, preco("1700"), RESTO], { mes: "1340 de 3040", Aluguel: "0 de 1700, dia 30" }, /o resto; R\$ 500,00 já tinham saído/);
  // paga em duas vezes, com outro preço, e desmarcada na conversa: falta o preço novo menos a parte
  await passa([PAGUEI, RESTO, preco("1250")], { mes: "1340 de 2590", Aluguel: "0 de 1250, dia 30" }); await passa([PAGUEI, RESTO, preco("1250"), ["não paguei o aluguel", null]], { mes: "2090 de 2590", Aluguel: "750 de 1250, dia 30" });
  assert.equal((await (async () => { await zerar(); for (const x of [PAGUEI, RESTO, preco("1250")]) await manda(...x); return dela(); })()).recurringPaid.find((p) => p.recurringId === 10 && p.pago)?.cheia, 1250);
  await passa([PAGUEI, RESTO, preco("400")], { mes: "1340 de 2540", Aluguel: "0 de 1200, dia 30" }, /já foram pagos R\$ 500,00, então o valor não pode ser R\$ 400,00/);
  // fechou só pelo preço: com outro preço, volta a faltar
  const FECHA: [string, Saida] = ["o aluguel agora é 500", null], NOVO = { mes: "1540 de 2040", Aluguel: "200 de 700, dia 30", "Aluguel em janeiro": "500" };
  await passa([PAGUEI, FECHA], { mes: "1340 de 1840", Aluguel: "0 de 500, dia 30", "Aluguel em janeiro": "500" }); await passa([PAGUEI, FECHA, preco("700")], NOVO);
});

test("a parcela da dívida paga em partes pelo plano: a dívida desce uma vez, e volta uma vez", async () => {
  const NOME = "Empréstimo do banco", PARTE: [string, Saida][] = [["paguei 150 do empréstimo do banco, o resto depois", M(parte(NOME, "150 pago; resto"))], ["paguei uma parte do empréstimo do banco, 150", { acoes: [acao(NOME, 150)] }]], RESTO: [string, Saida] = ["paguei o resto do empréstimo do banco", null], NAO: [string, Saida] = ["foi engano, não paguei nada do empréstimo", M(linha(NOME, "feito", "nao"))];
  for (const p of PARTE) {
    await passa([p], { mes: "2390 de 2540", divida: "3850", [NOME]: "250 de 400, dia 20" }); await passa([p, RESTO], { mes: "2140 de 2540", divida: "3680", [NOME]: "0 de 400, dia 20" });
    await passa([p, NAO], {}); await passa([p, RESTO, NAO], {});
    // apagar na tela o lançamento da parte também devolve os 150 à dívida, mesmo quando o histórico já não guarda aquele pagamento
    await zerar(); await manda(...p); assert.equal((await dela()).dividas![0].saldo, 3850);
    const s = await loja(), { ops } = await import("../src/lib/repo"), b = (await dela()).bills.find((x) => x.valor === 150)!; await s.mutateDe(TESTE, (d) => { d.actions = []; ops.deleteBill(d, b.id); });
    assert.equal((await dela()).dividas![0].saldo, 4000);
  }
});

test("'a luz de 180 fica pro dia 20', com 20 no valor: pergunta se é o dia ou o preço; dito como preço, grava", async () => {
  const FRASE = "a luz de 180 fica pro dia 20", ERRADO = M(linha("Luz", "valor", "20")), NO20 = { Luz: "180 de 180, dia 20" };
  await passa([[FRASE, ERRADO]], {}, /^Ainda não mudei nada\.[^]*O 20 é o dia, ou o valor de Luz\?/); await passa([[FRASE, ERRADO], ["#0"]], NO20);
  await passa([[FRASE, ERRADO], ["#1"]], { mes: "2380 de 2380", Luz: "20 de 20, dia 18" }); await passa([[FRASE, M(linha("Luz", "valor", "20"), linha("Luz", "dia", "20"))], ["#0"]], NO20);
  await passa([["a luz é 20 e vence dia 20", M(linha("Luz", "valor", "20", "so_este"), LUZ20)]], { mes: "2380 de 2380", Luz: "20 de 20, dia 20" });
  // pouco abaixo do que era, ou um número que não é o dia: como sempre
  await passa([["a luz agora é 150, dia 20", M(linha("Luz", "valor", "150", "so_este"), LUZ20)]], { mes: "2510 de 2510", Luz: "150 de 150, dia 20" });
});

test("a mesma frase outra vez não responde à pergunta, nem encolhe a conta que já está paga", async () => {
  const PAGUEI = (n: string, v: string): [string, Saida] => [`paguei ${v} ${n === "Aluguel" || n === "Oculista" ? "do" : "da"} ${n.toLowerCase()}`, M(...pagou(n, v))];
  // "foi uma parte, ou a conta toda?", e ela repete: pergunta de novo. Dito com outras palavras, vale
  await passa([PAGUEI("Aluguel", "500"), PAGUEI("Aluguel", "500")], {}, /Os R\$ 500,00 foram uma parte, ou a conta toda\?/);
  await passa([PAGUEI("Luz", "80"), ["foi só 80", M(...pagou("Luz", "80"))]], {}, /uma parte, ou a conta toda\?/);
  await passa([PAGUEI("Luz", "80"), ["foi a conta toda mesmo", M(...pagou("Luz", "80"))]], { mes: "2360 de 2440", Luz: "0 de 80, dia 18" });
  await passa([PAGUEI("Luz", "80"), PAGUEI("Luz", "80"), ["#0"]], { mes: "2460 de 2540", Luz: "100 de 180, dia 18" });
  // já fechada em duas partes: a terceira igual pergunta, e "não" deixa como está
  const FECHOU: [string, Saida?][] = [["paguei só 180 do oculista", null], PAGUEI("Oculista", "180")], FICA = { mes: "2180 de 2540", Oculista: "0 de 360, dia 22" };
  await passa(FECHOU, FICA); await passa([...FECHOU, PAGUEI("Oculista", "180")], FICA, /Oculista já está paga, com R\$ 360,00\. O valor certo é R\$ 180,00\?/);
  await passa([["paguei a luz", null], PAGUEI("Luz", "170"), ["sim"]], { mes: "2360 de 2530", Luz: "0 de 170, dia 18" });
});

test("'1' e '2' são os botões da pergunta, e não um gasto de R$ 1,00", async () => {
  const PERGUNTA: [string, Saida] = ["paguei 80 da luz", M(...pagou("Luz", "80"))];
  for (const s of [null, {}] as Saida[]) { await passa([PERGUNTA, ["1", s]], { mes: "2460 de 2540", Luz: "100 de 180, dia 18" }); await passa([PERGUNTA, ["2", s]], { mes: "2360 de 2440", Luz: "0 de 80, dia 18" }); await passa([PERGUNTA, ["3", s]], {}, /ficou tudo como estava/); }
});

test("'deixa como tava' logo depois de um pagamento: volta só o pagamento, e diz", async () => {
  const VEIO: [string, Saida] = ["a luz veio 162", M(linha("Luz", "valor", "162"))], PAGOU: [string, Saida] = ["paguei só 90 da luz", M(parte("Luz", "90 pago; resto"))];
  for (const volta of ["deixa a luz como tava", "deixa como tava"]) await passa([VEIO, PAGOU, [volta, CANCELA]], { mes: "2522 de 2522", Luz: "162 de 162, dia 18" }, /^Desfeito: Luz \(R\$ 162,00\): pagos R\$ 90,00/);
});

test("'deixa como tava' na parcela de uma dívida, com um gasto no meio: o 'desfazer' seguinte devolve a volta, e não tira o gasto", async () => {
  const DIA28: [string, Saida] = ["o empréstimo do banco fica pro dia 28", M(linha("Empréstimo do banco", "dia", "28"))];
  await zerar(); const era = await vejo(); await manda(...DIA28); await manda("mercado 10"); const antes = await vejo(), gastos = (await dela()).bills.length; assert.equal(antes["Empréstimo do banco"], "400 de 400, dia 28");
  await manda("deixa o empréstimo do banco como tava", CANCELA); assert.equal((await vejo())["Empréstimo do banco"], era["Empréstimo do banco"]);
  const r = await manda("desfazer"); assert.deepEqual([mudou(antes, await vejo()), (await dela()).bills.length], [{}, gastos], r);
});
