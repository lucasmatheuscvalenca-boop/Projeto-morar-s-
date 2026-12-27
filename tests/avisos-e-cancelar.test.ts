// O que o revisor quebrou nos 4 avisos por dia e no pedido de cancelar (26/12). Pessoas e valores inventados, sem rede.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "revisao-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;
const pedir = createRequire(__filename);
const chaves = pedir("web-push/src/vapid-helper.js").generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = chaves.publicKey;
process.env.VAPID_PRIVATE_KEY = chaves.privateKey;
let chegou: { title: string; body: string }[] = [], demora = 0;
pedir("web-push/src/web-push-lib.js").WebPushLib.prototype.sendNotification = async (_s: unknown, corpo: string) => {
  await new Promise((r) => setTimeout(r, demora));
  chegou.push(JSON.parse(corpo.replace(/\u00a0/g, " ")));
};
const conta = (id: number, nome: string, valor: number, dia: number, inicio = "2026-12-01") => ({ id, conta: nome, valor, inicio, parcelas: null, tipo: "Fixa", dia, ordem: id });
const salario = (month: string, id = 1) => ({ id, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4200, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 });
let n = 0;
async function pessoa(prep: (d: any) => void, fn: () => Promise<void>, hoje: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { getComputed } = await import("../src/lib/repo");
  const u = (await criarUsuario(`Pessoa ${++n}`, `revisao${n}`, `senha-revisao-${n}-123`)).usuario!;
  await comUsuario(u.id, async () => {
    await getComputed(hoje);
    await mutate((d: any) => {
      d.settings.metaGuardar = 0;
      d.lembretes.modo = "3x";
      d.push = [{ endpoint: "https://push.falso/a", p256dh: "x", auth: "y", userAgent: "Android", createdAt: "2026-12-20T12:00:00.000Z" }];
      prep(d);
    });
    chegou = [];
    await fn();
  });
}

test("seis contas no mesmo dia: as seis são ditas pelo nome no resumo das 8h", async () => {
  const NOMES = ["Aluguel", "Internet", "Luz", "Condomínio", "Escola", "Plano de saúde"];
  await pessoa((d) => { d.incomes = [salario("2026-12")]; d.recurring = NOMES.map((x, i) => conta(10 + i, x, 100 + i, 28)); }, async () => {
    const { rodarLembretes } = await import("../src/lib/lembretes");
    for (const hora of [8, 12, 18, 22]) await rodarLembretes({ hoje: "2026-12-28", hora });
    assert.equal(chegou.length, 4);
    for (const x of NOMES) assert.ok(chegou[0].body.includes(x), `${x} não foi dita: ${chegou.map((a) => a.body).join("\n")}`);
  }, "2026-12-28");
});

test("o ano que acabou, com duas rodadas no mesmo minuto: toma a vez do meio-dia, e não soma um quinto aviso", async () => {
  demora = 600;
  await pessoa((d) => {
    d.months = ["2026-11", "2026-12", "2027-01"].map((key) => ({ key, guardado: 100 }));
    d.incomes = [salario("2026-11"), salario("2026-12", 2)];
    d.settings.comecoEm = "2026-11-01";
    d.recurring = [conta(1, "Luz", 180, 20, "2026-11-01")];
    d.bills = ["2026-11", "2026-12"].map((month, i) => ({ id: 50 + i, month, conta: "Mercado", tipo: "Variável", valor: 300, dia: 10, pago: true, noCartao: false, origem: "app", createdAt: `${month}-10T12:00:00Z` }));
    d.sent = ["lembrete:2027-01-02:8"];
  }, async () => {
    const { rodarLembretes } = await import("../src/lib/lembretes");
    const { rodarRetro } = await import("../src/lib/retro");
    const rodada = async () => { await rodarRetro({ hoje: "2027-01-02", hora: 12 }); await rodarLembretes({ hoje: "2027-01-02", hora: 12 }); };
    await Promise.all([rodada(), rodada()]);
    assert.deepEqual(chegou.map((a) => a.title), ["Seu 2026 no Meu Banqueiro"]);
  }, "2027-01-02").finally(() => { demora = 0; });
});

test("uma assinatura qualquer não é a do app, e estorna sozinho é o desfazer", async () => {
  const { fraseDoPedido, lerPedidoDoApp } = await import("../src/lib/cancelarApp");
  for (const t of ["quero cancelar uma assinatura", "quero cancelar uma assinatura minha", "quero cancelar um serviço", "vou cancelar uma mensalidade", "quero cancelar um app", "estorna", "estorna isso"]) assert.equal(lerPedidoDoApp(t), null, t);
  assert.equal(fraseDoPedido("cancela a mensalidade"), null, "pode ser a da escola: quem lê é que decide");
  for (const t of ["quero cancelar uma assinatura do meu banqueiro", "cancela minha assinatura", "quero cancelar o app", "cancela a renovação automática"]) assert.ok(fraseDoPedido(t), t);
});

test("quem lê escolheu errado: conta, lançamento e dinheiro de outra pessoa não viram pedido de sair do app", async () => {
  const { FRASE_CANCELAR: C, FRASE_DEVOLVER: D, pediuMesmo } = await import("../src/lib/cancelarApp");
  for (const t of ["cancela", "Cancela!", "cancela a academia", "cancela academia", "cancelar o uber de ontem", "cancela esse gasto", "cancela o último", "quero cancelar a netflix"]) assert.equal(pediuMesmo(t, C), false, t);
  for (const t of ["quero meu dinheiro de volta do João", "quero meu dinheiro de volta da loja", "quero a grana de volta da viagem"]) assert.equal(pediuMesmo(t, D), false, t);
  for (const t of ["cansei desse troço, não quero mais pagar isso aqui não", "quero cancelar, tá caro", "quero cancelar porque não uso", "cancela pra mim", "pode cancelar", "pode cancelar sim", "cancela tudo", "cancela minha conta", "quero cancelar meu plano", "quero cancelar o Meu Banqueiro", "não gostei do app, quero cancelar", "quero cancelar essa porcaria", "sim"]) assert.equal(pediuMesmo(t, C), true, t);
  for (const t of ["quero meu dinheiro de volta", "quero meu dinheiro de volta do app", "quero meu dinheiro de volta do que paguei", "quero o valor do anual de volta", "me arrependi, devolve o que paguei", "quero reembolso da assinatura"]) assert.equal(pediuMesmo(t, D), true, t);
});

test("“Amanhã” tocado na véspera: no dia, o lembrete diz que a conta vence hoje", async () => {
  await pessoa((d) => { d.lembretes.modo = "2h"; d.incomes = [salario("2026-12")]; d.recurring = [conta(1, "Luz", 180, 28)]; d.sent = ["adiado:rec:1:2026-12:2026-12-28"]; }, async () => {
    const { runDaily } = await import("../src/lib/notify");
    await runDaily("2026-12-28");
    assert.deepEqual(chegou.map((a) => [a.title, a.body]), [["Lembrete: Luz", "R$ 180,00, vence hoje. Você pediu para eu lembrar hoje."]]);
  }, "2026-12-28");
});

test("quem renova sozinho e pede o dinheiro de volta ouve a data da última cobrança, e não a do primeiro mês", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ADMIN, mutateDe } = await import("../src/lib/store");
  const { pedirPelaConversa } = await import("../src/lib/suporte");
  const u = (await criarUsuario("Pessoa Renova", "renova1", "senha-renova-1-123")).usuario!;
  await mutateDe(ADMIN, (d: any) => {
    d.usuarios.find((x: any) => x.id === u.id).acesso = { status: "ativa", ate: "2027-01-10", pagoEm: "2026-12-10", desde: "2026-10-10T12:00:00Z", origem: "site", assinatura: { id: "sub_1", desde: "2026-10-10" } };
    d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, cobrancas: [{ id: "chk_1", uid: u.id, plano: "mensal", valor: 29.9, criadoEm: "2026-10-10T12:00:00Z", pagoEm: "2026-10-10", recorrente: true, assinatura: "sub_1", pagamentos: ["p_out", "p_nov", "p_dez"] }] };
  });
  const r = (await pedirPelaConversa(u.id, "devolver", "quero reembolso da assinatura", "2026-12-12")).texto.replace(/\u00a0/g, " ");
  assert.match(r, /pagos em 10\/12\.\nQuem paga pela internet pode desistir em até 7 dias, e o seu prazo vai até 17\/12: o dinheiro volta/);
});

test("o acesso acabando, para quem recebe 4 por dia: o toque abre os planos; sem isso, abre o Início; o boleto do dia continua na frente", async () => {
  const acesso = { chave: "acesso:2026-12-31:3", titulo: "O seu plano acaba em 3 dias", corpo: "Renove para continuar anotando sem parar." };
  const boleto = { id: 40, month: "2026-12", conta: "Escola", valor: 500, forma: null, pago: false, isFatura: false, obs: null, ordem: 1, dia: 28, codigo: "1".repeat(47), createdAt: "2026-12-20T12:00:00Z" };
  for (const [aviso, bills, url] of [[acesso, [], "/assinar"], [null, [], "/"], [acesso, [boleto], "/boleto/40"]] as const) await pessoa((d) => { d.incomes = [salario("2026-12")]; d.recurring = [conta(1, "Luz", 180, 20)]; d.recurringPaid = [{ recurringId: 1, month: "2026-12", pago: true }]; d.bills = [...bills]; }, async () => {
    const { rodarLembretes } = await import("../src/lib/lembretes");
    await rodarLembretes({ hoje: "2026-12-28", hora: 8, acesso: aviso });
    const [a] = chegou as { url?: string; body: string }[];
    assert.equal(a.url, url);
    if (aviso) assert.match(a.body, /O seu plano acaba em 3 dias/);
    if (url === "/boleto/40") assert.match(a.body, /Toque para copiar o código do boleto/);
  }, "2026-12-28");
});
