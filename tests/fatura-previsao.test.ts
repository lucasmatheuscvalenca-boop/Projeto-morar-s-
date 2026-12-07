// A conta fixa "Cartão de crédito" (a previsão da fatura) e a fatura de verdade não somam duas vezes, e as datas do
// cartão que não existem ("fecha dia 3 e vence dia 2") ganham um aviso. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAll, DEFAULT_SETTINGS, datasDoCartaoEstranhas, diasFechaVence, type Dataset } from "../src/lib/finance";
import { computePlano } from "../src/lib/plano";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fatura-previsao-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];

const HOJE = "2026-12-07";

function dados(cartao: { fechamento: number; vencimento: number; desde: string }, extra: Partial<Dataset> = {}): Dataset {
  const compra = (id: number, conta: string, valor: number) => ({
    id, month: "2026-12", conta, tipo: "Variável" as const, dia: 7, valor, pago: true, noCartao: true, origem: "app", createdAt: "2026-12-07T12:00:00Z",
  });
  return {
    months: [{ key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }, { key: "2027-02", guardado: null }, { key: "2027-03", guardado: null }],
    incomes: ["2026-12", "2027-01", "2027-02", "2027-03"].map((month, i) => ({
      id: i + 1, month, descricao: "Salário", tipo: "Fixo" as const, valorSistema: null, ganhoManual: 3000, status: "Pendente" as const, valorRecebido: null, obs: null, dia: 5, auto: false, ordem: i,
    })),
    recurring: [
      { id: 1, conta: "Cartão de crédito", valor: 650, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 1, ordem: 1 },
      { id: 2, conta: "Aluguel", valor: 900, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 2 },
    ],
    recurringPaid: [],
    bills: [compra(10, "Assinatura de IA", 570), compra(11, "Hospedagem", 120), compra(12, "Encargos do cartão", 7.37)],
    holidays: [],
    settings: { ...DEFAULT_SETTINGS, cartao: { ...cartao, limite: null } },
    ...extra,
  };
}

const mes = (ds: Dataset, key: string, hoje = HOJE) => computeAll(ds, hoje).months.find((m) => m.key === key)!;
const fixa = (ds: Dataset, key: string, hoje = HOJE) => mes(ds, key, hoje).recorrentes.find((r) => r.recurring.conta === "Cartão de crédito");
const fatura = (ds: Dataset, key: string, hoje = HOJE) => mes(ds, key, hoje).avulsas.find((b) => b.fatura)?.valor ?? 0;

test("a fatura de verdade toma o lugar da previsão: o mês conta o maior dos dois, não os dois", () => {
  // fecha 26 e vence 2: as compras do dia 7 vencem em 2/1
  const ds = dados({ fechamento: 26, vencimento: 2, desde: "2026-11-01" });
  assert.equal(fatura(ds, "2027-01"), 697.37);
  assert.equal(fixa(ds, "2027-01"), undefined, "a previsão de 650 sai: a fatura (697,37) já passou dela");
  assert.equal(mes(ds, "2027-01").contas, 697.37 + 900);
  // fevereiro ainda não tem compra: a previsão continua valendo, marcada como previsão
  const fev = fixa(ds, "2027-02")!;
  assert.equal(fev.valor, 650);
  assert.equal(fev.previsaoFatura, 650);
  assert.equal(mes(ds, "2027-02").contas, 650 + 900);
});

test("enquanto a fatura está aberta e menor que a previsão, a previsão conta só o resto", () => {
  const ds = dados({ fechamento: 26, vencimento: 2, desde: "2026-11-01" });
  ds.bills = ds.bills.filter((b) => b.id === 11); // só 120 no cartão
  const jan = fixa(ds, "2027-01")!;
  assert.equal(jan.valor, 530);
  assert.equal(jan.previsaoFatura, 650);
  assert.equal(mes(ds, "2027-01").contas, 650 + 900, "120 da fatura + 530 do resto da previsão");
  // a fatura fechou (26/12): ela é o valor certo e a previsão sai
  assert.equal(fixa(ds, "2027-01", "2026-12-27"), undefined);
  assert.equal(mes(ds, "2027-01", "2026-12-27").contas, 120 + 900);
});

test("fatura fechada sem nenhuma compra anotada: a previsão fica (o app não sabe se ela veio vazia)", () => {
  // fecha 3 e vence 10, cartão valendo desde 1/11: a fatura de dezembro fechou em 3/12 sem compras no app
  const ds = dados({ fechamento: 3, vencimento: 10, desde: "2026-11-01" });
  assert.equal(fixa(ds, "2026-12")!.valor, 650);
  // as compras do dia 7/12 vencem em 10/1: em janeiro, a fatura (697,37) toma o lugar da previsão
  assert.equal(fatura(ds, "2027-01"), 697.37);
  assert.equal(fixa(ds, "2027-01"), undefined);
});

test("fatura paga: a previsão sai; antes do cartão ser cadastrado, a previsão fica como era", () => {
  const ds = dados({ fechamento: 26, vencimento: 2, desde: "2026-11-01" }, { faturasPagas: { "2027-01": true } });
  ds.bills = ds.bills.filter((b) => b.id === 11);
  assert.equal(fixa(ds, "2027-01"), undefined);
  // dezembro: a fatura que vence 2/12 é a primeira que o app conhece (pode ter compras de antes): a previsão fica
  assert.equal(fixa(ds, "2026-12")!.valor, 650);
  const antes = dados({ fechamento: 26, vencimento: 2, desde: "2027-01-10" });
  assert.equal(fixa(antes, "2027-01")!.valor, 650);
  assert.equal(fixa(antes, "2027-01")!.previsaoFatura, undefined, "antes de o cartão valer, é conta fixa comum");
});

test("a previsão paga à mão fica como está, e parcela com nome de cartão não é previsão", () => {
  const ds = dados({ fechamento: 26, vencimento: 2, desde: "2026-11-01" });
  ds.recurringPaid = [{ recurringId: 1, month: "2027-01", pago: true }];
  ds.recurring.push({ id: 3, conta: "Cartão de crédito", valor: 100, inicio: "2026-12-01", parcelas: 3, tipo: "Parcela", dia: 1, ordem: 3 });
  const jan = mes(ds, "2027-01").recorrentes.filter((r) => r.recurring.conta === "Cartão de crédito");
  assert.deepEqual(jan.map((r) => [r.valor, r.pago]), [[650, true], [100, false]]);
});

test("o Plano dos próximos meses também não conta a fatura duas vezes", () => {
  const ds = dados({ fechamento: 26, vencimento: 2, desde: "2026-11-01" });
  const c = computeAll(ds, HOJE);
  const p = computePlano(ds, c, [], 3);
  assert.deepEqual(p.meses.map((x) => [x.key, x.contas]), [["2027-01", 1597.37], ["2027-02", 1550], ["2027-03", 1550]]);
});

test("fecha dia 3 e vence dia 2: a fatura venceria 29 dias depois de fechar, e o app avisa", () => {
  assert.equal(diasFechaVence({ fechamento: 3, vencimento: 2 }), 29);
  assert.equal(datasDoCartaoEstranhas({ fechamento: 3, vencimento: 2 }), true);
  assert.equal(diasFechaVence({ fechamento: 26, vencimento: 2 }), 6);
  assert.equal(diasFechaVence({ fechamento: 3, vencimento: 10 }), 7);
  assert.equal(datasDoCartaoEstranhas({ fechamento: 3, vencimento: 10 }), false);
  assert.equal(datasDoCartaoEstranhas({ fechamento: 25, vencimento: 5 }), false);
  // com essas datas, as compras do dia 7/12 vão para fevereiro; janeiro é antes da primeira fatura que o app conhece
  const ds = dados({ fechamento: 3, vencimento: 2, desde: "2026-12-07" });
  assert.equal(fatura(ds, "2027-02"), 697.37);
  assert.equal(fixa(ds, "2027-02"), undefined, "em fevereiro, não soma mais 650 + 697,37");
  assert.equal(fixa(ds, "2027-01")!.valor, 650);
});

test("pela conversa, datas que não existem ganham o aviso; datas normais, não", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Iara", "iara", "senha-iara-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => { d.comecoFeito = HOJE; d.settings.comecoEm = "2026-11-01"; });
    const a = await runText("meu cartão fecha dia 3 e vence dia 2", { source: "app", today: HOJE });
    assert.match(a.reply, /fecha dia 3 e vence dia 2\. Atenção: assim a fatura só vence 29 dias depois de fechar/);
    // as compras do dia 7 já estão no cartão (foram para a fatura de fevereiro, com as datas erradas)
    await mutate((d) => {
      for (const [i, [conta, valor]] of ([["Assinatura de IA", 570], ["Hospedagem", 120], ["Encargos do cartão", 7.37]] as const).entries())
        d.bills.push({ id: 900 + i, month: "2026-12", conta, tipo: "Variável", dia: 7, valor, pago: true, noCartao: true, origem: "app", createdAt: "2026-12-07T12:00:00Z" });
    });
    const b = await runText("meu cartão fecha dia 26 e vence dia 2", { source: "app", today: HOJE });
    assert.match(b.reply, /Cartão atualizado: fecha dia 26 e vence dia 2 \(antes: fecha dia 3 e vence dia 2\)\./);
    assert.doesNotMatch(b.reply, /Atenção/);
    assert.match(b.reply, /As compras que já estão no cartão ficaram na fatura de janeiro \(vence 02\/01\): R\$\s697,37 em 3 compras\./);
    assert.doesNotMatch(b.reply, /Daqui pra frente/, "quem já anota no cartão não precisa da dica");
  });
});
