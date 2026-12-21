// O app aberto no aparelho abre sozinho a versão nova: as regras de quando pode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lerRecarga, linkDeTela, podeRecarregar, temVersaoNova } from "../src/lib/versaoApp";

test("versão nova: só quando o servidor responde outra versão em texto", () => {
  assert.equal(temVersaoNova("a1", "b2"), true);
  assert.equal(temVersaoNova("a1", "a1"), false);
  assert.equal(temVersaoNova("a1", undefined), false);
  assert.equal(temVersaoNova("a1", ""), false);
  assert.equal(temVersaoNova("a1", 2), false);
  assert.equal(temVersaoNova("a1", { versao: "b2" }), false);
  assert.equal(temVersaoNova("a1", "x".repeat(101)), false, "resposta estranha não conta");
  assert.equal(temVersaoNova("dev", "b2"), false, "rodando sem build (desenvolvimento): nunca recarrega");
});

test("cada versão nova abre sozinha uma vez só por aba (sem repetição se o servidor ainda mandar outra)", () => {
  assert.equal(podeRecarregar("b2", null), true);
  assert.equal(podeRecarregar("b2", { versao: "b2", em: 1000 }), false, "já abriu a b2 e continua diferente: não tenta de novo");
  assert.equal(podeRecarregar("c3", { versao: "b2", em: 1000 }), true, "outra versão nova pode na hora");
});

test("o registro da última recarga: qualquer coisa estranha vale como nenhum", () => {
  assert.deepEqual(lerRecarga(JSON.stringify({ versao: "b2", em: 5 })), { versao: "b2", em: 5 });
  assert.equal(lerRecarga(null), null);
  assert.equal(lerRecarga("{"), null);
  assert.equal(lerRecarga(JSON.stringify({ versao: 2, em: 5 })), null);
  assert.equal(lerRecarga(JSON.stringify({ versao: "b2", em: "ontem" })), null);
});

test("troca de tela que pode abrir a versão nova: só outra tela do próprio app", () => {
  const atual = "https://app.exemplo/mes";
  const origem = "https://app.exemplo";
  assert.equal(linkDeTela("/plano", atual, origem), "https://app.exemplo/plano");
  assert.equal(linkDeTela("/mes?m=2027-01", atual, origem), "https://app.exemplo/mes?m=2027-01");
  assert.equal(linkDeTela("#como-usar", atual, origem), null, "abre algo na mesma tela");
  assert.equal(linkDeTela("/mes", atual, origem), null, "a mesma tela");
  assert.equal(linkDeTela("/api/exportar?formato=csv", atual, origem), null, "baixar arquivo");
  assert.equal(linkDeTela("https://outro.exemplo/x", atual, origem), null, "outro site");
  assert.equal(linkDeTela("http://[", atual, origem), null);
});
