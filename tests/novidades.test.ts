import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAll, faturasDoCartao, mesDaFatura, type Bill } from "../src/lib/finance";
import { computeMorar } from "../src/lib/morar";
import { parseMessage } from "../src/lib/parser";
import { computePlano } from "../src/lib/plano";
import { conferirSaldo } from "../src/lib/saldo";
import { sugestoes } from "../src/lib/sugestoes";
import { fixture } from "./fixture";

const bill = (p: Partial<Bill> & Pick<Bill, "id" | "month" | "conta" | "valor">): Bill => ({
  tipo: "Variável", dia: 1, pago: true, noCartao: false, origem: "app", createdAt: "2026-11-01T12:00:00Z", ...p,
});
const cfg = { fechamento: 3, vencimento: 10, limite: 3000, desde: "2026-11-01" };

test("Cartão: cada compra cai na fatura certa, com parcelas", () => {
  assert.equal(mesDaFatura("2026-11-02", cfg), "2026-11", "antes do fechamento: vence no mesmo mês");
  assert.equal(mesDaFatura("2026-11-28", cfg), "2026-12", "depois do fechamento: próxima fatura");
  assert.equal(mesDaFatura("2026-11-28", { fechamento: 25, vencimento: 5 }), "2027-01", "fecha 25, vence 5 do mês seguinte");
  const f = faturasDoCartao([bill({ id: 1, month: "2026-11", conta: "Tênis", valor: 299, dia: 28, noCartao: true, parcelas: 3 }), bill({ id: 2, month: "2026-10", conta: "Antiga", valor: 50, dia: 20, noCartao: true })], cfg);
  assert.deepEqual([...f.keys()], ["2026-12", "2027-01", "2027-02"]);
  const soma = [...f.values()].flat().reduce((a, i) => a + i.valor, 0);
  assert.ok(Math.abs(soma - 299) < 0.001, "as parcelas somam o valor da compra");
  assert.equal(f.get("2026-12")![0].parcela, "1/3");
});

test("Cartão: a fatura vira conta a pagar no mês do vencimento", () => {
  const ds = fixture();
  ds.settings.cartao = cfg;
  ds.bills.push(bill({ id: 900, month: "2026-11", conta: "Tênis", valor: 300, dia: 28, noCartao: true, parcelas: 3 }));
  const c = computeAll(ds, "2026-11-28");
  const dez = c.months.find((m) => m.key === "2026-12")!;
  assert.equal(dez.fatura?.valor, 100);
  assert.ok(dez.avulsas.some((b) => b.fatura && b.valor === 100), "linha da fatura nas contas de dezembro");
  const nov = c.months.find((m) => m.key === "2026-11")!;
  assert.equal(nov.porCategoria.find((g) => g.categoria === "Fatura do cartão")?.itens.some((i) => i.nome === "Fatura do cartão") ?? false, false, "a fatura não conta duas vezes nas categorias");
  ds.faturasPagas = { "2026-12": true };
  assert.equal(computeAll(ds, "2026-11-28").months.find((m) => m.key === "2026-12")!.fatura?.pago, true);
});

test("Morar Só: custo, reserva e data", () => {
  const ds = fixture();
  const c = computeAll(ds, "2026-11-28");
  const p = computePlano(ds, c);
  const v = computeMorar({ itens: [{ id: 1, nome: "Aluguel", valor: 1500, tipo: "mensal" }, { id: 2, nome: "Mudança", valor: 3000, tipo: "unico" }], mesesFolga: 2 }, c, p);
  assert.equal(v.custoMensal, 1500);
  assert.equal(v.alvo, 6000);
  assert.ok(v.prontoEm == null || /^\d{4}-\d{2}$/.test(v.prontoEm));
  assert.equal(computeMorar({ itens: [], mesesFolga: 6 }, c, p).vazio, true);
});

test("Saldo: a primeira conferência marca o ponto; a segunda acha a diferença", () => {
  const c = computeAll(fixture(), "2026-11-28");
  const a = conferirSaldo({ saldos: [] }, c, 1000);
  assert.equal(a.resultado.primeira, true);
  const b = conferirSaldo({ saldos: [a.registro] }, c, 920);
  assert.equal(b.resultado.esperado, 1000);
  assert.equal(b.resultado.diferenca, -80);
});

test("Avisos: gasto repetido em 3 meses vira sugestão de conta fixa", () => {
  const ds = fixture();
  for (const [i, m] of ["2026-09", "2026-10", "2026-11"].entries()) {
    if (!ds.months.some((x) => x.key === m)) ds.months.push({ key: m, guardado: null });
    ds.bills.push(bill({ id: 700 + i, month: m, conta: "Netflix", valor: 55.9, dia: 12 }));
  }
  const c = computeAll(ds, "2026-11-28");
  const s = sugestoes(c, { ignoradas: [], limites: {}, fixas: [] });
  assert.ok(s.some((x) => x.tipo === "fixa" && x.nome === "Netflix"));
  assert.equal(sugestoes(c, { ignoradas: ["fixa:netflix"], limites: {}, fixas: [] }).some((x) => x.tipo === "fixa"), false);
});

test("Mensagens novas: parcelas no cartão e saldo do banco", () => {
  const g = parseMessage("comprei tênis 299 no cartão em 3x", "2026-11-29")[0] as any;
  assert.deepEqual([g.kind, g.valor, g.descricao, g.noCartao, g.parcelas], ["gasto", 299, "Tênis", true, 3]);
  assert.deepEqual(parseMessage("meu saldo é 1.090,50", "2026-11-29"), [{ kind: "saldo", valor: 1090.5 }]);
  assert.deepEqual(parseMessage("lançar diferença", "2026-11-29"), [{ kind: "lancarDiferenca" }]);
});
