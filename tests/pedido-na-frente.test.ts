import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMessage } from "../src/lib/parser";

const T = "2026-12-12";
const um = (t: string) => {
  const r = parseMessage(t, T);
  assert.equal(r.length, 1, t);
  return r[0] as { kind: string; valor?: number; descricao?: string; de?: string; destino?: string };
};

test("o pedido na frente não entra no nome do gasto", () => {
  const casos: [string, string, number][] = [
    ["anota uber 32,50 dia 3/12", "Uber", 32.5],
    ["anota aí 20 de pão", "Pão", 20],
    ["anote: mercado 80", "Mercado", 80],
    ["pode anotar 33 de feira", "Feira", 33],
    ["quero anotar 12 de bala", "Bala", 12],
    ["anota pra mim 40 de gasolina", "Gasolina", 40],
    ["registra 25 farmácia", "Farmácia", 25],
    ["lança uber 12", "Uber", 12],
    ["coloca 18 no lanche", "Lanche", 18],
    ["põe 22 de estacionamento", "Estacionamento", 22],
    ["adiciona 13 de suco", "Suco", 13],
    ["marca 15 de sorvete", "Sorvete", 15],
    ["bota mercado 120 dia 8", "Mercado", 120],
    ["anota que gastei 60 no japa", "Japa", 60],
  ];
  for (const [frase, nome, valor] of casos) {
    const r = um(frase);
    assert.equal(r.kind, "gasto", frase);
    assert.equal(r.descricao, nome, frase);
    assert.equal(r.valor, valor, frase);
  }
  assert.equal(um("anota que recebi 100 do João").de, "João");
});

test("o que se compra com nome parecido com o pedido continua inteiro", () => {
  assert.equal(um("bota nova 200").descricao, "Bota nova");
  assert.equal(um("bota de couro 300").descricao, "Bota de couro");
  assert.equal(um("lança perfume 40").descricao, "Lança perfume");
  assert.equal(um("guarda roupa 800").descricao, "Guarda roupa");
  assert.equal(um("guarda-chuva 45").descricao, "Guarda-chuva");
});

test("pedir para guardar é guardar, não gasto", () => {
  for (const [t, v] of [["coloca 100 na reserva", 100], ["guarda 200", 200], ["guarda 150 na poupança", 150], ["manda 50 pra caixinha", 50], ["põe 60 na minha reserva", 60], ["passa 30 pra minha poupança", 30]] as const) {
    const r = um(t);
    assert.equal(r.kind, "guardar", t);
    assert.equal(r.valor, v, t);
  }
  for (const t of ["reserva do hotel 400", "coloca 300 na reserva do hotel", "manda 50 pro João", "coloca 20 no uber"]) assert.equal(um(t).kind, "gasto", t);
});
