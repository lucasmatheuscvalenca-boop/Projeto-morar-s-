// O que o ensaio de conversa de 27/12 achou: o conselho contava a comissão que é da viagem; o salário atrasado ouvia "ainda não
// conto com ele", e o livre contava; "a luz eu ainda não paguei" pagava a luz; e quatro respostas tortas. Pessoa inventada, com o
// cérebro de mentira e sem ele. As contas estão feitas à mão ao lado de cada número.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ensaio-"));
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
const leu = (tipo: string, descricao: string, valor: number | null, mais = {}): Saida => ({ acoes: [{ tipo, valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais }] });
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const ganho = (id: number, month: string, descricao: string, valor: number, dia: number, status = "Recebido") => ({ id, month, descricao, tipo: descricao === "Salário" ? "Fixo" : "Outro", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia });

interface Fala { diz: (t: string, s?: Saida) => Promise<string>; ler: () => Promise<any>; livre: () => Promise<number>; pagas: () => Promise<string[]> }
let n = 0;
async function pessoa(hoje: string, ini: (d: any) => void, fn: (f: Fala) => Promise<void>): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const id = (await criarUsuario(`Pessoa ${++n}`, `ensaio${n}`, `senha-ensaio-${n}-123`)).usuario!.id, mes = hoje.slice(0, 7);
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-09-01T12:00:00Z"; d.settings.comecoEm = "2026-09-01T12:00:00Z"; d.settings.metaGuardar = 0; d.settings.semDicas = true;
      d.months = ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"].filter((k) => k <= mes).map((key) => ({ key, guardado: null }));
      d.incomes = []; d.recurring = [];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      ini(d);
    });
    await fn({
      // (se a leitura imitada estiver com o formato errado, o app assume calado: o aviso dele derruba o teste)
      diz: async (t, s = null) => { cerebro(s); const avisa = console.error, erros: string[] = []; if (s) console.error = (...x: unknown[]) => { erros.push(x.map(String).join(" ").slice(0, 200)); }; try { const r = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() }); assert.deepEqual(erros, [], t); return String(r.reply).replace(/\u00a0/g, " ").replace(/\*/g, ""); } finally { console.error = avisa; cerebro(null); } },
      ler: readDoc,
      livre: async () => livreDoMes((await getComputed(hoje)).c.overview.atual!).livre,
      pagas: async () => { const d: any = await readDoc(); return d.recurringPaid.filter((p: any) => p.pago && p.month === mes).map((p: any) => d.recurring.find((r: any) => r.id === p.recurringId).conta).sort(); },
    });
  });
}

// ── 1. a comissão que ela já disse que é da viagem ──
/** Dezembro: 2.800 de salário (já caiu) menos 2.510 do aluguel e 400 da escola: faltam 110. A comissão de 800 cai dia 30. */
const comComissao = (para: string | null, mais?: (d: any) => void) => (d: any) => {
  d.incomes = [...["2026-09", "2026-10", "2026-11"].flatMap((m, k) => [ganho(20 + k, m, "Salário", 2800, 5), ganho(30 + k, m, "Comissão", 800, 30)]), ganho(1, "2026-12", "Salário", 2800, 5)];
  d.recurring = [conta(10, "Aluguel", 2510, 20), conta(11, "Escola da filha", 400, 22)];
  d.fontes = [{ id: "f1", nome: "Comissão", dias: [30], de: 800, ate: 800 }];
  if (para) d.separa = { em: "2026-12-01T12:00:00Z", grupos: ["Filha"], ganhos: [{ nome: "Comissão", para }] };
  mais?.(d);
};
const AIR_FRYER = "posso comprar uma air fryer de 450?";
test("compra: a comissão que ainda vai cair e já é da viagem (ou da reserva) não entra no conselho, e a resposta diz", async () => {
  let semDono = "";
  await pessoa("2026-12-12", comComissao(null), async ({ diz, livre }) => {
    assert.equal(await livre(), -110);
    semDono = await diz(AIR_FRYER);
    assert.match(semDono, /30\/12: Comissão, \+R\$ 800,00/, "sem dono, conta com ela, como sempre");
    assert.doesNotMatch(semDono, /não contei com ela/);
  });
  for (const [para, frase] of [["viagem", "A comissão do dia 30 é para a viagem: não contei com ela."], ["reserva", "A comissão do dia 30 é para guardar: não contei com ela."], ["mercado e gasolina", "A comissão do dia 30 é para mercado e gasolina: não contei com ela."]])
    for (const recebe of [undefined, "comissao"]) for (const s of [null, leu("posso_gastar", "Air fryer", 450)]) await pessoa("2026-12-12", comComissao(para, (d) => { if (recebe) d.settings.recebe = recebe; }), async ({ diz, livre }) => {
      const r = await diz(AIR_FRYER, s);
      assert.ok(r.includes(frase), `${para} ${recebe}: ${r}`);
      // 2.800 - 2.910 em todos os meses: sem a comissão, não há de onde tirar
      assert.match(r, /^Agora não cabe, nem parcelado\./, `${para} ${recebe}: ${r}`);
      assert.doesNotMatch(r, /Comissão, \+|contando com a comissão|Conta com a comissão/, `${para} ${recebe}: ${r}`);
      assert.doesNotMatch(r, /^.*(?:espere|melhor é em).*$/im, `${para} ${recebe}: ${r}`);
      // e é isso mesmo que acontece quando ela cai: o livre não sobe
      await diz("recebi 800 de comissão");
      assert.equal(await livre(), -110, `${para} ${recebe}`);
    });
  // ela não disse o dia em que cai: a resposta também não diz um
  await pessoa("2026-12-12", comComissao("viagem", (d) => { d.fontes[0].dias = []; }), async ({ diz }) => assert.match(await diz(AIR_FRYER), /\nA comissão é para a viagem: não contei com ela\./));
  // parcelado também: 3 x 100 não cabem em meses de -110
  await pessoa("2026-12-12", comComissao("viagem"), async ({ diz }) => assert.match(await diz("posso comprar um tênis de 300 em 3x?"), /^Agora não cabe, nem parcelado\.[^]*A comissão do dia 30 é para a viagem: não contei com ela\./));
  // para o aluguel, ela continua contando: o aluguel já está saindo do mês, e tirar os dois descontaria duas vezes
  await pessoa("2026-12-12", comComissao("aluguel"), async ({ diz, livre }) => {
    assert.equal(await diz(AIR_FRYER), semDono);
    await diz("recebi 800 de comissão");
    assert.equal(await livre(), 690, "-110 + 800");
  });
  // o aluguel deste mês já pago: quando ela cair, fica no livre, e conta inteira
  await pessoa("2026-12-22", comComissao("aluguel", (d) => { d.recurringPaid = [{ recurringId: 10, month: "2026-12", pago: true }]; }), async ({ diz }) => { const r = await diz(AIR_FRYER); assert.match(r, /30\/12: Comissão, \+R\$ 800,00/, r); assert.doesNotMatch(r, /não contei com ela/, r); });
  // para a filha: 400 pagam a escola, que já está no mês, e os outros 400 são só dela
  await pessoa("2026-12-12", comComissao("filha"), async ({ diz, livre }) => {
    const r = await diz(AIR_FRYER);
    assert.match(r, /30\/12: Comissão, \+R\$ 400,00/, r);
    assert.ok(r.includes("A comissão do dia 30 é para a filha: contei só os R$ 400,00 que pagam conta."), r);
    await diz("recebi 800 de comissão");
    assert.equal(await livre(), 290, "-110 + 400");
  });
});
test("compra: quem tem livre e pergunta do jantar não ouve falar da comissão, e a lista do que tem a receber não promete o livre", async () => {
  const folgada = (d: any) => { d.recurring = [conta(10, "Aluguel", 1300, 20)]; };
  await pessoa("2026-12-12", comComissao("viagem", folgada), async ({ diz }) => {
    assert.doesNotMatch(await diz("posso jantar fora por 40?"), /comissão/i);
    assert.match(await diz("posso comprar uma TV de 1.200?"), /A comissão do dia 30 é para a viagem: não contei com ela\./);
    assert.match(await diz("o que tenho a receber?"), /Comissão: dia 30, uns R\$ 800,00\nNão entra no livre: você já me disse para onde vai\./);
  });
  await pessoa("2026-12-12", comComissao(null), async ({ diz }) => assert.match(await diz("o que tenho a receber?"), /Entra no livre quando cair\./));
});

// ── 2. o salário atrasado ──
/** Janeiro: 2.800 por cair menos 1.300, 180 e 90: livre de 1.230. */
const salarioPorCair = (d: any) => { d.incomes = [ganho(1, "2027-01", "Salário", 2800, 5, "Pendente")]; d.recurring = [conta(10, "Aluguel", 1300, 10), conta(11, "Luz", 180, 15), conta(12, "Academia", 90, 20)].map((x) => ({ ...x, inicio: "2027-01-01" })); };
const ATRASOU = "Entendi. O livre de janeiro já conta com o salário, então segura até ele cair. A primeira conta é o aluguel, dia 10.";
test("salário atrasado: o livre já conta com ele, e a resposta diz para segurar", async () => {
  for (const t of ["o salario nao caiu ainda", "o salario nao recebi ainda", "ainda nao recebi o salario", "minha empresa atrasou o salario", "o salario vai atrasar esse mes", "ainda nao me pagaram o salario"])
    for (const s of [null, leu("ganho_fixo", "Salário", null)]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, livre, ler }) => {
      assert.equal(await diz(t, s), ATRASOU, t);
      assert.equal(await livre(), 1230); assert.equal((await ler()).incomes[0].dia, 5);
    });
  for (const t of ["a encomenda nao recebi", "o pagamento da luz atrasou"]) await pessoa("2027-01-05", salarioPorCair, async ({ diz }) => assert.doesNotMatch(await diz(t), /segura até ele cair/, t));
  // sem conta por vencer, só a primeira parte; vencida, diz desde quando
  await pessoa("2027-01-05", (d) => { salarioPorCair(d); d.recurring = []; }, async ({ diz }) => assert.equal(await diz("o salario nao caiu ainda"), "Entendi. O livre de janeiro já conta com o salário, então segura até ele cair."));
  await pessoa("2027-01-12", salarioPorCair, async ({ diz }) => assert.match(await diz("o salario nao caiu ainda"), /segura até ele cair\. A primeira conta é o aluguel, que venceu dia 10\.$/));
  // o que varia continua fora do livre, e a frase de antes vale para ele
  await pessoa("2027-01-05", (d) => { salarioPorCair(d); d.fontes = [{ id: "f1", nome: "Comissão", dias: [20], de: 500, ate: 900 }]; }, async ({ diz }) => assert.match(await diz("a comissao nao caiu ainda"), /ainda não conto com comissão/i));
  // já marcado como recebido: o livre conta com ele, e dizer que não conta era mentira
  await pessoa("2027-01-05", (d) => { salarioPorCair(d); d.incomes[0].status = "Recebido"; }, async ({ diz }) => { const r = await diz("o salario nao caiu ainda"); assert.match(r, /o salário de janeiro está como recebido, e o livre conta com ele/); assert.doesNotMatch(r, /não conto/); });
});
test("salário com dia novo: guarda o dia com o valor já cadastrado, só naquele mês, e o desfazer volta", async () => {
  for (const t of ["o salario so vai cair dia 8", "minha chefe falou que o salario so vai cair dia 8 esse mes", "o salário atrasou, só dia 8"])
    for (const s of [null, leu("ganho_fixo", "Salário", null, { dia: 8 }), leu("ganho_fixo", "Salário", null, { data: "2027-01-08" }), { resposta: "Certo, espero até o dia 8." }]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, livre, ler }) => {
      const r = await diz(t, s);
      assert.match(r, /Salário de janeiro: R\$ 2\.800,00, dia 8\. Quando cair, mande recebi salário\./, `${t}: ${r}`);
      const de = async (mes: string) => (await ler()).incomes.filter((i: any) => i.month === mes && i.descricao === "Salário").map((i: any) => [i.ganhoManual, i.dia, i.status]);
      assert.deepEqual(await de("2027-01"), [[2800, 8, "Pendente"]], t); assert.equal(await livre(), 1230, t);
      for (const [, dia] of await de("2027-02")) assert.equal(dia, 5, "o de fevereiro fica no dia de sempre");
      await diz("desfazer");
      assert.deepEqual(await de("2027-01"), [[2800, 5, "Pendente"]], t);
    });
  // do jeito que só o cérebro entende: ele manda o dia, sem o valor
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => { await diz("minha chefe disse q o pagamento foi pro dia 8", leu("ganho_fixo", "Salário", null, { dia: 8 })); assert.deepEqual([(await ler()).incomes[0].ganhoManual, (await ler()).incomes[0].dia], [2800, 8]); });
  // "agora cai dia 8" é o dia de todo mês, e o dia do mercado não é do salário
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => { await diz("o salario agora cai dia 8"); assert.equal((await ler()).settings.diaFixo, 8); });
  for (const t of ["so vou no mercado dia 8", "o pagamento da luz atrasou, só dia 8", "minha mae so vai receber dia 8"]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => { await diz(t); assert.deepEqual([(await ler()).incomes[0].dia, (await ler()).settings.diaFixo === 8], [5, false], t); });
});

// ── 3. "não paguei" nunca paga ──
test("\"a luz eu ainda não paguei\", em qualquer ordem, não marca a luz como paga", async () => {
  for (const t of ["a luz eu ainda nao paguei", "a luz nao paguei", "a luz eu nao paguei ainda viu", "ainda nao paguei a luz", "a luz ainda nao foi paga", "a luz eu ainda não consegui pagar"]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas, livre }) => {
    const r = await diz(t);
    assert.deepEqual(await pagas(), [], `${t}: ${r}`); assert.doesNotMatch(r, /Paga:/, t); assert.match(r, /luz/i, t); assert.equal(await livre(), 1230, t);
  });
  for (const t of ["paguei a luz, mas nao paguei a academia", "nao paguei a academia mas paguei a luz", "paguei a luz, a academia ainda nao paguei"]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas }) => { const r = await diz(t); assert.deepEqual(await pagas(), ["Luz"], `${t}: ${r}`); });
  for (const t of ["nao paguei a luz nem a academia", "paguei tudo menos a luz"]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas }) => { await diz(t); assert.deepEqual(await pagas(), [], t); });
  for (const t of ["os 100 eu ainda nao guardei", "o tenis de 200 eu nao comprei"]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, livre, ler }) => { await diz(t); assert.equal(await livre(), 1230, t); assert.equal((await ler()).bills.length, 0, t); });
  // quem pagou continua pagando
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas }) => { await diz("paguei a luz"); assert.deepEqual(await pagas(), ["Luz"]); });
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas }) => { await diz("a luz eu ja paguei"); assert.deepEqual(await pagas(), ["Luz"]); });
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas }) => { await diz("paguei a luz e a academia"); assert.deepEqual(await pagas(), ["Academia", "Luz"]); });
});

// ── 4. o nome da conta de todo ano ──
test("\"todo ano em janeiro eu pago o ipva, deu 1150\" cadastra o IPVA, com esse nome", async () => {
  for (const [t, nome] of [["todo ano em janeiro eu pago o ipva, deu 1150", "IPVA"], ["todo ano em janeiro eu pago o ipva uns 1150", "IPVA"], ["todo ano tem o ipva do carro em janeiro, 1150", "IPVA do carro"], ["o seguro do carro deu 1150 por ano, em janeiro", "Seguro do carro"]])
    for (const s of [null, leu("conta_fixa", nome.replace(/ do carro$/, ""), 1150)]) await pessoa("2026-12-28", () => {}, async ({ diz, ler }) => {
      await diz(t, s);
      assert.deepEqual((await ler()).recurring.map((r: any) => [r.conta, r.valor]), [[nome, 1150]], t);
    });
  const { comContaDoAno } = await import("../src/lib/contaDoAno");
  const fixa = (nome: string, mais = {}) => ({ kind: "contaFixa" as const, conta: nome, valor: 1150, dia: null, parcelas: null, ...mais });
  assert.deepEqual(comContaDoAno([fixa("IPVA")], [fixa("Ipva que chegou", { anual: "2027-01" })]), [fixa("IPVA", { anual: "2027-01" })], "o nome limpo de quem leu vale");
});

// ── 5. "quem é você?" no WhatsApp ──
test("\"oi, quem é você?\" responde quem é, e não o menu; \"oi\" e \"menu\" continuam como eram", async () => {
  const { tipoDeConversa } = await import("../src/lib/zapUi"), { responderConversa } = await import("../src/lib/zapResposta");
  for (const t of ["oi, quem é você?", "Quem é vc", "vc é quem?"]) assert.equal(tipoDeConversa(t), "quem", t);
  for (const [t, tipo] of [["oi", "oi"], ["menu", "ajuda"], ["ajuda", "ajuda"], ["quem me deve?", null]] as const) assert.equal(tipoDeConversa(t), tipo, t);
  const cfg = { token: "t", appSecret: null, phoneNumberId: "PN", wabaId: null, appId: null, allowedNumber: null, verifyToken: null, pin: null, apiVersion: "v21.0" }, mandou: any[] = [];
  await pessoa("2027-01-05", salarioPorCair, async () => {
    globalThis.fetch = (async (_: unknown, init?: RequestInit) => { mandou.push(JSON.parse(String(init!.body))); return new Response(JSON.stringify({ messages: [{ id: "w" }] }), { status: 200 }); }) as typeof fetch;
    try { assert.equal(await responderConversa(cfg, "5500000000000", "oi, quem é você?"), true); } finally { cerebro(null); }
  });
  assert.equal(mandou.length, 1);
  assert.equal(mandou[0].interactive.body.text, "Sou o Meu Banqueiro. Você me conta o que gasta e recebe, e eu te digo quanto ainda dá para gastar.\nExperimente mandar: *mercado 45*.");
  assert.doesNotMatch(JSON.stringify(mandou), /Escolha um assunto/);
});

// ── 6. a pergunta do salário continua de pé ──
test("\"paguei a luz e a academia\", com \"É o salário de janeiro?\" no ar: paga as duas, e a pergunta volta no fim", async () => {
  const jaRecebeu = (d: any) => { d.incomes = [ganho(1, "2026-12", "Salário", 2800, 5)]; d.recurring = [conta(10, "Aluguel", 1300, 10), conta(11, "Luz", 180, 28), conta(12, "Academia", 90, 28)]; };
  for (const s of [null, leu("recebimento", "Salário", 2800)]) await pessoa("2026-12-28", jaRecebeu, async ({ diz, pagas, ler }) => {
    assert.match(await diz("recebi 2800 de salario", s), /Esse é o salário de janeiro/);
    const r = await diz("paguei a luz e a academia");
    assert.deepEqual(await pagas(), ["Academia", "Luz"]);
    assert.match(r, /Ainda não anotei os R\$ 2\.800,00\. É o salário de janeiro, que caiu antes\?$/, r);
    await diz("sim");
    assert.deepEqual((await ler()).incomes.filter((i: any) => i.descricao === "Salário" && i.month === "2027-01").map((i: any) => [i.ganhoManual, i.status]), [[2800, "Recebido"]]);
  });
});

// ── 7. o dia que ela disse, e "Hoje não cabe" ──
test("pizza no sábado: a conta é a do dia dela, e não a de hoje", async () => {
  // dezembro recebido, 1.570 de contas pagas: livre de 1.230 nos 4 dias que faltam. Janeiro: 2.800 - 1.570 = 1.230 em 31 dias
  const dez = (d: any) => { d.incomes = [ganho(1, "2026-12", "Salário", 2800, 5)]; d.recurring = [conta(10, "Aluguel", 1300, 10), conta(11, "Luz", 180, 28), conta(12, "Academia", 90, 28)]; };
  const pizza = leu("posso_gastar", "Pizza", 80);
  await pessoa("2026-12-28", dez, async ({ diz }) => {
    // 28/12/2026 é segunda: o sábado é 2/1
    const sabado = await diz("e se eu pedir uma pizza de 80 no sábado?", pizza);
    assert.match(sabado, /^Dá, no livre de janeiro\.\n/, sabado);
    assert.match(sabado, /Livre de janeiro: R\$ 1\.230,00 \(R\$ 39,68 por dia\)/, "1.230 / 31"); assert.match(sabado, /Depois desse gasto: R\$ 1\.150,00/);
    assert.match(sabado, /Dia 2 já é janeiro/); assert.doesNotMatch(sabado, /para hoje/);
    for (const t of ["e se eu pedir uma pizza de 80 na quarta?", "e se eu pedir uma pizza de 80 amanhã?"]) { const r = await diz(t, pizza); assert.match(r, /^Cabe no livre do mês\./, `${t}: ${r}`); assert.doesNotMatch(r, /para hoje/, t); }
    for (const t of ["e se eu pedir uma pizza de 80?", "e se eu pedir uma pizza de 80 hoje?", "e se eu pedir uma pizza de 80 na segunda?"]) assert.match(await diz(t, pizza), /^Dá\. Ainda sobram R\$ [\d,]+ para hoje\./, t);
    assert.match(await diz("e se eu pedir uma pizza de 1.300 no sábado?", leu("posso_gastar", "Pizza", 1300)), /^Não cabe no livre de janeiro\.[^]*Passaria: R\$ 70,00/, "1.300 - 1.230");
  });
});

// ── 8. quem lê só conversa, e nada muda: a resposta não promete o que não foi feito ──
/** Janeiro, dia 12: salário na conta; a luz de 180 paga ou não. Livre de 1.230 (2.800 - 1.300 - 180 - 90). */
const janeiro = (luz: boolean, guardado: number | null = null) => (d: any) => { salarioPorCair(d); d.incomes[0].status = "Recebido"; if (luz) d.recurringPaid = [{ recurringId: 11, month: "2027-01", pago: true }]; d.months.find((m: any) => m.key === "2027-01").guardado = guardado; };
const guardadoDe = async (ler: () => Promise<any>) => (await ler()).months.find((m: any) => m.key === "2027-01").guardado ?? 0;
test("\"não paguei a luz\", com o cérebro só conversando: a luz volta para em aberto, e \"já paguei a luz\" paga", async () => {
  for (const [t, resposta] of [["não paguei a luz", "Entendi! A luz fica em aberto, vence dia 15."], ["não paguei a luz", "Ainda não mexi em nada. Me diz com outras palavras?"], ["a luz eu ainda não paguei", "Tudo bem, fica em aberto."], ["ops, não paguei a luz não", "Entendi, em aberto."], ["não paguei a luz nem a academia", "Certo, as duas ficam em aberto."]])
    await pessoa("2027-01-12", janeiro(true), async ({ diz, pagas }) => {
      assert.deepEqual(await pagas(), ["Luz"]);
      const r = await diz(t, { resposta });
      assert.deepEqual(await pagas(), [], `${t}: ${r}`); assert.match(r, /^Voltei Luz de janeiro para em aberto: R\$ 180,00/, `${t}: ${r}`);
      await diz("desfazer"); assert.deepEqual(await pagas(), ["Luz"], t);
    });
  // com o que mais ele guardou da mesma mensagem, também
  await pessoa("2027-01-12", janeiro(true), async ({ diz, pagas, ler }) => { await diz("não paguei a luz", { resposta: "Certo, fica em aberto. Eu te pergunto dia 15.", retorno: { data: "2027-01-15", pergunta: "Já pagou a luz?" } }); assert.deepEqual(await pagas(), []); assert.match(JSON.stringify(await ler()), /Já pagou a luz\?/); });
  for (const t of ["já paguei a luz", "a luz eu já paguei", "a luz já tá paga"]) await pessoa("2027-01-12", janeiro(false), async ({ diz, pagas }) => { const r = await diz(t, { resposta: "Boa! Menos uma." }); assert.deepEqual(await pagas(), ["Luz"], `${t}: ${r}`); assert.match(r, /^Paga: Luz · R\$ 180,00/, r); });
  // o que já está como ela disse não muda, e a conversa é a do cérebro; a conta que não é daqui também
  for (const [luz, t, resposta] of [[false, "não paguei a luz", "Tudo bem, ela vence dia 15."], [true, "já paguei a luz", "Boa! Menos uma."], [false, "já paguei a luz do vizinho", "Que gentileza a sua. Quanto foi?"], [false, "não paguei a van da escola", "Quanto é a van?"], [false, "acho que já paguei a luz", "Quer que eu marque como paga?"]] as const)
    await pessoa("2027-01-12", janeiro(luz), async ({ diz, pagas }) => { assert.equal(await diz(t, { resposta }), resposta, t); assert.deepEqual(await pagas(), luz ? ["Luz"] : [], t); });
  // duas com o mesmo nome: a pergunta dele vale mais que o palpite do app
  await pessoa("2027-01-12", (d) => { janeiro(false)(d); d.recurring[1].conta = "Luz de casa"; d.recurring[2].conta = "Luz da loja"; }, async ({ diz, pagas }) => { assert.equal(await diz("já paguei a luz", { resposta: "Qual delas, a de casa ou a da loja?" }), "Qual delas, a de casa ou a da loja?"); assert.deepEqual(await pagas(), []); });
});
test("\"não guardei os 100\" tira os 100 do guardado, com e sem o cérebro, e \"guardei 100\" guarda", async () => {
  for (const s of [null, { resposta: "Sem problema, os 100 voltam para o livre." }, { resposta: "Entendi, tirei os 100 do guardado." }]) for (const t of ["não guardei os 100", "os 100 eu não guardei", "ops, não guardei 100"])
    await pessoa("2027-01-12", janeiro(false), async ({ diz, livre, ler }) => {
      await diz("guardei 200"); await diz("guardei 100");
      assert.equal(await livre(), 930, "1.230 - 300");
      assert.match(await diz(t, s), /^Tirei do guardado: R\$ 100,00\. Restam R\$ 200,00 guardados\.\n/, t);
      assert.equal(await guardadoDe(ler), 200, t); assert.equal(await livre(), 1030, t);
      await diz("desfazer"); assert.equal(await guardadoDe(ler), 300, t);
    });
  // não há 100 anotados, ou ela ainda vai guardar: nada sai, e ninguém diz que saiu
  for (const [tem, t, resposta] of [[300, "não guardei os 100", "Entendi, tirei os 100 do guardado."], [null, "não guardei os 100", "Beleza, tirei os 100."], [100, "ainda não guardei os 100", "Sem pressa."]] as const)
    await pessoa("2027-01-12", janeiro(false, tem), async ({ diz, ler }) => { assert.doesNotMatch(await diz(t, { resposta }), /tirei/i, t); assert.equal(await guardadoDe(ler), tem ?? 0, t); });
  await pessoa("2027-01-12", janeiro(false), async ({ diz, livre }) => { assert.match(await diz("guardei 100", { resposta: "Boa! 100 guardados." }), /^Guardado: R\$ 100,00/); assert.equal(await livre(), 1130); });
  await pessoa("2027-01-12", janeiro(false), async ({ diz, livre }) => { assert.match(await diz("recebi 200 do João", { resposta: "Que bom, os 200 entraram!" }), /^Novo ganho: R\$ 200,00 · João/); assert.equal(await livre(), 1430); });
  await pessoa("2027-01-12", janeiro(false), async ({ diz, livre }) => { assert.equal(await diz("recebi 200 do João", { resposta: "Foi o que ele te devia?" }), "Foi o que ele te devia?"); assert.equal(await livre(), 1230); });
});

// ── 9. "paguei a luz, mas não a academia" ──
test("\"paguei a luz, mas não a academia\", com vírgula e sem o cérebro, paga só a luz", async () => {
  for (const t of ["paguei a luz, mas não a academia", "paguei a luz mas não a academia", "paguei a luz, só que não a academia", "paguei a luz, porém a academia não", "não paguei a academia, mas paguei a luz"])
    await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas }) => { const r = await diz(t); assert.deepEqual(await pagas(), ["Luz"], `${t}: ${r}`); });
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, pagas }) => { await diz("paguei a luz, e a academia"); assert.deepEqual(await pagas(), ["Academia", "Luz"]); });
});

// ── 10. o dia é do salário, e no mês que ela disse ──
test("salário atrasado: o dia de outra coisa na mesma frase não vira o dia dele", async () => {
  for (const t of ["só vou pagar o aluguel dia 18 porque o salário atrasou", "o salário atrasou, a comissão cai dia 20", "o salário atrasou, me lembra dia 8", "o salário atrasou, vou no banco dia 8", "o salário atrasou e o aluguel vence dia 10", "o salário atrasou, só vou pagar dia 18"])
    for (const s of [null, { resposta: "Entendi. Segura até ele cair." }]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => {
      const r = await diz(t, s), d = await ler();
      assert.doesNotMatch(r, /Salário de janeiro: R\$/, t); if (s) assert.equal(r, s.resposta, t);
      assert.deepEqual(d.incomes.filter((i: any) => i.descricao === "Salário").map((i: any) => i.dia), [5], t);
    });
  // e o dia que é dele continua valendo, dito de outros jeitos
  for (const t of ["o salário não caiu, minha chefe disse que só dia 8", "o salário atrasou, vão pagar só dia 8", "só vai cair dia 8 o salário", "o salário foi adiado para o dia 8", "a empresa só vai depositar o salário dia 8"])
    await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => { assert.match(await diz(t), /Salário de janeiro: R\$ 2\.800,00, dia 8\./, t); assert.equal((await ler()).incomes[0].dia, 8, t); });
});
test("\"só vai cair dia 8 de fevereiro\" é fevereiro, com e sem o cérebro", async () => {
  for (const t of ["o salário só vai cair dia 8 de fevereiro", "o salário só vai cair dia 8 do mês que vem", "em fevereiro o salário só vai cair dia 8"])
    for (const s of [null, leu("ganho_fixo", "Salário", null, { data: "2027-02-08" }), leu("ganho_fixo", "Salário", null, { dia: 8 }), { resposta: "Certo, dia 8 de fevereiro." }]) await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => {
      assert.match(await diz(t, s), /Salário de fevereiro: R\$ 2\.800,00, dia 8\./, t);
      const de = async (mes: string) => (await ler()).incomes.filter((i: any) => i.month === mes && i.descricao === "Salário").map((i: any) => i.dia);
      assert.deepEqual([await de("2027-01"), await de("2027-02")], [[5], [8]], t);
    });
  // o mês que só o cérebro entendeu também vale
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => { await diz("minha chefe disse q o pagamento foi pro outro mes, dia 8", leu("ganho_fixo", "Salário", null, { data: "2027-02-08" })); const s = (await ler()).incomes.filter((i: any) => i.descricao === "Salário").map((i: any) => [i.month, i.dia]).slice(0, 2); assert.deepEqual(s, [["2027-01", 5], ["2027-02", 8]]); });
  // o que a frase diz de fevereiro depois do dia não é o mês dele
  await pessoa("2027-01-05", salarioPorCair, async ({ diz, ler }) => { await diz("o salário só vai cair dia 8, em fevereiro volta ao normal"); assert.equal((await ler()).incomes[0].dia, 8); });
});

// ── 11. quem vive só de comissão ──
test("compra: quem vive só de comissão e já disse para onde ela vai espera o dia dela, e não ouve \"mande quanto você ganha\"", async () => {
  const soComissao = (para: string, dias = [20]) => (d: any) => { d.recurring = [conta(10, "Aluguel", 1300, 25), conta(11, "Luz", 180, 25)]; d.fontes = [{ id: "f1", nome: "Comissão", dias, de: 3000, ate: 3000 }]; d.separa = { em: "2026-12-01T12:00:00Z", grupos: [], ganhos: [{ nome: "Comissão", para }] }; };
  for (const [para, vai] of [["mercado", "é para o mercado"], ["viagem", "é para a viagem"], ["reserva", "é para guardar"]])
    for (const s of [null, leu("posso_gastar", "Air fryer", 600)]) await pessoa("2027-01-12", soComissao(para), async ({ diz }) => {
      const r = await diz("posso comprar uma air fryer de 600?", s);
      assert.equal(r, `Ainda não consigo dizer se air fryer (R$ 600,00) cabe. A comissão do dia 20 ${vai}: espere ela cair para ver o que sobra.`);
    });
  await pessoa("2027-01-12", soComissao("mercado", []), async ({ diz }) => assert.match(await diz("posso comprar uma air fryer de 600?"), /A comissão é para o mercado: espere ela cair para ver o que sobra\.$/));
  for (const t of ["posso comer uma pizza de 80 hoje?", "quero juntar 5000 até julho"]) await pessoa("2027-01-12", soComissao("viagem"), async ({ diz }) => { const r = await diz(t); assert.match(r, /espere ela cair/, `${t}: ${r}`); assert.doesNotMatch(r, /mande quanto você ganha/, t); });
  // quem não contou nada continua ouvindo o que falta
  await pessoa("2027-01-12", (d) => { d.recurring = [conta(10, "Aluguel", 1300, 25)]; }, async ({ diz }) => assert.match(await diz("posso comprar uma air fryer de 600?"), /mande quanto você ganha/));
});

// ── 12. a rede: ela contou o que aconteceu, com o valor, e quem leu só comentou ──
// O certo, escrito à mão: "g 40" é gasto de 40; "e 200" entrou; "p 190" é a luz paga por 190; "s 100" guardado; "m 50" emprestado.
const ANOTA: [string, string][] = [
  ["gastei 40 com o João no bar", "g 40"], ["40 no bar", "g 40"], ["uber 25", "g 25"], ["ontem o jantar com a Ana saiu 90", "g 90"], ["a corrida pro aeroporto deu 62", "g 62"],
  ["o conserto do chuveiro custou 120", "g 120"], ["comprei um fone de 80", "g 80"], ["paguei 35 no estacionamento do shopping", "g 35"], ["torrei 150 em roupa ontem", "g 150"], ["acabei de gastar 18 na padaria", "g 18"],
  ["fui no mercado e gastei 212,40", "g 212.4"], ["levei meu filho no dentista e paguei 200", "g 200"], ["dei 50 de presente pra minha sobrinha", "g 50"], ["almocei com o pessoal do trabalho, 42 reais", "g 42"], ["gastei 30 no uber e 45 no almoço", "g 30+45"],
  ["já paguei a luz, foi 190", "p 190"], ["recebi 200 do João", "e 200"], ["caiu 350 de um freela", "e 350"], ["entrou 500 da venda do sofá", "e 500"], ["vendi minha bicicleta por 400", "e 400"],
  ["ganhei 100 da minha avó", "e 100"], ["guardei 100", "s 100"], ["guardei 150 na poupança hoje", "s 150"], ["emprestei 50 pro Bruno", "m 50"], ["abasteci 100 hoje cedo", "g 100"],
  ["pedi uma pizza, deu 68", "g 68"], ["nossa, gastei 90 na farmácia", "g 90"], ["hoje foi caro, 75 no almoço", "g 75"], ["fiz as unhas, 45", "g 45"], ["passei no posto e coloquei 80 de gasolina", "g 80"],
];
/** Nada anotado, e com o cérebro a conversa é a dele. "vou gastar 40 sábado" é gasto previsto, e não gasto de hoje. */
const NAO_ANOTA: [string, string][] = [
  ["posso gastar 40?", ""], ["quanto gastei no bar?", ""], ["será que gastei mais de 200 no mercado?", ""], ["se eu gastar 40 no bar ainda dá?", ""], ["se eu gastar 40", ""],
  ["queria comprar um tênis de 300", ""], ["tô pensando em comprar um fone de 80", ""], ["não gastei 40 no bar", ""], ["não paguei os 200 do dentista", ""], ["nem gastei os 50 que separei", ""],
  ["quase gastei 300 num tênis", ""], ["ano passado gastei 40 mil no carro", ""], ["em 2019 paguei 900 de aluguel", ""], ["quando eu era solteiro gastava 200 por mês", ""], ["o João gastou 40 no bar", ""],
  ["minha irmã recebeu 2000", ""], ["meu pai pagou 500 no conserto do carro dele", ""], ["o tênis custa 300", ""], ["vi um tênis por 300 na vitrine", ""], ["o ingresso tá 120", ""],
  ["a gasolina tá 6,20", ""], ["hoje foi um dia bom", ""], ["obrigado, você ajudou muito", ""], ["tô cansado de trabalhar 10 horas por dia", ""], ["meu filho fez 8 anos", ""],
  ["a reunião é às 15", ""], ["corri 5 km hoje", ""], ["vou gastar 40 sábado", "previsto 40"], ["ia gastar 100 mas desisti", ""], ["gostaria de guardar 100 por mês", ""],
];
const COMENTA = { resposta: "Eita, o bar tava animado!" };
/** o que ficou anotado, no jeito da tabela */
const oQueFicou = (d: any): string => {
  const g = d.bills.filter((b: any) => !b.previsto).map((b: any) => b.valor), prev = d.bills.filter((b: any) => b.previsto).map((b: any) => b.valor), e = d.incomes.slice(1).map((i: any) => i.ganhoManual), guardado = d.months.find((m: any) => m.key === "2027-01").guardado;
  const luz = d.recurringPaid.some((p: any) => p.pago) ? d.recurring[1].valoresMes?.["2027-01"] ?? 180 : 0, m = (d.emprestimos ?? []).map((x: any) => x.valor);
  return [g.length && `g ${g.join("+")}`, prev.length && `previsto ${prev.join("+")}`, e.length && `e ${e.join("+")}`, luz && `p ${luz}`, guardado && `s ${guardado}`, m.length && `m ${m.join("+")}`].filter(Boolean).join(" ");
};
/** cada frase começa do mesmo ponto: a luz em aberto, e nada anotado hoje */
async function frases(xs: [string, string][], como: (certo: string, frase: string) => Saida, confere: (frase: string, certo: string, ficou: string, resposta: string) => void) {
  await pessoa("2027-01-12", janeiro(false), async ({ diz, ler }) => {
    const { mutate } = await import("../src/lib/store"), inicio = JSON.stringify(await ler());
    for (const [frase, certo] of xs) {
      await mutate((d: any) => { for (const k of Object.keys(d)) delete d[k]; Object.assign(d, JSON.parse(inicio)); });
      const r = await diz(frase, como(certo, frase));
      confere(frase, certo, oQueFicou(await ler()), r);
    }
  });
}
test("a rede: das 30 frases que contam um valor que já andou, nenhuma some, com o cérebro só comentando, com a ação dele e sem ele", async () => {
  const anotou = (como: string) => (frase: string, certo: string, ficou: string, r: string) => { assert.equal(ficou, certo, `${como}: ${frase}: ${r}`); assert.doesNotMatch(r, /animado/, frase); assert.match(r, /^(?:Anotado|Paga|Novo ganho|Guardado): /, `${como}: ${frase}`); };
  await frases(ANOTA, () => COMENTA, anotou("só comentou"));
  await frases(ANOTA, () => null, anotou("sem o cérebro"));
  // com a ação dele, uma vez só (e o comentário dele pode ir antes do recibo)
  const tipo: Record<string, string> = { g: "gasto", e: "recebimento", p: "pagar_conta", s: "guardar" };
  await frases(ANOTA.filter(([, c]) => !c.startsWith("m")), (certo, frase) => ({ ...COMENTA, acoes: certo.slice(2).split("+").flatMap((v, i) => (leu(tipo[certo[0]], certo[0] === "p" ? "Luz" : certo[0] === "e" ? "Dinheiro da Ana" : certo[0] === "s" ? "" : `Coisa ${"ab"[i]} de ${frase.split(" ").pop()}`, Number(v)) as any).acoes) }), (frase, certo, ficou, r) => assert.equal(ficou, certo, `com a ação: ${frase}: ${r}`));
});
test("a rede: pergunta, plano, \"não gastei\", o que faz tempo, o dinheiro dos outros, a vitrine e a conversa não viram gasto", async () => {
  await frases(NAO_ANOTA, () => COMENTA, (frase, certo, ficou, r) => { assert.equal(ficou, certo, `${frase}: ${r}`); if (!certo) assert.equal(r, COMENTA.resposta, frase); });
  await frases(NAO_ANOTA, () => null, (frase, certo, ficou, r) => assert.equal(ficou, certo, `sem o cérebro: ${frase}: ${r}`));
  // e outras que têm número, mas não têm dinheiro que andou
  await frases(["mandei 3 currículos hoje", "comi 2 pastéis", "recebi 5 mensagens da Ana", "meu voo saiu às 15h", "minha febre deu 39", "o jogo foi 3 a 1", "perdi 5 kg", "meu pai deu 500 pro meu irmão", "se eu gastei 40, quanto sobra?", "minha irmã me contou que gastou 400", "o orçamento do conserto deu 500", "há 3 anos paguei 900 de aluguel", "não recebi os 200 do João", "sonhei que ganhei 1000", "a festa foi às 20h"].map((x): [string, string] => [x, ""]), () => COMENTA, (frase, _, ficou, r) => { assert.equal(ficou, "", frase); assert.equal(r, COMENTA.resposta, frase); });
});
test("a rede: na dúvida pergunta, não anota duas vezes, e a pergunta dele e a dela continuam valendo", async () => {
  await pessoa("2027-01-12", janeiro(false), async ({ diz, ler }) => {
    const valores = async () => (await ler()).bills.map((b: any) => b.valor);
    // "valeu a pena?" não é uma pergunta sobre o gasto; "foi no crédito?" é, e ele espera a resposta
    assert.match(await diz("gastei 60 no cinema com a Ana", { resposta: "Que delícia! Valeu a pena?" }), /^Anotado: R\$ 60,00/);
    assert.equal(await diz("gastei 70 no Marcos", { resposta: "Foi no crédito ou no débito?" }), "Foi no crédito ou no débito?");
    assert.deepEqual(await valores(), [60]);
    // o mesmo cinema de novo na conversa: não entra outra vez, e ela fica sabendo
    assert.equal(await diz("foi caro né, 60 no cinema", { resposta: "Pelo menos valeu a noite." }), "Pelo menos valeu a noite.\n\nJá anotei esse (R$ 60,00 · Cinema com a Ana), então não anotei de novo. Se foi outro igual, mande outro cinema com a ana 60.");
    assert.deepEqual(await valores(), [60]);
    assert.match(await diz("outro cinema com a ana 60", { resposta: "De novo!" }), /^Anotado: R\$ 60,00/);
    assert.deepEqual(await valores(), [60, 60]);
    assert.match(await diz("recebi 200 do João", { resposta: "Que bom!" }), /^Novo ganho: R\$ 200,00/);
    assert.match(await diz("que bom que recebi 200 do João", { resposta: "Bom mesmo." }), /^Bom mesmo\.\n\nJá anotei esse \(R\$ 200,00 · João\)/);
    assert.equal((await ler()).incomes.length, 2);
    // o que o app não lê com certeza vira pergunta
    assert.equal(await diz("o conserto deu 120", { resposta: "Tomara que dure." }), "Esses R$ 120,00 saíram do seu bolso ou entraram para você?");
    // ela contou e perguntou: a resposta dele, e o recibo
    const r = await diz("fui no mercado e gastei 212, tá caro né?", { resposta: "Tá mesmo." });
    assert.match(r, /^Tá mesmo\.\n\nAnotado: R\$ 212,00 · Mercado/, r);
    assert.deepEqual(await valores(), [60, 60, 212]);
  });
  // sem verbo nenhum: a coisa conhecida e o valor
  await frases([["jantar com a Ana 90", "g 90"], ["62 de uber pro aeroporto", "g 62"], ["cinema com as crianças 80", "g 80"], ["não foi barato: 90 na farmácia", ""], ["mercado uns 50", ""], ["cancela o uber 25", ""], ["faz um pix de 50 pro João", ""]], () => COMENTA, (frase, certo, ficou, r) => { assert.equal(ficou, certo, `${frase}: ${r}`); if (/farmácia/.test(frase)) assert.match(r, /saíram do seu bolso/, r); });
  // e com uma pergunta dele no ar, "800 no mercado da esquina" é a resposta, e não uma compra de hoje
  await pessoa("2027-01-12", janeiro(false), async ({ diz, ler }) => {
    await diz("quero organizar o mês", { resposta: "Boa! Quanto vai para o mercado num mês comum?" });
    assert.equal(await diz("800 no mercado da esquina", { resposta: "É uma boa fatia do mês." }), "É uma boa fatia do mês.");
    assert.deepEqual((await ler()).bills, []);
  });
  // o dinheiro de outra pessoa e o de outro ano, sem o cérebro, também não são gasto dela
  await frases([["minha irmã recebeu 2000", ""], ["o João ganhou 300", ""], ["ano passado gastei 40 mil no carro", ""]], () => null, (frase, certo, ficou, r) => { assert.equal(ficou, certo, frase); assert.match(r, /\?$|me mande uma coisa de cada vez/, frase); });
});
