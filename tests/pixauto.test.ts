// O mensal por Pix que renova sozinho (Pix Automático): o app cria a assinatura por Pix no Asaas, a pessoa paga o
// primeiro mês e só então passa a ser assinante; as cobranças seguintes renovam o acesso. Dados inventados, sem rede.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pixauto-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];

type Pedido = { metodo: string; url: string; caminho: string; corpo: Record<string, unknown> | null };
const pedidos: Pedido[] = [];
/** O Asaas de mentira. */
const banco = { subs: 0, pagos: new Map<string, { id: string; status: string; dueDate: string }[]>(), apagadas: [] as string[], recusaCpf: false };
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const u = new URL(String(url));
  if (u.origin !== "https://api.asaas.com") throw new Error("rede bloqueada no teste");
  const p = { metodo: init?.method ?? "GET", url: String(url), caminho: u.pathname.replace("/v3", ""), corpo: init?.body ? JSON.parse(String(init.body)) : null };
  pedidos.push(p);
  const j = (json: unknown, status = 200) => new Response(JSON.stringify(json), { status });
  if (p.caminho === "/webhooks") return j({ data: [{ id: "wh_1", url: "https://exemplo.test/api/asaas", enabled: true, events: ["CHECKOUT_PAID"] }] });
  if (p.caminho.startsWith("/webhooks/")) return j({ events: p.corpo!.events });
  if (p.caminho === "/customers") return banco.recusaCpf ? j({ errors: [{ code: "invalid_cpfCnpj", description: "CPF inválido" }] }, 400) : j({ id: "cus_ficticio_1" });
  if (p.caminho === "/subscriptions" && p.metodo === "POST") { const id = `sub_pix_${++banco.subs}`; banco.pagos.set(id, [{ id: `pay_${id}_1`, status: "PENDING", dueDate: HOJE }]); return j({ id, pixAutomaticAuthorizationMode: "OPTIONAL" }); }
  if (p.caminho.startsWith("/subscriptions/") && p.metodo === "DELETE") { banco.apagadas.push(p.caminho.split("/")[2]); return j({ deleted: true }); }
  if (p.caminho === "/payments") { const sub = u.searchParams.get("subscription")!; return j({ data: (banco.pagos.get(sub) ?? []).map((x) => ({ ...x, subscription: sub, invoiceUrl: `https://www.asaas.com/i/${x.id}` })) }); }
  return j({}, 500);
}) as never;

const HOJE = "2026-12-16";
const CPF = "529.982.247-25"; // número de exemplo, com os dígitos que conferem
let seq = 0;
async function libs() {
  const [u, a, s, p] = await Promise.all([import("../src/lib/usuarios"), import("../src/lib/acesso"), import("../src/lib/store"), import("../src/lib/asaas")]);
  return { ...u, ...a, ...s, ...p };
}
type L = Awaited<ReturnType<typeof libs>>;
const pessoa = async (L: L, id: string) => (await L.readDocDe(L.ADMIN)).usuarios!.find((x) => x.id === id)!;
const cobrancas = async (L: L, uid: string) => ((await L.readDocDe(L.ADMIN)).venda?.cobrancas ?? []).filter((c) => c.uid === uid);
async function nova(L: L, nome: string, comTeste = true) {
  const u = (await L.cadastrar({ nome, whatsapp: `1190002${String(1000 + ++seq)}`, senha: "senha-inventada-123", cupom: null }, HOJE)).usuario!;
  if (comTeste) await L.liberarComTeste(u.id, HOJE);
  return u.id;
}
async function ligar(L: L) {
  await L.guardarChaveAsaas("chave-inventada-para-o-teste-0003");
  assert.deepEqual(await L.ligarRenovacao(true, "https://exemplo.test", "pixAuto"), { ok: true });
}

describe("mensal por Pix que renova sozinho", () => {
  test("CPF: confere os dígitos", async () => {
    const L = await libs();
    assert.equal(L.cpfValido(CPF), "52998224725");
    assert.equal(L.cpfValido("529.982.247-26"), null);
    assert.equal(L.cpfValido("111.111.111-11"), null);
    assert.equal(L.cpfValido("123"), null);
  });

  test("desligado não abre; ligar marca os avisos e não mexe na chave do cartão", async () => {
    const L = await libs();
    await L.guardarChaveAsaas("chave-inventada-para-o-teste-0003");
    const uid = await nova(L, "Pessoa Desligada");
    assert.ok((await L.abrirPixAutomatico(uid, CPF)).erro);
    await ligar(L);
    const v = L.vendaDe(await L.readDocDe(L.ADMIN));
    assert.equal(v.asaas?.pixAuto, true);
    assert.equal(v.asaas?.recorrente, undefined);
    // guardar a chave de novo não desliga
    await L.guardarChaveAsaas(null);
    assert.equal(L.vendaDe(await L.readDocDe(L.ADMIN)).asaas?.pixAuto, true);
  });

  test("abre a assinatura por Pix: CPF só para o Asaas, link da primeira cobrança, e a pessoa ainda NÃO é assinante", async () => {
    const L = await libs();
    await ligar(L);
    const uid = await nova(L, "Ana Pix");
    assert.match((await L.abrirPixAutomatico(uid, "123")).erro!, /CPF/);
    pedidos.length = 0;
    const r = await L.abrirPixAutomatico(uid, CPF);
    assert.match(r.link!, /^https:\/\/www\.asaas\.com\/i\/pay_sub_pix_/);
    const cli = pedidos.find((p) => p.caminho === "/customers")!;
    assert.equal(cli.corpo!.cpfCnpj, "52998224725");
    assert.equal(cli.corpo!.notificationDisabled, true);
    const ass = pedidos.find((p) => p.caminho === "/subscriptions")!;
    assert.deepEqual({ b: ass.corpo!.billingType, c: ass.corpo!.cycle, v: ass.corpo!.value, r: ass.corpo!.externalReference }, { b: "PIX", c: "MONTHLY", v: L.vendaDe(await L.readDocDe(L.ADMIN)).preco, r: uid });
    // o CPF não fica guardado em lugar nenhum do app
    assert.ok(!fs.readFileSync(process.env.DATA_FILE!, "utf8").includes("52998224725"));
    const [c] = await cobrancas(L, uid);
    assert.equal(c.pix, true);
    assert.equal(c.pagoEm, undefined);
    assert.equal((await pessoa(L, uid)).acesso?.assinatura, undefined);
    // o aviso de "assinatura criada" chega antes do pagamento: continua sem ser assinante
    await L.anotarAssinatura({ id: c.assinatura!, externalReference: uid }, HOJE);
    assert.equal((await pessoa(L, uid)).acesso?.assinatura, undefined);
    // pedir de novo logo depois reaproveita a mesma página (não cria outra assinatura)
    const antes = banco.subs;
    assert.equal((await L.abrirPixAutomatico(uid, "")).link, r.link);
    assert.equal(banco.subs, antes);
  });

  test("primeiro Pix pago: vira assinante sem perder os dias grátis; o mesmo aviso duas vezes conta uma; o mês seguinte renova", async () => {
    const L = await libs();
    await ligar(L);
    const uid = await nova(L, "Bia Pix");
    const ateGratis = (await pessoa(L, uid)).acesso!.ate!;
    await L.abrirPixAutomatico(uid, CPF);
    const [c] = await cobrancas(L, uid);
    const sub = c.assinatura!;
    const p1 = await L.pagamentoDaAssinatura({ id: "pay_a1", subscription: sub, externalReference: uid, dueDate: HOJE }, HOJE);
    assert.equal(p1.tipo, "primeiro");
    assert.equal(p1.tipo === "primeiro" && p1.pix, true);
    const a = (await pessoa(L, uid)).acesso!;
    assert.equal(a.assinatura?.id, sub);
    assert.equal(a.assinatura?.pix, true);
    assert.ok(a.ate! > ateGratis, "o mês pago soma depois dos dias grátis");
    assert.equal((await L.pagamentoDaAssinatura({ id: "pay_a1", subscription: sub, dueDate: HOJE }, HOJE)).tipo, "repetido");
    const fim1 = (await pessoa(L, uid)).acesso!.ate!;
    // mês seguinte
    const venc = "2027-01-16";
    const p2 = await L.pagamentoDaAssinatura({ id: "pay_a2", subscription: sub, dueDate: venc }, venc);
    assert.equal(p2.tipo, "renovacao");
    assert.ok((await pessoa(L, uid)).acesso!.ate! > fim1);
    assert.match(L.resumoDoAcesso((await pessoa(L, uid)), venc), /renova por Pix/);
    // cancelar apaga a assinatura no Asaas e o acesso segue até o fim do pago
    const fim2 = (await pessoa(L, uid)).acesso!.ate!;
    assert.ok("ok" in (await L.cancelarRenovacao(uid)));
    assert.ok(banco.apagadas.includes(sub));
    const depois = (await pessoa(L, uid)).acesso!;
    assert.equal(depois.assinatura, undefined);
    assert.equal(depois.ate, fim2);
  });

  test("aviso perdido: a pessoa pagou o primeiro Pix e o app descobre ao conferir", async () => {
    const L = await libs();
    await ligar(L);
    const uid = await nova(L, "Caio Pix");
    await L.abrirPixAutomatico(uid, CPF);
    const [c] = await cobrancas(L, uid);
    assert.equal(await L.conferirPixAberto(uid, HOJE), false);
    banco.pagos.get(c.assinatura!)![0].status = "RECEIVED";
    assert.equal(await L.conferirPixAberto(uid, HOJE), true);
    assert.equal((await pessoa(L, uid)).acesso?.assinatura?.pix, true);
    assert.equal(await L.conferirPixAberto(uid, HOJE), false);
  });

  test("cobrança do mês em aberto: o link aparece para quem assina por Pix; página nunca paga é cancelada no Asaas depois de 2 dias", async () => {
    const L = await libs();
    await ligar(L);
    const uid = await nova(L, "Duda Pix");
    await L.abrirPixAutomatico(uid, CPF);
    const [c] = await cobrancas(L, uid);
    const sub = c.assinatura!;
    assert.equal(await L.faturaDoMes(uid), null, "antes de pagar não é assinante");
    await L.pagamentoDaAssinatura({ id: "pay_d1", subscription: sub, dueDate: HOJE }, HOJE);
    banco.pagos.set(sub, [{ id: "pay_d1", status: "RECEIVED", dueDate: HOJE }, { id: "pay_d2", status: "PENDING", dueDate: "2027-01-16" }]);
    // falta muito para vencer: ainda não há o que pagar; a partir de 6 dias antes (e depois de vencida), o link aparece
    assert.equal(await L.faturaDoMes(uid, "2027-01-09"), null);
    assert.equal(await L.faturaDoMes(uid, "2027-01-10"), "https://www.asaas.com/i/pay_d2");
    assert.equal(await L.faturaDoMes(uid, "2027-01-18"), "https://www.asaas.com/i/pay_d2");

    const outro = await nova(L, "Enzo Pix");
    await L.abrirPixAutomatico(outro, CPF);
    const [aberta] = await cobrancas(L, outro);
    assert.equal(await L.limparPixAbandonado(Date.now() + 3600_000), 0, "ainda é cedo");
    assert.ok((await L.limparPixAbandonado(Date.now() + 3 * 86_400_000)) >= 1);
    assert.ok(banco.apagadas.includes(aberta.assinatura!));
    assert.ok(!banco.apagadas.includes(sub), "a de quem pagou fica");
    assert.equal((await cobrancas(L, outro)).length, 0);
  });

  test("o Asaas recusa o CPF: mensagem clara e nada fica guardado", async () => {
    const L = await libs();
    await ligar(L);
    const uid = await nova(L, "Fabi Pix");
    banco.recusaCpf = true;
    try { assert.match((await L.abrirPixAutomatico(uid, CPF)).erro!, /não aceitou esse CPF/); } finally { banco.recusaCpf = false; }
    assert.equal((await cobrancas(L, uid)).length, 0);
  });
});

test("ligado a pedido: liga uma vez só e depois respeita o botão da Gestão", async () => {
  const { ligarPixPedido, ligarRenovacao } = await import("../src/lib/asaas");
  const { readDocDe, mutateDe, ADMIN } = await import("../src/lib/store");
  process.env.APP_URL = "https://exemplo.test";
  await mutateDe(ADMIN, (d) => { if (d.venda?.asaas) delete d.venda.asaas.pixAuto; if (d.saude) delete d.saude.pixPedidoEm; });
  assert.equal(await ligarPixPedido(), "ligado");
  assert.equal((await readDocDe(ADMIN)).venda?.asaas?.pixAuto, true);
  await ligarRenovacao(false, "https://exemplo.test", "pixAuto");
  assert.equal(await ligarPixPedido(), "feito");
  assert.equal((await readDocDe(ADMIN)).venda?.asaas?.pixAuto, undefined, "desligado na Gestão continua desligado");
  await ligarRenovacao(true, "https://exemplo.test", "pixAuto");
});
