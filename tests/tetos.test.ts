// Os tetos do gasto com o Claude: 40 pedidos ao mesmo tempo, mensagem enorme, áudio por pessoa, Instagram e demora.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tetos-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

const HOJE = "2026-12-14";
const MES = "2026-12";
type Corpo = { model: string; max_tokens: number; system: string | { text: string; cache_control?: unknown }[]; messages: { content: unknown }[]; output_config?: { format?: unknown } };
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "Certo, me conta mais." };
const pedidos: Corpo[] = [];
/** quanto a API de mentira escreve em cada resposta: o pior caso é o máximo que o pedido deixa */
let saida: (b: Corpo) => number = (b) => b.max_tokens;
let responde: (b: Corpo) => unknown = () => nada;
let erro: ((init: RequestInit) => Promise<Response> | null) | null = null;
let cobradoDeVerdade: Record<string, number> = {};
/** com um pedido de cada vez: quanto estava reservado na hora da chamada, e quanto ela custou */
let conferir: { modelo: string; reservado: number; custo: number }[] | null = null;
const zerar = () => { pedidos.length = 0; cobradoDeVerdade = {}; conferir = null; saida = (b) => b.max_tokens; responde = () => nada; erro = null; };
/** O mais caro que um pedido pode sair: tudo frio (nada no cache), 3 letras por token e a resposta no máximo. */
globalThis.fetch = (async (u: unknown, init: RequestInit) => {
  if (!String((u as { url?: string })?.url ?? u).includes("api.anthropic.com")) return new Response(JSON.stringify({ text: "uber 25" }), { status: 200 });
  const b = JSON.parse(String(init.body)) as Corpo;
  pedidos.push(b);
  const deu = erro?.(init);
  if (deu) return deu;
  const { custoUsd } = await import("../src/lib/config");
  const sys = typeof b.system === "string" ? [{ text: b.system }] : b.system;
  const corte = sys.findLastIndex((x) => "cache_control" in x);
  const letras = (xs: { text: string }[]) => xs.reduce((n, x) => n + x.text.length, 0);
  const uso = {
    cache_creation_input_tokens: Math.round((corte < 0 ? 0 : letras(sys.slice(0, corte + 1))) / 3),
    input_tokens: Math.round((letras(sys.slice(corte + 1)) + JSON.stringify(b.messages).length + JSON.stringify(b.output_config?.format ?? "").length) / 3),
    output_tokens: saida(b), cache_read_input_tokens: 0,
  };
  const custo = custoUsd(b.model, uso.input_tokens, uso.output_tokens, uso.cache_creation_input_tokens);
  cobradoDeVerdade[b.model] = (cobradoDeVerdade[b.model] ?? 0) + custo;
  if (conferir) conferir.push({ modelo: b.model, reservado: (await gastoAtual()).reservas?.at(-1)?.usd ?? 0, custo });
  await new Promise((r) => setTimeout(r, 250));
  return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(responde(b)) }], stop_reason: "end_turn", stop_sequence: null, usage: uso }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;
const recusa = (status: number, texto: string) => async () => new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: texto } }), { status, headers: { "content-type": "application/json", "x-should-retry": "false" } });

let quantas = 0;
async function pessoa(): Promise<string> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const n = ++quantas;
  const r = await criarUsuario(`Pessoa ${n}`, `teto${n}`, `senha-teto-${n}-123`);
  if (!r.usuario) throw new Error(r.erro);
  await comUsuario(r.usuario.id, () => mutate((d) => {
    d.comecoFeito = "2026-10-01T12:00:00Z";
    d.settings.comecoEm = "2026-10-01T12:00:00Z";
    d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
  }));
  return r.usuario.id;
}
const manda = async (id: string, texto: string) => {
  const { comUsuario } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  return comUsuario(id, () => runText(texto, { source: "app", today: HOJE, hora: 12, agora: new Date("2026-12-14T15:00:00Z") }));
};
async function gastoDe(geral: number, porPessoa: Record<string, number> = {}): Promise<void> {
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  await mutateDe(ADMIN, (d) => {
    d.ai = { model: "claude-opus-5-5", limitUsd: 50, periodo: "mensal", tetoPessoaUsd: 5 };
    d.aiUsage = { totalUsd: geral, byMonth: { [MES]: geral }, calls: 0, avisos: [], porPessoa: { [MES]: porPessoa } };
    delete d.sttUso;
  });
}
const gastoAtual = async () => { const { ADMIN, readDocDe } = await import("../src/lib/store"); return (await readDocDe(ADMIN)).aiUsage; };
const juntos = <T>(n: number, fn: (i: number) => Promise<T>) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const FRASE = "tô meio perdida com tanta coisa junta, me ajuda a entender por onde eu começo";

test("40 pedidos ao mesmo tempo, faltando 1 centavo: a pessoa não passa do teto, e todos têm resposta", async () => {
  zerar();
  const ana = await pessoa();
  await gastoDe(4.99, { [ana]: 4.99 });
  const rs = await juntos(40, () => manda(ana, FRASE));
  assert.ok(rs.every((r) => r.reply.trim().length > 0), "ninguém fica sem resposta");
  const u = await gastoAtual();
  const dela = u.porPessoa![MES][ana];
  console.log(`40 juntos a partir de US$ 4,99: ela foi a US$ ${dela.toFixed(4)}; o modelo principal cobrou US$ ${(cobradoDeVerdade["claude-opus-5-5"] ?? 0).toFixed(4)}`);
  assert.ok(dela <= 5 * 1.25, `passou do teto com a folga do leve: US$ ${dela}`);
  assert.equal(cobradoDeVerdade["claude-opus-5-5"] ?? 0, 0, "o que falta para o teto não paga nem uma leitura do modelo principal");
});

test("60 pedidos juntos de quem ainda não gastou, todos no pior caso: o principal para em US$ 5 e o total em US$ 6,25", async () => {
  zerar();
  const bia = await pessoa();
  await gastoDe(0);
  const rs = await juntos(60, () => manda(bia, FRASE));
  assert.ok(rs.every((r) => r.reply.trim().length > 0));
  const u = await gastoAtual();
  const principal = cobradoDeVerdade["claude-opus-5-5"] ?? 0;
  console.log(`60 juntos do zero: principal US$ ${principal.toFixed(4)}, total dela US$ ${u.porPessoa![MES][bia].toFixed(4)}`);
  assert.ok(principal > 4 && principal <= 5, `o modelo principal foi a US$ ${principal}`);
  assert.ok(u.porPessoa![MES][bia] <= 6.25);
  assert.equal(u.reservas, undefined, "no fim, nada fica reservado");
});

test("o limite geral de US$ 50 vale para todos, também para quem administra, que não tem teto próprio", async () => {
  zerar();
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  const caio = await pessoa();
  await mutateDe(ADMIN, (d) => { d.comecoFeito = "2026-10-01T12:00:00Z"; d.months = [{ key: MES, guardado: null }]; });
  await gastoDe(12);
  assert.equal((await manda(ADMIN, FRASE)).claude, true, "gastou 12 e segue: ele não tem teto de 5");
  await gastoDe(49.7);
  zerar();
  const rs = await juntos(40, (i) => manda(i % 2 ? ADMIN : caio, FRASE));
  assert.ok(rs.every((r) => r.reply.trim().length > 0));
  const u = await gastoAtual();
  console.log(`40 juntos a partir de US$ 49,70 no geral: foi a US$ ${u.byMonth[MES].toFixed(4)}`);
  assert.ok(u.byMonth[MES] <= 50, `o geral foi a US$ ${u.byMonth[MES]}`);
  assert.ok(u.byMonth[MES] > 49.7);
  // no limite, quem administra é atendido pela leitura do app
  await gastoDe(50);
  pedidos.length = 0;
  const r = await manda(ADMIN, "gastei 37 reais na padaria do bairro ontem de tarde");
  assert.equal(pedidos.length, 0);
  assert.match(r.reply, /37/);
});

test("a sobra do limite geral não paga mais nem uma mensagem: acabou, avisa uma vez, e o gasto não passa de US$ 50", async () => {
  zerar();
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const { avisoDoLimite } = await import("../src/lib/ai");
  const { aiState } = await import("../src/lib/config");
  const ivo = await pessoa();
  await gastoDe(49.96);
  let parou = false;
  for (let i = 0; i < 60 && !parou; i++) {
    const antes = pedidos.length;
    assert.ok((await manda(ivo, FRASE)).reply.trim().length > 0);
    parou = pedidos.length === antes;
  }
  assert.ok(parou);
  const d = await readDocDe(ADMIN);
  console.log(`o limite geral acabou em US$ ${d.aiUsage.byMonth[MES]}, depois de ${pedidos.length} mensagens no modelo leve`);
  assert.ok(pedidos.length > 3 && d.aiUsage.byMonth[MES] <= 50);
  const ai = aiState(d, HOJE);
  assert.deepEqual([ai.ligado, ai.motivo], [false, "limite atingido"]);
  assert.equal(d.aiUsage.avisos.filter((a) => a.endsWith(":100")).length, 1, `avisos: ${d.aiUsage.avisos}`);
  assert.equal(avisoDoLimite(d, HOJE), null, "o aviso sai uma vez só");
  // o Lucas aumentou o limite: volta na hora
  d.ai.limitUsd = 60;
  assert.equal(aiState(d, HOJE).ligado, true);
});

test("a reserva cobre o pior caso de cada leitura da conversa (se o prompt crescer, este teste avisa)", async () => {
  zerar();
  const { comReserva, estimarInstagram, estimarPergunta } = await import("../src/lib/gasto");
  const { lerInsta } = await import("../src/lib/instaIa");
  const { aiPergunta, MODELO_RESERVA } = await import("../src/lib/ai");
  const eva = await pessoa();
  await gastoDe(0);
  conferir = [];
  const { comUsuario, mutate } = await import("../src/lib/store");
  // uma conversa cheia: 16 falas compridas, dezenas de contas e gastos
  await comUsuario(eva, () => mutate((d) => {
    d.conversa = Array.from({ length: 30 }, (_, i) => ({ de: i % 2 ? ("banqueiro" as const) : ("voce" as const), texto: `fala ${i} `.repeat(80), at: new Date(Date.parse("2026-12-14T14:00:00Z") + i * 60_000).toISOString(), via: "app" as const }));
    d.recurring = Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, conta: `Conta de número ${i}`, valor: 50 + i, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 1 + (i % 28), ordem: i }) as never);
  }));
  await manda(eva, FRASE);
  await manda(eva, "me explica uma coisa ".repeat(280));
  await gastoDe(5.1, { [eva]: 5.1 });
  await manda(eva, FRASE);
  await manda(eva, "me explica uma coisa ".repeat(280));
  const leves = conferir.filter((x) => /haiku/.test(x.modelo));
  assert.equal(leves.length, 2, "o leve também é conferido");
  // enquanto o limite geral não acabou, a mensagem mais barata sempre cabe: não existe "ligado" sem responder ninguém
  const { limiteAcabou } = await import("../src/lib/config");
  for (const x of leves) assert.ok(limiteAcabou(50 - x.reservado, 50), `com US$ ${x.reservado} de sobra ninguém é atendido, e o limite não acabou`);
  responde = () => ({ tipo: "conversa", resposta: "Certo.", certeza: "alta" });
  await comReserva({ today: HOJE, model: MODELO_RESERVA, pessoa: { id: "uinstagram", teto: 1.25 }, usd: estimarInstagram(MODELO_RESERVA) }, () => lerInsta("oi ".repeat(300), "direct" as never, Array.from({ length: 6 }, () => "fala ".repeat(60)), { apiKey: "sk-ant-ficticia" }));
  const opus = "claude-opus-5-5";
  responde = () => ({ entendi: false, fonte: "gastos", medida: "total", com: "", com_b: "", sem: "", de: "", ate: "", periodo: "", de_b: "", ate_b: "", periodo_b: "", media_por: "mes", quantos: 0, corte_por_cento: 0, fim_de_semana: false });
  await comReserva({ today: HOJE, model: opus, usd: estimarPergunta(opus) }, () => aiPergunta("quanto gastei com isso? ".repeat(20), { today: HOJE, categorias: Array.from({ length: 40 }, (_, i) => `Categoria comprida ${i}`) }, { apiKey: "sk-ant-ficticia", model: opus })).catch((e) => assert.match(String(e), /parse/));
  assert.equal(conferir.length, 6);
  for (const x of conferir) assert.ok(x.custo <= x.reservado, `${x.modelo}: reservou US$ ${x.reservado} e o pior caso é US$ ${x.custo}`);
  console.log("reservado x pior caso:", conferir.map((x) => `${x.modelo} ${x.reservado.toFixed(4)} x ${x.custo.toFixed(4)}`).join("; "));
});

test("falhou sem custo, a reserva volta; passou do prazo, conta o que estava reservado; esquecida, vence sozinha", async () => {
  zerar();
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  const { comReserva, SemVaga } = await import("../src/lib/gasto");
  const gil = await pessoa();
  await gastoDe(1, { [gil]: 1 });
  erro = recusa(529, "overloaded");
  let r = await manda(gil, "ontem eu acabei gastando uns 37 reais lá na padaria do bairro");
  assert.match(r.reply, /37/, "a leitura do app responde");
  let u = await gastoAtual();
  assert.deepEqual([u.byMonth[MES], u.porPessoa![MES][gil], u.calls, u.reservas], [1, 1, 0, undefined]);

  erro = recusa(408, "timed out");
  r = await manda(gil, "ontem eu acabei gastando uns 41 reais lá no mercado do bairro");
  assert.match(r.reply, /41/);
  u = await gastoAtual();
  assert.ok(u.porPessoa![MES][gil] > 1.1 && u.porPessoa![MES][gil] < 1.2, `contou a estimativa: ${u.porPessoa![MES][gil]}`);
  // o app parou de esperar (é assim que a biblioteca conta que o prazo acabou)
  const pedido = { today: HOJE, model: "claude-opus-5-5", pessoa: { id: gil }, usd: 0.1 };
  const antes = u.porPessoa![MES][gil];
  await assert.rejects(comReserva(pedido, async () => { throw new Error("Request was aborted."); }), /aborted/);
  assert.ok(Math.abs((await gastoAtual()).porPessoa![MES][gil] - antes - 0.1) < 1e-6);

  // a resposta veio cortada: o custo não chegou, mas foi cobrada
  erro = null;
  responde = () => ({ quebrada: true });
  await gastoDe(0);
  await manda(gil, FRASE);
  assert.ok((await gastoAtual()).porPessoa![MES][gil] > 0.1);

  // a função morreu no meio e deixou US$ 4,95 reservados
  await gastoDe(0);
  const esquece = (ate: number) => mutateDe(ADMIN, (d) => { d.aiUsage.reservas = [{ id: "morta", quem: gil, usd: 4.95, ate }]; });
  await esquece(Date.now() + 60_000);
  await assert.rejects(comReserva(pedido, async () => ({ costUsd: 0.01 })), (e) => e instanceof SemVaga && e.motivo === "ocupado");
  // a dela não segura as outras pessoas
  assert.equal((await comReserva({ ...pedido, pessoa: { id: "uoutrapessoaaaaaa" } }, async () => ({ costUsd: 0.01 }))).costUsd, 0.01);
  await esquece(Date.now() - 1);
  assert.equal((await comReserva(pedido, async () => ({ costUsd: 0.01 }))).costUsd, 0.01);
  u = await gastoAtual();
  assert.deepEqual([u.porPessoa![MES][gil], u.reservas], [0.01, undefined]);
  // e quanto dura: a da conversa vence em 2 minutos, a do documento em 6
  const dura = async (anexo: boolean) => { let ate = 0; await comReserva({ ...pedido, pessoa: { id: gil, anexo } }, async () => { ate = (await gastoAtual()).reservas!.at(-1)!.ate - Date.now(); return { costUsd: 0 }; }); return Math.round(ate / 60_000); };
  assert.deepEqual([await dura(false), await dura(true)], [2, 6]);
});

test("foto e PDF: começam se ainda há saldo; juntos demais, pedem para mandar de novo; sem saldo, dizem quando volta", async () => {
  zerar();
  const { ADMIN, comUsuario, mutateDe, readDocDe } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { comReserva } = await import("../src/lib/gasto");
  const lia = await pessoa();
  const foto = () => comUsuario(lia, () => runText("", { source: "app", today: HOJE, hora: 12, agora: new Date("2026-12-14T15:00:00Z"), anexo: { base64: Buffer.from("foto").toString("base64"), mime: "image/jpeg" } }));
  const com = (docs: number) => mutateDe(ADMIN, (d) => { d.aiUsage.porPessoa = { [MES]: { [lia]: docs } }; d.aiUsage.anexosPorPessoa = { [MES]: { [lia]: docs } }; });
  await gastoDe(0);
  // com 3,95 de 4 já usados, a foto ainda é lida
  await com(3.95);
  responde = () => ({ acoes: [], extrato: [], fatura: [] });
  await foto();
  assert.equal(pedidos.length > 0, true);
  // o que falta está reservado para outro arquivo dela: não é "volta no mês que vem"
  await com(3.5);
  pedidos.length = 0;
  const vez = await comReserva({ today: HOJE, model: "claude-opus-5-6", pessoa: { id: lia, anexo: true }, usd: 0.6 }, async () => ({ costUsd: 0, r: await foto() }));
  assert.equal(pedidos.length, 0);
  assert.match(vez.r.reply, /de novo daqui a alguns minutos/);
  assert.equal((await readDocDe(ADMIN)).saude?.claude?.falhas ?? 0, 0, "sem vaga não é falha do Claude");
  // e a leitura dela não atrapalha a conversa
  responde = () => nada;
  assert.equal((await manda(lia, FRASE)).claude, true);
  await com(4);
  assert.match((await foto()).reply, /cheguei no limite de leitura/);
});

test("as doze faturas do ano juntas são lidas; com arquivos demais, o teto dos documentos segura", async () => {
  zerar();
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { estimarDocumento } = await import("../src/lib/gasto");
  const pdf = (paginas: number, resto = "") => ({ base64: Buffer.from(`%PDF-1.5\n${"1 0 obj << /Type /Page /Parent 2 0 R >> endobj\n".repeat(paginas)}${resto}%%EOF`).toString("base64"), mime: "application/pdf" });
  const varios = (id: string, n: number, paginas: number) => juntos(n, (i) => comUsuario(id, () => runText("", { source: "whatsapp", today: HOJE, hora: 12, agora: new Date("2026-12-14T15:00:00Z"), semPergunta: true, rotulo: `Arquivo ${i}`, anexo: pdf(paginas) })));
  const recusados = (rs: { reply: string }[]) => rs.filter((r) => /de novo daqui a alguns minutos/.test(r.reply)).length;
  responde = () => ({ acoes: [], extrato: [], fatura: [] });
  // uma fatura com umas 200 compras: US$ 0,20 cada uma
  saida = () => 8_000;
  const custou = async (id: string) => (await gastoAtual()).anexosPorPessoa![MES][id];
  const [noe, mia, leo] = [await pessoa(), await pessoa(), await pessoa()];
  await gastoDe(0);
  assert.equal(recusados(await varios(noe, 12, 5)), 0);
  assert.ok(await custou(noe) > 2 && await custou(noe) <= 4, `as doze: US$ ${await custou(noe)}`);
  // quem acabou de chegar manda o ano de dois cartões
  await comUsuario(mia, () => mutate((d) => { d.settings.comecoEm = "2026-12-10T12:00:00Z"; }));
  assert.equal(recusados(await varios(mia, 24, 6)), 0);
  assert.ok(await custou(mia) <= 10);
  // 40 juntos não passam do teto: os que não couberam pedem para mandar de novo
  const demais = recusados(await varios(leo, 40, 5));
  console.log(`12 faturas: US$ ${(await custou(noe)).toFixed(2)}; 24 de quem chegou: US$ ${(await custou(mia)).toFixed(2)}; 40 juntas: ${40 - demais} lidas, US$ ${(await custou(leo)).toFixed(2)}`);
  assert.ok(demais > 0 && await custou(leo) <= 4.26, `40 juntas: US$ ${await custou(leo)} (o último pode passar do teto, e mais nenhum)`);
  // o limite geral não passa nem quando cada arquivo custa mais que o comum, também com os de quem administra
  saida = () => 16_000;
  await gastoDe(48);
  const { ADMIN } = await import("../src/lib/store");
  await Promise.all([varios(ADMIN, 10, 5), varios(leo, 10, 5)]);
  const geral = (await gastoAtual()).byMonth[MES];
  console.log(`20 arquivos caros a partir de US$ 48,00 no geral: foi a US$ ${geral.toFixed(2)}`);
  assert.ok(geral > 48 && geral <= 50, `o geral foi a US$ ${geral}`);
  // o arquivo comprimido esconde as páginas (todas, ou menos a primeira): não pode parecer pequeno
  const comum = estimarDocumento({ anexo: pdf(5) });
  assert.ok(comum > 0.2 && comum < 0.3, `cinco páginas: US$ ${comum}`);
  for (const escondido of [pdf(0), pdf(1, "9 0 obj << /Type /ObjStm /N 40 >> endobj\n")]) assert.ok(estimarDocumento({ anexo: escondido }) >= comum);
  assert.ok(estimarDocumento({ anexo: pdf(40) }) > 1 && estimarDocumento({ anexo: pdf(400) }) === 2);
});

test("lista comprida: o app lê todas as linhas; o que o Claude não leu, a pessoa fica sabendo e sabe de onde continuar", async () => {
  zerar();
  saida = () => 500;
  const { readDocDe } = await import("../src/lib/store");
  const bel = await pessoa();
  await gastoDe(0);
  const lojas = ["Supermercado Bom Preço da Vila Mariana", "Farmácia São João da rua de casa mesmo", "Posto da avenida principal do bairro", "Restaurante da Dona Maria com o pessoal"];
  const lista = Array.from({ length: 120 }, (_, n) => `${lojas[n % 4]} ${20 + n},90 no cartão Nubank`);
  assert.ok(lista.join("\n").length > 6_000);
  await manda(bel, lista.join("\n"));
  assert.equal(pedidos.length, 0, "não gasta com o Claude");
  assert.equal((await readDocDe(bel)).listaPendente?.intents.length, 120);

  // com uma história em cada linha, quem lê é o Claude, e só o começo cabe: ele para no fim de uma linha
  const dia = await pessoa();
  const cheia = lista.map((l, n) => `teve também o que a gente comprou para a festa do fim de semana na casa da minha tia, item ${n + 1}: ${l}`);
  const campos = { data: null, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" };
  const lido = (b: Corpo) => { const c = b.messages.at(-1)!.content; return typeof c === "string" ? c : (c as { text?: string }[]).map((x) => x.text ?? "").join("\n"); };
  responde = (b) => ({ ...nada, resposta: "", acoes: [...lido(b).matchAll(/item \d+: (.*?) (\d+),90 no cartão Nubank$/gm)].map((m) => ({ ...campos, tipo: "gasto", valor: Number(m[2]) + 0.9, descricao: m[1], no_cartao: true })) });
  const r = await manda(dia, cheia.join("\n"));
  const foram = (await readDocDe(dia)).listaPendente!.intents.length;
  assert.ok(foram > 20 && foram < 120);
  assert.ok(lido(pedidos.at(-1)!).includes(cheia[foram - 1]) && !lido(pedidos.at(-1)!).includes(`item ${foram + 1}:`), "a última linha foi inteira, e a seguinte nem começou");
  const aviso = `li até a linha ${foram} de 120. Depois desta parte, me mande as outras ${120 - foram}, a partir de “${cheia[foram].slice(0, 60).trim()}`;
  assert.ok(r.reply.includes(aviso), r.reply.slice(0, 400));
  assert.ok((await readDocDe(dia)).conversa.at(-1)!.texto.includes(aviso), "fica escrito na conversa também");
  // sem o Claude, a leitura do app lê tudo, e não há o que avisar
  const gui = await pessoa();
  erro = recusa(529, "overloaded");
  const semEle = await manda(gui, cheia.join("\n"));
  assert.equal((await readDocDe(gui)).listaPendente?.intents.length, 120);
  assert.doesNotMatch(semEle.reply, /comprida demais/);
});

test("mensagem de 390 mil letras: só o começo vai ao Claude; a lista de gastos o app lê inteira; o extrato colado vai todo", async () => {
  zerar();
  const { readDocDe } = await import("../src/lib/store");
  const nina = await pessoa();
  await gastoDe(0);
  const pal = "eu queria entender melhor como organizar aquela historia toda da minha familia porque ninguem me explica direito e fico confusa com tanta coisa junta ".split(" ");
  let i = 7, grande = "me explica com calma isso aqui: ";
  while (grande.length < 390_000) { i = (i * 1103515245 + 12345) % 2147483648; grande += `${pal[i % pal.length]} `; }
  const r = await manda(nina, grande);
  assert.match(r.reply, /me conta mais/);
  assert.equal(pedidos.length, 1);
  assert.ok(JSON.stringify(pedidos[0].messages).length < 6_200, `foram ${JSON.stringify(pedidos[0].messages).length} letras`);
  assert.ok((await gastoAtual()).byMonth[MES] < 0.16);
  // e ela sabe de onde continuar, sem palavra partida
  const de = r.reply.match(/comprida demais.*li só o começo.*a partir de “([^”]+)”/)?.[1];
  assert.ok(de && grande.includes(` ${de}`), r.reply.slice(0, 300));
  assert.ok(!JSON.stringify(pedidos[0].messages).includes(de));

  // o Claude não entendeu nada dela: a leitura do app assume, como numa mensagem curta
  responde = () => ({ ...nada, resposta: "" });
  assert.ok((await manda(nina, grande)).reply.trim().length > 0);

  // uma lista comprida de gastos, sem data: nenhuma linha se perde, e ela confere antes de gravar
  pedidos.length = 0;
  responde = () => nada;
  const lista = Array.from({ length: 600 }, (_, n) => `${["mercado", "padaria", "farmacia", "uber"][n % 4]} ${10 + (n % 80)}`).join("\n");
  assert.ok(lista.length > 6_000);
  await manda(nina, lista);
  assert.equal(pedidos.length, 0);
  assert.equal((await readDocDe(nina)).listaPendente?.intents.length, 600);

  // um contrato colado não vira 200 gastos: o Claude lê o começo
  const contrato = Array.from({ length: 200 }, (_, n) => `Cláusula ${n}: o contratante pagará o valor combinado de R$ ${n * 10},00 conforme o anexo e a lei em vigor`).join("\n");
  await manda(nina, contrato);
  assert.equal(pedidos.length, 1);

  // o extrato de 60 mil letras segue inteiro, em partes
  pedidos.length = 0;
  responde = () => ({ extrato: { banco: "Banco Teste", periodo_de: "", periodo_ate: "", saldo_inicial: 0, saldo_inicial_data: "", saldo_final: 0, saldo_final_data: "", saldos: [], meses: [] }, fatura: [] });
  saida = () => 500;
  const extrato = Array.from({ length: 1_300 }, (_, n) => `${String(1 + (n % 28)).padStart(2, "0")}/11/2026 COMPRA NO DEBITO LOJA FICTICIA ${n} -${10 + (n % 90)},50`).join("\n");
  assert.ok(extrato.length > 60_000);
  await manda(nina, extrato);
  const foi = pedidos.map((p) => JSON.stringify(p.messages)).join("");
  assert.ok(foi.includes("FICTICIA 0 ") && foi.includes("FICTICIA 1299 "), "a primeira e a última linha chegaram");
});

test("áudio: quem fala muito gasta a parte dele, e as outras pessoas continuam falando", async () => {
  zerar();
  const { ADMIN, comUsuario, mutateDe, readDocDe } = await import("../src/lib/store");
  const { AUDIOS_POR_MES, audiosPorPessoa, ErroAudio, ouvir } = await import("../src/lib/stt");
  assert.deepEqual([1, 3, 5, 10, 40].map(audiosPorPessoa), [300, 100, 60, 60, 60]);
  await gastoDe(0);
  // três pessoas: quem administra e mais duas
  const [rui, sol] = [await pessoa(), await pessoa()];
  await mutateDe(ADMIN, (d) => { d.usuarios = (d.usuarios ?? []).filter((u) => u.id === rui || u.id === sol); });
  const fala = (id: string, hoje = HOJE) => comUsuario(id, () => ouvir(new Uint8Array(1000), "audio/ogg", "groq", "k", hoje));
  let ok = 0, aviso = "";
  for (let n = 0; n < 120; n++) await fala(rui).then(() => ok++, (e) => { assert.ok(e instanceof ErroAudio); aviso = e.message; });
  assert.equal(ok, 100);
  assert.match(aviso, /100 áudios seus.*mande por escrito/);
  assert.equal(await fala(sol), "uber 25");
  assert.equal(await fala(ADMIN), "uber 25");
  // o total do mês continua o mesmo, e o mês novo zera tudo
  await mutateDe(ADMIN, (d) => { d.sttUso!.n = AUDIOS_POR_MES; });
  await assert.rejects(fala(sol), /300 áudios/);
  assert.equal(await fala(rui, "2027-01-02"), "uber 25");
  assert.deepEqual((await readDocDe(ADMIN)).sttUso, { mes: "2027-01", n: 1, porPessoa: { [rui]: 1 } });
  // o que já estava guardado antes de existir a parte de cada um continua valendo
  await mutateDe(ADMIN, (d) => { d.sttUso = { mes: MES, n: 42 }; });
  await fala(sol);
  assert.deepEqual((await readDocDe(ADMIN)).sttUso, { mes: MES, n: 43, porPessoa: { [sol]: 1 } });
});

test("Instagram: o teto com desconhecidos é o dele (US$ 1,25) e não sobe com o das pessoas", async () => {
  zerar();
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  const { INSTA, pensar } = await import("../src/lib/instagram");
  const { monthKeyOf, todayISO } = await import("../src/lib/dates");
  const mes = monthKeyOf(todayISO());
  const com = async (usd: number) => { await gastoDe(0); await mutateDe(ADMIN, (d) => { d.aiUsage.porPessoa = { [mes]: { [INSTA]: usd } }; d.ai.tetoPessoaUsd = 8; }); };
  responde = () => ({ tipo: "conversa", resposta: "Anotar já é metade do caminho.", certeza: "alta" });
  const texto = "eu guardo as moedas num pote de sorvete desde pequena e nunca abri";
  await com(1);
  assert.equal((await pensar(texto, "comentario")).seguro, true);
  assert.equal(pedidos.length, 1);
  await com(1.26);
  pedidos.length = 0;
  assert.equal((await pensar(texto, "comentario")).seguro, false, "sem o Claude, espera o ok");
  assert.equal(pedidos.length, 0);
  // muitos comentários ao mesmo tempo também param ali
  await com(1.1);
  await juntos(40, () => pensar(texto, "comentario"));
  const u = await gastoAtual();
  console.log(`Instagram, 40 juntos a partir de US$ 1,10: foi a US$ ${u.porPessoa![mes][INSTA].toFixed(4)}`);
  assert.ok(u.porPessoa![mes][INSTA] <= 1.25);
});
