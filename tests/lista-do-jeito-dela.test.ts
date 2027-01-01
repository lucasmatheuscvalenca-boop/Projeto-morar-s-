// A lista de contas do jeito que cada um escreve: "só esse mês: aluguel 990 dia 5", "aluguel 900 dia 5 pago" na primeira linha, "✅", "900 aluguel
// dia 5", "venc 05", "05/01" e "total 1090" no fim. O "pago" é só daquela linha, "05/01" é o dia de vencer, e o total não é mais um gasto.
// Sem o cérebro e com ele. Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01", ANO = "2027-01-01";
const acao = (tipo: string, descricao: string, x: Record<string, unknown> = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x });
const C = (...acoes: ReturnType<typeof acao>[]) => ({ acoes, mudancas: [], naoDeu: "" });
const gastou = (n: string, valor: number, data: string) => acao("gasto", n, { valor, data }), fixa = (n: string, valor: number, dia: number) => acao("conta_fixa", n, { valor, dia }), avulsa = (n: string, valor: number, data: string) => acao("conta_avulsa", n, { valor, data });
/** aluguel de 900 (dia 5), luz de 200 (dia 10) e internet de 100 (dia 20), de todo mês; em dezembro ela não marcou nenhuma */
const ini = (contas: string[]) => (d: Doc) => {
  d.comecoFeito = "2026-12-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = [DEZ, JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [DEZ, JAN].map((m, i) => ganho(i + 1, m, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Aluguel", 900, 5, { inicio: "2026-12-01" }), conta(12, "Luz", 200, 10, { inicio: "2026-12-01" }), conta(13, "Internet", 100, 20, { inicio: "2026-12-01" })].filter((r) => contas.includes(r.conta));
  d.recurringPaid = []; d.bills = []; d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};
const TODAS = ["Aluguel", "Luz", "Internet"];
/** o que está gravado, numa linha para cada coisa; o que já existia e não mudou não aparece */
async function gravado(f: Pessoa): Promise<string[]> {
  const d = await f.ler(), nome = (id: number) => d.recurring.find((r) => r.id === id)!.conta;
  return [
    ...d.recurring.flatMap((r) => [...(r.id < 60 && r.valor === { Aluguel: 900, Luz: 200, Internet: 100 }[r.conta] ? [] : [`${r.conta} ${r.valor} dia ${r.dia} todo mês`]), ...Object.entries(r.valoresMes ?? {}).map(([m, v]) => `${r.conta} de ${m}: ${v}`)]),
    ...d.recurringPaid.filter((p) => p.pago).map((p) => `pagou ${nome(p.recurringId)} de ${p.month}`),
    ...d.bills.map((b) => `${b.conta} ${b.valor} em ${b.month}-${String(b.dia).padStart(2, "0")} ${b.pago ? "pago" : "a vencer"}`),
  ].sort();
}
type Caso = [frase: string, fica: string[], ...cerebros: ReturnType<typeof C>[]];
async function confere(casos: Caso[], { dia = ANO, contas = TODAS, reply }: { dia?: string; contas?: string[]; reply?: (r: string, frase: string) => void } = {}) {
  await pessoa(ini(contas), dia, async (f) => {
    for (const [frase, fica, ...cerebros] of casos) for (const cerebro of [null, ...cerebros]) {
      const r = await f.diz(frase, cerebro), em = `${dia}, ${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${r}`;
      assert.deepEqual(await gravado(f), [...fica].sort(), em); reply?.(r, em);
      if (fica.length) { await f.diz("desfazer"); assert.deepEqual(await gravado(f), [], `desfazer, ${em}`); }
    }
  });
}

test("\"só esse mês: aluguel 990 dia 5\" muda só este mês, sem perguntar se já aconteceu; os outros meses seguem com o cadastrado", async () => {
  const so = [`Aluguel de ${JAN}: 990`], lido = [C(fixa("Aluguel", 990, 5)), C(avulsa("Aluguel", 990, "2027-01-05")), C(gastou("Aluguel", 990, "2026-12-05"))];
  await confere([
    ["só esse mês: aluguel 990 dia 5", so, ...lido], ["aluguel 990 só esse mês", so, C(fixa("Aluguel", 990, 5))], ["só em janeiro: aluguel 990 dia 5", so], ["esse mês o aluguel é 990", so], ["só no mês que vem: aluguel 990 dia 5", ["Aluguel de 2027-02: 990"]],
    ["só esse mês: aluguel 990 dia 5, luz 230 dia 10", [...so, `Luz de ${JAN}: 230`]], ["só esse mês:\naluguel 990 dia 5\nluz 230 dia 10\nipva 300 dia 12", [...so, `Luz de ${JAN}: 230`, `Ipva 300 em ${JAN}-12 a vencer`]],
  ], { reply: (r, em) => assert.doesNotMatch(r, /já aconteceu|vou gastar/, em) });
  // sem a conta cadastrada, é uma conta só deste mês; e "todo mês" continua mudando todos
  await confere([["só esse mês: aluguel 990 dia 5", [`Aluguel 990 em ${JAN}-05 a vencer`], C(avulsa("Aluguel", 990, "2027-01-05"))]], { contas: ["Luz"] });
  await confere([["todo mês: aluguel 990 dia 5", ["Aluguel 990 dia 5 todo mês"]]]);
});

test("o \"pago\", o \"ok\" e o \"✅\" valem só para aquela linha, em qualquer lugar da lista", async () => {
  const lidas = (a: string, b: string, c: string) => C(gastou("Aluguel", 900, a), gastou("Luz", 190, b), gastou("Internet", 100, c));
  const primeira = [`pagou Aluguel de ${DEZ}`, `Luz de ${JAN}: 190`], tudoPago = lidas("2026-12-05", "2026-12-10", "2026-12-20");
  await confere([
    ...["pago", "ok", "✅", "já paguei"].map((p): Caso => [`aluguel 900 dia 5 ${p}\nluz 190 dia 10\ninternet 100 dia 20`, primeira, tudoPago, C(acao("pagar_conta", "Aluguel", { valor: 900 }), fixa("Luz", 190, 10), fixa("Internet", 100, 20))]),
    ["✅ aluguel 900 dia 5\nluz 190 dia 10\ninternet 100 dia 20", primeira, tudoPago], ["aluguel 900 dia 5 pago, luz 190 dia 10, internet 100 dia 20", primeira, tudoPago],
    ["aluguel 900 dia 5\nluz 190 dia 10 pago\ninternet 100 dia 20", [`pagou Luz de ${DEZ}`, `Luz de ${DEZ}: 190`], tudoPago], ["aluguel 900 dia 5\nluz 190 dia 10 não paguei\ninternet 100 dia 20 ok", [`pagou Internet de ${DEZ}`, `Luz de ${JAN}: 190`], tudoPago],
    ["aluguel 900 dia 5 ✅\nluz 190 dia 10 ✅", [`pagou Aluguel de ${DEZ}`, `pagou Luz de ${DEZ}`, `Luz de ${DEZ}: 190`]], ["aluguel 900 ✅\nluz 190", primeira, C(gastou("Aluguel", 900, ANO), avulsa("Luz", 190, "2027-01-10"))],
  ]);
  // no dia 10, a paga é a de janeiro
  await confere([["aluguel 900 dia 5 pago\nluz 190 dia 10\ninternet 100 dia 20", [`pagou Aluguel de ${JAN}`, `Luz de ${JAN}: 190`], lidas("2027-01-05", "2027-01-10", "2026-12-20")]], { dia: "2027-01-10" });
});

test("\"900 aluguel dia 5\", \"venc 05\" e \"aluguel 900 05/01\" são a vencer, e nenhuma se repete", async () => {
  const luz = [`Luz de ${JAN}: 190`], pagas = C(gastou("Aluguel", 900, "2026-12-05"), gastou("Luz", 190, "2026-12-10")), outras = C(avulsa("Aluguel", 900, "2027-01-05"), avulsa("Luz", 190, "2027-01-10")), deJaneiro = C(gastou("Aluguel", 900, "2027-01-05"), gastou("Luz", 190, "2027-01-10"));
  const datas: Caso[] = [["aluguel 900 05/01\nluz 190 10/01", luz, outras, deJaneiro], ["05/01 aluguel 900\n10/01 luz 190", luz, outras]];
  await confere([
    ["900 aluguel dia 5", [], C(gastou("Aluguel", 900, "2026-12-05"))], ["900 aluguel dia 5\n190 luz dia 10", luz, pagas], ["aluguel 900 venc 05", []], ["aluguel 900 venc 05\nluz 190 venc 10", luz, pagas], ["aluguel 900 venc. 05/01\nluz 190 venc. 10/01", luz, outras], ["aluguel 900 05/01", []], ...datas,
    ["aluguel 900 05/01 ✅\nluz 190 10/01\ninternet 100 20/01", [`pagou Aluguel de ${JAN}`, ...luz], C(gastou("Aluguel", 900, "2027-01-05"), gastou("Luz", 190, "2027-01-10"), gastou("Internet", 100, "2027-01-20"))],
  ]);
  await confere([...datas, ["contas de janeiro\naluguel 950 05/01\nluz 190 10/01\nipva 300 12/01", [`Aluguel de ${JAN}: 950`, ...luz, `Ipva 300 em ${JAN}-12 a vencer`]]], { dia: "2026-12-28" });
  // sem a conta cadastrada, é a vencer também; e o gasto do dia a dia com a data de ontem continua gasto
  await confere([["aluguel 900 05/01\nluz 190 10/01", [`Aluguel 900 em ${JAN}-05 a vencer`, ...luz]]], { contas: ["Luz"] });
  await confere([["uber 25 03/01\nmercado 90 05/01", [`Uber 25 em ${JAN}-03 pago`, `Mercado 90 em ${JAN}-05 pago`]]], { dia: "2027-01-10" });
});

test("o total no fim da lista não vira gasto; se a soma não bate, o app diz os dois valores", async () => {
  const dois = [`Uber 25 em ${DEZ}-12 pago`, `Mercado 90 em ${DEZ}-12 pago`], g = (...x: [string, number][]) => C(...x.map(([n, v]) => gastou(n, v, "2026-12-12")));
  await confere([
    ["uber 25\nmercado 90\ntotal 115", dois, g(["Uber", 25], ["Mercado", 90], ["Total", 115]), g(["Uber", 25], ["Mercado", 90])], ["uber 25, mercado 90, total 115", dois], ["uber 25\nmercado 90\ntotal: R$ 115,00", dois], ["uber 25\nmercado 90\n= 115", dois], ["uber 25\nmercado 90\ndeu 115 no total", dois], ["total 115\nuber 25\nmercado 90", dois], ["uber 25 e mercado 90, deu 115", dois],
    ["aluguel 900 dia 5\nluz 190 dia 10\ntotal 1090", [`Luz de ${DEZ}: 190`], C(fixa("Aluguel", 900, 5), fixa("Luz", 190, 10), gastou("Total", 1090, "2026-12-12"))],
  ], { dia: "2026-12-12", reply: (r, em) => assert.doesNotMatch(r, /total/i, em) });
  await confere([["uber 25\nmercado 90\ntotal 120", dois, g(["Uber", 25], ["Mercado", 90], ["Total", 120])]], { dia: "2026-12-12", reply: (r, em) => assert.match(r.replace(/\u00a0/g, " "), /Você escreveu \*?R\$ 120,00\*? de total, e a soma do que eu li deu \*?R\$ 115,00\*?\. Não anotei o total: se faltou alguma coisa, mande só o que faltou\./, em) });
  // na lista comprida, que é conferida antes de gravar, o aviso vem junto; e o total do que entrou também não é mais dinheiro
  await pessoa(ini(TODAS), "2026-12-12", async (f) => {
    const lista = (total: number) => `uber 10\nuber 15\nmercado 90\npadaria 5\nposto 60\ntotal ${total}`, r = await f.diz(lista(200));
    assert.match(r, /são 5 lançamentos/); assert.match(r, /de total, e a soma/); assert.doesNotMatch(r, /6\. /); assert.equal((await f.ler()).listaPendente!.intents.length, 5);
    await f.diz("não"); assert.doesNotMatch(await f.diz(lista(180)), /de total/); await f.diz("não");
    await f.diz("recebi 200 da ana\nrecebi 300 do bruno\ntotal 500"); assert.deepEqual((await f.ler()).incomes.slice(2).map((i) => i.ganhoManual), [200, 300]);
  });
  // a loja que tem "total" no nome, e o total sozinho, continuam gastos
  await confere([["uber 25\nposto total 100", [dois[0], `Posto total 100 em ${DEZ}-12 pago`]], ["total 100", [`Total 100 em ${DEZ}-12 pago`]]], { dia: "2026-12-12" });
});
