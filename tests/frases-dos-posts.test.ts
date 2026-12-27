// As frases que vão virar post, do jeito que a pessoa manda: a dívida com parcela, o "esquece", o ganho que já tem destino e
// a conta com desconto que tem prazo. Cada uma pelos dois caminhos: com o cérebro e só com o app. Pessoas inventadas.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "posts-"));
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
  const u = await criarUsuario(`Pessoa ${++n}`, `posts${n}`, `senha-posts-${n}-123`);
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
const comissao = { separa: { dividiu: false, grupos: [], ganhos: [{ nome: "Comissão", para: "aluguel" }] } };

test("1. \"a comissão é para o aluguel\": o app só lembra quando ela contar que caiu, porque não vê o banco", async () => {
  for (const [frase, saida, certo] of [
    // o aluguel está nas contas do mês, que já saem do livre: é só lembrar. O que não é conta, o app separa
    ["a comissão é para o aluguel", null, "Quando você me contar que ela caiu, eu te lembro."],
    ["a comissão é para o aluguel", comissao, "Quando você me contar que ela caiu, eu te lembro."],
    ["o freela é para a viagem", null, "Quando você me contar que ele caiu, eu separo."],
    ["a comissão é para a reserva", null, "Quando você me contar que ela caiu, eu separo."],
    ["a pensão é para a filha", null, "Quando você me contar que ela caiu, eu separo."],
    ["a comissão é para o aluguel e o freela é para a viagem", { separa: { dividiu: false, grupos: [], ganhos: [{ nome: "Comissão", para: "aluguel" }, { nome: "Freela", para: "viagem" }] } }, "Quando você me contar que um deles caiu, eu separo (viagem) ou te lembro (aluguel)."],
  ] as [string, Saida | null, string][]) await pessoa(async ({ diz }) => {
    const r = await diz(frase, saida);
    assert.ok(r.includes(certo), `${frase}: ${r}`);
    assert.doesNotMatch(r, /Quando cair, eu te lembro/);
  }, (d) => { d.recurring.push(conta("Aluguel", 1500)); });
});

test("2. \"esquece a comissão\" tira o destino dela, e o desfazer devolve", async () => {
  for (const saida of [null, { comando: "esquece a comissão" }]) await pessoa(async ({ diz, ler }) => {
    await diz("a comissão é para o aluguel", comissao);
    const r = await diz("esquece a comissão", saida);
    assert.match(r, /esqueci: \*Comissão → aluguel\*/);
    assert.equal((await ler()).separa, undefined);
    assert.doesNotMatch(await diz("o que você sabe de mim?"), /Comissão/);
    await diz("desfazer");
    assert.deepEqual((await ler()).separa.ganhos, [{ nome: "Comissão", para: "aluguel" }]);
  });
});

const sabeTudo = (d: any) => {
  d.fontes = [{ id: "f1", nome: "Comissão", dias: [20], de: 500, ate: 1200, em: "2026-12-01T12:00:00Z" }];
  d.sobre = ["trabalha com vendas"];
  d.retornos = [{ id: "r1", data: "2026-12-18", pergunta: "Conseguiu negociar o cartão?", em: "2026-12-11T12:00:00Z" }];
  d.separa = { grupos: ["Carro", "Filha"], ganhos: [{ nome: "Freela", para: "viagem" }], em: "2026-12-01T12:00:00Z" };
  d.categoriasProprias = ["Carro", "Filha"];
  d.jeito = { curto: true, foco: { tipo: "dividas", em: "2026-12-01T12:00:00Z" } };
  d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Aula de violão", ganhoManual: 400, dia: 10, ordem: 2 });
};

test("3. tudo o que \"o que você sabe de mim?\" mostra sai com \"esquece\" e o nome", async () => {
  await pessoa(async ({ diz, ler, ultima }) => {
    const tudo = await diz("o que você sabe de mim?");
    for (const x of ["Comissão", "Aula de violão", "trabalha com vendas", "negociar o cartão", "Carro", "Freela → viagem", "Respostas curtas", "sair das dívidas"]) assert.ok(tudo.includes(x), `${x}: ${tudo}`);
    await diz("esquece a comissão"); assert.deepEqual((await ler()).fontes, []);
    await diz("esquece que eu trabalho com vendas"); assert.deepEqual((await ler()).sobre, []);
    await diz("esquece a negociação do cartão"); assert.deepEqual((await ler()).retornos ?? [], []);
    await diz("esquece o freela"); assert.deepEqual((await ler()).separa.ganhos ?? [], []);
    await diz("esquece o carro"); assert.deepEqual((await ler()).separa.grupos, ["Filha"]);
    await diz("esquece as respostas curtas"); assert.equal((await ler()).jeito?.curto, undefined);
    await diz("esquece o foco"); assert.equal((await ler()).jeito?.foco, undefined);
    // o ganho de todo mês mexe no livre: pergunta antes, como já era com o salário
    assert.match(await diz("esquece a aula de violão"), /Paro de contar com ele/);
    assert.equal((await ler()).incomes.length, 2);
    await diz(ultima().botoes[0].texto);
    const futuro = (await (await import("../src/lib/repo")).getComputed("2027-01-10")).c.months.find((m) => m.key === "2027-01");
    assert.ok(!futuro?.incomes.some((i) => /viol/.test(i.descricao) && i.ganho > 0), "não vale mais daqui para a frente");
  }, sabeTudo);
});

test("4. o nome em dois lugares: pergunta qual, e cada botão tira só o que diz", async () => {
  const dois = (d: any) => { sabeTudo(d); d.separa.ganhos = [{ nome: "Comissão", para: "aluguel" }]; };
  const estado = async (ler: Fala["ler"]) => { const d = await ler(); return [d.fontes.length, d.separa.ganhos?.length ?? 0]; };
  for (const [botao, fica] of [["Como você recebe", [0, 1]], ["Para onde vai", [1, 0]], ["Tudo", [0, 0]]] as [string, number[]][]) await pessoa(async ({ diz, ler, ultima }) => {
    const r = await diz("esquece a comissão");
    assert.match(r, /mais de um lugar/); assert.match(r, /Comissão → aluguel/); assert.match(r, /dia 20/);
    assert.deepEqual(await estado(ler), [1, 1], "nada sai antes da resposta");
    assert.deepEqual(botoes(ultima()), ["Como você recebe", "Para onde vai", "Tudo"]);
    for (const b of ultima().botoes) assert.ok(b.titulo.length <= 20);
    await diz(ultima().botoes.find((b: any) => b.titulo === botao).texto);
    assert.deepEqual(await estado(ler), fica, botao);
  }, dois);
});

// ───────── a dívida com parcela ─────────
const DIVIDA = "tenho um empréstimo de 4.000 a 3% ao mês, parcela 400";
const CMD = { comando: "empréstimo 4.000 a 3% ao mês, parcela 400" };
const PERGUNTA = "Essa parcela de R$ 400,00 já está nas suas contas do mês?";
const parcelas = (d: any) => d.recurring.map((r: any) => [r.conta, r.valor]);
const conta = (conta: string, valor: number, mais = {}) => ({ id: 90, conta, valor, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 1, ...mais });
const reais = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

test("5. a parcela que não está nas contas: pergunta, e o Não desconta uma vez só, até a dívida acabar", async () => {
  for (const [saida, nao] of [[null, "não"], [CMD, "ainda não"], [null, null]] as [Saida | null, string | null][]) await pessoa(async ({ diz, ler, livre, ultima }) => {
    const antes = await livre(), r = await diz(DIVIDA, saida);
    assert.ok(r.startsWith("Anotei: *Empréstimo*") && r.endsWith(PERGUNTA), r);
    assert.doesNotMatch(r, /por dia/, "sem saber da parcela, não dá o valor do dia");
    assert.deepEqual(botoes(ultima()), ["Sim", "Não"]);
    assert.equal(await livre(), antes);
    const s = await diz(nao ?? ultima().botoes[1].texto);
    assert.match(s, /Pronto: \*Empréstimo\*, R\$ 400,00, entrou nas contas do mês até a dívida acabar/);
    assert.deepEqual(parcelas(await ler()), [["Empréstimo", 400]]);
    assert.equal(await livre(), antes - 400);
    // o mesmo toque outra vez, e a dívida contada de novo, não descontam de novo nem perguntam
    await diz("a parcela do empréstimo não está nas contas");
    assert.doesNotMatch(await diz(DIVIDA, saida), /já está nas suas contas/);
    assert.equal(await livre(), antes - 400);
    // pagar a parcela dá baixa nela, em vez de sair outra vez
    // (dos 400, R$ 120,00 são os juros do mês)
    await diz("paguei 400 da dívida do empréstimo");
    assert.equal(await livre(), antes - 400); assert.equal((await ler()).dividas[0].saldo, 3720);
    await diz("desfazer");
    assert.equal(await livre(), antes - 400); assert.equal((await ler()).dividas[0].saldo, 4000);
    // só uma parte: o resto da parcela continua a pagar
    await diz("paguei 150 da dívida do empréstimo");
    assert.equal(await livre(), antes - 400);
    await diz("desfazer");
    // janeiro também tem a parcela, uma vez só
    assert.equal((await (await import("../src/lib/repo")).getComputed("2027-01-10")).c.overview.atual!.recorrentes.filter((x) => x.valor === 400).length, 1);
    // quitou: a parcela sai das contas, e o desfazer devolve as duas
    assert.match(await diz("quitei a dívida do empréstimo"), /A parcela de R\$ 400,00 saiu das contas do mês/);
    assert.equal(await livre(), antes);
    await diz("desfazer");
    assert.equal(await livre(), antes - 400); assert.equal((await ler()).dividas.length, 1);
  });
});

test("6. o Sim não muda nada, e a conta com o mesmo nome e valor nem pergunta", async () => {
  // a parcela já está lá com outro nome
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    await diz(DIVIDA);
    assert.match(await diz("sim"), /não desconto de novo/i);
    assert.equal(await livre(), antes); assert.equal((await ler()).recurring.length, 1);
    assert.doesNotMatch(await diz("como saio das dívidas?"), /já está nas suas contas/, "não pergunta de novo");
  }, (d) => d.recurring.push(conta("Banco Boa Vista", 400)));
  for (const saida of [null, CMD]) await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre(), r = await diz(DIVIDA, saida);
    assert.doesNotMatch(r, /já está nas suas contas/); assert.match(r, /por dia/);
    assert.equal(await livre(), antes); assert.equal((await ler()).recurring.length, 1);
  }, (d) => d.recurring.push(conta("Empréstimo", 401.85)));
  // outra conta com o mesmo nome e outro valor é outra coisa: pergunta, e não mexe nela
  await pessoa(async ({ diz, ler, livre }) => {
    const antes = await livre();
    assert.ok((await diz(DIVIDA)).endsWith(PERGUNTA));
    await diz("não, vence dia 20");
    assert.deepEqual(parcelas(await ler()), [["Empréstimo", 150], ["Parcela: Empréstimo", 400]]);
    assert.equal((await ler()).recurring[1].dia, 20); assert.equal(await livre(), antes - 400);
  }, (d) => d.recurring.push(conta("Empréstimo", 150)));
  // a parcela deste mês já tinha sido anotada como gasto: a conta começa no mês que vem
  await pessoa(async ({ diz, ler, livre }) => {
    await diz("gastei 400 no empréstimo");
    const antes = await livre();
    await diz(DIVIDA); await diz("não");
    assert.equal(await livre(), antes); assert.equal((await ler()).recurring[0].inicio, "2027-01-01");
  });
});

test("5b. duas dívidas: pergunta de uma por vez, e a parcela do cartão não vira fatura nem \"compra sem juros\"", async () => {
  await pessoa(async ({ diz, ler, livre }) => {
    await diz("devo 1.800 no cartão nubank a 9% ao mês, parcela 300"); await diz("não");
    assert.deepEqual(parcelas(await ler()), [["Parcela: nubank", 300]]);
    assert.equal(await livre(), 2500);
    assert.match(await diz(DIVIDA), /A parcela de R\$ 400,00 do \*Empréstimo\* já está nas suas contas do mês\?$/);
    await diz("não");
    const r = await diz("como saio das dívidas?");
    assert.equal(await livre(), 2100); assert.match(r, /Só com as parcelas, são/); assert.doesNotMatch(r, /sem juros/);
  }, (d) => { d.settings.cartoes = [{ id: "c1", nome: "Nubank", fechamento: 3, vencimento: 10, desde: "2026-10-01" }]; });
  // quem ainda não contou quanto ganha não vê o livre no vermelho: o app pede o ganho
  await pessoa(async ({ diz }) => { await diz(DIVIDA); const r = await diz("não"); assert.doesNotMatch(r, /Livre no mês/); assert.match(r, /mande quanto você ganha/); }, (d) => { d.incomes = []; });
});

/** o "por dia" que o plano diz e o que o app responde logo depois a "dá pra gastar quanto hoje?" */
const porDia = (r: string) => reais(r.match(/(?:Só com (?:a parcela|as parcelas), são|sobram uns) R\$ ([\d.,]+)(?:\.| por dia)/)?.[1]?.replace(/\.$/, "") ?? "-1");
const paraHoje = (r: string) => reais(r.match(/Para hoje dá \*R\$ ([\d.,]+)\*/)?.[1] ?? "-2");

test("7. o plano diz quanto sobra por dia, e é o mesmo número do \"dá pra gastar hoje?\"", async () => {
  const mesQueVem = (dia: number, valor: number) => (d: any) => { Object.assign(d.incomes[0], { dia, ganhoManual: valor }); };
  for (const [quando, hoje, ini, ate] of [
    ["o salário no começo do mês que vem", HOJE, undefined, "até o salário (dia 5)"],
    ["na virada do mês", "2026-12-31", undefined, "até o salário (dia 5)"],
    ["no dia 1, com o salário por vir", "2027-01-01", undefined, "até o fim do mês"],
    ["o salário que cai no meio do mês", "2026-12-08", (d: any) => { mesQueVem(15, 2800)(d); d.incomes[0].status = "Pendente"; d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }]; d.incomes.push({ ...d.incomes[0], id: 2, month: "2026-11", status: "Recebido", ganhoManual: 300 }); }, "Deixe o extra deste mês para depois do salário (dia 15)"],
  ] as [string, string, ((d: any) => void) | undefined, string][]) await pessoa(async ({ diz, livre }) => {
    await diz(DIVIDA, null, hoje);
    const r = await diz("não", null, hoje), so = r.match(/Só com a parcela, são R\$ ([\d.]+,\d\d)/)?.[1] ?? r.match(/sobram uns R\$ ([\d.]+,\d\d) por dia/)?.[1];
    assert.ok(r.includes(ate), `${quando}: ${r}`);
    const g = await diz("dá pra gastar quanto hoje?", null, hoje);
    assert.equal(paraHoje(g), reais(so ?? "-1"), `${quando}: ${r}\n---\n${g}`);
    // se ela paga o extra que o plano diz que cabe, o dia passa a ser o que ele disse
    const extra = r.match(/Ponha R\$ ([\d.]+,\d\d) a mais/)?.[1] ?? r.match(/cabem R\$ ([\d.]+,\d\d) a mais:/)?.[1], com = r.match(/sobram uns R\$ ([\d.]+,\d\d) por dia/)?.[1];
    if (extra && com && com !== so) {
      const { mutate } = await import("../src/lib/store"), { ops } = await import("../src/lib/repo");
      await mutate((d) => { ops.addBill(d, { month: hoje.slice(0, 7), conta: "Extra da dívida", valor: reais(extra), dia: null, pago: false } as never); });
      assert.equal(paraHoje(await diz("dá pra gastar quanto hoje?", null, hoje)), reais(com), quando);
    }
    assert.ok(await livre(hoje) > 0);
  }, ini);
});

test("8. sem folga, o plano não manda pôr mais neste mês: mostra o que cabe ou diz que não dá", async () => {
  // sobra pouco neste mês, e nos outros sobra: o extra começa em janeiro
  const aperta = (gasto: number) => (d: any) => { d.recurring.push(conta("Empréstimo", 400)); d.bills.push({ id: 40, month: "2026-12", conta: "Conserto do carro", tipo: "Variável", dia: 2, valor: gasto, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-02T12:00:00Z" }); };
  await pessoa(async ({ diz }) => {
    const r = await diz(DIVIDA);
    assert.match(r, /A partir de janeiro, ponha R\$ [\d.,]+ a mais/); assert.match(r, /Este mês cabem R\$ [\d.,]+ a mais: sobram uns R\$ [\d.,]+ por dia/);
    const [, cabe] = r.match(/cabem R\$ ([\d.,]+) a mais/)!, [, dia] = r.match(/sobram uns R\$ ([\d.,]+) por dia/)!;
    assert.ok(reais(cabe) >= 50 && reais(dia) > 5, r);
  }, aperta(1500));
  await pessoa(async ({ diz }) => {
    const r = await diz(DIVIDA);
    assert.match(r, /A partir de janeiro, ponha/); assert.match(r, /Este mês não dá para adiantar: só com a parcela, sobram uns R\$ [\d.,]+ por dia/);
  }, aperta(2200));
  // no vermelho
  await pessoa(async ({ diz, livre }) => {
    const r = await diz(DIVIDA);
    assert.ok(await livre() < 0);
    assert.match(r, /Este mês não dá para adiantar: ele está sem folga \(livre -?R\$ -?[\d.,]+\)/); assert.doesNotMatch(r, /sobram uns|^Ponha/m);
  }, aperta(2700));
});

test("9. \"quanto sobra por dia pagando isso?\" e \"e se eu pagar 300 a mais?\"", async () => {
  for (const [cQuanto, cMais] of [[null, null], [{ comando: "quanto sobra por dia pagando a dívida?" }, { comando: "e se eu pagar 300 a mais na dívida?" }]] as (Saida | null)[][]) await pessoa(async ({ diz, livre }) => {
    const antes = await livre();
    const m = await diz("e se eu pagar 300 a mais?", cMais);
    assert.match(m, /^Com R\$ 300,00 a mais por mês no empréstimo, acaba em [a-zç ]+(?: de \d{4})?, e não em janeiro de 2028\. Você deixa de pagar uns R\$ [\d.,]+ de juros\./);
    assert.match(m, /Pagando assim, sobram uns R\$ [\d.,]+ por dia até o salário \(dia 5\)\. Só com a parcela, são R\$ [\d.,]+\./);
    // o "isso" é o que acabaram de falar
    const q = await diz("quanto sobra por dia pagando isso?", cQuanto);
    assert.equal(q.match(/sobram uns R\$ ([\d.,]+) por dia/)?.[1], m.match(/sobram uns R\$ ([\d.,]+) por dia/)?.[1]);
    assert.equal(paraHoje(await diz("dá pra gastar quanto hoje?")), porDia(m.slice(m.indexOf("Só com"))));
    assert.equal(await livre(), antes, "é só uma pergunta");
    // mais do que ela tem: diz o que cabe, e não que dá
    const muito = await diz("e se eu pagar 5.000 a mais?");
    assert.match(muito, /^R\$ 5\.000,00 a mais por mês não cabem: nos próximos meses, sem apertar, vai até uns R\$ [\d.,]+\.\nEste mês cabem R\$ [\d.,]+ a mais:/); assert.doesNotMatch(muito, /Pagando assim|acaba em/);
  }, (d) => { d.recurring.push(conta("Empréstimo", 400)); d.dividas = [{ id: "div-1", nome: "Empréstimo", saldo: 4000, juros: 0.03, parcela: 400, em: "2026-12-01T12:00:00Z", comeco: 4000 }]; });
  // a parcela ainda sem resposta: pergunta dela primeiro, e depois responde o que ela quis saber
  for (const fala of ["sim", "não"]) await pessoa(async ({ diz, ultima, livre }) => {
    const antes = await livre();
    assert.ok((await diz("e se eu pagar 300 a mais?")).endsWith(PERGUNTA));
    const r = await diz(fala === "sim" ? fala : ultima().botoes[1].texto);
    assert.match(r, /Com R\$ 300,00 a mais por mês no empréstimo, acaba em/); assert.doesNotMatch(r, /Ponha R\$/);
    assert.equal(await livre(), fala === "sim" ? antes : antes - 400);
  }, (d) => { d.dividas = [{ id: "div-1", nome: "Empréstimo", saldo: 4000, juros: 0.03, parcela: 400, em: "2026-11-01T12:00:00Z" }]; });
  // quem não contou dívida nenhuma não fala de dívida
  await pessoa(async ({ diz }) => assert.doesNotMatch(await diz("e se eu pagar 300 a mais?"), /dívida|juros/i));
});

test("10. esperar para pagar à vista: o desconto do IPVA tem prazo, e o app pergunta até que dia ele vale", async () => {
  const IPVA = "IPVA de 1.500: à vista com 3% ou em 3x?";
  const pouco = (d: any) => { d.bills.push({ id: 40, month: "2026-12", conta: "Conserto do carro", tipo: "Variável", dia: 2, valor: 900, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-02T12:00:00Z" }); d.recurring.push(conta("Aluguel", 1500)); };
  const PERGUNTA = "O desconto do IPVA tem prazo. Até que dia ele vale?";
  // o prazo passa do dia em que o dinheiro dá: a espera continua valendo
  for (const fala of ["até dia 10 de fevereiro", "10/02", "acho que vale até 10 de fevereiro", "até o fim de fevereiro"]) await pessoa(async ({ diz, ler, ultima }) => {
    const r = await diz(IPVA);
    assert.match(r, /^\*Espere até 5 de fevereiro, se o desconto valer até lá\.\*/); assert.ok(r.endsWith(PERGUNTA), r);
    assert.deepEqual(botoes(ultima()).slice(0, 2), ["Me lembre no dia", "Não comprei"]);
    assert.match(await diz(fala), /^Dá tempo: o desconto vale até \d+ de fevereiro, e em 5 de fevereiro você já consegue pagar os R\$ 1\.455,00 à vista\.$/, fala);
    assert.equal((await ler()).esperas.length, 1);
  }, pouco);
  // acaba antes: não conta com ele, e a conta é a do preço cheio
  for (const fala of ["até dia 20 de janeiro", "20/01", "dia 20"]) await pessoa(async ({ diz, ler }) => {
    await diz(IPVA);
    const r = await diz(fala);
    assert.match(r, /^O desconto acaba em 20 de (?:janeiro|dezembro), e à vista só dá em 5 de fevereiro: não conte com ele\. Sem o desconto, são R\$ 1\.500,00\./, fala);
    assert.match(r, /3x/); assert.doesNotMatch(r, /1\.455|Até que dia/);
    assert.ok(!(await ler()).esperas?.some((e: any) => e.preco === 1455), "a data antiga não fica guardada");
  }, pouco);
  // a frase já disse até quando; ela não sabe; e o cérebro, com a resposta dita de outro jeito
  await pessoa(async ({ diz }) => assert.match(await diz("IPVA de 1.500: à vista com 3% até 20 de janeiro ou em 3x?"), /^O desconto acaba em 20 de janeiro/), pouco);
  await pessoa(async ({ diz }) => { await diz(IPVA); assert.match(await diz("não sei"), /^Tudo bem\. Quando souber, mande \*o desconto vale até 10\/02\*/); assert.match(await diz("até 10/02"), /^Dá tempo/); }, pouco);
  await pessoa(async ({ diz }) => { await diz(IPVA); assert.match(await diz("no boleto fala que é lá pro dez de fevereiro", { comando: "o desconto vale até 10/02" }), /^Dá tempo/); }, pouco);
  // a loja que dá 3% no Pix não tem data marcada, e quem já pode pagar hoje não espera: ninguém pergunta
  await pessoa(async ({ diz }) => { const r = await diz(IPVA.replace("IPVA", "TV")); assert.match(r, /Espere até 5 de fevereiro e pague à vista/); assert.doesNotMatch(r, /Até que dia/); assert.doesNotMatch(await diz("dia 20"), /desconto/); }, pouco);
  await pessoa(async ({ diz }) => assert.doesNotMatch(await diz(IPVA), /Até que dia/));
});

/** quem está com pouco agora: o dinheiro para pagar à vista só dá em 5 de fevereiro */
const pouco = (d: any) => { d.bills.push({ id: 40, month: "2026-12", conta: "Conserto do carro", tipo: "Variável", dia: 2, valor: 900, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-02T12:00:00Z" }); d.recurring.push(conta("Aluguel", 1500)); };
const IPVA = "IPVA de 1.500: à vista com 3% ou em 3x?";

test("11. o prazo que já passou acabou, dito na resposta ou na pergunta", async () => {
  for (const [fala, dia] of [["10/12", "10 de dezembro"], ["até 10 de dezembro", "10 de dezembro"], ["13/12", "13 de dezembro"], ["até 20 de novembro", "20 de novembro"]]) await pessoa(async ({ diz, ler }) => {
    await diz(IPVA);
    const r = await diz(fala);
    assert.ok(r.startsWith(`O desconto acabou em ${dia}. Sem ele, são R$ 1.500,00.`), `${fala}: ${r}`); assert.doesNotMatch(r, /1\.455|Dá tempo/);
    assert.ok(!(await ler()).esperas?.some((e: any) => e.preco === 1455));
  }, pouco);
  // na pergunta: de quem precisa esperar e de quem já tem o dinheiro
  const PASSOU = "IPVA de 1.500: à vista com 3% até 10 de dezembro ou em 3x?";
  for (const ini of [pouco, undefined]) await pessoa(async ({ diz, ler }) => {
    const r = await diz(PASSOU);
    assert.ok(r.startsWith("O desconto acabou em 10 de dezembro. Sem ele, são R$ 1.500,00."), r); assert.doesNotMatch(r, /1\.455|Até que dia/);
    assert.equal((await ler()).ultimaCompra.descricao, "IPVA");
  }, ini);
});

test("12. o prazo dito na pergunta não é perguntado de novo, nem entra no nome", async () => {
  for (const [fala, nome, resposta] of [
    ["IPVA de 1.500: à vista com 3% até o fim do mês ou em 3x?", "IPVA", /^O desconto acaba em 31 de dezembro, e à vista só dá em 5 de fevereiro/],
    ["IPVA de 1.500: à vista com 3% até o fim de fevereiro ou em 3x?", "IPVA", /^\*Espere até 5 de fevereiro e pague à vista\.\*/],
    ["IPVA de 1.500: à vista com 3% até dia 20 ou em 3x?", "IPVA", /^O desconto acaba em 20 de dezembro/],
    ["sofá de 1.500: à vista com 10% só hoje ou em 3x?", "Sofá", /^O desconto acaba hoje/],
    ["sofá de 1.500: à vista com 10% só até amanhã ou em 3x?", "Sofá", /^O desconto acaba em 15 de dezembro/],
  ] as [string, string, RegExp][]) await pessoa(async ({ diz, ler }) => {
    const r = await diz(fala);
    assert.match(r, resposta, fala); assert.doesNotMatch(r, /Até que dia/); assert.equal((await ler()).ultimaCompra.descricao, nome, fala);
  }, pouco);
  // o app pergunta de quanto é o desconto, e o prazo que ela já disse continua valendo
  await pessoa(async ({ diz }) => { assert.match(await diz("IPVA de 1.500: à vista até o fim do mês ou em 3x?"), /desconto/); const r = await diz("3%"); assert.match(r, /^O desconto acaba em 31 de dezembro/); }, pouco);
  // "em até 3x" não é prazo
  await pessoa(async ({ diz }) => assert.match(await diz("IPVA de 1.500: à vista com 3% ou em até 3x?"), /Até que dia ele vale\?$/), pouco);
});

test("13. um assunto novo no meio encerra a pergunta do prazo, e \"dia 10\" cria o lembrete que ela pediu", async () => {
  await pessoa(async ({ diz, ler }) => {
    await diz(IPVA); assert.match(await diz("me lembra de pagar o condomínio"), /^Para quando\?/);
    assert.doesNotMatch(await diz("dia 10"), /desconto/);
    const d = await ler();
    assert.deepEqual(d.compromissos.map((c: any) => [c.titulo.toLowerCase(), c.data]), [["pagar o condomínio", "2027-01-10"]]); assert.equal(d.esperas.length, 1, "a espera do IPVA continua");
  }, pouco);
  // o mesmo com o cérebro lendo a mensagem do meio, e com uma anotação qualquer
  for (const [meio, saida] of [["to pensando no dentista", { resposta: "Para que dia é o dentista?" }], ["uber 10", null]] as [string, Saida | null][]) await pessoa(async ({ diz, ler }) => {
    await diz(IPVA); await diz(meio, saida);
    assert.doesNotMatch(await diz("dia 20", saida && { resposta: "Certo, dia 20." }), /desconto/, meio); assert.equal((await ler()).esperas.length, 1);
    // falando do desconto, é dele
    assert.match(await diz("o desconto vale até 10/02"), /^Dá tempo/);
  }, pouco);
  // o lembrete também aceita o dia de outro jeito, e um assunto no meio encerra a pergunta dele
  for (const [fala, data] of [["amanhã", "2026-12-15"], ["20/01", "2027-01-20"], ["dia 18 às 9h", "2026-12-18"]]) await pessoa(async ({ diz, ler }) => { await diz("me lembra de pagar o condomínio"); await diz(fala); assert.equal((await ler()).compromissos?.[0]?.data, data, fala); });
  await pessoa(async ({ diz, ler, muda }) => { await diz("me lembra de pagar o condomínio"); await umMinuto(muda); await diz("uber 10"); await umMinuto(muda); await diz("dia 10"); assert.equal((await ler()).compromissos?.length ?? 0, 0); });
});
/** as mensagens de antes ficam um minuto mais velhas */
const umMinuto = (muda: Fala["muda"]) => muda((d) => { const antes = (s: string) => new Date(Date.parse(s) - 60_000).toISOString(); for (const m of d.conversa) m.at = antes(m.at); if (d.esperando) d.esperando.em = antes(d.esperando.em); if (d.ultimaCompra) d.ultimaCompra.em = antes(d.ultimaCompra.em); });

test("14. \"e se eu pagar 300 a mais no empréstimo?\" é da dívida, e não de pegar um empréstimo", async () => {
  await pessoa(async ({ diz }) => {
    for (const t of ["e se eu pagar 300 a mais no empréstimo?", "e se eu pagar 300 a mais por mês no empréstimo?", "posso pagar 300 a mais no empréstimo?"]) assert.match(await diz(t), /^Com R\$ 300,00 a mais por mês no empréstimo, acaba em/, t);
    assert.match(await diz("posso pegar um empréstimo de 2 mil?"), /Empréstimo não é dinheiro a mais/);
    assert.doesNotMatch(await diz("devo 4000 no empréstimo, parcela 400"), /Empréstimo não é dinheiro a mais/);
  }, (d) => { d.recurring.push(conta("Empréstimo", 400)); d.dividas = [{ id: "div-1", nome: "Empréstimo", saldo: 4000, juros: 0.03, parcela: 400, em: "2026-12-01T12:00:00Z", comeco: 4000 }]; });
});

test("15. \"esquece que eu gastei 25 no uber\" e \"esquece o uber de 25\": é o gasto, com o cérebro e sem ele, e só sai com o sim", async () => {
  const comUber = async (diz: Fala["diz"]) => { await diz("uber 25"); await diz("uber é do trabalho"); };
  for (const saida of [null, { comando: "esquece o uber" }] as (Saida | null)[]) for (const fala of ["esquece que eu gastei 25 no uber", "esquece o uber de 25", "esquece os 25 do uber", "esquece o gasto de 25 no uber"]) await pessoa(async ({ diz, ler, ultima }) => {
    await comUber(diz);
    const r = await diz(fala, saida);
    assert.match(r, /^Quer que eu apague o gasto \*Uber\*, R\$ 25,00, de hoje\?/, fala); assert.deepEqual(botoes(ultima()), ["Apagar", "Deixar"]);
    let d = await ler();
    assert.equal(d.bills.length, 1, fala); assert.ok(d.regrasCategoria.some((x: any) => x.termo === "uber"), "a regra fica");
    await diz(fala.includes("os 25") ? "sim" : ultima().botoes[0].texto);
    d = await ler();
    assert.equal(d.bills.length, 0, fala); assert.ok(d.regrasCategoria.some((x: any) => x.termo === "uber"));
    await diz("desfazer"); assert.equal((await ler()).bills.length, 1);
  });
  // deixar, e o sim que chega depois de outro assunto, não apagam nada
  await pessoa(async ({ diz, ler, ultima, muda }) => {
    await comUber(diz); await diz("esquece o uber de 25"); await diz(ultima().botoes[1].texto); assert.equal((await ler()).bills.length, 1);
    await diz("esquece o uber de 25"); await umMinuto(muda); await diz("padaria 14"); await umMinuto(muda); await diz("sim"); assert.equal((await ler()).bills.length, 2);
  });
  // o cérebro escolheu esquecer a regra, e não há gasto nenhum: a regra fica
  await pessoa(async ({ diz, ler }) => { await diz("uber é do trabalho"); assert.equal(await diz("esquece o uber de 25", { comando: "esquece o uber" }), "Não achei um gasto de R$ 25,00 com uber. Não mudei nada."); assert.ok((await ler()).regrasCategoria.some((x: any) => x.termo === "uber")); });
  // a conta do mês não é apagada: volta a ficar em aberto
  await pessoa(async ({ diz, ler }) => { await diz("paguei o aluguel"); assert.match(await diz("esquece que eu paguei 1.500 de aluguel"), /^\*Aluguel\* é uma conta do mês, e está paga\. Quer que eu marque como não paga\?/); await diz("sim"); assert.ok(!(await ler()).recurringPaid.some((p: any) => p.pago)); assert.equal((await ler()).recurring.length, 1); }, (d) => { d.recurring.push(conta("Aluguel", 1500)); });
  // não há esse gasto: não anota mais um, e, se há uma regra com o nome, pergunta dela
  await pessoa(async ({ diz, ler, ultima }) => {
    assert.match(await diz("esquece que eu gastei 25 no uber"), /^Não achei um gasto de R\$ 25,00 com uber\. Não mudei nada\./); assert.equal((await ler()).bills.length, 0);
    await diz("a comissão é para o aluguel", comissao);
    assert.match(await diz("esquece a comissão de 900"), /^Não achei um gasto de R\$ 900,00 com comissão\. Você quis dizer \*Comissão → aluguel\*\?/);
    assert.equal((await ler()).separa.ganhos.length, 1);
    await diz(ultima().botoes[0].texto); assert.equal((await ler()).separa?.ganhos?.length ?? 0, 0);
  });
});
