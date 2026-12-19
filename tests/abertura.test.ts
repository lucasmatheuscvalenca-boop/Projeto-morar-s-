import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { fundoDaAbertura, imagensDaAbertura, lerNomeDaAbertura, SCRIPT_ABERTURA } from "../src/lib/abertura";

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

// roda o roteirinho do <head> num aparelho de mentira e diz se a abertura foi marcada
function abre(ua: string, instalado: boolean, menosMovimento = false, vistaHoje = false): boolean {
  const attrs = new Map<string, string>();
  const d = new Date();
  const hoje = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  const ambiente = {
    document: { documentElement: { setAttribute: (k: string, v: string) => attrs.set(k, v) } },
    navigator: { userAgent: ua, standalone: undefined },
    matchMedia: (q: string) => ({ matches: q.includes("standalone") ? instalado : q.includes("reduced-motion") ? menosMovimento : false }),
    localStorage: { getItem: () => (vistaHoje ? hoje : null) },
    performance: { now: () => 1234 },
  };
  new Function(...Object.keys(ambiente), SCRIPT_ABERTURA)(...Object.values(ambiente));
  return attrs.get("data-abrindo") === "1";
}

describe("quem vê a abertura (tela embaçada com o anel)", () => {
  const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
  const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  test("no Android nunca: o próprio Android já mostra o ícone enquanto o app carrega", () => {
    assert.equal(abre(ANDROID, true), false, "app instalado");
    assert.equal(abre(ANDROID, false), false, "navegador");
  });
  test("iPad e iPhone com o app instalado: toda vez que abre do zero", () => {
    assert.equal(abre(IPAD, true), true);
    assert.equal(abre(IPAD, true, false, true), true, "mesmo já tendo visto hoje");
  });
  test("no navegador do computador: só a primeira vez do dia", () => {
    assert.equal(abre(PC, false), true);
    assert.equal(abre(PC, false, false, true), false);
  });
  test("quem pediu menos movimento não vê", () => {
    assert.equal(abre(IPAD, true, true), false);
  });
});
