// A carinha reage à resposta do banqueiro: cada caso com dados de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import { reacaoDaResposta } from "../src/lib/reacaoCarinha";
import type { Recibo } from "../src/lib/store";

const rec = (valor: number, tipo?: Recibo["tipo"]): Recibo => ({ tipo, conta: "Mercado", valor, cat: "Mercado", data: "2026-12-12" });
const rodape = (valor: number, rotulo = "Livre no mês") => ({ rotulo, valor, aPagar: 0, aReceber: 0, texto: `${rotulo}: R$ ${valor}` });

test("gasto comum: feliz", () => {
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(38)], cartoes: { rodape: rodape(1500) } }), "feliz");
});

test("gasto sem o livre do mês: feliz (não dá para medir o susto)", () => {
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(900)] }), "feliz");
});

test("gasto grande de uma vez: susto", () => {
  // livre era 1000, gastou 300 (30%)
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(300)], cartoes: { rodape: rodape(700) } }), "susto");
  // 20%: feliz
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(200)], cartoes: { rodape: rodape(800) } }), "feliz");
  // grande para o livre, mas pequeno em reais: feliz
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(30)], cartoes: { rodape: rodape(60) } }), "feliz");
});

test("gasto que deixa o livre negativo: preocupada (ganha do susto)", () => {
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(500)], cartoes: { rodape: rodape(-120) } }), "preocupada");
});

test("livre de outro mês não conta para o susto nem para a preocupação", () => {
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(500)], cartoes: { rodape: rodape(-120, "Previsto para janeiro") } }), "feliz");
});

test("categoria que passou do limite: preocupada", () => {
  assert.equal(reacaoDaResposta({ texto: "Anotei.\nMercado: passou do limite. R$ 820,00 de R$ 800,00 no mês.", recibos: [rec(40)], cartoes: { rodape: rodape(900) } }), "preocupada");
});

test("passou do valor do dia: nenhuma reação", () => {
  const ritmo = { gasto: 90, limite: 50, porDia: 40, ate: "o fim do mês", segurando: true, segue: "", texto: "Atenção" };
  assert.equal(reacaoDaResposta({ texto: "Anotei", recibos: [rec(90)], cartoes: { rodape: rodape(1500), ritmo } }), null);
});

test("conta paga: alívio; recebido: pulinho; guardado: estrela", () => {
  assert.equal(reacaoDaResposta({ texto: "Paguei", recibos: [rec(120, "paga")], cartoes: { rodape: rodape(800) } }), "alivio");
  assert.equal(reacaoDaResposta({ texto: "Recebi", recibos: [rec(3000, "recebido")] }), "ganho");
  assert.equal(reacaoDaResposta({ texto: "Guardei", recibos: [rec(300, "guardado")] }), "estrela");
});

test("conta paga que deixa o livre negativo: preocupada", () => {
  assert.equal(reacaoDaResposta({ texto: "Paguei", recibos: [rec(120, "paga")], cartoes: { rodape: rodape(-10) } }), "preocupada");
});

test("extrato inteiro: só o feliz", () => {
  assert.equal(reacaoDaResposta({ texto: "Li o extrato", recibos: [rec(10), rec(20), rec(3000, "recebido"), rec(40)] }), "feliz");
});

test("apagou, corrigiu ou desfez: piscadinha", () => {
  assert.equal(reacaoDaResposta({ texto: "Apaguei *Mercado* (R$ 38,00). Se foi engano, mande *desfazer*." }), "pisca");
  assert.equal(reacaoDaResposta({ texto: "Corrigi: R$ 38,00 → *R$ 45,00 em Mercado*." }), "pisca");
  assert.equal(reacaoDaResposta({ texto: "Desfeito: o gasto de R$ 38,00" }), "pisca");
});

test("pergunta comum: nenhuma reação", () => {
  assert.equal(reacaoDaResposta({ texto: "Hoje dá para gastar R$ 50,00." }), null);
  assert.equal(reacaoDaResposta({ texto: "Não há nada para desfazer." }), null);
});
