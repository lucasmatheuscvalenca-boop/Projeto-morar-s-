// A casca do app (barra de baixo, menu) aparece só onde deve, e o número do app vem certo do aviso da Meta. Números inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { precisaCasca } from "../src/lib/casca";
import { numeroDoApp } from "../src/lib/whatsapp";

describe("casca do app", () => {
  test("telas do app têm a casca para quem está liberado", () => {
    for (const c of ["/", "/agenda", "/plano", "/resumo", "/ajustes", "/gestao"]) assert.equal(precisaCasca(true, c), true, c);
  });
  test("boas-vindas, cadastro, site e presente ficam sem a casca", () => {
    for (const c of ["/bem-vindo", "/comecar", "/conheca", "/termos", "/assinar", "/presente/bia"]) assert.equal(precisaCasca(true, c), false, c);
  });
  test("quem não está liberado nunca vê a casca", () => {
    assert.equal(precisaCasca(false, "/"), false);
  });
});

describe("número do app no aviso da Meta", () => {
  const aviso = (n: unknown) => ({ entry: [{ changes: [{ value: { metadata: { display_phone_number: n } } }] }] });
  test("lê o número que vem no aviso", () => {
    assert.equal(numeroDoApp(aviso("5511900000000")), "5511900000000");
    assert.equal(numeroDoApp(aviso("+55 11 90000-0000")), "+55 11 90000-0000");
  });
  test("ignora aviso sem número ou com texto estranho", () => {
    assert.equal(numeroDoApp(aviso(undefined)), null);
    assert.equal(numeroDoApp(aviso("<script>")), null);
    assert.equal(numeroDoApp(aviso(123)), null);
    assert.equal(numeroDoApp(null), null);
    assert.equal(numeroDoApp({ entry: "x" }), null);
  });
});
