// "gastei 50 no mercado dia 31/12/9999" criava todos os meses até lá e travava o servidor; "31/02" virava 30/11 calado, e R$ 1
// quatrilhão entrava. Agora nada disso é anotado: o app pergunta o dia ou o valor, venha da leitura dele, de quem conversa, do
// extrato, da fatura ou da tela. Pessoas e valores inventados.
import { after, before, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { addDays, addMonths, diaExiste, diaImpossivel, monthKeyOf, todayISO } from "../src/lib/dates";
import { perguntaDoQueFaltou, quaisFaltam, respostaDoQueFaltou } from "../src/lib/absurdo";
import { parseMessage } from "../src/lib/parser";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "absurda-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));

// o relógio parado: a fatura em arquivo olha o dia de hoje
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
const HOJE = "2026-12-14", MESES = ["2026-10", "2026-11", "2026-12"];
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Volta = Partial<typeof nada> | null;
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function com<R>(volta: Volta, fn: () => Promise<R>): Promise<R> {
  globalThis.fetch = (async () => (!volta
    ? new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } })
    : new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...volta }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } }))) as typeof fetch;
  try { return await fn(); } finally { globalThis.fetch = semRede; }
}
let n = 0;
type F = { diz: (t: string, volta?: Volta) => Promise<string>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<void> };
/** `hoje`: o relógio da prova; `desde`: o mês em que ela começou no app. */
async function comPessoa<R>(fn: (f: F) => Promise<R>, hoje = HOJE, desde = MESES[0]): Promise<R> {
  mock.timers.setTime(Date.parse(`${hoje}T15:00:00Z`));
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = (await criarUsuario(`Pessoa ${++n}`, `absurda${n}`, `senha-absurda-${n}-123`)).usuario!;
  return comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0; d.settings.guardarEscolha = "2026-10-01"; d.dicas = { vistas: [], desligadas: true };
      d.months = [];
      for (let key = desde; key <= monthKeyOf(hoje); key = addMonths(key, 1)) d.months.push({ key, guardado: null });
      if (desde !== MESES[0]) d.comecoFeito = d.settings.comecoEm = `${desde}-01T12:00:00Z`;
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 20 }];
      d.recurring = [{ id: 10, conta: "Aluguel", tipo: "Fixa", dia: 20, valor: 1300, inicio: "2026-10-01", parcelas: null, fim: null, ordem: 1 }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
    });
    let k = 0;
    return fn({
      ler: readDoc, muda: async (f) => { await mutate((d: any) => { f(d); }); },
      diz: (t, volta = null) => com(volta, async () => {
        const de = process.cpuUsage(), r = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date(Date.now() + ++k * 1000) }), gasto = process.cpuUsage(de), ms = (gasto.user + gasto.system) / 1000;
        assert.ok(ms < 2000, `"${t}" levou ${Math.round(ms)} ms`);
        return String(r.reply).replace(/\u00a0/g, " ");
      }),
    });
  });
}
// a primeira frase carrega o app inteiro: fica fora da medida de tempo
before(() => comPessoa(async () => { const { runText } = await import("../src/lib/commands"); await com(null, () => runText("uber 20", { source: "app", today: HOJE, hora: 12 })); }));
const meses = (d: any) => d.months.map((m: any) => m.key);
/** Tudo o que ela tem anotado, fora o que já estava. */
const anotado = (d: any) => [
  ...d.bills.map((b: any) => [b.month, b.dia, b.conta, b.valor]), ...d.incomes.filter((i: any) => i.id !== 1 && !i.auto).map((i: any) => [i.month, i.descricao, i.ganhoManual]),
  ...d.recurring.filter((r: any) => r.id !== 10).map((r: any) => [r.conta, r.inicio, r.valor]), ...(d.compromissos ?? []).map((c: any) => [c.data, c.titulo]), ...(d.emprestimos ?? []).map((e: any) => [e.pessoa, e.valor]),
  ...d.months.filter((m: any) => m.guardado != null).map((m: any) => [m.key, m.guardado]),
];
/** O mesmo, sem o salário que se repete nos meses que se abrem. */
const semSalario = (d: any) => anotado(d).filter((x) => x[1] !== "Salário");
const FOI = /[Nn]ão entendi o dia\. Foi quando\?/, PARA = /Não entendi o dia\. Para quando\?/, QUANTO = /[Nn]ão entendi o valor\. Quanto foi\?/;
const naoAnotou = async (ler: F["ler"], onde: string) => { const d = await ler(); assert.deepEqual([meses(d), anotado(d)], [MESES, []], onde); };

test("1. o dia que não existe e o ano absurdo: não anota, pergunta, e a resposta completa", async () => {
  const foi: [string, string, unknown[]][] = [
    ["gastei 50 no mercado dia 31/12/2150", "dia 12", ["2026-12", 12, "Mercado", 50]], ["gastei 50 no mercado dia 31/12/9999", "ontem", ["2026-12", 13, "Mercado", 50]],
    ["gastei 50 no mercado dia 31/02", "foi sexta", ["2026-12", 11, "Mercado", 50]], ["gastei 50 no mercado dia 31/11", "Hoje", ["2026-12", 14, "Mercado", 50]],
    ["gastei 50 no mercado dia 30 de fevereiro", "12/11", ["2026-11", 12, "Mercado", 50]], ["mercado 50 dia 32/10", "10", ["2026-10", 10, "Mercado", 50]],
    ["gastei 50 no mercado dia 10/05/1200", "anteontem", ["2026-12", 12, "Mercado", 50]], ["recebi 500 dia 31/11", "dia 10", ["2026-11", "Recebimento", 500]], ["guardei 200 dia 31/02", "ontem", ["2026-12", 200]],
  ];
  for (const [t, resposta, fica] of foi) await comPessoa(async ({ diz, ler }) => {
    const r = await diz(t);
    assert.match(r, FOI, `${t}: ${r}`);
    await naoAnotou(ler, `${t}: ${r}`);
    const x = await diz(resposta), d = await ler();
    assert.deepEqual([anotado(d), meses(d)], [[fica], MESES], `${t} > ${resposta}: ${x}`);
  });
  // o que ainda vem: "Para quando?"
  for (const [t, resposta, fica] of [["vou gastar 200 no mercado dia 31/02", "sexta", ["2026-12", 18, "Mercado", 200]], ["consulta dia 31/02 às 10h", "amanhã", ["2026-12-15", "Consulta"]], ["vou receber 800 do Joao dia 31/02", "dia 20", ["2027-02", "Joao", 800]]] as [string, string, unknown[]][]) await comPessoa(async ({ diz, ler }) => {
    const r = await diz(t);
    assert.match(r, PARA, `${t}: ${r}`);
    await naoAnotou(ler, t);
    await diz(resposta);
    assert.deepEqual(semSalario(await ler()), [fica], `${t} > ${resposta}`);
  });
  // a resposta errada pergunta de novo, e outra conversa não vira resposta
  await comPessoa(async ({ diz, ler }) => {
    await diz("gastei 50 no mercado dia 31/12/9999");
    assert.match(await diz("31/02"), FOI);
    await naoAnotou(ler, "31/02");
    await diz("uber 25");
    assert.deepEqual(anotado(await ler()), [["2026-12", 14, "Uber", 25]]);
  });
  // duas coisas na mensagem: a certa entra, e a pergunta diz de qual é
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("gastei 50 no mercado dia 31/11, uber 20 ontem"), /\*Mercado\*: não entendi o dia\. Foi quando\?/);
    await diz("dia 2");
    assert.deepEqual(anotado(await ler()), [["2026-12", 13, "Uber", 20], ["2026-11", 2, "Mercado", 50]]);
  });
});

test("2. o valor absurdo pergunta, do texto e de quem lê; o grande de verdade entra", async () => {
  for (const [t, volta] of [["gastei 1000000000000000 no mercado", null], ["gastei 1000000000000000 no mercado", { acoes: [acao({ valor: 1e15, descricao: "Mercado" })] }], ["recebi 100.000.001 de presente", null], ["guardei 300000000", null]] as [string, Volta][]) await comPessoa(async ({ diz, ler }) => {
    const r = await diz(t, volta);
    assert.match(r, QUANTO, `${t}: ${r}`);
    await naoAnotou(ler, t);
    await diz("foi 80 reais");
    assert.equal((anotado(await ler())[0] as unknown[]).at(-1), 80, t);
  });
  await comPessoa(async ({ diz, ler }) => { await diz("gastei 99.000.000 no apartamento"); assert.equal(anotado(await ler())[0][3], 99_000_000); });
});

test("3. quem lê devolve data ruim, ou conserta calado a que ela disse errado: pergunta do mesmo jeito", async () => {
  const gasto = (data: string | null) => ({ acoes: [acao({ valor: 50, descricao: "Mercado", data })], resposta: "Anotei o mercado!" });
  for (const [t, data] of [["foi corrido, passei no mercado e deixei 50 lá", "2026-99-99"], ["foi corrido, passei no mercado e deixei 50 lá", "9999-12-31"], ["foi corrido, passei no mercado e deixei 50 lá", "0026-12-10"], ["gastei 50 no mercado dia 31/02", HOJE], ["gastei 50 no mercado dia 31/02", "2026-02-28"], ["gastei 50 no mercado dia 31/12/9999", null]] as [string, string | null][]) await comPessoa(async ({ diz, ler }) => {
    const r = await diz(t, gasto(data)), onde = `${t} / ${data}: ${r}`;
    assert.match(r, FOI, onde);
    assert.doesNotMatch(r, /Anotei/, onde);
    await naoAnotou(ler, onde);
    await diz("ontem");
    assert.deepEqual(anotado(await ler()), [["2026-12", 13, "Mercado", 50]], onde);
  });
  // cada tipo de pedido que abre mês ou grava dia
  for (const a of [{ tipo: "gasto_previsto" }, { tipo: "conta_avulsa" }, { tipo: "conta_fixa" }, { tipo: "ganho_fixo" }, { tipo: "ganho_fixo", parcelas: 3 }, { tipo: "compromisso" }, { tipo: "lembrete" }, { tipo: "recebimento" }, { tipo: "guardar" }, { tipo: "pagar_conta" }, { tipo: "cartao" }] as Record<string, unknown>[])
    for (const data of ["9999-12-31", "2026-99-99"]) await comPessoa(async ({ diz, ler }) => {
      const r = await diz("anota aquilo da escola, deu 50", { acoes: [acao({ valor: 50, descricao: "Escola", data, ...a })] });
      const d = await ler();
      assert.deepEqual([meses(d), (d.compromissos ?? []).length], [MESES, 0], `${a.tipo} ${data}: ${r}`);
      assert.match(r, /entendi o dia/, `${a.tipo} ${data}`);
    });
  // perguntar de um mês absurdo não abre mês nem demora
  for (const tipo of ["maiores_gastos", "comprometido", "ver_agenda", "fechar_mes"]) for (const data of ["9999-12-31", "2026-99-99"]) await comPessoa(async ({ diz, ler }) => { await diz("me mostra aquilo", { acoes: [acao({ tipo, data })] }); await naoAnotou(ler, `${tipo} ${data}`); });
});

test("4. a trava de quem cria o mês: nenhum caminho abre mês fora de 10 anos, e o que já existe continua abrindo", async () => {
  const { ops, datasetOf, MesForaDoAlcance } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const mes = monthKeyOf(todayISO());
  await comPessoa(async ({ ler }) => {
    for (const k of ["2150-01", "2015-01", "9999-12", "0026-12", "2026-99", ""]) {
      const d = await ler(), antes = JSON.stringify(d);
      assert.throws(() => ops.ensureMonth(d, k), MesForaDoAlcance, k);
      assert.throws(() => ops.addBill(d, { month: k, conta: "X", valor: 1 }), MesForaDoAlcance, k);
      assert.throws(() => ops.setGuardado(d, k, 1), MesForaDoAlcance, k);
      assert.deepEqual([ops.moverGanho(d, 1, k), JSON.stringify(d)], [[], antes], k);
    }
    // o extremo cabe, e um backup com um mês muito antigo não puxa os do meio
    const d = await ler();
    ops.ensureMonth(d, addMonths(mes, 120));
    assert.ok(d.months.length <= 125);
    const velho = await ler();
    velho.months.unshift({ key: "0026-12", guardado: null } as never, { key: "2009-03", guardado: null } as never);
    velho.months = velho.months.filter((m: any) => m.key < "2026-10" || m.key === "2026-12");
    ops.ensureMonth(velho, "2009-03");
    ops.ensureMonth(velho, "2026-11");
    assert.deepEqual(meses(velho), ["0026-12", "2009-03", "2026-11", "2026-12"]);
    assert.ok(computeAll(datasetOf(velho), HOJE).months.length >= 2);
  });
  // o financiamento longo é uma conta só, e não um mês por parcela
  await comPessoa(async ({ diz, ler }) => { await diz("financiamento da casa 1200 em 240x de 1200 dia 10"); const d = await ler(); assert.deepEqual([meses(d), d.recurring.at(-1).parcelas], [MESES, 240]); });
  // o ganho em parcelas é um por mês: vai até onde o app abre meses, e a resposta diz quantas ficaram
  await comPessoa(async ({ diz, ler }) => {
    const r = await diz("combinei com o João, ele me passa aquilo por mês", { acoes: [acao({ tipo: "ganho_fixo", valor: 300, descricao: "João", parcelas: 120, dia: 20, data: "2030-01-20" })] }), d = await ler();
    const n = d.incomes.filter((i: any) => i.ganhoManual === 300).length;
    assert.ok(n >= 80 && n < 120 && meses(d).at(-1) <= addMonths(mes, 120), `${n}, até ${meses(d).at(-1)}: ${r}`);
    assert.ok(r.includes(`${n} parcelas`), r.slice(0, 200));
  });
});

/** Uma pessoa com o cartão que fecha dia 15 e vence dia 22. */
const comCartao = (d: any) => { d.settings.cartao = { fechamento: 15, vencimento: 22, limite: null, desde: "2026-10-01" }; };
const nomes = ["Padaria Aurora", "Uber Viagem", "Mercado Bom", "Farmacia Sol", "Posto Azul", "Loja Verde"];

test("5. extrato: o de 2014 responde a verdade, o ano 0026 é 2026, e o que não entra é contado", async () => {
  const { extratoDoCsv } = await import("../src/lib/extratoArquivo");
  const { runText } = await import("../src/lib/commands");
  const chave = process.env.ANTHROPIC_API_KEY;
  // sem a chave: com ela, a leitura do extrato que falha espera uns segundos e tenta de novo
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const arquivo = (csv: string) => runText(csv, { source: "app", today: HOJE, hora: 12, extratoArquivo: { lido: extratoDoCsv(csv, HOJE)!, texto: csv } }).then((r) => r.reply.replace(/\u00a0/g, " "));
    const csv = (linhas: string[]) => ["Data;Descrição;Valor", ...linhas].join("\n");
    await comPessoa(async ({ ler }) => {
      const r = await arquivo(csv(nomes.map((x, i) => `1${i}/03/2014;${x};-${i + 10},90`)));
      assert.match(r, /Em \*março\* de 2014: entraram \*R\$ 0,00\* e saíram \*R\$ 80,40\*/);
      assert.doesNotMatch(r, /Não achei|Deixei de fora/);
      await naoAnotou(ler, r);
    });
    await comPessoa(async ({ ler }) => {
      const r = await arquivo(csv(nomes.map((x, i) => `0${i + 1}/12/${["2026", "0026", "1926", "2026", "9999", "2026"][i]};${x};-${i + 10},90`)));
      assert.match(r, /Deixei de fora 2 linhas, que somam \*R\$ 27,80\*/, r);
      assert.deepEqual([anotado(await ler()).map((x: any) => x[3]), meses(await ler())], [[10.9, 11.9, 13.9, 15.9], MESES], r);
    });
    // nenhuma linha serve: diz isso, e não que o arquivo está vazio
    await comPessoa(async ({ ler }) => {
      const r = (await runText(["Extrato Banco Azul", ...nomes.map((x, i) => `1${i}/12/9999 COMPRA ${x} -10,00`), "16/12/9999 SALDO DO DIA 100,00"].join("\n"), { source: "app", today: HOJE, hora: 12 })).reply.replace(/\u00a0/g, " ");
      assert.match(r, /Deixei de fora 6 linhas, que somam \*R\$ 60,00\*/, r);
      assert.doesNotMatch(r, /Não achei/);
      await naoAnotou(ler, r);
    });
    // o colado na conversa
    await comPessoa(async ({ diz, ler }) => {
      const r = await diz(["10/12/0026 Padaria Aurora -14,90", "31/12/9999 Loja Futura -30,00", "2026-99-99 Loja Torta -20,00", "11/12/2026 Uber -23,00", "12/12/2026 Mercado Bom -87,40", "13/12/2026 Loja Rica -999.999.999.999,00"].join("\n")), d = await ler();
      assert.deepEqual([d.bills.map((b: any) => [b.month, b.dia, b.valor]), meses(d)], [[["2026-12", 10, 14.9], ["2026-12", 11, 23], ["2026-12", 12, 87.4]], MESES], r);
      assert.match(r, /Deixei de fora 3 linhas/, r);
    });
  } finally { process.env.ANTHROPIC_API_KEY = chave; }
});

test("6. fatura: a compra com a data errada fica, no começo da fatura, e nenhum real some", async () => {
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const { aplicarFaturas } = await import("../src/lib/faturaLida");
  // o arquivo do banco (as compras de antes: Uber 20 e Livraria 60)
  for (const [linha, total] of [["2014-03-10,Loja Velha,30.00", "110,00"], ["1900-01-01,IOF,3.50", "83,50"], ["0001-01-01,Anuidade,12.00", "92,00"], ["2026-13-10,Torto,5.00", "85,00"], ["2062-12-10,Trocado,7.00", "87,00"], ["9999-12-10,Longe,7.00", "87,00"], ["2019-12-09,Antiga,7.00", "87,00"]]) await comPessoa(async ({ ler, muda }) => {
    await muda(comCartao);
    const r = (await importarFaturaArquivo(`date,title,amount\n2026-12-10,Uber,20.00\n2026-12-08,Livraria,60.00\n${linha}`, { source: "app", rotulo: "f" })).replace(/\u00a0/g, " "), d = await ler();
    assert.match(r, new RegExp(`\\*dezembro\\*: \\*R\\$ ${total}\\*`), `${linha}: ${r}`);
    assert.deepEqual([d.bills.length, d.bills.every((b: any) => b.month === "2026-12"), meses(d)], [3, true, MESES], linha);
  });
  // a fatura toda de 2014 é antiga, e não a de agora: nem em arquivo, nem lida do PDF, com o vencimento ou sem ele
  for (const de of ["csv", "2014-03-20", ""]) await comPessoa(async ({ ler, muda }) => {
    await muda(comCartao);
    const linhas = [{ tipo: "compra", data: "2014-03-08", descricao: "Livraria", valor: 60 }, { tipo: "compra", data: "2014-03-10", descricao: "Uber", valor: 20 }];
    let r = "";
    if (de === "csv") r = await importarFaturaArquivo("date,title,amount\n2014-03-10,Uber,20.00\n2014-03-08,Livraria,60.00", { source: "app", rotulo: "f" });
    else await muda((d) => { r = aplicarFaturas(d, [{ banco: "Nubank", ...(de ? { vencimento: de } : {}), linhas } as never], { source: "app", hoje: HOJE }).reply; });
    assert.match(r.replace(/\u00a0/g, " "), /Li a fatura de \*março\*.*R\$ 80,00\)\. Ela é de antes de você começar aqui/, de);
    await naoAnotou(ler, r);
  });
  // a lida do PDF, com o vencimento e as datas impossíveis
  for (const vencimento of ["2150-12-31", "9999-12-31", "0001-01-10", "2026-12-20"]) await comPessoa(async ({ ler, muda }) => {
    await muda((d) => { comCartao(d); aplicarFaturas(d, [{ banco: "Nubank", vencimento, linhas: [{ tipo: "compra", data: "9999-11-20", descricao: "Loja", valor: 40 }, { tipo: "compra", data: "2026-11-28", descricao: "Livraria", valor: 60 }] } as never], { source: "app", hoje: HOJE }); });
    const d = await ler();
    assert.ok(d.months.length <= 4, `${vencimento}: ${d.months.length} meses`);
    if (vencimento === "2026-12-20") assert.deepEqual(d.bills.map((b: any) => b.valor).sort(), [40, 60]);
  });
});

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
/** As ações das telas, sem o servidor do Next. */
async function telas() {
  const pedir = createRequire(__filename);
  Object.defineProperty(pedir("next/cache"), "revalidatePath", { value: () => {}, configurable: true });
  Object.defineProperty(pedir("next/headers"), "cookies", { value: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }), configurable: true });
  return import("../src/app/actions");
}

test("7. as telas: o ano errado não entra, o valor absurdo não apaga o que havia, e o que é para daqui a 11 anos salva", async () => {
  const a = await telas();
  for (const data of ["2150-12-31", "9999-12-31", "0026-12-10"]) await comPessoa(async ({ ler }) => {
    await a.addBillAction(form({ conta: "Mercado", valor: "50", data }));
    await a.addBillAction(form({ conta: "Mercado", valor: "50", month: data.slice(0, 7), dia: "3" }));
    await a.moverGanhoAction(form({ id: "1", para: data.slice(0, 7) }));
    await naoAnotou(ler, data);
  });
  await comPessoa(async ({ ler, muda }) => {
    await muda((d) => { d.months[2].guardado = 500; d.incomes[0].valorSistema = 100; });
    const demais = "300000000";
    await a.addBillAction(form({ conta: "Mercado", valor: demais, data: "2026-12-10" }));
    await a.saveGuardadoAction(form({ month: "2026-12", guardado: demais }));
    await a.saveIncomeAction(form({ id: "1", descricao: "Salário", tipo: "Fixo", valorSistema: "100", ganhoManual: demais }));
    const d = await ler();
    assert.deepEqual([d.bills.length, d.months[2].guardado, d.incomes[0].ganhoManual, d.incomes[0].valorSistema], [0, 500, 2800, 100]);
    // vazio continua limpando, e o normal continua entrando
    await a.saveGuardadoAction(form({ month: "2026-12", guardado: "" }));
    await a.addBillAction(form({ conta: "Mercado", valor: "50", data: "2026-12-10" }));
    await a.saveRecurringAction(form({ conta: "Casa", valor: "1200", inicio: "2012-03", parcelas: "360" }));
    await a.saveMetaAction(form({ nome: "Aposentadoria", alvo: "500000", prazo: "2050-01" }));
    await a.addCompromissoAction(form({ titulo: "Passaporte", data: "2038-01-10" }));
    await a.addEmprestimoAction(form({ pessoa: "Ana", valor: "50", vence: "2038-01-10" }));
    const x = await ler();
    assert.deepEqual([anotado(x), x.emprestimos![0].vence, x.metas.length, meses(x)], [[["2026-12", 10, "Mercado", 50], ["Casa", "2012-03-01", 1200], ["2038-01-10", "Passaporte"], ["Ana", 50]], "2038-01-10", 1, MESES]);
  });
});

test("8. a data que é de outra coisa não trava o pedido (com quem lê, e sem ninguém)", async () => {
  // [a frase, o que quem lê devolveu, o que fica]
  const casos: [string, Record<string, unknown>, unknown[]][] = [
    ["meu filho faz aniversário dia 12/08/2010, me lembra todo ano", { tipo: "lembrete", descricao: "Aniversário do meu filho", data: "2027-08-12" }, ["2027-08-12", "Aniversário do meu filho"]],
    ["financiamento da casa 1200 por mês até 10/05/2045", { tipo: "conta_fixa", valor: 1200, descricao: "Financiamento da casa", dia: 10 }, ["Financiamento da casa", "2026-12-01", 1200]],
    ["seguro de vida 90 por mês, contrato de 12/08/2013", { tipo: "conta_fixa", valor: 90, descricao: "Seguro de vida", dia: 12 }, ["Seguro de vida", "2026-12-01", 90]],
    ["gastei 200 no presente do meu filho, ele nasceu dia 12/08/2010", { valor: 200, descricao: "Presente do meu filho", data: HOJE }, ["2026-12", 14, "Presente do meu filho", 200]],
    ["paguei 300 da consulta da minha filha, ela nasceu em 05/06/2012", { valor: 300, descricao: "Consulta da filha", data: HOJE }, ["2026-12", 14, "Consulta da filha", 300]],
    ["a consulta do João dia 20 custou 200 e ele nasceu em 12/08/2010", { valor: 200, descricao: "Consulta do João", data: "2026-11-20" }, ["2026-11", 20, "Consulta do João", 200]],
    ["comprei 500 de tesouro direto que vence em 15/05/2045", { tipo: "guardar", valor: 500, descricao: "Tesouro direto" }, ["2026-12", 500]],
    ["recebi 300 do INSS, benefício desde 12/08/2013", { tipo: "recebimento", valor: 300, descricao: "INSS" }, ["2026-12", "INSS", 300]],
    // o dia não existe, mas é de outra coisa, ou o certo também está na frase
    ["paguei a parcela 30/02 do boleto do curso, 200", { valor: 200, descricao: "Curso", data: HOJE }, ["2026-12", 14, "Curso", 200]],
    ["gastei 90 no conserto da luz que venceu dia 31/11", { valor: 90, descricao: "Conserto", data: HOJE }, ["2026-12", 14, "Conserto", 90]],
    ["recebi 800 do aluguel de março e abril, dia 31 de abril foi o combinado mas caiu hoje", { tipo: "recebimento", valor: 800, descricao: "Aluguel" }, ["2026-12", "Aluguel", 800]],
    ["não era 31/02 o mercado de 50, era 28/11", { valor: 50, descricao: "Mercado", data: "2026-11-28" }, ["2026-11", 28, "Mercado", 50]],
  ];
  for (const [t, a, fica] of casos) await comPessoa(async ({ diz, ler }) => { const r = await diz(t, { acoes: [acao(a)] }), d = await ler(); assert.doesNotMatch(r, /entendi o dia/, t); assert.deepEqual([anotado(d), meses(d)], [[fica], MESES], `${t}: ${r}`); });
  // a reserva: o que o app lê sozinho
  for (const [t, fica] of [["me lembra do aniversário do meu filho dia 12/08/2010 todo ano", "Aniversário do meu filho"], ["financiamento do carro 900 por mes ate 10/05/2045", "Financiamento do carro"], ["seguro de vida 90 todo mês, contrato de 12/08/2013", 90]] as [string, unknown][]) await comPessoa(async ({ diz, ler }) => {
    const r = await diz(t), x = anotado(await ler());
    assert.ok(x.length === 1 && (x[0] as unknown[]).includes(fica), `${t}: ${r} ${JSON.stringify(x)}`);
  });
});

test("9. a mesma pergunta só sai duas vezes: na segunda resposta que não serve, desiste com clareza", async () => {
  for (const [t, ruim, pergunta, fim] of [
    ["gastei 50 no mercado dia 31/02", "31/02", FOI, "Então não anotei. Mande de novo com o dia, por exemplo: *mercado 50 dia 12*."],
    ["gastei 50 no mercado dia 31/12/9999", "31/12/9999", FOI, "Então não anotei. Mande de novo com o dia, por exemplo: *mercado 50 dia 12*."],
    // (o dia existe, e quem barra é o mês que o app não abre)
    ["vou gastar 200 no mercado dia 10/05/2090", "10/05/2090", PARA, "Então não anotei. Mande de novo com o dia, por exemplo: *mercado 200 dia 12*."],
    ["consulta dia 31/02 às 10h", "30/02", PARA, "Então não anotei. Mande de novo com o dia, por exemplo: *consulta dia 12*."],
    ["gastei 1000000000000000 no mercado", "1000000000000000", QUANTO, "Então não anotei. Mande de novo com o valor, por exemplo: *mercado 50*."],
  ] as [string, string, RegExp, string][]) await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz(t), pergunta, t);
    assert.match(await diz(ruim), pergunta, t);
    assert.equal(await diz(ruim), fim, t);
    assert.equal((await ler()).esperando, undefined, t);
    await naoAnotou(ler, t);
  });
  // "deixa" fecha a pergunta; a resposta boa na segunda vez ainda vale; dia e valor errados juntos: um de cada vez
  await comPessoa(async ({ diz, ler }) => { await diz("gastei 50 no mercado dia 31/02"); assert.equal(await diz("deixa pra lá"), "Tudo bem, não anotei."); await diz("ontem"); await naoAnotou(ler, "deixa"); });
  await comPessoa(async ({ diz, ler }) => { await diz("gastei 1000000000000000 no mercado dia 31/02"); assert.match(await diz("ontem"), QUANTO); await diz("80"); assert.deepEqual(anotado(await ler()), [["2026-12", 13, "Mercado", 80]]); });
});

test("10. as datas normais, de 2020 a 2032, continuam iguais", () => {
  for (let hoje = "2024-01-15"; hoje < "2029-01-01"; hoje = addDays(hoje, 97)) for (let dia = addDays(hoje, -1400); dia < addDays(hoje, 1400); dia = addDays(dia, 23)) {
    const [y, m, d] = dia.split("-").map(Number);
    assert.equal(diaImpossivel(`gastei 50 no mercado dia ${d}/${m}/${y}`, hoje), null);
    const i = parseMessage(`gastei 50 no mercado dia ${d}/${m}/${y}`, hoje)[0] as any;
    assert.deepEqual([i.data, i.valor, i.descricao], [dia, 50, "Mercado"], `${dia} em ${hoje}`);
  }
  // o que tem número e não é dia, a data que existe em qualquer ano, e o dia que é de outra coisa
  for (const f of ["uber 20 parcela 3/24", "gastei por dia 50 no almoco", "dia 100", "todo dia 40 de pao", "gastei 50 dia 29/02/2024", "vence dia 31", "uber 20 dia 31/12", "paguei 50 de marco", "nasceu dia 12/08/2010", "ate 10/05/2045", "a luz que venceu dia 31/11", "parcela 30/02", "contrato 31/02/4567", "mercado 50 dia 45", "bom dia 45 mercado", "bom dia 5/18 tv 100", "ao meio-dia 38"]) assert.equal(diaImpossivel(f, HOJE), null, f);
  // o 29/02 sem o ano: o que já foi precisa ser de um ano que o tem; o que ainda vem ou se repete sempre existe
  assert.deepEqual([diaImpossivel("dia 29/02", "2027-12-10"), diaImpossivel("dia 29/02", "2028-03-10"), diaImpossivel("dia 29/02", HOJE, true), diaImpossivel("dia 30/02", HOJE, true)], ["2027-02-29", null, null, "2026-02-30"]);
  assert.deepEqual(["1900-01-01", "2100-12-31", "2028-02-29", "2026-02-29", "1899-12-31", "2101-01-01", "2026-12-00", "2026-13"].map(diaExiste), [true, true, true, false, false, false, false, false]);
});

const csvFatura = (...linhas: string[]) => ["date,title,amount", ...linhas].join("\n");
const limpo = (t: string) => t.replace(/\u00a0/g, " ");

test("11. fatura: o pagamento com o ano errado é da fatura anterior, e a de agora continua a pagar", async () => {
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const { aplicarFaturas, receberFaturaCsv } = await import("../src/lib/faturaLida");
  const compras: [string, string, number][] = [["2026-11-29", "Padaria", 10], ["2026-12-02", "Mercado", 200], ["2026-12-05", "Posto", 150], ["2026-12-12", "Uber", 40]];
  const aPagar = (d: any, onde: string) => assert.deepEqual([d.bills.map((b: any) => b.valor), d.faturasParciais ?? {}, d.faturasPagas ?? {}], [[10, 200, 150, 40], {}, {}], onde);
  for (const pago of ["2026-11-22", "2025-11-22", "2014-11-22", "2027-11-22", "9999-11-22", "2026-13-22"]) {
    const csv = csvFatura(...compras.map((c) => c.join(",")), `${pago},Pagamento recebido,-400.00`);
    await comPessoa(async ({ ler, muda }) => {
      await muda(comCartao);
      const r = limpo(await importarFaturaArquivo(csv, { source: "app", rotulo: "f" }));
      assert.match(r, /Os pagamentos até 22\/11 \(R\$ 400,00\) foram da fatura de novembro/, `${pago}: ${r}`);
      assert.doesNotMatch(r, /adiantou/, pago);
      aPagar(await ler(), `csv ${pago}`);
    });
    // quem ainda não tem cartão (o vencimento sai do nome do arquivo)
    await comPessoa(async ({ ler }) => { await receberFaturaCsv(csv, { source: "app", hoje: HOJE, rotulo: "f", nome: "Nubank_2026-12-22.csv" }); aPagar(await ler(), `sem cartão ${pago}`); });
    // a lida do PDF, sem o total impresso
    for (const cartao of [true, false]) await comPessoa(async ({ ler, muda }) => {
      const linhas = [...compras.map(([data, descricao, valor]) => ({ tipo: "compra", data, descricao, valor })), { tipo: "pagamento", data: pago, descricao: "Pagamento recebido", valor: 400 }];
      await muda((d) => { if (cartao) comCartao(d); aplicarFaturas(d, [{ banco: "Nubank", vencimento: "2026-12-22", linhas } as never], { source: "app", hoje: HOJE }); });
      aPagar(await ler(), `pdf ${pago}`);
    });
  }
  // o de verdade continua adiantando
  await comPessoa(async ({ ler, muda }) => {
    await muda(comCartao);
    assert.match(limpo(await importarFaturaArquivo(csvFatura(...compras.map((c) => c.join(",")), "2026-12-10,Pagamento recebido,-100.00"), { source: "app", rotulo: "f" })), /adiantou \*R\$ 100,00\*/);
    assert.deepEqual((await ler()).faturasParciais, { "2026-12": 100 });
  });
});

test("12. o 29/02 que se repete todo ano existe: cria, e o 31/02 continua perguntando", async () => {
  const lembrete = (data: string) => ({ acoes: [acao({ tipo: "lembrete", descricao: "Aniversário do João", data })] });
  for (const [t, volta, dia] of [
    ["me lembra do aniversário do João todo ano dia 29/02", null, "2027-02-28"],
    ["me lembra todo ano dia 29 de fevereiro do aniversário do João", null, "2027-02-28"],
    ["me lembra do aniversário do João dia 29/02", null, "2027-02-28"],
    ["me lembra do aniversário do João todo ano dia 29/02", lembrete("2027-02-28"), "2027-02-28"],
    ["me lembra do aniversário do João todo ano dia 29/02", lembrete("2028-02-29"), "2028-02-29"],
  ] as [string, Volta, string][]) await comPessoa(async ({ diz, ler }) => { const r = await diz(t, volta); assert.deepEqual(anotado(await ler()), [[dia, "Aniversário do João"]], `${t}: ${r}`); });
  await comPessoa(async ({ diz, ler }) => { assert.match(await diz("me lembra do aniversário do João todo ano dia 31/02"), PARA); await naoAnotou(ler, "31/02"); });
  // respondeu "30/11" no lugar do 31/11: a repetição, e o que o app diz, também passam a ser no dia 30
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("me lembra do aniversário do João todo ano dia 31/11"), PARA);
    assert.match(await diz("30/11"), /todo ano, 30\/11/);
    assert.deepEqual((await ler()).compromissos.map((c: any) => [c.data, c.repete]), [["2027-11-30", { a: "ano", mes: 11, dia: 30 }]]);
  });
  // o que já foi num ano sem 29/02 continua perguntando
  await comPessoa(async ({ diz, ler }) => { assert.match(await diz("gastei 50 no mercado dia 29/02", { acoes: [acao({ valor: 50, descricao: "Mercado", data: "2026-02-28" })] }), FOI); await naoAnotou(ler, "29/02"); });
});

test("13. fatura: a linha solta que ainda não chegou não escolhe o mês, e a última compra que já passou sempre escolhe", async () => {
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const { aplicarFaturas } = await import("../src/lib/faturaLida");
  const cartao = (d: any) => { d.settings.cartao = { fechamento: 10, vencimento: 20, limite: null, desde: "2026-10-01" }; };
  const fica = [["2026-09", 16, "Padaria", 10], ["2026-09", 25, "Mercado", 200]];
  for (const solta of ["2027-10-05", "2027-03-05", "2062-10-05"]) for (const pdf of [false, true]) await comPessoa(async ({ ler, muda }) => {
    await muda(cartao);
    if (pdf) await muda((d) => { aplicarFaturas(d, [{ banco: "Nubank", linhas: [["2026-09-16", "Padaria", 10], ["2026-09-25", "Mercado", 200], [solta, "Loja", 30]].map(([data, descricao, valor]) => ({ tipo: "compra", data, descricao, valor })) } as never], { source: "app", hoje: HOJE }); });
    else assert.match(await importarFaturaArquivo(csvFatura("2026-09-16,Padaria,10.00", "2026-09-25,Mercado,200.00", `${solta},Loja,30.00`), { source: "app", rotulo: "f" }), /Fatura do cartão de \*outubro\*/);
    const d = await ler(), postas = d.bills.map((b: any) => [b.month, b.dia, b.conta, b.valor]);
    assert.deepEqual([postas.filter((x: any) => x[2] !== "Loja"), postas.find((x: any) => x[2] === "Loja")?.[3]], [fica, 30], `${solta} ${pdf ? "pdf" : "csv"}`);
    assert.ok(!d.months.some((m: any) => m.key > "2026-12"), solta);
  });
  // as parcelas de quase um ano atrás, na data da compra: a fatura é a da compra de outubro, por mais parcelas que tenha
  for (const velhas of [["2025-11-20,Loja - Parcela 11/12,100.00"], ["2025-10-20,TV - Parcela 12/12,100.00", "2025-11-18,Sofa - Parcela 11/12,80.00", "2025-06-20,Cama - Parcela 16/18,90.00"]]) await comPessoa(async ({ ler, muda }) => {
    await muda(comCartao);
    assert.match(await importarFaturaArquivo(csvFatura(...velhas, "2026-10-05,Mercado,50.00"), { source: "app", rotulo: "f" }), /Fatura do cartão de \*outubro\*/);
    const d = await ler();
    assert.deepEqual([...new Set(d.bills.map((b: any) => b.faturaDoBanco))], ["2026-10"]);
    assert.deepEqual(d.bills.map((b: any) => `${b.month}-${b.dia}`).sort(), [...velhas, "2026-10-05"].map((x) => x.slice(0, 10).replace(/-0?(\d+)$/, "-$1")).sort());
  });
});

test("14. o número absurdo na meta e no cartão não apaga o que havia", async () => {
  const a = await telas();
  await comPessoa(async ({ ler, muda }) => {
    await muda((d) => { comCartao(d); d.settings.cartao.limite = 3000; d.metas = [{ id: 7, nome: "Viagem", alvo: 5000, prazo: "2027-12", atual: 1200 }]; });
    const meta = (o: Record<string, string>) => a.saveMetaAction(form({ id: "7", nome: "Viagem", alvo: "5000", prazo: "2027-12", atual: "1200", ...o }));
    for (const o of [{ atual: "999999999999" }, { alvo: "999999999999" }] as Record<string, string>[]) await meta(o);
    assert.deepEqual([(await ler()).metas[0].atual, (await ler()).metas[0].alvo], [1200, 5000]);
    // o vazio continua zerando, e o normal continua entrando
    await meta({ atual: "1300" }); assert.equal((await ler()).metas[0].atual, 1300);
    await meta({ atual: "" }); assert.equal((await ler()).metas[0].atual, 0);
    await a.salvarCartaoAction(form({ id: "principal", nome: "Cartão", fechamento: "15", vencimento: "22", limite: "999999999999" }));
    assert.equal((await ler()).settings.cartao.limite, 3000);
    await a.salvarCartaoAction(form({ id: "principal", nome: "Cartão", fechamento: "15", vencimento: "22", limite: "4000" }));
    assert.equal((await ler()).settings.cartao.limite, 4000);
  });
});

test("15. a fatura em que nenhuma data serve entra na de agora, e a resposta conta que as datas vieram erradas", async () => {
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const { aplicarFaturas, receberFaturaCsv } = await import("../src/lib/faturaLida");
  const AVISO = /As datas desse arquivo vieram erradas/;
  const csv = (y: string) => csvFatura(`${y}-03-10,Uber,20.00`, `${y}-03-08,Livraria,60.00`);
  const lida = (y: string, vencimento?: string) => [{ banco: "Nubank", ...(vencimento ? { vencimento } : {}), linhas: [{ tipo: "compra", data: y ? `${y}-03-10` : "", descricao: "Uber", valor: 20 }] }] as never;
  for (const y of ["2062", "9999"]) await comPessoa(async ({ ler, muda }) => {
    await muda(comCartao);
    const r = limpo(await importarFaturaArquivo(csv(y), { source: "app", rotulo: "f" })), d = await ler();
    assert.match(r, /R\$ 80,00/); assert.match(r, AVISO, y);
    assert.ok(d.bills.length === 2 && d.months.length <= 4, y);
  });
  await comPessoa(async () => { assert.match((await receberFaturaCsv(csv("2062"), { source: "app", hoje: HOJE, rotulo: "f" })).reply, AVISO); });
  // a lida do PDF; e quem não tem nada errado (ou só não tem a data) não ouve isso
  for (const [y, venc, avisa] of [["2062", "", true], ["2062", "2062-03-22", true], ["2026", "", false], ["", "", false], ["2062", "2026-12-22", false]] as const) await comPessoa(async ({ muda }) => {
    await muda((d) => { comCartao(d); assert.equal(AVISO.test(aplicarFaturas(d, lida(y, venc), { source: "app", hoje: HOJE }).reply), avisa, `${y} ${venc}`); });
  });
  await comPessoa(async ({ muda }) => { await muda(comCartao); assert.doesNotMatch(await importarFaturaArquivo(csvFatura("2026-12-10,Uber,20.00", "2062-12-08,Livraria,60.00"), { source: "app", rotulo: "f" }), AVISO); });
});

test("16. a fatura paga depois de vencer: a data é a que veio, a fatura sai como paga, e a de antes continua a pagar", async () => {
  const { aplicarFaturas } = await import("../src/lib/faturaLida");
  const lida = (vencimento: string, data: string, valor: number, pago?: string) => [{ banco: "Nubank", vencimento, linhas: [{ tipo: "compra", data, descricao: "Loja", valor }, ...(pago ? [{ tipo: "pagamento", data: pago, descricao: "Pagamento recebido", valor }] : [])] }] as never;
  // a de novembro vence no domingo 22/11, e foi paga na segunda
  for (const [cartao, outubro] of [[true, false], [false, false], [true, true]]) await comPessoa(async ({ ler, muda }) => {
    let r = "";
    await muda((d) => { if (cartao) comCartao(d); if (outubro) aplicarFaturas(d, lida("2026-10-22", "2026-09-20", 250), { source: "app", hoje: HOJE }); r = aplicarFaturas(d, lida("2026-11-22", "2026-10-20", 300, "2026-11-23"), { source: "app", hoje: HOJE }).reply; });
    const d = await ler();
    assert.match(r, /Achei o pagamento dela: já está como paga/);
    assert.deepEqual([Object.keys(d.faturasPagas), d.pagamentosFatura.map((p: any) => p.data)], [["2026-11"], ["2026-11-23"]]);
  });
});

test("17. sorteio de faturas normais: nenhuma data é mexida, com parcelas antigas de 0 a 80%, de 0 a 4 meses atrás", async () => {
  const { linhasDaFaturaCsv } = await import("../src/lib/faturaArquivo");
  const { aplicarFaturas } = await import("../src/lib/faturaLida");
  const { mesDaFatura, listaCartoes } = await import("../src/lib/finance");
  let s = 27;
  const n = (a: number, b: number) => { s = (s * 1103515245 + 12345) % 2147483648; return a + Math.floor((s / 2147483648) * (b - a + 1)); };
  await comPessoa(async ({ ler }) => {
    const zero = await ler();
    for (let i = 0; i < 200; i++) {
      const atras = n(0, 4), fim = addDays(HOJE, -30 * atras - n(0, 5)), antigas = n(0, 8) / 10, q = n(1, 12);
      const compras = Array.from({ length: q }, (_, k) => (k && n(0, 9) / 10 < antigas ? { data: addDays(fim, -30 * n(1, 23) - n(0, 9)), parcela: 2, parcelas: 24 } : { data: k ? addDays(fim, -n(0, 25)) : fim })).map((x, k) => ({ tipo: "compra", descricao: `Loja ${k}`, valor: 10 + k, ...x }));
      // o pagamento, de 40 dias antes da última compra até 25 depois (nunca do futuro)
      const pago = [addDays(fim, n(-40, 25)), HOJE].sort()[0], linhas = [...compras, { tipo: "pagamento", descricao: "Pagamento recebido", valor: 77, data: pago }];
      const csv = csvFatura(...linhas.map((l) => `${l.data},${l.descricao},${l.tipo === "compra" ? l.valor : -l.valor}`));
      assert.deepEqual(linhasDaFaturaCsv(csv)!.map((l) => l.data), linhas.map((l) => l.data), csv);
      const d = structuredClone(zero); d.settings.cartao = { fechamento: n(1, 28), vencimento: n(1, 28), limite: null, desde: "2026-06-01" }; d.settings.comecoEm = "2026-06-01T12:00:00Z";
      const mes = mesDaFatura(fim, listaCartoes(d.settings)[0]), r = aplicarFaturas(d, [{ banco: "Nubank", linhas }] as never, { source: "app", hoje: HOJE });
      assert.deepEqual([[...new Set(d.bills.map((b: any) => b.faturaDoBanco))], d.pagamentosFatura.map((p: any) => p.data)], [[mes], [pago]], `${csv}\n${r.reply}`);
    }
  });
});

test("18. a fatura inteira de um dos próximos meses é a daquele mês, sem aviso; a de 2062 continua com o aviso", async () => {
  const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
  const { aplicarFaturas } = await import("../src/lib/faturaLida");
  // [as compras, a fatura, o mês dela, o aviso]: de 2 e de 5 meses à frente, com e sem parcela, e com a parcela no dia da compra
  const casos: [[string, string, number][], string, string, boolean][] = [
    [[["2027-01-18", "TV - Parcela 5/10", 100], ["2027-02-05", "Sofa - Parcela 4/12", 80]], "2027-02", "fevereiro", false],
    [[["2027-01-18", "Streaming", 100], ["2027-02-05", "Academia", 80]], "2027-02", "fevereiro", false],
    [[["2026-03-10", "TV - Parcela 11/12", 100], ["2027-02-05", "Academia", 80]], "2027-02", "fevereiro", false],
    [[["2027-04-20", "TV - Parcela 8/10", 100], ["2027-05-06", "Sofa - Parcela 7/12", 80]], "2027-05", "maio", false],
    // uma compra chega em até 31 dias e a outra não, na mesma fatura
    [[["2027-01-12", "Streaming", 100], ["2027-02-03", "Academia", 80]], "2027-02", "fevereiro", false],
    [[["2062-01-18", "Streaming", 100], ["2062-02-05", "Academia", 80]], "2026-12", "dezembro", true],
  ];
  for (const [compras, chave, mes, aviso] of casos) for (const pdf of [false, true]) await comPessoa(async ({ ler, muda }) => {
    const fecha = chave === "2027-02" && compras[0][0] === "2027-01-12" ? 5 : 15, pago = `${chave.slice(0, 5)}01-20`;
    await muda((d) => { comCartao(d); d.settings.cartao.fechamento = fecha; });
    let r = "";
    if (pdf) await muda((d) => { r = aplicarFaturas(d, [{ banco: "Nubank", linhas: [...compras.map(([data, descricao, valor]) => ({ tipo: "compra", data, descricao, valor })), { tipo: "pagamento", data: aviso ? "" : pago, descricao: "Pagamento recebido", valor: 50 }] } as never], { source: "app", hoje: HOJE }).reply; });
    else r = await importarFaturaArquivo(csvFatura(...compras.map((c) => c.join(","))), { source: "app", rotulo: "f" });
    const d = await ler(), onde = `${compras[0]} ${pdf ? "pdf" : "csv"}: ${r}`;
    assert.match(limpo(r), new RegExp(`atura (?:do cartão )?de \\*${mes}\\*.*R\\$ 180,00`), onde);
    assert.equal(/As datas desse arquivo vieram erradas/.test(r), aviso, onde);
    assert.deepEqual([...new Set(d.bills.map((b: any) => b.faturaDoBanco))], [chave], onde);
    if (aviso) return;
    // o que está datado no mês da fatura, e o pagamento, ficam no dia que veio
    for (const [data, conta] of compras) if (data > HOJE) assert.ok(d.bills.some((b: any) => `${b.month}-${String(b.dia).padStart(2, "0")}` === data && b.conta === conta), onde);
    if (pdf) assert.deepEqual(d.pagamentosFatura.map((p: any) => p.data), [pago], onde);
  });
});

test("19. \"dia 45\" sem barra nem mês e \"5/18\" (parcela) não perguntam o dia: ficam como sempre foram", async () => {
  const hoje = (l: [string, number][]) => l.map(([descricao, valor]) => acao({ descricao, valor, data: HOJE })), dia14 = (...l: [string, number][]) => l.map(([c, v]) => ["2026-12", 14, c, v]);
  // [a mensagem, o que quem lê devolveu (null: a leitura do próprio app), o que fica]: o mesmo de antes da trava, frase por frase
  const casos: [string, [string, number][] | null, unknown[]][] = [
    ["bom dia 45 mercado", null, dia14(["Mercado", 45])], ["oi bom dia 45 mercado", null, dia14(["Mercado", 45])], ["bom dia 50 uber", null, dia14(["Uber", 50])], ["bom dia 99 gasolina", null, dia14(["Gasolina", 99])],
    ["mercado 50 dia 45", null, dia14(["Mercado", 50])], ["mercado 50 dia 10/13", null, [["2026-12", 10, "Mercado", 50]]], ["bom dia 5/18 tv 100", null, dia14(["Tv", 100])], ["tv 100 5/18", null, dia14(["Tv", 100])], ["bom dia 5/10 tv 100", null, [["2026-10", 5, "Tv", 100]]],
    ["bom-dia 45 mercado", null, []], ["almoço meio-dia 38", null, []],
    ["bom dia 45 mercado", [["Mercado", 45]], dia14(["Mercado", 45])], ["bom dia 5/18 tv 100", [["Tv", 100]], dia14(["Tv", 100])], ["almocei ao meio-dia 38 e uber 12", [["Almoço", 38], ["Uber", 12]], dia14(["Uber", 12])],
    ["gastei 50 no mercado dia 45 e 20 no uber", [["Mercado", 50], ["Uber", 20]], dia14(["Mercado", 50], ["Uber", 20])],
  ];
  for (const [t, volta, fica] of casos) await comPessoa(async ({ diz, ler }) => {
    const r = await diz(t, volta && { acoes: hoje(volta) });
    assert.doesNotMatch(r, /entendi o dia/, `${t}: ${r}`);
    assert.deepEqual(anotado(await ler()), fica, `${t}: ${r}`);
  });
  // como resposta de "Foi quando?" é um dia, e não existe: pergunta de novo em vez de pôr hoje
  for (const x of ["45", "dia 45", "0", "10/13", "dia 5/18", "32/10"]) await comPessoa(async ({ diz, ler }) => {
    await diz("gastei 50 no mercado dia 31/02");
    assert.match(await diz(x), FOI, x);
    await naoAnotou(ler, x);
    await diz("ontem");
    assert.deepEqual(anotado(await ler()), [["2026-12", 13, "Mercado", 50]], x);
  });
});

test("20. anotou outra coisa com \"Foi quando?\" no ar: a pergunta acaba, e nada entra duas vezes", async () => {
  const gasto = (descricao: string, valor: number, data: string) => ({ acoes: [acao({ descricao, valor, data })] });
  const dois = "gastei 50 no mercado dia 31/11, 30 na farmacia dia 31/11";
  const casos: [string, [string, Volta?][], unknown[]][] = [
    [dois, [["mercado 50 ontem"], ["dia 12"]], [["2026-12", 13, "Mercado", 50]]],
    [dois, [["farmacia 30"], ["hoje"]], [["2026-12", 14, "Farmacia", 30]]],
    [dois, [["mercado 50 ontem"], ["farmacia 30 dia 12"], ["dia 12"]], [["2026-12", 13, "Mercado", 50], ["2026-12", 12, "Farmacia", 30]]],
    ["gastei 50 no mercado dia 31/11, 50 na farmacia dia 31/11", [["mercado 50 ontem"], ["hoje"]], [["2026-12", 13, "Mercado", 50]]],
    [dois, [["mercado foi dia 12", gasto("Mercado", 50, "2026-12-12")], ["farmacia foi dia 13", gasto("Farmácia", 30, "2026-12-13")], ["ontem"]], [["2026-12", 12, "Mercado", 50], ["2026-12", 13, "Farmácia", 30]]],
    // respondida direto, entra uma vez, e a resposta de novo não repete
    [dois, [["dia 12"], ["dia 12"]], [["2026-11", 12, "Mercado", 50], ["2026-11", 12, "Farmacia", 30]]],
  ];
  for (const [t, msgs, fica] of casos) await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz(t), FOI);
    for (const [m, volta] of msgs) await diz(m, volta ?? null);
    const d = await ler();
    assert.deepEqual(anotado(d), fica, `${t} > ${msgs.map((m) => m[0]).join(" > ")}`);
    assert.equal(d.esperando?.refaz, undefined);
  });
  // o que só conversa não encerra a pergunta, e a mensagem que anota uma parte e pergunta a outra também não
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("uber 20 ontem, gastei 50 no mercado dia 31/11"), FOI);
    await diz("quanto gastei hoje?");
    await diz("dia 12");
    assert.deepEqual(anotado(await ler()), [["2026-12", 13, "Uber", 20], ["2026-11", 12, "Mercado", 50]]);
  });
  // anotado pela tela, com a pergunta no ar
  await comPessoa(async ({ diz, ler }) => {
    await diz("gastei 50 no mercado dia 31/11");
    await (await telas()).addBillAction(form({ conta: "Mercado", valor: "50", data: "2026-12-12" }));
    await diz("dia 12");
    assert.deepEqual(anotado(await ler()), [["2026-12", 12, "Mercado", 50]]);
  });
});

test("21. a resposta só com o dia usa o mês que ela disse: \"31 de abril\" e \"dia 30\" é 30 de abril", async () => {
  const IPTU = "me lembra de pagar o IPTU dia 31 de abril, 900", DENTISTA = "dentista dia 31/06 às 10h", iptu = (mes: string, dia: number) => [[mes, dia, "IPTU", 900]], agenda = (data: string, t = "Dentista") => [[data, t]];
  const leu = (tipo: string, descricao: string, valor: number | null, data: string | null) => ({ acoes: [acao({ tipo, descricao, valor, data })] });
  // [a mensagem, as respostas (as do meio não servem e perguntam de novo), o que fica, o que quem lê devolveu na primeira]
  const casos: [string, string[], unknown[], Volta?][] = [
    // só o dia: o mês é o que ela disse (o que já passou no ano é o do ano que vem)
    [IPTU, ["dia 30"], iptu("2027-04", 30)], [IPTU, ["é 30"], iptu("2027-04", 30)], [IPTU, ["dia 28"], iptu("2027-04", 28)], [IPTU, ["dia 5"], iptu("2027-04", 5)], [DENTISTA, ["dia 30"], agenda("2027-06-30")], [DENTISTA, ["dia 30 às 9h"], agenda("2027-06-30")],
    ["consulta dia 31/04/2028 às 10h", ["dia 30"], agenda("2028-04-30", "Consulta")],
    // outro mês, ou outro dia, de propósito: vale o que ela disse agora
    [IPTU, ["30/12"], iptu("2026-12", 30)], [IPTU, ["30 de dezembro"], iptu("2026-12", 30)], [IPTU, ["hoje"], iptu("2026-12", 14)], [IPTU, ["amanhã"], iptu("2026-12", 15)], [IPTU, ["sexta"], iptu("2026-12", 18)],
    // 30/02 também não existe: pergunta de novo, sem perder o mês
    ["consulta dia 31/02 às 10h", ["dia 30", "dia 28"], agenda("2027-02-28", "Consulta")], [IPTU, ["dia 31", "dia 30"], iptu("2027-04", 30)], [IPTU, ["45", "dia 30"], iptu("2027-04", 30)],
    // quem lê devolveu o dia vazio (vira hoje), já arrumado ou no mês seguinte: o mês é o da frase dela
    ...[null, HOJE, "2027-04-30", "2027-04-31", "2027-05-01"].map((d): [string, string[], unknown[], Volta] => [IPTU, ["dia 30"], iptu("2027-04", 30), leu("conta_avulsa", "IPTU", 900, d)]),
    ...[null, "2027-07-01"].map((d): [string, string[], unknown[], Volta] => ["marca dentista dia 31/06", ["dia 30"], agenda("2027-06-30"), leu("compromisso", "Dentista", null, d)]),
    // com a hora, "cedo" ou uma interrogação, ainda é só o dia
    ...["dia 30 10h", "dia 30, 10h", "dia 30 cedo", "dia 30?", "30?", "no dia 30, às 10h da manhã"].flatMap((x): [string, string[], unknown[]][] => [[IPTU, [x], iptu("2027-04", 30)], [DENTISTA, [x], agenda("2027-06-30")], ["mercado 50 dia 31/11", [x], [["2026-11", 30, "Mercado", 50]]]]),
    // o que já aconteceu: o último que passou
    ["mercado 50 dia 31/11", ["dia 12"], [["2026-11", 12, "Mercado", 50]]], ["mercado 50 dia 31/11", ["ontem"], [["2026-12", 13, "Mercado", 50]]], ["mercado 50 dia 31/11", ["dia 31", "dia 30"], [["2026-11", 30, "Mercado", 50]]], ["mercado 50 dia 31/11", ["dia 30"], [["2026-11", 30, "Mercado", 50]], leu("gasto", "Mercado", 50, null)],
  ];
  for (const [t, respostas, fica, volta] of casos) await comPessoa(async ({ diz, ler }) => {
    const onde = `${t} > ${respostas.join(" > ")}`;
    assert.match(await diz(t, volta ?? null), t.startsWith("mercado") ? FOI : PARA, onde);
    for (const [n, x] of respostas.entries()) {
      const r = await diz(x);
      if (n < respostas.length - 1) { assert.match(r, t.startsWith("mercado") ? FOI : PARA, onde); await naoAnotou(ler, onde); }
    }
    assert.deepEqual(semSalario(await ler()), fica, onde);
  });
  // a virada do mês e do ano: o gasto, o ganho e o guardado de 31/11 e de 31/09, para quem usa o app desde agosto
  for (const hoje of ["2026-12-14", "2026-12-30", "2026-12-31", "2027-01-01"]) for (const [errado, mes] of [["31/11", "2026-11"], ["31 de setembro", "2026-09"]]) for (const [t, fica] of [
    ["gastei 50 no mercado dia", [mes, 30, "Mercado", 50]], ["recebi 500 dia", [mes, "Recebimento", 500]], ["guardei 200 dia", [mes, 200]],
  ] as [string, unknown[]][]) await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz(`${t} ${errado}`), FOI);
    const r = await diz("dia 30");
    assert.deepEqual(semSalario(await ler()), [fica], `${t} ${errado} em ${hoje}: ${r}`);
  }, hoje, "2026-08");
  // antes de ela começar no app: a mesma resposta de quem escreve o dia certo
  await comPessoa(async ({ diz, ler }) => {
    await diz("gastei 50 no mercado dia 31/09");
    assert.equal(await diz("dia 30"), await diz("gastei 50 no mercado dia 30/09"));
    await naoAnotou(ler, "31/09");
  });
  // o gasto e o dentista na mesma mensagem, com uma resposta só: cada um no mês dele
  const dois = (mercado: string | null, dentista: string | null) => ({ acoes: [acao({ descricao: "Mercado", valor: 50, data: mercado }), acao({ tipo: "compromisso", descricao: "Dentista", data: dentista })] });
  for (const hoje of ["2026-12-14", "2026-12-30", "2026-12-31", "2027-01-01"]) for (const volta of [dois(null, null), dois("2026-11-30", "2027-07-01"), dois("2026-11-31", "2027-06-31")]) await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("gastei 50 no mercado dia 31/11 e marca dentista dia 31/06", volta), /\*Mercado\*, \*Dentista\*: não entendi o dia/);
    await diz("dia 30");
    assert.deepEqual(semSalario(await ler()), [["2026-11", 30, "Mercado", 50], ["2027-06-30", "Dentista"]], hoje);
  }, hoje);
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("gastei 50 no mercado ontem e marca dentista dia 31/06", dois("2026-12-13", null)), /\*Dentista\*: não entendi o dia\. Para quando\?/);
    await diz("dia 30");
    assert.deepEqual(semSalario(await ler()), [["2026-12", 13, "Mercado", 50], ["2027-06-30", "Dentista"]]);
  });
  // a frase já tem um dia bom ("apto 31/2" é o endereço): não pergunta
  for (const [t, data, titulo] of [["me lembra do apto 31/2 amanhã", "2026-12-15", "Apto 31/2"], ["me lembra amanhã do apto 31/2", "2026-12-15", "Apto 31/2"], ["me lembra do apto 31/2 sexta", "2026-12-18", "Apto 31/2"], ["me lembra do apto 31/2 dia 20/12", "2026-12-20", "Apto 31/2"]]) for (const volta of [null, leu("compromisso", titulo, null, data)]) await comPessoa(async ({ diz, ler }) => {
    assert.doesNotMatch(await diz(t, volta), /entendi o dia/, t);
    assert.deepEqual(anotado(await ler()), [[data, titulo]], t);
  });
  for (const [t, dia] of [["gastei 50 no apto 31/2 ontem", 13], ["gastei 50 no apto 31/2 dia 10/12", 10], ["gastei 50 no apto 31/2 dia 10", 10], ["gastei 50 no apto 31/2 dia 14", 14]] as [string, number][]) await comPessoa(async ({ diz, ler }) => {
    assert.doesNotMatch(await diz(t), /entendi o dia/, t);
    assert.deepEqual(anotado(await ler()), [["2026-12", dia, "Apto", 50]], t);
  });
  // o dia bom é de outra coisa da mesma mensagem: o que ficou sem dia continua esperando
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("mercado 50 dia 31/11 e dentista amanhã às 10h", dois(null, "2026-12-15")), /\*Mercado\*: não entendi o dia/);
    await diz("dia 30");
    assert.deepEqual(anotado(await ler()), [["2026-11", 30, "Mercado", 50], ["2026-12-15", "Dentista"]]);
  });
});

test("22. todo mês com dia que não existe, no passado e no futuro, com o relógio na virada: o dia certo, calculado por fora", () => {
  // por fora: anda um dia de cada vez, para trás ou para a frente, até achar o dia e o mês (um ano; 30/02 não acha)
  const certo = (dia: number, mes: number, hoje: string, passo: 1 | -1) => {
    for (let n = 0, t = Date.parse(`${hoje}T12:00:00Z`); n < 366; n++, t += passo * 86_400_000) { const x = new Date(t); if (x.getUTCDate() === dia && x.getUTCMonth() + 1 === mes) return x.toISOString().slice(0, 10); }
    return "pergunta";
  };
  const NOMES: Record<number, string> = { 2: "fevereiro", 4: "abril", 6: "junho", 9: "setembro", 11: "novembro" };
  const frases: [string, 1 | -1][] = [["gastei 50 no mercado dia X", -1], ["recebi 500 dia X", -1], ["guardei 200 dia X", -1], ["me lembra de pagar o IPTU dia X, 900", 1], ["marca dentista dia X às 10h", 1], ["vou gastar 200 no mercado dia X", 1]];
  let n = 0;
  for (const hoje of ["2026-12-14", "2026-12-30", "2026-12-31", "2027-01-01"]) for (const [d, m] of [[30, 2], [31, 2], [31, 4], [31, 6], [31, 9], [31, 11]]) for (const escrito of [`${d}/${String(m).padStart(2, "0")}`, `${d} de ${NOMES[m]}`]) for (const [f, passo] of frases) {
    const t = f.replace("X", escrito), lido = parseMessage(t, hoje);
    // como o app lê, e como quem lê pode devolver: sem o dia, com hoje e com o mês seguinte
    const { data: _d, ...sem } = lido[0] as any, volta = [lido, [sem], [{ ...sem, data: hoje }], [{ ...sem, data: `${passo > 0 ? 2027 : 2026}-${String(m + 1).padStart(2, "0")}-01` }]] as (typeof lido)[];
    for (const itens of volta) for (const dia of [5, 28, 30]) {
      const faltas = quaisFaltam(itens, t, hoje), onde = `${t} (${JSON.stringify(itens[0])}) > dia ${dia}, em ${hoje}`;
      assert.deepEqual(faltas, ["dia"], onde);
      const r = respostaDoQueFaltou(`dia ${dia}`, perguntaDoQueFaltou(itens, ["dia"], false, t, hoje).refaz!, hoje) as any;
      assert.equal(r && diaExiste(r[0].data) ? r[0].data : "pergunta", certo(dia, m, hoje, passo), onde);
      n++;
    }
  }
  assert.equal(n, 4 * 12 * 6 * 4 * 3);
  // o mês dito é o de agora e o dia caiu do lado errado: o mês vizinho, e não um ano de distância
  const dia = (t: string, x: string, hoje: string) => (respostaDoQueFaltou(x, { pedidos: parseMessage(t, hoje), falta: "dia", vezes: 0 }, hoje)?.[0] as any)?.data;
  const C = "consulta dia 31/11 às 10h", G = "gastei 50 no mercado dia 31/11";
  assert.deepEqual([dia(C, "dia 30", "2026-11-10"), dia(C, "dia 5", "2026-11-10"), dia(C, "dia 5", "2026-10-10"), dia(G, "dia 5", "2026-11-10"), dia(G, "dia 30", "2026-11-10"), dia(G, "dia 30", "2026-11-30")], ["2026-11-30", "2026-12-05", "2026-11-05", "2026-11-05", "2026-10-30", "2026-11-30"]);
  // o ano escrito vale
  assert.deepEqual([dia("consulta dia 31/04/2028 às 10h", "dia 30", HOJE), dia("gastei 50 no mercado dia 31/11/2024", "dia 30", HOJE)], ["2028-04-30", "2024-11-30"]);
});
