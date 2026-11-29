import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAll } from "../src/lib/finance";
import { computePlano } from "../src/lib/plano";
import { fixture } from "./fixture";

const close = (a: number | null | undefined, b: number, msg?: string) => {
  assert.ok(a != null && Math.abs(a - b) < 0.02, `${msg ?? ""} esperado ${b}, veio ${a}`);
};

test("Plano: próximos 6 meses nos dois cenários", () => {
  const ds = fixture();
  const p = computePlano(ds, computeAll(ds, "2026-11-28"));
  assert.equal(p.atual, "2026-11");
  assert.deepEqual(p.meses.map((m) => m.key), ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]);
  close(p.fixo, 3836, "fixo");
  close(p.media, 14255.4, "média dos meses fechados");
  const [dez, jan, , mar, abr, mai] = p.meses;
  close(dez.contas, 3045.51, "contas dez");
  close(dez.sobraFixo, -360.31, "sobra dez só fixo");
  close(dez.sobraMedia, 6933.27, "sobra dez com média");
  close(jan.sobraFixo, 143.85, "sobra jan");
  close(mar.contas, 2260.5, "contas mar");
  close(abr.contas, 890.5, "abril: só o cartão (mês ainda não criado)");
  close(abr.sobraFixo, 1794.7, "sobra abr");
  close(mai.sobraMedia, 9088.28, "sobra mai com média");
  close(p.totais.contas, 12169.71, "total contas");
  close(p.totais.sobraFixo, 3941.49, "total só fixo");
  close(p.totais.sobraMedia, 47702.97, "total com média");
});

test("Plano: parcelas que acabam e o que liberam", () => {
  const ds = fixture();
  const p = computePlano(ds, computeAll(ds, "2026-11-28"));
  assert.deepEqual(
    p.parcelas.map((x) => [x.conta, x.ultima, x.libera]),
    [["Passagem", "2026-11", "2026-12"], ["Ingressos", "2026-12", "2027-01"], ["Parcela casa", "2027-02", "2027-03"], ["Telefone", "2027-03", "2027-04"]],
  );
  close(p.liberaAteFim, 482.24 + 504.16 + 280.85 + 1370, "liberado até maio");
});

test("Plano: reserva com data e metas", () => {
  const ds = fixture();
  const p = computePlano(ds, computeAll(ds, "2026-11-28"), [{ id: 1, nome: "Morar só", alvo: 15000, prazo: "2027-12", atual: 0 }]);
  close(p.reserva.atual, 4110, "guardado");
  assert.equal(p.reserva.prontaMedia, "2027-05");
  assert.equal(p.reserva.prontaFixo, "2028-09"); // falta 25.132,65 ÷ 1.150,80 = 21,8 → 22 meses
  assert.equal(p.metas[0].meses, 13);
  close(p.metas[0].porMes, 1153.85, "meta por mês");
});
