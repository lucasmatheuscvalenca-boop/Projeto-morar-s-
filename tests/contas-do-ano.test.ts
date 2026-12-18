// Contas de uma vez por ano (IPVA, IPTU, seguro, anuidade): só caem no mês delas, com aviso 60 dias antes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMessage } from "../src/lib/parser";
import { contaNoMes } from "../src/lib/finance";
import { avisosDoAno, contasDoAno, linhasDasContas, projecaoContas, proximaVezNoAno } from "../src/lib/contasFixas";

const HOJE = "2026-12-18";
const um = (s: string) => {
  const r = parseMessage(s, HOJE);
  assert.equal(r.length, 1, `${s} → ${JSON.stringify(r)}`);
  return r[0] as any;
};

const base = { tipo: "Fixa" as const, parcelas: null, semana: null, fim: null, valoresAntes: undefined, valoresMes: undefined, categoria: null, ordem: 1 };
const ipva = { ...base, id: 1, conta: "IPVA", valor: 1340, inicio: "2027-01-01", dia: 10, anual: true };
const seguro = { ...base, id: 2, conta: "Seguro do carro", valor: 2400, inicio: "2026-08-01", dia: null, anual: true };
const aluguel = { ...base, id: 3, conta: "Aluguel", valor: 1300, inicio: "2026-01-01", dia: 5 };

test("a conversa entende conta de todo ano, com o mês e o dia", () => {
  const a = um("IPVA todo ano em janeiro, 1.340");
  assert.equal(a.kind, "contaFixa");
  assert.equal(a.valor, 1340);
  assert.equal(a.anual, "2027-01");
  const b = um("seguro do carro 2.400 por ano, vence em agosto dia 10");
  assert.equal(b.conta, "Seguro do carro");
  assert.equal(b.dia, 10);
  assert.equal(b.anual, "2027-08");
  // dezembro dia 5 já passou neste ano: vai para o ano que vem
  assert.equal(um("IPTU 1200 todo ano em dezembro dia 5").anual, "2027-12");
  // salário e 13º não viram conta
  assert.notEqual(um("13o salário 3000 todo ano em dezembro").kind, "contaFixa");
});

test("a conta do ano só cai no mês dela, todos os anos", () => {
  assert.equal(contaNoMes(ipva, "2026-12"), false);
  assert.equal(contaNoMes(ipva, "2027-01"), true);
  assert.equal(contaNoMes(ipva, "2027-02"), false);
  assert.equal(contaNoMes(ipva, "2028-01"), true);
  assert.equal(proximaVezNoAno(seguro, "2026-12"), "2027-08");
  assert.equal(proximaVezNoAno(seguro, "2027-08"), "2027-08");
  assert.equal(proximaVezNoAno({ ...seguro, fim: "2027-03" }, "2026-12"), null);
});

test("Contas fixas: a do ano fica à parte, com quanto separar por mês", () => {
  const linhas = linhasDasContas([ipva, seguro, aluguel], "2026-12");
  assert.deepEqual(linhas.map((x) => [x.r.conta, x.grupo, x.estado]), [
    ["Aluguel", "todoMes", "ativa"],
    ["IPVA", "anual", "ativa"],
    ["Seguro do carro", "anual", "ativa"],
  ]);
  const ano = contasDoAno([ipva, seguro, aluguel], "2026-12");
  assert.deepEqual(ano.map((x) => [x.r.conta, x.mes, x.faltam, x.guardarAteLa]), [
    ["IPVA", "2027-01", 1, 1340],
    ["Seguro do carro", "2027-08", 8, 300],
  ]);
  // a do ano não "começa" nem "acaba" no gráfico dos 12 meses
  const p = projecaoContas([ipva, aluguel], "2026-12", 12);
  assert.equal(p.comecos.length, 0);
  assert.equal(p.meses[1].todoMes, 1300 + 1340);
});

test("aviso 60 dias antes, só do que falta pagar", () => {
  const avisos = avisosDoAno([ipva, seguro, aluguel], [], HOJE);
  assert.deepEqual(avisos.map((x) => [x.r.conta, x.data, x.dias]), [["IPVA", "2027-01-10", 23]]);
  assert.equal(avisosDoAno([ipva], [{ recurringId: 1, month: "2027-01", pago: true }], HOJE).length, 0);
  // 61 dias antes ainda não avisa
  assert.equal(avisosDoAno([{ ...ipva, inicio: "2027-02-01", dia: 17 }], [], HOJE).length, 0);
  assert.equal(avisosDoAno([{ ...ipva, inicio: "2027-02-01", dia: 16 }], [], HOJE).length, 1);
});
