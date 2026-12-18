// O painel das assinaturas (Contas fixas): total do mês e do ano, preço que subiu, cobrança repetida e as fixas.
import { test } from "node:test";
import assert from "node:assert/strict";

const HOJE = "2026-12-03";

async function montar(compras: [string, string, number, number][], fixas: { conta: string; valor: number; anual?: boolean }[] = []) {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const d = emptyDoc();
  for (const m of ["2026-09", "2026-10", "2026-11", "2026-12"]) ops.ensureMonth(d, m);
  for (const [mes, conta, valor, dia] of compras) ops.addBill(d, { month: mes, conta, dia, valor, pago: false, noCartao: true, origem: "app" } as never);
  fixas.forEach((f, i) => d.recurring.push({ id: i + 1, conta: f.conta, valor: f.valor, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia: 5, ordem: 1, ...(f.anual ? { anual: true } : {}) } as never));
  return { d, c: computeAll(datasetOf(d), HOJE) };
}

test("painel: as do cartão e as fixas, com o total do mês e do ano", async () => {
  const { painelDeAssinaturas } = await import("../src/lib/assinaturas");
  const { d, c } = await montar(
    [["2026-10", "NETFLIX.COM", 44.9, 3], ["2026-11", "NETFLIX.COM", 44.9, 3], ["2026-12", "Netflix", 44.9, 3], ["2026-11", "Uber", 20, 4], ["2026-12", "Uber", 61, 4]],
    [{ conta: "Spotify", valor: 21.9 }, { conta: "Amazon Prime", valor: 166.8, anual: true }, { conta: "Aluguel", valor: 1300 }],
  );
  const p = painelDeAssinaturas(c, d.recurring, {});
  assert.deepEqual(p.lista.map((a) => [a.nome, a.valor, a.origem]), [["Netflix", 44.9, "cartao"], ["Spotify", 21.9, "fixa"], ["Amazon Prime", 13.9, "fixa"]]);
  assert.equal(p.porMes, 80.7);
  assert.equal(p.porAno, 968.4);
});

test("preço que subiu e cobrança repetida viram aviso (uma vez)", async () => {
  const { painelDeAssinaturas, avisosDeAssinatura } = await import("../src/lib/assinaturas");
  const { d, c } = await montar([
    ["2026-10", "Disney Plus", 33.9, 8], ["2026-11", "Disney Plus", 33.9, 8], ["2026-12", "Disney Plus", 46.9, 8],
    ["2026-11", "Spotify", 21.9, 10], ["2026-12", "Spotify", 21.9, 10], ["2026-12", "Spotify", 21.9, 12],
  ]);
  const p = painelDeAssinaturas(c, d.recurring, {});
  const disney = p.lista.find((a) => a.nome.startsWith("Disney"))!;
  assert.equal(disney.antes, 33.9);
  assert.equal(p.lista.find((a) => a.nome === "Spotify")!.repetida, true);
  const avisos = avisosDeAssinatura(p, {}, "2026-12");
  assert.deepEqual(avisos.map((a) => a.tipo), ["repetida", "subiu"]);
  // depois de "já vi", não volta
  const vistos = Object.fromEntries(avisos.map((a) => [a.chave, { status: "uso" as const, em: "2026-12-03T10:00:00Z" }]));
  assert.equal(avisosDeAssinatura(painelDeAssinaturas(c, d.recurring, vistos), vistos, "2026-12").length, 0);
});
