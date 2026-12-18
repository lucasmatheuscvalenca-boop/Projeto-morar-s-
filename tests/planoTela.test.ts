import { test } from "node:test";
import assert from "node:assert/strict";
import { barrasDosMeses, dividirMetas, fraseMesesNoVermelho, frasesDasParcelas, lista } from "../src/lib/planoTela";

test("Plano (tela): a barra de cada mês é proporcional ao maior valor e marca a falta", () => {
  const b = barrasDosMeses([4000, 2000, -1000, 0, 10]);
  assert.deepEqual(b.map((x) => x.largura), [100, 50, 25, 0, 3]);
  assert.deepEqual(b.map((x) => x.negativa), [false, false, true, false, false]);
  // tudo zerado (conta nova): nenhuma barra, sem dividir por zero
  assert.deepEqual(barrasDosMeses([0, 0]), [{ largura: 0, negativa: false }, { largura: 0, negativa: false }]);
  // só meses negativos: a maior falta ocupa a linha toda
  assert.deepEqual(barrasDosMeses([-500, -250]).map((x) => x.largura), [100, 50]);
  assert.deepEqual(barrasDosMeses([]), []);
});

test("Plano (tela): frase dos meses em que as contas passam do que entra", () => {
  const m = (key: string, sobra: number) => ({ key, sobra });
  assert.equal(fraseMesesNoVermelho([m("2027-01", 100), m("2027-02", 0)]), null);
  assert.equal(fraseMesesNoVermelho([m("2027-01", 100), m("2027-03", -1)]), "Em mar as contas passam do que entra.");
  assert.equal(fraseMesesNoVermelho([m("2027-01", -5), m("2027-02", 9), m("2027-03", -1), m("2027-04", -1)]), "Em jan, mar e abr as contas passam do que entra.");
  assert.equal(fraseMesesNoVermelho([m("2027-01", -5), m("2027-02", -9)]), "Em todos estes meses as contas passam do que entra.");
  assert.equal(lista(["a", "b"]), "a e b");
});

test("Plano (tela): parcelas que acabam viram frases, e o resto é contado", () => {
  const p = (conta: string, valor: number, ultima: string, libera: string) => ({ conta, valor, ultima, libera, parcelas: 10 });
  const r = frasesDasParcelas([p("Celular", 189, "2027-08", "2027-09"), p("Geladeira", 240, "2027-12", "2028-01"), p("Sofá", 90, "2027-12", "2028-01")]);
  assert.equal(r.frases.length, 2);
  assert.equal(r.resto, 1);
  assert.equal(r.frases[0].conta, "Celular");
  assert.equal(r.frases[0].acaba, "ago/27");
  assert.equal(r.frases[0].libera, "set/27");
  assert.match(r.frases[0].valor, /^R\$\s189,00$/);
  // virada de ano: acaba em dezembro, sobra a partir de janeiro do ano seguinte
  assert.equal(r.frases[1].acaba, "dez/27");
  assert.equal(r.frases[1].libera, "jan/28");
  assert.deepEqual(frasesDasParcelas([]), { frases: [], resto: 0 });
});

test("Plano (tela): muitas metas mostram 4 e guardam o resto; uma a mais não esconde nada", () => {
  assert.deepEqual(dividirMetas([1, 2, 3]), { visiveis: [1, 2, 3], resto: [] });
  assert.deepEqual(dividirMetas([1, 2, 3, 4, 5]), { visiveis: [1, 2, 3, 4, 5], resto: [] });
  assert.deepEqual(dividirMetas([1, 2, 3, 4, 5, 6]), { visiveis: [1, 2, 3, 4], resto: [5, 6] });
});

test("A dois: quanto cada um pagou das contas da casa no mês (só o mês pedido)", async () => {
  const { pagoNoMes } = await import("../src/lib/casa");
  const item = (id: string, pagou: string, valor: number, data: string) => ({ id, descricao: id, valor, pagou, doOutro: valor / 2, data, por: pagou });
  const casa = {
    itens: [item("a", "eu", 1800, "2026-12-05"), item("b", "eu", 120.1, "2026-12-08"), item("c", "ela", 164, "2026-12-10"), item("d", "ela", 99, "2026-11-30")],
    acertos: [],
  };
  assert.deepEqual(pagoNoMes(casa, "2026-12"), { eu: 1920.1, ela: 164 });
  assert.deepEqual(pagoNoMes(casa, "2027-01"), {});
});
