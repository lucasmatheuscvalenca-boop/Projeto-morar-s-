// Dinheiro que entrava duas vezes ou sumia (27/12): "na verdade 2.600" criava outro salário, a data na frase soltava o pagamento da
// dívida, e a segunda quantia com sinal sumia. E o que o app pergunta ou explica antes de mexer: "esquece a comissão" e
// "transfere 100 pra poupança". Pessoa inventada, com o cérebro de mentira e sem ele.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "um-so-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | null;
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
/** o cérebro de mentira devolve `saida`; sem ela, está fora do ar e quem lê é o app */
const cerebro = (saida: Saida) => {
  globalThis.fetch = (async () => saida
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: cabeca })
    : new Response("{}", { status: 400, headers: cabeca })) as typeof fetch;
};
cerebro(null);
const umaAcao = (tipo: string, valor: number | null, descricao: string, mais = {}) => ({ tipo, valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });
const leu = (...acoes: ReturnType<typeof umaAcao>[]): Saida => ({ acoes });

const conta = (id: number, nome: string, valor: number, dia = 20) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const emprestimo = (mais = {}) => ({ id: "d1", nome: "Empréstimo", saldo: 1000, juros: 0, parcela: null, em: "2026-10-01T12:00:00Z", ...mais });
interface Fala { diz: (t: string, s?: Saida) => Promise<string>; ultima: () => any; ler: () => Promise<any>; livre: () => Promise<number>; ganhos: (nome: string) => Promise<string[]> }
let n = 0;
/** salário de 2.800 por cair, contas de 1.715 e 30% para guardar: livre de 2.800 - 840 - 1.715 = 245 */
async function pessoa(hoje: string, ini: (d: any) => void, fn: (f: Fala) => Promise<void>): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const id = (await criarUsuario(`Pessoa ${++n}`, `umso${n}`, `senha-um-so-${n}-123`)).usuario!.id, mes = hoje.slice(0, 7);
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3; d.settings.semDicas = true;
      d.months = [{ key: mes, guardado: null }];
      d.incomes = [ganho(1, mes, "Salário", 2800)];
      d.recurring = [conta(10, "Aluguel", 1300), conta(11, "Luz", 415, 22)].map((x) => ({ ...x, inicio: `${mes}-01` }));
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      ini(d);
    });
    let ultima: any;
    await fn({
      diz: async (t, s = null) => { cerebro(s); try { ultima = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() }); } finally { cerebro(null); } return String(ultima.reply).replace(/\u00a0/g, " "); },
      ultima: () => ultima, ler: readDoc,
      livre: async () => livreDoMes((await getComputed(hoje)).c.overview.atual!).livre,
      ganhos: async (nome) => ((await readDoc()) as any).incomes.filter((i: any) => i.descricao === nome).map((i: any) => `${i.month} ${i.ganhoManual}`).sort(),
    });
  });
}
const ganho = (id: number, month: string, descricao: string, valor: number, mais = {}) => ({ id, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, dia: null, ...mais });
const pagas = (d: any) => d.recurringPaid.filter((p: any) => p.pago).map((p: any) => p.recurringId);
const gastos = (d: any) => d.bills.map((b: any) => [b.conta, b.valor]).sort();

test("salário: depois do palpite, a correção acerta o mesmo salário, e só o daquele mês", async () => {
  // [hoje, este mês, o mês que vem]
  for (const [hoje, este, vem] of [["2026-12-28", "2026-12", "2027-01"], ["2026-12-31", "2026-12", "2027-01"], ["2027-01-02", "2027-01", "2027-02"], ["2027-01-10", "2027-01", "2027-02"]])
    for (const t of hoje === "2026-12-28" ? ["na verdade 2.600", "não, 2.600", "ops, 2.600", "o certo é 2.600", "vem 2.600", "confirmou, 2.600", "são 2.600 o salário"] : ["na verdade 2.600", "confirmou, 2.600"])
      for (const parcelas of [1, null]) await pessoa(hoje, () => {}, async ({ diz, livre, ganhos }) => {
        assert.equal(await livre(), 245);
        await diz("acho que o salário vem uns 2.500", leu(umaAcao("ganho_fixo", 2500, "Salário", { parcelas: 1 })));
        assert.equal(await livre(), 35, "2.500 - 750 - 1.715");
        const r = await diz(t, leu(umaAcao("ganho_fixo", 2600, "Salário", { parcelas })));
        assert.equal(await livre(), 105, `2.600 - 780 - 1.715 | ${hoje} ${t} ${parcelas}: ${r}`);
        assert.deepEqual(await ganhos("Salário"), [`${este} 2600`, `${vem} 2800`], `${hoje} ${t} ${parcelas}`);
      });
});

test("salário: sem palpite antes, e a comissão de todo mês, também não viram duas; o dinheiro a mais continua sendo outro", async () => {
  for (const t of ["vem 2.600", "confirmou, 2.600", "são 2.600 o salário"]) await pessoa("2026-12-28", () => {}, async ({ diz, livre, ganhos }) => {
    await diz(t, leu(umaAcao("ganho_fixo", 2600, "Salário", { parcelas: 1 })));
    assert.equal(await livre(), 105, t); assert.deepEqual(await ganhos("Salário"), ["2026-12 2600", "2027-01 2800"], t);
  });
  const comComissao = (d: any) => d.incomes.push(ganho(2, "2026-12", "Comissão", 900));
  for (const parcelas of [1, null]) await pessoa("2026-12-28", comComissao, async ({ diz, livre, ganhos }) => {
    assert.equal(await livre(), 875, "3.700 - 1.110 - 1.715");
    await diz("acho que a comissão vem uns 700", leu(umaAcao("ganho_fixo", 700, "Comissão", { parcelas: 1 })));
    await diz("na verdade 800", leu(umaAcao("ganho_fixo", 800, "Comissão", { parcelas })));
    assert.equal(await livre(), 805, "3.600 - 1.080 - 1.715"); assert.deepEqual(await ganhos("Comissão"), ["2026-12 800", "2027-01 900"]);
  });
  // sem o cérebro
  await pessoa("2026-12-28", () => {}, async ({ diz, livre, ganhos }) => {
    await diz("acho que o salário vem uns 2.500"); await diz("na verdade 2.600");
    assert.equal(await livre(), 105); assert.deepEqual(await ganhos("Salário"), ["2026-12 2600", "2027-01 2800"]);
  });
  // "mais 600", "600 de adiantamento", e o valor novo de todo mês
  for (const t of ["vou receber mais 600 de salário", "vou receber 600 a mais de salário", "vou receber 600 de adiantamento do salário"]) await pessoa("2026-12-28", () => {}, async ({ diz, ganhos }) => {
    await diz(t, leu(umaAcao("ganho_fixo", 600, "Salário", { parcelas: 1 })));
    assert.deepEqual(await ganhos("Salário"), ["2026-12 2800", "2026-12 600"], t);
  });
  await pessoa("2026-12-28", () => {}, async ({ diz, ganhos }) => {
    await diz("acho que o salário vem uns 2.500", leu(umaAcao("ganho_fixo", 2500, "Salário", { parcelas: 1 })));
    await diz("meu salário agora é 2.600 todo mês", leu(umaAcao("ganho_fixo", 2600, "Salário")));
    assert.deepEqual(await ganhos("Salário"), ["2026-12 2600", "2027-01 2600"]);
  });
});

test("dívida: com a data na frase, os 200 a mais não dão baixa na parcela", async () => {
  const ini = (d: any) => { d.dividas = [emprestimo({ parcela: 250 })]; d.recurring.push(conta(12, "Empréstimo", 250, 10)); };
  for (const t of ["paguei 200 a mais no empréstimo dia 20/12", "paguei 200 a mais no empréstimo dia 20", "paguei 200 a mais no empréstimo no dia 20 de dezembro", "dia 20 paguei 200 a mais no empréstimo", "ontem paguei 200 a mais no empréstimo"])
    for (const s of [null, leu(umaAcao("pagar_conta", 200, "Empréstimo")), leu(umaAcao("gasto", 200, "Empréstimo"))]) await pessoa("2026-12-28", ini, async ({ diz, ler, livre }) => {
      assert.equal(await livre(), -5, "245 - 250");
      await diz(t, s);
      const d = await ler();
      assert.equal(await livre(), -205, t); assert.equal(d.dividas[0].saldo, 800, t); assert.deepEqual(pagas(d), [], t);
    });
});

test("dívida: 500 do empréstimo, sem a parcela nas contas, descem da dívida, seja quem for que leu", async () => {
  for (const t of ["paguei 500 do empréstimo dia 20/12", "paguei 500 do empréstimo dia 20", "paguei 500 do empréstimo, que alívio", "ontem paguei 500 do empréstimo"])
    for (const s of [null, leu(umaAcao("pagar_conta", 500, "Empréstimo")), leu(umaAcao("gasto", 500, "Empréstimo")), leu(umaAcao("gasto", 500, "Parcela do empréstimo"))]) await pessoa("2026-12-28", (d) => { d.dividas = [emprestimo()]; }, async ({ diz, ler, livre }) => {
      await diz(t, s);
      assert.equal(await livre(), -255, `245 - 500 | ${t}`); assert.equal((await ler()).dividas[0].saldo, 500, t);
    });
  // com o nome mais comprido que o dito, com mais coisa na mensagem, e já com a frase do app: uma vez só
  const banco = (d: any) => { d.dividas = [emprestimo({ nome: "Empréstimo Boa Vista" })]; };
  await pessoa("2026-12-28", banco, async ({ diz, ler, livre }) => {
    await diz("paguei 500 do empréstimo dia 20 e gastei 20 no uber", leu(umaAcao("pagar_conta", 500, "Empréstimo"), umaAcao("gasto", 20, "Uber")));
    assert.equal(await livre(), -275); assert.equal((await ler()).dividas[0].saldo, 500); assert.ok(gastos(await ler()).some(([c, v]: [string, number]) => c === "Uber" && v === 20));
  });
  await pessoa("2026-12-28", (d) => { d.dividas = [emprestimo()]; }, async ({ diz, ler, livre }) => {
    await diz("paguei 500 do empréstimo dia 20", { ...leu(umaAcao("pagar_conta", 500, "Empréstimo")), comando: "paguei 500 da dívida do empréstimo" });
    assert.equal((await ler()).dividas[0].saldo, 500); assert.equal(await livre(), -255);
  });
  for (const s of [null, leu(umaAcao("gasto", 500, "Empréstimo"), umaAcao("gasto", 30, "Mercado"))]) await pessoa("2026-12-28", (d) => { d.dividas = [emprestimo()]; }, async ({ diz, ler, livre }) => {
    await diz("paguei 500 do empréstimo dia 20 e 30 no mercado", s);
    assert.equal(await livre(), -285, "245 - 500 - 30"); assert.equal((await ler()).dividas[0].saldo, 500);
  });
  // a parcela deste mês já está paga: os 500 também são da dívida
  for (const s of [null, leu(umaAcao("pagar_conta", 500, "Empréstimo")), leu(umaAcao("gasto", 500, "Empréstimo"))]) await pessoa("2026-12-28", (d) => { d.dividas = [emprestimo({ parcela: 250 })]; d.recurring.push(conta(12, "Empréstimo", 250, 10)); }, async ({ diz, ler, livre }) => {
    await diz("paguei o empréstimo");
    assert.equal((await ler()).dividas[0].saldo, 750);
    await diz("paguei 500 do empréstimo dia 20", s);
    assert.equal((await ler()).dividas[0].saldo, 250); assert.equal(await livre(), -505, "-5 - 500"); assert.deepEqual(pagas(await ler()), [12]);
  });
  // o número faz parte do nome: é a dívida certa que desce
  await pessoa("2026-12-28", (d) => { d.dividas = [emprestimo(), emprestimo({ id: "d2", nome: "Empréstimo 2", saldo: 3000 })]; }, async ({ diz, ler }) => {
    await diz("paguei 500 do empréstimo 2");
    assert.deepEqual((await ler()).dividas.map((x: any) => x.saldo), [1000, 2500]);
  });
  // um gasto que só se parece com o nome da dívida continua sendo gasto
  await pessoa("2026-12-28", (d) => { d.dividas = [emprestimo({ nome: "Financiamento do carro" })]; }, async ({ diz, ler }) => {
    await diz("gastei 500 no carro ontem", leu(umaAcao("gasto", 500, "Carro")));
    assert.equal((await ler()).dividas[0].saldo, 1000); assert.deepEqual(gastos(await ler()), [["Carro", 500]]);
  });
});

test("dívida: o que veio junto na mensagem não some, e a parcela fica em aberto", async () => {
  const ini = (d: any) => { d.dividas = [emprestimo({ parcela: 250 })]; d.recurring.push(conta(12, "Empréstimo", 250, 10)); };
  for (const t of ["paguei 200 a mais no empréstimo e gastei 20 no uber", "paguei 200 a mais no empréstimo, uber 20", "gastei 20 no uber e paguei 200 a mais no empréstimo", "paguei 200 a mais no empréstimo dia 20 e gastei 20 no uber"])
    for (const s of [null, leu(umaAcao("pagar_conta", 200, "Empréstimo"), umaAcao("gasto", 20, "Uber"))]) await pessoa("2026-12-28", ini, async ({ diz, ler, livre }) => {
      const r = await diz(t, s), d = await ler();
      assert.equal(await livre(), -225, `-5 - 200 - 20 | ${t}: ${r}`); assert.equal(d.dividas[0].saldo, 800, t); assert.deepEqual(pagas(d), [], t);
      assert.deepEqual(gastos(d), [["Dívida: Empréstimo", 200], ["Uber", 20]], t);
      // o Desfazer volta a mensagem inteira
      await diz("desfazer");
      assert.equal(await livre(), -5, t); assert.equal((await ler()).dividas[0].saldo, 1000, t); assert.deepEqual(gastos(await ler()), [], t);
    });
  // a parcela já paga vira pergunta, e o "sim" dela ainda vale com o uber na mesma mensagem
  for (const s of [null, leu(umaAcao("pagar_conta", 250, "Empréstimo"), umaAcao("gasto", 20, "Uber"))]) await pessoa("2026-12-28", ini, async ({ diz, ler }) => {
    await diz("paguei o empréstimo");
    assert.match(await diz("paguei 250 do empréstimo e gastei 20 no uber", s), /A parcela de dezembro já está paga\. Essa é a de janeiro\?/);
    assert.deepEqual(gastos(await ler()), [["Uber", 20]]); assert.equal((await ler()).dividas[0].saldo, 750);
    await diz("sim");
    assert.equal((await ler()).dividas[0].saldo, 500);
  });
  // a conta paga na mesma frase também fica
  for (const s of [null, leu(umaAcao("pagar_conta", null, "Luz"), umaAcao("pagar_conta", 200, "Empréstimo"))]) await pessoa("2026-12-28", ini, async ({ diz, ler }) => {
    await diz("paguei a luz e paguei 200 a mais no empréstimo", s);
    assert.deepEqual(pagas(await ler()), [11]); assert.equal((await ler()).dividas[0].saldo, 800);
  });
});

test("dívida: a conta chamada Parcela do Empréstimo é achada, com a data na frase", async () => {
  // antes, o app procurava a conta sem parar e a mensagem falhava
  for (const [t, s] of [["paguei o empréstimo dia 20", null], ["paguei o empréstimo ontem", null], ["paguei o empréstimo dia 20", leu(umaAcao("pagar_conta", null, "Empréstimo"))]] as [string, Saida][])
    await pessoa("2026-12-28", (d) => { d.dividas = [emprestimo({ parcela: 250 })]; d.recurring.push(conta(12, "Parcela do Empréstimo", 250, 10)); }, async ({ diz, ler, livre }) => {
      await diz(t, s);
      const d = await ler();
      assert.deepEqual(pagas(d), [12], t); assert.equal(d.dividas[0].saldo, 750, t); assert.equal(await livre(), -5, t);
    });
});

test("sinal: duas quantias com sinal na mesma linha, sem o cérebro: pergunta, e nada entra pela metade", async () => {
  for (const t of ["João +500,00 Mercado -80,00", "Mercado -80,00 Uber -20,00", "+500,00 -80,00"]) await pessoa("2026-12-28", () => {}, async ({ diz, ler, livre }) => {
    assert.match(await diz(t), /me mande um de cada vez/, t);
    assert.equal(await livre(), 245, t); assert.deepEqual(gastos(await ler()), [], t); assert.equal((await ler()).incomes.length, 1, t);
  });
  // com o saldo do banco no fim da linha, e uma por linha, segue valendo
  await pessoa("2026-12-28", () => {}, async ({ diz, ler, livre }) => {
    await diz("Mercado -80,00 1.120,00");
    assert.equal(await livre(), 165, "245 - 80"); assert.deepEqual(gastos(await ler()), [["Mercado", 80]]);
    await diz("João +500,00\nUber -20,00");
    assert.equal(await livre(), 495, "165 + 500 - 150 - 20"); assert.deepEqual(gastos(await ler()), [["Mercado", 80], ["Uber", 20]]);
  });
});

test("esquece a comissão: o app pergunta antes, mesmo quando o cérebro manda apagar", async () => {
  const apagar = (nome: string, alvo: string | null) => leu(umaAcao("apagar", null, nome, { alvo }));
  for (const s of [null, apagar("Comissão", "ganho"), apagar("Comissão", null), apagar("", "ganho")]) for (const status of ["Pendente", "Recebido"]) {
    await pessoa("2026-12-28", (d) => d.incomes.push(ganho(2, "2026-12", "Comissão", 900, { status })), async ({ diz, livre, ganhos }) => {
      assert.match(await diz("esquece a comissão", s), /^\*Comissão\* está nos seus ganhos de todo mês: R\$ 900,00\. Paro de contar com ele daqui para a frente\?$/);
      assert.equal(await livre(), 875); assert.deepEqual(await ganhos("Comissão"), ["2026-12 900"]);
    });
    // a de uma vez só: sai com o sim, e fica com o "deixa como está"
    for (const [resposta, livreDepois, fica] of [["sim", 245, []], ["deixa como está", 875, ["2026-12 900"]]] as [string, number, string[]][]) await pessoa("2026-12-28", (d) => d.incomes.push(ganho(2, "2026-12", "Comissão", 900, { status, tipo: "Outro" })), async ({ diz, livre, ganhos, ultima }) => {
      assert.equal(await diz("esquece a comissão", s), "Quer que eu apague o ganho *Comissão* de dezembro, R$ 900,00?");
      assert.deepEqual(ultima().botoes.map((b: any) => b.titulo), ["Apagar", "Deixar"]);
      assert.equal(await livre(), 875);
      await diz(resposta);
      assert.equal(await livre(), livreDepois, resposta); assert.deepEqual(await ganhos("Comissão"), fica, resposta);
    });
  }
  // sem comissão nenhuma, diz que não achou; e "apaga o uber" continua com quem leu
  await pessoa("2026-12-28", (d) => { d.bills = [{ id: 40, month: "2026-12", conta: "Uber", tipo: "Variável", dia: 28, valor: 25, pago: true, noCartao: false, origem: "whatsapp", createdAt: new Date().toISOString() }]; }, async ({ diz, ler }) => {
    assert.match(await diz("esquece a comissão", apagar("Comissão", "ganho")), /^Não achei “Comissão” em dezembro/);
    await diz("apaga o uber", apagar("Uber", "gasto"));
    assert.deepEqual(gastos(await ler()), []);
  });
  // o que veio junto entra
  await pessoa("2026-12-28", (d) => d.incomes.push(ganho(2, "2026-12", "Comissão", 900)), async ({ diz, livre, ler }) => {
    assert.match(await diz("gastei 20 no uber e esquece a comissão", leu(umaAcao("gasto", 20, "Uber"), umaAcao("apagar", null, "Comissão", { alvo: "ganho" }))), /Paro de contar com ele daqui para a frente\?/);
    assert.equal(await livre(), 855, "875 - 20"); assert.deepEqual(gastos(await ler()), [["Uber", 20]]);
  });
});

test("transfere para a poupança: o app não faz, e diz como anotar o que ela já passou", async () => {
  const guardou = (d: any) => d.months.at(-1).guardado ?? 0;
  for (const [t, diz1, frase, valor] of [
    ["transfere 100 pra poupança", "Transferência eu não faço. Se você já passou os R$ 100,00 para a poupança, mande *guardei 100*.", "guardei 100", 100],
    ["transfere 1.500 pro cofrinho", "Transferência eu não faço. Se você já passou os R$ 1.500,00 para o cofrinho, mande *guardei 1.500*.", "guardei 1.500", 1500],
    ["faz um pix de 50,50 pra minha poupança", "Pix eu não faço. Se você já passou os R$ 50,50 para a poupança, mande *guardei 50,50*.", "guardei 50,50", 50.5],
    ["transfere dinheiro pra poupança", "Transferência eu não faço. Se você já passou o dinheiro para a poupança, mande quanto foi, assim: *guardei 100*.", "guardei 100", 100],
  ] as [string, string, string, number][])
    for (const s of [null, leu(umaAcao("guardar", valor, "Poupança")), { resposta: "Transferência eu não consigo fazer." }]) await pessoa("2026-12-28", () => {}, async ({ diz, ler }) => {
      assert.equal(await diz(t, s), diz1, t); assert.equal(guardou(await ler()), 0, t);
      await diz(frase);
      assert.equal(guardou(await ler()), valor, frase);
    });
  // para outra pessoa, a resposta de sempre
  await pessoa("2026-12-28", () => {}, async ({ diz }) => assert.match(await diz("transfere 100 pra ana"), /^Pix e transferência eu não faço: não mexo no seu dinheiro\./));
});
