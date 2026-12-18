// Auditoria 18/12/2026: a virada do mês/ano e fevereiro no "por dia até o dinheiro cair". Dados fictícios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { billStatus, computeAll, DEFAULT_SETTINGS, mesDaFatura, type Dataset } from "../src/lib/finance";
import { apertoDoMes } from "../src/lib/projecao";
import { hojeDoMes } from "../src/lib/diaADia";
import { ritmoDoDia } from "../src/lib/ritmo";
import { contasAbertasDoMes } from "../src/lib/contasAbertas";
import { avisoPng } from "../src/lib/cartaoZap";
import sharp from "sharp";

let id = 1;
const inc = (month: string, descricao: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id: id++, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: id, ...extra,
}) as any;
const bill = (month: string, conta: string, valor: number, dia: number, extra: Record<string, unknown> = {}) => ({
  id: id++, month, conta, tipo: "Variável", dia, valor, pago: true, noCartao: false, origem: "app", createdAt: `${month}-${String(dia).padStart(2, "0")}T15:00:00Z`, ...extra,
}) as any;
const ds = (p: Omit<Partial<Dataset>, "settings"> & { settings?: any }): Dataset => ({ months: [], incomes: [], recurring: [], recurringPaid: [], bills: [], holidays: [], ...p, settings: { ...DEFAULT_SETTINGS, metaGuardar: 0.1, comecoEm: "2026-10-01", ...(p.settings ?? {}) } }) as Dataset;
const M = (...ks: string[]) => ks.map((key) => ({ key, guardado: null }));
function roda(d: Dataset, hoje: string) {
  const c = computeAll(d, hoje);
  const m = c.months.find((v) => v.key === hoje.slice(0, 7))!;
  const ap = apertoDoMes(c, m, { saldos: [], settings: d.settings, emprestimos: [] } as any, hoje);
  return { c, m, ap, h: hojeDoMes(m, hoje, undefined, ap), r: ritmoDoDia(m, hoje, ap) };
}

test("#8 de 31/12 para 1/1 (salário dia 5, aluguel dia 3): o por dia não pode saltar de zero para o livre de janeiro", () => {
  const d = ds({
    months: M("2026-12", "2027-01"),
    incomes: [inc("2026-12", "Salário", 3000, { dia: 5 }), inc("2027-01", "Salário", 3000, { dia: 5, status: "Pendente" })],
    recurring: [{ id: 90, conta: "Aluguel", valor: 1900, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia: 3, ordem: 1 }] as any,
    recurringPaid: [{ recurringId: 90, month: "2026-12", pago: true }],
    bills: [bill("2026-12", "Mercado", 760, 20)], // sobram R$ 40 na conta (3.000 − 1.900 − 300 de guardar − 760)
  });
  const a = roda(d, "2026-12-31");
  const b = roda(d, "2027-01-01");
  console.log("31/12:", JSON.stringify(a.ap), "por dia", a.h.porDia, "| 1/1:", JSON.stringify(b.ap), "por dia", b.h.porDia, "limite", b.h.limite);
  assert.equal(a.h.porDia, 0); // R$ 40 na conta e o aluguel de 1.900 vence antes do salário
  assert.ok(b.h.porDia <= 10, `em 1/1, com os mesmos R$ 40 na conta até o dia 5, o painel mostra ${b.h.porDia} por dia`);
});

test("fevereiro de 2027 (28 dias): dia 30/31 de conta, de pagamento e de fechamento do cartão caem no dia 28", () => {
  assert.equal(billStatus(false, 31, "2027-02", "2027-02-28"), "A vencer");
  assert.equal(billStatus(false, 31, "2027-02", "2027-03-01"), "Vencida");
  assert.equal(mesDaFatura("2027-02-27", { fechamento: 30, vencimento: 5 }), "2027-03");
  assert.equal(mesDaFatura("2027-02-28", { fechamento: 30, vencimento: 5 }), "2027-04");
  assert.equal(mesDaFatura("2026-12-31", { fechamento: 31, vencimento: 7 }), "2027-02");
  assert.equal(mesDaFatura("2026-12-30", { fechamento: 31, vencimento: 7 }), "2027-01");
  const d = ds({
    months: M("2027-02"),
    incomes: [inc("2027-02", "Vale", 1000, { dia: 1 }), inc("2027-02", "Salário", 3000, { dia: 30, status: "Pendente" })],
    recurring: [{ id: 91, conta: "Internet", valor: 100, inicio: "2027-02-01", parcelas: null, tipo: "Fixa", dia: 31, ordem: 1 }] as any,
    bills: [bill("2027-02", "Mercado", 30, 20)],
  });
  const x = roda(d, "2027-02-20");
  console.log(JSON.stringify(x.ap), x.r?.texto);
  assert.deepEqual({ entra: x.ap?.entra, ate: x.ap?.ate, dias: x.ap?.dias }, { entra: 28, ate: 27, dias: 8 });
  assert.match(x.r!.texto, /Faltam 8 dias para o próximo dinheiro cair \(dia 28\)/);
  assert.equal(contasAbertasDoMes(x.m).find((a) => a.nome === "Internet")?.data, "2027-02-28");
  // 28/2, salário dia 5 de março: conta os dias de março
  const e = ds({ months: M("2027-02"), incomes: [inc("2027-02", "Salário", 3000, { dia: 5 })], bills: [bill("2027-02", "Aluguel", 2500, 3), bill("2027-02", "Pão", 10, 28)] });
  const y = roda(e, "2027-02-28");
  console.log(JSON.stringify(y.ap), y.r?.texto);
  assert.match(y.r!.texto, /Faltam 5 dias para o próximo dinheiro cair \(dia 5 do mês que vem\)/);
});

test("card de aviso com corpo de 600 letras em maiúsculas: mede a folga", async () => {
  const corpo = "LEVAR DOCUMENTO COM FOTO, PEDIDO MÉDICO E CARTEIRINHA DO PLANO. ".repeat(10);
  const png = await avisoPng({ tag: "LEMBRETE", titulo: "EXAMES NO LABORATÓRIO AMANHÃ, 7H", corpo });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let ultima = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * 3; if (Math.abs(data[i] - 0x17) + Math.abs(data[i + 1] - 0x18) + Math.abs(data[i + 2] - 0x1b) > 12) { ultima = y; break; } }
  console.log(`altura ${info.height}, última linha com tinta ${ultima}, folga ${info.height - 1 - ultima}`);
  assert.ok(info.height - 1 - ultima >= 4, "corpo cortado embaixo");
});
