import { test } from "node:test";
import assert from "node:assert/strict";
import { agrupar, contarCategorias, filtrar, mesInicial, modoDoGrupo, totalDe, type Lanc } from "../src/lib/lancamentos";
import { linhasDasContas, pesoNoGanho, projecaoContas, textoDoPeso, ultimoMes, valorDaContaNoMes } from "../src/lib/contasFixas";

const L = (id: string, data: string, cat: string, v: number, q: string, tipo: "gasto" | "ganho" = "gasto"): Lanc => ({ id, data, mes: data.slice(0, 7), cat: tipo === "ganho" ? "" : cat, tipo, v, q });
const itens: Lanc[] = [
  L("b1", "2026-12-08", "Mercado", 45.9, "mercado mercado app"),
  L("b2", "2026-12-02", "Viagem", 900, "passagem de aviao viagem app"),
  L("b3", "2026-12-02", "Viagem", 650, "hotel viagem app"),
  L("i1", "2026-12-01", "", 4200, "salario ganho fixo", "ganho"),
  L("b4", "2026-11-18", "Transporte", 31, "uber transporte app"),
  L("b5", "2026-11-14", "Mercado", 240, "mercado mercado app"),
  L("b6", "2026-11-06", "Mercado", 320, "mercado mercado app"),
];
const F = { q: "", mes: "", cat: "", tipo: "" as const };

test("lançamentos: o mês marcado filtra a lista e os totais", () => {
  const dez = filtrar(itens, { ...F, mes: "2026-12" });
  assert.equal(dez.length, 4);
  assert.deepEqual(totalDe(dez), { n: 4, saiu: 1595.9, entrou: 4200, gastos: 3 });
});

test("lançamentos: a busca por texto procura em todos os meses, mesmo com um mês marcado", () => {
  const r = filtrar(itens, { ...F, mes: "2026-12", q: "Úber " });
  assert.deepEqual(r.map((l) => l.id), ["b4"]);
  assert.equal(modoDoGrupo({ ...F, mes: "2026-12", q: "uber" }), "mes");
});

test("lançamentos: categoria com todos os meses agrupa por mês, com subtotal; com um mês, por dia", () => {
  const f = { ...F, cat: "Mercado" };
  assert.equal(modoDoGrupo(f), "mes");
  const g = agrupar(filtrar(itens, f), modoDoGrupo(f));
  assert.deepEqual(g.map((x) => [x.chave, x.itens.length, x.saiu]), [["2026-12", 1, 45.9], ["2026-11", 2, 560]]);
  assert.equal(modoDoGrupo({ ...F, cat: "Mercado", mes: "2026-12" }), "dia");
});

test("lançamentos: por dia, o que saiu no dia soma só os gastos (o ganho do mesmo dia não entra)", () => {
  const comGanho = [...itens, L("i2", "2026-12-02", "", 100, "freela ganho", "ganho")].sort((a, b) => b.data.localeCompare(a.data));
  const g = agrupar(filtrar(comGanho, { ...F, mes: "2026-12" }), "dia").find((x) => x.chave === "2026-12-02")!;
  assert.equal(g.itens.length, 3);
  assert.equal(g.saiu, 1550);
  assert.equal(g.gastos, 2);
});

test("lançamentos: só ganhos, só gastos, e a categoria não pega ganho", () => {
  assert.deepEqual(filtrar(itens, { ...F, tipo: "ganho" }).map((l) => l.id), ["i1"]);
  assert.equal(filtrar(itens, { ...F, tipo: "gasto" }).length, 6);
  assert.equal(filtrar(itens, { ...F, cat: "Viagem", tipo: "ganho" }).length, 0);
});

test("lançamentos: as categorias vêm com a quantidade de lançamentos, a maior primeiro", () => {
  const c = contarCategorias(itens);
  assert.deepEqual(c.cats, [{ cat: "Mercado", n: 3 }, { cat: "Viagem", n: 2 }, { cat: "Transporte", n: 1 }]);
  assert.equal(c.ganhos, 1);
});

test("lançamentos: em que mês a tela abre", () => {
  const meses = ["2026-11", "2026-12"];
  assert.equal(mesInicial(meses, "2026-12"), "2026-12");
  assert.equal(mesInicial(meses, "2027-01"), "2026-12"); // virou o mês e ainda não anotou nada: o último com lançamento
  assert.equal(mesInicial(meses, "2026-12", "2026-11"), "2026-11");
  assert.equal(mesInicial(meses, "2026-12", "tudo"), "");
  assert.equal(mesInicial(meses, "2026-12", "2026-07"), ""); // mês pedido sem lançamento (veio do extrato): mostra todos
  assert.equal(mesInicial([], "2026-12"), "");
});

const conta = (id: number, nome: string, valor: number, inicio: string, parcelas: number | null, dia: number | null, mais: object = {}) => ({ id, conta: nome, valor, inicio, parcelas, dia, ...mais });
const contas = [
  conta(1, "Aluguel", 1300, "2026-11-01", null, 10),
  conta(2, "Luz", 160, "2026-11-01", null, 15),
  conta(3, "Internet", 100, "2026-11-01", null, 12),
  conta(4, "Celular", 189, "2026-11-01", 10, 20), // dez = 2 de 10; última em ago/27
  conta(5, "Notebook", 250, "2026-08-01", 12, 8), // dez = 5 de 12; última em jul/27
];

test("contas fixas: os próximos 12 meses mostram o degrau quando cada parcela acaba", () => {
  const p = projecaoContas(contas, "2026-12");
  assert.equal(p.meses.length, 12);
  assert.deepEqual([p.meses[0].key, p.meses[11].key], ["2026-12", "2027-11"]);
  assert.deepEqual(p.meses[0], { key: "2026-12", todoMes: 1560, parcelas: 439, total: 1999 });
  const de = (k: string) => p.meses.find((m) => m.key === k)!;
  assert.equal(de("2027-07").parcelas, 439); // a última do Notebook
  assert.equal(de("2027-08").parcelas, 189); // só o Celular
  assert.equal(de("2027-09").parcelas, 0);
  assert.equal(de("2027-09").total, 1560);
  assert.deepEqual(p.fins, [
    { id: 5, conta: "Notebook", mes: "2027-07", valor: 250 },
    { id: 4, conta: "Celular", mes: "2027-08", valor: 189 },
  ]);
  assert.equal(p.temDegrau, true);
  assert.equal(p.totalPeriodo, 1560 * 12 + 250 * 8 + 189 * 9);
});

test("contas fixas: sem parcela nenhuma não tem degrau; o total do ano é 12 vezes o mês", () => {
  const p = projecaoContas(contas.slice(0, 3), "2026-12");
  assert.equal(p.temDegrau, false);
  assert.deepEqual(p.fins, []);
  assert.equal(p.totalPeriodo, 1560 * 12);
  assert.equal(projecaoContas([], "2026-12").totalPeriodo, 0);
});

test("contas fixas: virada de ano, conta que começa depois, conta tirada e parcela que acaba fora do período", () => {
  const p = projecaoContas([
    conta(1, "Curso", 200, "2027-02-01", 3, 5), // começa em fev/27, acaba em abr/27
    conta(2, "Seguro", 90, "2026-01-01", null, 3, { fim: "2027-01" }), // tirada: vale até jan/27
    conta(3, "Carro", 800, "2026-06-01", 48, 1), // acaba em mai/30, fora do período
  ], "2026-12");
  assert.deepEqual(p.meses.slice(0, 6).map((m) => m.total), [890, 890, 1000, 1000, 1000, 800]);
  assert.deepEqual(p.fins.map((f) => [f.conta, f.mes]), [["Seguro", "2027-01"], ["Curso", "2027-04"]]);
  assert.deepEqual(p.comecos.map((f) => [f.conta, f.mes, f.valor]), [["Curso", "2027-02", 200]]);
  assert.equal(p.temDegrau, true);
  // só uma conta que começa depois já é degrau (sobe), mesmo sem nada que acabe
  const so = projecaoContas([conta(1, "Aluguel", 1300, "2026-01-01", null, 10), conta(2, "Escola", 600, "2027-03-01", null, 5)], "2026-12");
  assert.deepEqual([so.fins.length, so.comecos.map((f) => f.mes), so.temDegrau], [0, ["2027-03"], true]);
  assert.equal(ultimoMes({ inicio: "2026-06-01", parcelas: 48, fim: null }), "2030-05");
});

test("contas fixas: a de toda semana soma as vezes em que cai no mês", () => {
  const feira = conta(9, "Feira", 50, "2026-11-01", null, null, { semana: 5 }); // toda sexta
  assert.equal(valorDaContaNoMes(feira, "2026-12"), 200); // 4 sextas em dez/26
  assert.equal(valorDaContaNoMes(feira, "2027-01"), 250); // 5 sextas em jan/27
  assert.equal(valorDaContaNoMes(feira, "2026-10"), 0); // antes de começar
  // a variação de 4 para 5 sextas não é "degrau"
  assert.equal(projecaoContas([feira], "2026-12").temDegrau, false);
  // a de toda semana que começa num mês depois do último dia dela: o começo é o primeiro mês em que paga
  const tarde = conta(10, "Aula", 80, "2027-01-30", null, null, { semana: 5 }); // 30/01/27 é sábado: a primeira sexta é em fevereiro
  assert.equal(valorDaContaNoMes(tarde, "2027-01"), 0);
  assert.deepEqual(projecaoContas([tarde], "2026-12").comecos.map((f) => [f.mes, f.valor]), [["2027-02", 320]]);
});

test("contas fixas: o valor que mudou vale só dali em diante, e o valor só de um mês vale só nele", () => {
  const luz = conta(2, "Luz", 180, "2026-01-01", null, 15, { valoresAntes: [{ ate: "2026-12", valor: 160 }], valoresMes: { "2027-02": 300 } });
  const p = projecaoContas([luz], "2026-12", 4);
  assert.deepEqual(p.meses.map((m) => m.total), [160, 180, 300, 180]);
});

test("contas fixas: a lista vem na ordem do dia de vencimento, com a situação de cada uma", () => {
  const ls = linhasDasContas([
    ...contas,
    conta(6, "Geladeira", 120, "2026-01-01", 6, 2), // acabou em jun/26
    conta(7, "Curso", 200, "2027-02-01", 3, 5), // começa depois
    conta(8, "Sem dia", 30, "2026-11-01", null, null),
  ], "2026-12");
  assert.deepEqual(ls.map((x) => x.r.conta), ["Geladeira", "Curso", "Notebook", "Aluguel", "Internet", "Luz", "Celular", "Sem dia"]);
  const de = (n: string) => ls.find((x) => x.r.conta === n)!;
  assert.equal(de("Geladeira").estado, "acabou");
  assert.equal(de("Curso").estado, "futura");
  assert.deepEqual([de("Celular").estado, de("Celular").k, de("Celular").fim, de("Celular").grupo], ["ativa", 2, "2027-08", "parcela"]);
  assert.deepEqual([de("Notebook").k, de("Notebook").fim], [5, "2027-07"]);
  assert.equal(de("Aluguel").grupo, "todoMes");
  assert.equal(de("Curso").noMes, 0);
});

test("contas fixas: o peso no ganho some sem ganho (nada de 0% nem divisão por zero)", () => {
  assert.equal(pesoNoGanho(1999, 0), null);
  assert.equal(pesoNoGanho(1999, -50), null);
  assert.equal(pesoNoGanho(0, 5000), null);
  assert.equal(textoDoPeso(pesoNoGanho(1999, 11200)!), "18%");
  assert.equal(textoDoPeso(pesoNoGanho(10, 11200)!), "menos de 1%");
  assert.equal(textoDoPeso(pesoNoGanho(3000, 2000)!), "150%");
});
