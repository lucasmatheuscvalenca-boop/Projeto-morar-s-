// "Ajuste do livre de <mês>": lançamento que já existe nos dados de quem usou o acerto do livre (o botão saiu do app,
// mas o lançamento fica). Ele não é dinheiro de verdade: o livre bate no centavo, a meta de guardar e a conferência com
// o banco não mudam, e o "desfazer" volta como estava. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "acertar-livre-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const CARTAO = { fechamento: 5, vencimento: 12, limite: null, desde: "2026-10-01" };
const inc = (id: number, month: string, descricao: string, valor: number) => ({
  id, month, descricao, tipo: "Fixo" as const, valorSistema: null, ganhoManual: valor, status: "Recebido" as const, valorRecebido: null, obs: null, auto: false, ordem: id, dia: 5,
});
const noCartao = (id: number, data: string, conta: string, valor: number) => ({
  id, month: data.slice(0, 7), conta, tipo: "Variável" as const, dia: Number(data.slice(8, 10)), valor, pago: true, noCartao: true, forma: "credito", origem: "app", createdAt: `${data}T12:00:00.000Z`,
});
const HOJE = "2026-12-19";

/** O lançamento como o acerto do livre gravava: gasto se o livre estava alto, ganho se estava baixo. */
async function lancarAjuste(d: any, mes: string, dif: number, hoje: string) {
  const { ops } = await import("../src/lib/repo");
  const v = Math.round(Math.abs(dif) * 100) / 100;
  if (v < 0.01) return [];
  const dia = Number(hoje.slice(8, 10));
  const nome = "Ajuste do livre de dezembro";
  if (dif > 0) return ops.addBill(d, { month: mes, conta: nome, valor: v, dia, pago: true, categoria: "Outros", origem: "app", previsto: true });
  return ops.addIncome(d, { month: mes, descricao: nome, tipo: "Outro", valorSistema: null, ganhoManual: v, status: "Recebido", valorRecebido: null, obs: null, dia, jaNaConta: false });
}

async function cenario(nome: string, login: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, login, "senha-pessoa-livre-123");
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

async function montar() {
  const { mutate } = await import("../src/lib/store");
  await mutate((d: any) => {
    d.comecoFeito = "2026-11-01";
    d.settings.comecoEm = "2026-11-01";
    d.settings.cartao = CARTAO;
    d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
    d.incomes = [inc(1, "2026-11", "Salário", 2500), inc(2, "2026-12", "Salário", 2500)];
    d.bills = [
      noCartao(1, "2026-11-03", "Padaria", 40), // fatura de novembro
      noCartao(2, "2026-11-20", "Compra errada", 180.4), // depois de fechar: fatura de dezembro
      noCartao(3, "2026-11-25", "Outra compra errada", 95.25), // fatura de dezembro
      noCartao(4, "2026-12-08", "Mercado", 310), // fatura de dezembro
    ];
    d.seq.income = 2;
    d.seq.bill = 4;
  });
}

async function numeros() {
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { totaisDoApp } = await import("../src/lib/saldo");
  const doc = await readDoc();
  const c = computeAll(doc as any, HOJE);
  const m = (k: string) => c.months.find((x) => x.key === k)!;
  return {
    livreNov: livreDoMes(m("2026-11")).livre,
    livreDez: livreDoMes(m("2026-12")).livre,
    reservaDez: m("2026-12").guardadoPrevisto,
    banco: totaisDoApp(c),
    doc,
  };
}

test("o ajuste do livre (gasto) volta o livre ao valor certo, sem mexer em novembro, na meta nem no banco", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const id = await cenario("Pessoa Livre", "pessoalivre");
  await comUsuario(id, async () => {
    await montar();
    const certo = (await numeros()).livreDez; // o livre que estava certo antes de apagar
    // apaga as duas compras erradas (como a pessoa fez à mão)
    await mutate((d: any) => {
      d.bills = d.bills.filter((b: any) => b.id !== 2 && b.id !== 3);
    });
    const apagado = await numeros();
    assert.equal(Math.round((apagado.livreDez - certo) * 100) / 100, 275.65, "o livre de dezembro subiu o valor das compras");

    // acerta: digita o livre de antes
    const dif = Math.round((apagado.livreDez - certo) * 100) / 100;
    await mutate(async (d: any) => ops.log(d, "app", "Livre de dezembro acertado", await lancarAjuste(d, "2026-12", dif, HOJE)));
    const acertado = await numeros();
    assert.equal(acertado.livreDez, certo, "o livre de dezembro voltou ao valor certo, no centavo");
    assert.equal(acertado.livreNov, apagado.livreNov, "novembro não mudou");
    assert.equal(acertado.reservaDez, apagado.reservaDez, "a meta de guardar não mudou");
    assert.deepEqual(acertado.banco, apagado.banco, "a conferência com o banco não mudou");
    const ajuste = acertado.doc.bills.find((b: any) => /^Ajuste do livre de dezembro$/.test(b.conta));
    assert.ok(ajuste, "o ajuste aparece nos lançamentos com nome claro");
    assert.equal(ajuste!.valor, 275.65);
    assert.equal(ajuste!.dia, 19);

    // desfazer volta como estava
    await mutate((d: any) => ops.undoLast(d));
    const desfeito = await numeros();
    assert.equal(desfeito.livreDez, apagado.livreDez);
    assert.ok(!desfeito.doc.bills.some((b: any) => /^Ajuste do livre/.test(b.conta)));
  });
});

test("o ajuste do livre (ganho) sobe o livre sem mexer na meta de guardar nem no banco", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const id = await cenario("Pessoa Livre Baixo", "pessoalivrebaixo");
  await comUsuario(id, async () => {
    await montar();
    const antes = await numeros();
    const certo = Math.round((antes.livreDez + 120.37) * 100) / 100;
    await mutate((d: any) => lancarAjuste(d, "2026-12", Math.round((antes.livreDez - certo) * 100) / 100, HOJE));
    const depois = await numeros();
    assert.equal(depois.livreDez, certo, "o livre subiu exatamente o que faltava");
    assert.equal(depois.reservaDez, antes.reservaDez, "a meta de guardar (30% do que entrou) não cresce com o ajuste");
    assert.deepEqual(depois.banco, antes.banco, "não entrou dinheiro no banco");
    const ganho = depois.doc.incomes.find((i: any) => i.descricao === "Ajuste do livre de dezembro");
    assert.ok(ganho);
    assert.equal(ganho!.jaNaConta, false);
  });
});
