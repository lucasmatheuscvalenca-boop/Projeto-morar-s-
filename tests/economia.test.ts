// Uma economia achada por mês: juros, multa, tarifa, anuidade e IOF nos gastos; o total do ano no Resumo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tipoDoAchado } from "../src/lib/economia";

async function montar(gastos: [string, string, number, boolean][], hoje: string) {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const d = emptyDoc();
  for (const m of ["2026-10", "2026-11", "2026-12"]) ops.ensureMonth(d, m);
  for (const [mes, conta, valor, cartao] of gastos) ops.addBill(d, { month: mes, conta, dia: 5, valor, pago: true, noCartao: cartao, origem: "app" } as never);
  return computeAll(datasetOf(d), hoje);
}

test("o que é achado e o que não é", () => {
  assert.equal(tipoDoAchado("JUROS ROTATIVO"), "juros");
  assert.equal(tipoDoAchado("Encargos rotativo"), "juros");
  assert.equal(tipoDoAchado("IOF rotativo"), "iof");
  assert.equal(tipoDoAchado("Juros de atraso"), "multa");
  assert.equal(tipoDoAchado("Multa boleto escola"), "multa");
  assert.equal(tipoDoAchado("TAR PACOTE SERVICOS"), "tarifa");
  assert.equal(tipoDoAchado("Tarifa bancária"), "tarifa");
  assert.equal(tipoDoAchado("Cesta de serviços"), "tarifa");
  assert.equal(tipoDoAchado("ANUIDADE DIFERENCIADA 3/12"), "anuidade");
  // parecem, mas não são
  assert.equal(tipoDoAchado("Multa de trânsito"), null);
  assert.equal(tipoDoAchado("Estorno de tarifa"), null);
  assert.equal(tipoDoAchado("Rendimento juros"), null);
  assert.equal(tipoDoAchado("Ted enviada"), null);
  assert.equal(tipoDoAchado("Uber"), null);
});

test("o achado do mês anterior aparece só nos primeiros 10 dias e some ao dispensar", async () => {
  const { achadoParaMostrar, economiaDoMes, fraseDoAchado, linhaDoAchado, chaveDoAchado } = await import("../src/lib/economia");
  const gastos: [string, string, number, boolean][] = [
    ["2026-11", "Juros rotativo", 62.4, true],
    ["2026-11", "Tarifa pacote", 24, false],
    ["2026-11", "Mercado", 310, false],
    ["2026-12", "Tarifa pacote", 24, false],
  ];
  const c = await montar(gastos, "2026-12-03");
  const e = economiaDoMes(c, "2026-11")!;
  assert.equal(e.total, 86.4);
  assert.deepEqual(e.grupos.map((g) => g.tipo), ["juros", "tarifa"]);
  assert.match(fraseDoAchado(e), /^Juros R\$ 62,40 e tarifa do banco R\$ 24,00$/);
  assert.match(linhaDoAchado(e), /novembro: \*R\$ 86,40\*/);
  assert.equal(achadoParaMostrar(c, "2026-12-03", [])?.total, 86.4);
  assert.equal(achadoParaMostrar(c, "2026-12-11", []), null, "depois do dia 10 não aparece");
  assert.equal(achadoParaMostrar(c, "2026-12-03", [chaveDoAchado("2026-11")]), null, "dispensado");
  assert.equal(economiaDoMes(c, "2026-10"), null, "mês sem achado: nada");
});

test("o ano: os achados de cada mês e as assinaturas canceladas", async () => {
  const { economiaDoAno } = await import("../src/lib/economia");
  const c = await montar(
    [
      ["2026-10", "Anuidade cartão", 39, true],
      ["2026-11", "Juros rotativo", 62.4, true],
      ["2026-11", "Tarifa pacote", 24, false],
      ["2026-12", "IOF compra internacional", 5.5, true],
    ],
    "2026-12-12",
  );
  const respostas = {
    "a:netflix": { status: "cancelei" as const, em: "2026-10-20T10:00:00Z", valor: 44.9 },
    "a:spotify": { status: "uso" as const, em: "2026-10-20T10:00:00Z", valor: 21.9 },
    "subiu:a:disney:46.90": { status: "cancelei" as const, em: "2026-10-20T10:00:00Z" },
  };
  const a = economiaDoAno(c, "2026-12-12", respostas)!;
  // o que escapou, sem as assinaturas: tarifa e anuidade juntas, como no extrato
  assert.deepEqual(a.fontes.map((f) => [f.rotulo, f.valor, f.meses]), [
    ["Tarifas e anuidade", 63, 2],
    ["Juros e atraso", 62.4, 1],
    ["IOF", 5.5, 1],
  ]);
  assert.equal(a.total, 130.9);
  // cada fonte mostra os gastos achados, o maior primeiro, e o tipo que mais pesou (para o "como evitar")
  assert.deepEqual(a.fontes[0].itens, [
    { nome: "Anuidade cartão", mes: "2026-10", valor: 39 },
    { nome: "Tarifa pacote", mes: "2026-11", valor: 24 },
  ]);
  assert.equal(a.fontes[0].tipo, "anuidade");
  assert.equal(a.porMes.length, 12);
  assert.equal(a.porMes.find((x) => x.mes === "2026-11")!.valor, 86.4);
  // Netflix cancelada em outubro: novembro e dezembro sem pagar (2 x 44,90), numa linha à parte
  assert.deepEqual(a.canceladas, { valor: 89.8, meses: 2 });
  // só assinatura cancelada, nada escapou: ainda aparece (o cartão verde pequeno)
  const so = economiaDoAno(await montar([["2026-11", "Mercado", 50, false]], "2026-12-12"), "2026-12-12", respostas)!;
  assert.equal(so.total, 0);
  assert.deepEqual(so.fontes, []);
  assert.deepEqual(so.canceladas, { valor: 89.8, meses: 2 });
  assert.equal(economiaDoAno(await montar([["2026-11", "Mercado", 50, false]], "2026-12-12"), "2026-12-12", {}), null);
});
