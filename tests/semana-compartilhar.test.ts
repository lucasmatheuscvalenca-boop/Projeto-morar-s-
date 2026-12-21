// A semana para compartilhar: o cartão só com porcentagens, sem nenhum valor em reais.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fimDaSemana, semanaSemValores, textoSemValores, type SemanaDados } from "../src/lib/semana";
import { parseMessage } from "../src/lib/parser";

const base: SemanaDados = {
  ini: "2026-11-28", fim: "2026-12-04", total: 300, n: 5, dias: [100, 0, 50, 0, 0, 90, 60], antes: 400,
  cats: [{ cat: "Mercado", valor: 100 }, { cat: "Transporte", valor: 100 }, { cat: "Lazer", valor: 50 }], outras: 50, livre: 1000, porDia: 40, entra: null, contas: [],
};

test("sem valores: a queda em %, os dias em altura e as categorias somando 100", () => {
  const v = semanaSemValores(base)!;
  assert.equal(v.grande, "25%");
  assert.equal(v.frase, "menos gastos que na semana anterior");
  assert.deepEqual(v.dias.map((d) => d.nome), ["sáb", "dom", "seg", "ter", "qua", "qui", "sex"]);
  assert.equal(v.dias.filter((d) => d.maior).length, 1);
  assert.equal(v.cats.reduce((t, c) => t + c.pct, 0), 100);
  assert.deepEqual(v.cats.map((c) => c.cat), ["Mercado", "Transporte", "Lazer", "Outras"]);
  assert.doesNotMatch(JSON.stringify(v) + textoSemValores(v), /R\$|300|400/);
});

test("sem valores: gastou mais ou é a primeira semana, mostra quantos gastos anotou (nunca \"a mais\")", () => {
  const mais = semanaSemValores({ ...base, antes: 100 })!;
  assert.equal(`${mais.grande} ${mais.frase}`, "5 gastos anotados em 4 dias");
  const um = semanaSemValores({ ...base, antes: null, n: 1, total: 10, dias: [0, 0, 0, 0, 0, 0, 10], cats: [{ cat: "Lazer", valor: 10 }], outras: 0 })!;
  assert.equal(`${um.grande} ${um.frase}`, "1 gasto anotado em 1 dia");
  assert.equal(semanaSemValores({ ...base, n: 0, total: 0 }), null);
});

test("a semana que se mostra: a que fechou na sexta, até segunda; depois, os últimos 7 dias", () => {
  assert.equal(fimDaSemana("2026-12-04"), "2026-12-04"); // sexta
  assert.equal(fimDaSemana("2026-12-05"), "2026-12-04");
  assert.equal(fimDaSemana("2026-12-07"), "2026-12-04"); // segunda
  assert.equal(fimDaSemana("2026-12-08"), "2026-12-08"); // terça
  assert.equal(fimDaSemana("2027-01-02"), "2027-01-01"); // vira o ano
});

test("\"compartilhar minha semana\" e \"sem valores\" na conversa", () => {
  for (const t of ["compartilhar minha semana", "minha semana sem valores", "quero compartilhar a semana", "minha semana sem os valores"])
    assert.deepEqual(parseMessage(t, "2026-12-04"), [{ kind: "consulta", tipo: "semana", semValores: true }], t);
  assert.notDeepEqual(parseMessage("resumo da semana", "2026-12-04"), [{ kind: "consulta", tipo: "semana", semValores: true }]);
});
