// Auditoria de 21/12 (pagamento e acesso): quem paga recebe os dias mesmo se o banco falhar no meio, não perde dias por pagar
// adiantado, não é cobrado depois de desativado, corrige o número errado e entra com o certo. Dados inventados; o Asaas é de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ligarRedisFalso } from "./redisFalso";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aud2112a-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];

const HOJE = "2026-12-21";
const CPF = "529.982.247-25"; // número de exemplo, com os dígitos que conferem
const SENHA = "senha-inventada-123";
const banco = { n: 0, apagadas: [] as string[], pagos: new Map<string, { id: string; status: string; dueDate: string }[]>() };
const asaas = (async (url: string, init?: RequestInit) => {
  const u = new URL(String(url));
  const c = u.pathname.replace("/v3", "");
  const j = (json: unknown, status = 200) => new Response(JSON.stringify(json), { status });
  if (c === "/webhooks") return j({ data: [{ id: "wh_1", url: "https://exemplo.test/api/asaas", enabled: true, events: ["CHECKOUT_PAID"] }] });
  if (c.startsWith("/webhooks/")) return j({ events: JSON.parse(String(init!.body)).events });
  if (c === "/customers") return j({ id: "cus_ficticio" });
  if (c === "/checkouts") return j({ id: `chk_${++banco.n}`, link: "https://asaas.exemplo/c" });
  if (c === "/subscriptions" && init?.method === "POST") { const id = `sub_${++banco.n}`; banco.pagos.set(id, [{ id: `pay_${id}_1`, status: "PENDING", dueDate: HOJE }]); return j({ id }); }
  if (c.startsWith("/subscriptions/") && init?.method === "DELETE") { banco.apagadas.push(c.split("/")[2]); return j({ deleted: true }); }
  if (c === "/payments") { const s = u.searchParams.get("subscription")!; return j({ data: (banco.pagos.get(s) ?? []).map((x) => ({ ...x, subscription: s, invoiceUrl: `https://www.asaas.com/i/${x.id}` })) }); }
  return j({}, 500);
}) as never as typeof fetch;

// um Upstash de mentira, para poder falhar numa gravação escolhida
ligarRedisFalso();
const redis = globalThis.fetch;
let gravacoes = 0;
let falharNa = 0;
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  if (String(url).startsWith("https://api.asaas.com")) return asaas(url, init);
  if (falharNa && String(init?.body).includes('"EVAL"') && ++gravacoes >= falharNa && gravacoes < falharNa + 3) return new Response("{}", { status: 500 });
  return redis(url, init);
}) as typeof fetch;
console.error = () => {};

async function libs() {
  const [u, a, s, p, l] = await Promise.all([import("../src/lib/usuarios"), import("../src/lib/acesso"), import("../src/lib/store"), import("../src/lib/asaas"), import("../src/lib/login")]);
  return { ...u, ...a, ...s, ...p, ...l };
}
type L = Awaited<ReturnType<typeof libs>>;
const ver = async (L: L, id: string) => (await L.readDocDe(L.ADMIN)).usuarios!.find((x) => x.id === id)!;
const paginas = async (L: L, uid: string) => ((await L.readDocDe(L.ADMIN)).venda?.cobrancas ?? []).filter((c) => c.uid === uid);
let seq = 0;
const numero = () => `1190004${String(1000 + ++seq)}`;
async function nova(L: L, nome: string, acesso: Record<string, unknown> = { status: "teste", ate: "2026-12-20" }) {
  await L.guardarChaveAsaas("chave-inventada-0123456789");
  await L.ligarRenovacao(true, "https://exemplo.test", "pixAuto");
  const r = await L.cadastrar({ nome, whatsapp: numero(), senha: SENHA }, "2026-12-01");
  assert.ok(r.usuario, r.erro);
  await L.mutateDe(L.ADMIN, (d) => { const x = d.usuarios!.find((y) => y.id === r.usuario!.id)!; x.acesso = { ...x.acesso!, ...acesso } as never; });
  return r.usuario!.id;
}
/** Manda o aviso do Asaas para a rota de verdade. */
async function avisa(L: L, corpo: unknown) {
  const { POST } = await import("../src/app/api/asaas/route");
  const { NextRequest } = await import("next/server");
  const token = L.vendaDe(await L.readDocDe(L.ADMIN)).asaas!.token!;
  return (await POST(new NextRequest("http://local/api/asaas", { method: "POST", headers: { "asaas-access-token": token }, body: JSON.stringify(corpo) }))).status;
}

test("o banco falha em qualquer gravação do pagamento: depois do reenvio, a pessoa tem os dias (uma vez só)", async () => {
  const L = await libs();
  for (const n of [1, 2, 3]) {
    const uid = await nova(L, `Eva Anual ${n}`);
    await L.abrirPagamento(uid, "anual", "https://exemplo.test");
    const [c] = await paginas(L, uid);
    const corpo = { event: "CHECKOUT_PAID", checkout: { id: c.id } };
    gravacoes = 0; falharNa = n;
    await avisa(L, corpo);
    falharNa = 0;
    await avisa(L, corpo);
    await avisa(L, corpo);
    assert.equal((await ver(L, uid)).acesso!.ate, addDias(await hojeDoApp(), 365), `gravação ${n}`);
  }
  for (const n of [1, 2, 3, 4]) {
    const uid = await nova(L, `Fia Pix ${n}`);
    await L.abrirPixAutomatico(uid, CPF);
    const [c] = await paginas(L, uid);
    const corpo = { event: "PAYMENT_RECEIVED", payment: { id: `pf${n}`, subscription: c.assinatura, dueDate: HOJE } };
    gravacoes = 0; falharNa = n;
    await avisa(L, corpo);
    falharNa = 0;
    await avisa(L, corpo);
    const a = (await ver(L, uid)).acesso!;
    assert.deepEqual([a.status, a.ate, a.assinatura?.id], ["ativa", addDias(await hojeDoApp(), 30), c.assinatura], `gravação ${n}`);
  }
});
const hojeDoApp = async () => (await import("../src/lib/dates")).todayISO();
const addDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

test("pagar o Pix do mês antes do vencimento não perde dias", async () => {
  const L = await libs();
  for (const dia of ["2027-01-15", "2027-01-18", "2027-01-21"]) {
    const uid = await nova(L, "Gui Adiantado");
    await L.abrirPixAutomatico(uid, CPF);
    const sub = (await paginas(L, uid))[0].assinatura!;
    await L.pagamentoDaAssinatura({ id: `g1${dia}`, subscription: sub, dueDate: HOJE }, HOJE);
    assert.equal((await ver(L, uid)).acesso!.ate, "2027-01-20");
    await L.pagamentoDaAssinatura({ id: `g2${dia}`, subscription: sub, dueDate: "2027-01-21" }, dia);
    assert.equal((await ver(L, uid)).acesso!.ate, "2027-02-21", `pagou em ${dia}`);
  }
});

test("tinha dias grátis sobrando e o Pix do mês venceu: o botão de pagar aparece", async () => {
  const L = await libs();
  const uid = await nova(L, "Lia Folga", { status: "teste", ate: "2027-01-10" });
  await L.abrirPixAutomatico(uid, CPF);
  const sub = (await paginas(L, uid))[0].assinatura!;
  await L.pagamentoDaAssinatura({ id: "l1", subscription: sub, dueDate: HOJE }, HOJE);
  banco.pagos.set(sub, [{ id: "l1", status: "RECEIVED", dueDate: HOJE }, { id: "l2", status: "OVERDUE", dueDate: "2027-01-21" }]);
  assert.ok(L.diasRestantes(await ver(L, uid), "2027-01-22")! > 5);
  assert.equal(await L.faturaDoMes(uid, "2027-01-22"), "https://www.asaas.com/i/l2");
});

test("página de Pix abandonada que vence no Asaas não vira “o seu Pix está em aberto”", async () => {
  const L = await libs();
  const uid = await nova(L, "Caio Anual");
  await L.abrirPixAutomatico(uid, CPF);
  const pix = (await paginas(L, uid))[0];
  assert.equal((await L.donoDaAssinatura(pix.assinatura!))!.vale, false);
  await L.pagamentoDaAssinatura({ id: "c1", subscription: pix.assinatura!, dueDate: HOJE }, HOJE);
  assert.equal((await L.donoDaAssinatura(pix.assinatura!))!.vale, true, "quem assina de verdade continua avisado");
});

test("desativar quem renova sozinho cancela a cobrança no Asaas", async () => {
  const L = await libs();
  const uid = await nova(L, "Davi Pix");
  await L.abrirPixAutomatico(uid, CPF);
  const sub = (await paginas(L, uid))[0].assinatura!;
  await L.pagamentoDaAssinatura({ id: "d1", subscription: sub, dueDate: HOJE }, HOJE);
  await L.definirAtivo(uid, false);
  assert.ok(banco.apagadas.includes(sub));
  const u = await ver(L, uid);
  assert.deepEqual([u.ativo, u.acesso!.assinatura], [false, undefined]);
});

test("número errado no cadastro: depois de corrigir, entra com o certo e o dono do errado consegue criar conta", async () => {
  const L = await libs();
  const errado = numero();
  const certo = numero();
  const u = (await L.cadastrar({ nome: "Gil Troca", whatsapp: errado, senha: SENHA }, HOJE)).usuario!;
  assert.equal(await L.trocarZapPedido(u.id, certo), null);
  assert.ok(await L.entrarComSenha(certo, SENHA));
  assert.equal(await L.entrarComSenha(errado, SENHA), null);
  assert.ok((await L.cadastrar({ nome: "Dona do Número", whatsapp: errado, senha: "outra-senha-123" }, HOJE)).usuario);
  // o número de entrada de outra pessoa continua protegido
  assert.match((await L.trocarZapPedido(u.id, errado)) ?? "", /outra conta/);
});

test("presente nunca encurta, e a cortesia continua mesmo se uma página de pagamento antiga for paga", async () => {
  const L = await libs();
  const uid = await nova(L, "Hugo Teste", { status: "teste", ate: "2027-06-15" });
  await L.liberarComTeste(uid, HOJE);
  assert.equal((await ver(L, uid)).acesso!.ate, "2027-06-15");
  const iris = await nova(L, "Iris Cortesia");
  await L.abrirPagamento(iris, "mensal", "https://exemplo.test");
  await L.darCortesia(iris);
  const pago = await L.confirmarPagamento((await paginas(L, iris))[0].id, HOJE);
  assert.equal(pago?.cortesia, true);
  assert.equal((await ver(L, iris)).acesso!.status, "cortesia");
});

test("a volta depois de entrar só leva para dentro do app; usuário gigante não enche o banco", async () => {
  const L = await libs();
  for (const v of ["/\t/site.example", "/\n/site.example", "//site.example", "/\\site.example", "https://site.example", "/a\\b", null]) assert.equal(L.voltaSegura(v), "/", JSON.stringify(v));
  for (const v of ["/", "/plano", "/?conversa=1", "/gestao#saude", "/conta/rec:3?mes=2026-12"]) assert.equal(L.voltaSegura(v), v);
  assert.ok((await L.chaveDaConta("b" + "a".repeat(1_000_000))).length < 120);
});
