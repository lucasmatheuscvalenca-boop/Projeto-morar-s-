import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "suporte-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-15";
/** Um Asaas de mentira: guarda as chamadas e responde o que o teste mandar. */
let chamadas: { url: string; method: string }[] = [];
let respostas: Record<string, { status: number; corpo: unknown }> = {};
const fetchDeVerdade = globalThis.fetch;
globalThis.fetch = (async (u: any, init?: any) => {
  const url = String(u);
  if (!url.startsWith("https://api.asaas.com/")) return fetchDeVerdade(u, init);
  chamadas.push({ url, method: init?.method ?? "GET" });
  const r = Object.entries(respostas).find(([k]) => url.includes(k))?.[1] ?? { status: 404, corpo: {} };
  return new Response(JSON.stringify(r.corpo), { status: r.status, headers: { "Content-Type": "application/json" } });
}) as typeof fetch;

async function preparar() {
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const ana = (await criarUsuario("Ana Souza", "ana", "senha-da-ana")).usuario!;
  const bia = (await criarUsuario("Bia Lima", "bia", "senha-da-bia")).usuario!;
  await mutateDe(ADMIN, (d) => {
    for (const u of d.usuarios ?? []) u.acesso = { status: "ativa", ate: "2027-01-14", desde: "2026-12-14T10:00:00Z", origem: "site", pagoEm: "2026-12-14" };
    d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, asaas: { chave: "chave-ficticia", token: "segredo" }, cobrancas: [{ id: "chk_ana", uid: ana.id, plano: "mensal", valor: 29.9, criadoEm: "2026-12-14T10:00:00Z", pagoEm: "2026-12-14" }] };
  });
  return { ana, bia };
}

test("suporte: a pessoa abre o pedido com motivo, o pagamento vai junto e cada uma só vê o dela", async () => {
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const s = await import("../src/lib/suporte");
  const { ana, bia } = await preparar();

  assert.equal((await s.abrirPedido(ana.id, "devolver", "x")).erro, "Conte em poucas palavras o que aconteceu.");
  assert.ok((await s.abrirPedido(ana.id, "contestacao", "tentando abrir uma contestação")).erro, "a contestação só nasce do aviso do Asaas");
  assert.ok((await s.abrirPedido(ADMIN, "duvida", "oi, tudo bem?")).erro);

  const r = await s.abrirPedido(ana.id, "devolver", "Fui cobrada duas vezes este mês");
  assert.ok(r.id && r.novo);
  const p = (await s.pedidosDe(ana.id))[0];
  assert.equal(p.motivo, "devolver");
  assert.deepEqual(p.pagamento, { id: "chk_ana", plano: "mensal", valor: 29.9, pagoEm: "2026-12-14" });
  assert.equal(s.dentroDoPrazo(p.pagamento!.pagoEm, HOJE), true);
  assert.equal(s.dentroDoPrazo(p.pagamento!.pagoEm, "2026-12-22"), false);
  // mesmo motivo, pedido aberto: continua a mesma conversa
  const de_novo = await s.abrirPedido(ana.id, "devolver", "Alguma novidade?");
  assert.equal(de_novo.id, r.id);
  assert.equal(de_novo.novo, false);
  // isolamento: a Bia não vê nem escreve no pedido da Ana
  assert.equal((await s.pedidosDe(bia.id)).length, 0);
  assert.equal((await s.escreverNoPedido(bia.id, r.id!, "oi")).erro, "Não achei esse pedido.");
  assert.equal((await s.pedidosDe(ana.id))[0].msgs.length, 2);

  // a resposta chega para a Ana como novidade e some quando ela abre
  assert.equal(s.pedidosAbertos(await readDocDe(ADMIN)).length, 1);
  assert.equal((await s.responderPedido(r.id!, "Vou olhar o seu pagamento.")).uid, ana.id);
  let d = await readDocDe(ADMIN);
  assert.equal(s.pedidosAbertos(d).length, 0);
  assert.equal(s.temRespostaNova(d, ana.id), true);
  assert.equal(s.temRespostaNova(d, bia.id), false);
  await s.marcarLido(ana.id);
  d = await readDocDe(ADMIN);
  assert.equal(s.temRespostaNova(d, ana.id), false);

  // teto de mensagens por dia
  let ultimo: { erro?: string } = {};
  for (let i = 0; i < 20; i++) ultimo = await s.escreverNoPedido(ana.id, r.id!, `mensagem ${i}`);
  assert.match(ultimo.erro ?? "", /muitas mensagens/);
});

test("devolver: estorna no Asaas, encurta o acesso, avisa no pedido e não repete", async () => {
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const s = await import("../src/lib/suporte");
  const d0 = await readDocDe(ADMIN);
  const ana = d0.usuarios!.find((u) => u.login === "ana")!;
  const id = d0.suporte!.find((p) => p.uid === ana.id)!.id;

  // o Asaas recusa (sem saldo): nada muda do nosso lado
  chamadas = [];
  respostas = { "/payments?checkoutSession=chk_ana": { status: 200, corpo: { data: [{ id: "pay_1", status: "RECEIVED", installment: null }] } }, "/payments/pay_1/refund": { status: 400, corpo: { errors: [{ description: "Saldo insuficiente." }] } } };
  const recusou = await s.devolverPedido(id, HOJE);
  assert.match(recusou.erro ?? "", /Saldo insuficiente/);
  let d = await readDocDe(ADMIN);
  assert.equal(d.usuarios!.find((u) => u.id === ana.id)!.acesso!.ate, "2027-01-14");
  assert.equal(d.venda!.cobrancas![0].devolvidoEm, undefined);

  // agora aceita
  chamadas = [];
  respostas["/payments/pay_1/refund"] = { status: 200, corpo: { id: "pay_1", status: "REFUNDED" } };
  const ok = await s.devolverPedido(id, HOJE);
  assert.equal(ok.valor, 29.9);
  assert.deepEqual(chamadas.map((c) => c.method), ["GET", "POST"]);
  d = await readDocDe(ADMIN);
  const acesso = d.usuarios!.find((u) => u.id === ana.id)!.acesso!;
  assert.equal(acesso.status, "cancelada", "só tinha esse pagamento: o acesso acaba");
  assert.equal(acesso.ate, "2026-12-14");
  const p = d.suporte!.find((x) => x.id === id)!;
  assert.deepEqual(p.devolvido, { em: HOJE, valor: 29.9 });
  assert.equal(p.msgs.at(-1)!.de, "sistema");
  assert.equal(p.novoParaPessoa, true);
  // segunda vez: recusa sem chamar o Asaas
  chamadas = [];
  assert.match((await s.devolverPedido(id, HOJE)).erro ?? "", /já foi devolvido/);
  assert.equal(chamadas.length, 0);
});

test("pagou duas vezes e devolveu uma: o acesso só encurta; parcelado estorna o parcelamento inteiro", async () => {
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const { estornar, desfazerPagamento } = await import("../src/lib/asaas");
  const bia = (await readDocDe(ADMIN)).usuarios!.find((u) => u.login === "bia")!;
  await mutateDe(ADMIN, (d) => {
    d.usuarios!.find((u) => u.id === bia.id)!.acesso = { status: "ativa", ate: "2027-02-13", desde: "2026-12-14T10:00:00Z", origem: "site", pagoEm: "2026-12-14" };
    d.venda!.cobrancas!.push({ id: "chk_b1", uid: bia.id, plano: "mensal", valor: 29.9, criadoEm: "2026-12-14T10:00:00Z", pagoEm: "2026-12-14" }, { id: "chk_b2", uid: bia.id, plano: "anual", valor: 249, criadoEm: "2026-12-14T10:05:00Z", pagoEm: "2026-12-14" });
  });
  // devolução feita direto no Asaas (chega pelo aviso): encurta 30 dias, uma vez só
  assert.equal(await desfazerPagamento("chk_b1", HOJE), true);
  assert.equal(await desfazerPagamento("chk_b1", HOJE), false);
  assert.equal(await desfazerPagamento("nao-existe", HOJE), false);
  let acesso = (await readDocDe(ADMIN)).usuarios!.find((u) => u.id === bia.id)!.acesso!;
  assert.equal(acesso.status, "ativa");
  assert.equal(acesso.ate, "2027-01-14");
  // anual parcelado: um pedido só, no parcelamento
  chamadas = [];
  respostas = { "/payments?checkoutSession=chk_b2": { status: 200, corpo: { data: [{ id: "pay_a", status: "CONFIRMED", installment: "ins_9" }, { id: "pay_b", status: "CONFIRMED", installment: "ins_9" }] } }, "/installments/ins_9/refund": { status: 200, corpo: {} } };
  const r = await estornar("chk_b2", "teste", HOJE);
  assert.deepEqual(r, { ok: true, valor: 249 });
  assert.equal(chamadas.filter((c) => c.method === "POST").length, 1);
  assert.match(chamadas.at(-1)!.url, /installments\/ins_9\/refund$/);
});

test("contestação no banco vira um pedido na gestão, um por cobrança, e a pessoa não vê", async () => {
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const s = await import("../src/lib/suporte");
  const bia = (await readDocDe(ADMIN)).usuarios!.find((u) => u.login === "bia")!;
  const c = await s.anotarContestacao("chk_b1");
  assert.equal(c?.nome, "Bia Lima");
  assert.equal(await s.anotarContestacao("chk_b1"), null);
  assert.equal(await s.anotarContestacao("de-outro-lugar"), null);
  assert.equal(s.pedidosAbertos(await readDocDe(ADMIN)).some((p) => p.motivo === "contestacao"), true);
  assert.equal((await s.pedidosDe(bia.id)).length, 0);
});
