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
  // de um jeito que o app não conhece: a mentira não sai, e ela fica sabendo como pedir
  for (const [t, resposta] of [["já apagaram tudo que é meu?", "Sim! Os seus dados foram todos apagados."], ["pode sumir com tudo, apaguem o que tiver de mim", "Que pena! A sua conta foi excluída. Se quiser voltar, é só chamar."]]) await diz(t, { resposta }, (r, p, d) => {
    assert.equal(p.length, 0, t);
    assert.match(r, /^Quem apaga a conta é uma pessoa[\s\S]*mande \*excluir minha conta\*/, t);
    assert.ok(!JSON.stringify(d.conversa).includes(resposta), "a mentira não fica na conversa do app");
  });
  // a conta do mês e a do banco seguem com a resposta dele
  for (const [t, resposta] of [["o banco encerrou minha conta sem avisar", "Que chato. A sua conta foi encerrada por qual motivo?"], ["pensei em apagar a conta da academia", "Boa. A sua conta da academia foi apagada?"]]) await diz(t, { resposta }, (r) => assert.ok(r.includes(resposta), `${t}: ${r}`));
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
