// O extrato colado com dinheiro que voltou e contas fixas de nome parecido (dados inventados):
// - o Pix reembolsado no mesmo dia (e a compra com estorno do mesmo valor) não vira gasto;
// - o estorno de parte de uma compra vira dinheiro de volta (não é ganho), uma vez só, mesmo colando de novo;
// - o "Plano de celular" de R$ 45 não marca paga a conta "Telefone" de R$ 1.000 (o nome parecido não basta: o
//   valor também); com o valor perto, marca.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "extrato-estorno-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const HOJE = "2026-12-21";
const espera = () => new Promise((r) => setTimeout(r, 5));

const EXTRATO = [
  "Extrato da conta Banco Teste, de 1 a 20 de dezembro",
  "01/12/2026 Reembolso pelo Pix de Loja Azul +42,50",
  "01/12/2026 Estorno da compra Taxi Rapido +4,98",
  "01/12/2026 Pix enviado para Loja Azul -42,50",
  "01/12/2026 Compra no débito Taxi Rapido -4,98",
  "02/12/2026 Estorno da compra Taxi Rapido +1,93",
  "02/12/2026 Compra no débito Taxi Rapido -6,91",
  "03/12/2026 Compra no débito Padaria Sol -12,00",
  "05/12/2026 Débito automático Plano de celular Operadora X -45,00",
  "06/12/2026 Pagamento de conta Internet Fibra -99,90",
].join("\n");

async function montar(nome: string, login: string, telefone = 1000) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const r = await criarUsuario(nome, login, "senha-extrato-estorno-123");
  assert.ok(r.usuario, r.erro);
  const id = r.usuario!.id;
  await comUsuario(id, () =>
    mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-11");
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null } as never);
      ops.addRecurring(d, { conta: "Telefone", valor: telefone, dia: 10, inicio: "2026-11-01", parcelas: 10, tipo: "Fixa", categoria: null } as never);
      ops.addRecurring(d, { conta: "Internet", valor: 100, dia: 6, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", categoria: null } as never);
    }),
  );
  return id;
}

const pagaEmDez = (doc: any, conta: string) => {
  const r = doc.recurring.find((x: any) => x.conta === conta);
  return doc.recurringPaid.some((p: any) => p.recurringId === r.id && p.month === "2026-12" && p.pago);
};

test("comparar: a compra que voltou inteira sai; o estorno sem a compra fica como dinheiro de volta", async () => {
  const { compararComAnotados } = await import("../src/lib/extrato");
  const l = (data: string, descricao: string, valor: number, entrada = false) => ({ data, descricao, valor, entrada });
  const r = compararComAnotados(
    [
      l("2026-12-01", "Reembolso Pagar Teste", 59.9, true),
      l("2026-12-01", "Pix Pagar Teste", 59.9),
      // sem nome no estorno: vale o mesmo valor até 2 dias depois
      l("2026-12-04", "Estorno de compra", 30, true),
      l("2026-12-03", "Loja Verde", 30),
      // o mesmo valor, mas outra loja: não anula
      l("2026-12-05", "Estorno Cinema Lua", 18, true),
      l("2026-12-05", "Livraria Sol", 18),
      // estorno de parte: fica como dinheiro de volta
      l("2026-12-07", "Estorno Taxi Rapido", 1.59, true),
      l("2026-12-07", "Taxi Rapido", 8.92),
    ],
    HOJE,
    [],
    [],
  );
  assert.deepEqual(r.voltaram.map((x) => x.descricao).sort(), ["Loja Verde", "Pix Pagar Teste"]);
  assert.deepEqual(r.novos.map((x) => x.descricao).sort(), ["Livraria Sol", "Taxi Rapido"]);
  assert.deepEqual(r.estornos.map((x) => `${x.descricao} ${x.valor}`).sort(), ["Estorno Cinema Lua 18", "Estorno Taxi Rapido 1.59"]);
});

test("extrato colado: reembolso e estorno não viram gasto, Telefone não é pago pelo plano de celular", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const id = await montar("Pessoa Estorno", "pessoaestorno");
  await comUsuario(id, async () => {
    const r = await runText(EXTRATO, { source: "app", today: HOJE });
    assert.match(r.reply, /dinheiro voltou/, r.reply);
    assert.match(r.reply, /Loja Azul/, r.reply);
    assert.doesNotMatch(r.reply, /pagas este mês: .*Telefone/, r.reply);
    const doc = await readDoc();
    const dez = doc.bills.filter((b: any) => b.month === "2026-12");
    assert.ok(!dez.some((b: any) => /loja azul/i.test(b.conta)), "o Pix reembolsado não é gasto");
    assert.ok(!dez.some((b: any) => /taxi/i.test(b.conta) && b.valor === 4.98), "a compra com estorno do mesmo valor não é gasto");
    assert.ok(dez.some((b: any) => /taxi/i.test(b.conta) && b.valor === 6.91), "a outra corrida entrou");
    assert.ok(dez.some((b: any) => /padaria sol/i.test(b.conta) && b.valor === 12), "a padaria entrou");
    const volta = doc.incomes.filter((i: any) => i.month === "2026-12" && /^Estorno/i.test(i.descricao));
    assert.deepEqual(volta.map((i: any) => i.ganhoManual), [1.93], "só o estorno sem a compra vira dinheiro de volta");
    assert.ok(!doc.incomes.some((i: any) => i.month === "2026-12" && [42.5, 4.98].includes(i.ganhoManual)), "o que anulou a compra não vira ganho");
    assert.equal(pagaEmDez(doc, "Telefone"), false, "R$ 45 não paga a conta de R$ 1.000");
    assert.equal(pagaEmDez(doc, "Internet"), true, "R$ 99,90 paga a internet de R$ 100");
    // o dinheiro que voltou volta inteiro para o livre: não entra na meta de guardar
    const m = computeAll(datasetOf(doc), HOJE).months.find((v: any) => v.key === "2026-12")!;
    assert.equal(m.guardadoPrevisto, Math.round(3000 * doc.settings.metaGuardar * 100) / 100);
    await espera();

    // colar o mesmo extrato de novo não duplica nada
    await runText(EXTRATO, { source: "app", today: HOJE });
    const doc2 = await readDoc();
    assert.equal(doc2.incomes.filter((i: any) => i.month === "2026-12" && /^Estorno/i.test(i.descricao)).length, 1);
    assert.equal(doc2.bills.filter((b: any) => b.month === "2026-12").length, dez.length);
  });
});

test("extrato colado: com o valor perto, o plano de celular paga a conta Telefone", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const id = await montar("Pessoa Celular", "pessoacelular", 50);
  await comUsuario(id, async () => {
    const r = await runText(EXTRATO, { source: "app", today: HOJE });
    assert.match(r.reply, /pagas este mês: .*Telefone/, r.reply);
    assert.equal(pagaEmDez(await readDoc(), "Telefone"), true);
  });
});

test("várias linhas numa mensagem: a linha 'apaga o gasto' apaga, não vira gasto novo", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { parseMessage } = await import("../src/lib/parser");
  const { ops } = await import("../src/lib/repo");
  const msg = "apaga o gasto Pix Loja Azul de 42,50\nrecebi 3,52 de estorno do taxi\ngastei 6,91 no taxi";
  assert.deepEqual(parseMessage(msg, HOJE).map((i) => i.kind), ["apagar", "recebimento", "gasto"]);
  const id = await montar("Pessoa Linhas", "pessoalinhas");
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      ops.addBill(d, { month: "2026-12", conta: "Pix Loja Azul", dia: 1, valor: 42.5, pago: true, origem: "extrato" } as never);
    });
    const r = await runText(msg, { source: "app", today: HOJE });
    assert.match(r.reply, /Apaguei/, r.reply);
    const doc = await readDoc();
    const dez = doc.bills.filter((b: any) => b.month === "2026-12");
    assert.ok(!dez.some((b: any) => b.valor === 42.5), "o Pix da Loja Azul saiu e nada de 42,50 entrou no lugar");
    assert.ok(dez.some((b: any) => /taxi/i.test(b.conta) && b.valor === 6.91), "o gasto da última linha entrou");
    assert.ok(doc.incomes.some((i: any) => i.month === "2026-12" && /^Estorno/i.test(i.descricao) && i.ganhoManual === 3.52), "o estorno voltou para o livre");
  });
});
