import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMessage } from "../src/lib/parser";
import { parseValor } from "../src/lib/money";
import { bestMatch } from "../src/lib/text";

const T = "2026-11-29";
const one = (s: string) => {
  const r = parseMessage(s, T);
  assert.equal(r.length, 1, `${s} → ${JSON.stringify(r)}`);
  return r[0] as any;
};

test("valores no jeito brasileiro", () => {
  assert.equal(parseValor("50"), 50);
  assert.equal(parseValor("45,90"), 45.9);
  assert.equal(parseValor("1.234,56"), 1234.56);
  assert.equal(parseValor("R$ 1.500"), 1500);
  assert.equal(parseValor("1,5 mil"), 1500);
  assert.equal(parseValor("2k"), 2000);
  assert.equal(parseValor("45.90"), 45.9);
  assert.equal(parseValor("abc"), null);
});

test("gastos", () => {
  let g = one("acabei de gastar 45,90 no mercado");
  assert.deepEqual([g.kind, g.valor, g.descricao, g.data, g.noCartao], ["gasto", 45.9, "Mercado", T, false]);
  g = one("Uber 23 ontem");
  assert.deepEqual([g.kind, g.valor, g.descricao, g.data], ["gasto", 23, "Uber", "2026-11-28"]);
  g = one("gastei R$ 120 com farmácia no pix");
  assert.deepEqual([g.valor, g.descricao], [120, "Farmácia"]);
  g = one("comprei um tênis de 299 no cartão");
  assert.deepEqual([g.kind, g.valor, g.descricao, g.noCartao], ["gasto", 299, "Tênis", true]);
  g = one("gastei 30 de almoço dia 12");
  assert.deepEqual([g.valor, g.descricao, g.data], [30, "Almoço", "2026-11-12"]);
  g = one("ifood 62,50");
  assert.deepEqual([g.kind, g.valor, g.descricao], ["gasto", 62.5, "Ifood"]);
});

test("vários gastos numa mensagem", () => {
  const r = parseMessage("gastei 50 no mercado e 20 na farmácia", T) as any[];
  assert.deepEqual(r.map((x) => [x.kind, x.valor, x.descricao]), [["gasto", 50, "Mercado"], ["gasto", 20, "Farmácia"]]);
});

test("pagar contas", () => {
  let p = one("paguei o telefone");
  assert.deepEqual([p.kind, p.descricao, p.valor], ["pagar", "telefone", null]);
  p = one("paguei 670 do cartão");
  assert.deepEqual([p.kind, p.valor, p.descricao], ["pagar", 670, "Cartão"]);
  p = one("paguei a parcela da casa");
  assert.equal(p.kind, "pagar");
});

test("recebimentos, guardado e contratos", () => {
  let r = one("recebi 900 do Dr. Silva");
  assert.deepEqual([r.kind, r.valor, r.de], ["recebimento", 900, "Dr. Silva"]);
  r = one("caiu a comissão do Souza 1.500");
  assert.deepEqual([r.kind, r.valor], ["recebimento", 1500]);
  assert.match(r.de, /Souza/);
  r = one("recebi o fixo");
  assert.deepEqual([r.kind, r.valor], ["recebimento", null]);
  const g = one("guardei 1000");
  assert.deepEqual([g.kind, g.valor], ["guardar", 1000]);
  const c = one("fechei contrato de 15 mil com Dr. Fulano");
  assert.deepEqual([c.kind, c.valor, c.cliente], ["contrato", 15000, "Dr. Fulano"]);
});

test("consultas e comandos", () => {
  assert.deepEqual(one("resumo"), { kind: "consulta", tipo: "resumo" });
  assert.deepEqual(one("quanto ainda posso gastar?"), { kind: "consulta", tipo: "resumo" });
  assert.deepEqual(one("contas a pagar"), { kind: "consulta", tipo: "contas" });
  assert.deepEqual(one("o que falta receber"), { kind: "consulta", tipo: "receber" });
  assert.deepEqual(one("desfazer"), { kind: "desfazer" });
  assert.deepEqual(one("oi"), { kind: "ajuda" });
  assert.equal(one("bla bla").kind, "desconhecido");
});

test("acha a conta certa pelo nome", () => {
  const contas = ["Ingressos", "Telefone", "Passagem SP", "Parcela casa", "Cartão de crédito"];
  assert.equal(bestMatch("a parcela do telefone", contas, (x) => x), "Telefone");
  assert.equal(bestMatch("parcela da casa", contas, (x) => x), "Parcela casa");
  assert.equal(bestMatch("fatura", contas, (x) => x), "Cartão de crédito");
  assert.equal(bestMatch("Cartão", contas, (x) => x), "Cartão de crédito");
  assert.equal(bestMatch("mercado", contas, (x) => x), null);
  const ganhos = ["Saldo do mês anterior", "Fixo mensal", "Dr. Silva", "Dr. Souza", "Bônus"];
  assert.equal(bestMatch("Dr. Silva", ganhos, (x) => x), "Dr. Silva");
  assert.equal(bestMatch("comissão do Souza", ganhos, (x) => x), "Dr. Souza");
  assert.equal(bestMatch("salário", ganhos, (x) => x), "Fixo mensal");
  assert.equal(bestMatch("bonus", ganhos, (x) => x), "Bônus");
});

test("jeitos livres de escrever, sem o Claude", () => {
  let g = one("almocei 32 conto no japa");
  assert.deepEqual([g.kind, g.valor, g.descricao], ["gasto", 32, "Almoço no japa"]);
  g = one("abasteci 150");
  assert.deepEqual([g.kind, g.valor, g.descricao], ["gasto", 150, "Combustível"]);
  g = one("pizza deu 45");
  assert.deepEqual([g.valor, g.descricao], [45, "Pizza"]);
  g = one("tomei um açaí de 15");
  assert.deepEqual([g.valor, g.descricao], [15, "Açaí"]);
  g = one("corrida 99 23");
  assert.deepEqual([g.kind, g.valor], ["gasto", 23]);
  g = one("botei 500 na poupança");
  assert.deepEqual([g.kind, g.valor], ["guardar", 500]);
});

test("perguntas", () => {
  assert.deepEqual(one("quanto gastei com mercado esse mês?"), { kind: "consulta", tipo: "categorias", filtro: "mercado" });
  assert.deepEqual(one("quanto gastei esse mes"), { kind: "consulta", tipo: "categorias" });
  assert.deepEqual(one("quanto gastei hoje?"), { kind: "consulta", tipo: "hoje" });
  assert.deepEqual(one("quanto já guardei"), { kind: "consulta", tipo: "guardado" });
  assert.deepEqual(one("e a minha meta?"), { kind: "consulta", tipo: "guardado" });
  assert.deepEqual(one("quanto posso gastar hoje?"), { kind: "consulta", tipo: "hoje" });
  assert.deepEqual(one("quanto posso gastar?"), { kind: "consulta", tipo: "resumo" });
  assert.deepEqual(one("o que falta pagar"), { kind: "consulta", tipo: "contas" });
});
