// O mensal que renova sozinho no cartão: liga na Gestão, abre a página certa no Asaas, a primeira cobrança espera a
// conferência, as seguintes renovam sozinhas (cada uma conta uma vez só) e a pessoa cancela quando quiser.
// Tudo com dados inventados e sem rede de verdade.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "assinatura-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];

type Pedido = { metodo: string; url: string; corpo: Record<string, unknown> | null };
const pedidos: Pedido[] = [];
/** O Asaas de mentira: cada teste diz o que ele responde. */
let asaas: (p: Pedido) => { status?: number; json: unknown } = () => ({ status: 500, json: {} });
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const p = { metodo: init?.method ?? "GET", url: String(url), corpo: init?.body ? JSON.parse(String(init.body)) : null };
  if (!p.url.startsWith("https://api.asaas.com/v3/")) throw new Error("rede bloqueada no teste");
  pedidos.push(p);
  const r = asaas(p);
  return new Response(JSON.stringify(r.json), { status: r.status ?? 200 });
}) as never;

const HOJE = "2026-12-16";
const BASE = "https://exemplo.test";
let seq = 0;
const numero = () => `1190001${String(1000 + ++seq)}`;

async function libs() {
  const [u, a, s, p] = await Promise.all([import("../src/lib/usuarios"), import("../src/lib/acesso"), import("../src/lib/store"), import("../src/lib/asaas")]);
  return { ...u, ...a, ...s, ...p };
}
type L = Awaited<ReturnType<typeof libs>>;
const pessoa = async (L: L, id: string) => (await L.readDocDe(L.ADMIN)).usuarios!.find((x) => x.id === id)!;
const cobranca = async (L: L, id: string) => (await L.readDocDe(L.ADMIN)).venda!.cobrancas!.find((x) => x.id === id)!;

/** Liga a renovação com um aviso já cadastrado no Asaas de mentira. */
async function ligar(L: L) {
  await L.guardarChaveAsaas("chave-inventada-para-o-teste-0002");
  asaas = (p) => p.metodo === "PUT" ? { json: { events: p.corpo!.events } } : { json: { data: [{ id: "wh_1", url: `${BASE}/api/asaas`, enabled: true, events: ["CHECKOUT_PAID"] }] } };
  assert.deepEqual(await L.ligarRenovacao(true, BASE), { ok: true });
}

/** Cria a pessoa e abre a página de cartão recorrente dela. Devolve o id da pessoa e o da página. */
async function assinante(L: L, nome: string, pagina: string, comTeste = false) {
  const u = (await L.cadastrar({ nome, whatsapp: numero(), senha: "senha-inventada-123", cupom: null }, HOJE)).usuario!;
  if (comTeste) await L.liberarComTeste(u.id, HOJE);
  asaas = () => ({ json: { id: pagina, link: `https://asaas.exemplo/c/${pagina}` } });
  const r = await L.abrirPagamento(u.id, "mensal", BASE, true);
  assert.equal(r.link, `https://asaas.exemplo/c/${pagina}`);
  return u.id;
}

describe("mensal que renova sozinho no cartão", () => {
  test("só liga se o aviso do app existe no Asaas, e marca lá os eventos que faltam", async () => {
    const L = await libs();
    await L.guardarChaveAsaas("chave-inventada-para-o-teste-0002");
    asaas = () => ({ json: { data: [{ id: "wh_outro", url: "https://outro.exemplo/aviso", enabled: true, events: [] }] } });
    const semAviso = await L.ligarRenovacao(true, BASE);
    assert.ok("erro" in semAviso);
    assert.equal(L.vendaDe(await L.readDocDe(L.ADMIN)).asaas?.recorrente, undefined);

    pedidos.length = 0;
    await ligar(L);
    const troca = pedidos.find((p) => p.metodo === "PUT")!;
    assert.equal(troca.url, "https://api.asaas.com/v3/webhooks/wh_1");
    for (const e of L.AVISOS_DA_RENOVACAO) assert.ok((troca.corpo!.events as string[]).includes(e), e);
    assert.equal(L.vendaDe(await L.readDocDe(L.ADMIN)).asaas?.recorrente, true);

    // o Asaas recusou marcar: não liga
    await L.ligarRenovacao(false, BASE);
    asaas = (p) => p.metodo === "PUT" ? { status: 400, json: { errors: [{ description: "evento inválido" }] } } : { json: { data: [{ id: "wh_1", url: `${BASE}/api/asaas`, enabled: true, events: [] }] } };
    assert.ok("erro" in (await L.ligarRenovacao(true, BASE)));
    assert.equal(L.vendaDe(await L.readDocDe(L.ADMIN)).asaas?.recorrente, undefined);
  });

  test("a página do mensal sozinho é só cartão e recorrente; desligado ou no anual, segue a de sempre", async () => {
    const L = await libs();
    await ligar(L);
    pedidos.length = 0;
    const id = await assinante(L, "Rita Recorrente", "chk_rec_1");
    const corpo = pedidos.at(-1)!.corpo!;
    assert.deepEqual(corpo.billingTypes, ["CREDIT_CARD"]);
    assert.deepEqual(corpo.chargeTypes, ["RECURRENT"]);
    assert.equal((corpo.subscription as { cycle: string }).cycle, "MONTHLY");
    assert.match((corpo.subscription as { nextDueDate: string }).nextDueDate, /^\d{4}-\d{2}-\d{2} 00:00:00$/);
    assert.equal(corpo.externalReference, id);
    assert.equal((await cobranca(L, "chk_rec_1")).recorrente, true);

    asaas = () => ({ json: { id: "chk_avulso_1" } });
    await L.abrirPagamento(id, "mensal", BASE, false);
    assert.deepEqual(pedidos.at(-1)!.corpo!.billingTypes, ["PIX", "CREDIT_CARD"]);
    assert.deepEqual(pedidos.at(-1)!.corpo!.chargeTypes, ["DETACHED"]);
    assert.equal((await cobranca(L, "chk_avulso_1")).recorrente, undefined);

    await L.ligarRenovacao(false, BASE);
    asaas = () => ({ json: { id: "chk_avulso_2" } });
    await L.abrirPagamento(id, "mensal", BASE, true);
    assert.deepEqual(pedidos.at(-1)!.corpo!.chargeTypes, ["DETACHED"]);
  });

  test("pessoa nova: a primeira cobrança espera a conferência; as seguintes renovam sozinhas, uma vez cada", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Nina Nova", "chk_rec_2");
    assert.equal(await L.anotarAssinatura({ id: "sub_2", checkoutSession: "chk_rec_2" }, HOJE), true);
    assert.equal((await pessoa(L, id)).acesso?.assinatura?.id, "sub_2");

    const p1 = { id: "pay_2a", subscription: "sub_2", dueDate: HOJE };
    const primeiro = await L.pagamentoDaAssinatura(p1, HOJE);
    assert.equal(primeiro.tipo, "primeiro");
    assert.equal(primeiro.tipo === "primeiro" && primeiro.conferir, true);
    assert.deepEqual((await pessoa(L, id)).acesso?.pagou, { em: HOJE, meses: 1 });
    // o mesmo pagamento avisado de novo (confirmado, depois recebido) e o aviso da página paga não somam
    assert.equal((await L.pagamentoDaAssinatura(p1, HOJE)).tipo, "repetido");
    assert.equal(await L.confirmarPagamento("chk_rec_2", HOJE), null);
    assert.equal((await pessoa(L, id)).acesso?.pagou?.meses, 1);

    assert.equal(await L.liberarPagamentoConferido(id, HOJE), true);
    let eu = await pessoa(L, id);
    assert.equal(eu.acesso?.status, "ativa");
    assert.equal(eu.acesso?.ate, "2027-01-15");
    assert.equal(eu.acesso?.assinatura?.id, "sub_2", "a liberação não pode apagar a assinatura");
    // quem renova sozinho não recebe o lembrete de "seu plano acaba em 3 dias"
    assert.equal(L.avisoDeVencimento(eu, "2027-01-12"), null);
    assert.match(L.resumoDoAcesso(eu, HOJE), /renova sozinho/);

    // mês seguinte: a cobrança do dia 16 cai e o acesso vai até um mês depois dela
    const p2 = { id: "pay_2b", subscription: "sub_2", dueDate: "2027-01-16" };
    const renovou = await L.pagamentoDaAssinatura(p2, "2027-01-16");
    assert.equal(renovou.tipo, "renovacao");
    eu = await pessoa(L, id);
    assert.equal(eu.acesso?.ate, "2027-02-16");
    assert.equal(eu.acesso?.pagoEm, "2027-01-16");
    assert.equal(L.situacao(eu, "2027-02-16"), "liberado");
    assert.equal((await L.pagamentoDaAssinatura(p2, "2027-01-17")).tipo, "repetido");
    assert.equal((await pessoa(L, id)).acesso?.ate, "2027-02-16");

    // doze meses seguidos: o acesso nunca fecha entre uma cobrança e a outra
    let dia = "2027-01-16";
    for (let m = 2; m <= 12; m++) {
      const venc = `2027-${String(m).padStart(2, "0")}-16`;
      assert.equal(L.situacao(await pessoa(L, id), venc), "liberado", `aberto no dia da cobrança ${venc}`);
      assert.equal((await L.pagamentoDaAssinatura({ id: `pay_2_${m}`, subscription: "sub_2", dueDate: venc }, venc)).tipo, "renovacao");
      dia = venc;
    }
    assert.equal((await pessoa(L, id)).acesso?.ate, L_addDays(dia, 31));
  });

  test("o aviso da página paga chega antes: a primeira cobrança da assinatura não conta em dobro", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Caio Cupom", "chk_rec_3", true);
    const pago = await L.confirmarPagamento("chk_rec_3", HOJE);
    assert.equal(pago?.conferir, false);
    const ate = (await pessoa(L, id)).acesso!.ate;
    // a cobrança traz a página de onde veio: o app liga a assinatura à pessoa mesmo sem o aviso de assinatura criada
    assert.equal((await L.pagamentoDaAssinatura({ id: "pay_3a", subscription: "sub_3", checkoutSession: "chk_rec_3", dueDate: HOJE }, HOJE)).tipo, "repetido");
    const eu = await pessoa(L, id);
    assert.equal(eu.acesso?.ate, ate);
    assert.equal(eu.acesso?.assinatura?.id, "sub_3");
  });

  test("aviso sem a página: o app pergunta ao Asaas de quem é a assinatura; a que não é nossa fica de fora", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Olga Origem", "chk_rec_4", true);
    asaas = (p) => p.url.endsWith("/subscriptions/sub_4") ? { json: { id: "sub_4", checkoutSession: "chk_rec_4", externalReference: id } } : { status: 404, json: {} };
    assert.equal((await L.pagamentoDaAssinatura({ id: "pay_4a", subscription: "sub_4", dueDate: HOJE }, HOJE)).tipo, "primeiro");
    assert.equal((await pessoa(L, id)).acesso?.assinatura?.id, "sub_4");
    assert.equal((await L.pagamentoDaAssinatura({ id: "pay_x", subscription: "sub_de_outro_lugar", dueDate: HOJE }, HOJE)).tipo, "desconhecida");
  });

  test("um aviso se perdeu: a conferência direta no Asaas renova quem foi cobrado", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Paulo Perdido", "chk_rec_5", true);
    await L.anotarAssinatura({ id: "sub_5", checkoutSession: "chk_rec_5" }, HOJE);
    await L.pagamentoDaAssinatura({ id: "pay_5a", subscription: "sub_5", dueDate: HOJE }, HOJE);
    const antes = (await pessoa(L, id)).acesso!.ate!;
    const depois = L_addDays(antes, 2);
    asaas = () => ({ json: { data: [
      { id: "pay_5b", status: "CONFIRMED", subscription: "sub_5", dueDate: L_addDays(depois, -1) },
      { id: "pay_5a", status: "RECEIVED", subscription: "sub_5", dueDate: HOJE },
      { id: "pay_5c", status: "PENDING", subscription: "sub_5", dueDate: L_addDays(depois, 30) },
      { id: "pay_alheio", status: "CONFIRMED", subscription: "sub_outra", dueDate: HOJE },
    ] } });
    assert.equal(await L.conferirAssinatura(id, depois), true);
    // (os dias grátis que ela tinha ao assinar continuam somados)
    const folga = (await pessoa(L, id)).acesso!.assinatura!.folga ?? 0;
    assert.ok(folga > 0);
    assert.equal((await pessoa(L, id)).acesso?.ate, L_addDays(depois, 30 + folga));
    assert.equal(await L.conferirAssinatura(id, depois), false, "conferir de novo não soma nada");
  });

  test("cancelar: para de cobrar no Asaas, o acesso segue até o fim e a pessoa pode escolher de novo", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Clara Cancela", "chk_rec_6", true);
    await L.anotarAssinatura({ id: "sub_6", checkoutSession: "chk_rec_6" }, HOJE);
    await L.pagamentoDaAssinatura({ id: "pay_6a", subscription: "sub_6", dueDate: HOJE }, HOJE);
    const ate = (await pessoa(L, id)).acesso!.ate;

    // o Asaas fora do ar: nada muda e a pessoa é avisada
    asaas = () => ({ status: 500, json: {} });
    assert.ok("erro" in (await L.cancelarRenovacao(id)));
    assert.equal((await pessoa(L, id)).acesso?.assinatura?.id, "sub_6");

    pedidos.length = 0;
    asaas = () => ({ json: { deleted: true, id: "sub_6" } });
    assert.ok("ok" in (await L.cancelarRenovacao(id)));
    assert.deepEqual(pedidos.map((p) => `${p.metodo} ${p.url}`), ["DELETE https://api.asaas.com/v3/subscriptions/sub_6"]);
    const eu = await pessoa(L, id);
    assert.equal(eu.acesso?.assinatura, undefined);
    assert.equal(eu.acesso?.ate, ate);
    assert.equal(eu.acesso?.status, "ativa");
    assert.ok("erro" in (await L.cancelarRenovacao(id)), "não tem mais o que cancelar");
    // sem renovação, volta a receber o lembrete de que o plano está acabando
    assert.ok(L.avisoDeVencimento(eu, L_addDays(ate!, -3)));
  });

  test("apagar a conta de quem renova sozinho cancela a cobrança no Asaas antes", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Ada Apagada", "chk_rec_7", true);
    await L.anotarAssinatura({ id: "sub_7", checkoutSession: "chk_rec_7" }, HOJE);
    pedidos.length = 0;
    asaas = () => ({ json: { deleted: true } });
    await L.apagarUsuario(id);
    assert.ok(pedidos.some((p) => p.metodo === "DELETE" && p.url.endsWith("/subscriptions/sub_7")));
    assert.equal((await L.readDocDe(L.ADMIN)).usuarios?.some((x) => x.id === id), false);
    // uma cobrança que ainda chegue depois fica marcada como de conta apagada, para devolver
    const tarde = await L.pagamentoDaAssinatura({ id: "pay_7a", subscription: "sub_7", dueDate: HOJE }, HOJE);
    assert.equal(tarde.tipo === "primeiro" && tarde.semConta, true);
  });

  test("devolução feita no Asaas: tira o mês uma vez, cancela a renovação, e uma cobrança que ainda venha não deixa a pessoa de fora", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Dora Devolve", "chk_rec_8", true);
    await L.anotarAssinatura({ id: "sub_8", checkoutSession: "chk_rec_8" }, HOJE);
    await L.pagamentoDaAssinatura({ id: "pay_8a", subscription: "sub_8", dueDate: HOJE }, HOJE);
    // (a devolução tira exatamente os dias que aquele pagamento somou: volta para o "até" de antes dele)
    const antes = (await pessoa(L, id)).acesso!.ate!;
    await L.pagamentoDaAssinatura({ id: "pay_8b", subscription: "sub_8", dueDate: "2027-01-16" }, "2027-01-16");
    assert.ok((await pessoa(L, id)).acesso!.ate! > antes);
    pedidos.length = 0;
    asaas = () => ({ json: { deleted: true } });
    const r = await L.devolucaoDaAssinatura("sub_8", "pay_8b", "2027-01-17");
    assert.deepEqual({ mexeu: r.mexeu, cancelou: r.cancelou }, { mexeu: true, cancelou: true });
    assert.ok(pedidos.some((p) => p.metodo === "DELETE" && p.url.endsWith("/subscriptions/sub_8")), "a renovação é cancelada no Asaas");
    let eu = await pessoa(L, id);
    assert.equal(eu.acesso?.ate, antes);
    assert.equal(eu.acesso?.assinatura, undefined);
    // o mesmo aviso de devolução repetido não tira outro mês
    assert.equal((await L.devolucaoDaAssinatura("sub_8", "pay_8b", "2027-01-17")).mexeu, false);
    assert.equal((await pessoa(L, id)).acesso?.ate, antes);
    // o cancelamento falhou no Asaas e veio mais uma cobrança: quem pagou tem acesso
    assert.equal((await L.pagamentoDaAssinatura({ id: "pay_8c", subscription: "sub_8", dueDate: "2027-02-16" }, "2027-02-16")).tipo, "renovacao");
    eu = await pessoa(L, id);
    assert.equal(L.situacao(eu, "2027-03-10"), "liberado");
    // e a devolução dessa outra cobrança também conta
    assert.equal((await L.devolucaoDaAssinatura("sub_8", "pay_8c", "2027-02-17")).mexeu, true);
  });

  test("devolução pelo suporte: se o Asaas não cancelar a renovação, quem cuida do app é avisado", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Saulo Suporte", "chk_rec_9", true);
    await L.anotarAssinatura({ id: "sub_9", checkoutSession: "chk_rec_9" }, HOJE);
    await L.pagamentoDaAssinatura({ id: "pay_9a", subscription: "sub_9", dueDate: HOJE }, HOJE);
    asaas = (p) => p.metodo === "DELETE" ? { status: 500, json: {} } : p.metodo === "POST" ? { json: { id: "pay_9a", status: "REFUNDED" } } : { json: { data: [{ id: "pay_9a", status: "CONFIRMED", dueDate: HOJE }] } };
    const r = await L.estornar("chk_rec_9", "teste", HOJE);
    assert.ok("ok" in r && r.aviso, "devolveu, mas avisa que a renovação continua");
    assert.equal((await pessoa(L, id)).acesso?.assinatura?.id, "sub_9", "o vínculo fica, para dar para cancelar depois");
    asaas = (p) => p.metodo === "POST" ? { json: { status: "REFUNDED" } } : p.metodo === "DELETE" ? { json: { deleted: true } } : { json: { data: [{ id: "pay_9a", status: "CONFIRMED", dueDate: HOJE }] } };
    assert.ok("ok" in (await L.cancelarRenovacao(id)));
  });

  test("quem assina ainda com dias grátis não perde esses dias nas renovações", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Tina Teste", "chk_rec_10", true);
    const gratisAte = (await pessoa(L, id)).acesso!.ate!;
    const sobra = Math.round((Date.parse(gratisAte) - Date.parse(HOJE)) / 86_400_000);
    assert.ok(sobra > 0);
    await L.anotarAssinatura({ id: "sub_10", checkoutSession: "chk_rec_10" }, HOJE);
    await L.pagamentoDaAssinatura({ id: "pay_10a", subscription: "sub_10", dueDate: HOJE }, HOJE);
    assert.equal((await pessoa(L, id)).acesso?.ate, L_addDays(gratisAte, 30));
    await L.pagamentoDaAssinatura({ id: "pay_10b", subscription: "sub_10", dueDate: "2027-01-16" }, "2027-01-16");
    await L.pagamentoDaAssinatura({ id: "pay_10c", subscription: "sub_10", dueDate: "2027-02-16" }, "2027-02-16");
    assert.equal((await pessoa(L, id)).acesso?.ate, L_addDays("2027-02-16", 31 + sobra), "três meses pagos e os dias grátis continuam somados");
  });

  test("a primeira cobrança avisada com atraso (ou achada na conferência) não vira um mês a mais", async () => {
    const L = await libs();
    await ligar(L);
    const id = await assinante(L, "Abel Atraso", "chk_rec_11", true);
    await L.confirmarPagamento("chk_rec_11", HOJE);
    await L.anotarAssinatura({ id: "sub_11", checkoutSession: "chk_rec_11" }, HOJE);
    const ate = (await pessoa(L, id)).acesso!.ate;
    // o aviso da cobrança do primeiro mês só chega 10 dias depois: é a mesma que a página paga já contou
    assert.equal((await L.pagamentoDaAssinatura({ id: "pay_11a", subscription: "sub_11", dueDate: HOJE }, L_addDays(HOJE, 10))).tipo, "repetido");
    assert.equal((await pessoa(L, id)).acesso?.ate, ate);
  });

  test("a limpeza de contas sem pagamento não pega quem tem assinatura nascendo", async () => {
    const L = await libs();
    const velha = { id: "u1", whatsapp: undefined, acesso: { status: "pagar" as const, desde: "2026-10-01T10:00:00.000Z", origem: "site" as const } };
    assert.equal(L.contasAbandonadas([velha], HOJE).length, 1);
    assert.equal(L.contasAbandonadas([{ ...velha, acesso: { ...velha.acesso, assinatura: { id: "sub_x", desde: HOJE } } }], HOJE).length, 0);
  });
});

/** Soma dias a uma data AAAA-MM-DD (só para as contas do teste). */
function L_addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
