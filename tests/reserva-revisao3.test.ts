// A leitura do próprio app, segunda volta (26/12): o "sim" vale para a última pergunta, o que a pessoa já guardou não é
// oferecido de novo e a pergunta diz o que vai ser anotado. Pessoas e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "reserva-rev3-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

const HOJE = "2026-12-12", MES = "2026-12";
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
/** O Claude de mentira. */
async function comClaude<R>(responde: (b: any) => unknown, fn: (pedidos: any[]) => Promise<R>, uso = { input_tokens: 6000, output_tokens: 400, cache_creation_input_tokens: 12000 }, demora = 0): Promise<R> {
  const pedidos: any[] = [];
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    const b = JSON.parse(String(init?.body ?? "{}"));
    pedidos.push(b);
    if (demora) await new Promise((r) => setTimeout(r, demora));
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(responde(b)) }], stop_reason: "end_turn", stop_sequence: null, usage: { ...uso, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
}
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const gasto = (id: number, nome: string, valor: number, dia: number) => ({ id, month: MES, conta: nome, valor, forma: null, pago: true, isFatura: false, obs: null, ordem: id, dia, createdAt: `2026-12-${String(dia).padStart(2, "0")}T12:00:00Z` });
const limpo = (r: any) => String(r.reply).replace(/\u00a0/g, " ").replace(/\*/g, "");
type F = { id: string; manda: (t: string, hoje?: string) => Promise<any>; diz: (t: string, hoje?: string) => Promise<string>; ler: () => Promise<any> };
let n = 0;
/** Salário de R$ 2.800 (dia 5, recebido), aluguel de R$ 1.300 (dia 10, em aberto), luz de R$ 180 (dia 20), mercado de 160 e uber de 24. */
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `reservarev${n}`, `senha-reserva-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3;
      d.months = ["2026-10", "2026-11", MES].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [conta(10, "Aluguel", 1300, 10), conta(11, "Luz", 180, 20)];
      d.bills = [gasto(20, "Mercado", 160, 4), gasto(21, "Uber", 24, 6)];
      d.seq = { ...d.seq, bill: 100, income: 100, recurring: 100, action: 100 };
      extra?.(d);
    });
    const manda = (t: string, hoje = HOJE) => runText(t, { source: "whatsapp", today: hoje, hora: 12 });
    return fn({ id: r.usuario!.id, manda, diz: async (t, hoje) => limpo(await manda(t, hoje)), ler: readDoc });
  });
}
const livre = async (hoje = HOJE) => {
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  return livreDoMes((await getComputed(hoje)).c.months.find((m: any) => m.key === MES)!).livre;
};
const novos = (d: any) => d.bills.filter((b: any) => b.id > 100).map((b: any) => [b.conta, b.valor]);
const zeraGasto = async (geral = 0) => {
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  await mutateDe(ADMIN, (d: any) => { d.ai = { model: "claude-opus-5-5", limitUsd: 100, periodo: "mensal", tetoPessoaUsd: 5 }; d.aiUsage = { totalUsd: geral, byMonth: { [MES]: geral }, calls: 0, avisos: [] }; });
};

for (const resposta of ["já paguei 1300", "sim, 1350", "sim paguei 1350"])
  test(`1. "Já pagou?" e a pessoa responde "${resposta}": é o aluguel, e não um gasto a mais`, () => comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("vou fechar no azul?"), /O aluguel ainda aparece em aberto, venceu dia 10\. Já pagou\?$/);
    await diz(resposta);
    const l = await livre();
    assert.deepEqual(novos(await ler()), [], "não cria um gasto novo com o aluguel ainda em aberto");
    assert.ok(l >= 240, `o livre era R$ 296 e virou R$ ${l}`);
  }));
test('1. "Já pagou?", "já paguei sim", "1300": não vira um gasto chamado "Sim"', () => comPessoa(async ({ diz, ler }) => {
  await diz("vou fechar no azul?");
  await diz("já paguei sim");
  await diz("1300");
  assert.deepEqual(novos(await ler()), []);
}));

const chegouOntem = (d: any) => { delete d.comecoFeito; d.settings.comecoEm = "2026-12-26"; d.semMaisExtratos = true; };
test('2. quem chegou ontem: "o aluguel já pagou?" e "não" não quer dizer "não tenho cartão"', () => comPessoa(async ({ diz, ler }) => {
  const DIA = "2026-12-27";
  await diz("uber 20", DIA);
  assert.match(await diz("vou fechar no azul?", DIA), /Já pagou\?$/);
  const r = await diz("não", DIA);
  assert.equal((await ler()).semCartao, undefined, `ficou guardado que ela não tem cartão; ela leu: ${r.slice(0, 60)}`);
}, chegouOntem));
test('2. quem chegou ontem: "Anoto os R$ 50,00?" e "sim" anota (com o Claude respondendo)', () => comPessoa(async ({ diz, ler }) => {
  const DIA = "2026-12-27";
  await zeraGasto();
  await diz("uber 20", DIA);
  await comClaude(() => ({ ...nada, comando: "Bruno me devolveu 50" }), async () => {
    assert.match(await diz("o Bruno me devolveu 50", DIA), /como dinheiro que entrou\?/);
    const r = await diz("sim", DIA);
    assert.ok((await ler()).incomes.some((i: any) => (i.ganhoManual ?? i.valorRecebido) === 50), `os R$ 50 não foram anotados; ela leu: ${r.slice(0, 60)}`);
  });
}, chegouOntem));

for (const resposta of ["já paguei", "já", "já paguei sim", "paguei ontem"])
  test(`3. "Já pagou?" e "${resposta}": dá baixa no aluguel`, () => comPessoa(async ({ diz, ler }) => {
    await diz("vou fechar no azul?");
    const r = await diz(resposta);
    assert.equal((await ler()).recurringPaid.filter((p: any) => p.recurringId === 10 && p.pago).length, 1, `ela leu: ${r.slice(0, 90)}`);
  }));
test('3. "Já pagou?" e "ainda não paguei": não pede o valor de um gasto chamado "Ainda não"', () => comPessoa(async ({ diz }) => {
  await diz("vou fechar no azul?");
  assert.doesNotMatch(await diz("ainda não paguei"), /anoto Ainda não nos gastos/);
}));

test("4. quem já guardou R$ 500 no mês: \"consigo guardar 200?\" não diz que sobram R$ 936 para gastar", () => comPessoa(async ({ diz }) => {
  const r = await diz("consigo guardar 200 por mês?");
  // pagando tudo sobram 1.136, e 500 deles já foram guardados: para gastar, no máximo 636
  const v = r.match(/ficariam R\$ ([\d.]+,\d\d) para gastar/)?.[1];
  assert.ok(!v || Number(v.replace(/\./g, "").replace(",", ".")) <= 636, r);
}, (d) => { d.months[2].guardado = 500; }));

test('8. "o Bruno me devolveu 50" e "sim": é dinheiro novo, e não uma parte do aluguel que ele paga', () => comPessoa(async ({ diz, ler }) => {
  assert.match(await diz("o Bruno me devolveu 50"), /Não tenho empréstimo de Bruno anotado\. Anoto os R\$ 50,00 como dinheiro que entrou\?/);
  const r = await diz("sim");
  assert.equal((await ler()).incomes.find((i: any) => i.id === 2).valorRecebido, null, `ela leu: ${r.slice(0, 80)}`);
}, (d) => { d.incomes.push({ id: 2, month: MES, descricao: "Aluguel do Bruno", tipo: "Fixo", valorSistema: null, ganhoManual: 800, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 2, dia: 20 }); }));

test('9. "arrumei a bagunça da casa, paguei 100 pra faxineira": os R$ 100 não somem sem ninguém falar deles', () => comPessoa(async ({ diz, ler }) => {
  const r = await diz("arrumei a bagunça da casa, paguei 100 pra faxineira");
  assert.ok(/\b100\b/.test(r) || novos(await ler()).length > 0, `ela leu: ${r.slice(0, 120)}`);
}));

test('10. "o cliente foi 600 e não 500": a pergunta diz que vai anotar como gasto (ou o "sim" não tira R$ 600 do mês)', () => comPessoa(async ({ diz, ler }) => {
  const r = await diz("o cliente foi 600 e não 500");
  await diz("sim");
  assert.ok(/gast|saiu/i.test(r) || !novos(await ler()).length, `ela leu "${r}", disse sim, e ficou o gasto ${JSON.stringify(novos(await ler()))}`);
}));

test('11. "da pra i no cinema com 50" não responde "depois do ir cinema"', () => comPessoa(async ({ manda }) => {
  const r = await manda("da pra i no cinema com 50");
  assert.doesNotMatch(limpo(r) + JSON.stringify(r.botoes), /do ir cinema|gastei 50 ir cinema/);
}));
test('12. "cobra o Bruno 50 e a Ana 30": o botão da Ana não manda "cobra 30 do Ana"', () => comPessoa(async ({ manda }) => {
  assert.doesNotMatch(JSON.stringify((await manda("cobra o Bruno 50 e a Ana 30")).botoes), /do Ana/);
}));
test('13. "o jantar com a Ana foi 60 e não 50" e "sim": o nome guarda a maiúscula', () => comPessoa(async ({ diz, ler }) => {
  await diz("o jantar com a Ana foi 60 e não 50");
  await diz("sim");
  assert.deepEqual(novos(await ler()), [["Jantar com a Ana", 60]]);
}));
test('14. "o aluguel que recebi foi 600 e não 500" e "sim": não cria um ganho chamado "gastei com aluguel"', () => comPessoa(async ({ diz, ler }) => {
  await diz("o aluguel que recebi foi 600 e não 500");
  await diz("sim");
  assert.ok(!(await ler()).incomes.some((i: any) => /gastei/i.test(i.descricao)), JSON.stringify((await ler()).incomes.at(-1).descricao));
}, (d) => { d.recurring = []; }));
test('15. virada do ano: a pergunta de 31/12 respondida em 01/01 fica em dezembro', () => comPessoa(async ({ diz, ler }) => {
  await diz("o almoço foi 38 e não 32", "2026-12-31");
  await diz("sim", "2027-01-01");
  assert.equal((await ler()).bills.at(-1).month, MES);
}, (d) => { d.months.push({ key: "2027-01", guardado: null }); }));

// ───────── do contador, e os cuidados com o que já funcionava ─────────

test("16. quem já guardou R$ 1.000 e pergunta de guardar 200: o livre continua com os 1.000 fora", () => comPessoa(async ({ diz }) => {
  const r = await diz("quanto sobra se eu guardar 200 por mês?");
  assert.match(r, /^Neste mês você já guardou mais que isso: R\$ 1\.000,00\. Pagando tudo, ficam R\$ 136,00 para gastar\./);
  assert.doesNotMatch(r, /planejado/, "os 1.000 são o que ela guardou, e não o planejado");
  assert.match(await diz("consigo guardar 1000 por mês?"), /^Isso você já guardou neste mês: R\$ 1\.000,00\. Pagando tudo, ficam R\$ 136,00 para gastar\./);
  assert.match(await diz("consigo guardar 1100 por mês?"), /^Neste mês cabe: pagando tudo, sobram R\$ 1\.136,00\. Guardando R\$ 1\.100,00, ficariam R\$ 36,00 para gastar\.\nNeste mês você já guardou R\$ 1\.000,00\./);
}, (d) => { d.months[2].guardado = 1000; }));

test("17. várias contas vencidas: pergunta da mais antiga e, no mesmo dia, da maior", async () => {
  const internet = conta(12, "Internet", 90, 11), agua = conta(13, "Água", 60, 10);
  await comPessoa(async ({ diz }) => assert.match(await diz("vou fechar no azul?"), /O aluguel ainda aparece em aberto, venceu dia 10\. Já pagou\?$/), (d) => { d.recurring = [internet, agua, ...d.recurring]; });
  await comPessoa(async ({ diz }) => assert.match(await diz("vou fechar no azul?"), /A água ainda aparece em aberto, venceu dia 10\. Já pagou\?$/), (d) => { d.recurring = [internet, agua, conta(14, "Curso", 700, 11)]; });
});

test("18. \"Já pagou?\": o número parecido com o da conta é dela; o que não parece, o app pergunta", async () => {
  await comPessoa(async ({ diz, ler }) => {
    await diz("vou fechar no azul?");
    assert.match(await diz("1.350"), /^Paga: Aluguel · R\$ 1\.350,00/);
    assert.deepEqual(novos(await ler()), []);
  });
  await comPessoa(async ({ diz, ler }) => {
    await diz("vou fechar no azul?");
    assert.match(await diz("25"), /saíram do seu bolso ou entraram/);
    const d = await ler();
    assert.deepEqual([novos(d), d.recurringPaid], [[], []]);
  });
  // depois da baixa, o valor é daquela conta; "25" continua sendo um gasto
  await comPessoa(async ({ diz, ler }) => {
    await diz("paguei o aluguel");
    assert.match(await diz("1350"), /Aluguel de dezembro: R\$ 1\.350,00.*Ela já estava paga: agora conta com esse valor/);
    assert.deepEqual(novos(await ler()), []);
    await diz("mercado 40");
    await diz("25");
    assert.deepEqual(novos(await ler()), [["Mercado", 40], ["Gasto", 25]]);
  });
});

test("19. no começo guiado, o \"não\" logo depois da pergunta do cartão continua sendo do cartão", () => comPessoa(async ({ diz, manda, ler }) => {
  assert.match((await manda("uber 20", "2026-12-27")).pergunta.texto, /Passo \d+ de \d+.*cartão/s);
  await diz("não", "2026-12-27");
  assert.equal((await ler()).semCartao, true);
}, chegouOntem));

test("20. \"o cliente foi 600 e não 500\": pergunta se entrou ou saiu, e cada resposta vai para o lugar certo", async () => {
  const pergunta = async (f: F) => assert.match(await f.diz("o cliente foi 600 e não 500"), /^Não achei Cliente de R\$ 500,00 anotado\. Os R\$ 600,00: é o que você recebeu ou o que você pagou\? Ainda não anotei nada\.$/);
  await comPessoa(async (f) => { await pergunta(f); await f.diz("eu recebi"); const d = await f.ler(); assert.deepEqual([novos(d), d.incomes.at(-1).ganhoManual], [[], 600]); });
  await comPessoa(async (f) => { await pergunta(f); await f.diz("eu paguei"); assert.deepEqual(novos(await f.ler()), [["Cliente", 600]]); });
  await comPessoa(async (f) => { await pergunta(f); assert.match(await f.diz("sim"), /^Ainda não anotei nada\. Se você recebeu, mande recebi 600 de cliente em 12\/12\. Se pagou, mande gastei 600 com cliente em 12\/12\.$/); });
});
