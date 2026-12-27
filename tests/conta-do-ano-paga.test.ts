// A conta de uma vez por ano cuja deste ano já estava anotada como gasto: é o mesmo dinheiro e conta uma vez só.
// Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ano-pago-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];

import { parseMessage } from "../src/lib/parser";
import { contaNoMes, computeAll } from "../src/lib/finance";
import { livreDoMes } from "../src/lib/diaADia";
import type { Doc } from "../src/lib/store";

const HOJE = "2027-01-10";
let n = 0;
/** Uma pessoa inventada em janeiro de 2027, com salário e aluguel, e o que mais o teste anotar. */
async function pessoa(prepara: (d: Doc) => void, fn: (h: { ano: (frase: string, hoje?: string) => Promise<import("../src/lib/contaDoAno").PassoDoAno>; desfaz: (u: import("../src/lib/store").UndoOp[]) => Promise<void>; livre: (mes?: string) => Promise<number>; doc: () => Promise<Doc> }) => Promise<void>): Promise<void> {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { contaDoAno } = await import("../src/lib/contaDoAno");
  const { datasetOf, ops } = await import("../src/lib/repo");
  const id = (await criarUsuario(`Pessoa ${++n}`, `anopago${n}`, "senha-teste-123")).usuario!.id;
  await comUsuario(id, async () => {
    await mutate((d) => {
      d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.months = ["2026-12", "2027-01"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2027-01", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as Doc["incomes"];
      d.recurring = [{ id: 10, conta: "Aluguel", tipo: "Fixa", dia: 5, valor: 1300, inicio: "2026-10-01", parcelas: null, fim: null, ordem: 1 }] as Doc["recurring"];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      prepara(d);
    });
    await fn({
      ano: async (frase, hoje = HOJE) => {
        const i = parseMessage(frase, hoje);
        assert.equal(i.length, 1);
        assert.equal(i[0].kind, "contaFixa", frase);
        let r!: import("../src/lib/contaDoAno").PassoDoAno;
        await mutate((d) => { r = contaDoAno(d, i[0] as never, hoje); });
        return r;
      },
      desfaz: async (u) => { await mutate((d) => { for (const op of [...u].reverse()) ops.applyUndo(d, op); }); },
      livre: async (mes = "2027-01") => livreDoMes(computeAll(datasetOf(await readDoc()), HOJE).months.find((m) => m.key === mes)!).livre,
      doc: readDoc,
    });
  });
}
const gasto = (d: Doc, conta: string, valor: number, mais: object = {}) => d.bills.push({ id: d.bills.length + 1, month: "2027-01", conta, dia: 8, valor, pago: true, origem: "app", createdAt: "2027-01-08T15:00:00Z", ...mais } as never);
const paga = (d: Doc, id: number, mes: string) => d.recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago);
const doAno = (d: Doc) => d.recurring.filter((r) => r.anual);

test("o IPVA que já estava anotado vira a conta deste ano, paga, e o livre não muda", async () => {
  await pessoa((d) => { gasto(d, "IPVA", 1200); }, async (h) => {
    const antes = await h.livre(), r = await h.ano("IPVA 1.200 todo ano em janeiro"), d = await h.doc();
    assert.equal(await h.livre(), antes);
    assert.equal(d.bills.length, 0);
    assert.equal(doAno(d).length, 1);
    assert.ok(paga(d, doAno(d)[0].id, "2027-01"));
    assert.match(r.line, /A deste ano já está paga, com os R\$\s1\.200,00 que você anotou em 08\/01: não contei de novo\. A próxima é em janeiro de 2028/);
    // a de 2028 continua prevista
    assert.ok(contaNoMes(doAno(d)[0], "2028-01") && !paga(d, doAno(d)[0].id, "2028-01"));
    // a mesma frase de novo não muda nada
    await h.ano("IPVA 1.200 todo ano em janeiro");
    assert.equal(doAno(await h.doc()).length, 1);
    assert.equal(await h.livre(), antes);
  });
});

test("Desfazer devolve o gasto como estava e tira a conta", async () => {
  await pessoa((d) => { gasto(d, "Seguro do carro", 900, { categoria: "Transporte" }); }, async (h) => {
    const era = await h.doc(), livre = await h.livre();
    const r = await h.ano("seguro do carro 900 por ano, em janeiro");
    assert.equal((await h.doc()).recurring.find((x) => x.anual)?.categoria, "Transporte");
    await h.desfaz(r.undo);
    const d = await h.doc();
    assert.deepEqual(d.bills, era.bills);
    assert.deepEqual(d.recurring, era.recurring);
    assert.equal(d.recurringPaid.filter((p) => p.pago).length, 0);
    assert.equal(await h.livre(), livre);
  });
});

test("com o dia já passado e com o nome mais curto, é a mesma conta; a multa do IPVA e o seguro da casa, não", async () => {
  await pessoa((d) => { gasto(d, "Matrícula da escola", 800); }, async (h) => {
    const antes = await h.livre();
    await h.ano("matrícula 800 todo ano em janeiro dia 5");
    assert.equal(await h.livre(), antes);
    assert.equal((await h.doc()).bills.length, 0);
  });
  await pessoa((d) => { gasto(d, "Multa do IPVA", 300); gasto(d, "Seguro da casa", 500); }, async (h) => {
    const antes = await h.livre();
    await h.ano("IPVA 300 todo ano em janeiro");
    await h.ano("seguro do carro 500 por ano em janeiro");
    assert.equal(await h.livre(), antes - 800);
    assert.equal((await h.doc()).bills.length, 2);
  });
});

test("valor diferente: pergunta e não grava nada; cada resposta faz a sua conta", async () => {
  const com600 = (fn: Parameters<typeof pessoa>[1]) => pessoa((d) => { gasto(d, "IPVA", 600); }, fn);
  let botoes: { titulo: string; texto: string }[] = [];
  await com600(async (h) => {
    const antes = await h.livre(), r = await h.ano("IPVA 1.200 todo ano em janeiro");
    assert.match(r.line, /^Você já tem \*R\$\s600,00\* de IPVA anotado em 08\/01\. É a mesma conta\?/);
    assert.equal(r.undo.length, 0);
    assert.equal(doAno(await h.doc()).length, 0);
    assert.equal(await h.livre(), antes);
    botoes = r.botoes!;
    assert.deepEqual(botoes.map((b) => b.titulo), ["É o mesmo", "Foi uma parte", "É outro gasto"]);
    // no WhatsApp cabem 20 letras
    assert.ok(botoes.every((b) => b.titulo.length <= 20));
  });
  // é o mesmo: vale o que ela pagou neste ano, e o valor novo no ano que vem
  await com600(async (h) => {
    const antes = await h.livre();
    await h.ano(botoes[0].texto);
    const d = await h.doc(), r = doAno(d)[0];
    assert.equal(await h.livre(), antes);
    assert.deepEqual([r.conta, r.valor, r.valoresMes, d.bills.length], ["IPVA", 1200, { "2027-01": 600 }, 0]);
  });
  // uma parte: falta o resto
  await com600(async (h) => {
    const antes = await h.livre(), r = await h.ano(botoes[1].texto), d = await h.doc();
    assert.match(r.line, /Você já pagou R\$\s600,00 em 08\/01: faltam \*R\$\s600,00\* neste ano/);
    assert.equal(await h.livre(), antes - 600);
    assert.ok(!paga(d, doAno(d)[0].id, "2027-01"));
  });
  // outro gasto: os dois contam
  await com600(async (h) => {
    const antes = await h.livre();
    await h.ano(botoes[2].texto);
    assert.equal(await h.livre(), antes - 1200);
    assert.equal((await h.doc()).bills.length, 1);
  });
});

test("no cartão, parcelado ou pago em 30/12: o gasto fica onde está e a conta começa no ano que vem", async () => {
  const casos: [string, (d: Doc) => void][] = [
    ["no cartão", (d) => { gasto(d, "IPVA", 1200, { noCartao: true }); }],
    ["no cartão em 3x", (d) => { gasto(d, "IPVA", 1200, { noCartao: true, parcelas: 3 }); }],
    ["em 30/12", (d) => { gasto(d, "IPVA", 1200, { month: "2026-12", dia: 30, createdAt: "2026-12-30T15:00:00Z" }); }],
    ["parcela cadastrada", (d) => { d.recurring.push({ id: 20, conta: "IPVA", tipo: "Fixa", dia: 10, valor: 400, inicio: "2027-01-01", parcelas: 3, fim: null, ordem: 2 } as never); }],
    // o banco já tinha descontado: mexer no gasto mudaria o saldo
    ["antes da conferência do saldo", (d) => { gasto(d, "IPVA", 1200, { createdAt: "2027-01-10T12:00:00Z" }); d.saldos.push({ id: 1, em: "2027-01-10T11:00:00Z", saldo: 3000 } as never); }],
  ];
  for (const [nome, prepara] of casos) await pessoa(prepara, async (h) => {
    const antes = [await h.livre(), await h.livre("2026-12")], era = (await h.doc()).bills;
    const r = await h.ano("IPVA 1.200 todo ano em janeiro"), d = await h.doc();
    assert.deepEqual([await h.livre(), await h.livre("2026-12")], antes, nome);
    assert.deepEqual(d.bills, era, nome);
    assert.equal(doAno(d)[0].inicio, "2028-01-01", nome);
    assert.match(r.line, /A deste ano já está paga, com os R\$\s1\.200,00 que você anotou/, nome);
  });
});

test("dito ainda em 30/12: a de janeiro já está paga", async () => {
  await pessoa((d) => { gasto(d, "IPVA", 1200, { month: "2026-12", dia: 30, createdAt: "2026-12-30T15:00:00Z" }); }, async (h) => {
    const r = await h.ano("IPVA 1.200 todo ano em janeiro", "2026-12-30");
    assert.match(r.line, /A de janeiro já está paga, com os R\$\s1\.200,00 que você anotou em 30\/12/);
    assert.equal(doAno(await h.doc())[0].inicio, "2028-01-01");
  });
});

test("o que ela ia pagar neste mês, com o mesmo valor, também não conta duas vezes", async () => {
  await pessoa((d) => { gasto(d, "IPVA", 1200, { dia: 20, pago: false, previsto: true }); }, async (h) => {
    const antes = await h.livre();
    await h.ano("IPVA 1.200 todo ano em janeiro");
    const d = await h.doc();
    assert.equal(await h.livre(), antes);
    assert.deepEqual([d.bills.length, doAno(d)[0].dia], [0, 20]);
    assert.ok(!paga(d, doAno(d)[0].id, "2027-01"));
  });
});

test("paguei em 30/12 a conta que vence em janeiro: acha a de janeiro, só quando não há dúvida", async () => {
  const { anualDoMesQueVem } = await import("../src/lib/contaDoAno");
  await pessoa(() => {}, async (h) => {
    await h.ano("seguro do carro 1.200 todo ano em janeiro", "2026-12-30");
    const d = await h.doc();
    assert.equal(anualDoMesQueVem(d, "seguro", 1200, "2026-12"), "Seguro do carro de janeiro");
    assert.equal(anualDoMesQueVem(d, "seguro da casa", 1200, "2026-12"), null);
    assert.equal(anualDoMesQueVem(d, "seguro", 90, "2026-12"), null);
    await h.ano("seguro da casa 1.100 todo ano em janeiro", "2026-12-30");
    assert.equal(anualDoMesQueVem(await h.doc(), "seguro", 1200, "2026-12"), null);
  });
});

test("\"já paguei a deste ano\" não entra no nome da conta", () => {
  for (const [frase, desteAno] of [["IPVA 1.200 todo ano em janeiro, já paguei a deste ano", "paga"], ["IPVA 1.200 todo ano em janeiro e já paguei uma parte", "parte"], ["IPVA 1.200 todo ano em janeiro, fora o que já paguei", "fora"], ["IPVA 1.200 todo ano em janeiro", undefined]] as const) {
    const [i] = parseMessage(frase, HOJE) as any[];
    assert.deepEqual([i.kind, i.conta, i.valor, i.anual, i.desteAno], ["contaFixa", "IPVA", 1200, "2027-01", desteAno], frase);
  }
});
