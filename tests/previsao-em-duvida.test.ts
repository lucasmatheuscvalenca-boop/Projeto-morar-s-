// O dinheiro que a pessoa acha que vem ("acho que vem uns 1.100"): fica guardado como "deve entrar" e não aumenta o livre nem
// o que dá para gastar hoje até cair. O que ela afirma com data continua a receber. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { livreDoMes } from "../src/lib/diaADia";
import { computeAll } from "../src/lib/finance";
import { quedasDoMes } from "../src/lib/fontes";
import { escolherIniciativa } from "../src/lib/iniciativa";
import { quadroDaPessoa } from "../src/lib/quadro";
import { datasetOf } from "../src/lib/repo";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "duvida-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const HOJE = "2026-12-14"; // segunda
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [] as unknown[], ganhos: [] as unknown[] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Volta = Partial<typeof nada> & { status?: number; uso?: Record<string, number> };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function comClaude<R>(voltas: Volta[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const { status, uso, ...s } = voltas[Math.min(pedidos.length - 1, voltas.length - 1)];
    if (status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 0, ...uso } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; }
}
const limpo = (t: unknown) => String(t).replace(/\u00a0/g, " ");
let n = 0;
type F = { diz: (t: string, o?: Record<string, unknown>) => Promise<string>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<unknown>; uid: string };
/** Salário de 2.800 já caído, R$ 840 separados, aluguel vencido no dia 10, internet 15, academia 18, luz 20 e Netflix 22. */
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = (await criarUsuario(`Pessoa ${++n}`, `duvida${n}`, `senha-duvida-${n}-123`)).usuario!;
  return comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3; d.settings.guardarEscolha = "2026-10-01"; d.dicas = { vistas: [], desligadas: true };
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = ([["Aluguel", 1300, 10], ["Internet", 100, 15], ["Academia", 90, 18], ["Luz", 180, 20], ["Netflix", 45, 22]] as [string, number, number][]).map(([conta, valor, dia], i) => ({ id: 10 + i, conta, tipo: "Fixa", dia, valor, inicio: "2026-10-01", parcelas: null, fim: null, ordem: i }));
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      extra?.(d);
    });
    let k = 0;
    return fn({ uid: u.id, ler: readDoc, muda: (f) => mutate(f), diz: async (t, o = {}) => limpo((await runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000), ...o })).reply) });
  });
}

const habito = (d: any) => { d.fontes = [{ id: "c", nome: "Comissão", dias: [20], de: 300, ate: 900, em: "2026-10-01" }]; };
const conta = (d: any) => computeAll(datasetOf(d), HOJE);
const livre = (d: any) => livreDoMes(conta(d).months.find((m) => m.key === "2026-12")!).livre;
const extras = (d: any) => d.incomes.slice(1).map((i: any) => [i.descricao, i.ganhoManual, i.status]);
/** o que deve entrar e ainda não conta: nome, dia e quanto */
const devem = (d: any, mes = "2026-12") => quedasDoMes(d.fontes, d, mes, HOJE).filter((q) => q.previsto).map((q) => [q.fonte.nome, q.semDia ? null : Number(q.data.slice(8, 10)), q.valor]);
const LIVRE0 = 245;
const semClaude = <R>(fn: () => Promise<R>) => comClaude([{ status: 500 }], fn);

test("1. dito em dúvida, sem ninguém para ler: fica guardado e não aumenta o livre nem o dia", async () => {
  for (const [frase, nome, valor, dia, extra] of [
    ["acho q esse mes vem uns 1100", "Comissão", 1100, 20, habito], ["acho que esse mês a comissão vem uns 1.100", "Comissão", 1100, 20, habito], ["acho que esse mês a comissão vem uns 1.100", "Comissão", 1100, null],
    ["esse mês a comissão deve vir 1.100", "Comissão", 1100, 20, habito], ["minha comissão deve vir uns 500", "Comissão", 500, null], ["a comissão desse mês deve vir uns 1500", "Comissão", 1500, null],
    ["talvez caia 400 de um freela dia 22", "Freela", 400, 22], ["se der certo entra 600 do bico na sexta", "Freela", 600, 18], ["vai entrar 300 de gorjeta dia 20, se der certo", "Gorjeta", 300, 20],
    ["acho que vou receber uns 300 da Ana dia 18", "Ana", 300, 18], ["acho que a firma vai me pagar uns 400 dia 22", "Firma", 400, 22], ["vou receber uns 300 do João dia 18", "João", 300, 18],
  ] as [string, string, number, number | null, any?][]) await comPessoa(async ({ diz, ler }) => {
    const antes = await semClaude(() => diz("quanto dá pra gastar hoje?"));
    assert.ok(Math.abs(livre(await ler()) - LIVRE0) < 0.01);
    const r = await semClaude(() => diz(frase)), d = await ler();
    assert.deepEqual([extras(d), devem(d)], [[], [[nome, dia, valor]]], `${frase}: ${r}`);
    assert.ok(Math.abs(livre(d) - LIVRE0) < 0.01, frase);
    // uma linha, com o valor e que ainda não conta, sem o resumo do mês
    assert.match(r, /^Entendi: devem entrar uns \*R\$ [\d.,]+\* .*Só conto com esse dinheiro quando ele cair\.$/, frase);
    assert.doesNotMatch(r, /\n|previs|fonte|vari[aá]/i);
    assert.equal(await semClaude(() => diz("quanto dá pra gastar hoje?")), antes, frase);
    if (extra) assert.deepEqual([d.fontes[0].de, d.fontes[0].ate, d.fontes[0].dias], [300, 900, [20]], "o costume continua o que era");
  }, extra);
});

test("1. sem saber se entra ou se sai, continua perguntando; conta, gasto e passado não viram dinheiro que vem", async () => {
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await semClaude(() => diz("acho q esse mes vem uns 1100")), /vai pagar ou vai receber\?/);
    for (const t of ["acho que a luz vem uns 200", "acho que gastei uns 40 no mercado", "talvez eu compre um tênis de 300", "acho que vou pagar uns 250 de ipva dia 20", "acho que a fatura vai dar uns 900", "será que cai uns 500 de comissão?", "acho que o presente da Ana sai uns 80"]) {
      const r = await semClaude(() => diz(t));
      assert.deepEqual(devem(await ler()), [], `${t}: ${r}`);
      assert.doesNotMatch(r, /devem entrar/, t);
    }
    // o botão "Vou receber" também não põe no livre, nem com o nome "Acho q"
    const { runText } = await import("../src/lib/commands");
    const botao = (await semClaude(() => runText("acho q esse mes vem uns 1100", { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + 60 * 60_000) }))).botoes!.find((b) => b.titulo === "Vou receber")!.texto;
    assert.equal(await semClaude(() => diz(botao)), "Entendi: devem entrar uns *R$ 1.100,00* em dezembro. Só conto com esse dinheiro quando ele cair.");
    assert.deepEqual([extras(await ler()), devem(await ler())], [[], [["Recebimento", null, 1100]]]);
  });
});

test("2. com quem lê: ganho a receber, dinheiro que caiu ou ganho sem nome, dito em dúvida, também não entra no livre", async () => {
  for (const [frase, a, nome, valor, dia, extra] of [
    ["acho q esse mes vem uns 1100", { tipo: "ganho_fixo", descricao: "Comissão", valor: 1100, dia: 20, parcelas: 1 }, "Comissão", 1100, 20, habito],
    ["acho q esse mes vem uns 1100", { tipo: "ganho_fixo", valor: 1100, parcelas: 1 }, "Comissão", 1100, 20, habito],
    ["esse mês a comissão deve vir 1.100", { tipo: "recebimento", descricao: "Comissão", valor: 1100 }, "Comissão", 1100, 20, habito],
    ["então, se o cliente fechar mesmo entram uns 700 do site dia 28", { tipo: "ganho_fixo", descricao: "Site", valor: 700, dia: 28, parcelas: 1 }, "Site", 700, 28],
    ["acho que o cliente novo me paga 700 na sexta, tomara", { tipo: "recebimento", descricao: "Cliente novo", valor: 700, data: "2026-12-18" }, "Cliente novo", 700, 18],
  ] as [string, Record<string, unknown>, string, number, number | null, any?][]) await comPessoa(async ({ diz, ler }) => {
    const r = await comClaude([{ acoes: [acao(a)], resposta: "Mês bom de vendas, então." }], () => diz(frase)), d = await ler();
    assert.deepEqual([extras(d), devem(d)], [[], [[nome, dia, valor]]], `${frase} ${JSON.stringify(a)}: ${r}`);
    assert.ok(Math.abs(livre(d) - LIVRE0) < 0.01, frase);
    // lido como dinheiro que já caiu, a frase de quem leu não vale
    assert.match(r, a.tipo === "recebimento" ? /^Entendi: devem entrar uns \*R\$ [\d.,]+\* .*quando ele cair\.$/ : /^Mês bom de vendas, então\.\n\nEntendi: devem entrar uns \*R\$ [\d.,]+\* .*quando ele cair\.$/);
  }, extra);
  // o gasto certo da mesma frase entra; só o que está em dúvida espera
  await comPessoa(async ({ diz, ler }) => {
    await comClaude([{ acoes: [acao({ valor: 40, descricao: "Mercado" }), acao({ tipo: "ganho_fixo", descricao: "Comissão", valor: 1100, parcelas: 1 })] }], () => diz("gastei 40 no mercado e acho que vem uns 1100 de comissão"));
    const d = await ler();
    assert.deepEqual([extras(d), devem(d)], [[], [["Comissão", null, 1100]]]);
    assert.ok(Math.abs(livre(d) - (LIVRE0 - 40)) < 0.01);
  });
});

test("3. o que ela afirma continua a receber, com e sem quem lê; na mesma frase, a dúvida é só do outro valor", async () => {
  for (const [frase, nome, valor] of [["minha comissão vai dar 500 dia 20", "Comissão", 500], ["a comissão deve vir 500 dia 20", "Comissão", 500], ["vou receber 300 do João dia 18", "João", 300]] as const) {
    await comPessoa(async ({ diz, ler }) => { await semClaude(() => diz(frase)); const d = await ler(); assert.deepEqual([extras(d), devem(d)], [[[nome, valor, "Pendente"]], []], frase); });
    await comPessoa(async ({ diz, ler }) => { await comClaude([{ acoes: [acao({ tipo: "ganho_fixo", descricao: nome, valor, dia: 20, parcelas: 1 })] }], () => diz(frase)); const d = await ler(); assert.deepEqual([extras(d), devem(d)], [[[nome, valor, "Pendente"]], []], `${frase} (Claude)`); });
  }
  await comPessoa(async ({ diz, ler }) => {
    await comClaude([{ acoes: [acao({ tipo: "ganho_fixo", descricao: "Comissão", valor: 1100, parcelas: 1 }), acao({ tipo: "ganho_fixo", descricao: "João", valor: 300, dia: 18, parcelas: 1 })] }], () => diz("acho que vem 1100 de comissão, e vou receber 300 do João dia 18"));
    const d = await ler();
    assert.deepEqual([extras(d), devem(d)], [[["João", 300, "Pendente"]], [["Comissão", null, 1100]]]);
  });
  // "gastei uns 40", "caiu, acho que 1.080": já aconteceu
  await comPessoa(async ({ diz, ler }) => {
    await comClaude([{ acoes: [acao({ tipo: "recebimento", descricao: "Comissão", valor: 1080 })] }], () => diz("a comissão caiu hoje, acho que uns 1080"));
    assert.deepEqual(extras(await ler()), [["Comissão", 1080, "Recebido"]]);
  });
  await comPessoa(async ({ diz, ler }) => {
    await comClaude([{ acoes: [acao({ tipo: "recebimento", descricao: "Uber", valor: 900 })] }], () => diz("esse mês fiz uns 900 de uber"));
    assert.deepEqual([extras(await ler()), devem(await ler())], [[["Uber", 900, "Recebido"]], []]);
  });
  // quem deve a ela: é o empréstimo, que ainda não voltou, e não um ganho novo
  await comPessoa(async ({ diz, ler }) => {
    const r = await comClaude([{ acoes: [acao({ tipo: "recebimento", descricao: "Bruno", valor: 50 })] }], () => diz("acho que o Bruno me devolve uns 50 sexta")), d = await ler();
    assert.deepEqual([extras(d), devem(d), d.emprestimos[0].devolvido], [[], [], 0], r);
    assert.match(r, /Ainda não caiu/);
  }, (d) => { d.emprestimos = [{ id: 1, pessoa: "Bruno", valor: 50, data: "2026-12-01", devolvido: 0 }]; });
});

test("4. quando cai, entra uma vez só, e o que se esperava some", async () => {
  const esperar = (diz: F["diz"], frase = "acho que esse mês a comissão vem uns 1.100") => semClaude(() => diz(frase));
  for (const [frase, a] of [["caiu a comissão, 1.080", { descricao: "Comissão" }], ["recebi 1.080", {}], ["recebi 1080 de comissão", { descricao: "Comissão" }]] as const) for (const comQuemLe of [false, true]) await comPessoa(async ({ diz, ler }) => {
    await esperar(diz);
    assert.deepEqual(devem(await ler()), [["Comissão", null, 1100]]);
    const r = await comClaude([comQuemLe ? { acoes: [acao({ tipo: "recebimento", valor: 1080, ...a })] } : { status: 500 }], () => diz(frase)), d = await ler();
    assert.deepEqual([extras(d), devem(d)], [[["Comissão", 1080, "Recebido"]], []], `${frase} ${comQuemLe}: ${r}`);
    assert.ok(Math.abs(livre(d) - (LIVRE0 + 1080 * 0.7)) < 0.01, `${livre(d)}`);
    assert.doesNotMatch(await semClaude(() => diz("o que tenho a receber?")), /1\.100|Deve entrar/);
  });
  // com o nome de uma pessoa, e com o que já tinha caído antes no mesmo mês
  await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz("recebi 200 de comissão"));
    await esperar(diz, "acho que vem mais uns 900 de comissão esse mês");
    assert.deepEqual(devem(await ler()), [["Comissão", null, 900]]);
    await semClaude(() => diz("recebi 850 de comissão"));
    const d = await ler();
    assert.deepEqual([extras(d), devem(d)], [[["comissão", 200, "Recebido"], ["Comissão", 850, "Recebido"]], []]);
  });
  // depois ela afirma: vira a receber, e não conta duas vezes
  await comPessoa(async ({ diz, ler }) => {
    await esperar(diz); await semClaude(() => diz("minha comissão vai dar 500 dia 20"));
    const d = await ler();
    assert.deepEqual([extras(d), devem(d)], [[["Comissão", 500, "Pendente"]], []]);
  });
});

test("5. aparece como \"Deve entrar\", fora do total, e quem conversa sabe que ainda não conta", async () => {
  await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz("talvez caia 400 de um freela dia 22"));
    assert.equal(await semClaude(() => diz("o que tenho a receber?")), "*Deve entrar*\nFreela: dia 22, uns R$ 400,00\nEntra no livre quando cair.");
    const d = await ler(), q = limpo(quadroDaPessoa(d, datasetOf(d), conta(d), HOJE));
    assert.match(q, /22\/12 Freela R\$ 400,00 \(deve entrar: foi o que a pessoa disse, sem certeza, e ainda não está no livre\)/);
    assert.doesNotMatch(q, /meses fracos|Recebe também/);
    assert.match(limpo(await semClaude(() => diz("o que você sabe de mim?"))), /• \*Freela\*: deve entrar dia 22 de dezembro, uns R\$ 400,00/);
    // desfazer tira
    await semClaude(() => diz("desfazer"));
    assert.deepEqual(devem(await ler()), []);
  });
  // no conselho de compra e na pergunta do dia, com as palavras certas
  await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz("esse mês a comissão deve vir 700"));
    assert.match(await semClaude(() => diz("posso comprar um tênis de 300?")), /contei só R\$ 700,00, como você disse/);
    // dia 20 é domingo: a pergunta vai na segunda
    const d = await ler(), i = escolherIniciativa({ ...d, conversa: [] }, datasetOf(d), "2026-12-21", 14, new Date("2026-12-21T17:00:00Z"));
    assert.match(String(i?.texto), /^Comissão devia entrar dia 20\. Já caiu\?/);
  }, habito);
  // o costume e o que ela espera neste mês, cada um no seu lugar
  await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz("esse mês a comissão deve vir 1.100"));
    assert.match(await semClaude(() => diz("o que tenho a receber?")), /\*Costuma cair também\*\nGorjeta: dia 28, uns R\$ 100,00[\s\S]*\*Deve entrar\*\nComissão: dia 20, uns R\$ 1\.100,00/);
    // no mês que vem, volta o de sempre
    assert.deepEqual(quedasDoMes((await ler()).fontes, await ler(), "2027-01", HOJE).filter((q) => q.fonte.nome === "Comissão").map((q) => [q.data, q.valor, Boolean(q.previsto)]), [["2027-01-20", 300, false]]);
  }, (d) => { habito(d); d.fontes.push({ id: "g", nome: "Gorjeta", dias: [28], de: 100, ate: 100, em: "2026-10-01" }); });
});

test("6. passou o mês e não caiu: some sozinho; contar o costume depois não perde nem repete; dado antigo abre", async () => {
  const { juntarFontes } = await import("../src/lib/fontes");
  await comPessoa(async ({ diz, ler, muda }) => {
    await semClaude(() => diz("talvez caia 400 de um freela dia 22"));
    const d = await ler();
    for (const mes of ["2027-01", "2027-12"]) assert.deepEqual(quedasDoMes(d.fontes, d, mes, "2027-01-03"), []);
    assert.doesNotMatch(await semClaude(() => diz("o que você sabe de mim?", { today: "2027-01-03", agora: new Date("2027-01-03T15:00:00Z") })), /Freela/);
    const agora = juntarFontes(d.fontes, [{ nome: "Freela", dias: [15], de: 200, ate: 500, fixo: false }], "2026-12-15");
    assert.deepEqual(quedasDoMes(agora, d, "2026-12", HOJE).map((q) => [q.data, q.valor]), [["2026-12-22", 400]]);
    assert.deepEqual(quedasDoMes(agora, d, "2027-01", HOJE).map((q) => [q.data, q.valor]), [["2027-01-15", 200]]);
    // quem já usa, sem o campo novo
    await muda(habito);
    assert.deepEqual(quedasDoMes((await ler()).fontes, await ler(), "2026-12", HOJE).map((q) => [q.data, q.valor, q.previsto]), [["2026-12-20", 300, undefined]]);
  });
});

test("7. o que já está contado no mês não cresce com um palpite, e pode diminuir", async () => {
  const salario = (d: any) => { d.incomes[0].status = "Pendente"; d.incomes[0].dia = 28; };
  for (const [frase, fica, diz1] of [["acho que esse mês meu salário vem uns 3.500", [["2026-12", 2800]], /^Já conto com \*R\$ 2\.800,00\* \(Salário\) em dezembro\./], ["acho que esse mês meu salário vem uns 2.500", [["2026-12", 2500], ["2027-01", 2800]], /R\$ 2\.500,00.*era R\$ 2\.800,00/]] as const)
    for (const comQuemLe of [false, true]) await comPessoa(async ({ diz, ler }) => {
      const r = await comClaude([comQuemLe ? { acoes: [acao({ tipo: "ganho_fixo", descricao: "Salário", valor: frase.includes("3.500") ? 3500 : 2500, parcelas: 1 })] } : { status: 500 }], () => diz(frase)), d = await ler();
      assert.deepEqual([d.incomes.filter((i: any) => !i.auto).map((i: any) => [i.month, i.ganhoManual]), devem(d)], [fica, []], `${frase} ${comQuemLe}: ${r}`);
      assert.match(r, diz1);
    }, salario);
  // o de janeiro já está na conta de todo mês: não cresce (e pode diminuir: palpite-no-lugar.test.ts, 2)
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await semClaude(() => diz("acho que janeiro o salário vem uns 3.500")), /^Já conto com \*R\$ 2\.800,00\* \(Salário\) em janeiro\./);
    assert.deepEqual([extras(await ler()), (await ler()).fontes], [[], undefined]);
  });
});
