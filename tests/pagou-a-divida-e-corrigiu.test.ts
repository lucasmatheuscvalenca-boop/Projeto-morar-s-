// "Paguei 500 da tia" e, logo depois, "foi no pix", "foi no cartão", "não, foram 450", "apaga": a dívida continua baixada, com o valor certo, e cada
// "desfazer" volta um passo. Antes, dizer a forma de pagamento fazia a dívida subir de novo. Vale para qualquer pessoa. Nomes e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, pessoa } from "./pendente-base";
import { computeAll } from "../src/lib/finance";
import { mesCalculado } from "../src/lib/perguntas";
import { livreDoMes } from "../src/lib/diaADia";
import { datasetOf, ops } from "../src/lib/repo";
import type { Doc } from "../src/lib/store";

const EM = "2026-11-10T12:00:00.000Z";
const TIA = { id: "t1", nome: "Tia", saldo: 6120, juros: 0, em: EM, comeco: 7000 };
const EMP = { id: "e1", nome: "Empréstimo", saldo: 6120, juros: 0.02, em: EM, comeco: 7000, parcela: 500 };
const NUBANK = { id: "nu", nome: "Nubank", fechamento: 27, vencimento: 6, desde: "2026-10-01" };
const INTER = { id: "inter", nome: "Inter", fechamento: 27, vencimento: 6, desde: "2026-10-01" };
/** A pessoa com esta dívida. `conta`: a parcela de 500 está nas contas do mês, no dia 15. */
const com = (divida: Record<string, unknown>, o: { conta?: true; dois?: true } = {}) => base({ nunca: true, semComissao: true, mexe: (d) => {
  d.settings.cartao = { ...NUBANK } as never;
  if (o.dois) d.settings.cartoes = [{ ...INTER }] as never;
  if (o.conta) d.recurring.push({ ...structuredClone(d.recurring[0]), id: 51, conta: "Empréstimo", valor: 500, dia: 15, inicio: "2026-12-01" });
  d.dividas = [{ ...divida, ...(o.conta ? { conta: 51, nasContas: true } : {}) }] as never; d.dividasPagas = [];
} });
const r2 = (v: number) => Math.round(v * 100) / 100;
/** O que importa: quanto falta da dívida, o que foi pago, o livre do mês e a fatura de janeiro. */
const retrato = (d: Doc) => {
  const ds = datasetOf(d), c = computeAll(ds, "2026-12-12"), m = mesCalculado(c, ds, "2026-12", "2026-12-12")!, jan = mesCalculado(c, ds, "2027-01", "2026-12-12")!;
  return {
    falta: (d.dividas ?? []).map((x) => x.saldo).join(), quitadas: (d.dividasPagas ?? []).map((x) => x.nome).join(),
    pago: d.bills.filter((b) => b.id > 42).map((b) => `${b.valor} dia ${b.dia} ${b.noCartao ? `cartão${b.cartaoId ? ` ${b.cartaoId}` : ""}${b.parcelas ? ` ${b.parcelas}x` : ""}` : b.forma ?? "-"}`).join(", "),
    contas: d.recurringPaid.filter((p) => p.pago && p.month === "2026-12").length, ate: d.recurring.find((r) => r.id === 51)?.fim ?? "", livre: r2(livreDoMes(m).livre), fatura: r2(jan.avulsas.filter((b) => b.fatura).reduce((t, b) => t + b.valor, 0)),
  };
};
type F = Parameters<Parameters<typeof pessoa>[2]>[0];
const ve = async (f: F) => retrato(await f.ler());
/** Diz cada frase, confere o que mudou e desfaz uma por uma, voltando por cada retrato. */
async function passoAPasso(f: F, passos: [string, Partial<ReturnType<typeof retrato>>, Record<string, unknown>?][]) {
  const fotos = [await ve(f)];
  for (const [frase, muda, leu] of passos) {
    const r = await f.diz(frase, leu ?? null), agora = await ve(f);
    assert.deepEqual(agora, { ...fotos.at(-1)!, ...muda }, `${frase}: ${r}`);
    fotos.push(agora);
  }
  for (const [frase] of [...passos].reverse()) { fotos.pop(); await f.diz("desfazer", null); assert.deepEqual(await ve(f), fotos.at(-1), `desfazer "${frase}"`); }
}
const HOJE = "2026-12-12", LIVRE = 100;

test("pagou a dívida e disse como: no Pix, no dinheiro, no cartão, em 2x ou ontem, ela continua baixada", async () => {
  for (const leu of [false, true]) for (const [frase, muda] of [
    ["foi no pix", { pago: "500 dia 12 pix" }], ["foi no dinheiro", { pago: "500 dia 12 dinheiro" }],
    ["foi no cartão", { pago: "500 dia 12 cartão", livre: LIVRE, fatura: 500 }], ["foi em 2x", { pago: "500 dia 12 cartão 2x", livre: LIVRE, fatura: 250 }], ["foi ontem", { pago: "500 dia 11 -" }],
  ] as [string, object][]) await pessoa(com(TIA), HOJE, (f) => passoAPasso(f, [
    ["paguei 500 da tia", { falta: "5620", pago: "500 dia 12 -", livre: LIVRE - 500 }, leu ? { comando: "paguei 500 da dívida da tia" } : undefined],
    [frase, muda, leu ? { comando: frase } : undefined],
  ]));
});

test("no cartão, não, no Pix, e foram 450: a dívida acompanha o valor, e cada desfazer volta um passo", async () => {
  await pessoa(com(TIA), HOJE, (f) => passoAPasso(f, [
    ["paguei 500 da tia", { falta: "5620", pago: "500 dia 12 -", livre: LIVRE - 500 }],
    ["foi no cartão", { pago: "500 dia 12 cartão", livre: LIVRE, fatura: 500 }],
    ["não, foi no pix", { pago: "500 dia 12 pix", livre: LIVRE - 500, fatura: 0 }],
    ["não, foram 450", { falta: "5670", pago: "450 dia 12 pix", livre: LIVRE - 450 }],
  ]));
  await pessoa(com(TIA), HOJE, (f) => passoAPasso(f, [
    ["paguei 500 da tia", { falta: "5620", pago: "500 dia 12 -", livre: LIVRE - 500 }],
    ["não, foram 450", { falta: "5670", pago: "450 dia 12 -", livre: LIVRE - 450 }],
    ["foi no pix", { pago: "450 dia 12 pix" }],
  ]));
  await pessoa(com(TIA, { dois: true }), HOJE, async (f) => {
    await f.diz("paguei 500 da tia", null);
    assert.match(await f.diz("foi no cartão", null), /Foi em qual cartão\?/);
    await f.diz("inter", null);
    const d = await ve(f);
    assert.deepEqual([d.falta, d.pago], ["5620", "500 dia 12 cartão inter"]);
  });
});

test("a parcela inteira, sem conta no mês: a forma não mexe na dívida, e o valor corrigido mexe", async () => {
  const pagou = ["paguei 500 do empréstimo", { falta: "5742.4", pago: "500 dia 12 -", livre: LIVRE - 500 }] as [string, object];
  await pessoa(com(EMP), HOJE, (f) => passoAPasso(f, [pagou, ["foi no pix", { pago: "500 dia 12 pix" }], ["não, foram 450", { falta: "5792.4", pago: "450 dia 12 pix", livre: LIVRE - 450 }]]));
  await pessoa(com(EMP), HOJE, (f) => passoAPasso(f, [pagou, ["foi no cartão", { pago: "500 dia 12 cartão", livre: LIVRE, fatura: 500 }]]));
  await pessoa(com(EMP), HOJE, (f) => passoAPasso(f, [["paguei 700 do empréstimo", { falta: "5542.4", pago: "700 dia 12 -", livre: LIVRE - 700 }], ["não, foram 650", { falta: "5592.4", pago: "650 dia 12 -", livre: LIVRE - 650 }]]));
  // apagou o pagamento: a dívida volta, e o mês fica em aberto para pagar de novo
  await pessoa(com(EMP), HOJE, async (f) => {
    await f.diz("paguei 500 do empréstimo", null);
    await f.diz("apaga o gasto dívida: empréstimo de 500", null);
    assert.deepEqual([(await ve(f)).falta, (await f.ler()).dividas?.[0].pagas], ["6120", {}]);
    await f.diz("paguei 500 do empréstimo", null);
    assert.equal((await ve(f)).falta, "5742.4");
  });
});

test("a parcela que está nas contas: foi no cartão e foram 450 também chegam na dívida", async () => {
  const pagou = ["paguei a parcela do empréstimo", { falta: "5742.4", contas: 1 }] as [string, object];
  await pessoa(com(EMP, { conta: true }), HOJE, (f) => passoAPasso(f, [pagou, ["não, foram 450", { falta: "5792.4", livre: LIVRE - 450 }]]));
  await pessoa(com(EMP, { conta: true }), HOJE, (f) => passoAPasso(f, [pagou, ["foi no cartão", { pago: "500 dia 12 cartão", livre: LIVRE, fatura: 500 }], ["não, foi no pix", { pago: "", livre: LIVRE - 500, fatura: 0 }]]));
  await pessoa(com(EMP, { conta: true }), HOJE, (f) => passoAPasso(f, [
    ["paguei o empréstimo no cartão", { falta: "5742.4", contas: 1, pago: "500 dia 12 cartão", livre: LIVRE, fatura: 500 }],
    ["corrige o empréstimo para 450", { falta: "5792.4", pago: "450 dia 12 cartão", fatura: 450 }],
  ]));
  // uma parte da parcela: a forma não muda nada, e a dívida segue baixada
  for (const frase of ["foi no pix", "foi no cartão"]) await pessoa(com(EMP, { conta: true }), HOJE, async (f) => {
    await f.diz("paguei 200 do empréstimo", null);
    const antes = await ve(f);
    await f.diz(frase, null);
    assert.deepEqual([antes.falta, await ve(f)], ["5920", antes], frase);
  });
});

test("o pagamento que acabou com a dívida: no Pix ela segue quitada, e se foi menos ela volta com o que falta", async () => {
  const pouca = { ...TIA, saldo: 200 }, pagou = ["paguei 200 da tia", { falta: "", quitadas: "Tia", pago: "200 dia 12 -", livre: LIVRE - 200 }] as [string, object];
  await pessoa(com(pouca), HOJE, (f) => passoAPasso(f, [pagou, ["foi no pix", { pago: "200 dia 12 pix" }], ["não, foram 150", { falta: "50", quitadas: "", pago: "150 dia 12 pix", livre: LIVRE - 150 }]]));
  // deu 300 para quem devia 200: 250 ainda paga tudo, 150 não
  await pessoa(com(pouca), HOJE, (f) => passoAPasso(f, [
    ["paguei 300 da tia", { falta: "", quitadas: "Tia", pago: "300 dia 12 -", livre: LIVRE - 300 }],
    ["não, foram 250", { pago: "250 dia 12 -", livre: LIVRE - 250 }], ["não, foram 150", { falta: "50", quitadas: "", pago: "150 dia 12 -", livre: LIVRE - 150 }],
  ]));
  // quitou e contou outra dívida com o mesmo nome: mexer no pagamento velho não cria uma segunda
  await pessoa(com(pouca), HOJE, async (f) => {
    await f.diz("paguei 200 da tia", null);
    await f.muda((d) => { d.dividas = [...(d.dividas ?? []), { ...TIA, id: "t2", saldo: 900 }] as never; });
    await f.diz("apaga o gasto dívida: tia de 200", null);
    const d = await ve(f);
    assert.deepEqual([d.falta, d.pago], ["900", ""]);
  });
  // a última parcela, e a conta do mês que tinha saído junto com a dívida
  await pessoa(com({ ...EMP, saldo: 480 }, { conta: true }), HOJE, (f) => passoAPasso(f, [
    ["paguei a parcela do empréstimo", { falta: "", quitadas: "Empréstimo", contas: 1, ate: "2026-12" }], ["não, foram 450", { falta: "39.6", quitadas: "", ate: "", livre: LIVRE - 450 }],
  ]));
  await pessoa(com({ ...EMP, saldo: 1000 }, { conta: true }), HOJE, async (f) => {
    await f.diz("paguei 1000 a mais do empréstimo", null);
    assert.deepEqual([(await ve(f)).quitadas, (await f.ler()).recurring.some((r) => r.id === 51)], ["Empréstimo", false]);
    await f.diz("não, foram 900", null);
    const d = await ve(f);
    assert.deepEqual([d.falta, d.quitadas, (await f.ler()).recurring.some((r) => r.id === 51 && !r.fim)], ["100", "", true]);
    await f.diz("desfazer", null);
    assert.deepEqual([(await ve(f)).quitadas, (await f.ler()).recurring.some((r) => r.id === 51)], ["Empréstimo", false]);
  });
});

test("corrigiu para mais do que faltava e voltou atrás: a dívida nunca fica maior do que era, nem na lista com R$ 0,00", async () => {
  const falta = async (f: F) => { const r = await ve(f); return [r.falta, r.quitadas]; };
  for (const [divida, passos] of [
    // faltavam 200 e ela pagou 500: corrigir para 450 não deixa nada faltando
    [{ ...EMP, saldo: 200 }, [["paguei 500 do empréstimo", "", "Empréstimo"], ["não, foram 450", "", "Empréstimo"], ["não, foram 1000", "", "Empréstimo"], ["não, foram 150", "54", ""]]],
    // digitou 9000 no lugar de 500: 6.120 + 122,40 de juros - 500
    [EMP, [["paguei 500 do empréstimo", "5742.4", ""], ["não, foram 9000", "", "Empréstimo"], ["não, foram 500", "5742.4", ""]]],
    // a última parcela: 480 + 9,60 de juros - 450
    [{ ...EMP, saldo: 480 }, [["paguei 500 do empréstimo", "", "Empréstimo"], ["não, foram 450", "39.6", ""]]],
    [TIA, [["paguei 500 da tia", "5620", ""], ["não, foram 9000", "", "Tia"], ["não, foram 500", "5620", ""]]],
    [{ ...TIA, saldo: 200 }, [["paguei 300 da tia", "", "Tia"], ["não, foram 150", "50", ""], ["não, foram 300", "", "Tia"], ["não, foram 150", "50", ""]]],
  ] as [Record<string, unknown>, [string, string, string][]][]) await pessoa(com(divida), HOJE, async (f) => {
    const fotos = [await falta(f)];
    for (const [frase, resta, quitada] of passos) { await f.diz(frase, null); assert.deepEqual(await falta(f), [resta, quitada], frase); fotos.push([resta, quitada]); }
    while (fotos.length > 1) { fotos.pop(); await f.diz("desfazer", null); assert.deepEqual(await falta(f), fotos.at(-1), "desfazer"); }
  });
});

test("ela disse que quitou: corrigir ou apagar um pagamento antigo não traz a dívida de volta", async () => {
  for (const frase of ["quitei a dívida da tia", "apaga a dívida da tia"]) await pessoa(com(TIA), HOJE, async (f) => {
    await f.diz("paguei 500 da tia", null); await f.diz(frase, null);
    assert.equal((await ve(f)).falta, "", frase);
    await f.muda((d) => { ops.updateBill(d, d.bills.find((b) => b.id > 42)!.id, { valor: 450 }); });
    assert.equal((await ve(f)).falta, "", `${frase}: o pagamento virou 450`);
    await f.muda((d) => { ops.deleteBill(d, d.bills.find((b) => b.id > 42)!.id); });
    assert.deepEqual([(await ve(f)).falta, (await ve(f)).quitadas], ["", "Tia"], `${frase}: apagou o pagamento`);
  });
});

test("300 a mais e a última parcela: apagar os 300 devolve a dívida certa, e a parcela desmarcada volta inteira", async () => {
  await pessoa(com({ ...EMP, saldo: 780 }, { conta: true }), HOJE, async (f) => {
    await f.diz("paguei 300 a mais do empréstimo", null); await f.diz("paguei a parcela do empréstimo", null);
    assert.deepEqual([(await ve(f)).falta, (await ve(f)).quitadas, (await ve(f)).ate], ["", "Empréstimo", "2026-12"]);
    await f.muda((d) => { ops.deleteBill(d, d.bills.find((b) => b.id > 42)!.id); });
    // 780 + 15,60 de juros - 500; a conta continua nos outros meses
    assert.deepEqual([(await ve(f)).falta, (await ve(f)).ate], ["295.6", ""]);
    await f.muda((d) => { ops.setRecurringPaid(d, 51, "2026-12", false); });
    assert.equal((await ve(f)).falta, "780");
  });
});
