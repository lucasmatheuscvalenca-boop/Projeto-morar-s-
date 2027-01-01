// "foi no cartão", "foi no dinheiro" logo depois de uma mensagem com um gasto e mais alguma coisa: só o gasto muda, o resto da mensagem fica, e cada
// "desfazer" volta um passo, sem sumir com dinheiro, grupo nem cartão. Vale para qualquer pessoa (não é coisa do modo teste). Nomes e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, pessoa } from "./pendente-base";
import { computeAll } from "../src/lib/finance";
import { livreDoMes } from "../src/lib/diaADia";
import { datasetOf } from "../src/lib/repo";
import { tirarParaRefazer } from "../src/lib/contrario";
import { emptyDoc, noModoTeste, type Doc } from "../src/lib/store";

const acao = (x: Record<string, unknown>) => ({ tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x });
const separa = (dividiu: boolean, ...grupos: [string, string[]][]) => ({ separa: { dividiu, grupos: grupos.map(([nome, itens]) => ({ nome, itens })), ganhos: [] } });
const NUBANK = { id: "nu", nome: "Nubank", fechamento: 27, vencimento: 6, desde: "2026-10-01" };
const dela = (cartao = true) => base({ nunca: true, semComissao: true, mexe: (d) => { if (cartao) d.settings.cartao = { ...NUBANK } as never; } });
/** O que importa ver: o livre do mês, o gasto, os grupos, os cartões e o que entrou. */
const retrato = (d: Doc, nome: string) => {
  const m = computeAll(datasetOf(d), "2026-12-12").months.find((x) => x.key === "2026-12")!;
  return {
    livre: Math.round(livreDoMes(m).livre * 100) / 100,
    gasto: d.bills.filter((b) => b.conta === nome).map((b) => `${b.valor} ${b.noCartao ? "cartão" : b.forma ?? "conta"}`).join(", "),
    grupos: (d.separa?.grupos ?? []).join(", "),
    cartoes: [d.settings.cartao, ...(d.settings.cartoes ?? [])].flatMap((c) => (c ? [c.nome] : [])).join(", "),
    ganhos: d.incomes.filter((i) => i.status === "Recebido").map((i) => i.descricao).join(", "),
  };
};

test("a padaria com o grupo novo: 'foi no cartão' muda só a padaria, e desfazer duas vezes volta um passo de cada vez", async () => {
  await pessoa(dela(), "2026-12-12", async (f) => {
    assert.equal(noModoTeste(), false);
    await f.diz("separo em casa e lazer", separa(true, ["Casa", ["luz"]], ["Lazer", ["cinema"]]));
    const antes = retrato(await f.ler(), "Padaria");
    await f.diz("padaria 32 no débito, e padaria é do trabalho", { ...separa(false, ["Trabalho", ["padaria"]]), acoes: [acao({ descricao: "Padaria", valor: 32, forma: "debito" })] });
    const noDebito = retrato(await f.ler(), "Padaria");
    assert.deepEqual([noDebito.livre, noDebito.gasto, noDebito.grupos], [antes.livre - 32, "32 debito", "Casa, Lazer, Trabalho"]);
    for (const [frase, gasto, livre] of [["foi no cartão", "32 cartão", antes.livre], ["foi no dinheiro", "32 dinheiro", antes.livre - 32]] as const) {
      await f.diz(frase, null);
      assert.deepEqual(retrato(await f.ler(), "Padaria"), { ...noDebito, gasto, livre }, frase);
      assert.match(await f.diz("desfazer", null), /Voltou o de antes: \*?R\$ 32,00/);
      assert.deepEqual(retrato(await f.ler(), "Padaria"), noDebito, `${frase} e desfazer`);
    }
    await f.diz("foi no cartão", null); await f.diz("deixa como tava", null);
    assert.deepEqual(retrato(await f.ler(), "Padaria"), noDebito, "deixa como tava");
    await f.diz("desfazer", null);
    assert.deepEqual(retrato(await f.ler(), "Padaria"), antes, "o segundo desfazer tira o gasto e o grupo que veio com ele");
  });
});

test("o cartão cadastrado na mesma mensagem do gasto continua cadastrado quando o gasto foi no dinheiro", async () => {
  for (const ja of [false, true]) await pessoa(dela(ja), "2026-12-12", async (f) => {
    const antes = retrato(await f.ler(), "Gasto");
    await f.diz("meu cartão inter fecha dia 5 e vence dia 12, e gastei 70 nele", { acoes: [acao({ tipo: "cartao", descricao: "Inter", dia: 5, vencimento: 12 }), acao({ descricao: "Gasto", valor: 70, no_cartao: true, cartao: "Inter" })] });
    const nele = retrato(await f.ler(), "Gasto"), cartoes = ja ? "Nubank, Inter" : "Inter";
    assert.deepEqual([nele.livre, nele.gasto, nele.cartoes], [antes.livre, "70 cartão", cartoes]);
    await f.diz("foi no dinheiro", null);
    assert.deepEqual(retrato(await f.ler(), "Gasto"), { ...nele, gasto: "70 dinheiro", livre: antes.livre - 70 });
    await f.diz("desfazer", null);
    assert.deepEqual(retrato(await f.ler(), "Gasto"), nele);
    await f.diz("desfazer", null);
    assert.deepEqual(retrato(await f.ler(), "Gasto"), antes);
  });
});

test("o que veio junto com o gasto não some: o dinheiro que entrou, a conta paga, o saldo do banco", async () => {
  await pessoa(dela(), "2026-12-12", async (f) => {
    const antes = retrato(await f.ler(), "Padaria");
    // sem o cérebro também
    await f.diz("recebi 500 da ana e gastei 32 na padaria", null);
    const juntos = retrato(await f.ler(), "Padaria");
    assert.equal(juntos.livre, antes.livre + 468);
    await f.diz("foi no cartão", null);
    assert.deepEqual(retrato(await f.ler(), "Padaria"), { ...juntos, gasto: "32 cartão", livre: antes.livre + 500 });
    await f.diz("desfazer", null); assert.deepEqual(retrato(await f.ler(), "Padaria"), juntos);
    await f.diz("desfazer", null); assert.deepEqual(retrato(await f.ler(), "Padaria"), antes);

    await f.diz("paguei a luz e gastei 32 na padaria", { acoes: [acao({ tipo: "pagar_conta", descricao: "Luz" }), acao({ descricao: "Padaria", valor: 32 })] });
    const pagas = async () => (await f.ler()).recurringPaid.filter((p) => p.pago).length, quantas = await pagas();
    assert.ok(quantas > 0);
    await f.diz("foi no cartão", null); assert.equal(await pagas(), quantas);
    await f.diz("desfazer", null); assert.equal(await pagas(), quantas);
    await f.diz("desfazer", null); assert.equal(await pagas(), quantas - 1);

    await f.diz("meu saldo é 500 e gastei 32 na padaria", { acoes: [acao({ tipo: "saldo_banco", valor: 500 }), acao({ descricao: "Padaria", valor: 32 })] });
    const saldo = async () => (await f.ler()).saldos.at(-1)?.saldo;
    assert.equal(await saldo(), 500);
    await f.diz("foi no cartão", null); assert.equal(await saldo(), 500);
    await f.diz("desfazer", null); assert.equal(await saldo(), 500);
    await f.diz("desfazer", null); assert.equal(await saldo(), undefined);
  });
});

test("o gasto que saiu de uma meta devolve o dinheiro a ela antes de ser refeito, e o resto da mensagem fica", () => {
  const d = emptyDoc(), em = new Date().toISOString();
  d.metas = [{ id: 7, nome: "Viagem", alvo: 1000, atual: 300 }] as never;
  d.bills = [{ id: 1, month: "2026-12", conta: "Hotel", tipo: "Variável", dia: 12, valor: 80, pago: true, noCartao: false, origem: "app", createdAt: em, doDono: { para: "Viagem", valor: 80, meta: 7 } }] as never;
  d.incomes = [{ id: 2, month: "2026-12", descricao: "Ana", ganhoManual: 500, status: "Recebido" }] as never;
  d.metas[0].atual = 220;
  d.actions = [{ id: 3, source: "app", summary: "x", undone: false, createdAt: em, undo: [{ op: "deleteIncome", id: 2 }, { op: "deleteBill", id: 1 }, { op: "setMetaAtual", id: 7, value: 300 }] }];
  const refez = tirarParaRefazer(d, 1, 1);
  assert.ok(refez); assert.deepEqual([d.bills.length, d.incomes.length, d.metas[0].atual], [0, 1, 300]);
});
