// A folha da conversa no iPad: sem teclado fica no meio; com o teclado, cabe no pedaço visível da tela.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { encaixeNoTeclado } from "../src/lib/conversaTeclado";

describe("conversa no iPad: encaixe acima do teclado", () => {
  test("sem teclado não mexe na folha", () => {
    assert.equal(encaixeNoTeclado({ alturaTela: 1180, alturaVisivel: 1180, deslocamento: 0, zoom: 1 }), null);
  });
  test("barra pequena de teclado físico não conta como teclado", () => {
    assert.equal(encaixeNoTeclado({ alturaTela: 820, alturaVisivel: 765, deslocamento: 0, zoom: 1 }), null);
  });
  test("iPad deitado com teclado: a folha ocupa o que sobrou", () => {
    assert.deepEqual(encaixeNoTeclado({ alturaTela: 820, alturaVisivel: 400, deslocamento: 0, zoom: 1 }), { topo: 8, altura: 384 });
  });
  test("se o aparelho empurrou a tela, a folha acompanha a parte visível", () => {
    assert.deepEqual(encaixeNoTeclado({ alturaTela: 1180, alturaVisivel: 820, deslocamento: 140.4, zoom: 1 }), { topo: 148, altura: 804 });
  });
  test("tela ampliada com os dedos não é teclado", () => {
    assert.equal(encaixeNoTeclado({ alturaTela: 1180, alturaVisivel: 590, deslocamento: 200, zoom: 2 }), null);
  });
  test("valores estranhos não quebram", () => {
    assert.equal(encaixeNoTeclado({ alturaTela: 0, alturaVisivel: 0, deslocamento: 0, zoom: 1 }), null);
    assert.deepEqual(encaixeNoTeclado({ alturaTela: 700, alturaVisivel: 150, deslocamento: -3, zoom: 1 }), { topo: 8, altura: 200 });
  });
});
