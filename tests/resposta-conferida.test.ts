// A resposta de quem conversa só sai com número certo, e um número que não bate não derruba a resposta inteira: a soma do
// que a frase cita passa, quem escreveu corrige uma vez, e no fim cai só a frase errada. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { anotadosDe, conferirResposta, falaSegura, respostaSegura, semAFraseErrada, valoresQuePode, valorInventado } from "../src/lib/quadro";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "conferida-"));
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
  const u = (await criarUsuario(`Pessoa ${++n}`, `conferida${n}`, `senha-conferida-${n}-123`)).usuario!;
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

const QUADRO = `Livre até o fim de dezembro: R$ 245,00 para 20 dias (R$ 12,25 por dia).
Separado para guardar neste mês: R$ 840,00 (ainda não guardou), já descontado do livre. Se não guardar nada, pagas todas as contas sobram R$ 1.085,00.
Vai entrar: 5/1 Salário R$ 2.800,00.
Vai sair: atrasada desde 10/12: Aluguel R$ 1.300,00; 15/12 Internet R$ 100,00; 18/12 Academia R$ 90,00; 20/12 Luz R$ 180,00; 22/12 Netflix R$ 45,00. Tudo isso já está descontado do livre.
Últimos gastos anotados: 12/12 Almoço R$ 42,00; 11/12 Remédio R$ 39,10.
Devem a ela: Bruno R$ 50,00.
Guardado: nada anotado.
Recebe também, com valor que varia: Reembolso de combustível: todo dia 10, de R$ 300,00 a R$ 400,00.`;
const passa = (r: string, mensagem = "oi, to sem grana ate sexta oq eu faço") => respostaSegura(r, { quadro: QUADRO, mensagem, hoje: HOJE }) !== null;

test("1. a soma e a diferença do que a frase cita passam; a conta errada, a de outra coisa e o número solto, não", () => {
  for (const r of [
    "A internet e a academia somam R$ 190,00.", "De conta, vencem a internet no dia 15 e a academia no dia 18: R$ 190,00 as duas.", "São R$ 190,00 da internet e da academia.",
    "A internet, a academia e a luz, R$ 370,00 no total.", "Internet: R$ 100,00\nAcademia: R$ 90,00\nLuz: R$ 180,00\nTotal: R$ 370,00", "A luz é R$ 80,00 mais cara que a internet.", "A internet é R$ 80,00 mais barata que a luz.", "O aluguel já foi; a internet e a academia somam R$ 190,00.", "Tirando o aluguel, a internet e a academia somam R$ 190,00.",
    "7 dias a R$ 12,25 dão R$ 85,75.", "Até sexta dá R$ 61,25.", "Até o Natal dá R$ 147,00.", "Até lá dá R$ 61,25, contando hoje.", "O almoço e o remédio deram R$ 81,10 juntos.", "A internet vence no dia 15 e a luz no dia 20.",
  ]) assert.ok(passa(r), r);
  for (const r of [
    "A internet e a academia somam R$ 280,00.", "A internet e a luz somam R$ 190,00.", "A internet, a academia e a luz somam R$ 190,00.", "As contas somam R$ 190,00.",
    "A internet e a academia somam R$ 180,00.", "Internet e academia: R$ 100,00 as duas.", "A luz é R$ 90,50 mais cara que a internet.", "A luz é R$ 45,00 mais cara que a internet.", "A internet é R$ 80,00 mais cara que a luz.", "A luz veio R$ 45,00 mais cara.", "Pagando a internet, a luz e a academia, saem R$ 270,00.", "Internet: R$ 100,00\nLuz: R$ 180,00\nAcademia: R$ 90,00\nTotal: R$ 270,00", "Internet: R$ 100,00\nAcademia: R$ 90,00\nTotal: R$ 180,00",
    "Até sexta dá R$ 85,75.", "Até o salário dá R$ 269,50.", "Até o salário dá R$ 281,75.", "Até o Natal dá R$ 245,50.", "Você tem R$ 335,00 livres.", "A luz vence dia 15.", "A internet vence no dia 20.", "O salário cai dia 10.", "Internet: R$ 100,00\nAcademia: R$ 90,00\nTotal: R$ 290,00",
  ]) assert.ok(!passa(r), r);
  // até o dinheiro cair a conta só aguenta menos por dia: é esse que se multiplica
  const aperto = QUADRO.replace("\n", "\nMas até o próximo dinheiro cair a conta só aguenta R$ 8,00 por dia.\n"), com = (r: string) => respostaSegura(r, { quadro: aperto, mensagem: "e até sexta?", hoje: HOJE }) !== null;
  assert.deepEqual(["Até sexta dá R$ 40,00.", "Até sexta dá R$ 61,25."].map(com), [true, false]);
  // sorteio: de duas a quatro coisas citadas, só a soma delas passa
  const itens = { internet: 100, academia: 90, luz: 180, netflix: 45, aluguel: 1300 } as Record<string, number>, nomes = Object.keys(itens);
  for (let k = 1; k < 32; k++) {
    const l = nomes.filter((_, i) => k & (1 << i));
    if (l.length < 2) continue;
    const certo = l.reduce((a, x) => a + itens[x], 0), br = (v: number) => v.toFixed(2).replace(".", ",");
    const frase = (v: number) => `${l.slice(0, -1).map((x) => `a ${x}`).join(", ")} e a ${l.at(-1)} somam R$ ${br(v)}`;
    assert.ok(passa(frase(certo)), frase(certo));
    for (const erro of [certo + 1, certo - 1, certo + 10, certo * 2, certo + 0.5]) assert.ok(!passa(frase(erro)), frase(erro));
  }
});

test("1. \"paguei 50 dia 10\" são 50 reais no dia 10, e não 50 dias: nem 50 x 50, nem 50 por dia, nem um gasto de 2.500", () => {
  const m = "paguei 50 dia 10";
  assert.ok(passa("Os R$ 50,00 do dia 10 já contam.", m));
  for (const r of ["Isso soma R$ 2.500,00 no ano.", "Ficou R$ 1,00 de diferença.", "No total são R$ 612,50."]) assert.ok(!passa(r, m), r);
  assert.deepEqual([50, 2500].map((v) => valorInventado(v, { quadro: QUADRO, mensagem: m })), [false, true]);
  // um número dito uma vez não multiplica a si mesmo
  assert.deepEqual([[625, "uber 25"], [25, "uber 25"], [25, "5 lanches de 5"], [30, "dividi 90 em 3"], [60, "3 pizzas de 20"]].map(([v, t]) => valorInventado(v as number, { quadro: "", mensagem: t as string })), [true, false, false, false, false]);
  // a contagem de verdade continua valendo
  assert.ok(passa("Em 5 dias são R$ 250,00.", "gasto 50 por dia, 5 dias"));
  assert.ok(passa("São R$ 50,00 por mês.", "500 dia 20 em 10x"));
});

// (por ora, só na conta de mentira: é ela que manda `anotado`)
test("1. vezes e metade valem com as partes na mesma frase, e no centavo; sem as partes, ou com a conta errada, não", () => {
  const noTeste = (r: string) => respostaSegura(r, { quadro: QUADRO, mensagem: "oi, to sem grana ate sexta oq eu faço", hoje: HOJE, anotado: [] }) !== null;
  for (const r of ["Faltam 5 parcelas de R$ 45,00, contando a deste mês: R$ 225,00.", "São 12 meses de R$ 42,00: R$ 504,00.", "R$ 19,55 para cada um, metade dos R$ 39,10.", "Metade dos R$ 45,00 é R$ 22,50.", "O dobro de R$ 42,00 é R$ 84,00.", "Os R$ 1.300,00 em 4 vezes dão R$ 325,00."]) { assert.ok(noTeste(r), r); assert.ok(!passa(r), `fora do teste não muda: ${r}`); }
  for (const r of [
    "Faltam 5 parcelas de R$ 45,00: R$ 226,00.", "Faltam 5 parcelas de R$ 45,00: R$ 180,00 e mais R$ 47,00.", "São 12 meses de R$ 42,00: R$ 540,00.", "Metade dos R$ 45,00 é R$ 23,50.", "R$ 19,60 para cada um, metade dos R$ 39,10.",
    // as partes noutra frase, ou nenhuma
    "Faltam 5 parcelas de R$ 45,00. No total, R$ 225,00.", "No total são R$ 225,00.", "Cada um paga metade: R$ 19,55.", "Sai por R$ 225,00 em 5 parcelas.",
    // a parte também precisa existir
    "Faltam 5 parcelas de R$ 47,00: R$ 235,00.",
  ]) assert.ok(!noTeste(r), r);
});

test("1. o que está em 'Já anotado' ou em ITENS existe, com o nome certo; o inventado e o de outro nome, não", () => {
  const anotado = anotadosDe(["ganho nov/26: Unhas 1950", "ganho nov/26: Bolos 730", "ganho nov/26: Faxina do escritório 450", "gasto dez/26 dia 5: Mercado do João 240", "conta fixa: Imposto do MEI 81,9"], [{ nome: "Rui", total: 95, falta: 60 }]);
  assert.deepEqual(anotado.map((a) => a.valor), [1950, 730, 450, 240, 81.9, 95, 60]);
  const com = (r: string) => respostaSegura(r, { quadro: QUADRO, mensagem: "mês passado eu tirei mais com bolo ou com faxina", hoje: HOJE, anotado }) !== null;
  for (const r of ["Com bolo: foram R$ 730,00 em novembro.", "Os bolos deram R$ 730,00 e a faxina do escritório R$ 450,00, R$ 280,00 a mais.", "O imposto é de R$ 81,90.", "O Rui ainda te deve R$ 60,00.", "Unhas e bolos: R$ 1.950,00 e R$ 730,00, ou R$ 2.680,00."]) { assert.ok(com(r), r); assert.ok(!passa(r), r); }
  for (const r of ["Com bolo: foram R$ 1.950,00 em novembro.", "Com bolo: foram R$ 750,00 em novembro.", "Seu maior ganho do mês passado foi de R$ 1.950,00.", "Os bolos deram R$ 730,00, e no ano R$ 8.000,00.", "Com faxina foram R$ 730,00."]) assert.ok(!com(r), r);
});

test("1. dividir, metade, terço e vezes (até 12) de um valor que existe; o dia do que está anotado; e 'eu e mais 3' são pessoas, e não R$ 3,00", () => {
  const anotado = anotadosDe(["gasto dez/26 dia 11: Cerveja 38", "gasto dez/26 dia 3: Gasolina 180", "gasto dez/26 dia 10: Gasolina 150", "conta fixa: Internet da casa 99,9"], [{ nome: "Comissão", total: 640, falta: 640, dia: 23 }]);
  assert.deepEqual(anotado.map((a) => a.dia), [11, 3, 10, undefined, 23]);
  const com = (mensagem: string) => (r: string) => respostaSegura(r, { quadro: QUADRO, mensagem, hoje: HOJE, anotado }) !== null, fora = (mensagem: string) => (r: string) => respostaSegura(r, { quadro: QUADRO, mensagem, hoje: HOJE }) !== null;
  const bar = "a cerveja de ontem foi eu e mais 3, paguei tudo e cada um me deve a parte dele", gas = "apaga a gasolina";
  for (const [m, r] of [
    [bar, "Os R$ 38,00 da cerveja divididos por quatro dão R$ 9,50 para cada um. Quem são os três?"], [bar, "Fica R$ 9,50 para cada um. Quem são?"], [bar, "São R$ 9,50 de cada um, R$ 28,50 dos três."],
    ["a cerveja foi eu e mais três", "R$ 9,50 cada."], ["a internet da casa agora é meio a meio com o vizinho", "Metade da internet é R$ 49,95."], ["um terço da comissão é da minha irmã", "Um terço de R$ 640,00 dá R$ 213,33."], ["um terço da comissão é da minha irmã", "O outro terço de R$ 640,00, ou melhor, dois terços, dá R$ 426,67."], ["pago a gasolina em 3 vezes", "R$ 180,00 em 3 vezes são R$ 60,00 por mês."],
    [gas, "Tem duas gasolinas em dezembro: a de R$ 150,00, do dia 10, e a de R$ 180,00, do dia 3. Qual delas sai?"], [gas, "A de R$ 180,00 foi no dia 3."], ["quando cai a comissão?", "A comissão de R$ 640,00 cai dia 23."],
  ]) { assert.ok(com(m)(r), `${m}: ${r}`); if (r !== "R$ 9,50 cada.") assert.ok(!fora(m)(r), `fora do teste não muda: ${r}`); }
  for (const [m, r] of [
    // a conta errada, e o número que ninguém disse
    [bar, "Fica R$ 12,60 para cada um."], [bar, "Os R$ 38,00 por quatro dão R$ 9,75."], [bar, "Fica R$ 3,00 para cada um."], [bar, "São R$ 27,30 dos três."], ["a cerveja foi cara", "Fica R$ 9,50 para cada um."], ["a internet da casa agora é meio a meio com o vizinho", "Metade da internet é R$ 45,95."], [bar, "Os R$ 38,00 em 4 vezes dão R$ 9,60."],
    // o dia de outro, e o que não é de nada
    [gas, "A de R$ 180,00 foi no dia 10, e a de R$ 150,00 no dia 3."], [gas, "A gasolina foi no dia 27."], ["oi", "O mercado foi no dia 3."],
  ]) assert.ok(!com(m)(r), `${m}: ${r}`);
  assert.deepEqual(valoresQuePode({ quadro: "", mensagem: bar, anotado }), [38]); assert.deepEqual(valoresQuePode({ quadro: "", mensagem: "eu e mais 3 pagamos 40 reais, e mais 10 reais da bala", anotado }), [40, 10]); assert.deepEqual(valoresQuePode({ quadro: "", mensagem: bar }), [3]);
});

test("2. o número que não bate é dito a quem escreveu; no fim, cai só a frase dele, se o resto se sustenta", () => {
  const sabe = { quadro: QUADRO, mensagem: "to sem grana ate sexta, oq eu faço", hoje: HOJE };
  assert.deepEqual(conferirResposta("Você tem R$ 245,00 livres. A soma dá R$ 777,00, uns 13% do salário.", sabe), { numeros: ["R$ 777,00", "13%"] });
  assert.deepEqual(conferirResposta("Seu livre é de R$ 2.800,00. A luz é R$ 180,00.", sabe), { numeros: ["R$ 2.800,00"] });
  assert.deepEqual(conferirResposta("Sou o Claude. São R$ 777,00.", sabe), { numeros: [] });
  assert.equal(semAFraseErrada("Semana apertada é ruim mesmo. Até sexta vencem a internet e a academia. Isso dá R$ 777,00 no total.\nO aluguel está em aberto desde o dia 10. Você já pagou?", sabe), "Semana apertada é ruim mesmo. Até sexta vencem a internet e a academia. O aluguel está em aberto desde o dia 10. Você já pagou?");
  // o que dependia da frase cortada vai junto
  assert.equal(semAFraseErrada("A internet vence dia 15 e a academia dia 18. São R$ 777,00. Então sobra pouco.", sabe), "A internet vence dia 15 e a academia dia 18.");
  // não se sustenta: perdeu a ressalva, ficou um "pode" sem número, só a pergunta, ou quem perguntou quanto fica sem o número
  for (const r of ["Dá para ir no cinema sim, fica tranquila. Mas só até R$ 777,00.", "Pode gastar, está tudo certo com o mês. São R$ 777,00 livres.", "Sobraram R$ 777,00 neste mês. Quer que eu mostre as contas?", "R$ 777,00."]) assert.equal(semAFraseErrada(r, sabe), null, r);
  assert.equal(semAFraseErrada("Esse mês está mais apertado que o outro. São R$ 777,00 em contas.", { ...sabe, mensagem: "quanto falta pagar?" }), null);
});

const LIVRE = "Semana apertada é ruim mesmo, mas dá para atravessar. Você gastou R$ 777,00 à toa. O aluguel está em aberto desde o dia 10. Você já pagou?";
test("3. quem escreveu corrige uma vez: recebe o número recusado e os que existem, e a conta dele soma as duas", async () => {
  const { readDoc, comUsuario, ADMIN } = await import("../src/lib/store") as any;
  const gasto = async () => (await comUsuario(ADMIN, () => readDoc())).aiUsage.totalUsd as number;
  await comPessoa(async ({ diz }) => {
    const antes = await gasto();
    await comClaude([{ resposta: LIVRE }, { resposta: "Até sexta vencem a internet e a academia, R$ 190,00 as duas. O resto espera." }], async (p) => {
      assert.equal(await diz("to sem grana ate sexta, oq eu faço"), "Até sexta vencem a internet e a academia, R$ 190,00 as duas. O resto espera.");
      assert.equal(p.length, 2);
      const recado = p[1].messages.at(-1).content.replace(/\u00a0/g, " ");
      assert.match(recado, /"R\$ 777,00" não bate/);
      assert.match(recado, /Valores que existem: .*R\$ 245,00.*R\$ 100,00/);
      // as mesmas instruções (é o que está no cache) e uma saída curta
      assert.deepEqual([p[1].system, p[1].output_config, p[1].messages[0]], [p[0].system, p[0].output_config, p[0].messages[0]]);
      assert.ok(p[1].max_tokens <= 1500);
    });
    const { custoUsd } = await import("../src/lib/config"), { aiState } = await import("../src/lib/config");
    const modelo = (await comUsuario(ADMIN, async () => aiState(await readDoc(), HOJE))).model;
    assert.ok(Math.abs((await gasto()) - antes - 2 * custoUsd(modelo, 1000, 100, 0, 10_000)) < 1e-6, "as duas leituras entram na conta");
  });
});
test("3. errou de novo: cai só a frase; não se sustenta: responde o app. O número errado não sai nunca", async () => {
  await comPessoa(async ({ diz }) => {
    await comClaude([{ resposta: LIVRE }, { resposta: LIVRE.replace("777", "888") }], async (p) => {
      assert.equal(await diz("to sem grana ate sexta, oq eu faço"), "Semana apertada é ruim mesmo, mas dá para atravessar. O aluguel está em aberto desde o dia 10. Você já pagou?");
      assert.equal(p.length, 2, "é a última chance");
    });
    await comClaude([{ resposta: LIVRE }, { status: 500 }], async (p) => { assert.match(await diz("to sem grana ate sexta, oq eu faço"), /^Semana apertada é ruim mesmo, mas dá para atravessar\. O aluguel/); assert.equal(p.length, 2); });
    for (const [a, b] of [["São R$ 777,00.", "São R$ 888,00."], ["Pode gastar R$ 2.800,00.", "Você pode gastar R$ 1.300,00 tranquila."]])
      await comClaude([{ resposta: a }, { resposta: b }], async () => assert.doesNotMatch(await diz("e aí, como fica a minha vida?"), /777|888|gastar R\$ (?:2\.800|1\.300)|tranquila/));
  });
});
test("3. não gasta à toa: com ação, com outra recusa ou sem lugar no teto, não pergunta de novo", async () => {
  await comPessoa(async ({ diz, muda, uid }) => {
    await comClaude([{ acoes: [acao({ valor: 40, descricao: "Mercado" })], resposta: "Semana puxada, já foram R$ 777,00." }], async (p) => { assert.match(await diz("ai gastei mais 40 no mercado, que semana"), /^Anotado|Mercado/); assert.equal(p.length, 1); });
    await comClaude([{ resposta: "Sou o Claude, da Anthropic." }], async (p) => { assert.doesNotMatch(await diz("e você, é quem?"), /claude/i); assert.equal(p.length, 1); });
    // falta pouco para o teto: a primeira coube, a segunda não cabe na mesma reserva
    await comClaude([{ resposta: LIVRE, uso: { cache_read_input_tokens: 0, cache_creation_input_tokens: 0, input_tokens: 14_000, output_tokens: 4_000 } }], async (p) => { await diz("to sem grana ate sexta, oq eu faço"); assert.equal(p.length, 1); });
    void muda; void uid;
  });
});

test("4. a data que está nos dados, ou que ela acabou de dizer, fica na frase que vem antes do recibo", async () => {
  const sabe = { quadro: QUADRO, hoje: HOJE };
  for (const [f, msg] of [["A devolução costuma cair no dia 10.", "a gasolina é do trabalho, a firma me devolve"], ["Tomara que o dia 23 chegue logo.", "a festa é dia 23, gastei 50 no bolo"], ["Dia 5 já entra o salário.", "gastei 40 no mercado"], ["A de dezembro já caiu?", "a ana me paga 400 todo mês"]]) assert.equal(falaSegura(f, msg, sabe), f);
  // valor do quadro continua de fora, e dia que ninguém disse também
  for (const f of ["Ainda tem R$ 245,00 até o fim do mês.", "A luz é R$ 180,00.", "A devolução costuma cair no dia 27.", "A luz vence dia 15."]) assert.equal(falaSegura(f, "gastei 40 no mercado", sabe), null, f);
  await comPessoa(async ({ diz }) => {
    const r = await comClaude([{ separa: { dividiu: false, grupos: [{ nome: "Trabalho", itens: ["gasolina"] }], ganhos: [] }, resposta: "Faz sentido, é gasto da firma. A devolução costuma cair no dia 10." }], () => diz("a gasolina é do trabalho a firma me devolve"));
    assert.match(r, /A devolução costuma cair no dia 10\./);
  }, (d) => { d.fontes = [{ id: "r", nome: "Reembolso de combustível", dias: [10], de: 300, ate: 400, em: "2026-10-01" }]; });
});

test("5. o pedido diz o dia da semana e a hora do Recife, fora do que fica guardado", async () => {
  const { promptDaConversa } = await import("../src/lib/ai");
  await comPessoa(async ({ diz }) => {
    await comClaude([{ resposta: "Oi!" }], async (p) => {
      await diz("oi, bom dia, tudo certo por aí?", { hora: undefined, agora: new Date("2026-12-14T13:10:00Z") });
      assert.match(p[0].system[2].text, /segunda-feira \(ontem foi 2026-12-13\)\. Agora são 10h da manhã, no Recife\./);
      assert.doesNotMatch(p[0].system[0].text + p[0].system[1].text, /Agora são/);
    });
  });
  const ctx = { today: HOJE, contasEmAberto: [], ganhos: [] };
  for (const [hora, quando] of [[2, "2h da madrugada"], [15, "15h da tarde"], [21, "21h da noite"]] as const) assert.ok(promptDaConversa({ ...ctx, hora })[2].text.includes(`Agora são ${quando}`));
});

test("6. a previsão só deste mês fica guardada, fora do livre, sem mudar o costume nem o salário", async () => {
  const comissao = (d: any) => { d.fontes = [{ id: "c", nome: "Comissão", dias: [20], de: 300, ate: 900, em: "2026-10-01" }]; };
  for (const [frase, valor] of [["acho q esse mes vem uns 1100", 1100], ["esse mês a comissão deve vir 1.100", 1100]] as const) await comPessoa(async ({ diz, ler }) => {
    const r = await comClaude([{ acoes: [acao({ tipo: "ganho_fixo", descricao: "Comissão", valor, dia: 20, parcelas: 1 })], resposta: "Mês bom de vendas, então." }], () => diz(frase)), d = await ler();
    assert.equal(r, "Mês bom de vendas, então.\n\nEntendi: devem entrar uns *R$ 1.100,00* (Comissão) dia 20 de dezembro. Só conto com esse dinheiro quando ele cair.");
    // decisão de 27/12: o que ela diz em dúvida não entra no livre antes de cair (tests/previsao-em-duvida.test.ts)
    assert.deepEqual(d.incomes.map((i: any) => [i.descricao, i.ganhoManual, i.dia, i.status]), [["Salário", 2800, 5, "Recebido"]], r);
    assert.deepEqual([d.fontes[0].de, d.fontes[0].ate, d.fontes[0].previsto], [300, 900, { mes: "2026-12", valor, dia: 20 }]);
  }, comissao);
});

test("7. quem está sem dinheiro recebe o que vence e o que pode esperar, e não o livre do mês: com e sem ninguém para ler", async () => {
  const boa = "Calma, dá para atravessar. Até sexta vencem a internet e a academia, R$ 190,00 as duas. A luz pode esperar até o dia 20.";
  await comPessoa(async ({ diz, ler }) => {
    // mesmo que ele peça também o resumo do app, vai a resposta que ele escreveu
    for (const acoes of [[], [acao({ tipo: "resumo" })], [acao({ tipo: "contas" })]]) assert.equal(await comClaude([{ acoes, resposta: boa }], () => diz("oi, to sem grana ate sexta oq eu faço")), boa);
    // a consulta pedida sozinha continua do app
    assert.match(await comClaude([{ acoes: [acao({ tipo: "resumo" })] }], () => diz("como que ta o meu mes ai?")), /Livre no mês/);
    // sem ninguém para ler
    const r = await comClaude([{ status: 500 }], () => diz("oi, to sem grana ate sexta oq eu faço"));
    assert.equal(r, "Calma, vamos por partes.\nAté sexta (18/12) vencem: Internet, 15/12, R$ 100,00; Academia, 18/12, R$ 90,00. Ao todo, *R$ 190,00*.\nPodem esperar: Luz, 20/12, R$ 180,00; Netflix, 22/12, R$ 45,00.\nFora isso, segure em *R$ 13,61* por dia.\nO próximo dinheiro: Salário, 05/01, R$ 2.800,00.\nO aluguel ainda aparece em aberto, venceu dia 10. Já pagou?");
    // "até o salário cair" é o dia dele, e não o jeito de receber
    for (const t of ["oi, to sem dinheiro ate o salario cair", "sem dinheiro até o salário cair, o que eu faço?", "to sem grana até entrar o salário", "to apertada até o próximo salário", "to sem grana até receber"]) {
      const s = await comClaude([{ status: 500 }], () => diz(t));
      assert.match(s, /^Calma, vamos por partes\.\nAté 05\/01 vencem: Internet, 15\/12, R\$ 100,00;[^\n]*Ao todo, \*R\$ 415,00\*\.\nPodem esperar: Aluguel, 10\/01/, `${t}: ${s}`);
    }
    assert.equal((await ler()).fontes, undefined, "nada ficou guardado como jeito de receber");
  });
});

test("8. \"me lembra da luz\": a véspera e o dia, os dois na agenda", async () => {
  await comPessoa(async ({ diz, ler }) => {
    await comClaude([{ acoes: [acao({ tipo: "lembrete", descricao: "Pagar a luz", data: "2026-12-19" }), acao({ tipo: "lembrete", descricao: "Pagar a luz", data: "2026-12-20" })] }], () => diz("me lembra da luz"));
    assert.deepEqual((await ler()).compromissos.map((c: any) => [c.titulo, c.data]), [["Pagar a luz", "2026-12-19"], ["Pagar a luz", "2026-12-20"]]);
  });
});

test("9. as instruções não crescem de novo sem ninguém ver, e não brigam entre si", async () => {
  const { promptDaConversa } = await import("../src/lib/ai");
  const [fixo, conversa] = promptDaConversa({ today: HOJE, contasEmAberto: [], ganhos: [] }).map((b) => b.text);
  // 33.106 letras em 26/12, 31,8 mil depois do corte de 27/12: cada mensagem paga por elas. Entrou uma regra? Tire o repetido
  assert.ok(fixo.length + conversa.length <= 32_000, `foram ${fixo.length + conversa.length} letras`);
  assert.doesNotMatch(conversa, /ao pé da letra/);
  assert.match(fixo, /vale a dele/);
  assert.match(fixo, /dois lembretes, um na véspera e um no dia/);
  assert.match(fixo, /previsão só deste mês .*"parcelas" 1.*dito em dúvida, o aplicativo só conta quando cair/);
  assert.match(conversa, /o que outra pessoa passa a ela todo mês é ganho_fixo direto/i);
  assert.match(conversa, /com o nome ou o valor de cada parte na mesma frase/);
});
