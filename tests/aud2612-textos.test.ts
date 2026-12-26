// Auditoria de 26/12: textos que apareciam pela metade em lugares estreitos.
import test from "node:test";
import assert from "node:assert/strict";
import { nomeNaBarra } from "../src/lib/nomeNaBarra";
import { acessoCurto } from "../src/lib/acesso";

test("nome comprido na barra do lado vira nome e último sobrenome", () => {
  assert.equal(nomeNaBarra("Lara Cristina de Albuquerque Vasconcelos"), "Lara Vasconcelos");
  assert.equal(nomeNaBarra("  Nina   Teste "), "Nina Teste");
  assert.equal(nomeNaBarra("Maximiliano Souza de Albuquerque"), "Maximiliano");
  assert.equal(nomeNaBarra("Bartolomeuzinhozinho"), "Bartolomeuzinhozinho");
});

test("situação da conta em poucas palavras, para a linha de Ajustes", () => {
  const hoje = "2026-12-26";
  const c = (a: object | null) => acessoCurto({ acesso: a } as never, hoje);
  assert.equal(c(null), "sem prazo");
  assert.equal(c({ status: "cortesia", desde: "2026-12-01" }), "sem prazo");
  assert.equal(c({ status: "aguardando", desde: "2026-12-01" }), "em espera");
  assert.equal(c({ status: "pagar", desde: "2026-12-01" }), "falta pagar");
  assert.equal(c({ status: "teste", desde: "2026-12-01", ate: "2026-12-31" }), "grátis até 31/12");
  assert.equal(c({ status: "teste", desde: "2026-12-10", ate: "2027-01-09" }), "grátis até 09/01/27");
  assert.equal(c({ status: "teste", desde: "2026-10-01", ate: "2026-11-01" }), "acabou em 01/11");
  assert.equal(c({ status: "ativa", desde: "2026-12-01", ate: "2026-12-30", assinatura: { id: "x" } }), "pago até 30/12");
  assert.equal(c({ status: "cancelada", desde: "2026-12-01", ate: "2026-12-30" }), "usa até 30/12");
  for (const s of ["teste", "ativa", "cancelada"]) assert.ok(c({ status: s, desde: "2026-01-01", ate: "2027-01-31" }).length <= 20);
});
