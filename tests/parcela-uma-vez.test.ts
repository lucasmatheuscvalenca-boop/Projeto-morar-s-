// A parcela da dívida é paga uma vez só: pela conta do mês ou pela dívida, na conversa, no aviso ou na tela. Depois do "Sim, já
// está nas contas", o app acha a conta certa mesmo com outro nome. Pessoas inventadas, com o cérebro e sem ele.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parcela-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const HOJE = "2026-12-14";
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [] as unknown[], ganhos: [] as unknown[] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada>;
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
/** o cérebro de mentira: devolve `saida`; sem ela, está fora do ar e quem lê é o app */
const cerebro = (saida: Saida | null) => {
  globalThis.fetch = (async () => saida
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: cabeca })
    : new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: 500, headers: cabeca })) as typeof fetch;
};
cerebro(null);

const limpo = (r: any) => String(r.reply).replace(/\u00a0/g, " ");
interface Fala { diz: (t: string, saida?: Saida | null, hoje?: string) => Promise<string>; ultima: () => any; ler: () => Promise<any>; muda: (f: (d: any) => void) => Promise<unknown>; livre: (hoje?: string) => Promise<number> }
let n = 0;
/** uma pessoa com o salário de 2.800 já recebido no dia 5 e nada guardado; `ini` muda o que for preciso */
async function pessoa(fn: (f: Fala) => Promise<void>, ini?: (d: any) => void): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const u = await criarUsuario(`Pessoa ${++n}`, `parcela${n}`, `senha-parcela-${n}-123`);
  assert.ok(u.usuario, u.erro);
  await comUsuario(u.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0; d.settings.metaGuardar = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      ini?.(d);
    });
    let ultima: any;
    await fn({
      diz: async (t, saida = null, hoje = HOJE) => { cerebro(saida); try { ultima = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() }); } finally { cerebro(null); } return limpo(ultima); },
      ultima: () => ultima, ler: readDoc, muda: (f) => mutate(f as never),
      livre: async (hoje = HOJE) => livreDoMes((await getComputed(hoje)).c.overview.atual!).livre,
    });
  });
}
const botoes = (r: any): string[] => (r.botoes ?? []).map((b: any) => b.titulo);

const conta = (nome: string, valor: number, id = 90, mais = {}) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: id, ...mais });
const divida = (mais = {}) => ({ id: "d1", nome: "Empréstimo", saldo: 4000, juros: 0.03, parcela: 400, em: "2026-12-01T12:00:00Z", comeco: 4000, ...mais });
const CONTO = "tenho um empréstimo de 4.000 a 3% ao mês, parcela 400";
/** as parcelas marcadas como pagas: "conta mês" */
const pagas = (d: any) => d.recurringPaid.filter((p: any) => p.pago).map((p: any) => `${p.recurringId} ${p.month}`).sort();
const soDespesas = (d: any) => d.bills.map((b: any) => [b.conta, b.valor]);
/** depois da parcela de 400 com 3% de juros sobre 4.000: R$ 120,00 são juros, e R$ 280,00 saem da dívida */
const DEPOIS = 3720;

test("1. o Sim com a conta em outro nome: a de mesmo valor é ligada sozinha, com Desfazer", async () => {
  await pessoa(async ({ diz, ler, livre, ultima }) => {
    const antes = await livre();
    await diz(CONTO);
    assert.match(await diz("sim"), /^Certo: a parcela é a conta \*Banco Boa Vista\*, R\$ 400,00\. Não desconto de novo\./);
    assert.ok(botoes(ultima()).includes("Desfazer"));
    assert.equal((await ler()).dividas[0].conta, 90); assert.equal(await livre(), antes);
    await diz("desfazer");
    assert.equal((await ler()).dividas[0].conta, undefined, "o Desfazer solta a conta");
    assert.match(await diz("a parcela do empréstimo já está nas contas"), /Banco Boa Vista/);
    // pagar pela conta e depois pela dívida: uma vez só
    assert.match(await diz("paguei o boa vista"), /Dívida \*Empréstimo\*: faltam \*R\$ 3\.720,00\* \(R\$ 120,00 da parcela foram juros\)/);
    const r = await diz("paguei 400 da dívida do empréstimo");
    assert.match(r, /^A parcela de dezembro já está paga\. Essa é a de janeiro\?/);
    assert.equal(await livre(), antes); assert.equal((await ler()).dividas[0].saldo, DEPOIS); assert.deepEqual(soDespesas(await ler()), []);
  }, (d) => d.recurring.push(conta("Banco Boa Vista", 400), conta("Internet", 100, 91), conta("Escola", 700, 92)));
});

test("2. mais de uma conta parecida: pergunta qual, só com as de valor igual ou parecido", async () => {
  const varias = (d: any) => d.recurring.push(conta("Banco Boa Vista", 400), conta("Curso de inglês", 400, 91), conta("Aluguel", 1200, 92), conta("Seguro", 430, 93));
  for (const resposta of ["botão", "o boa vista", "é o Banco Boa Vista", "1"]) await pessoa(async ({ diz, ler, ultima, livre }) => {
    const antes = await livre();
    await diz(CONTO);
    const r = await diz("sim");
    assert.match(r, /Qual destas é a parcela\?/); assert.match(r, /Banco Boa Vista, R\$ 400,00[\s\S]*Curso de inglês, R\$ 400,00/); assert.doesNotMatch(r, /Aluguel/);
    assert.ok(ultima().botoes.length <= 3 && botoes(ultima()).every((t) => t.length <= 20));
    assert.match(await diz(resposta === "botão" ? ultima().botoes[0].texto : resposta), /^Certo: a parcela é a conta \*Banco Boa Vista\*/, resposta);
    assert.equal((await ler()).dividas[0].conta, 90); assert.equal(await livre(), antes);
  }, varias);
  // nenhuma delas, e quem não tem conta parecida: não desconta, e diz que não achou
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz(CONTO); await diz("sim");
    assert.match(await diz("nenhuma"), /não desconto de novo\. Só não achei/i);
    assert.equal(await livre(), antes); assert.equal((await ler()).dividas[0].conta, undefined);
  }, varias);
  await pessoa(async ({ diz, livre }) => {
    const antes = await livre();
    await diz(CONTO);
    assert.match(await diz("sim"), /Só não achei uma conta de uns R\$ 400,00 no seu mês\. Se ela não estiver lá, mande \*a parcela do empréstimo não está nas contas\*/);
    assert.equal(await livre(), antes);
    await diz("a parcela do empréstimo não está nas contas");
    assert.equal(await livre(), antes - 400);
  }, (d) => d.recurring.push(conta("Aluguel", 1200, 92)));
});

test("3. \"paguei o empréstimo\" e \"paguei a parcela\", sem valor: dá baixa na conta e na dívida, com o cérebro e sem ele", async () => {
  for (const [fala, saida] of [["paguei o empréstimo", null], ["paguei a parcela", null], ["já paguei a parcela do empréstimo", null], ["paguei a parcela desse mês", null], ["empréstimo 400", null], ["paguei a parcela de 400", null],
    ["hoje caiu o débito daquele empréstimo do banco", { comando: "paguei a parcela do empréstimo" }]] as [string, Saida | null][])
    for (const nome of ["Empréstimo", "Banco Boa Vista"]) await pessoa(async ({ diz, ler, livre }) => {
      const antes = await livre(), r = await diz(fala, saida);
      assert.match(r, /Faltam \*R\$ 3\.720,00\*/i, `${fala}: ${r}`);
      assert.deepEqual(pagas(await ler()), ["90 2026-12"], fala); assert.equal((await ler()).dividas[0].saldo, DEPOIS);
      assert.equal(await livre(), antes); assert.deepEqual(soDespesas(await ler()), []);
      // de novo no mesmo mês: pergunta, e nada muda até ela responder
      assert.match(await diz(fala, saida), /^A parcela de dezembro já está paga\. Essa é a de janeiro\?/, fala);
      assert.equal((await ler()).dividas[0].saldo, DEPOIS);
      assert.match(await diz("é a mesma"), /não mudei nada/i);
      assert.deepEqual(pagas(await ler()), ["90 2026-12"]);
      // desfazer volta as duas coisas
      await diz("desfazer");
      assert.deepEqual(pagas(await ler()), []); assert.equal((await ler()).dividas[0].saldo, 4000);
    }, (d) => { d.recurring.push(conta(nome, 400)); d.dividas = [divida({ conta: 90 })]; });
});

test("4. adiantar em 30/12: a de janeiro fica paga em janeiro, e a virada não cobra de novo", async () => {
  for (const sim of ["sim", "é a de janeiro", null]) await pessoa(async ({ diz, ler, livre, ultima }) => {
    await diz("paguei o empréstimo", null, "2026-12-10");
    assert.match(await diz("paguei o empréstimo", null, "2026-12-30"), /Essa é a de janeiro\?/);
    const r = await diz(sim ?? ultima().botoes[0].texto, null, "2026-12-30");
    assert.match(r, /janeiro/); assert.deepEqual(pagas(await ler()), ["90 2026-12", "90 2027-01"]);
    // 3.720 com 3% de juros, menos 400
    assert.equal((await ler()).dividas[0].saldo, 3431.6);
    const jan = await livre("2027-01-04");
    assert.match(await diz("paguei a parcela", null, "2027-01-04"), /^A parcela de janeiro já está paga\. Essa é a de fevereiro\?/);
    assert.equal(await livre("2027-01-04"), jan);
    await diz("desfazer", null, "2027-01-04");
    assert.deepEqual(pagas(await ler()), ["90 2026-12"]); assert.equal((await ler()).dividas[0].saldo, DEPOIS);
  }, (d) => { d.recurring.push(conta("Banco Boa Vista", 400)); d.dividas = [divida({ conta: 90 })]; });
  // com o mês dito, nem pergunta
  await pessoa(async ({ diz, ler }) => { await diz("paguei a parcela de janeiro do empréstimo", null, "2026-12-30"); assert.deepEqual(pagas(await ler()), ["90 2027-01"]); }, (d) => { d.recurring.push(conta("Empréstimo", 400)); d.dividas = [divida({ conta: 90 })]; });
});

test("5. a última parcela: a dívida acaba, a conta acaba junto, e o Desfazer devolve as duas", async () => {
  const ultima1 = (d: any) => { d.recurring.push(conta("Banco Boa Vista", 400)); d.dividas = [divida({ conta: 90, suaConta: true, saldo: 380 })]; };
  for (const fala of ["paguei o empréstimo", "paguei o boa vista", "paguei 400 da dívida do empréstimo"]) await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre(), jan = await livre("2027-01-10");
    assert.match(await diz(fala), /última/i, fala);
    let d = await ler();
    assert.equal(d.dividas.length, 0); assert.equal(d.recurring.find((r: any) => r.id === 90).fim, "2026-12"); assert.equal(await livre(), antes);
    assert.equal(await livre("2027-01-10"), jan + 400, "janeiro já não tem a parcela");
    await diz("desfazer");
    d = await ler();
    assert.equal(d.dividas[0].saldo, 380); assert.equal(d.recurring.find((r: any) => r.id === 90).fim ?? null, null); assert.deepEqual(pagas(d), []); assert.deepEqual(d.dividasPagas ?? [], []);
  }, ultima1);
  // apagar a dívida por engano não leva a conta que já era dela; quitar leva daqui para a frente
  await pessoa(async ({ muda, ler }) => { const { tirarDivida } = await import("../src/lib/coordenadorConversa"); await muda((d) => void tirarDivida(d, "d1", false, HOJE)); assert.equal((await ler()).recurring.length, 1); assert.equal((await ler()).recurring[0].fim ?? null, null); }, ultima1);
});

test("6. duas dívidas: pergunta qual parcela, e cada uma baixa a sua", async () => {
  await pessoa(async ({ diz, ler, ultima, livre }) => {
    const antes = await livre(), r = await diz("paguei a parcela");
    assert.match(r, /^Qual parcela você pagou\?/); assert.deepEqual(botoes(ultima()), ["Empréstimo", "Carro"]);
    await diz(ultima().botoes[1].texto);
    assert.deepEqual((await ler()).dividas.map((x: any) => x.saldo), [4000, 9500]); assert.deepEqual(pagas(await ler()), ["91 2026-12"]);
    // só falta uma: não pergunta
    await diz("paguei a parcela");
    assert.deepEqual((await ler()).dividas.map((x: any) => x.saldo), [DEPOIS, 9500]); assert.deepEqual(pagas(await ler()), ["90 2026-12", "91 2026-12"]);
    assert.equal(await livre(), antes);
    await diz("desfazer");
    assert.deepEqual((await ler()).dividas.map((x: any) => x.saldo), [4000, 9500]);
  }, (d) => { d.recurring.push(conta("Banco Boa Vista", 400), conta("Financeira", 700, 91)); d.dividas = [divida({ conta: 90 }), divida({ id: "d2", nome: "Carro", saldo: 10000, juros: 0.02, parcela: 700, conta: 91 })]; });
});

test("7. o aviso e a tela também: marcar baixa a dívida, desmarcar devolve, e o mês de antes de contar a dívida não mexe nela", async () => {
  await pessoa(async ({ muda, ler }) => {
    const { ops } = await import("../src/lib/repo"), { pagarPorRef } = await import("../src/lib/contaPorRef");
    const saldo = async () => (await ler()).dividas[0]?.saldo;
    await pagarPorRef("rec:90:2026-12", "aviso"); assert.equal(await saldo(), DEPOIS);
    await pagarPorRef("rec:90:2026-12", "aviso"); assert.equal(await saldo(), DEPOIS, "o mesmo toque duas vezes");
    await muda((d) => void ops.pagarFixa(d, 90, "2026-12", false)); assert.equal(await saldo(), 4000);
    await muda((d) => void ops.pagarFixa(d, 90, "2026-11", true)); assert.equal(await saldo(), 4000, "o saldo contado em dezembro já tinha a de novembro");
    // a última, marcada e desmarcada na tela
    await muda((d) => { d.dividas[0].saldo = 380; }); await muda((d) => void ops.pagarFixa(d, 90, "2026-12", true)); assert.equal(await saldo(), undefined);
    await muda((d) => void ops.pagarFixa(d, 90, "2026-12", false)); assert.equal(await saldo(), 380); assert.equal((await ler()).recurring[0].fim ?? null, null);
  }, (d) => { d.recurring.push(conta("Banco Boa Vista", 400, 90, { inicio: "2026-10-01" })); d.dividas = [divida({ conta: 90, suaConta: true })]; });
});

test("8. pagou antes de responder se a parcela está nas contas: o Sim não deixa o gasto dobrado", async () => {
  for (const pagou of ["paguei o empréstimo", "paguei 400 da dívida do empréstimo"]) await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    assert.match(await diz(pagou), /Essa parcela de R\$ 400,00 já está nas suas contas do mês\?$/);
    assert.equal(await livre(), antes - 400);
    await diz("sim");
    const d = await ler();
    assert.equal(await livre(), antes, pagou); assert.deepEqual(soDespesas(d), []); assert.deepEqual(pagas(d), ["90 2026-12"]); assert.equal(d.dividas[0].saldo, DEPOIS);
  }, (d) => { d.recurring.push(conta("Banco Boa Vista", 400)); d.dividas = [divida()]; });
  // e o Não: a de dezembro já saiu, então a conta começa em janeiro
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz("paguei o empréstimo"); await diz("não");
    assert.equal(await livre(), antes - 400); assert.equal((await ler()).recurring[0].inicio, "2027-01-01");
    assert.match(await diz("paguei o empréstimo"), /Essa é a de janeiro\?/);
  }, (d) => { d.dividas = [divida()]; });
});

test("9. pagar a mais e pagar uma parte continuam valendo, e o que não é parcela não é lido como uma", async () => {
  const com = (d: any) => { d.recurring.push(conta("Banco Boa Vista", 400)); d.dividas = [divida({ conta: 90 })]; };
  await pessoa(async ({ diz, ler, livre, ultima }) => {
    const antes = await livre();
    await diz("paguei o empréstimo"); await diz("paguei 400 da dívida do empréstimo");
    const mais = ultima().botoes.find((b: any) => b.titulo === "Paguei a mais");
    await diz(mais.texto);
    assert.equal((await ler()).dividas[0].saldo, DEPOIS - 400, "o que vai a mais sai inteiro da dívida"); assert.equal(await livre(), antes - 400);
  }, com);
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz("paguei 150 da dívida do empréstimo"); assert.equal(await livre(), antes);
    await diz("paguei o empréstimo"); assert.equal(await livre(), antes); assert.deepEqual(pagas(await ler()), ["90 2026-12"]);
    // 150 e depois 250 são a mesma parcela de 400: os juros do mês são um só, sobre os 4.000 de antes da primeira parte
    assert.equal((await ler()).dividas[0].saldo, DEPOIS);
  }, com);
  for (const t of ["paguei o empréstimo do joão", "paguei a luz", "paguei a fatura", "emprestei 100 para o joão"]) await pessoa(async ({ diz, ler }) => { await diz(t); assert.equal((await ler()).dividas[0].saldo, 4000, t); assert.deepEqual(pagas(await ler()), [], t); }, com);
  // quem não tem dívida ouve o de sempre
  await pessoa(async ({ diz }) => assert.match(await diz("paguei a parcela"), /Quanto foi\?/));
});

test("10. mudou de ideia: Não e depois Sim tira a conta que o Não criou, e Sim e depois Não solta a que o Sim ligou", async () => {
  const SIM = "a parcela do empréstimo já está nas contas", NAO = "a parcela do empréstimo não está nas contas";
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz(CONTO); await diz(NAO); assert.equal(await livre(), antes - 400);
    assert.match(await diz(SIM), /^Certo: a parcela é a conta \*Banco Boa Vista\*, R\$ 400,00\. Tirei a que eu tinha posto/);
    assert.equal(await livre(), antes); assert.deepEqual((await ler()).recurring.map((r: any) => r.conta), ["Banco Boa Vista"]);
    await diz(NAO);
    assert.equal(await livre(), antes - 400); assert.deepEqual((await ler()).recurring.map((r: any) => r.conta), ["Banco Boa Vista", "Empréstimo"]);
    await diz("desfazer"); assert.equal(await livre(), antes); assert.equal((await ler()).dividas[0].conta, 90);
    await diz("desfazer"); assert.equal(await livre(), antes - 400); assert.equal((await ler()).recurring.length, 2);
  }, (d) => d.recurring.push(conta("Banco Boa Vista", 400)));
  // com a parcela já paga na conta que o Não criou: a paga passa a ser a dela
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz(CONTO); await diz(NAO); await diz("paguei o empréstimo"); await diz(SIM);
    assert.equal(await livre(), antes); assert.deepEqual(pagas(await ler()), ["90 2026-12"]); assert.equal((await ler()).dividas[0].saldo, DEPOIS);
  }, (d) => d.recurring.push(conta("Banco Boa Vista", 400)));
  // sem conta parecida, e com mais de uma: a criada sai já no Sim, antes de ela dizer qual é
  await pessoa(async ({ diz, ler, livre }) => { const antes = await livre(); await diz(CONTO); await diz(NAO); assert.match(await diz(SIM), /Só não achei/); assert.equal(await livre(), antes); assert.equal((await ler()).recurring.length, 0); });
  await pessoa(async ({ diz, livre }) => { const antes = await livre(); await diz(CONTO); await diz(NAO); assert.match(await diz(SIM), /Qual destas é a parcela\?/); assert.equal(await livre(), antes); }, (d) => d.recurring.push(conta("Banco Boa Vista", 400), conta("Curso", 400, 91)));
});

test("11. um assunto novo no meio encerra cada pergunta da parcela: a resposta curta já não é dela", async () => {
  const parecidas = (d: any) => d.recurring.push(conta("Banco Boa Vista", 400), conta("Curso", 400, 91));
  const ligada = (d: any) => { d.recurring.push(conta("Banco Boa Vista", 400)); d.dividas = [divida({ conta: 90, suaConta: true })]; };
  const duas = (d: any) => { ligada(d); d.recurring.push(conta("Financeira", 700, 91)); d.dividas.push(divida({ id: "d2", nome: "Carro", saldo: 10000, juros: 0.02, parcela: 700, conta: 91 })); };
  for (const [pergunta, antes, resposta, ini] of [
    ["já está nas contas?", [CONTO], "não", undefined],
    ["já está nas contas?", [CONTO], "sim", (d: any) => d.recurring.push(conta("Banco Boa Vista", 400))],
    ["qual destas?", [CONTO, "sim"], "1", parecidas],
    ["qual destas?", [CONTO, "sim"], "o boa vista", parecidas],
    ["é a de janeiro?", ["paguei o empréstimo", "paguei o empréstimo"], "sim", ligada],
    ["qual parcela você pagou?", ["paguei a parcela"], "o carro", duas],
  ] as [string, string[], string, ((d: any) => void) | undefined][]) for (const meio of ["uber 10", "quanto posso gastar?"]) await pessoa(async ({ diz, ler }) => {
    for (const t of antes) await diz(t);
    await diz(meio);
    const foto = async () => { const d = await ler(); return JSON.stringify([d.recurring, d.dividas, pagas(d)]); }, era = await foto();
    await diz(resposta);
    assert.equal(await foto(), era, `${pergunta} ${resposta}, depois de "${meio}"`);
  }, ini);
  // a mesma frase de novo: pergunta de novo, e o valor solto não é da parcela
  await pessoa(async ({ diz, ler }) => { await diz("paguei a parcela"); assert.match(await diz("paguei a parcela"), /^Qual parcela você pagou\?/); await diz("gasolina do carro 50"); assert.deepEqual([pagas(await ler()), (await ler()).dividas[1].saldo], [[], 10000]); }, duas);
  // e logo em seguida, vale
  await pessoa(async ({ diz, ler }) => { await diz("paguei a parcela"); await diz("o carro"); assert.deepEqual(pagas(await ler()), ["91 2026-12"]); }, duas);
  // "Quanto foi?": o valor, depois de outro assunto, não baixa a dívida
  await pessoa(async ({ diz, ler, muda }) => {
    const umMinuto = () => muda((d) => { const antes = (s: string) => new Date(Date.parse(s) - 60_000).toISOString(); for (const m of d.conversa) m.at = antes(m.at); if (d.esperando) d.esperando.em = antes(d.esperando.em); });
    assert.match(await diz("paguei o empréstimo"), /^Quanto foi\?/); await umMinuto(); await diz("quanto posso gastar?"); await umMinuto(); await diz("250"); assert.equal((await ler()).dividas[0].saldo, 4000);
    await diz("paguei o empréstimo"); await diz("250"); assert.equal((await ler()).dividas[0].saldo, 3750);
  }, (d) => { d.dividas = [divida({ parcela: undefined })]; });
});

test("12. o saldo é um só: na resposta, no \"quanto falta\", no plano e nos dados, com a conta no mês ou sem ela", async () => {
  const comConta = (d: any) => { d.recurring.push(conta("Banco Boa Vista", 400)); d.dividas = [divida({ conta: 90, suaConta: true })]; };
  const semConta = (d: any) => { d.dividas = [divida()]; }, disseSim = (d: any) => { d.dividas = [divida({ nasContas: true })]; };
  // 4.000 a 3%: os juros do mês são 120. O que ela paga além da parcela, ou avisa que é a mais, sai inteiro da dívida
  for (const [fala, saldo, certo] of [
    ["paguei o empréstimo", 3720, "3.720,00"], ["paguei 400 da dívida do empréstimo", 3720, "3.720,00"], ["paguei 500 da dívida do empréstimo", 3620, "3.620,00"],
    ["paguei 150 da dívida do empréstimo", 3850, "3.850,00"], ["paguei 500 a mais da dívida do empréstimo", 3500, "3.500,00"],
  ] as [string, number, string][]) for (const ini of [comConta, semConta, disseSim]) await pessoa(async ({ diz, ler }) => {
    const quem = `${fala}, ${ini.name}`;
    assert.ok((await diz(fala)).includes(`Faltam *R$ ${certo}*`), quem); assert.equal((await ler()).dividas[0].saldo, saldo, quem);
    assert.ok((await diz("quanto falta do empréstimo?")).startsWith(`Faltam *R$ ${certo}`), quem);
    assert.ok((await diz("como saio das dívidas?")).includes(`Empréstimo: R$ ${certo}`), quem);
  }, ini);
  // pagou tudo o que o app dizia que faltava: acabou, e não sobram os juros do mês
  for (const ini of [comConta, semConta, disseSim]) await pessoa(async ({ diz, ler }) => { assert.match(await diz("paguei 4000 da dívida do empréstimo"), /Quitada!/, ini.name); assert.equal((await ler()).dividas.length, 0, ini.name); }, ini);
  // a conta da parcela só começa no mês que vem: quitar a encerra, e o desfazer devolve as duas
  await pessoa(async ({ diz, ler }) => {
    const era = (await ler()).recurring;
    await diz("paguei 4000 da dívida do empréstimo"); assert.equal((await ler()).dividas.length, 0);
    await diz("desfazer"); assert.deepEqual((await ler()).recurring, era); assert.equal((await ler()).dividas[0].saldo, 4000);
  }, (d) => { d.recurring.push(conta("Empréstimo", 400, 90, { inicio: "2027-01-01", parcelas: 13 })); d.dividas = [divida({ conta: 90 })]; });
});

/** o empréstimo de 1.000 com a parcela de 250 nas contas, ainda em aberto, e o aluguel: livre 1.600 */
const comParcela = (saldo = 1000, juros = 0) => (d: any) => { d.recurring.push(conta("Aluguel", 950), conta("Empréstimo", 250, 91)); d.dividas = [divida({ saldo, juros, parcela: 250, conta: 91 })]; };

test("\"paguei 200 a mais no empréstimo\" não é a parcela: a dívida desce, os 200 saem do livre, e a parcela segue em aberto", async () => {
  for (const t of ["paguei 200 a mais no empréstimo", "paguei 200 a mais do empréstimo", "paguei 200 no empréstimo a mais", "hoje paguei 200 reais a mais no meu empréstimo", "paguei 200 extra no empréstimo", "paguei 200 a mais da dívida do empréstimo"]) await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    assert.match(await diz(t), /^Anotei \*R\$ 200,00\* para \*Empréstimo\*\. Faltam \*R\$ 800,00\*/, t);
    const d = await ler();
    assert.deepEqual([await livre(), d.dividas[0].saldo, pagas(d), d.recurring[1].valoresMes ?? {}], [antes - 200, 800, [], {}], t);
    // a parcela, depois, é a de sempre
    await diz("paguei a parcela do empréstimo");
    assert.deepEqual([await livre(), (await ler()).dividas[0].saldo, pagas(await ler())], [antes - 200, 550, ["91 2026-12"]], t);
  }, comParcela());
  // mais que a parcela, com juros: é tudo da dívida
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz("paguei 650 a mais no empréstimo");
    assert.deepEqual([await livre(), (await ler()).dividas[0].saldo, pagas(await ler())], [antes - 650, 3350, []]);
  }, comParcela(4000, 0.02));
  // sem o "a mais", continua sendo a parcela
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz("paguei 250 do empréstimo");
    assert.deepEqual([await livre(), (await ler()).dividas[0].saldo, pagas(await ler())], [antes, 750, ["91 2026-12"]]);
  }, comParcela());
});

test("\"200 a mais no empréstimo\", com o cérebro lendo como conta paga ou como gasto: a parcela segue em aberto do mesmo jeito", async () => {
  const acao = (tipo: string, valor: number | null, descricao: string) => ({ tipo, valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" });
  const FRASE = "paguei 200 a mais no empréstimo", mercado = acao("gasto", 30, "Mercado");
  for (const saida of [{ acoes: [acao("pagar_conta", 200, "Empréstimo")] }, { acoes: [acao("gasto", 200, "Empréstimo")] }, { acoes: [acao("gasto", 200, "Empréstimo a mais")] }, { acoes: [acao("pagar_conta", null, "Empréstimo")] }, { comando: "paguei a parcela do empréstimo" }, { comando: "paguei 200 da dívida do empréstimo" }, { resposta: "Boa! São além da parcela?" }] as Saida[])
    await pessoa(async ({ diz, ler, livre }) => {
      const antes = await livre(), r = await diz(FRASE, saida), d = await ler();
      assert.deepEqual([await livre(), d.dividas[0].saldo, pagas(d), d.recurring[1].valoresMes ?? {}], [antes - 200, 800, [], {}], `${JSON.stringify(saida).slice(0, 80)}: ${r}`);
      await diz("desfazer");
      assert.deepEqual([await livre(), (await ler()).dividas[0].saldo], [antes, 1000], "o desfazer volta");
    }, comParcela());
  // o que veio junto entra, e a parcela que ela disse que pagou também
  await pessoa(async ({ diz, ler }) => {
    await diz(`${FRASE} e gastei 30 no mercado`, { acoes: [acao("pagar_conta", 200, "Empréstimo"), mercado] });
    const d = await ler();
    assert.deepEqual([d.dividas[0].saldo, pagas(d), soDespesas(d).sort()], [800, [], [["Dívida: Empréstimo", 200], ["Mercado", 30]]]);
  }, comParcela());
  // sem o "a mais", vale a leitura dele
  await pessoa(async ({ diz, ler }) => { await diz("paguei 250 do empréstimo", { acoes: [acao("pagar_conta", 250, "Empréstimo")] }); assert.deepEqual([(await ler()).dividas[0].saldo, pagas(await ler())], [750, ["91 2026-12"]]); }, comParcela());
});
