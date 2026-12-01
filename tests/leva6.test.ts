// Leva 6: vários cartões, forma de pagamento (pix, débito, crédito…), banco e marcas.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leva6-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-04";

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

test("Forma, banco e cartão saem da frase", async () => {
  const { lerMeio } = await import("../src/lib/parser");
  const { fold } = await import("../src/lib/text");
  assert.deepEqual(lerMeio(fold("mercado 80 no pix")), { forma: "pix" });
  assert.deepEqual(lerMeio(fold("farmácia 32 no débito do Nubank")), { forma: "debito", banco: "Nubank" });
  assert.equal(lerMeio(fold("almoço 41,60 no cartão do Itaú")).cartao, "Itaú");
  assert.equal(lerMeio(fold("pão 9 em dinheiro")).forma, "dinheiro");
  assert.equal(lerMeio(fold("almoço 28 no vr")).forma, "vr");
  assert.deepEqual(lerMeio(fold("almoço 28")), {});
});

test("Marcas conhecidas ganham cor e letra; o resto fica com o ícone da categoria", async () => {
  const { marcaDe } = await import("../src/lib/marcas");
  assert.equal(marcaDe("Uber para o trabalho")?.nome, "Uber");
  assert.equal(marcaDe("iFood sexta")?.nome, "iFood");
  assert.equal(marcaDe("Fatura Itaú")?.nome, "Itaú");
  assert.equal(marcaDe("Padaria do bairro"), null);
  assert.equal(marcaDe("Maximiliano"), null);
});

test("Dois cartões: cada um com a sua fatura, a sua data e a sua marca de paga", async () => {
  const { computeAll, listaCartoes, chaveFaturaPaga } = await import("../src/lib/finance");
  const { emptyDoc } = await import("../src/lib/store");
  const { datasetOf } = await import("../src/lib/repo");
  const d = emptyDoc();
  d.settings.comecoEm = "2026-11-01";
  d.months = ["2026-11", "2026-12", "2027-01", "2027-02"].map((key) => ({ key, guardado: null }));
  d.settings.cartao = { nome: "Nubank", fechamento: 5, vencimento: 12, limite: 3000, desde: "2026-11-01" };
  d.settings.cartoes = [{ id: "cit", nome: "Itaú", fechamento: 25, vencimento: 3, limite: null, desde: "2026-11-01" }];
  const base = { tipo: "Variável" as const, pago: true, noCartao: true, forma: "credito" as const, origem: "app", createdAt: "2026-12-01T12:00:00Z" };
  d.bills.push(
    { ...base, id: 1, month: "2026-12", conta: "Mercado", valor: 200, dia: 2 },
    { ...base, id: 2, month: "2026-12", conta: "Uber", valor: 50, dia: 2, cartaoId: "cit" },
    { ...base, id: 3, month: "2026-12", conta: "Cinema", valor: 70, dia: 3, cartaoId: "sumiu" },
  );
  assert.deepEqual(listaCartoes(d.settings).map((c) => c.id), ["principal", "cit"]);
  const c = computeAll(datasetOf(d), T);
  // Nubank fecha dia 5: compras de 2 e 3/12 vencem em 12/12; Itaú fecha 25 e vence 3: compra de 2/12 vence 3/01
  const dez = c.months.find((m) => m.key === "2026-12")!;
  const jan = c.months.find((m) => m.key === "2027-01")!;
  assert.equal(dez.fatura?.valor, 270); // o cartão que sumiu cai no principal
  assert.equal(dez.faturasExtras[0].valor, 0); // a do Itaú de dezembro está vazia
  assert.equal(jan.faturasExtras[0].cartaoId, "cit");
  assert.equal(jan.faturasExtras[0].valor, 50);
  assert.equal(jan.faturasExtras[0].vence, "2027-01-03");
  assert.equal(dez.avulsas.find((b) => b.fatura)?.conta, "Fatura Nubank");
  const linhaItau = jan.avulsas.find((b) => b.fatura && b.cartaoId === "cit");
  assert.equal(linhaItau?.conta, "Fatura Itaú");
  assert.ok(linhaItau!.id < 0 && linhaItau!.id !== jan.avulsas.find((b) => b.fatura && b.cartaoId === "principal")?.id);
  assert.equal(c.overview.cartaoEmAberto, 320);
  // pagar a do Itaú não marca a do Nubank
  d.faturasPagas[chaveFaturaPaga("2027-01", "cit")] = true;
  const c2 = computeAll(datasetOf(d), T);
  assert.equal(c2.months.find((m) => m.key === "2027-01")!.faturasExtras[0].pago, true);
  assert.equal(c2.months.find((m) => m.key === "2026-12")!.fatura?.pago, false);
  assert.equal(c2.overview.cartaoEmAberto, 270);
});

test("Pela conversa: segundo cartão pelo nome e gasto no cartão certo", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  await comUsuario(await pessoa("Lia"), async () => {
    await mutate((d) => { d.comecoFeito = T; d.settings.comecoEm = "2026-11-01"; });
    await runText("meu cartão fecha dia 5 e vence dia 12", { source: "app", today: T });
    const a = await runText("meu cartão do Itaú fecha dia 25 e vence dia 3", { source: "app", today: T });
    assert.match(a.reply, /Cartão \*Itaú\*: fecha dia 25 e vence dia 3/);
    const d1 = await readDoc();
    assert.equal(d1.settings.cartao?.fechamento, 5);
    assert.equal(d1.settings.cartoes?.[0].nome, "Itaú");
    const b = await runText("almoço 41,60 no cartão do Itaú", { source: "app", today: T });
    assert.match(b.reply, /cartão Itaú/);
    const c = await runText("farmácia 32 no pix", { source: "app", today: T });
    assert.match(c.reply, /pix/i);
    const d2 = await readDoc();
    const almoco = d2.bills.find((x) => /almo/i.test(x.conta))!;
    assert.equal(almoco.cartaoId, d1.settings.cartoes?.[0].id);
    assert.equal(almoco.noCartao, true);
    assert.equal(almoco.forma, "credito");
    const farm = d2.bills.find((x) => /farm/i.test(x.conta))!;
    assert.equal(farm.forma, "pix");
    assert.ok(!farm.noCartao);
  });
});
