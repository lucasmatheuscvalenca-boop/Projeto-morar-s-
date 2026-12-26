// Frases que pareciam gasto, compra ou salário e contam outra história (src/lib/outraHistoria.ts). Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { desistiuDeGastar, devolveuACompra, doisEmpregos, empregoNovo, gastoDeOutraPessoa, oQueAconteceu, querEmprestimo, veioComDesconto, voltouOQueDeviam } from "../src/lib/outraHistoria";

test("empréstimo que ela pensa em pegar", () => {
  assert.deepEqual(querEmprestimo("posso pegar um empréstimo de 2 mil?"), { valor: 2000, de: "banco" });
  assert.deepEqual(querEmprestimo("vale a pena um empréstimo de 3.000 em 12x de 320?"), { valor: 3000, de: "banco", vezes: 12, parcela: 320 });
  assert.equal(querEmprestimo("posso usar 500 do cheque especial?")?.de, "cheque");
  assert.equal(querEmprestimo("posso antecipar o fgts?")?.de, "fgts");
  assert.equal(querEmprestimo("posso pegar 300 com meu cunhado?")?.de, "alguem");
  for (const f of ["emprestei 200 pro joão", "minha irmã pediu 500 emprestado, eu empresto?", "paguei o empréstimo de 200", "devo 5 mil no consignado", "a parcela do empréstimo é 300", "posso comprar um tênis de 300?", "mercado 45"])
    assert.equal(querEmprestimo(f), null, f);
});

test("emprego novo, segundo emprego e bico", () => {
  assert.deepEqual(empregoNovo("arrumei um segundo emprego de noite, 1.200 dia 15"), { tipo: "segundo", nome: "Segundo emprego", valor: 1200, dia: 15, certo: true });
  assert.deepEqual(empregoNovo("comecei num emprego novo, 2.900 dia 5"), { tipo: "novo", nome: "Salário", valor: 2900, dia: 5, certo: true });
  assert.deepEqual(empregoNovo("peguei um freela de 900 pro dia 22"), { tipo: "avulso", nome: "Freela", valor: 900, dia: 22, certo: true });
  for (const f of ["quero outro emprego de 3.000 dia 5", "perdi o emprego", "consegui outro emprego", "comecei num emprego novo, 80 por dia dia 5", "comecei num emprego novo"])
    assert.equal(empregoNovo(f), null, f);
});

test("dois empregos na mesma frase", () => {
  assert.deepEqual(doisEmpregos("sou professora em duas escolas, uma me paga 2.100 no 5º dia util e a outra 1.300 dia 12"), [{ nome: "Escola A", valor: 2100, dia: 7 }, { nome: "Escola B", valor: 1300, dia: 12 }]);
  for (const f of ["tenho duas escolas pra pagar, uma 300 dia 5 e a outra varia", "trabalho em dois lugares"]) assert.equal(doisEmpregos(f), null, f);
});

test("o que veio menor, o que voltou e o que não aconteceu", () => {
  assert.deepEqual(veioComDesconto("esse mes meu salario veio com desconto, caiu 2.430"), { nome: "salario", valor: 2430 });
  assert.equal(veioComDesconto("comprei com desconto, 80"), null);
  assert.equal(voltouOQueDeviam("me pagaram os 150 que tavam me devendo")?.valor, 150);
  assert.deepEqual(voltouOQueDeviam("minha prima pagou os 80 que me devia"), { valor: 80, quem: "prima" });
  assert.equal(voltouOQueDeviam("paguei os 150 que tava devendo"), null);
  assert.equal(oQueAconteceu("ia gastar 100 mas gastei 60 no mercado"), "gastei 60 no mercado");
  assert.equal(oQueAconteceu("ia gastar 100 no mercado"), null);
  assert.ok(desistiuDeGastar("ia almoçar fora mas comi em casa"));
  assert.ok(!desistiuDeGastar("ia no mercado e gastei 40"));
  assert.deepEqual(devolveuACompra("devolvi a blusa e me deram 80 de volta"), { coisa: "blusa", valor: 80 });
  assert.equal(devolveuACompra("comprei a blusa por 80"), null);
});

test("o gasto de outra pessoa", () => {
  const g = gastoDeOutraPessoa("minha irmã gastou 400 no salão")!;
  assert.deepEqual([g.quem, g.ela, g.valor, g.minha], ["sua irmã", true, 400, "gastei 400 no salão"]);
  for (const f of ["minha mãe me deu 200", "minha irmã pagou o que me devia, 200", "meu filho gastou 60 no meu cartão", "gastei 400 com minha irmã"]) assert.equal(gastoDeOutraPessoa(f), null, f);
});
