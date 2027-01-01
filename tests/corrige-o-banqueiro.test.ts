// A pessoa corrige o banqueiro logo depois de anotar: "errado! foi ontem", "não foi isso, foi 38", "errado, o almoço foi no crédito". A queixa do começo
// não é nome de gasto, e o gasto que ela cita é o que muda, mesmo que não seja o último. Com e sem quem lê. Nomes e valores inventados.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { base, pessoa } from "./pendente-base";
import { contrario } from "../src/lib/contrario";
import { acertoDoCitado, semQueixa } from "../src/lib/frasesDoDia";
import { ops } from "../src/lib/repo";
import { emptyDoc, type Doc, type UndoOp } from "../src/lib/store";

const acao = (x: Record<string, unknown>) => ({ tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x });
const NUBANK = { id: "nu", nome: "Nubank", fechamento: 27, vencimento: 6, desde: "2026-10-01" }, INTER = { id: "inter", nome: "Inter", fechamento: 20, vencimento: 28, desde: "2026-10-01" };
const dela = (dois = false) => base({ nunca: true, semComissao: true, mexe: (d) => { d.settings.cartao = { ...NUBANK } as never; if (dois) d.settings.cartoes = [{ ...INTER }] as never; } });
const DIA = "2026-12-12", PADARIA = "gastei 32 na padaria", DOIS = "uber 25 e almoço 30";
/** Os gastos que ela anotou (o mercado do mês já vem com a pessoa): nome, valor, dia e como foi pago. */
const gastos = (d: Doc) => d.bills.filter((b) => b.tipo === "Variável" && b.conta !== "Mercado").map((b) => `${b.conta} ${b.valor} dia ${b.dia} ${b.noCartao ? `cartão${b.parcelas ? ` ${b.parcelas}x` : ""}` : b.forma ?? "conta"}`).sort();

describe("a queixa do começo não é nome de gasto", () => {
  test("o dia: com quem leu e sem ninguém para ler, o último passa para ontem", async () => {
    const leu = { acoes: [acao({ tipo: "corrigir", descricao: "Padaria", valor: 32, data: "2026-12-11", alvo: "gasto" })] };
    for (const [frase, cerebro] of [["errado! foi ontem", leu], ["errado! foi ontem", null], ["tá errado, foi ontem", null], ["não foi isso, foi ontem", null], ["opa, foi ontem", null], ["ei, foi ontem", null], ["não, foi ontem", null]] as const) await pessoa(dela(), DIA, async (f) => {
      await f.diz(PADARIA, null);
      assert.match(await f.diz(frase, cerebro), /Passei para ontem \(11\/12\): \*?Padaria/, frase);
      assert.deepEqual(gastos(await f.ler()), ["Padaria 32 dia 11 conta"], frase);
      await f.diz("desfazer", null); assert.deepEqual(gastos(await f.ler()), ["Padaria 32 dia 12 conta"], frase);
    });
  });
  test("o valor: corrige a padaria, e nunca nasce um gasto chamado \"Foi isso\"", async () => {
    for (const frase of ["não foi isso, foi 38", "não era isso, era 38", "tá errado, foi 38", "não é isso não, foram 38", "errado, 38"]) await pessoa(dela(), DIA, async (f) => {
      await f.diz(PADARIA, null); await f.diz(frase, null);
      assert.deepEqual(gastos(await f.ler()), ["Padaria 38 dia 12 conta"], frase);
      await f.diz("desfazer", null); assert.deepEqual(gastos(await f.ler()), ["Padaria 32 dia 12 conta"], frase);
    });
  });
  test("na dúvida de qual é (duas coisas, nenhuma, ou um empréstimo), pergunta e não grava", async () => {
    for (const antes of [DOIS, null, "emprestei 50 pro bruno"]) await pessoa(dela(), DIA, async (f) => {
      if (antes) await f.diz(antes, null);
      const era = gastos(await f.ler());
      for (const frase of ["não foi isso, foi 38", "você errou, foram 80"]) { assert.match(await f.diz(frase, null), /Qual (?:delas|lançamento) é/, `${antes}: ${frase}`); assert.deepEqual(gastos(await f.ler()), era, `${antes}: ${frase}`); }
    });
  });
  test("o que não é queixa, ou não traz o acerto, segue como veio", () => {
    for (const x of ["errado", "não foi isso", "não foi isso que eu gastei", "errado, quanto foi a luz?", "não é isso, quero ver minhas contas", "errado o troco do mercado 5", "não foi 32, foi 38", "não foi assim que eu falei", "mercado 45"]) assert.equal(semQueixa(x), null, x);
    assert.equal(semQueixa("errado, não foi 32, foi 38"), "não foi 32, foi 38"); assert.equal(semQueixa("errado! apaga isso"), "apaga isso");
    for (const t of ["errado ", "não foi isso ", "o almoço foi no crédito e "]) { const ini = process.cpuUsage(), x = t.repeat(30_000); semQueixa(x); acertoDoCitado(x); assert.ok(process.cpuUsage(ini).user < 500_000, t); } // (tempo de processador: o relógio passa do limite quando a máquina está cheia)
  });
});

describe("o gasto que ela cita é o que muda", () => {
  const leuGeral = { acoes: [], comando: "foi no cartão" };
  test("só ele vai para o cartão, para o pix ou para as parcelas, e cada desfazer volta um passo", async () => {
    for (const [frase, cerebro, fica] of [
      ["errado, o almoço foi no crédito", null, ["Almoço 30 dia 12 cartão", "Uber 25 dia 12 conta"]], ["errado, o almoço foi no crédito", leuGeral, ["Almoço 30 dia 12 cartão", "Uber 25 dia 12 conta"]],
      ["o uber foi no crédito", null, ["Almoço 30 dia 12 conta", "Uber 25 dia 12 cartão"]], ["o uber foi no crédito", leuGeral, ["Almoço 30 dia 12 conta", "Uber 25 dia 12 cartão"]],
      ["paguei o uber no crédito", null, ["Almoço 30 dia 12 conta", "Uber 25 dia 12 cartão"]], ["não, o almoço foi no pix", null, ["Almoço 30 dia 12 pix", "Uber 25 dia 12 conta"]],
      ["o almoço foi no cartão em 3x", null, ["Almoço 30 dia 12 cartão 3x", "Uber 25 dia 12 conta"]],
    ] as const) await pessoa(dela(), DIA, async (f) => {
      await f.diz(DOIS, null); const era = gastos(await f.ler()), saldo = (await f.foto()).saldo;
      assert.match(await f.diz(frase, cerebro), /Corrigi o gasto \*?(?:Almoço|Uber)\*? de R\$ \d\d,00: foi no /, frase);
      assert.deepEqual(gastos(await f.ler()), fica, frase);
      assert.equal((await f.foto()).saldo, saldo! + (/pix/.test(frase) ? 0 : /uber/.test(frase) ? 25 : 30), `${frase}: saldo`);
      await f.diz("desfazer", null); assert.deepEqual(gastos(await f.ler()), era, frase); assert.equal((await f.foto()).saldo, saldo, frase);
      await f.diz("desfazer", null); assert.deepEqual(gastos(await f.ler()), [], frase);
    });
  });
  test("os dois, um de cada vez; e, anotados em mensagens separadas, o \"foi no cartão\" de quem leu não cai no último", async () => {
    await pessoa(dela(), DIA, async (f) => {
      await f.diz("uber 25", null); await f.diz("almoço 30", null); await f.diz("o uber foi no crédito", leuGeral);
      assert.deepEqual(gastos(await f.ler()), ["Almoço 30 dia 12 conta", "Uber 25 dia 12 cartão"]);
      await f.diz("o almoço foi no crédito", null); assert.deepEqual(gastos(await f.ler()), ["Almoço 30 dia 12 cartão", "Uber 25 dia 12 cartão"]);
      assert.match(await f.diz("o almoço foi no crédito", null), /já está anotado assim/);
      await f.diz("desfazer", null); await f.diz("desfazer", null); assert.deepEqual(gastos(await f.ler()), ["Almoço 30 dia 12 conta", "Uber 25 dia 12 conta"]);
    });
  });
  test("com dois cartões, pergunta em qual; com dois ubers, pergunta qual deles", async () => {
    await pessoa(dela(true), DIA, async (f) => {
      await f.diz(DOIS, null); assert.match(await f.diz("errado, o almoço foi no crédito", null), /Foi em qual cartão\?/); await f.diz("inter", null);
      assert.deepEqual((await f.ler()).bills.filter((b) => b.noCartao).map((b) => [b.conta, b.cartaoId]), [["Almoço", "inter"]]);
      // em parcelas, continua no cartão que ela disse
      await f.diz("o almoço foi em 3x", null); assert.deepEqual((await f.ler()).bills.filter((b) => b.noCartao).map((b) => [b.conta, b.cartaoId, b.parcelas]), [["Almoço", "inter", 3]]);
    });
    await pessoa(dela(), DIA, async (f) => {
      await f.diz("uber 25", null); await f.diz("uber 30", null); const era = gastos(await f.ler());
      assert.match(await f.diz("o uber foi no crédito", null), /Você anotou \*?Uber\*? 2 vezes: R\$ 25,00 e R\$ 30,00\. Qual delas\?.*uber de 25 foi no crédito/); assert.deepEqual(gastos(await f.ler()), era);
      await f.diz("o uber de 25 foi no crédito", null); assert.deepEqual(gastos(await f.ler()), ["Uber 25 dia 12 cartão", "Uber 30 dia 12 conta"]);
    });
  });
});

test("os textos: 'nas faturas', o desfeito curto do empréstimo, e a pergunta de quem leu depois do que foi feito", async () => {
  await pessoa(dela(), DIA, async (f) => {
    await f.diz("tênis 300 no cartão em 3x", null);
    assert.match(await f.diz("o tênis foi 330", null), /Ele entra nas faturas de janeiro a março, que mudaram junto/);
  });
  await pessoa(dela(), DIA, async (f) => {
    await f.diz("emprestei 50 pro bruno", null);
    const r = await f.diz("você errou, foram 80", { acoes: [acao({ tipo: "desfazer" })], comando: "emprestei 80 para o Bruno" });
    assert.match(r, /^Desfeito: \*?Bruno\*? te deve R\$ 50,00\.?\n/); assert.match(r, /\*?Bruno\*? te deve \*?R\$ 80,00/);
    assert.deepEqual((await f.ler()).emprestimos?.map((e) => [e.pessoa, e.valor]), [["Bruno", 80]]);
  });
  await pessoa(dela(), DIA, async (f) => {
    await f.diz("paguei a internet", null);
    const r = await f.diz("errado, eu paguei só metade", { acoes: [acao({ tipo: "desfazer" }), acao({ tipo: "pagar_conta", descricao: "Internet", valor: 50 })], resposta: "E a outra metade, você vai pagar quando?" });
    assert.match(r, /^Desfeito: [^]*Pago: \*?R\$ 50,00[^]*E a outra metade, você vai pagar quando\?$/);
  });
});

test("o que foi desfeito junto com o gasto (fontes, dívidas, dia do fixo, quanto guardar) tem volta", () => {
  const d = emptyDoc();
  Object.assign(d, { fontes: [{ id: "f1", nome: "Salário" }], sobre: ["mora com a irmã"], dividas: [{ id: "x", nome: "Loja" }], dividasPagas: [] }); Object.assign(d.settings, { diaFixo: 7, metaGuardar: 0.2, guardarDesde: "2026-11" });
  const passos = [{ op: "setFontes", value: [], sobre: [] }, { op: "setDividas", value: [], pagas: [] }, { op: "setDiaFixo", value: undefined }, { op: "setMetaGuardar", value: 0 }] as UndoOp[];
  for (const p of passos) { const x = structuredClone(d), volta = contrario(x, p); assert.ok(volta, p.op); ops.applyUndo(x, structuredClone(p)); assert.notDeepEqual(x, d, p.op); for (const v of volta!) ops.applyUndo(x, v); assert.deepEqual(JSON.parse(JSON.stringify(x)), JSON.parse(JSON.stringify(d)), p.op); }
});
