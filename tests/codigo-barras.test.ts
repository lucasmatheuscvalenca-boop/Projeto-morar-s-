// O código de barras do boleto desenhado na tela: lido de volta, dá os mesmos 44 dígitos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { larguras } from "../src/lib/codigoBarras";
import { lerBoleto } from "../src/lib/boleto";

const PADRAO = ["00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010"];
// lê as larguras como um leitor faria: começo fino-fino-fino-fino, pares de dígitos, fim largo-fino-fino
function ler(w: number[]): string {
  assert.deepEqual(w.slice(0, 4), [1, 1, 1, 1]);
  assert.deepEqual(w.slice(-3), [3, 1, 1]);
  const meio = w.slice(4, -3);
  let s = "";
  for (let i = 0; i < meio.length; i += 10) {
    const g = meio.slice(i, i + 10);
    const a = g.filter((_, k) => k % 2 === 0).map((x) => (x === 3 ? "1" : "0")).join("");
    const b = g.filter((_, k) => k % 2 === 1).map((x) => (x === 3 ? "1" : "0")).join("");
    s += PADRAO.indexOf(a) + "" + PADRAO.indexOf(b);
  }
  return s;
}

test("código de barras: o desenho lido de volta dá os 44 dígitos (bancário e arrecadação)", () => {
  for (const linha of ["34191.79001 10104.351001 47910.201509 6 16870000064000", "81690000008-3 90001234202-9 70210000000-0 00000000000-0"]) {
    const b = lerBoleto(linha, "2026-12-18")!;
    assert.equal(b.confere, true);
    const w = larguras(b.barras);
    assert.equal(w.reduce((s, x) => s + x, 0), 405);
    assert.equal(ler(w), b.barras);
  }
});

test("código de barras: sem os 44 dígitos, nada", () => {
  assert.deepEqual(larguras("123"), []);
  assert.deepEqual(larguras("3419616870000064000179001010435100479102015X"), []);
});
