// Quais extratos o começo pede: três no mínimo e sem máximo. Do dia 10 em diante, o do mês de agora faz parte; antes
// disso, os três que já fecharam (e o de agora também, se a pessoa já gastou alguma coisa). Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mesesDoComeco, mesesPorExtenso, mesesQueFaltam, passosDoComeco, seJaGastou } from "../src/lib/comeco";

test("antes do dia 10 pede os três meses que fecharam; do dia 10 em diante, o de agora e os dois anteriores", () => {
  for (const [hoje, meses] of [
    ["2026-12-01", ["2026-11", "2026-10", "2026-09"]], ["2026-12-09", ["2026-11", "2026-10", "2026-09"]],
    ["2026-12-10", ["2026-12", "2026-11", "2026-10"]], ["2026-12-31", ["2026-12", "2026-11", "2026-10"]],
    ["2027-01-02", ["2026-12", "2026-11", "2026-10"]], ["2027-01-10", ["2027-01", "2026-12", "2026-11"]], ["2027-02-28", ["2027-02", "2027-01", "2026-12"]],
  ] as const) assert.deepEqual(mesesDoComeco(hoje), meses, hoje);
  assert.match(mesesPorExtenso(mesesDoComeco("2027-01-02"), "2027-01-02"), /dezembro[\s\S]*novembro[\s\S]*outubro/);
  assert.doesNotMatch(mesesPorExtenso(mesesDoComeco("2027-01-02"), "2027-01-02"), /até hoje/);
  assert.match(seJaGastou("2027-01-02"), /Se já gastou alguma coisa em \*janeiro\*, mande o deste mês também/);
  assert.equal(seJaGastou("2027-01-10"), "");
});

test("o que falta: três quaisquer servem, desde que o de agora venha a partir do dia 10; mais meses nunca atrapalham", () => {
  const doze = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);
  assert.deepEqual(mesesQueFaltam([], "2026-12-23"), ["2026-12", "2026-11", "2026-10"]);
  assert.deepEqual(mesesQueFaltam(["2026-12"], "2026-12-23"), ["2026-11", "2026-10"]);
  assert.deepEqual(mesesQueFaltam(["2026-12", "2026-08", "2026-07"], "2026-12-23"), []);
  assert.deepEqual(mesesQueFaltam(["2026-09", "2026-10", "2026-11"], "2026-12-23"), ["2026-12"]);
  assert.deepEqual(mesesQueFaltam(["2026-09", "2026-10", "2026-11"], "2026-12-09"), []);
  assert.deepEqual(mesesQueFaltam(["2026-10", "2026-11"], "2026-12-09"), ["2026-09"]);
  for (const h of ["2026-12-09", "2026-12-23"]) assert.deepEqual(mesesQueFaltam(doze, h), [], h);
});

test("o pedido do primeiro passo fala o mínimo e que pode mais, sem limite", () => {
  const vazio = { recurring: [], settings: {}, saldos: [], incomes: [] } as never;
  const p = (hoje: string) => passosDoComeco(vazio, undefined, hoje)[0].pedido;
  assert.match(p("2026-12-23"), /\*dezembro\* \(até hoje\), \*novembro\* e \*outubro\*[\s\S]*3 meses no mínimo[\s\S]*até o ano inteiro/);
  assert.match(p("2027-01-03"), /\*dezembro\*[\s\S]*Se já gastou alguma coisa em \*janeiro\*/);
});
