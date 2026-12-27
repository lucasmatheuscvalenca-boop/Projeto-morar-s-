// O palpite de dinheiro ("acho que vem uns 1.100"): uma parte não vira o todo, um mês não muda os outros, a correção continua
// palpite, e o que ficou certo entra a receber. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { livreDoMes } from "../src/lib/diaADia";
import { computeAll } from "../src/lib/finance";
import { quedasDoMes } from "../src/lib/fontes";
import { datasetOf } from "../src/lib/repo";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "palpite-"));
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
  const u = (await criarUsuario(`Pessoa ${++n}`, `palpite${n}`, `senha-palpite-${n}-123`)).usuario!;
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

const conta = (d: any) => computeAll(datasetOf(d), HOJE);
const livre = (d: any) => livreDoMes(conta(d).months.find((m) => m.key === "2026-12")!).livre;
const extras = (d: any) => d.incomes.slice(1).map((i: any) => [i.descricao, i.ganhoManual, i.status]);
/** o que deve entrar e ainda não conta: nome, dia e quanto */
const devem = (d: any, mes = "2026-12") => quedasDoMes(d.fontes, d, mes, HOJE).filter((q) => q.previsto).map((q) => [q.fonte.nome, q.semDia ? null : Number(q.data.slice(8, 10)), q.valor]);
const LIVRE0 = 245;
const semClaude = <R>(fn: () => Promise<R>) => comClaude([{ status: 500 }], fn);

const ganhoFixo = (valor: number, descricao: string, mais: Record<string, unknown> = {}) => ({ acoes: [acao({ tipo: "ganho_fixo", valor, descricao, ...mais })] });
const aReceber = (d: any) => { d.incomes[0].status = "Pendente"; d.incomes[0].dia = 20; };
const salarios = (d: any) => d.incomes.filter((i: any) => i.descricao === "Salário").map((i: any) => [i.month, i.ganhoManual]);
/** quanto entra em janeiro e em fevereiro, como a pessoa lê */
const doisMeses = async (diz: F["diz"]) => { const l: (string | undefined)[] = []; for (const m of ["janeiro", "fevereiro"]) l.push((await semClaude(() => diz(`resumo de ${m}`))).match(/\*Entra:\* R\$ ([\d.]+),00/)?.[1]); return l; };
const PALPITE = "acho que esse mês vem uns 1.100 de comissão dia 20";
/** com quem lê (devolvendo isto) e sem ninguém para ler */
const dosDois = (s: Volta) => [[s], [{ status: 500 }]] as Volta[][];

test("1. uma parte do salário, dita em dúvida, não vira o salário inteiro", async () => {
  for (const [t, v] of [["acho que cai uns 500 do salário amanhã", 500], ["acho que cai uns 2.000 do salário amanhã", 2000], ["acho que cai uns 300 de adiantamento do salário", 300], ["acho que uma parte do salário cai amanhã, uns 1.000", 1000]] as [string, number][])
    for (const s of dosDois(ganhoFixo(v, "Salário", { parcelas: 1 }))) await comPessoa(async ({ diz, ler }) => {
      const r = await comClaude(s, () => diz(t));
      assert.match(r, /^Já conto com \*R\$ 2\.800,00\* \(Salário\) em dezembro\. Quando essa parte cair, me diga quanto veio que eu acerto\.$/, t);
      assert.deepEqual(salarios(await ler()), [["2026-12", 2800]], t);
      assert.equal(livre(await ler()), LIVRE0, t);
    }, aReceber);
  // bem menos que o salário, sem dizer que é uma parte: não muda sozinho, e a frase que o app ensina funciona
  await comPessoa(async ({ diz, ler }) => {
    const r = await semClaude(() => diz("acho que o salário vem uns 500")), ensinada = r.match(/mande: \*(.+)\*\.$/)?.[1];
    assert.deepEqual([salarios(await ler()), livre(await ler()), ensinada], [[["2026-12", 2800]], LIVRE0, "acho que o salário vem só 500"], r);
    await semClaude(() => diz(ensinada!));
    assert.equal(salarios(await ler())[0][1], 500);
  }, aReceber);
  // o número é a diferença, ou o mínimo: não é o que vem
  for (const t of ["acho que o salário vem uns 1.200 a menos", "acho que o salário vem uns 200 a menos", "acho que o salário vem pelo menos 2.000"])
    await comPessoa(async ({ diz, ler }) => { const r = await semClaude(() => diz(t)); assert.deepEqual([salarios(await ler()), livre(await ler())], [[["2026-12", 2800]], LIVRE0], `${t}: ${r}`); }, aReceber);
});

test("2. o palpite que diminui vale só para aquele mês, o de agora ou o que vem", async () => {
  for (const s of dosDois(ganhoFixo(2500, "Salário", { parcelas: 1 }))) await comPessoa(async ({ diz, ler }) => {
    await comClaude(s, () => diz("acho que o salário deste mês vem uns 2.500"));
    assert.deepEqual(salarios(await ler()).slice(0, 2), [["2026-12", 2500], ["2027-01", 2800]]);
    assert.deepEqual(await doisMeses(diz), ["2.800", "2.800"]);
  }, aReceber);
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await semClaude(() => diz("acho que em janeiro o salário vem uns 2.000")), /\*Salário\* de janeiro: \*R\$ 2\.000,00\* \(era R\$ 2\.800,00\)/);
    assert.equal(livre(await ler()), LIVRE0);
    assert.deepEqual(await doisMeses(diz), ["2.000", "2.800"]);
  });
});

test("2b. o valor de uma vez só não passa para o mês seguinte nem cria outro ganho", async () => {
  // afirmado também: "vai dar 500 dia 20" fala da comissão de dezembro
  await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz("minha comissão vai dar 500 dia 20"));
    const todos = (await ler()).incomes.filter((i: any) => !i.auto).map((i: any) => [i.month, i.descricao, i.ganhoManual]);
    assert.deepEqual(todos, [["2026-12", "Salário", 2800], ["2026-12", "Comissão", 500], ["2027-01", "Salário", 2800], ["2027-01", "Comissão", 900]]);
  }, (d) => { d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Comissão", ganhoManual: 900, dia: 18, status: "Pendente" }); });
  // sem uma comissão anotada, nada nasce em janeiro
  await comPessoa(async ({ diz, ler }) => { await semClaude(() => diz("minha comissão vai dar 500 dia 20")); assert.deepEqual((await ler()).incomes.map((i: any) => [i.month, i.descricao]), [["2026-12", "Salário"], ["2026-12", "Comissão"]]); });
});

test("3. o salário de todo mês não muda com um palpite, nem vira dinheiro que vem", async () => {
  for (const [t, v] of [["acho que meu salário vai para 3.000", 3000], ["talvez meu salário vá para 3.000 em janeiro", 3000], ["acho que vão aumentar meu salário para 3.000", 3000], ["acho que meu salário vai cair para 2.000", 2000], ["acho que meu salário é 3.000", 3000]] as [string, number][])
    for (const s of dosDois(ganhoFixo(v, "Salário"))) await comPessoa(async ({ diz, ler }) => {
      const r = await comClaude(s, () => diz(t)), d = await ler(), ensinada = r.match(/me diga: \*(.+)\*\.$/)?.[1];
      assert.match(r, /^Aqui você recebe \*R\$ 2\.800,00\* \(Salário\), e não mexi nisso\. Quando for certo, me diga: /, t);
      assert.deepEqual([salarios(d), extras(d), devem(d), livre(d)], [[["2026-12", 2800]], [], [], LIVRE0], t);
      // a frase que o app ensina muda
      await semClaude(() => diz(ensinada!));
      assert.equal(salarios(await ler())[0][1], v, ensinada);
    });
  // "vai ser", com o salário deste mês já recebido: também é o de todo mês
  await comPessoa(async ({ diz, ler }) => { const r = await semClaude(() => diz("acho que meu salário vai ser 3.000")); assert.match(r, /não mexi nisso/); assert.deepEqual([devem(await ler()), livre(await ler())], [[], LIVRE0]); });
});

test("4. \"na verdade 900\", logo depois do palpite: continua palpite, e não vira gasto nem dinheiro certo", async () => {
  for (const t of ["na verdade 900", "na verdade são uns 900", "é 900", "900", "não, 900", "a comissão é 900", "corrige a comissão para 900"]) for (const s of dosDois({ ...ganhoFixo(900, "Comissão", { dia: 20, parcelas: 1 }), resposta: "Pronto, anotei 900 certinho para você." })) await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz(PALPITE));
    const r = await comClaude(s, () => diz(t)), d = await ler();
    assert.deepEqual([devem(d), extras(d), d.bills.length, livre(d)], [[["Comissão", 20, 900]], [], 0, LIVRE0], t);
    assert.match(r, /^Entendi: devem entrar uns \*R\$ 900,00\* \(Comissão\) dia 20 de dezembro\. Só conto com esse dinheiro quando ele cair\.$/, t);
  });
  // o dia também
  for (const t of ["na verdade dia 22", "não, 22"]) await comPessoa(async ({ diz, ler }) => { await semClaude(async () => { await diz(PALPITE); await diz(t); }); assert.deepEqual(devem(await ler()), [["Comissão", 22, 1100]], t); });
  // mais tarde, com outra conversa no meio: só com o nome. O "900" solto não é dela
  for (const s of dosDois(ganhoFixo(900, "Comissão", { dia: 20, parcelas: 1 }))) await comPessoa(async ({ diz, ler }) => {
    await semClaude(async () => { await diz(PALPITE); await diz("quanto posso gastar?"); });
    await comClaude(s, () => diz("corrige a comissão para 900"));
    assert.deepEqual([devem(await ler()), extras(await ler()), livre(await ler())], [[["Comissão", 20, 900]], [], LIVRE0]);
  });
  // com outro assunto, segue como sempre
  await comPessoa(async ({ diz, ler }) => { await semClaude(async () => { await diz(PALPITE); await diz("900 de tênis"); }); const d = await ler(); assert.deepEqual([d.bills.map((b: any) => b.valor), devem(d)], [[900], [["Comissão", 20, 1100]]]); });
});

test("5. \"fechou, são 1.100 dia 20\": agora é certo, entra a receber uma vez, e o app não chama de gasto", async () => {
  for (const t of ["fechou, são 1.100 dia 20", "fechou em 1.100 dia 20", "confirmou, 1100 dia 20", "é certo, 1.100 dia 20", "a comissão fechou em 1.100, dia 20", "confirmou"]) for (const s of dosDois(ganhoFixo(1100, "Comissão", { dia: 20, parcelas: 1 }))) await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz(PALPITE));
    const r = await comClaude(s, () => diz(t)), d = await ler();
    assert.doesNotMatch(r, /gasto/, t);
    assert.deepEqual([extras(d), d.incomes[1].dia, devem(d), livre(d)], [[["Comissão", 1100, "Pendente"]], 20, [], 1015], t);
    await semClaude(() => diz("recebi 1100 de comissão", { today: "2026-12-20" }));
    assert.deepEqual(extras(await ler()), [["Comissão", 1100, "Recebido"]], t);
  });
  // dois dias depois, com outra conversa no meio: o valor diz de qual ela fala
  await comPessoa(async ({ diz, ler }) => { await semClaude(async () => { await diz(PALPITE); await diz("quanto posso gastar?"); await diz("fechou, são 1.100 dia 20"); }); assert.deepEqual([extras(await ler()), devem(await ler())], [[["Comissão", 1100, "Pendente"]], []]); });
  // "certo" e "fechou", soltos, são só um "ok"
  for (const t of ["certo", "fechou", "fechado"]) await comPessoa(async ({ diz, ler }) => { await semClaude(async () => { await diz(PALPITE); await diz(t); }); assert.deepEqual([extras(await ler()), devem(await ler()), livre(await ler())], [[], [["Comissão", 20, 1100]], LIVRE0], t); });
});

test("6. \"entre 500 e 800\" é um dinheiro só, pelo menor, e não uma conta de R$ 800 nem o costume de todo mês", async () => {
  for (const [t, nome] of [["acho que vou receber entre 500 e 800 de comissão", "Comissão"], ["acho que cai entre 500 e 800 do freela", "Freela"], ["acho que esse mês a comissão vem de 500 a 800", "Comissão"], ["talvez entre uns 500 ou 800 de freela", "Freela"]] as [string, string][])
    for (const s of [...dosDois(ganhoFixo(500, nome, { parcelas: 1 })), [ganhoFixo(800, nome, { parcelas: 1 })], [{ fontes: [{ nome, dias: [], fixo: false, de: 500, ate: 800 }] }]] as Volta[][]) await comPessoa(async ({ diz, ler }) => {
      const r = await comClaude(s, () => diz(t)), d = await ler();
      assert.deepEqual([devem(d), extras(d), d.recurring.length, d.bills.length, livre(d)], [[[nome, null, 500]], [], 5, 0, LIVRE0], `${t}: ${r}`);
    });
  // "entre o dia 20 e o 25" não é valor
  await comPessoa(async ({ diz, ler }) => { await semClaude(() => diz("acho que cai uns 500 do freela entre 20 e 25")); assert.equal(livre(await ler()), LIVRE0); });
  await comPessoa(async ({ diz }) => assert.match(await semClaude(() => diz("acho que cai uns 500 do freela dia 30", { today: "2027-01-31" })), /dia 28 de fevereiro/));
});

test("6b. \"500 do João e 800 da Ana\", dito em dúvida: nenhum dos dois entra no livre", async () => {
  const dois = [ganhoFixo(500, "João", { parcelas: 1 }), ganhoFixo(800, "Ana", { parcelas: 1 })].flatMap((x) => x.acoes);
  await comPessoa(async ({ diz, ler }) => {
    const r = await comClaude([{ acoes: dois }], () => diz("acho que vou receber 500 do João e 800 da Ana")), d = await ler();
    assert.deepEqual([devem(d), extras(d), livre(d)], [[["João", null, 500], ["Ana", null, 800]], [], LIVRE0], r);
  });
  await comPessoa(async ({ diz, ler }) => { const r = await semClaude(() => diz("acho que vou receber 500 do João e 800 da Ana")); assert.deepEqual([extras(await ler()), livre(await ler())], [[], LIVRE0], r); });
  // o que ela afirma na mesma frase continua certo
  await comPessoa(async ({ diz, ler }) => { await comClaude([{ acoes: dois }], () => diz("acho que vou receber 500 do João e vou receber 800 da Ana dia 20")); const d = await ler(); assert.deepEqual([devem(d), extras(d)], [[["João", null, 500]], [["Ana", 800, "Pendente"]]]); });
});

test("7. passou do dia e não caiu: continua na lista até o mês acabar, igual nas duas perguntas", async () => {
  await comPessoa(async ({ diz }) => semClaude(async () => {
    await diz(PALPITE);
    const o = { today: "2026-12-21" };
    assert.equal(await diz("o que tenho a receber?", o), "*Devia ter entrado*\nComissão: dia 20, uns R$ 1.100,00\nEntra no livre quando cair.");
    assert.match(await diz("quando recebo?", o), /\*Comissão\*: devia entrar dia 20 de dezembro/);
    assert.doesNotMatch(await diz("o que tenho a receber?", { today: "2027-01-02" }), /Comissão/);
  }));
});

test("8. \"Já caiu?\" respondido com \"só veio 500\" ou \"caiu\": entra como ganho, e nunca como gasto", async () => {
  for (const falas of [["só veio 500"], ["veio só 500"], ["caiu", "500"], ["sim", "500"]]) await comPessoa(async ({ diz, ler, muda }) => {
    await semClaude(() => diz(PALPITE));
    // a pergunta do dia (a conversa guarda a hora de verdade)
    await muda((d) => { d.esperando = { nome: "Comissão", entrada: true, em: new Date().toISOString() }; });
    for (const t of falas) await semClaude(() => diz(t, { today: "2026-12-20", agora: new Date() }));
    const d = await ler();
    assert.deepEqual([extras(d), d.bills.length], [[["Comissão", 500, "Recebido"]], 0], falas.join(" + "));
  });
});

test("9. dois palpites sem nome, em dias diferentes, são dois; no mesmo dia, ou corrigindo, o novo troca o antigo", async () => {
  const sem = (v: number, dia: number) => ["Recebimento", dia, v];
  for (const s of dosDois(ganhoFixo(300, "Salário", { dia: 18, parcelas: 1 }))) for (const [segunda, ficam] of [
    ["acho que vêm uns 300 na sexta", [sem(500, 15), sem(300, 18)]], ["na verdade uns 300", [sem(300, 15)]], ["acho que caem uns 300 amanhã", [sem(300, 15)]], ["na verdade uns 300 na sexta", [sem(300, 18)]],
  ] as [string, unknown[]][]) await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz("acho que caem 500 amanhã"));
    const r = await comClaude(s, () => diz(segunda)), d = await ler();
    assert.deepEqual([devem(d), extras(d), d.bills.length, livre(d)], [ficam, [], 0, LIVRE0], `${segunda}: ${r}`);
  });
  // um cai, ou fica certo, e o outro continua esperando
  for (const [t, dia, ex] of [["recebi 500", "2026-12-15", ["Recebimento", 500, "Recebido"]], ["fechou, são 500 amanhã", HOJE, ["Recebimento", 500, "Pendente"]]] as [string, string, unknown[]][]) await comPessoa(async ({ diz, ler }) => {
    await semClaude(async () => { await diz("acho que caem 500 amanhã"); await diz("acho que vêm uns 300 na sexta"); await diz(t, { today: dia }); });
    assert.deepEqual([extras(await ler()), devem(await ler())], [[ex], [sem(300, 18)]], t);
    // e o que ficou certo não muda quando o outro também fica
    if (dia === HOJE) { await semClaude(() => diz("fechou, são 300 na sexta")); assert.deepEqual([extras(await ler()), devem(await ler())], [[ex, ["Recebimento", 300, "Pendente"]], []]); }
  });
});

test("10. \"a comissão não vem mais\" e \"apaga a comissão\": só o palpite sai, com Desfazer; a de todo mês pergunta; o que caiu fica", async () => {
  const APAGAR = acao({ tipo: "apagar", descricao: "Comissão" });
  for (const t of ["a comissão não vem mais", "apaga a comissão", "não vem mais"]) for (const s of dosDois({ acoes: [APAGAR] })) await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz(PALPITE));
    assert.equal(await comClaude(s, () => diz(t)), "Tirei *Comissão*: uns *R$ 1.100,00* dia 20 de dezembro. O livre não muda, porque esse dinheiro ainda não contava.\nSe foi engano, mande *desfazer*.", t);
    assert.deepEqual([devem(await ler()), livre(await ler()), (await ler()).conversa.at(-1).cartoes?.botoes?.map((b: any) => b.titulo)], [[], LIVRE0, ["Desfazer"]], t);
    await semClaude(() => diz("desfazer"));
    assert.deepEqual(devem(await ler()), [["Comissão", 20, 1100]], t);
  });
  const fixa = (status: string) => (d: any) => { d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Comissão", ganhoManual: 900, dia: 18, status }); };
  const comissoes = (d: any) => d.incomes.filter((i: any) => i.descricao === "Comissão").map((i: any) => [i.month, i.ganhoManual, i.status]);
  for (const t of ["a comissão não vem mais", "apaga a comissão"]) {
    // a de todo mês: pergunta antes, e cada resposta faz o que diz
    for (const s of dosDois({ acoes: [APAGAR] })) for (const [resposta, fica] of [["só em dezembro", [["2027-01", 900, "Pendente"]]], ["não vou receber a comissão esse mês", [["2027-01", 900, "Pendente"]]], ["parou de vez", []], ["não recebo mais comissão", []]] as [string, unknown[]][]) await comPessoa(async ({ diz, ler }) => {
      assert.equal(await comClaude(s, () => diz(t)), "*Comissão* está nos seus ganhos de todo mês: R$ 900,00. Não vem só em dezembro, ou parou de vez?", t);
      assert.deepEqual(comissoes(await ler()), [["2026-12", 900, "Pendente"]], t);
      await semClaude(() => diz(resposta));
      assert.deepEqual([comissoes(await ler()), livre(await ler())], [fica, LIVRE0], resposta);
    }, fixa("Pendente"));
    // já caiu: não sai, e a pergunta é só do que vem depois
    await comPessoa(async ({ diz, ler }) => {
      assert.match(await semClaude(() => diz(t)), /^Os \*R\$ 900,00\* que já caíram em dezembro ficam como estão\..*\n\*Comissão\* está nos seus ganhos de todo mês: R\$ 900,00\. Paro de contar com ela daqui para a frente\?$/);
      await semClaude(() => diz("sim"));
      assert.deepEqual(comissoes(await ler()), [["2026-12", 900, "Recebido"]], t);
    }, fixa("Recebido"));
  }
  // a que costuma cair e muda de valor também pergunta
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await semClaude(() => diz("a comissão não vem mais")), /^\*Comissão\* costuma cair todo mês\. Não vem só em dezembro, ou parou de vez\?$/);
    await semClaude(() => diz("só esse mês"));
    assert.deepEqual((await ler()).fontes.map((f: any) => [f.nome, f.pula]), [["Comissão", ["2026-12"]]]);
  }, (d) => { d.fontes = [{ id: "f1", nome: "Comissão", dias: [20], de: 500, ate: 1200, em: "2026-11-01T12:00:00Z" }]; });
});

test("11. comissão que já caiu e palpite de outra: \"apaga a comissão\" pergunta qual das duas, e cada resposta tira só a dela", async () => {
  const QUAL = "Qual *comissão*: a que já caiu, *R$ 500,00*, ou a que deve entrar, uns *R$ 1.100,00* dia 20 de dezembro?";
  const avulsa = (d: any) => { d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Comissão", tipo: "Outro", ganhoManual: 500, dia: 10, status: "Recebido" }); };
  const TEM = ["Comissão", 500, "Recebido"], VEM = ["Comissão", 20, 1100];
  for (const s of dosDois({ acoes: [acao({ tipo: "apagar", descricao: "Comissão" })] })) for (const [t, ganhos, palpite] of [["apaga o ganho comissão", [], [VEM]], ["a que já caiu", [], [VEM]], ["a de 500", [], [VEM]], ["apaga o palpite da comissão", [TEM], []], ["a que deve entrar", [TEM], []], ["a segunda", [TEM], []], ["a do dia 20", [TEM], []]] as [string, unknown[], unknown[]][]) await comPessoa(async ({ diz, ler }) => {
    await semClaude(() => diz(PALPITE));
    assert.equal(await comClaude(s, () => diz("apaga a comissão")), QUAL);
    assert.deepEqual([extras(await ler()), devem(await ler()), (await ler()).conversa.at(-1).cartoes.botoes.map((b: any) => [b.titulo, b.texto])], [[TEM], [VEM], [["A que já caiu", "apaga o ganho comissão"], ["A que deve entrar", "apaga o palpite da comissão"]]]);
    const r = await semClaude(() => diz(t));
    assert.deepEqual([extras(await ler()), devem(await ler())], [ganhos, palpite], `${t}: ${r}`);
  }, avulsa);
  // "não vem mais" só pode ser a que ainda vem
  await comPessoa(async ({ diz, ler }) => { await semClaude(async () => { await diz(PALPITE); await diz("a comissão não vem mais"); }); assert.deepEqual([extras(await ler()), devem(await ler())], [[TEM], []]); }, avulsa);
});

test("12. dois palpites sem nome e \"não vem mais\": pergunta qual, e sai só o dito", async () => {
  const D15 = ["Recebimento", 15, 500], D18 = ["Recebimento", 18, 300], dois = async (diz: F["diz"]) => { await semClaude(async () => { await diz("acho que caem 500 amanhã"); await diz("acho que vêm uns 300 na sexta"); }); };
  for (const s of dosDois({ resposta: "Que pena." })) for (const [t, ficam] of [["o primeiro", [D18]], ["o de 300", [D15]], ["os 300", [D15]], ["dia 15", [D18]], ["os 500 do dia 15 não vêm mais", [D18]]] as [string, unknown[]][]) await comPessoa(async ({ diz, ler }) => {
    await dois(diz);
    assert.equal(await comClaude(s, () => diz("não vem mais")), "Qual deles não vem mais: *R$ 500,00* dia 15 de dezembro ou *R$ 300,00* dia 18 de dezembro?");
    assert.deepEqual([devem(await ler()), (await ler()).conversa.at(-1).cartoes.botoes.map((b: any) => [b.titulo.replace(/\u00a0/g, " "), b.texto])], [[D15, D18], [["R$ 500,00, dia 15", "os 500 do dia 15 não vêm mais"], ["R$ 300,00, dia 18", "os 300 do dia 18 não vêm mais"]]]);
    const r = await semClaude(() => diz(t));
    assert.deepEqual([devem(await ler()), livre(await ler())], [ficam, LIVRE0], `${t}: ${r}`);
    await semClaude(() => diz("desfazer"));
    assert.equal(devem(await ler()).length, 2, t);
  });
  // já dizendo qual, não pergunta; e "apaga os 500" com um gasto de 500 não é o palpite
  for (const [t, ficam] of [["o dinheiro do dia 18 não vem mais", [D15]], ["apaga os 500", [D18]], ["os 300 não vêm mais", [D15]]] as [string, unknown[]][]) await comPessoa(async ({ diz, ler }) => { await dois(diz); const r = await semClaude(() => diz(t)); assert.deepEqual(devem(await ler()), ficam, `${t}: ${r}`); });
  await comPessoa(async ({ diz, ler }) => { await dois(diz); await semClaude(async () => { await diz("celular 500"); await diz("apaga os 500"); }); assert.deepEqual(devem(await ler()), [D15, D18]); });
});
