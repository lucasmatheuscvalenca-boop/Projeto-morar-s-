import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAll, computeResumo } from "../src/lib/finance";
import { fixture } from "./fixture";

const close = (a: number | null, b: number, msg?: string) => {
  assert.ok(a != null && Math.abs(a - b) < Math.max(0.03, Math.abs(b) * 1e-4), `${msg ?? ""} esperado ${b}, veio ${a}`);
};

test("Outubro: mesmas fórmulas da planilha", () => {
  const c = computeAll(fixture(), "2026-11-29");
  const out = c.months.find((m) => m.key === "2026-10")!;
  assert.equal(out.status, "finalizado");
  close(out.ganhos, 14255.4, "ganhos");
  close(out.contas, 6192.4, "contas");
  close(out.pago, 6192.4, "pago");
  close(out.recebido, 12405.9, "recebido");
  close(out.aReceber, 1849.5, "a receber");
  close(out.restante, 6213.5, "restante");
  close(out.gasteComoQuiser, 2103.5, "gaste como quiser");
  close(out.guardadoPrevisto, 4276.62, "guardado previsto");
  close(out.guardadoPct, 0.96104, "% guardado");
  close(out.restantePrevisto, 8063, "restante previsto");
  close(out.guardadoAcumulado, 4110, "acumulado");
  assert.deepEqual(out.recorrentes.map((r) => r.parcela), ["2/2", "1/3", "3/3", "3/8", "1/2", "2/6"]);
});

test("Novembro: mesmas fórmulas da planilha", () => {
  const c = computeAll(fixture(), "2026-11-29");
  const nov = c.months.find((m) => m.key === "2026-11")!;
  assert.equal(nov.status, "aberto");
  assert.equal(nov.diasUteis, 19);
  assert.equal(nov.diasUteisRestantes, 1);
  close(nov.incomes[0].ganho, 1849.5, "saldo anterior");
  close(nov.ganhos, 11261.4, "ganhos");
  close(nov.precisoGanhar, 5078.79, "preciso ganhar");
  close(nov.contas, 3555.15, "contas");
  close(nov.aPagar, 3555.15, "a pagar");
  close(nov.pago, 0, "pago");
  close(nov.guardadoPrevisto, 3378.42, "guardado previsto");
  close(nov.recebido, 0, "recebido");
  close(nov.aReceber, 11261.4, "a receber");
  close(nov.gasteComoQuiser, 0, "gaste");
  close(nov.restantePrevisto, 7706.25, "restante previsto");
  close(nov.ganhoPorDiaUtil, 592.71, "ganho por dia útil");
  assert.equal(nov.metaBatida, true);
  assert.equal(nov.precisoPorDiaUtil, null);
  close(nov.contratosFechados, 48909, "contratos");
  close(nov.reservaPct, 0.14054, "reserva");
  close(nov.comparativo!.ganhos.variacao, -0.2100255, "comparativo ganhos");
  close(nov.comparativo!.contas.variacao, -0.4258849, "comparativo contas");
  assert.equal(nov.comparativo!.guardado.variacao, null);
  close(nov.mediaGuardada, 4110, "média guardada");
  close(nov.projecao6, 28770, "projeção");
  assert.deepEqual(nov.recorrentes.map((r) => `${r.recurring.conta} ${r.parcela}`), ["Ingressos 2/3", "Telefone 4/8", "Passagem 2/2", "Parcela casa 3/6"]);
});

test("Meses seguintes, Início e Resumo", () => {
  const c = computeAll(fixture(), "2026-11-29");
  const contas = Object.fromEntries(c.months.map((m) => [m.key, m.contas]));
  assert.deepEqual(contas, { "2026-10": 6192.4, "2026-11": 3555.15, "2026-12": 3045.51, "2027-01": 2541.35, "2027-02": 2541.35, "2027-03": 2260.5 });
  for (const k of ["2026-12", "2027-01", "2027-02", "2027-03"]) close(c.months.find((m) => m.key === k)!.ganhos, 3836, k);
  close(c.overview.totalGuardado, 4110);
  close(c.overview.mediaContas, 4873.78);
  close(c.overview.metaReserva, 29242.65);
  close(c.overview.reservaPct, 0.14054);
  assert.equal(c.overview.atual?.key, "2026-11");

  const r = computeResumo(c.months, fixture().settings);
  close(r.total.ganhos, 39011.3, "total ganhos");
  close(r.total.contas, 20136.26, "total contas");
  close(r.total.guardado, 4110, "total guardado");
  close(r.total.meta, 11703.39, "total meta");
  close(r.total.pct, 0.105354, "total %");
  assert.equal(r.total.bateu, "0 de 1");
  close(r.mediaGanhos, 14255.4);
  close(r.mediaContas, 6192.4);
  close(r.mediaGuardado, 4110);
  close(r.pctRenda, 0.288311);
  close(r.projecao6, 28770);
  close(r.receitaVar, 0);
  close(r.custosVar, 0);
  assert.equal(r.linhas[0].bateu, false);
});

test("Depois do dia 15 o que ficou a receber passa para o mês seguinte", () => {
  const c = computeAll(fixture(), "2026-12-20");
  const dez = c.months.find((m) => m.key === "2026-12")!;
  close(dez.incomes[0].ganho, 11261.4, "saldo anterior de dezembro");
  close(dez.ganhos, 15097.4, "ganhos dezembro");
  const c2 = computeAll(fixture(), "2026-12-15");
  close(c2.months.find((m) => m.key === "2026-12")!.ganhos, 3836, "no dia 15 ainda não passa");
});

test("Compra no cartão não soma duas vezes nas contas", () => {
  const ds = fixture();
  ds.bills.push({ id: 99, month: "2026-11", conta: "Tênis", tipo: "Variável", dia: 29, valor: 409.63, pago: true, noCartao: true, origem: "whatsapp", createdAt: "2026-11-29T10:00:00Z" });
  const nov = computeAll(ds, "2026-11-29").months.find((m) => m.key === "2026-11")!;
  close(nov.contas, 3555.15);
  close(nov.totalCartao, 409.63);
});
