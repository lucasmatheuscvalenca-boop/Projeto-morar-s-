// Quem está com o acesso parado, ou acabando: o que ela lê combina com o que vale para ela, e o pedido de sair ou de apagar
// os dados não se perde. Pessoas inventadas, com Asaas, Meta e Claude de mentira: nada sai para a rede.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { PassThrough } from "node:stream";
import { test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "parado-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) delete process.env[k];
Object.assign(process.env, { WHATSAPP_TOKEN: "token-de-teste", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_ALLOWED_NUMBER: "5581900000009" });
const pedir = createRequire(__filename);
pedir.extensions[".css"] = () => {};
Object.defineProperty(pedir("next/headers"), "cookies", { value: async () => ({ get: () => undefined, getAll: () => [] }), configurable: true });

/** As notificações que saem, de mentira (só os testes do Asaas ligam as chaves). */
const saem: string[] = [], corpos: string[] = [];
pedir("web-push/src/web-push-lib.js").WebPushLib.prototype.sendNotification = async (_: unknown, p: string) => { const a = JSON.parse(p); saem.push(a.title); corpos.push(a.body); };
let cerebro: Record<string, unknown> | null = null;
const saiu: any[] = [];
globalThis.fetch = (async (u: unknown, i?: { body?: unknown }) => {
  const url = String((u as { url?: string })?.url ?? u);
  if (url.includes("facebook")) { if (typeof i?.body === "string") saiu.push(JSON.parse(i.body)); return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 }); }
  if (cerebro) return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify(cerebro) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } });
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const { addDays, diaComAno, todayISO } = require("../src/lib/dates") as typeof import("../src/lib/dates");
const HOJE = todayISO(), dia = (k: number) => addDays(HOJE, k);
const CARTAO = { id: "sub_x", desde: dia(-70) };
let n = 0;
async function pessoa(acesso: Record<string, unknown>, fn: (eu: { uid: string; numero: string; pedidos: () => Promise<any[]> }) => Promise<void>, dentro = false) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutateDe } = await import("../src/lib/store");
  const { pedidosDe } = await import("../src/lib/suporte");
  const u = (await criarUsuario(`Pessoa ${++n}`, `parado${n}`, `senha-parado-${n}-123`)).usuario!, numero = `5581900000${200 + n}`;
  await mutateDe(ADMIN, (d: any) => {
    Object.assign(d.usuarios.find((x: any) => x.id === u.id), { whatsapp: numero, acesso: { desde: `${dia(-70)}T12:00:00Z`, origem: "site", ...acesso } });
    d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, asaas: { chave: "chave-ficticia", token: "x", recorrente: true }, cobrancas: [] };
  });
  const roda = () => fn({ uid: u.id, numero, pedidos: () => pedidosDe(u.id) });
  await (dentro ? comUsuario(u.id, roda) : roda());
}
/** A tela, do jeito que sai do servidor, só com as palavras. */
async function tela(modulo: any, props?: unknown): Promise<string> {
  const { renderToPipeableStream } = pedir("react-dom/server");
  const el = await (modulo.default.default ?? modulo.default)(props);
  const html = await new Promise<string>((ok, ruim) => { let t = ""; const p = new PassThrough(); p.on("data", (b) => { t += b; }); p.on("end", () => ok(t)); const { pipe } = renderToPipeableStream(el, { onAllReady: () => pipe(p), onError: ruim }); });
  return html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<(?!a )[^>]+>/g, " ").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ");
}

test("o cartão do Início: cada situação com a frase dela, e quem cancelou não ouve “renove”", async () => {
  const { avisoDeVencimento } = await import("../src/lib/acesso");
  const sub = (a: Record<string, unknown>) => avisoDeVencimento({ acesso: { desde: dia(-70), origem: "site", ...a } } as any, HOJE)?.sub;
  for (const k of [0, 1, 3]) {
    assert.equal(sub({ status: "teste", ate: dia(k) }), "escolha o plano para seguir anotando");
    assert.equal(sub({ status: "ativa", ate: dia(k) }), "renove para seguir anotando");
    assert.equal(sub({ status: "ativa", ate: dia(k), cancelou: true }), `assinatura cancelada: o acesso vai até ${diaComAno(dia(k), HOJE)}`);
    assert.equal(sub({ status: "ativa", ate: dia(k), assinatura: CARTAO }), undefined);
  }
  assert.equal(sub({ status: "ativa", ate: dia(-3) }), "renove para seguir anotando");
  assert.equal(sub({ status: "ativa", ate: dia(-3), assinatura: CARTAO }), "a cobrança deste mês não passou");
  assert.equal(sub({ status: "ativa", ate: dia(-3), assinatura: { ...CARTAO, pix: true } }), "o Pix deste mês não foi pago");
  assert.equal(sub({ status: "ativa", ate: dia(-3), cancelou: true }), undefined);
  // o cartão do Início usa a frase daqui, e não uma escrita lá
  assert.match(fs.readFileSync(path.join(__dirname, "../src/app/page.tsx"), "utf8"), /sub: acaba\.sub/);
});

test("o cartão não passou e o app fecha amanhã: a tela do plano não diz que está tudo certo", async () => {
  const assinar = await import("../src/app/assinar/page"), abre = () => tela(assinar, { searchParams: Promise.resolve({}) });
  await pessoa({ status: "ativa", ate: dia(-3), pagoEm: dia(-34), assinatura: CARTAO }, async () => {
    const t = await abre();
    assert.match(t, /a renovação não passou no cartão/);
    assert.doesNotMatch(t, /não precisa fazer nada/);
    assert.match(t, /O seu acesso fica aberto só até hoje\. Confira o limite e a validade do cartão\. Para pagar de outro jeito, cancele a renovação abaixo e escolha de novo\./);
    assert.match(t, /Cancelar a renovação automática/);
  }, true);
  await pessoa({ status: "ativa", ate: dia(12), pagoEm: dia(-18), assinatura: CARTAO }, async () => { assert.match(await abre(), /seu plano renova sozinho\. .*não precisa fazer nada/); }, true);
});

test("o Asaas avisou que o cartão não passou: a tela muda na hora, volta quando a cobrança passa, e o aviso atrasado não conta", async () => {
  const assinar = await import("../src/app/assinar/page"), { POST } = await import("../src/app/api/asaas/route"), { NextRequest } = pedir("next/server");
  const { ADMIN, comUsuario, mutateDe } = await import("../src/lib/store"), sub = "sub_recusa";
  await pessoa({ status: "ativa", ate: dia(1), pagoEm: dia(-30), assinatura: { id: sub, desde: dia(-70) } }, async (eu) => {
    await mutateDe(ADMIN, (d: any) => { d.venda.cobrancas = [{ id: "chk_r", uid: eu.uid, plano: "mensal", valor: 29.9, criadoEm: `${dia(-70)}T12:00:00Z`, pagoEm: dia(-70), recorrente: true, assinatura: sub, pagamentos: ["p1", "p2"] }]; });
    const chega = (event: string, id: string) => POST(new NextRequest("http://local/api/asaas", { method: "POST", headers: { "asaas-access-token": "x" }, body: JSON.stringify({ event, payment: { id, subscription: sub, dueDate: HOJE } }) }));
    const abre = () => comUsuario(eu.uid, () => tela(assinar, { searchParams: Promise.resolve({}) }));
    assert.match(await abre(), /não precisa fazer nada/);
    assert.equal((await chega("PAYMENT_CREDIT_CARD_CAPTURE_REFUSED", "p3")).status, 200);
    const t = await abre();
    assert.doesNotMatch(t, /não precisa fazer nada/);
    assert.ok(t.includes(`a renovação não passou no cartão. Não conseguimos cobrar o seu plano no cartão. O seu acesso fica aberto até ${diaComAno(dia(4), HOJE)}.`), t);
    await chega("PAYMENT_CONFIRMED", "p3");
    assert.match(await abre(), /não precisa fazer nada/);
    await chega("PAYMENT_OVERDUE", "p3");
    assert.match(await abre(), /não precisa fazer nada/);
  });
});

test("“excluir minha conta” vira pedido mesmo quando quem lê só conversa, e a fala dele não sai", async () => {
  const { runText } = await import("../src/lib/commands");
  // a frase que o Suporte já abre escrita, mandada na conversa, é o mesmo pedido
  for (const t of ["Quero apagar a minha conta e os meus dados.", "exclui minha conta e tudo"]) await comConta(async (eu) => { await manda(t, null); assert.equal((await eu.pedidos()).length, 1, t); });
  for (const resposta of ["Tudo bem, sua conta foi excluída!", "Que pena! Quer me contar o motivo?"]) await pessoa({ status: "ativa", ate: dia(20), pagoEm: dia(-10) }, async (eu) => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    cerebro = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta };
    try {
      const r = await runText("excluir minha conta", { source: "whatsapp" });
      assert.match(r.reply, /^Recebi o seu pedido para apagar a sua conta/);
      assert.ok(!r.reply.includes(resposta));
      assert.equal((await eu.pedidos()).length, 1);
    } finally { cerebro = null; delete process.env.ANTHROPIC_API_KEY; }
  }, true);
});

test("e também quando ele escolhe outra frase, ou só anota o gasto que veio junto", async () => {
  const { runText } = await import("../src/lib/commands");
  const mercado = { tipo: "gasto", valor: 42, descricao: "Mercado", data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" };
  const leu = (x: Record<string, unknown>) => ({ acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", ...x });
  const { readDoc } = await import("../src/lib/store");
  const diz = async (t: string, x: Record<string, unknown>, confere: (reply: string, pedidos: any[], doc: any) => void) => pessoa({ status: "ativa", ate: dia(20), pagoEm: dia(-10) }, async (eu) => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    cerebro = leu(x);
    try { const r = await runText(t, { source: "whatsapp" }); confere(r.reply, await eu.pedidos(), await readDoc()); }
    finally { cerebro = null; delete process.env.ANTHROPIC_API_KEY; }
  }, true);
  for (const comando of ["apaga a conta minha conta", "quero cancelar minha assinatura"]) await diz("quero excluir minha conta do app", { comando, resposta: "Pronto, sua conta foi excluída." }, (r, p) => {
    assert.equal(p.length, 1, comando);
    assert.match(r, /^Recebi o seu pedido para apagar a sua conta/, comando);
    assert.doesNotMatch(r, /foi excluída|Não achei/);
  });
  await diz("mercado 42 e exclui minha conta", { acoes: [mercado], resposta: "Anotei, e a sua conta já foi excluída." }, (r, p, d) => {
    assert.deepEqual([p.length, d.bills.length], [1, 1]);
    assert.match(r, /42,00[\s\S]*Recebi o seu pedido para apagar a sua conta/);
    assert.doesNotMatch(r, /foi excluída/);
  });
  // a conta do mês e a do banco seguem com a resposta dele
  for (const [t, resposta] of [["o banco encerrou minha conta sem avisar", "Que chato. A sua conta foi encerrada por qual motivo?"], ["pensei em apagar a conta da academia", "Boa. A sua conta da academia foi apagada?"]]) await diz(t, { resposta }, (r) => assert.ok(r.includes(resposta), `${t}: ${r}`));
});

const PERGUNTA = "Você quer apagar a sua conta e todos os seus dados?";
const SOME = "pode sumir com tudo, apaguem o que tiver de mim", MENTIRA = "Feito, apaguei a sua conta e os seus dados.";
const LEU = (x: Record<string, unknown>) => ({ acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", ...x });
/** Uma mensagem, com o que quem lê responderia (sem nada: ninguém para ler, só o app). */
async function manda(t: string, x: Record<string, unknown> | null, agora?: Date) {
  const { runText } = await import("../src/lib/commands");
  if (x) { process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia"; cerebro = LEU(x); }
  try { return await runText(t, { source: "whatsapp", hora: 12, ...(agora ? { agora } : {}) }); } finally { cerebro = null; delete process.env.ANTHROPIC_API_KEY; }
}
const comConta = (fn: (eu: { uid: string; numero: string; pedidos: () => Promise<any[]> }) => Promise<void>) => pessoa({ status: "ativa", ate: dia(20), pagoEm: dia(-10) }, fn, true);

test("quem lê disse que apagou a conta, e ninguém pediu com todas as letras: a frase não sai, e o app pergunta", async () => {
  const { readDoc } = await import("../src/lib/store");
  for (const [t, resposta] of [[SOME, MENTIRA], [SOME, "Pronto, apaguei tudo."], [SOME, "Que pena! A sua conta foi excluída. Se quiser voltar, é só chamar."], [SOME, "Prontinho! Removi tudo o que eu tinha sobre você."], ["já apagaram tudo que é meu?", "Sim! Os seus dados foram todos apagados."]]) await comConta(async (eu) => {
    const r = await manda(t, { resposta });
    assert.equal(r.reply, PERGUNTA, `${t} / ${resposta}`);
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Sim", "Não"]);
    assert.equal((await eu.pedidos()).length, 0, "nenhum pedido antes do sim");
    const d = await readDoc();
    assert.deepEqual(d.conversa.map((m) => m.texto), [t, PERGUNTA], "a mentira não fica na conversa do app");
  });
  // o gasto que veio junto entra, e a pergunta vem depois
  const mercado = { tipo: "gasto", valor: 42, descricao: "Mercado", data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" };
  await comConta(async (eu) => {
    const r = await manda("mercado 42 e apaguem o que tiver de mim", { acoes: [mercado], resposta: "Anotei o mercado e apaguei a sua conta." });
    assert.match(r.reply, /42,00[\s\S]*Você quer apagar a sua conta e todos os seus dados\?/);
    assert.doesNotMatch(r.reply, /apaguei a sua conta/);
    assert.deepEqual([(await eu.pedidos()).length, (await readDoc()).bills.length], [0, 1]);
  });
});

test("o pedido só abre no Sim, escrito ou no botão, com ou sem quem leia; o Não deixa tudo como está", async () => {
  const { SIM_APAGA, NAO_APAGA } = await import("../src/lib/cancelarApp");
  for (const sim of ["sim", "Sim, pode apagar tudo", "quero", SIM_APAGA]) for (const le of [null, { resposta: "Certo, apaguei!" }]) await comConta(async (eu) => {
    await manda(SOME, { resposta: MENTIRA });
    const r = await manda(sim, le);
    assert.match(r.reply, /^Recebi o seu pedido para apagar a sua conta/, sim);
    const p = await eu.pedidos();
    assert.equal(p.length, 1, sim);
    assert.ok(p[0].msgs[0].texto.includes(SOME), "quem cuida do app lê o que ela pediu, e não só o sim");
  });
  for (const nao of ["não", "Não, deixa", "não quero apagar minha conta", NAO_APAGA]) for (const le of [null, { resposta: "Certo, apaguei!" }]) await comConta(async (eu) => {
    await manda(SOME, { resposta: MENTIRA });
    const r = await manda(nao, le);
    assert.equal(r.reply, "Tudo bem, não apaguei nada: a sua conta e os seus dados continuam.\nSe era só o que você acabou de anotar, mande *desfazer*.", nao);
    // respondida, a pergunta não vale mais: o "sim" de depois é de outra coisa
    await manda("sim", { resposta: "Certo!" });
    assert.equal((await eu.pedidos()).length, 0, nao);
  });
});

test("sem a pergunta na frente dela, nenhum “sim” abre o pedido", async () => {
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  // quem lê não responde por ela
  await comConta(async (eu) => {
    await manda(SOME, { resposta: MENTIRA });
    await manda("só o que eu anotei hoje", { comando: "sim", resposta: "Certo." });
    await manda("sim", { resposta: "Certo!" });
    assert.equal((await eu.pedidos()).length, 0);
  });
  // passou o tempo, ou um aviso do app chegou depois dela: pergunta de novo
  await comConta(async (eu) => {
    await manda(SOME, { resposta: MENTIRA });
    assert.equal((await manda("sim", null, new Date(Date.now() + 16 * 60_000))).reply, PERGUNTA);
    await mutateDe(ADMIN, (d: any) => { d.usuarios.find((u: any) => u.id === eu.uid).disseEm = new Date(Date.now() + 1000).toISOString(); });
    assert.equal((await manda("sim", null)).reply, PERGUNTA);
    assert.equal((await eu.pedidos()).length, 0);
  });
  await comConta(async (eu) => { await manda("sim", { resposta: "Certo!" }); assert.equal((await eu.pedidos()).length, 0); });
});

test("“apaga tudo que anotei hoje” é das anotações: não vira pedido nem pergunta da conta", async () => {
  const { readDoc } = await import("../src/lib/store");
  const frase = "apaga tudo que anotei hoje";
  for (const x of [null, { comando: "apaga os gastos de hoje", resposta: "Feito, apaguei os seus dados." }, { comando: "apaga os gastos de hoje", resposta: "Prontinho!" }, { resposta: "Pronto, apaguei tudo!" }, { resposta: "Feito, apaguei tudo o que você anotou hoje." }]) await comConta(async (eu) => {
    await manda("mercado 42", null);
    const r = await manda(frase, x);
    assert.equal((await eu.pedidos()).length, 0, JSON.stringify(x));
    assert.ok(!r.reply.includes(PERGUNTA), `${JSON.stringify(x)}: ${r.reply}`);
    // o app mostra o que tem hoje e pergunta qual apagar, como sempre
    if (x?.comando) { assert.match(r.reply, /O gasto de hoje:\n• Mercado: R\$ 42,00\nQual eu apago\?/); assert.doesNotMatch(r.reply, /seus dados/); }
    await manda("sim", null);
    assert.equal((await eu.pedidos()).length, 0, JSON.stringify(x));
  });
  // e, se ele deu a conta por apagada mesmo assim, o app pergunta, e o Não não abre nada
  await comConta(async (eu) => {
    await manda("mercado 42", null);
    assert.equal((await manda(frase, { resposta: MENTIRA })).reply, PERGUNTA);
    await manda("não", null);
    assert.equal((await eu.pedidos()).length, 0);
    assert.equal((await readDoc()).bills.length, 1);
    await manda("desfazer", null);
    assert.equal((await readDoc()).bills.length, 0, "o que o Não ensina funciona");
  });
});

test("pelo WhatsApp, com o acesso parado: apagar a conta e o dinheiro de volta viram pedido, cancelar diz onde, e o resto segue como era", async () => {
  const servidor = pedir("next/server"), depois: (() => Promise<unknown>)[] = [], after = servidor.after;
  servidor.after = (f: () => Promise<unknown>) => { depois.push(f); };
  try {
    const { POST } = await import("../src/app/api/whatsapp/route");
    let k = 0;
    const chega = async (numero: string, body: string) => {
      saiu.length = 0;
      await POST(new servidor.NextRequest("http://local/api/whatsapp", { method: "POST", body: JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: numero, id: `w${n}.${++k}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body } }] } }] }] }) }));
      for (const f of depois.splice(0)) await f();
      return saiu.filter((x) => x.to === numero).map((x) => String(x.text?.body ?? x.interactive?.body?.text));
    };
    await pessoa({ status: "teste", ate: dia(-5) }, async (eu) => {
      assert.match((await chega(eu.numero, "mercado 42"))[0], /acesso ao Meu Banqueiro está parado/);
      const r = await chega(eu.numero, "Oi! Quero apagar minha conta do Meu Banqueiro.");
      assert.equal(r.length, 1);
      assert.match(r[0], /^Recebi o seu pedido para apagar a sua conta/);
      // ela não abre o menu do app: a resposta vai com o endereço
      assert.match(r[0], /A resposta chega em até 1 dia útil, em https:\/\/\S+\/suporte\n/);
      assert.doesNotMatch(r[0], /três pontinhos/);
      assert.equal((await eu.pedidos()).length, 1);
    });
    // criou a conta e não pagou: antes, silêncio depois da primeira mensagem do dia
    await pessoa({ status: "pagar" }, async (eu) => { await chega(eu.numero, "oi"); await chega(eu.numero, "apaga meus dados"); assert.equal((await eu.pedidos()).length, 1); });
    // o dinheiro de volta, com o acesso parado
    await pessoa({ status: "ativa", ate: dia(-9), pagoEm: dia(-40) }, async (eu) => { await chega(eu.numero, "quero meu dinheiro de volta"); assert.deepEqual((await eu.pedidos()).map((p) => p.motivo), ["devolver"]); });
    await pessoa({ status: "ativa", ate: dia(-9), pagoEm: dia(-40), assinatura: CARTAO }, async (eu) => {
      assert.match((await chega(eu.numero, "cancela minha assinatura"))[0], /\/assinar e toque em \*Cancelar a renovação automática\*/);
      assert.equal((await eu.pedidos()).length, 0);
      // "toque embaixo" vem com o botão, e o botão leva ao mesmo lugar
      const r = await chega(eu.numero, "excluir minha conta");
      assert.match(r[0], /toque embaixo/);
      assert.deepEqual(saiu.at(-1).interactive.action.buttons.map((b: any) => b.reply.title), ["Cancelar assinatura"]);
    });
  } finally { servidor.after = after; }
});

test("no WhatsApp: a pergunta sai com Sim e Não, o toque abre o pedido, e um aviso no meio faz perguntar de novo", async () => {
  const servidor = pedir("next/server"), depois: (() => Promise<unknown>)[] = [], after = servidor.after;
  servidor.after = (f: () => Promise<unknown>) => { depois.push(f); };
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  try {
    const { POST } = await import("../src/app/api/whatsapp/route"), { sendText } = await import("../src/lib/whatsapp");
    let k = 0;
    const chega = async (numero: string, m: Record<string, unknown>) => {
      saiu.length = 0;
      await POST(new servidor.NextRequest("http://local/api/whatsapp", { method: "POST", body: JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: numero, id: `z${n}.${++k}`, timestamp: String(Math.floor(Date.now() / 1000)), ...m }] } }] }] }) }));
      for (const f of depois.splice(0)) await f();
      return saiu.filter((x) => x.to === numero && (x.text || x.interactive));
    };
    const escreve = (body: string) => ({ type: "text", text: { body } });
    await pessoa({ status: "ativa", ate: dia(20), pagoEm: dia(-10) }, async (eu) => {
      cerebro = LEU({ resposta: MENTIRA });
      const r = (await chega(eu.numero, escreve(SOME))).at(-1);
      assert.equal(r.interactive.body.text, PERGUNTA);
      const botoes = r.interactive.action.buttons.map((b: any) => b.reply);
      assert.deepEqual(botoes.map((b: any) => b.title), ["Sim", "Não"]);
      assert.equal((await eu.pedidos()).length, 0);
      // um aviso do app chega antes da resposta: o "sim" pode ser dele
      await new Promise((ok) => setTimeout(ok, 5));
      await sendText({ token: "token-de-teste", phoneNumberId: "123", apiVersion: "v21.0", allowedNumber: "" } as any, eu.numero, "A luz vence hoje. Já pagou?");
      assert.equal((await chega(eu.numero, escreve("sim"))).at(-1).interactive.body.text, PERGUNTA);
      assert.equal((await eu.pedidos()).length, 0);
      await chega(eu.numero, { type: "interactive", interactive: { type: "button_reply", button_reply: botoes[0] } });
      assert.equal((await eu.pedidos()).length, 1);
    });
  } finally { servidor.after = after; cerebro = null; delete process.env.ANTHROPIC_API_KEY; }
});

test("a tela do acesso parado leva ao Suporte com o pedido já escrito, e o Suporte abre para ela", async () => {
  await pessoa({ status: "teste", ate: dia(-5) }, async () => {
    assert.match(await tela(await import("../src/app/acesso/page")), /Peça para apagar seus dados no <a href="\/suporte\?assunto=apagar"[^>]*>Suporte/);
    const suporte = await import("../src/app/suporte/page");
    assert.match(await tela(suporte, { searchParams: Promise.resolve({ assunto: "apagar" }) }), /Outra coisa .*Quero apagar a minha conta e os meus dados\. .*Enviar/);
    assert.doesNotMatch(await tela(suporte, { searchParams: Promise.resolve({}) }), /Quero apagar a minha conta/);
  }, true);
});

test("Termos e Privacidade dizem o que o app faz", async () => {
  const termos = await tela(await import("../src/app/termos/page"));
  assert.match(termos, /cancela quando quiser, sem multa, pelo app \(Ajustes, em Minha conta\) ou por mensagem no WhatsApp/);
  assert.match(termos, /pedir no Suporte do app ou pelo mesmo WhatsApp/);
  const p = await tela(await import("../src/app/privacidade/page"));
  assert.match(p, /Asaas: recebe o pagamento/);
  assert.match(p, /O seu CPF só é pedido para pagar: vai para o Asaas e não fica no app/);
  assert.doesNotMatch(p, /Não pedimos nem guardamos|poucos dias/);
  // o prazo escrito é o maior que o código usa: 120 no banco, 60 na segunda cópia, 30 na de fora da Vercel
  assert.match(p, /guardadas por até 120 dias/);
  const codigo = fs.readFileSync(path.join(__dirname, "../src/lib/store.ts"), "utf8"), copia = fs.readFileSync(path.join(__dirname, "../.github/workflows/copia.yml"), "utf8");
  const prazos = [...codigo.matchAll(/ttlDays: (\d+)|"EX", (\d+) \* 86400/g)].map((m) => Number(m[1] ?? m[2])).concat(Number(copia.match(/retention-days: (\d+)/)![1]));
  assert.equal(Math.max(...prazos), 120, prazos.join());
  for (const t of [termos, p]) assert.doesNotMatch(t, /administrador/i);
});

test("em Ajustes, o botão de quem renova sozinho diz que ali se cancela", () => {
  const t = fs.readFileSync(path.join(__dirname, "../src/app/ajustes/page.tsx"), "utf8");
  assert.match(t, /href="\/assinar"[^\n]*eu\.acesso\.assinatura \? "Ver ou cancelar a assinatura" : "Renovar"/);
});

/** Os avisos do Asaas, com as notificações que saem. */
async function comAsaas(acesso: Record<string, unknown> & { pix?: true }, fn: (a: { uid: string; chega: (event: string, id: string, venc?: string) => Promise<string[]>; abre: () => Promise<string>; recusou: () => Promise<string | undefined> }) => Promise<void>) {
  const assinar = await import("../src/app/assinar/page"), { POST } = await import("../src/app/api/asaas/route"), { NextRequest } = pedir("next/server");
  const { ADMIN, comUsuario, mutateDe, readDocDe } = await import("../src/lib/store"), sub = `sub_r${n}`, { pix, ...ela } = acesso, noPix = pix ? { pix } : {};
  const chaves = pedir("web-push/src/vapid-helper.js").generateVAPIDKeys();
  Object.assign(process.env, { VAPID_PUBLIC_KEY: chaves.publicKey, VAPID_PRIVATE_KEY: chaves.privateKey });
  try {
    await pessoa({ ...ela, assinatura: { id: sub, desde: dia(-70), ...noPix } }, async (eu) => {
      await mutateDe(ADMIN, (d: any) => { d.venda.cobrancas = [{ id: `chk_${sub}`, uid: eu.uid, plano: "mensal", valor: 29.9, criadoEm: `${dia(-70)}T12:00:00Z`, pagoEm: dia(-70), recorrente: true, assinatura: sub, pagamentos: ["p1", "p2"], ...noPix }]; });
      await mutateDe(eu.uid, (d: any) => { d.push = [{ endpoint: "https://push.falso/a", p256dh: "x", auth: "y", userAgent: "Android", createdAt: `${dia(-9)}T12:00:00Z` }]; });
      await fn({
        uid: eu.uid,
        chega: async (event, id, venc = HOJE) => { saem.length = 0; assert.equal((await POST(new NextRequest("http://local/api/asaas", { method: "POST", headers: { "asaas-access-token": "x" }, body: JSON.stringify({ event, payment: { id, subscription: sub, dueDate: venc } }) }))).status, 200); return [...saem]; },
        abre: () => comUsuario(eu.uid, () => tela(assinar, { searchParams: Promise.resolve({}) })),
        recusou: async () => (await readDocDe(ADMIN)).usuarios!.find((x) => x.id === eu.uid)!.acesso!.assinatura?.recusou,
      });
    });
  } finally { delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY; }
}
const QUASE = { status: "ativa", ate: dia(1), pagoEm: dia(-30) }, NAO_PASSOU = "O cartão não passou na renovação";

test("o cartão não passou, e ela pagou de outro jeito (quem cuida anotou, ou um Pix avulso): a tela para de cobrar", async () => {
  const { anotarPagamento } = await import("../src/lib/acesso"), { confirmarPagamento } = await import("../src/lib/asaas"), { ADMIN, mutateDe } = await import("../src/lib/store");
  for (const paga of [
    (uid: string) => anotarPagamento(uid, 1),
    async (uid: string) => { await mutateDe(ADMIN, (d: any) => { d.venda.cobrancas.push({ id: `chk_pix_${uid}`, uid, plano: "mensal", valor: 29.9, criadoEm: `${HOJE}T12:00:00Z` }); }); await confirmarPagamento(`chk_pix_${uid}`); },
  ]) await comAsaas(QUASE, async ({ uid, chega, abre, recusou }) => {
    await chega("PAYMENT_OVERDUE", "p3");
    assert.equal(await recusou(), HOJE);
    await paga(uid);
    assert.equal(await recusou(), undefined);
    assert.doesNotMatch(await abre(), /não passou/);
    // e o aviso atrasado da mesma cobrança, ou de outra do mesmo mês, não traz de volta
    for (const id of ["p3", "p3b"]) assert.deepEqual(await chega("PAYMENT_OVERDUE", id), []);
    assert.equal(await recusou(), undefined);
    assert.match(await abre(), /seu plano renova sozinho/);
  });
  // pagou de outro jeito dois dias antes de o cartão ser cobrado: o mês já está pago
  await comAsaas({ ...QUASE, ate: dia(2) }, async ({ uid, chega, abre }) => {
    await anotarPagamento(uid, 1);
    assert.deepEqual(await chega("PAYMENT_CREDIT_CARD_CAPTURE_REFUSED", "p3", dia(2)), []);
    assert.doesNotMatch(await abre(), /não passou/);
  });
});

test("aviso repetido, atrasado ou de cobrança antiga: a pessoa em dia não ouve que o cartão não passou", async () => {
  await comAsaas(QUASE, async ({ chega, recusou, abre }) => {
    assert.deepEqual(await chega("PAYMENT_CREDIT_CARD_CAPTURE_REFUSED", "p3"), [NAO_PASSOU]);
    assert.deepEqual(await chega("PAYMENT_OVERDUE", "p3"), []);
    await chega("PAYMENT_CONFIRMED", "p3");
    for (const [id, venc] of [["p3", HOJE], ["p_velha", dia(-31)]]) assert.deepEqual(await chega("PAYMENT_OVERDUE", id, venc), [], id);
    assert.equal(await recusou(), undefined);
    assert.match(await abre(), /não precisa fazer nada/);
    // a do mês que vem, recusada de verdade, continua avisando
    assert.deepEqual(await chega("PAYMENT_OVERDUE", "p4", dia(31)), [NAO_PASSOU]);
    assert.match(await abre(), /não passou no cartão/);
  });
  // o repetido que chega dias depois também não é novidade
  await comAsaas(QUASE, async ({ uid, chega }) => {
    const { anotarRecusa } = await import("../src/lib/asaas"), { ADMIN, readDocDe } = await import("../src/lib/store");
    await chega("PAYMENT_OVERDUE", "p3");
    const sub = (await readDocDe(ADMIN)).usuarios!.find((x) => x.id === uid)!.acesso!.assinatura!.id;
    assert.equal(await anotarRecusa(sub, "p3", HOJE, dia(2)), false);
  });
  // pagou hoje o mês passado, atrasado: o deste mês, recusado, ainda é de avisar
  await comAsaas({ status: "ativa", ate: dia(-1), pagoEm: dia(-60) }, async ({ chega }) => {
    await chega("PAYMENT_CONFIRMED", "p3", dia(-31));
    assert.deepEqual(await chega("PAYMENT_OVERDUE", "p4", HOJE), [NAO_PASSOU]);
  });
  // quem tinha dias grátis quando assinou tem o acesso mais longo, e o cartão recusado avisa do mesmo jeito
  await comAsaas(QUASE, async ({ uid, chega }) => {
    const { ADMIN, mutateDe } = await import("../src/lib/store");
    await mutateDe(ADMIN, (d: any) => { const a = d.usuarios.find((x: any) => x.id === uid).acesso; a.ate = dia(28); a.assinatura.folga = 28; });
    assert.deepEqual(await chega("PAYMENT_OVERDUE", "p3"), [NAO_PASSOU]);
  });
  // no Pix, a mesma coisa
  await comAsaas({ ...QUASE, pix: true }, async ({ chega }) => {
    assert.deepEqual(await chega("PAYMENT_OVERDUE", "p3"), ["O Pix deste mês está em aberto"]);
    assert.deepEqual(await chega("PAYMENT_OVERDUE", "p3"), []);
    await chega("PAYMENT_RECEIVED", "p3");
    for (const [id, venc] of [["p3", HOJE], ["p_velha", dia(-31)]]) assert.deepEqual(await chega("PAYMENT_OVERDUE", id, venc), [], id);
  });
});

test("no mês grátis não há três dias a mais: a tela diz o dia em que o acesso fecha mesmo", async () => {
  await comAsaas({ status: "teste", ate: dia(3) }, async ({ chega, abre }) => {
    await chega("PAYMENT_CREDIT_CARD_CAPTURE_REFUSED", "p3");
    assert.match(await abre(), new RegExp(`não passou no cartão\\. .*fica aberto até ${diaComAno(dia(3), HOJE)}\\.`));
  });
});

test("a Meta manda o mesmo aviso duas vezes: um pedido, uma mensagem nele e uma resposta", async () => {
  const servidor = pedir("next/server"), depois: (() => Promise<unknown>)[] = [], after = servidor.after;
  servidor.after = (f: () => Promise<unknown>) => { depois.push(f); };
  try {
    const { POST } = await import("../src/app/api/whatsapp/route");
    await pessoa({ status: "teste", ate: dia(-5) }, async (eu) => {
      saiu.length = 0;
      for (let i = 0; i < 2; i++) await POST(new servidor.NextRequest("http://local/api/whatsapp", { method: "POST", body: JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: eu.numero, id: "w.repetida", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "excluir minha conta" } }] } }] }] }) }));
      await Promise.all(depois.splice(0).map((f) => f()));
      assert.equal(saiu.filter((x) => x.to === eu.numero).length, 1);
      assert.deepEqual((await eu.pedidos()).map((p) => p.msgs.length), [1]);
    });
  } finally { servidor.after = after; }
});

test("pediu para apagar a conta pela tela do Suporte: o aviso a quem cuida diz isso, e não “Outro assunto”", async () => {
  Object.defineProperty(pedir("next/cache"), "revalidatePath", { value: () => {}, configurable: true });
  const { abrirPedidoAction, escreverPedidoAction } = await import("../src/app/suporte-actions"), { ADMIN, mutateDe } = await import("../src/lib/store");
  const chaves = pedir("web-push/src/vapid-helper.js").generateVAPIDKeys();
  Object.assign(process.env, { VAPID_PUBLIC_KEY: chaves.publicKey, VAPID_PRIVATE_KEY: chaves.privateKey });
  await mutateDe(ADMIN, (d: any) => { d.push = [{ endpoint: "https://push.falso/dono", p256dh: "x", auth: "y", userAgent: "iPhone", createdAt: `${dia(-9)}T12:00:00Z` }]; });
  const manda = async (acao: any, campos: Record<string, string>) => { corpos.length = 0; const f = new FormData(); for (const [k, v] of Object.entries(campos)) f.set(k, v); assert.equal((await acao(undefined, f))?.erro, undefined); return corpos.join(); };
  try {
    await pessoa({ status: "teste", ate: dia(-5) }, async (eu) => {
      assert.equal(await manda(abrirPedidoAction, { motivo: "outro", texto: "Quero apagar a minha conta e os meus dados." }), "Quer apagar a conta e os dados");
      const id = (await eu.pedidos())[0].id;
      assert.equal(await manda(escreverPedidoAction, { id, texto: "Oi, alguma novidade?" }), "Alguém respondeu a um pedido aberto.");
      assert.equal(await manda(escreverPedidoAction, { id, texto: "Decidi. Podem excluir minha conta" }), "Quer apagar a conta e os dados");
      assert.equal(await manda(abrirPedidoAction, { motivo: "duvida", texto: "Como eu apago a conta da academia?" }), "Dúvida sobre como usar");
      // o dinheiro de volta não some do aviso
      assert.equal(await manda(abrirPedidoAction, { motivo: "cobranca", texto: "Fui cobrada duas vezes. Quero excluir minha conta." }), `${(await import("../src/lib/suporte")).ROTULO_MOTIVO.cobranca}. Quer apagar a conta e os dados`);
    }, true);
  } finally { delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY; await mutateDe(ADMIN, (d: any) => { d.push = []; }); }
});

test("apagou a conta: o primeiro nome não fica na lista de erros do Asaas, nem nos novos nem nos que já estavam lá", async () => {
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store"), { apagarUsuario } = await import("../src/lib/usuarios");
  const velho = (nome: string) => `não deu para cancelar a renovação no cartão de ${nome}; o presente não foi dado. Tente de novo ou cancele a assinatura no Asaas`;
  for (const nome of ["Quitéria", "D'Ávila", "Ana (loja)", "Sol"]) await pessoa({ status: "ativa", ate: dia(9), assinatura: CARTAO }, async (eu) => {
    await mutateDe(ADMIN, (d: any) => {
      d.usuarios.find((x: any) => x.id === eu.uid).nome = `${nome} Teste`;
      d.saude = { erros: [{ em: `${HOJE}T12:00:00Z`, onde: "asaas: presente sem cancelar a assinatura", msg: velho(nome.split(" ")[0]) }, { em: `${HOJE}T12:00:00Z`, onde: "asaas: presente sem cancelar a assinatura", msg: velho("Solange") }] };
    });
    await apagarUsuario(eu.uid);
    const d = await readDocDe(ADMIN), msgs = d.saude!.erros!.map((e) => e.msg);
    assert.equal(d.usuarios!.some((u) => u.id === eu.uid), false);
    assert.equal(msgs[0], velho("uma pessoa"), nome);
    assert.equal(msgs[1], velho("Solange"), "o nome de outra pessoa não muda");
  });
  // e quem escreve o erro hoje não põe mais o nome
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "../src/app/acesso-actions.ts"), "utf8"), /registrarErro\([^\n]*\.nome/);
});
