// O modo teste do WhatsApp: quem cuida do app conversa com uma conta de mentira, pelo caminho de verdade, e a conta dele não
// muda. Tudo passa pela rota do WhatsApp, com a Meta, o Claude, o áudio e o aparelho de mentira. Pessoas e valores inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { after, beforeEach, describe, test } from "node:test";

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "modo-teste-"));
process.env.DATA_FILE = path.join(pasta, "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_APP_SECRET", "WHATSAPP_VIDEO_BOAS_VINDAS"]) delete process.env[k];
const EU = "5581900000009", OUTRA = "5581900000001";
Object.assign(process.env, { APP_PASSWORD: "senha-do-admin", AUTH_SECRET: "teste", WHATSAPP_TOKEN: "token-de-teste", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_ALLOWED_NUMBER: EU, ESPERA_DOS_ARQUIVOS: "0" });
after(() => fs.rmSync(pasta, { recursive: true, force: true }));

const pedir = createRequire(__filename);
const chaves = pedir("web-push/src/vapid-helper.js").generateVAPIDKeys();
Object.assign(process.env, { VAPID_PUBLIC_KEY: chaves.publicKey, VAPID_PRIVATE_KEY: chaves.privateKey });
/** O que chegaria no aparelho. */
const aparelho: string[] = [];
pedir("web-push/src/web-push-lib.js").WebPushLib.prototype.sendNotification = async (_: unknown, p: string) => { aparelho.push(JSON.parse(p).title); };

type Doc = import("../src/lib/store").Doc;
type Saida = Record<string, unknown>;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", mudancas: [], naoDeu: "" };
const acao = (a: Saida): Saida => ({ acoes: [{ tipo: "gasto", descricao: "", valor: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...a }] });
/** O que o Claude responde (null: a chave está desligada), o que o áudio diz, e o que saiu para a Meta. */
let cerebro: Saida | 500 | null = null, falado = "", falados: string[] = [], demoraAudio = 0, ouvidos = 0, ordem: string[] = [], saiu: any[] = [], chamadas = 0, arquivo = Buffer.from([1, 2, 3]);
const dorme = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
globalThis.fetch = (async (u: unknown, i?: { method?: string; body?: unknown }) => {
  const url = String((u as { url?: string })?.url ?? u);
  if (url.includes("graph.facebook.com")) {
    if (i?.method !== "POST") return json({ url: "https://midia.falsa/arquivo", mime_type: "image/jpeg" });
    if (typeof i.body === "string") { saiu.push(JSON.parse(i.body)); if (i.body.includes("typing_indicator")) ordem.push("digitando"); }
    return json({ id: "midia-1", messages: [{ id: "x" }] });
  }
  if (url.includes("midia.falsa")) return new Response(new Uint8Array(arquivo));
  if (url.includes("api.groq.com")) { ouvidos++; ordem.push("ouviu"); if (demoraAudio) await dorme(demoraAudio); return json({ text: falados.shift() ?? falado }); }
  if (url.includes("api.anthropic.com") && cerebro) {
    chamadas++;
    if (cerebro === 500) return json({ type: "error", error: { type: "api_error", message: "falhou" } }, 500);
    return json({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...cerebro }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10_000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } });
  }
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;
const comClaude = async <T,>(s: Saida | 500, fn: () => Promise<T>): Promise<T> => {
  cerebro = s; process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  try { return await fn(); } finally { cerebro = null; delete process.env.ANTHROPIC_API_KEY; }
};

const servidor = pedir("next/server"), depois: (() => Promise<unknown>)[] = [];
servidor.after = (f: () => Promise<unknown>) => { depois.push(f); };
let k = 0;
type Msg = string | Record<string, unknown>;
const cru = (m: Msg, de: string, atras = 0) => ({ from: de, id: `wamid.${++k}`, timestamp: String(Math.floor(Date.now() / 1000) - atras), ...(typeof m === "string" ? { type: "text", text: { body: m } } : m) });
const toque = (id: string) => ({ type: "interactive", interactive: { type: "button_reply", button_reply: { id, title: "" } } });
const audio = { type: "audio", audio: { id: "a1", mime_type: "audio/ogg" } };
/** Um aviso da Meta (`demora`: quanto tempo o banco leva para responder a ele). */
async function poe(mensagens: unknown[], demora = 0): Promise<void> {
  const { POST } = await import("../src/app/api/whatsapp/route");
  const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: mensagens } }] }] }), pedido = new servidor.NextRequest("http://local/api/whatsapp", { method: "POST", body });
  if (demora) {
    const le = fs.promises.readFile;
    fs.promises.readFile = (async (...a: Parameters<typeof le>) => { fs.promises.readFile = le; await dorme(demora); return le(...a); }) as typeof le;
  }
  const r = await POST(pedido);
  assert.equal(r.status, 200);
}
/** Um aviso que segue assim que responde à Meta, como no ar. */
const aviso = async (ms: unknown[], demora = 0) => { await poe(ms, demora); await Promise.all(depois.splice(0).map((f) => f())); };
const roda = async () => { for (const f of depois.splice(0)) await f(); };
/** Um lote da Meta, como ela manda, e o que saiu para aquele número. */
async function lote(mensagens: unknown[], para = EU): Promise<any[]> {
  saiu = [];
  await poe(mensagens);
  await roda();
  return saiu.filter((x) => x.to === para && x.type);
}
/** Ele manda uma mensagem (`atras`: há quantos segundos). */
const chega = (m: Msg, atras = 0) => lote([cru(m, EU, atras)]);
const dela = (m: Msg) => lote([cru(m, OUTRA)], OUTRA);

const semNbsp = (t: unknown) => String(t ?? "").replace(/\u00a0/g, " ");
const corpo = (x: any): string => semNbsp(x?.text?.body ?? x?.interactive?.body?.text ?? x?.image?.caption);
const botoes = (x: any): { id: string; title: string }[] => (x?.interactive?.action?.buttons ?? []).map((b: any) => b.reply);
const linhas = (x: any): { id: string }[] => (x?.interactive?.action?.sections ?? []).flatMap((s: any) => s.rows);
const MARCA = "*Teste* · não entra na sua conta", TITULO = "Teste · não entra na sua conta";
/** A mensagem começa dizendo que é teste? */
const marcada = (x: any) => corpo(x).startsWith(MARCA) || x.interactive?.header?.text === TITULO;
/** Os limites da Meta. */
function cabe(x: any) {
  const i = x.interactive, b = corpo(x);
  assert.ok(b.length > 0 && b.length <= (x.text ? 4096 : 1024), `${b.length} letras: ${b.slice(0, 80)}`);
  if (i?.header?.type === "text") { assert.ok(i.header.text.length <= 60); assert.doesNotMatch(i.header.text, /[*_~\n]/); }
  assert.ok(botoes(x).length <= 3);
  for (const t of botoes(x)) assert.ok(t.title.length > 0 && t.title.length <= 20 && t.id.length <= 256, t.title);
  for (const l of linhas(x)) assert.ok(l.id.length <= 200);
}
const store = () => import("../src/lib/store");
const conta = async (): Promise<Doc> => (await store()).readDocDe("admin");
const deMentira = async (): Promise<Doc> => { const s = await store(); return s.readDocDe(s.TESTE); };
const contas = (d: Doc) => d.bills.map((b) => `${b.conta} ${b.valor}`);
/** O documento sem o que é registro do próprio WhatsApp e do custo de verdade: o resto tem de ficar byte a byte igual. */
function semRegistro(d: Doc): string {
  const { rev: _r, waSeen: _w, zapMes: _z, aiUsage: _a, sttUso: _s, whatsapp, ...resto } = d as Doc & Saida;
  const { ultimaEntrada: _u, waId: _i, teste: _t, ...zap } = whatsapp;
  return JSON.stringify({ ...resto, whatsapp: zap });
}

/** O dono do app, com o mês dele, e outra pessoa que divide a casa com ele. Tudo inventado. */
let outra = "";
beforeEach(async () => {
  const { mutateDe, comUsuario, mutate } = await store(), { criarUsuario } = await import("../src/lib/usuarios"), { encrypt } = await import("../src/lib/secrets");
  const conteudo = (d: Doc) => {
    d.comecoFeito = d.zapBoasVindas = d.zapVideo = "2026-10-01T12:00:00.000Z";
    d.settings = { ...d.settings, comecoEm: "2026-10-01", guardarEscolha: "2026-10-01", metaGuardar: 0 };
    d.recurring = [{ id: 1, conta: "Condomínio", valor: 777, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 28, ordem: 1 }];
    d.seq = { ...d.seq, recurring: 5, bill: 5, income: 5 };
    d.push = [{ endpoint: "https://push.falso/a", p256dh: "x", auth: "y", userAgent: "Android", createdAt: "2026-10-01T12:00:00.000Z" }];
  };
  if (!outra) outra = (await criarUsuario("Bia Prado", "biaprado", "senha-de-teste-91")).usuario!.id;
  await mutateDe("admin", (d) => {
    const { usuarios } = d;
    for (const c of Object.keys(d) as (keyof Doc)[]) if (c !== "rev") delete d[c];
    Object.assign(d, { usuarios });
  });
  await mutateDe("admin", (d) => {
    conteudo(d);
    d.apelido = "Zeca";
    d.secrets = { sttKey: encrypt("chave-de-audio-ficticia") };
    Object.assign(d.usuarios![0], { whatsapp: OUTRA, acesso: { status: "cortesia", desde: "2026-10-01T12:00:00.000Z", origem: "convite" } });
    d.metaCasal = { nome: "Casa", alvo: 1000, prazo: "2028-01", inicio: "2026-12", criadaEm: "2026-10-01T12:00:00.000Z", pessoas: [{ uid: "admin", nome: null, inicial: 10, ritmo: null }, { uid: outra, nome: null, inicial: 10, ritmo: null }] };
    d.casa = { itens: [{ id: "c1", descricao: "Mercado", valor: 100, pagou: "admin", data: "2026-12-01", doOutro: 50, por: "admin" }], acertos: [] };
    d.migracoes = ["2026-11-meta-casal", "2026-11-meta-casal-45mil"];
  });
  await comUsuario(outra, () => mutate((d) => { for (const c of Object.keys(d) as (keyof Doc)[]) if (c !== "rev") delete d[c]; }));
  await comUsuario(outra, () => mutate(conteudo));
  // o mês de cada um já aberto (a primeira leitura cria, e não é disso que estes testes falam)
  const { getComputed } = await import("../src/lib/repo");
  for (const u of ["admin", outra]) await comUsuario(u, () => getComputed());
  aparelho.length = 0;
});
/** Abre o teste e escolhe o mês já andando. */
async function abre(quem: "andando" | "nova" = "andando", atras = 0) {
  const [x] = await chega("modo teste", atras);
  await chega(toque(botoes(x)[quem === "andando" ? 0 : 1].id), atras);
}

describe("entrar e sair", () => {
  test("os jeitos de pedir valem com a mensagem inteira, e o resto continua sendo mensagem", async () => {
    const { falaDoTeste } = await import("../src/lib/modoTeste"), aberto = { n: 1, pessoa: "andando" as const, entrou: 0, ultima: 0 };
    for (const t of ["modo teste", "“Modo teste”", "modo teste 🙂", "🧪 Modo-teste, por favor", "quero abrir a conta de teste", "abre a conta de teste por favor", "oi, abre o modo teste aí", "conta de teste", "me põe no modo teste", "Modo test.", "volta para o modo teste", "Modo teste!", "modo de teste", "entrar no modo teste", "abrir o modo teste", "abre o modo teste", "quero entrar no modo de teste", "MODO TESTE.", "ativar modo teste", "vamos usar o modo teste"]) assert.equal(falaDoTeste(t), "entrar", t);
    for (const t of ["\"sair do teste\" 👍", "por favor, sair do teste", "sair da conta de teste", "sair do teste", "Sair do teste.", "sai do teste", "sair do modo teste", "sair do modo de teste", "fechar o teste", "encerrar o modo teste", "quero sair do teste", "voltar para a minha conta"]) assert.equal(falaDoTeste(t), "sair", t);
    // os curtos só valem com o teste aberto
    for (const t of ["sair", "Sair agora", "chega de teste", "acabou o teste", "o teste acabou"]) assert.deepEqual([falaDoTeste(t), falaDoTeste(t, aberto)], [null, "sair"], t);
    for (const t of ["o que é o modo teste?", "como sair do teste?", "não quero o modo teste, gastei 50"]) assert.equal(falaDoTeste(t), "sobre", t);
    for (const t of ["teste", "gastei 50 no teste", "teste de gravidez 30", "fiz um teste", "paguei a conta de teste do laboratório 80", "saí do teste de direção e gastei 50", "cancelar o teste grátis", "acabou o teste grátis", "sair com a Ana 80", "sim", "oi", ""]) assert.equal(falaDoTeste(t), null, t);
  });

  test("ao entrar: uma mensagem com os dois começos; o Claude nem é chamado", async () => {
    chamadas = 0;
    const r = await comClaude({ resposta: "Não era para eu ler isto." }, () => chega("Entrar no modo teste"));
    assert.equal(chamadas, 0);
    assert.equal(r.length, 1);
    assert.ok(marcada(r[0]));
    cabe(r[0]);
    assert.match(corpo(r[0]), /^Abri o modo teste\. É uma conta de mentira/);
    // o que não funciona no teste fica dito aqui
    assert.match(corpo(r[0]), /lembretes do teste não chegam/);
    assert.match(corpo(r[0]), /mande \*sair do teste\*/);
    assert.deepEqual(botoes(r[0]).map((b) => b.title), ["Mês já andando", "Quem chega agora"]);
    assert.doesNotMatch(corpo(r[0]), /administrador|Claude|\u2014|\u2013/i);
  });

  test("de outra pessoa, “modo teste” segue o caminho de sempre", async () => {
    const r = await comClaude({ resposta: "Não entendi. O que você quer anotar?" }, () => dela("modo teste"));
    assert.match(corpo(r[0]), /Não entendi/);
    assert.ok(!marcada(r[0]));
    assert.equal((await conta()).whatsapp.teste, undefined);
    const { readDocDe } = await store();
    assert.equal((await readDocDe(outra)).conversa.at(-2)!.texto, "modo teste");
    // e o botão que não é dela não abre nada
    await dela("sair do teste");
    assert.equal((await conta()).whatsapp.teste, undefined);
  });

  test("o mês já andando: tem do que falar, e o gasto entra só nele", async () => {
    await abre();
    const r = await chega("gastei 50 no mercado");
    assert.ok(r.length && r.every(marcada));
    const d = await deMentira();
    assert.deepEqual([d.bills.at(-1)!.conta, d.bills.at(-1)!.valor], ["Mercado", 50]);
    assert.ok(d.recurring.length >= 4 && d.settings.cartao && d.metas.length === 1 && d.incomes.some((i) => i.ganhoManual === 4000));
    assert.deepEqual(contas(await conta()), []);
  });

  test("quem chega agora: conta vazia, e o primeiro oi com o começo guiado", async () => {
    const [x] = await chega("modo teste"), r = await chega(toque(botoes(x)[1].id));
    assert.ok(r.every(marcada));
    assert.match(corpo(r[0]), /^Oi! Eu anoto seus gastos/);
    assert.match(corpo(r[1]), /\*Passo 1 de 5\*/);
    const d = await deMentira();
    assert.deepEqual([d.bills, d.recurring, d.incomes.filter((i) => !i.auto)], [[], [], []]);
    // o nome e as contas dele não aparecem
    assert.doesNotMatch(r.map(corpo).join(), /Zeca|Condomínio/);
  });

  test("o que ele anota antes de escolher fica, se escolher o mês já andando; escolhido, tocar de novo recomeça", async () => {
    const [x] = await chega("modo teste");
    await chega("gastei 50 no mercado");
    await chega(toque(botoes(x)[0].id));
    await chega("uber 25");
    assert.deepEqual(contas(await deMentira()).slice(-2), ["Mercado 50", "Uber 25"]);
    await chega(toque(botoes(x)[0].id));
    await chega("padaria 11");
    assert.deepEqual(contas(await deMentira()).slice(-2), ["Padaria 20", "Padaria 11"]);
  });

  test("“modo teste” de novo oferece continuar ou começar do zero, no botão ou escrito", async () => {
    await abre();
    await chega("uber 25");
    const [x] = await chega("modo teste");
    assert.deepEqual(botoes(x).map((b) => b.title), ["Continuar", "Começar do zero"]);
    cabe(x);
    assert.match(corpo((await chega(toque(botoes(x)[0].id)))[0]), /continua de onde parou/);
    assert.equal(contas(await deMentira()).at(-1), "Uber 25");
    await chega("modo teste");
    const [z] = await chega("começar do zero");
    assert.deepEqual(botoes(z).map((b) => b.title), ["Mês já andando", "Quem chega agora"]);
    await chega("padaria 11");
    assert.ok(!contas(await deMentira()).includes("Uber 25"));
  });

  test("ao sair, vale na conta dele; e “sair do teste” fora do teste não anota nada, nem chama o Claude", async () => {
    await abre();
    await chega("uber 25");
    const [x] = await chega("sair do teste");
    assert.equal(corpo(x), "Saí do teste. Agora tudo vale na sua conta, até o *desfazer*.");
    assert.ok(!marcada(x));
    const r = await chega("padaria 11");
    assert.ok(r.length && !r.some(marcada));
    assert.deepEqual(contas(await conta()), ["Padaria 11"]);
    const antes = semRegistro(await conta());
    chamadas = 0;
    const [y] = await comClaude({ resposta: "Não era para eu ler isto." }, () => chega("sair do teste"));
    assert.match(corpo(y), /^O modo teste não está aberto\./);
    assert.equal(chamadas, 0);
    assert.equal(semRegistro(await conta()), antes);
  });

  test("falado vale como escrito, e não é anotado em conta nenhuma", async () => {
    const antes = semRegistro(await conta());
    falado = "Modo teste.";
    assert.match(corpo((await chega(audio))[0]), /^Abri o modo teste/);
    falado = "gastei 50 no mercado";
    const r = await chega(audio);
    assert.ok(r.every(marcada));
    assert.match(r.map(corpo).join("\n"), /Ouvi: “gastei 50 no mercado”/);
    falado = "sair do teste";
    const [x] = await chega(audio);
    assert.match(corpo(x), /^Saí do teste/);
    assert.ok(!marcada(x));
    assert.equal(contas(await deMentira()).at(-1), "Mercado 50");
    assert.equal(semRegistro(await conta()), antes);
  });

  test("“sair do teste” na legenda de uma foto sai, e a foto não vira anotação", async () => {
    await abre();
    const antes = semRegistro(await conta()), foto = { type: "image", image: { id: "f1", mime_type: "image/jpeg", caption: "sair do teste" } };
    const [x] = await comClaude(acao({ descricao: "Mercado", valor: 90 }), () => chega(foto));
    assert.match(corpo(x), /^Saí do teste\.[\s\S]*O arquivo que veio junto eu não li/);
    assert.equal(semRegistro(await conta()), antes);
    assert.ok(!contas(await deMentira()).includes("Mercado 90"));
  });
});

describe("o pedido junto de outra coisa", () => {
  const NAO = "Não anotei o resto. Escolha como começar e mande de novo.";
  test("“modo teste” com um gasto na mesma mensagem abre o teste, e o gasto não entra em conta nenhuma", async () => {
    const vazia = semRegistro(await conta());
    for (const t of ["modo teste gastei 50 no mercado", "Modo teste\ngastei 50 no mercado", "modo teste uber 25", "modo teste, uber 25", "entrar no modo teste e gastei 50 no mercado", "gastei 50 no mercado, modo teste", "gastei 50 no mercado. Abre a conta de teste", "oi! abre o modo teste por favor, gastei 50 no mercado", "anota 50 na conta de teste", "na conta de teste gastei 50", "modulo teste gastei 50 no mercado"]) {
      chamadas = 0;
      const r = await comClaude(acao({ descricao: "Mercado", valor: 50 }), () => chega(t));
      assert.equal(r.length, 1, t);
      assert.ok(marcada(r[0]), t);
      cabe(r[0]);
      assert.match(corpo(r[0]), /^Abri o modo teste\./, t);
      assert.ok(corpo(r[0]).endsWith(NAO), t);
      assert.deepEqual(botoes(r[0]).map((b) => b.title), ["Mês já andando", "Quem chega agora"]);
      assert.equal(chamadas, 0);
      await chega("sair do teste");
      assert.equal(semRegistro(await conta()), vazia, t);
    }
  });

  test("com o teste aberto, “na conta de teste” é só mais um gasto; e a conta de um teste de verdade não abre nada", async () => {
    await abre();
    assert.ok(marcada((await chega("gastei 50 no mercado na conta de teste"))[0]));
    assert.equal(contas(await deMentira()).at(-1), "Mercado na conta de teste 50");
    await chega("sair do teste");
    assert.ok(!marcada((await chega("gastei 90 na conta do teste de covid"))[0]));
  });

  test("o áudio que a transcrição ouve torto também abre, e o “digitando” sai antes de ouvir", async () => {
    for (const t of ["Módulo teste.", "Mudo teste", "Modo do teste", "Modo testar"]) {
      falado = t; ordem = [];
      const r = await chega(audio);
      assert.deepEqual(ordem.slice(0, 2), ["digitando", "ouviu"], t);
      assert.ok(r.length === 1 && marcada(r[0]), t);
      await chega("sair do teste");
    }
  });

  test("falado, também", async () => {
    const vazia = semRegistro(await conta());
    falado = "Modo teste. Gastei 50 no mercado.";
    const r = await chega(audio);
    assert.ok(r.length === 1 && marcada(r[0]) && corpo(r[0]).endsWith(NAO), corpo(r[0]));
    assert.equal(semRegistro(await conta()), vazia);
  });

  test("“sair do teste” com um gasto junto sai, e o gasto não entra em conta nenhuma; com o teste fechado, também não", async () => {
    await abre();
    const vazia = semRegistro(await conta()), mentira = JSON.stringify(await deMentira());
    for (const [t, como] of [["sair do teste gastei 50 no mercado", /^Saí do teste\./], ["Sair do teste\nuber 25", /^O modo teste não está aberto\./]] as const) {
      const r = await comClaude(acao({ descricao: "Mercado", valor: 50 }), () => chega(t));
      assert.equal(r.length, 1);
      assert.match(corpo(r[0]), como);
      assert.ok(corpo(r[0]).endsWith("Não anotei o resto. Mande de novo."));
    }
    assert.equal(semRegistro(await conta()), vazia);
    assert.equal(JSON.stringify(await deMentira()), mentira);
  });

  test("com o teste aberto e com a pergunta das três horas no ar, o resto também é dito", async () => {
    await abre();
    assert.match(corpo((await chega("modo teste uber 25"))[0]), /já está aberto[\s\S]*Não anotei o resto\. Mande de novo\.$/);
    await chega("sair do teste");
    await abre("andando", 4 * 3600);
    await chega("padaria 11");
    const r = await chega("modo teste uber 25");
    assert.match(corpo(r.at(-1)), /Não anotei o resto\. Mande de novo\./);
    assert.equal(contas(await deMentira()).at(-1), "Padaria 11");
    assert.deepEqual(contas(await conta()), []);
  });

  test("perguntar sobre o modo teste não abre nem anota: diz o que é e como abrir", async () => {
    const antes = semRegistro(await conta());
    const [x] = await comClaude(acao({ descricao: "Mercado", valor: 50 }), () => chega("o que é o modo teste? gastei 50"));
    assert.match(corpo(x), /^O modo teste é uma conta de mentira[\s\S]*Para abrir, mande só \*modo teste\*[\s\S]*Não anotei nada desta mensagem\.$/);
    assert.equal(semRegistro(await conta()), antes);
    assert.equal((await conta()).whatsapp.teste, undefined);
  });
});

describe("o áudio decide antes da mensagem seguinte", () => {
  test("“modo teste” falado e um gasto escrito logo depois: o gasto espera o áudio e vai para o teste", async () => {
    falado = "modo teste"; demoraAudio = 1200; saiu = [];
    try {
      const a = aviso([cru(audio, EU)]);
      await dorme(300);
      await Promise.all([a, aviso([cru("gastei 50 no mercado", EU)])]);
    } finally { demoraAudio = 0; }
    assert.deepEqual(contas(await conta()), []);
    assert.equal(contas(await deMentira()).at(-1), "Mercado 50");
    assert.ok(saiu.filter((x) => x.to === EU && x.type).every(marcada));
  });

  test("dois áudios no mesmo aviso: “modo teste” e o gasto; e cada um é ouvido uma vez só", async () => {
    falados = ["modo teste", "gastei 50 no mercado"];
    const r = await lote([cru(audio, EU), cru(audio, EU)]);
    assert.equal(falados.length, 0);
    assert.deepEqual(contas(await conta()), []);
    assert.equal(contas(await deMentira()).at(-1), "Mercado 50");
    assert.ok(r.every(marcada));
    const m = cru(audio, EU);
    falados = ["uber 25", "não era para ouvir de novo"];
    await lote([m]);
    await lote([m]);
    assert.deepEqual(falados.splice(0), ["não era para ouvir de novo"]);
  });

  test("as outras pessoas não esperam o áudio dele, nem no mesmo aviso", async () => {
    falado = "gastei 50 no mercado"; demoraAudio = 1500; saiu = [];
    try {
      const dele = aviso([cru(audio, EU), cru("uber 25", OUTRA)]);
      await dorme(100);
      await aviso([cru("padaria 11", OUTRA)]);
      await dorme(300);
      assert.ok(saiu.some((x) => x.to === OUTRA && x.type));
      assert.ok(!saiu.some((x) => x.to === EU && x.type));
      assert.equal(contas(await (await store()).readDocDe(outra)).length, 2);
      await dele;
    } finally { demoraAudio = 0; }
    assert.deepEqual(contas(await conta()), ["Mercado 50"]);
  });

  test("passou do tempo de espera: a mensagem seguinte segue, e ele fica sabendo que ela foi lida na conta dele", async (t) => {
    const { ESCUTA_MS, VEZ_MS } = await import("../src/lib/modoTeste");
    assert.ok(ESCUTA_MS < VEZ_MS);
    const certo = globalThis.setTimeout;
    // o teto da espera chega logo; o resto do relógio não muda
    globalThis.setTimeout = ((f: () => void, ms: number, ...a: unknown[]) => certo(f, ms === ESCUTA_MS ? 200 : ms, ...(a as []))) as typeof setTimeout;
    t.after(() => { globalThis.setTimeout = certo; demoraAudio = 0; });
    for (const [junto, avisa] of [[false, /^Abri o modo teste/], [true, /^Atenção: outra mensagem sua chegou antes desta e foi para a sua conta de verdade\./]] as const) {
      falado = "modo teste"; demoraAudio = 1200; saiu = []; ouvidos = 0;
      const a = aviso([cru(audio, EU)]);
      await dorme(300);
      await Promise.all([a, junto ? aviso([cru("gastei 50 no mercado", EU)]) : null]);
      assert.match(corpo(saiu.filter((x) => x.to === EU && x.type).at(-1)), avisa);
      assert.equal((await conta()).whatsapp.teste!.saiu, undefined);
      assert.equal(ouvidos, 1, "ouvido uma vez só");
      await chega("sair do teste");
      // a Meta conta em segundos: a próxima volta não pode cair no mesmo da saída
      await dorme(1100);
    }
    assert.deepEqual(contas(await conta()), ["Mercado 50"]);
  });

  test("áudio que não deu para ouvir responde como sempre, e não prende a conversa", async () => {
    falado = ""; ouvidos = 0;
    assert.match(corpo((await chega(audio))[0]), /^Não consegui entender o áudio/);
    assert.equal(ouvidos, 1, "ouvido uma vez só");
    const { mutateDe } = await store();
    await mutateDe("admin", (d) => { delete d.secrets.sttKey; });
    assert.match(corpo((await chega(audio))[0]), /coloque a chave de transcrição em Gestão/);
  });
});

describe("tudo que sai no teste diz que é teste", () => {
  test("resposta, imagem, lista, botões, cobrança, erro, arquivo e pergunta, nos limites da Meta", async () => {
    await abre();
    const todas: any[] = [], tipos = new Set<string>();
    const ve = async (m: Msg, s?: Saida | 500) => {
      const r = s ? await comClaude(s, () => chega(m)) : await chega(m);
      assert.ok(r.length, `sem resposta: ${JSON.stringify(m)}`);
      for (const x of r) { assert.ok(marcada(x), `${JSON.stringify(m)}\n${corpo(x)}`); cabe(x); tipos.add(x.interactive?.header?.type === "image" ? "imagem com botões" : x.interactive?.type ?? x.type); }
      todas.push(...r);
      return r;
    };
    await ve("gastei 50 no mercado");
    await ve("resumo");
    await ve("ajuda");
    await ve("quem é você?");
    await ve("quanto posso gastar hoje?");
    await ve("posso comprar um celular de 2000?");
    await ve("me lembra amanhã às 10h de ligar para o banco");
    await ve("parcelo ou à vista?");
    const cobra = await ve("cobra 50 da Ana da pizza");
    assert.match(cobra.map(corpo).join("\n"), /50,00/);
    await ve("oi", { resposta: "Oi! Me conta um gasto." });
    // o Claude fora do ar: quem responde é o próprio app
    await ve("mercado 30", 500);
    // a foto de um comprovante
    await ve({ type: "image", image: { id: "f1", mime_type: "image/jpeg" } }, { ...acao({ descricao: "Farmácia", valor: 45, data: (await import("../src/lib/dates")).todayISO() }), extrato: [], fatura: [] });
    assert.equal(contas(await deMentira()).at(-1), "Farmácia 45");
    // o extrato: "recebi, estou lendo" e a resposta
    arquivo = Buffer.from("Data,Descrição,Valor\n01/12/2026,Padaria Sol,-12.00\n02/12/2026,Mercado Lua,-80.00\n");
    const lendo = await ve({ type: "document", document: { id: "d1", mime_type: "text/csv", filename: "extrato.csv" } });
    assert.match(corpo(lendo[0]), /Recebi\. Estou lendo/);
    arquivo = Buffer.from([1, 2, 3]);
    await ve({ type: "document", document: { id: "d2", mime_type: "application/zip", filename: "x.zip" } });
    await ve({ type: "location", location: {} });
    assert.deepEqual([...tipos].sort(), ["button", "image", "imagem com botões", "list", "text"]);
    // os botões que saem no teste levam a marca deles
    for (const x of todas) for (const b of [...botoes(x), ...linhas(x)]) assert.match(b.id, /^t:cmd:/);
    // um erro no meio também avisa que é teste
    const { TESTE } = await store(), arq = path.join(pasta, "usuarios", `${TESTE}.json`), bom = fs.readFileSync(arq, "utf8");
    fs.writeFileSync(arq, "{ quebrado");
    try { assert.match(corpo((await ve("uber 25"))[0]), /Deu um erro aqui/); } finally { fs.writeFileSync(arq, bom); }
  });

  test("a legenda que não caberia com a marca não perde o fim: a marca vai antes, sozinha", async () => {
    const { comUsuario, TESTE } = await store(), { sendButtons, sendImage, sendText } = await import("../src/lib/whatsapp"), { waConfig } = await import("../src/lib/config");
    const cfg = waConfig(await conta()), longo = `${"a".repeat(1000)} É o mesmo?`, manda = async (fn: () => Promise<unknown>) => { saiu = []; await comUsuario(TESTE, fn); for (const x of saiu) cabe(x); return saiu.map(corpo); };
    assert.deepEqual(await manda(() => sendButtons(cfg, EU, longo, [{ id: "cmd:sim", titulo: "Sim" }], { cabecalho: { tipo: "image", id: "1" } })), [MARCA, longo]);
    assert.deepEqual(await manda(() => sendImage(cfg, EU, "1", longo)), [MARCA, longo]);
    assert.deepEqual(await manda(() => sendImage(cfg, EU, "1", "")), [MARCA]);
    // sem imagem em cima, a marca vai no título e o texto cabe inteiro
    assert.deepEqual(await manda(() => sendButtons(cfg, EU, longo, [{ id: "cmd:sim", titulo: "Sim" }])), [longo]);
    assert.equal(saiu[0].interactive.header.text, TITULO);
    const [enorme] = await manda(() => sendText(cfg, EU, "linha\n".repeat(900)));
    assert.ok(enorme.startsWith(MARCA) && enorme.endsWith("meubanqueiro.com_"));
  });

  test("fora do teste, nada do que sai muda", async () => {
    const { comUsuario } = await store(), { sendButtons, sendImage, sendList, sendText } = await import("../src/lib/whatsapp"), { waConfig } = await import("../src/lib/config");
    const cfg = waConfig(await conta());
    for (const quem of ["admin", outra]) {
      saiu = [];
      await comUsuario(quem, async () => {
        await sendText(cfg, EU, "a");
        await sendButtons(cfg, EU, "b", [{ id: "cmd:sim", titulo: "Sim" }]);
        await sendList(cfg, EU, "c", "Ver", [{ titulo: "s", linhas: [{ id: "cmd:x", titulo: "x" }] }]);
        await sendImage(cfg, EU, "1", "");
      });
      assert.deepEqual(saiu.map(({ messaging_product: _m, recipient_type: _r, to: _t, ...x }) => x), [
        { type: "text", text: { preview_url: false, body: "a" } },
        { type: "interactive", interactive: { type: "button", body: { text: "b" }, action: { buttons: [{ type: "reply", reply: { id: "cmd:sim", title: "Sim" } }] } } },
        { type: "interactive", interactive: { type: "list", body: { text: "c" }, action: { button: "Ver", sections: [{ title: "s", rows: [{ id: "cmd:x", title: "x" }] }] } } },
        { type: "image", image: { id: "1" } },
      ]);
    }
  });
});

describe("três horas depois", () => {
  const H = 3600;
  test("a próxima mensagem não é anotada: o app pergunta, e “É teste” anota no teste, uma vez só", async () => {
    await abre("andando", 3 * H + 60);
    const antes = semRegistro(await conta()), mentira = JSON.stringify(await deMentira());
    const [x, ...resto] = await chega("uber 25");
    assert.equal(resto.length, 0);
    assert.equal(corpo(x), "Você deixou o modo teste aberto. Esta mensagem é do teste ou da sua conta?");
    assert.deepEqual(botoes(x).map((b) => b.title), ["É teste", "É da minha conta"]);
    cabe(x);
    assert.equal(semRegistro(await conta()), antes);
    assert.equal(JSON.stringify(await deMentira()), mentira, "nem no teste");
    const r = await chega(toque(botoes(x)[0].id));
    assert.ok(r.every(marcada));
    assert.deepEqual(contas(await deMentira()).filter((c) => c === "Uber 25").length, 1);
    // um segundo toque não anota de novo, e o outro botão não leva para a conta dele
    await chega(toque(botoes(x)[0].id));
    assert.match(corpo((await chega(toque(botoes(x)[1].id)))[0]), /já ficou no teste/);
    assert.equal(contas(await deMentira()).filter((c) => c === "Uber 25").length, 1);
    assert.equal(semRegistro(await conta()), antes);
    // e o teste segue aberto, sem perguntar de novo
    assert.ok((await chega("padaria 11")).every(marcada));
  });

  test("“É da minha conta”: sai do teste, avisa, e anota na conta dele com a hora em que ele mandou, uma vez só", async () => {
    await abre("andando", 4 * H);
    const mentira = contas(await deMentira());
    const [x] = await chega("uber 25");
    const [saiuDoTeste, ...r] = await chega(toque(botoes(x)[1].id));
    assert.match(corpo(saiuDoTeste), /^Saí do teste\. Agora tudo vale na sua conta/);
    assert.ok(r.length && ![saiuDoTeste, ...r].some(marcada));
    assert.deepEqual(contas(await conta()), ["Uber 25"]);
    await chega(toque(botoes(x)[1].id));
    await chega(toque(botoes(x)[0].id));
    assert.deepEqual(contas(await conta()), ["Uber 25"]);
    assert.deepEqual(contas(await deMentira()), mentira);
    await chega("padaria 11");
    assert.deepEqual(contas(await conta()), ["Uber 25", "Padaria 11"]);
  });

  test("com a pergunta no ar, as outras também esperam; a resposta vale escrita e leva todas, na ordem", async () => {
    await abre("andando", 5 * H);
    const mentira = JSON.stringify(await deMentira());
    await chega("uber 25");
    const [x] = await chega("padaria 11");
    assert.match(corpo(x), /As 2 mensagens que você mandou/);
    assert.deepEqual([contas(await conta()), JSON.stringify(await deMentira())], [[], mentira]);
    await chega("é da minha conta");
    assert.deepEqual(contas(await conta()), ["Uber 25", "Padaria 11"]);
  });

  test("“sair do teste” ou “modo teste”, no lugar da resposta, não somem com o que esperava", async () => {
    await abre("andando", 5 * H);
    await chega("uber 25");
    assert.match(corpo((await chega("sair do teste"))[0]), /^Saí do teste\.[\s\S]*A mensagem que esperava a sua resposta não foi anotada\. Se era da sua conta, mande de novo\.$/);
    assert.deepEqual(contas(await conta()), []);
    await abre("andando", 4 * H);
    await chega("padaria 11");
    await chega("modo teste");
    assert.equal(contas(await deMentira()).at(-1), "Padaria 11");
  });

  test("com menos de três horas não pergunta, e o que conta é a hora em que ele mandou", async () => {
    await abre("andando", 3 * H - 60);
    assert.ok((await chega("uber 25")).every(marcada));
    const { decidir, ESQUECEU_MS } = await import("../src/lib/modoTeste"), agora = Date.parse("2026-12-28T15:00:00.000Z");
    const aberto = () => ({ whatsapp: { teste: { n: 1, pessoa: "andando" as const, entrou: agora - ESQUECEU_MS * 2, ultima: agora - ESQUECEU_MS } } });
    const m = (enviadaEm: number) => ({ id: "1", from: EU, type: "text", text: "uber 25", enviadaEm: new Date(enviadaEm) });
    assert.ok("ler" in decidir(aberto(), m(agora), undefined, agora)[0]);
    assert.ok("dizer" in decidir(aberto(), m(agora + 1000), undefined, agora)[0]);
    // mandada logo depois da última, e entregue pela Meta só agora: é do teste
    assert.ok("ler" in decidir(aberto(), m(agora - ESQUECEU_MS + 5000), undefined, agora)[0]);
  });
});

describe("a ordem e a repetição", () => {
  test("no mesmo lote, “modo teste”, o arquivo e o gasto vão para o teste; e o de antes, para a conta dele", async () => {
    arquivo = Buffer.from("Data,Descrição,Valor\n01/12/2026,Padaria Sol,-12.00\n02/12/2026,Mercado Lua,-80.00\n");
    const extrato = { type: "document", document: { id: "d1", mime_type: "text/csv", filename: "extrato.csv" } };
    const r = await lote([cru("padaria 11", EU), cru("modo teste", EU), cru(extrato, EU), cru("gastei 50 no mercado", EU)]);
    arquivo = Buffer.from([1, 2, 3]);
    assert.deepEqual(contas(await conta()), ["Padaria 11"]);
    assert.ok(contas(await deMentira()).includes("Mercado 50"));
    assert.ok(r.some((x) => /Estou lendo/.test(corpo(x)) && marcada(x)));
  });

  test("no mesmo segundo, em dois avisos da Meta ao mesmo tempo, também: nem quando o app demora mais no primeiro", async () => {
    for (let i = 0; i < 5; i++) {
      saiu = [];
      await Promise.all([aviso([cru("modo teste", EU)], i * 40), aviso([cru(`gastei ${60 + i} no mercado`, EU)])]);
      assert.deepEqual(contas(await conta()), [], `volta ${i}`);
      assert.equal(contas(await deMentira()).at(-1), `Mercado ${60 + i}`);
      await chega("sair do teste");
    }
  });

  test("um aviso que nunca termina não segura os outros para sempre, e o recibo de entrega solta a vez na hora", async (t) => {
    const { pegarVez, VEZ_MS } = await import("../src/lib/modoTeste");
    await poe([]);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    pegarVez();
    let passou = false;
    const seguinte = pegarVez();
    void seguinte.antes.then(() => { passou = true; });
    t.mock.timers.tick(VEZ_MS - 1);
    await new Promise((ok) => setImmediate(ok));
    assert.equal(passou, false);
    t.mock.timers.tick(1);
    await seguinte.antes;
    seguinte.solta();
    t.mock.timers.reset();
    // sem mensagem dele, nada fica preso
    await poe([]);
    const inicio = Date.now();
    await chega("oi");
    assert.ok(Date.now() - inicio < 3000);
  });

  test("um estranho não atrasa as mensagens dele: nem mandando devagar, nem sem a assinatura da Meta", async (t) => {
    const { POST } = await import("../src/app/api/whatsapp/route"), corpoCru = JSON.stringify({ entry: [{ changes: [{ value: { messages: [cru("oi", "5581900000077")] } }] }] });
    const pede = (body: string, headers = {}) => new servidor.NextRequest("http://local/api/whatsapp", { method: "POST", body, headers });
    const devagar = pede(corpoCru);
    Object.defineProperty(devagar, "text", { value: async () => { await dorme(1500); return corpoCru; } });
    let acabou = false;
    const lento = POST(devagar).then(() => { acabou = true; });
    assert.ok((await chega("uber 25")).length);
    assert.equal(acabou, false);
    await lento;
    process.env.WHATSAPP_APP_SECRET = "segredo-de-mentira";
    t.after(() => { delete process.env.WHATSAPP_APP_SECRET; });
    assert.equal((await POST(pede(corpoCru, { "x-hub-signature-256": "sha256=00" }))).status, 401);
    delete process.env.WHATSAPP_APP_SECRET;
    const inicio = Date.now();
    assert.ok((await chega("padaria 11")).length);
    assert.ok(Date.now() - inicio < 5000);
  });

  test("se a Meta trocar a ordem, ele fica sabendo que a primeira foi lida na conta dele", async () => {
    await chega("gastei 50 no mercado", 10);
    assert.match(corpo((await chega("modo teste", 12))[0]), /^Atenção: outra mensagem sua chegou antes desta e foi para a sua conta de verdade\./);
    await chega("sair do teste", 8);
    assert.match(corpo((await chega("modo teste", 5))[0]), /^Abri o modo teste/);
  });

  test("a mensagem do teste entregue depois do “sair do teste” não cai na conta dele; a de antes do teste, sim", async () => {
    await abre("andando", 100);
    await chega("sair do teste", 50);
    const r = await chega("gastei 999 no mercado", 60);
    assert.ok(r.every(marcada));
    assert.deepEqual(contas(await conta()), []);
    assert.equal(contas(await deMentira()).at(-1), "Mercado 999");
    assert.ok(!(await chega("uber 25", 200)).some(marcada));
    assert.ok(!(await chega("padaria 11", 50)).some(marcada), "no mesmo segundo da saída, já é a conta dele");
    assert.deepEqual(contas(await conta()), ["Uber 25", "Padaria 11"]);
  });

  test("a mesma mensagem repetida pela Meta é tratada uma vez só: no lote, depois, e na troca de conta", async () => {
    await abre();
    const m = cru("gastei 50 no mercado", EU);
    await lote([m, m]);
    assert.equal((await lote([m])).length, 0);
    await chega("sair do teste");
    assert.equal((await lote([m])).length, 0);
    assert.equal(contas(await deMentira()).filter((c) => c === "Mercado 50").length, 1);
    assert.deepEqual(contas(await conta()), []);
    // a de antes de abrir também não volta dentro do teste
    const antes = cru("uber 25", EU);
    await lote([antes]);
    await chega("modo teste");
    assert.equal((await lote([antes])).length, 0);
    assert.deepEqual(contas(await conta()), ["Uber 25"]);
    // e o próprio "modo teste" repetido não abre outra conversa
    const abrir = cru("modo teste", EU);
    await lote([abrir]);
    assert.equal((await lote([abrir])).length, 0);
  });

  test("“Apago?” perguntado na conta dele antes do teste não vale mais depois: o “sim” não apaga nada", async () => {
    await chega("gastei 50 no mercado");
    await chega("uber 25");
    assert.match((await chega("apaga tudo que anotei hoje")).map(corpo).join("\n"), /Apago/);
    await abre();
    await chega("sair do teste");
    await chega("sim");
    assert.deepEqual(contas(await conta()), ["Mercado 50", "Uber 25"]);
    const { decidir } = await import("../src/lib/modoTeste"), em = new Date().toISOString();
    const d = { whatsapp: {}, esperando: { nome: "", entrada: false, em, sim: "apaga o uber" }, apagaHoje: { em, dia: "2026-12-28", oque: "tudo" as const, gastos: [1], ganhos: [] }, cancelaRenovacao: { em, assinatura: "x" } };
    decidir(d, { id: "1", from: EU, type: "text", text: "modo teste" });
    assert.deepEqual(Object.keys(d), ["whatsapp"]);
  });

  test("o botão de uma conta não vale na outra", async () => {
    const naConta = await chega("gastei 50 no mercado");
    await abre();
    const [r] = await chega("resumo"), doTeste = botoes(r)[0].id;
    // o "Paguei" de um aviso da conta dele, com o teste aberto
    const x = await chega(toque("cmd:conta paguei rec:1:2026-12"));
    assert.match(corpo(x[0]), /^\*Teste\*[\s\S]*Esse botão é de uma mensagem da sua conta/);
    assert.equal((await conta()).recurringPaid.length, 0);
    await chega("sair do teste");
    const antes = semRegistro(await conta());
    for (const id of [doTeste, "t:cmd:sim", "t:cmd:conta paguei rec:1:2026-12"]) assert.match(corpo((await chega(toque(id)))[0]), /^Esse botão é do modo teste, que já está fechado\. Não mudei nada na sua conta\.$/);
    assert.equal(semRegistro(await conta()), antes);
    assert.ok(naConta.length);
  });

  test("se o banco falhar na hora de saber de que conta é, nada é anotado e ele fica sabendo", async () => {
    await abre();
    const antes = semRegistro(await conta()), mentira = JSON.stringify(await deMentira()), certo = fs.promises.rename;
    fs.promises.rename = async () => { throw new Error("banco fora do ar"); };
    let r: any[];
    try { r = await chega("gastei 50 no mercado"); } finally { fs.promises.rename = certo; }
    assert.deepEqual(r.map(corpo), ["Deu um erro aqui e não consegui anotar. Mande de novo em instantes."]);
    assert.equal(semRegistro(await conta()), antes);
    assert.equal(JSON.stringify(await deMentira()), mentira);
  });
});

describe("nada do teste alcança a vida de verdade", () => {
  const FALAS: Msg[] = [
    "gastei 50 no mercado", "uber 25", "desfazer", "recebi 300 de um serviço", "paguei a luz", "resumo", "quanto posso gastar hoje?", "posso comprar um celular de 2000?", "parcelo ou à vista?",
    "comprei um tênis de 300 em 3x no cartão", "a fatura tá 650", "internet 95 todo dia 20", "apaga a internet", "me lembra amanhã às 10h de ligar para o banco", "o que tenho na agenda?", "me chama de Rê",
    "cobra 50 da Ana da pizza", "minha chave pix é pix@exemplo.com", "quanto a gente se deve da casa?", "como está a meta do casal?", "guardei 200", "quero juntar 5000 para uma moto até dezembro de 2027",
    "emprestei 100 para o Caio", "separo em casa, carro e filha", "uber é do trabalho, não é lazer", "limite de 300 em lazer", "o que você sabe de mim?", "me avisa mais", "desliga os avisos", "para de me perguntar",
    "cancela minha assinatura", "quero meu dinheiro de volta", "excluir minha conta", "sim", "apaga tudo que anotei hoje", "esqueci minha senha", "quero um cupom para indicar", "liga no google agenda", "saldo itau 100, nubank 250", "ajuda", "minha semana", "gastei 4000 no shopping",
  ];
  for (const comLeitor of [false, true]) test(`${FALAS.length} mensagens de todo tipo${comLeitor ? ", com o Claude" : ""}: a conta dele e a da outra pessoa ficam iguais, byte a byte, e nada toca no aparelho`, async () => {
    const { readDocDe } = await store();
    await chega("oi", 30);
    const antes = semRegistro(await conta()), delaAntes = JSON.stringify(await readDocDe(outra));
    aparelho.length = 0;
    await abre("andando", 20);
    const entrada = (await conta()).whatsapp.ultimaEntrada!;
    const fala = async () => {
      for (const t of FALAS) {
        const r = await chega(t);
        assert.ok(r.length, `sem resposta: ${t}`);
        assert.ok(r.every(marcada), `${t}\n${r.map(corpo).join("\n---\n")}`);
        const dito = r.map(corpo).join("\n");
        assert.doesNotMatch(dito, /Condomínio|777|Zeca|Bia|administrador/i, `${t}\n${dito}`);
        // o que mexeria na assinatura ou na conta dele diz que não funciona aqui
        if (/assinatura|dinheiro de volta|excluir/.test(String(t)) && !comLeitor) assert.match(dito, /não funcionam no teste\. Na sua conta de verdade, nada mudou\./, String(t));
      }
    };
    await (comLeitor ? comClaude({ resposta: "Certo, entendi." }, fala) : fala());
    await chega("sair do teste");
    assert.equal(semRegistro(await conta()), antes);
    assert.equal(JSON.stringify(await readDocDe(outra)), delaAntes);
    assert.deepEqual(aparelho, []);
    // a janela de 24 horas da conta dele continua andando (sem ela, os avisos de verdade paravam)
    assert.ok(Date.parse((await conta()).whatsapp.ultimaEntrada!) > Date.parse(entrada));
    assert.ok((await deMentira()).conversa.length > 40);
  });

  test("a conta de mentira não está na lista das pessoas: rotinas, cópias e Gestão nem sabem dela", async () => {
    await abre();
    await chega("me lembra amanhã às 10h de ligar para o banco");
    const { comUsuario, listarUsuarios, TESTE, usuarioDaSessao, BLOQUEADO } = await store();
    assert.deepEqual((await listarUsuarios(true)).map((u) => u.id), [outra]);
    // o lembrete não vai para a fila que chama na hora certa, e a fila não atende por ela
    const { marcarNaHora, avisarNaHora } = await import("../src/lib/naHora"), pediu: unknown[] = [], enviar = async (p: unknown) => pediu.push(p);
    const [c] = (await deMentira()).compromissos!, antesDele = new Date(Date.parse(`${c.data}T${c.hora}:00-03:00`) - 30 * 60_000 - 5000);
    // o mesmo compromisso, na conta de uma pessoa, iria para a fila
    await comUsuario(outra, async () => { await (await store()).mutate((d) => { d.compromissos = [c]; }); assert.ok((await marcarNaHora({ enviar, agora: antesDele })) > 0); });
    pediu.length = 0;
    assert.equal(await comUsuario(TESTE, () => marcarNaHora({ enviar, agora: antesDele })), 0);
    assert.deepEqual(pediu, []);
    // e a pergunta "você quer apagar a sua conta?", que o Claude pode pedir, também não funciona nela
    const { perguntarSeApaga } = await import("../src/lib/suporte");
    assert.deepEqual([perguntarSeApaga(TESTE).botoes, /não funcionam no teste/.test(perguntarSeApaga(TESTE).texto)], [undefined, true]);
    assert.equal(await avisarNaHora({ uid: TESTE }), "sem acesso");
    // nem abre o app com ela, nem com um cookie bem assinado
    const { makeSession } = await import("../src/lib/auth");
    assert.equal(await usuarioDaSessao(await makeSession(TESTE, 1)), BLOQUEADO);
    // nenhuma pessoa criada pelo app tem um código igual ao dela
    assert.doesNotMatch(TESTE, /^u[0-9a-f]+$/);
  });

  test("“esqueci minha senha” de outra pessoa continua igual, com o teste aberto ou não", async () => {
    const pede = async () => { const r = await dela("esqueci minha senha"); return [r.map(corpo), r.map(botoes)]; };
    const antes = await pede();
    assert.match(String(antes[0]), /Vamos trocar a sua senha/);
    await dela(toque("cmd:senha nao fui eu"));
    await abre();
    assert.deepEqual(await pede(), antes);
    assert.ok((await conta()).whatsapp.teste);
  });

  test("com o teste aberto, a outra pessoa conversa na conta dela, sem a marca", async () => {
    await abre();
    const r = await dela("gastei 50 no mercado");
    assert.ok(r.length && !r.some(marcada));
    assert.deepEqual(contas(await (await store()).readDocDe(outra)), ["Mercado 50"]);
    assert.ok(!contas(await deMentira()).includes("Mercado 50"));
  });
});

describe("o gasto com o Claude", () => {
  const mes = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Recife" }).slice(0, 7);
  test("entra no limite geral do mês e na conta da pessoa de mentira", async () => {
    await abre();
    await comClaude({ resposta: "Certo." }, () => chega("o que você acha do meu mês?"));
    const { aiUsage: u } = await conta(), { TESTE } = await store();
    assert.ok(u.totalUsd > 0);
    assert.equal(u.byMonth[mes], u.totalUsd);
    assert.equal(u.porPessoa![mes][TESTE], u.totalUsd);
    assert.equal(u.reservas, undefined);
  });

  test("perto do limite do mês, ele fica sabendo uma vez só, e abrir outro teste não repete", async () => {
    const { mutateDe, TESTE } = await store(), gastou = (usd: number, m = mes) => mutateDe("admin", (d) => { d.aiUsage.porPessoa = { [m]: { [TESTE]: usd } }; });
    const avisou = async (t: string) => (await comClaude({ resposta: "Certo." }, () => chega(t))).filter((x) => { if (/chegou ao limite deste mês/.test(corpo(x))) assert.equal(corpo(x), `${MARCA}\n\nO teste chegou ao limite deste mês. Daqui em diante as respostas são mais simples.`); return /chegou ao limite deste mês/.test(corpo(x)); }).length;
    await abre();
    await gastou(4);
    assert.equal(await avisou("o que você acha do meu mês?"), 0);
    await gastou(4.9);
    assert.equal(await avisou("e agora, o que você acha?"), 1);
    assert.equal(await avisou("e o mês que vem?"), 0);
    await chega("sair do teste");
    // fora do teste não fala nada
    assert.equal(await avisou("o que você acha do meu mês?"), 0);
    await abre();
    assert.equal(await avisou("o que você acha do meu mês?"), 0);
    // no outro mês, volta a avisar
    await mutateDe("admin", (d) => { d.whatsapp.teste!.limite = "2026-01"; });
    assert.equal(await avisou("e agora, o que você acha?"), 1);
  });

  test("tem o limite por pessoa, e o limite geral também o para", async () => {
    await abre();
    const { mutateDe, TESTE } = await store();
    const tenta = async (muda: (d: Doc) => void) => { await mutateDe("admin", muda); chamadas = 0; const r = await comClaude({ resposta: "Certo." }, () => chega("o que você acha do meu mês?")); assert.ok(r.length && r.every(marcada)); return chamadas; };
    assert.ok((await tenta(() => {})) > 0);
    assert.equal(await tenta((d) => { d.aiUsage.porPessoa = { [mes]: { [TESTE]: 6.5 } }; }), 0, "passou dos US$ 5 e da folga do modelo leve");
    assert.equal(await tenta((d) => { d.aiUsage.porPessoa = {}; d.aiUsage.totalUsd = d.ai.limitUsd; d.aiUsage.byMonth[mes] = d.ai.limitUsd; }), 0, "o limite geral acabou");
  });
});

describe("o que o Claude diz", () => {
  test("ele não abre nem fecha o teste: se disser que sim, a resposta não sai", async () => {
    const { prometeOQueNaoFaz } = await import("../src/lib/naoFaz");
    for (const t of ["Pronto, abri o modo teste. Pode mandar à vontade.", "Saí do teste.", "Pronto, saí do teste.", "Agora você está no modo teste.", "O *modo teste* já está ativado.", "Entrei na conta de teste.", "Fechei o modo teste."]) assert.equal(prometeOQueNaoFaz(t), true, t);
    for (const t of ["Você está no teste grátis até dia 5.", "O seu período de teste acaba amanhã.", "Você está no teste até dia 5.", "Saiu do seu orçamento.", "Quanto foi o teste de direção?", "Abri a lista das contas."]) assert.equal(prometeOQueNaoFaz(t), false, t);
    const r = await comClaude({ resposta: "Pronto, abri o modo teste. Pode mandar à vontade." }, () => chega("quero experimentar sem mexer em nada"));
    assert.ok(r.length && !/abri o modo teste/.test(r.map(corpo).join()));
    await abre();
    const s = await comClaude({ resposta: "Pronto, saí do teste." }, () => chega("quero voltar ao normal"));
    assert.ok(s.length && s.every(marcada) && !/saí do teste/.test(s.map(corpo).join()));
  });

  test("no teste, ele não combina de perguntar depois: a pergunta não ia chegar", async () => {
    const { addDays, todayISO } = await import("../src/lib/dates"), amanha = { retorno: { data: addDays(todayISO(), 1), pergunta: "Como foi a entrevista?" }, resposta: "Boa sorte na entrevista!" };
    // na conta de verdade, combina
    assert.match((await comClaude(amanha, () => dela("tenho uma entrevista amanhã"))).map(corpo).join("\n"), /eu te pergunto/);
    for (const quem of ["andando", "nova"] as const) {
      await abre(quem);
      const r = await comClaude(amanha, () => chega("tenho uma entrevista amanhã"));
      assert.ok(r.length && !/te pergunto/.test(r.map(corpo).join("\n")), r.map(corpo).join("\n"));
      assert.equal((await deMentira()).retornos, undefined);
      await chega("sair do teste");
    }
  });
});

test("a pessoa do exemplo, em qualquer dia: nada vencido, dinheiro livre, uma conta por vencer no mês e a fatura aberta", async () => {
  const { pessoaDoExemplo } = await import("../src/lib/modoTeste"), { datasetOf } = await import("../src/lib/repo"), { computeAll, listaCartoes } = await import("../src/lib/finance"), { resumoDoCartao } = await import("../src/lib/cartaoResumo"), { addDays } = await import("../src/lib/dates");
  for (let i = 0, h = "2026-12-28"; i < 430; i++, h = addDays(h, 1)) {
    // 23h em Recife: já é o dia seguinte no relógio do servidor
    const agora = new Date(`${addDays(h, 1)}T02:00:00.000Z`), d = pessoaDoExemplo(agora), c = computeAll(datasetOf(d), h), m = c.overview.atual!;
    const contas = [...m.recorrentes, ...m.avulsas];
    assert.equal(m.key, h.slice(0, 7), h);
    assert.ok(!contas.some((x) => x.status === "Vencida"), h);
    assert.ok(m.recorrentes.some((x) => !x.pago && x.recurring.conta === "Luz"), h);
    assert.ok(m.restantePrevisto > 900 && m.restantePrevisto < 2000, `${h}: ${m.restantePrevisto}`);
    const [cartao] = listaCartoes(d.settings), r = resumoDoCartao(cartao, [cartao], d.bills, { faturasPagas: {} }, h, m.key);
    assert.equal(r.limiteUsado, 440, h);
    assert.ok(r.valorF > 0 && r.fechaF >= h && r.venceF > h, `${h}: ${r.valorF} fecha ${r.fechaF} vence ${r.venceF}`);
    // nenhum gasto depois de hoje, e nada anotado no futuro
    assert.ok(d.bills.every((b) => `${b.month}-${String(b.dia).padStart(2, "0")}` <= h && Date.parse(b.createdAt) <= agora.getTime()), h);
  }
});

test("'Esse dinheiro caiu mesmo?', pela rota, do mês passado: 'Caiu, sim' duas vezes não soma, e a parte volta igual, no mês em que estava", async () => {
  await chega("modo teste"); await comClaude({ resposta: "Oi!" }, () => chega("oi"));
  const { addMonths, todayISO } = await import("../src/lib/dates"), s = await store(), este = todayISO().slice(0, 7), mes = addMonths(este, -1);
  const g = (id: number, month: string, ganhoManual: number, mais = {}) => ({ id, month, descricao: "Plantão", tipo: "Outro" as const, valorSistema: null, ganhoManual, status: "Pendente" as const, valorRecebido: null, obs: null, auto: false, ordem: id, dia: 27, ...mais });
  const ver = async () => (await deMentira()).incomes.filter((i) => i.id > 900).map((i) => [i.id, i.month, i.dia, i.ganhoManual, i.status, i.valorRecebido ?? 0, i.movidoDe ?? ""]).sort();
  // a parte no próprio ganho, e a que entrou neste mês
  for (const eles of [[g(901, mes, 480, { status: "Parcial", valorRecebido: 120 })], [g(901, mes, 360), g(902, este, 120, { dia: 1, status: "Recebido", movidoDe: mes })]]) {
    await s.mutateDe(s.TESTE, (d) => { if (!d.months.some((m) => m.key === mes)) d.months.unshift({ key: mes, guardado: null } as never); d.incomes = structuredClone(eles) as never; d.seq.income = 910; delete d.esperando; });
    const ini = await ver(), nada = { mudancas: [{ faz: "mudar", itens: ["G901 Plantão"], campo: "feito", para: "nao", vale: "", desde: "" }] };
    const x = (await comClaude(nada, () => chega("o plantão não pagou nada, foi engano"))).find((y) => botoes(y).length); cabe(x); const [sim, nao] = botoes(x);
    await chega(toque(nao.id)); const sem = await ver(); assert.deepEqual(sem, [[901, mes, 27, 480, "Pendente", 0, ""]]);
    await lote([cru(toque(sim.id), EU), cru(toque(sim.id), EU)]); assert.deepEqual(await ver(), ini); await chega(toque(sim.id)); assert.deepEqual(await ver(), ini);
    await chega(toque(nao.id)); assert.deepEqual(await ver(), sem); await chega("desfazer"); assert.deepEqual(await ver(), ini);
  }
  await chega("sair do teste");
});

test("'Esse dinheiro caiu mesmo?', pela rota: dois toques no mesmo botão não respondem pelo outro, e o botão antigo não vira gasto", async () => {
  await chega("modo teste"); await comClaude({ resposta: "Oi!" }, () => chega("oi"));
  const { todayISO } = await import("../src/lib/dates"), s = await store(), mes = todayISO().slice(0, 7), dm = (dia: number) => `${dia}/${mes.slice(5)}`;
  const comeca = () => s.mutateDe(s.TESTE, (d) => {
    const g = (id: number, descricao: string, ganhoManual: number, dia: number, valorRecebido: number) => ({ id, month: mes, descricao, tipo: "Outro" as const, valorSistema: null, ganhoManual, status: "Parcial" as const, valorRecebido, obs: null, auto: false, ordem: id, dia });
    d.incomes = [g(901, "Aula da Lara", 600, 18, 200), g(902, "Bônus", 300, 20, 100)]; d.seq.income = 910; delete d.esperando;
  });
  const ganhos = async () => (await deMentira()).incomes.filter((i) => i.id > 900).map((i) => i.valorRecebido ?? 0), nada = { mudancas: [{ faz: "mudar", itens: ["G901 Aula da Lara", "G902 Bônus"], campo: "feito", para: "nao", vale: "", desde: "" }] };
  const pergunta = async () => { await comeca(); const x = (await comClaude(nada, () => chega("a lara e o bônus não pagaram nada"))).find((y) => botoes(y).length); cabe(x); assert.match(corpo(x), /Da \*Aula da Lara\*, \*R\$ 200,00\* já estavam como recebidos\. Esse dinheiro caiu mesmo\?$/); return botoes(x); };
  let [sim, nao] = await pergunta();
  assert.deepEqual([sim, nao].map((b) => [b.title, b.id.replace(/^t:cmd:/, "")]), [["Caiu, sim", `os R$ 200,00 da Aula da Lara (${dm(18)}) caíram, sim`], ["Não caiu", `os R$ 200,00 da Aula da Lara (${dm(18)}) não caíram`]]);
  // no mesmo aviso da Meta, e em dois: o bônus continua perguntado, e nada muda antes da resposta dele
  const juntos = await lote([cru(toque(nao.id), EU), cru(toque(nao.id), EU)]); assert.match(corpo(juntos.at(-1)), /Do \*Bônus\*, \*R\$ 100,00\* já estavam/); assert.deepEqual(await ganhos(), [200, 100]);
  // e a mesma pergunta aceita a troca, com a do bônus no ar
  await chega(toque(sim.id)); const doBonus = botoes((await chega(toque(nao.id))).at(-1)); assert.match(doBonus[0].id, /Bônus/);
  await chega(toque(doBonus[0].id)); assert.deepEqual(await ganhos(), [0, 100]); await chega("desfazer"); assert.deepEqual(await ganhos(), [200, 100]);
  // o botão de uma pergunta que nem está mais na conversa
  [sim, nao] = await pergunta(); await s.mutateDe(s.TESTE, (d) => { d.conversa = []; delete d.esperando; }); const antes = await deMentira();
  for (const b of [sim, nao]) assert.match(corpo((await chega(toque(b.id))).at(-1)), /Isso mudou depois que eu perguntei, e não mexi em nada\. Se não está certo, é só me contar\./);
  const depois = await deMentira(); assert.deepEqual([depois.incomes, depois.bills, depois.aindaDevo], [antes.incomes, antes.bills, antes.aindaDevo]);
  await chega("sair do teste");
});
