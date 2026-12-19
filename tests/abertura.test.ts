import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { fundoDaAbertura, imagensDaAbertura, lerNomeDaAbertura } from "../src/lib/abertura";

describe("tela de abertura do app instalado (a tela Início embaçada)", () => {
  test("cada aparelho pega a foto do seu formato", () => {
    assert.equal(fundoDaAbertura(1640, 2360, 2, "escuro"), "ipad-pe-escuro.png");
    assert.equal(fundoDaAbertura(2360, 1640, 2, "claro"), "ipad-deitado-claro.png");
    assert.equal(fundoDaAbertura(1488, 2266, 2, "claro"), "ipad-pe-claro.png", "iPad mini também é iPad");
    assert.equal(fundoDaAbertura(1179, 2556, 3, "claro"), "celular-pe-claro.png");
    assert.equal(fundoDaAbertura(2556, 1179, 3, "escuro"), "celular-deitado-escuro.png");
    assert.equal(fundoDaAbertura(640, 1136, 2, "claro"), "celular-pe-claro.png");
  });
  test("toda imagem pedida pelo aparelho tem a sua foto guardada (senão a publicação quebra)", () => {
    const lista = imagensDaAbertura();
    assert.ok(lista.length > 40);
    for (const i of lista) {
      const a = lerNomeDaAbertura(i.url.split("/").pop()!);
      assert.ok(a, i.url);
      const foto = path.join(process.cwd(), "src/lib/abertura-fundos", fundoDaAbertura(a.largura, a.altura, a.densidade, a.tema));
      assert.ok(existsSync(foto), foto);
    }
  });
  test("o tema da imagem segue o do aparelho", () => {
    for (const i of imagensDaAbertura()) {
      const escuro = i.url.endsWith("-escuro.png");
      assert.equal(i.media.includes("prefers-color-scheme: dark"), escuro, i.url);
    }
  });
});
