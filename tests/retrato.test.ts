import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "retrato-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;
delete process.env.KV_REST_API_URL;
delete process.env.ANTHROPIC_API_KEY;

import { guardarRetrato, parcelasDosGrupos, retratoDe, retratoTexto, legendaRetrato, type ParcelaRetrato } from "../src/lib/retrato";
import { lerExtratoCompleto } from "../src/lib/extrato";

const HOJE = "2026-12-18";
const P = (mes: string, classe: ParcelaRetrato["classe"], valores: number[], categoria?: string): ParcelaRetrato => ({ mes, classe, valores, ...(categoria ? { categoria } : {}) });
const MES = (mes: string, k = 1): ParcelaRetrato[] => [
  P(mes, "gasto", [1100 * k], "Casa"), P(mes, "gasto", [300 * k, 340 * k], "Mercado"), P(mes, "gasto", [200 * k, 210 * k], "Alimentação"),
  P(mes, "gasto", [120 * k, 100 * k], "Transporte"), P(mes, "gasto", [80 * k], "Saúde"), P(mes, "gasto", [50 * k]), P(mes, "entrada", [3400 * k]),
];

test("retrato: a média dos meses passados, as 4 maiores e o resto; o mês de hoje fica de fora", () => {
  let g = guardarRetrato(undefined, [...MES("2026-10"), ...MES("2026-11"), P("2026-12", "gasto", [9999], "Lazer")], "Nubank", "agora");
  const r = retratoDe(g, HOJE)!;
  assert.deepEqual(r.meses, ["2026-10", "2026-11"]);
  assert.deepEqual(r.fatias, [{ nome: "Casa", valor: 1100 }, { nome: "Mercado", valor: 640 }, { nome: "Alimentação", valor: 410 }, { nome: "Transporte", valor: 220 }, { nome: "O resto", valor: 130, resto: true }]);
  assert.equal(r.sai, 2500);
  assert.equal(r.entra, 3400);
  assert.equal(r.sobra, 900);
  assert.equal(r.fatura, 0);
  // o mesmo extrato mandado de novo não soma em dobro
  g = guardarRetrato(g, [...MES("2026-10"), ...MES("2026-11")], "Nubank", "depois");
  assert.deepEqual(retratoDe(g, HOJE), r);
  // um extrato só dos últimos dias de novembro não apaga o mês inteiro que já foi lido
  g = guardarRetrato(g, [P("2026-11", "gasto", [30], "Lazer")], "Nubank", "depois");
  assert.deepEqual(retratoDe(g, HOJE), r);
  // outro banco no mesmo mês soma
  g = guardarRetrato(g, [P("2026-10", "gasto", [200], "Casa"), P("2026-11", "gasto", [200], "Casa")], "Inter", "depois");
  assert.equal(retratoDe(g, HOJE)!.fatias[0].valor, 1300);
  assert.match(retratoTexto(r), /Você gasta em média \*R\$ 2\.500\* por mês:\n• Casa R\$ 1\.100/);
  assert.match(retratoTexto(r), /Entra R\$ 3\.400 · Sai R\$ 2\.500 · Sobra R\$ 900/);
  assert.match(legendaRetrato(r), /média de out e nov.*uns \*R\$ 2\.500\* por mês, a maior parte com casa e mercado/);
});

test("retrato: a fatura do cartão é uma fatia com o aviso; Pix para pessoas conta; falta em vermelho", () => {
  const g = guardarRetrato(undefined, [P("2026-11", "gasto", [900], "Casa"), P("2026-11", "fatura_cartao", [1500]), P("2026-11", "pix_pessoa", [200, 100]), P("2026-11", "entrada", [2000])], null, "agora");
  const r = retratoDe(g, HOJE)!;
  assert.deepEqual(r.fatias.map((f) => [f.nome, f.valor]), [["Fatura do cartão", 1500], ["Casa", 900], ["Pix para pessoas", 300]]);
  assert.equal(r.fatura, 1500);
  assert.equal(r.sobra, -700);
  assert.match(retratoTexto(r), /Falta R\$ 700/);
  assert.match(retratoTexto(r), /A fatura do cartão entra inteira/);
});

test("retrato: sem mês passado não há retrato; mês pela metade fica fora da média", () => {
  assert.equal(retratoDe(undefined, HOJE), null);
  assert.equal(retratoDe(guardarRetrato(undefined, MES("2026-12"), null, "a"), HOJE), null);
  const meio = [P("2026-09", "gasto", [40], "Lazer")];
  const r = retratoDe(guardarRetrato(undefined, [...meio, ...MES("2026-10"), ...MES("2026-11")], null, "a"), HOJE)!;
  assert.deepEqual(r.meses, ["2026-10", "2026-11"]);
});

test("retrato: o leitor próprio tira o resumo dos grupos (fatura à parte, dinheiro entre contas de fora)", () => {
  const texto = [
    "05/11 PIX RECEBIDO LOJA EXEMPLO SALARIO 3.000,00 C", "10/11 PIX ENVIADO IMOBILIARIA ALUGUEL -900,00", "12/11 COMPRA DEBITO SUPERMERCADO BOM -250,00",
    "15/11 COMPRA DEBITO UBER -30,00", "18/11 PAGAMENTO FATURA CARTAO -800,00", "20/11 APLICACAO CDB -500,00", "22/11 COMPRA DEBITO FARMACIA -45,00",
  ].join("\n");
  const ps = parcelasDosGrupos(lerExtratoCompleto(texto, HOJE).grupos);
  const r = retratoDe(guardarRetrato(undefined, ps, null, "a"), HOJE)!;
  assert.deepEqual(r.fatias.map((f) => [f.nome, f.valor]), [["Casa", 900], ["Fatura do cartão", 800], ["Mercado", 250], ["Saúde", 45], ["O resto", 30]]);
  assert.equal(r.entra, 3000);
  assert.equal(r.sai, 2025);
});

test("retrato: o extrato colado guarda o retrato, devolve o card uma vez e responde a 'meu retrato'", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const linhas = (mm: string) => [
    `05/${mm} PIX RECEBIDO LOJA EXEMPLO SALARIO 3.000,00 C`, `10/${mm} PIX ENVIADO IMOBILIARIA ALUGUEL -900,00`, `12/${mm} COMPRA DEBITO SUPERMERCADO BOM -250,00`,
    `15/${mm} COMPRA DEBITO UBER -30,00`, `22/${mm} COMPRA DEBITO FARMACIA -45,00`,
  ];
  const EXTRATO = [...linhas("10"), ...linhas("11"), "02/12 COMPRA DEBITO PADARIA -12,00"].join("\n");
  const u = await criarUsuario("Retrato", "retratada", "senha-do-retrato");
  assert.ok(u.usuario, u.erro);
  await comUsuario(u.usuario!.id, async () => {
    // no começo guiado o retrato não sai a cada arquivo (fica no botão do fim): aqui, já passou dele
    await mutate((d) => { d.comecoFeito = HOJE; });
    const antes = await runText("meu retrato", { source: "whatsapp", today: HOJE });
    assert.match(antes.reply, /Ainda não tenho o seu retrato/);
    assert.equal(antes.retrato, undefined);
    const r = await runText(EXTRATO, { source: "whatsapp", today: HOJE });
    assert.ok(r.retrato, "o card do retrato vai junto da resposta do extrato");
    assert.deepEqual(r.retrato!.meses, ["2026-10", "2026-11"]);
    assert.equal(r.retrato!.sai, 1225);
    assert.equal(r.retrato!.entra, 3000);
    assert.doesNotMatch(r.reply, /Seu retrato/, "no WhatsApp o retrato vai só no card, não no texto");
    const d = await readDoc();
    assert.ok(d.retrato && Object.keys(d.retrato.fontes).length >= 2);
    assert.ok(!d.bills.some((b) => b.month < "2026-12"), "os meses passados não viram meses do app");
    const deNovo = await runText(EXTRATO, { source: "whatsapp", today: HOJE });
    assert.equal(deNovo.retrato, undefined, "o mesmo extrato de novo não manda o card outra vez");
    const pedido = await runText("meu retrato", { source: "whatsapp", today: HOJE });
    assert.ok(pedido.retrato && pedido.soRetrato);
    const noApp = await runText("quanto gasto em média?", { source: "app", today: HOJE });
    assert.match(noApp.reply, /Você gasta em média \*R\$ 1\.225\* por mês/);
  });
});

test("retrato: o card em imagem é desenhado (PNG)", async () => {
  const { retratoPng } = await import("../src/lib/cartaoZap");
  const g = guardarRetrato(undefined, [...MES("2026-10"), ...MES("2026-11"), P("2026-10", "fatura_cartao", [800]), P("2026-11", "fatura_cartao", [800])], null, "a");
  const png = await retratoPng(retratoDe(g, HOJE)!);
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  if (process.env.RETRATO_SAIDA) fs.writeFileSync(process.env.RETRATO_SAIDA, png);
});
