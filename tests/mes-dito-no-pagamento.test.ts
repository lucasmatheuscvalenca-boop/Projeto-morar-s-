// O mês que a pessoa diz manda (27/12): "paguei a luz de janeiro" é a de janeiro, mesmo com a de dezembro em aberto, e "paguei
// a fatura de janeiro" é igual ao botão da tela. Pelos dois caminhos: com o cérebro (imitado: ele devolve só o nome da conta,
// sem o mês) e só com o app. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mes-dito-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const DEZ = "2026-12-12", JAN = "2027-01-05";
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
const nada = { fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
/** o que o cérebro de mentira leu: uma lista de [tipo, descrição, valor]. Null: está fora do ar, e quem lê é o app */
type Leitura = [tipo: string, descricao: string, valor?: number][] | null;
const cerebro = (l: Leitura, hoje: string) => {
  const acoes = l?.map(([tipo, descricao, valor = null]) => ({ tipo, descricao, valor, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" }));
  globalThis.fetch = (async () => acoes
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, acoes }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { headers: cabeca })
    : new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: 500, headers: cabeca })) as typeof fetch;
};
const conta = (id: number, nome: string, valor: number, dia: number, inicio = "2026-11-01") => ({ id, conta: nome, valor, inicio, parcelas: null, tipo: "Fixa", dia, ordem: id });
interface Fala { diz: (t: string, leu?: Leitura, hoje?: string) => Promise<string>; ler: () => Promise<any>; muda: (f: (d: any) => void) => Promise<unknown>; livre: (hoje?: string) => Promise<number>; pagas: () => Promise<string[]> }
let n = 0;
/** Salário de 2.800 dia 5, luz (180, dia 8, vencida) e internet (100, dia 10, vencida), e novembro também em aberto. */
async function pessoa(fn: (f: Fala) => Promise<void>, ini?: (d: any) => void): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const u = await criarUsuario(`Pessoa ${++n}`, `mesdito${n}`, `senha-mes-dito-${n}-123`);
  assert.ok(u.usuario, u.erro);
  await comUsuario(u.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = d.settings.comecoEm = "2026-11-01T12:00:00Z";
      d.settings.guardarEscolha = true;
      d.dicas = { vistas: [], desligadas: true };
      d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = ["2026-11", "2026-12"].map((month, k) => ({ id: k + 1, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }));
      d.recurring = [conta(10, "Luz", 180, 8), conta(11, "Internet", 100, 10)];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50, action: 50 };
      ini?.(d);
    });
    await fn({
      diz: async (t, leu = null, hoje = DEZ) => {
        cerebro(leu, hoje);
        try { return String((await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() })).reply).replace(/\u00a0/g, " ").replace(/\*/g, ""); } finally { cerebro(null, hoje); }
      },
      ler: readDoc, muda: (f) => mutate(f as never),
      livre: async (hoje = DEZ) => livreDoMes((await getComputed(hoje)).c.overview.atual!).livre,
      pagas: async () => { const d: any = await readDoc(); return d.recurringPaid.filter((x: any) => x.pago).map((x: any) => `${d.recurring.find((r: any) => r.id === x.recurringId).conta} ${x.month}`).sort(); },
    });
  });
}
const L = (...nomes: string[]): Leitura => nomes.map((x) => ["pagar_conta", x]);
const comJaneiro = (d: any) => { d.months.push({ key: "2027-01", guardado: null }); d.incomes.push({ ...d.incomes[1], id: 3, month: "2027-01", status: "Pendente" }); };

test("1. a conta do mês que ela disse é a que fica paga, e a deste mês continua em aberto", async () => {
  for (const [frase, leu, paga, recibo, hoje, ini] of [
    // janeiro ainda não existe no app: abre, como a Agenda faz ao pagar adiantado
    ["paguei a luz de janeiro", L("Luz"), "Luz 2027-01", "Luz de janeiro 2027", DEZ],
    ["paguei a luz do mês que vem", L("Luz"), "Luz 2027-01", "Luz de janeiro 2027", DEZ],
    ["paguei 180 da luz de janeiro no pix", [["pagar_conta", "Luz", 180]], "Luz 2027-01", "Luz de janeiro 2027", DEZ],
    ["paguei a luz de janeiro", L("Luz de janeiro"), "Luz 2027-01", "Luz de janeiro 2027", DEZ],
    ["paguei a luz de novembro", L("Luz"), "Luz 2026-11", "Luz de novembro 2026", DEZ],
    ["paguei a luz do mês passado", L("Luz"), "Luz 2026-11", "Luz de novembro 2026", DEZ],
    // já é janeiro, e a de dezembro ficou vencida: antes a de dezembro era marcada
    ["paguei internet de janeiro", L("Internet"), "Internet 2027-01", "Internet de janeiro 2027", JAN, comJaneiro],
    ["paguei a internet de dezembro", L("Internet"), "Internet 2026-12", "Internet de dezembro 2026", JAN, comJaneiro],
  ] as [string, Leitura, string, string, string, ((d: any) => void)?][])
    for (const comCerebro of [true, false]) await pessoa(async ({ diz, pagas, ler }) => {
      const r = await diz(frase, comCerebro ? leu : null, hoje), caso = `${frase} (${comCerebro ? "cérebro" : "app"}): ${r}`;
      assert.deepEqual(await pagas(), [paga], caso);
      assert.ok(r.includes(`Paga: ${recibo}`), caso);
      assert.equal((await ler()).bills.length, 0, caso);
      await diz("desfazer", null, hoje);
      assert.deepEqual(await pagas(), [], `desfazer: ${caso}`);
    }, ini);
});
test("2. sem o mês da conta na frase, nada muda: a que venceu, e o mês que é do ganho, do dia ou do nome não conta", async () => {
  const comIpva = (d: any) => { d.recurring.push({ ...conta(12, "IPVA janeiro", 400, 20, "2026-12-01"), parcelas: 3 }); };
  for (const [frase, leu, paga, hoje, ini, soCerebro] of [
    ["paguei a internet", L("Internet"), ["Internet 2026-12"], DEZ],
    ["paguei a internet", L("Internet"), ["Internet 2026-12"], JAN, comJaneiro],
    ["paguei o ipva janeiro", L("IPVA janeiro"), ["IPVA janeiro 2026-12"], DEZ, comIpva],
    ["paguei a luz com o salário de janeiro", L("Luz"), ["Luz 2026-12"], DEZ, undefined, true],
    ["recebi o salário de janeiro e paguei a internet", [["recebimento", "Salário"], ["pagar_conta", "Internet"]], ["Internet 2026-12"], JAN, comJaneiro, true],
    ["paguei a internet dia 2 de janeiro", L("Internet"), ["Internet 2026-12"], JAN, comJaneiro],
    ["paguei a luz de janeiro e a internet", L("Luz", "Internet"), ["Internet 2026-12", "Luz 2027-01"], JAN, comJaneiro, true],
    ["paguei a luz e a internet de janeiro", L("Luz", "Internet"), ["Internet 2027-01", "Luz 2027-01"], JAN, comJaneiro, true],
  ] as [string, Leitura, string[], string, ((d: any) => void)?, true?][])
    for (const comCerebro of soCerebro ? [true] : [true, false]) await pessoa(async ({ diz, pagas }) => {
      const r = await diz(frase, comCerebro ? leu : null, hoje);
      assert.deepEqual(await pagas(), paga, `${frase} (${comCerebro ? "cérebro" : "app"}): ${r}`);
    }, ini);
  // a de novembro já estava paga: o app diz, e não marca a de dezembro no lugar, com ou sem o valor
  for (const [frase, valor] of [["paguei a luz de novembro", undefined], ["paguei 180 da luz de novembro", 180]] as const) for (const leu of [[["pagar_conta", "Luz", valor]] as Leitura, null]) await pessoa(async ({ diz, pagas, ler }) => {
    assert.match(await diz(frase, leu), /Luz de novembro.* já est(?:ava|á) paga/, frase);
    assert.deepEqual([await pagas(), (await ler()).bills.length], [["Luz 2026-11"], 0]);
  }, (d) => { d.recurringPaid = [{ recurringId: 10, month: "2026-11", pago: true, paidAt: "2026-11-08T12:00:00Z" }]; });
});
const nubank = (d: any) => {
  d.settings.cartao = { nome: "Nubank", fechamento: 10, vencimento: 17, limite: null, desde: "2026-10-01" };
  d.bills = [{ id: 1, month: "2026-12", conta: "Mercado", tipo: "Variável", dia: 11, valor: 700, pago: true, noCartao: true, origem: "whatsapp", createdAt: "2026-12-11T12:00:00.000Z" }];
};
test("3. a fatura do mês que ela disse: inteira ou uma parte, como o botão da tela, sem virar gasto nem mexer no livre", async () => {
  const cart = (valor?: number): Leitura => [["pagar_conta", "Fatura do cartão", valor]];
  for (const mes of ["de janeiro", "do mês que vem"]) for (const comCerebro of [true, false]) {
    await pessoa(async ({ diz, ler, livre }) => {
      const era = await livre(), r = await diz(`paguei a fatura ${mes}`, comCerebro ? cart() : null), d = await ler();
      assert.deepEqual([d.faturasPagas, d.bills.length], [{ "2027-01": true }, 1], `${mes}: ${r}`);
      assert.match(r, /Paga: Fatura Nubank de janeiro 2027 · R\$ 700,00/);
      assert.equal(await livre(), era);
      await diz("desfazer");
      assert.deepEqual((await ler()).faturasPagas, {});
    }, nubank);
    await pessoa(async ({ diz, ler, livre }) => {
      const era = await livre(), r = await diz(`paguei 500 da fatura ${mes}`, comCerebro ? cart(500) : null), d = await ler();
      assert.deepEqual([d.faturasParciais, d.faturasPagas, d.bills.length], [{ "2027-01": 500 }, {}, 1], `${mes}: ${r}`);
      assert.match(r, /Pago: R\$ 500,00 da Fatura Nubank de janeiro 2027\. Faltam R\$ 200,00/);
      assert.equal(await livre(), era);
      await diz("desfazer");
      assert.deepEqual([(await ler()).faturasParciais ?? {}, await livre()], [{}, era]);
    }, nubank);
  }
});
test("4. dois cartões e o mês dito: pergunta qual, e o exemplo já leva o mês", async () => {
  for (const comCerebro of [true, false]) await pessoa(async ({ diz, ler }) => {
    const r = await diz("paguei a fatura de janeiro", comCerebro ? L("Fatura do cartão") : null), exemplo = /exemplo: (paguei a fatura do \w+ de janeiro)/.exec(r)?.[1];
    assert.match(r, /Há 2 faturas em aberto em janeiro 2027: .*Qual você pagou\?/);
    assert.ok(exemplo, r);
    const d = await ler();
    assert.deepEqual([d.faturasPagas, d.months.length], [{}, 2], "só perguntou: nada muda");
    const paga = await diz(exemplo!, comCerebro ? L("Fatura Nubank") : null);
    assert.deepEqual((await ler()).faturasPagas, { "2027-01": true }, paga);
  }, (d) => {
    nubank(d);
    d.settings.cartoes = [{ id: "c2", nome: "Inter", fechamento: 10, vencimento: 17, limite: null, desde: "2026-10-01" }];
    d.bills.push({ ...d.bills[0], id: 2, conta: "Farmácia", valor: 90, cartaoId: "c2" });
  });
});
test("5. o mês colado no nome da conta é dela; o que está em outro pedaço da frase, não", async () => {
  const { comOMesDito } = await import("../src/lib/contasConversa");
  const le = (frase: string, ...nomes: string[]) => comOMesDito(nomes.map((descricao) => ({ kind: "pagar" as const, descricao, valor: null, data: DEZ })), frase, DEZ).map((i) => (i.kind === "pagar" ? i.mesDito ?? "" : "?"));
  for (const [frase, nomes, meses] of [
    ["paguei a net de janeiro", ["Internet"], ["2027-01"]],
    ["opa, paguei 180 reais da conta de luz no pix do mês passado", ["Luz"], ["2026-11"]],
    ["paguei o aluguel de dezembro e a luz de janeiro", ["Aluguel", "Luz"], ["2026-12", "2027-01"]],
    ["paguei a luz, a água e a internet de janeiro", ["Luz", "Água", "Internet"], ["2027-01", "2027-01", "2027-01"]],
    ["paguei a luz de janeiro e a internet", ["Luz", "Internet"], ["2027-01", ""]],
    ["paguei a luz, a fatura de janeiro quanto tá?", ["Luz"], [""]],
    ["paguei a luz hoje e em janeiro eu viajo", ["Luz"], [""]],
    ["paguei a luz. o salário de janeiro atrasou", ["Luz"], [""]],
    ["paguei a luz 5 de janeiro", ["Luz"], [""]],
    ["paguei o ipva janeiro", ["IPVA janeiro"], [""]],
    ["paguei a luz", ["Luz"], [""]],
  ] as [string, string[], string[]][]) assert.deepEqual(le(frase, ...nomes), meses, frase);
});
