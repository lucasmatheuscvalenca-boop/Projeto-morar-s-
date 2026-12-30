// O app percebe sozinho quando não entendeu: conta por dia e por tipo, só o número. A resposta sai
// como veio: trocar pelas palavras dele trocava conselho bom (revisor, 30/12). Pelo caminho inteiro da conversa, com a API de mentira. Dados inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "escuta-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

const HOJE = "2026-12-14", AGORA = new Date("2026-12-14T15:00:00Z");
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
const acao = (x: Record<string, unknown>) => ({ tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, vencimento: null, hora: null, codigo_boleto: "", ...x });
/** o que o cérebro de mentira responde; null: fora do ar. `soLeve`: só o modelo leve está de pé */
let responde: Partial<typeof nada> | null = {}, soLeve = false;
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response("{}", { status: 200 });
  const b = JSON.parse(String(init.body)) as { model: string };
  if (!responde || (soLeve && /opus/.test(b.model))) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "fora" } }), { status: 500, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify({ ...nada, ...responde }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const loja = () => import("../src/lib/store");
let quem = "", n = 0;
beforeEach(async () => {
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  responde = {}; soLeve = false;
  const { ADMIN, comUsuario, mutate, mutateDe } = await loja();
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(`Pessoa ${++n}`, `escuta${n}`, `senha-escuta-${n}-123`);
  if (!r.usuario) throw new Error(r.erro);
  quem = r.usuario.id;
  await mutateDe(ADMIN, (d) => { delete d.escuta; d.ai = { model: "claude-opus-5-5", limitUsd: 100, periodo: "mensal", tetoPessoaUsd: 5 }; d.aiUsage = { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] }; delete d.saude; });
  await comUsuario(quem, () => mutate((d) => {
    d.comecoFeito = d.passeioEm = "2026-10-01T12:00:00Z";
    d.settings = { ...d.settings, comecoEm: "2026-10-01", perfil: "clt", recebe: "fixo" };
    d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
    const g = (id: number, descricao: string, v: number, status: "Recebido" | "Pendente", dia: number) => ({ id, month: "2026-12", descricao, tipo: "Outro" as const, valorSistema: null, ganhoManual: v, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia });
    d.incomes = [g(1, "Salário", 3000, "Recebido", 5), g(2, "Comissão", 800, "Pendente", 20), g(3, "Freela da Ana", 450, "Pendente", 22)];
    d.recurring = [{ id: 1, conta: "Luz", valor: 180, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 18, ordem: 1 }];
    d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, prazo: "2027-07", atual: 500 }];
    d.seq = { ...d.seq, income: 3, recurring: 1, meta: 1 };
  }));
});
const manda = async (texto: string, source: "app" | "whatsapp" = "whatsapp") => {
  const { comUsuario } = await loja(), { runText } = await import("../src/lib/commands");
  return comUsuario(quem, () => runText(texto, { source, today: HOJE, hora: 12, agora: AGORA }));
};
const dela = async () => { const { comUsuario, readDoc } = await loja(); return comUsuario(quem, () => readDoc()); };
const muda = async (fn: (d: import("../src/lib/store").Doc) => void) => { const { comUsuario, mutate } = await loja(); await comUsuario(quem, () => mutate(fn)); };
/** a tela conta no dia de verdade; a conversa do teste, em HOJE */
const desfezNaTela = async () => { const { ADMIN, readDocDe } = await loja(); return Object.values((await readDocDe(ADMIN)).escuta ?? {}).reduce((n, x) => n + (x.desfez ?? 0), 0); };
const tudo = async () => { const { ADMIN, readDocDe } = await loja(); return (await readDocDe(ADMIN)).escuta?.[HOJE] ?? {}; };
/** só os tipos: as pessoas e a conta de quem administra têm teste próprio */
const conta = async () => { const { pessoas: _p, seus: _s, ...x } = await tudo(); return x; };
const ultimoGasto = (d: import("../src/lib/store").Doc) => d.bills.at(-1)!.id;
const dados = (d: import("../src/lib/store").Doc) => JSON.stringify([d.incomes, d.bills, d.recurring, d.recurringPaid, d.metas, d.months]);

test("disse que fez e nada mudou: conta uma vez, no WhatsApp e no app, e a resposta não é trocada", async () => {
  for (const [msg, resposta] of [
    ["divide a comissão em duas partes, uma em janeiro", "Dividi a comissão em duas, uma em janeiro."], ["renomeia o freela da ana pra aula", "Renomeei o freela da Ana."],
    ["troca a luz de lugar, põe pro dia 25 só esse mês", "Beleza, deixo a luz para o dia 25."],
  ] as const) for (const source of ["whatsapp", "app"] as const) {
    responde = { resposta };
    const antes = await dela(), ja = (await conta()).prometeu ?? 0, r = await manda(msg, source), depois = await dela();
    if (dados(antes) !== dados(depois)) continue; // o próprio app fez: aí não é promessa
    assert.doesNotMatch(r.reply, /[Nn]ão mexi|Entendi que você quer/, r.reply);
    assert.equal(depois.conversa.at(-1)!.texto, r.reply, "o que fica guardado é o que ela leu");
    assert.deepEqual([(await conta()).prometeu, (await conta()).nao_entendeu], [ja + 1, undefined], msg);
  }
  assert.ok(((await conta()).prometeu ?? 0) >= 4);
});

test("conselho, comentário e coisa que ela só contou: a resposta fica inteira e nada é contado", async () => {
  const errados: string[] = [];
  for (const [msg, resposta, mais] of [
    ["quero cortar meus gastos", "Dá para começar pelo iFood, que foi o que mais pesou."], ["preciso diminuir a conta de luz", "Banho mais curto já ajuda bastante."], ["quero juntar dinheiro pra viagem até julho", "Boa ideia! Um pouco todo mês e você chega lá."],
    ["preciso tirar a viagem do papel", "Então vamos com calma, um passo por mês."], ["esse mês a luz veio cara", "Claro, com esse calor o ar pesa mesmo."], ["amanhã eu te conto quanto deu o mercado", "Combinado, fico esperando."],
    ["amanhã pago o aluguel", "O aluguel é a maior conta do mês."], ["segunda eu falo com o chefe da comissão", "Boa sorte! Segunda eu te pergunto como foi.", { retorno: { data: "2026-12-21", pergunta: "Falou com o chefe?" } }],
    ["meus dois filhos estudam na escola do bairro", "Que bom, fica perto de casa.", { sobre: ["tem dois filhos na escola do bairro"] }],
  ] as [string, string, Partial<typeof nada>?][]) {
    responde = { resposta, ...mais };
    const r = await manda(msg);
    if (!r.reply.includes(resposta) || /[Nn]ão mexi|não consigo|não consegui/.test(r.reply) || Object.keys(await conta()).length) errados.push(`${msg} → ${r.reply} ${JSON.stringify(await conta())}`);
  }
  assert.deepEqual(errados, []);
});

test("mensagem enorme não trava a conferência", async () => {
  const { promessasDe } = await import("../src/lib/promessa"), t = Date.now();
  promessasDe("Certo, mudei a comissão.", { mensagem: "muda isso, e ".repeat(40_000), nomes: Array.from({ length: 250 }, (_, i) => `Conta ${i} da casa`) });
  assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
});

test("uma parte entrou e a outra ele só disse que fez: conta, e o recibo fica", async () => {
  responde = { acoes: [acao({ valor: 25, descricao: "Uber", data: HOJE })], resposta: "Renomeei a comissão para bônus." };
  const r = await manda("gastei 25 no uber ontem de noite voltando do trabalho e renomeia a comissão pra bônus");
  assert.equal((await dela()).bills.length, 1);
  assert.match(r.reply, /Uber/);
  assert.equal((await conta()).prometeu, 1);
});

test("o que foi feito de verdade não vira 'não consigo', nem conta", async () => {
  responde = { comando: "a comissão passa para janeiro", resposta: "Passei a comissão para janeiro." };
  const r = await manda("joga a comissão pra janeiro que o chefe só acerta depois da festa");
  assert.ok((await dela()).incomes.some((i) => i.descricao.startsWith("Comissão") && i.month === "2027-01"), r.reply);
  assert.doesNotMatch(r.reply, /não consigo|Não mexi/);
  assert.deepEqual(await conta(), {});
  responde = { resposta: "Passei sim, ela está em janeiro." };
  assert.match((await manda("você passou a comissão pra janeiro mesmo?")).reply, /Passei sim/);
  assert.equal((await conta()).prometeu, undefined);
});

test("o que ele fez agora há pouco é verdade: agradecer, comentar ou pedir de novo não vira 'não mexi em nada'", async () => {
  const errados: string[] = [];
  for (const [msg, resposta] of [["obrigada por passar a comissão pra janeiro", "Passei sim, qualquer coisa me chama."], ["que bom que a comissão ficou pra janeiro", "Isso, passei a comissão para janeiro."],
    ["joga a comissão pra janeiro viu, não esquece", "Já passei a comissão para janeiro."], ["a comissão agora é em janeiro né", "Isso, ficou para janeiro."]] as const) {
    await muda((d) => { d.conversa = []; d.incomes.find((x) => x.id === 2)!.month = "2026-12"; d.incomes = d.incomes.filter((x) => x.id <= 3); });
    responde = { comando: "a comissão passa para janeiro", resposta: "Passei a comissão para janeiro." };
    await manda("joga a comissão pra janeiro que o chefe só acerta depois da festa");
    assert.ok((await dela()).incomes.some((i) => i.descricao.startsWith("Comissão") && i.month === "2027-01"), "preparo");
    responde = { resposta };
    const r = await manda(msg);
    if (/[Nn]ão mexi|não consigo|não consegui/.test(r.reply)) errados.push(`${msg} → ${r.reply}`);
  }
  assert.deepEqual(errados, []);
  assert.equal((await conta()).prometeu, undefined);
});

test("o que já é assim nos dados dela, mesmo de dias atrás, é verdade; o ganho fixo, que existe todo mês, não serve de prova", async () => {
  await muda((d) => { d.incomes.find((x) => x.id === 2)!.month = "2027-01"; d.incomes.push({ ...d.incomes[0], id: 9, tipo: "Fixo", month: "2027-01" }); });
  for (const [msg, resposta] of [["que bom que a comissão ficou pra janeiro", "Sim! A comissão entra em janeiro."], ["a luz vence dia 18 né", "Isso, a luz fica para o dia 18."], ["a luz é 180 mesmo", "Isso, ela conta como R$ 180,00."]] as const) {
    responde = { resposta };
    const r = await manda(msg);
    assert.doesNotMatch(r.reply, /Não mexi|não consigo/, `${msg} → ${r.reply}`);
  }
  assert.equal((await conta()).prometeu, undefined);
  responde = { resposta: "O salário agora conta em janeiro." };
  responde = { resposta: "Passei o salário para janeiro." };
  await manda("joga o salário pra janeiro só dessa vez");
  assert.equal((await conta()).prometeu, 1);
});

test("pediu claro e nada foi gravado: conta como não entendeu, seja qual for a frase dele; a pergunta e o pedido aberto, não", async () => {
  let n = 0;
  for (const [msg, resposta] of [["renomeia a comissão pra bônus", "Bônus é um nome ótimo!"], ["divide o freela da ana em três", "Três partes, uma por mês."]] as const) {
    responde = { resposta };
    await manda(msg);
    assert.equal((await conta()).nao_entendeu, ++n, msg);
  }
  responde = { resposta: "Qual nome você quer?" };
  assert.equal((await manda("renomeia a comissão")).reply, "Qual nome você quer?");
  assert.equal((await conta()).nao_entendeu, n);
});

test("mas o que ele fez antes não esconde a promessa nova sobre a mesma coisa", async () => {
  responde = { comando: "a comissão passa para janeiro", resposta: "Passei a comissão para janeiro." };
  await manda("joga a comissão pra janeiro que o chefe só acerta depois da festa");
  let n = 0;
  for (const [msg, resposta] of [["divide a comissão em duas, uma em janeiro", "Dividi a comissão em duas, uma em janeiro."], ["divide a comissão, metade em janeiro", "Passei metade da comissão para janeiro."],
    ["renomeia a comissão pra bônus", "Renomeei a comissão."], ["joga a comissão pra março agora", "Passei a comissão para março."], ["junta a comissão com o freela da ana em janeiro", "Juntei a comissão com o freela da Ana em janeiro."]] as const) {
    responde = { resposta };
    const antes = await dela(), r = await manda(msg);
    if (dados(antes) !== dados(await dela())) continue; // o próprio app fez
    assert.equal((await conta()).prometeu, ++n, `${msg} → ${r.reply}`);
  }
  assert.ok(n >= 4, String(n));
});

test("a lixeira e o Desfazer da tela contam em 'desfez', só até 10 minutos", async () => {
  const { comUsuario } = await loja(), a = await import("../src/app/actions"), f = (id: number) => { const x = new FormData(); x.set("id", String(id)); return x; };
  // fora do Next, atualizar a tela dá erro: o que interessa é o que foi gravado antes
  const toca = (fn: () => Promise<unknown>) => comUsuario(quem, async () => { try { await fn(); } catch (e) { if (!/static generation store|request scope|outside/i.test(String((e as Error).message))) throw e; } });
  await manda("uber 25");
  await toca(async () => a.deleteBillAction(f(ultimoGasto(await dela()))));
  assert.equal((await dela()).bills.length, 0);
  assert.equal(await desfezNaTela(), 1);
  await manda("padaria 14");
  await toca(() => a.desfazerConversaAction());
  assert.equal((await dela()).bills.length, 0);
  assert.equal(await desfezNaTela(), 2);
  await manda("mercado 60");
  await muda((d) => { for (const x of d.actions) x.createdAt = new Date(Date.now() - 11 * 60_000).toISOString(); });
  await toca(async () => a.deleteBillAction(f(ultimoGasto(await dela()))));
  await toca(() => a.deleteIncomeAction(f(3)));
  assert.equal((await dela()).incomes.some((x) => x.id === 3), false);
  assert.equal(await desfezNaTela(), 2, "o antigo e o que ele não anotou agora não contam");
});

test("quem administra também: o gasto do Claude e as contas do app não passam por mudança nos dados dele", async () => {
  const { ADMIN, mutateDe } = await loja(), exemplo = await dela(), eu = quem;
  await mutateDe(ADMIN, (d) => { Object.assign(d, { incomes: exemplo.incomes, recurring: exemplo.recurring, months: exemplo.months, metas: exemplo.metas, comecoFeito: exemplo.comecoFeito, settings: exemplo.settings }); });
  quem = ADMIN;
  try {
    responde = { resposta: "Renomeei a comissão para bônus." };
    assert.equal((await manda("renomeia a comissão pra bônus")).reply, "Renomeei a comissão para bônus.");
    assert.deepEqual(await tudo(), { seus: 1 }, "o que é dele não se mistura com o das outras pessoas");
  } finally { quem = eu; await mutateDe(ADMIN, (d) => { Object.assign(d, { incomes: [], recurring: [], months: [], metas: [], conversa: [], actions: [] }); }); }
});

test("conversa, pergunta e anotação de sempre: nada é contado, e o documento de quem administra não é gravado à toa", async () => {
  const { ADMIN, readDocDe } = await loja();
  for (const [msg, resposta] of [["uber 25", ""], ["oi, tudo bem?", "Tudo ótimo! E você?"], ["tô cansada hoje viu, semana puxada", "Imagino. Descansa um pouco, as contas estão em dia."], ["quanto posso gastar hoje?", ""], ["vou deixar pra lá essa história", "Combinado, deixei pra lá."]] as const) {
    responde = { resposta };
    await manda(msg);
  }
  assert.deepEqual(await conta(), {});
  const rev = (await readDocDe(ADMIN)).rev;
  await manda("padaria 14");
  assert.equal((await readDocDe(ADMIN)).rev, rev, "a anotação seca não grava nada no documento de quem administra");
});

test("desfez: até 10 minutos conta, depois não; apagar também", async () => {
  await manda("uber 25");
  await manda("desfazer");
  assert.equal((await conta()).desfez, 1);
  await manda("padaria 14");
  await muda((d) => { for (const a of d.actions) a.createdAt = new Date(Date.now() - 11 * 60_000).toISOString(); });
  await manda("desfazer");
  assert.equal((await conta()).desfez, 1, "o de 11 minutos atrás não conta");
  await manda("mercado 60");
  responde = { acoes: [acao({ tipo: "apagar", alvo: "gasto", descricao: "Mercado", valor: 60 })] };
  await manda("tira esse mercado que não fui eu");
  assert.equal((await dela()).bills.filter((b) => b.conta === "Mercado").length, 0);
  assert.equal((await conta()).desfez, 2);
});

test("repetiu com outras palavras: conta; a resposta a uma pergunta do app, não", async () => {
  responde = { resposta: "Janeiro é um mês de contas altas." };
  await manda("divide a comissão em duas, uma em janeiro");
  assert.equal((await conta()).repetiu, undefined);
  await manda("quero a comissão partida, metade em janeiro");
  assert.equal((await conta()).repetiu, 1);
  assert.equal((await conta()).nao_entendeu, 1, "'quero' pode ser só conversa: a segunda conta em repetiu");
  responde = { resposta: "Qual comissão: a de dezembro ou a de janeiro?" };
  await muda((d) => { d.conversa = []; });
  await manda("renomeia a comissão pra bônus");
  await manda("renomeia a comissão de dezembro");
  assert.equal((await conta()).repetiu, 1);
});

test("recusou, não entendeu e sem o cérebro", async () => {
  responde = { resposta: "Isso eu não consigo fazer por aqui. Posso te lembrar no dia." };
  await manda("faz um pix de 50 pra ana agora por favor");
  assert.equal((await conta()).recusou, 1);
  responde = { resposta: "Não entendi direito. O que você quer que eu veja?" };
  await manda("aquele negócio lá do coiso");
  assert.equal((await conta()).nao_entendeu, 1);
  assert.equal((await conta()).sem_cerebro, undefined);
  responde = null;
  assert.ok((await manda("tô meio perdida, por onde eu começo com tanta conta?")).reply);
  assert.equal((await conta()).sem_cerebro, 1, "falhou: respondeu a leitura do app");
  responde = { resposta: "Vamos por partes: a luz vence primeiro." }; soLeve = true;
  assert.match((await manda("tô meio perdida, por onde eu começo com tanta conta?")).reply, /por partes/);
  assert.equal((await conta()).sem_cerebro, 2, "respondeu o modelo leve");
  soLeve = false;
  const { ADMIN, mutateDe } = await loja();
  await mutateDe(ADMIN, (d) => { d.aiUsage.porPessoa = { "2026-12": { [quem]: 6.5 } }; });
  assert.ok((await manda("tô meio perdida, por onde eu começo com tanta conta?")).reply);
  assert.equal((await conta()).sem_cerebro, 3, "o teto acabou");
  await manda("uber 25");
  assert.equal((await conta()).sem_cerebro, 3, "a anotação seca nunca precisou dele");
});

test("a reserva: sem a chave, tudo responde igual e só conta o que não entendeu", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  assert.match((await manda("uber 25")).reply, /Uber/);
  await manda("blá zuzu trelelé");
  assert.deepEqual(await conta(), { nao_entendeu: 1 });
});

test("só números, e a linha do registro soma os 7 dias; o modo teste não entra; documento antigo abre", async () => {
  const { ADMIN, TESTE, comUsuario, mutateDe, readDocDe } = await loja(), { contarSinais, linhaDaEscuta, SINAIS } = await import("../src/lib/escuta"), { linhaDaConferencia } = await import("../src/lib/conferencia");
  assert.match(linhaDaConferencia(await readDocDe(ADMIN), HOJE), /não atendidos em 7 dias: não entendeu 0, disse que fez e não fez 0, desfeito em 10 min 0, pedido repetido 0, disse que não faz 0, sem o cérebro 0, ela reclamou ou corrigiu 0, áudio não entendido 0, deu erro 0; pessoas por dia, somadas: 0; na conta de quem administra: 0 \| cupom/);
  responde = { resposta: "Renomeei a comissão." };
  await manda("renomeia a comissão pra Fulana de Tal 98765");
  await comUsuario(quem, async () => { await contarSinais(["prometeu"], "2026-12-08"); await contarSinais(["prometeu"], "2026-12-07"); await contarSinais(["recusou"], "2026-11-01"); await contarSinais(["recusou"], HOJE); });
  await comUsuario(TESTE, () => contarSinais(["prometeu", "nao_entendeu"], HOJE));
  const e = (await readDocDe(ADMIN)).escuta!;
  assert.deepEqual(Object.keys(e).sort(), ["2026-12-07", "2026-12-08", HOJE], "o que passou de 30 dias sai");
  for (const [dia, x] of Object.entries(e)) { assert.match(dia, /^\d{4}-\d\d-\d\d$/); for (const [k, v] of Object.entries(x)) { assert.ok([...SINAIS, "pessoas", "seus"].includes(k)); assert.equal(typeof v, "number"); } }
  assert.match(linhaDaEscuta({ escuta: e }, HOJE), /disse que fez e não fez 2, .*disse que não faz 1/, "do dia 8 ao 14");
  assert.doesNotMatch(linhaDaConferencia(await readDocDe(ADMIN), HOJE), /Fulana|98765|omiss/i);
  await mutateDe(ADMIN, (d) => { delete d.escuta; });
  assert.ok(linhaDaConferencia(await readDocDe(ADMIN), HOJE));
});

test("reclamou ou corrigiu logo depois da resposta: conta; conversa e resposta a uma pergunta dele, não", async () => {
  const { reclamou } = await import("../src/lib/escuta"), agora = Date.parse("2026-12-14T15:00:00Z");
  const fala = (texto: string, min = 1) => ({ conversa: [{ de: "banqueiro" as const, texto, at: new Date(agora - min * 60_000).toISOString(), via: "whatsapp" as const }] });
  const ANOTOU = "Anotado: R$ 45,00 · Mercado";
  for (const t of ["não foi isso que eu falei", "você não entendeu nada", "tá errado isso aí", "não, foi 54", "não foi isso que perguntei, quero o uber", "quero falar com uma pessoa, isso aqui não funciona", "vc entendeu errado", "Não era isso", "não, eu falei 54"]) assert.ok(reclamou(fala(ANOTOU), t, agora), t);
  for (const t of ["mercado 60", "não paguei a luz", "não vou receber mais nada em dezembro", "obrigada", "não quero mais o lembrete", "quanto eu gastei?", "a pessoa do freela pagou"]) assert.equal(reclamou(fala(ANOTOU), t, agora), false, t);
  assert.equal(reclamou(fala("Foi no cartão?"), "não, foi no débito", agora), false); assert.ok(reclamou(fala("O que você quer mudar?"), "não foi isso que eu falei", agora));
  assert.equal(reclamou(fala(ANOTOU, 30), "não foi isso que eu falei", agora), false); assert.equal(reclamou({ conversa: [] }, "não foi isso", agora), false);
  responde = { resposta: "Desculpa! O que eu devo corrigir?" };
  await manda("mercado 45"); assert.deepEqual(await conta(), {});
  await manda("não foi isso que eu falei"); assert.deepEqual(await tudo(), { reclamou: 1, pessoas: 1 });
});

test("cada pessoa conta uma vez por dia, e o que não é dela não aparece", async () => {
  const { ADMIN, comUsuario, readDocDe } = await loja(), { contarSinais } = await import("../src/lib/escuta"), { criarUsuario } = await import("../src/lib/usuarios");
  const outra = (await criarUsuario("Outra Pessoa", `escutab${n}`, `senha-escutab-${n}-123`)).usuario!.id;
  for (const id of [quem, quem, outra]) await comUsuario(id, () => contarSinais(["sem_audio"], HOJE));
  await comUsuario(outra, () => contarSinais(["deu_erro"], HOJE)); await comUsuario(ADMIN, () => contarSinais(["deu_erro", "sem_audio"], HOJE));
  assert.deepEqual(await tudo(), { sem_audio: 3, deu_erro: 1, pessoas: 2, seus: 2 });
  assert.equal((await readDocDe(ADMIN)).usuarios!.find((u) => u.id === outra)!.escutaEm, HOJE);
});
