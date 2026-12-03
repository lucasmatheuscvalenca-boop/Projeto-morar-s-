// Assinaturas no cartão: o que se repete todo mês nas faturas com valor parecido; o resto fica de fora.
import { test } from "node:test";
import assert from "node:assert/strict";

const HOJE = "2026-12-03";

async function montar(compras: [string, string, number][], fixas: string[] = []) {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const d = emptyDoc();
  for (const m of ["2026-09", "2026-10", "2026-11", "2026-12"]) ops.ensureMonth(d, m);
  let dia = 1;
  for (const [mes, conta, valor] of compras) ops.addBill(d, { month: mes, conta, dia: (dia++ % 27) + 1, valor, pago: false, noCartao: true, origem: "app" } as never);
  for (const conta of fixas) d.recurring.push({ id: d.recurring.length + 1, conta, valor: 99, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia: 5, ordem: 1 } as never);
  return { d, c: computeAll(datasetOf(d), HOJE) };
}

test("acha as assinaturas e deixa de fora Uber, compra única e conta fixa", async () => {
  const { assinaturasDoCartao } = await import("../src/lib/assinaturas");
  const { c } = await montar([
    ["2026-10", "NETFLIX.COM", 44.9], ["2026-11", "NETFLIX.COM", 44.9], ["2026-12", "Netflix", 44.9],
    ["2026-11", "SPOTIFY P1A2B3", 21.9], ["2026-12", "Spotify", 23.9],
    ["2026-10", "Uber", 18.4], ["2026-10", "Uber", 32], ["2026-10", "Uber", 9.9], ["2026-11", "Uber", 25], ["2026-12", "Uber", 61],
    ["2026-12", "Loja de roupa", 199.9],
    ["2026-11", "SMART FIT", 119.9], ["2026-12", "SMART FIT", 119.9],
    ["2026-09", "Jornal antigo", 12], ["2026-10", "Jornal antigo", 12],
  ], ["Smart Fit"]);
  const r = assinaturasDoCartao(c, { fixas: ["Smart Fit"], respostas: {}, hoje: HOJE });
  assert.deepEqual(r.map((a) => [a.nome, a.valor, a.meses]), [["Netflix", 44.9, 3], ["Spotify", 23.9, 2]]);
});

test("respondeu: 'ainda uso' some por 6 meses; 'cancelei' some até cobrar de novo", async () => {
  const { assinaturasDoCartao } = await import("../src/lib/assinaturas");
  const { c } = await montar([["2026-11", "Netflix", 44.9], ["2026-12", "Netflix", 44.9]]);
  const base = { fixas: [], hoje: HOJE };
  assert.equal(assinaturasDoCartao(c, { ...base, respostas: {} }).length, 1);
  assert.equal(assinaturasDoCartao(c, { ...base, respostas: { "a:netflix": { status: "uso", em: "2026-12-02T10:00:00Z" } } }).length, 0);
  assert.equal(assinaturasDoCartao(c, { ...base, hoje: "2027-07-01", respostas: { "a:netflix": { status: "uso", em: "2026-12-02T10:00:00Z" } } }).length, 1, "depois de 6 meses pergunta de novo");
  assert.equal(assinaturasDoCartao(c, { ...base, respostas: { "a:netflix": { status: "cancelei", em: "2026-12-02T10:00:00Z" } } }).length, 0);
  const { c: c2 } = await montar([["2026-11", "Netflix", 44.9], ["2026-12", "Netflix", 44.9]]);
  assert.equal(assinaturasDoCartao(c2, { ...base, respostas: { "a:netflix": { status: "cancelei", em: "2026-11-02T10:00:00Z" } } }).length, 1, "cancelou em novembro e cobrou em dezembro: pergunta de novo");
});

test("o nome da maquininha não atrapalha", async () => {
  const { chaveAssinatura } = await import("../src/lib/assinaturas");
  assert.equal(chaveAssinatura("PAG*JornalDigital 123"), chaveAssinatura("pag * jornaldigital"));
  assert.equal(chaveAssinatura("NETFLIX.COM"), "a:netflix");
});
