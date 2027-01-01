// O que não tem explicação num saldo não some (#350). Uma regra só: a diferença daquele saldo, mais os gastos de antes contados depois e as contas que
// ele já não tinha, menos os ganhos que ele já tinha, mais o que os gastos de antes subiram, menos o que os ganhos subiram. "Lançar diferença" lança isso,
// e é isso que falta no saldo seguinte: "Bateu", só com zero. Pessoa e valores inventados; cada conta feita à mão ao lado do caso.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, ganho, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

const DEZ = "2026-12", form = (o: Record<string, unknown>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, String(v)); return f; }, r2 = (v: number) => Math.round(v * 100) / 100;
const tela = async (acao: string, ...a: unknown[]) => ((await import("../src/app/actions")) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[acao](...a);
const livre = async (f: Pessoa) => (await f.foto()).livre, saldo = async (f: Pessoa) => (await f.foto()).saldo;
const reais = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
/** Dia 16. Antes: salário 3.000, luz 200, mercado 212 (dia 10) e lanche 40 (dia 12): o app espera 2.548. Sem cair: a pensão de 400 (dia 15) e o aluguel que ela recebe, de 5.000 (dia 15). */
const casa = (fn: (f: Pessoa, tinha: number) => Promise<void>, nunca = false) => pessoa(base({ mercado: 212, nunca, semComissao: true, mexe: (d: Doc) => {
  d.incomes.push(ganho(30, DEZ, "Pensão", 400, 15, "Pendente", { tipo: "Outro" }), ganho(31, DEZ, "Sítio", 5000, 15, "Pendente", { tipo: "Outro" })); d.bills.push(gasto(50, DEZ, "Lanche", 40, 12));
} }), "2026-12-16", async (f) => { const tinha = (await saldo(f))!; assert.equal(tinha, nunca ? 2748 : 2548); await fn(f, tinha); });
type Passo = (f: Pessoa) => Promise<unknown>;
const diz = (t: string): Passo => (f) => f.diz(t), bill = (id: number, conta: string, dia: number, valor: number): Passo => () => tela("saveBillAction", form({ id, conta, dia, tipo: "Variável", pago: "on", valor }));
const mercado = (v: number) => bill(42, "Mercado", 10, v), lanche = (v: number) => bill(50, "Lanche", 12, v), semLanche: Passo = () => tela("deleteBillAction", form({ id: 50 }));
/** o saldo dito e a diferença que o app responde */
const ONDE = {
  conversa: {
    saldo: async (f: Pessoa, v: number) => { const r = await f.diz(`saldo ${v}`), m = r.match(/Diferença: \*?(-?)R\$\s([\d.]+,\d\d)/); assert.ok(m || /^Bateu/.test(r), r); return m ? Number(m[2].replace(".", "").replace(",", ".")) * (m[1] ? -1 : 1) : 0; },
    lanca: (f: Pessoa) => f.diz("lançar diferença"),
  },
  tela: {
    saldo: async (f: Pessoa, v: number) => ((await tela("conferirSaldoAction", undefined, form({ saldo: String(v).replace(".", ",") }))) as { resultado: { diferenca: number } }).resultado.diferenca,
    lanca: async (f: Pessoa) => ((await tela("lancarDiferencaAction", undefined, form({ diferenca: (await f.ler()).saldos.at(-1)!.diferenca }))) as { feito: string }).feito,
  },
};
/** nome, a diferença do saldo, o que ela contou depois, e o que ainda não tem explicação */
const CASOS: [string, number, Passo[], number, boolean?][] = [
  ["veio 180 a mais; o mercado foi 220 a mais e a pensão de 400 já estava lá: 180 + 220 - 400", 180, [mercado(432), diz("recebi a pensão ontem")], 0],
  ["veio 180 a mais; o mercado foi 620 a mais e a pensão de 400 já estava lá: 180 + 620 - 400", 180, [mercado(832), diz("recebi a pensão ontem")], 400],
  ["faltaram 10, e ela apagou o lanche de 40: - 10 - 40", -10, [semLanche], -50],
  ["e contou um gasto de 50 de ontem: - 10 - 40 + 50", -10, [semLanche, diz("gastei 50 ontem no bazar")], 0],
  ["vieram 4.870 a mais, e os 5.000 do sítio já estavam lá: 4.870 - 5.000", 4870, [diz("recebi o sítio ontem")], -130],
  ["faltaram 230, e a luz de 200 já tinha saído: - 230 + 200", -230, [diz("paguei a luz ontem")], -30, true],
  ["faltaram 100, e o mercado foi 250 a mais: - 100 + 250", -100, [mercado(462)], 150],
  ["faltaram 100, e ela contou 130 de ontem: - 100 + 130", -100, [diz("gastei 130 ontem no bazar")], 30],
  ["faltaram 300, 120 de ontem e o lanche que foi 70, e não 40: - 300 + 120 + 30", -300, [diz("gastei 120 ontem no bazar"), lanche(70)], -150],
  ["faltaram 300, e ela não contou nada", -300, [], -300],
];

for (const [onde, { saldo: dizSaldo, lanca }] of Object.entries(ONDE)) describe(`o que não tem explicação não some: pela ${onde}`, () => {
  for (const [nome, dif, passos, falta, nunca] of CASOS) {
    it(`no saldo seguinte: ${nome} = ${falta}`, () => casa(async (f, tinha) => {
      const banco = tinha + dif; assert.equal(await dizSaldo(f, banco), dif); await f.dia("2026-12-16", 15); for (const p of passos) await p(f);
      assert.equal(await saldo(f), banco); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, banco), falta);
    }, nunca));
    it(`lançar diferença: ${nome} = ${falta}`, () => casa(async (f, tinha) => {
      const banco = tinha + dif; await dizSaldo(f, banco); await f.dia("2026-12-16", 15); for (const p of passos) await p(f);
      const era = await livre(f), r = await lanca(f);
      if (falta) assert.match(r, falta < 0 ? /^Lancei .*como gasto em Outros/ : /^Lancei .*como ganho/, r); else assert.match(r, /já é o que você anotou ou corrigiu depois\. Não precisa lançar/, r);
      if (falta && onde === "conversa") assert.ok(r.includes(reais(Math.abs(falta))), r);
      assert.equal(await livre(f), r2(era + falta)); assert.equal(await saldo(f), banco);
      await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, banco), 0); assert.equal(await livre(f), r2(era + falta));
    }, nunca));
  }
  it("explicado tudo, e depois ela esqueceu 20: faltam só os 20", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha - 10); await f.dia("2026-12-16", 15); await semLanche(f); await f.diz("gastei 50 ontem no bazar"); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha - 30), -20);
  }));
  it("sem explicar: a diferença de um saldo soma com a do outro, e o gasto de hoje sai uma vez", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha - 30); await f.dia("2026-12-17"); await f.diz("gastei 25 na feira"); assert.equal(await dizSaldo(f, tinha - 30 - 25 - 12), -42);
  }));
});

describe("o que não muda", () => {
  const { saldo: dizSaldo, lanca } = ONDE.conversa;
  it("o saldo bateu com o lanche de 40, e o lanche foi 30: 10 ficam sem explicação, uma vez só", () => casa(async (f, tinha) => {
    assert.equal(await dizSaldo(f, tinha), 0); await lanche(30)(f); assert.equal(await saldo(f), tinha); assert.match(await lanca(f), /^Não tenho diferença para lançar/); await f.dia("2026-12-17");
    assert.equal(await dizSaldo(f, tinha), -10); const era = await livre(f); await lanca(f); assert.equal(await livre(f), era - 10); await f.dia("2026-12-18"); assert.equal(await dizSaldo(f, tinha), 0);
  }));
  it("lançou, bateu, e só depois apagou o gasto que não existiu: aparece, e não vira \"Bateu\"", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha + 40); await lanca(f); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha + 40), 0); await semLanche(f); await f.dia("2026-12-18"); assert.equal(await dizSaldo(f, tinha + 40), -40);
  }));
  it("o saldo bateu, e ela conta um gasto de ontem que não estava anotado: entraram 30 que ela não contou", () => casa(async (f, tinha) => {
    assert.equal(await dizSaldo(f, tinha), 0); await f.diz("gastei 30 ontem no bazar"); assert.equal(await saldo(f), tinha); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha), 30);
  }));
  it("o saldo bateu, ela conta 30 de ontem e o lanche foi 10 a menos: entraram 30 - 10 que ela não contou", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha); await f.diz("gastei 30 ontem no bazar"); await lanche(30)(f); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha), 20);
  }));
  it("lançada inteira, e depois ela conta o ganho: é o mesmo dinheiro, e o saldo seguinte mostra", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha + 400); await lanca(f); await f.diz("recebi a pensão ontem"); assert.equal(await saldo(f), tinha + 400); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha + 400), -400);
  }));
  it("lançada inteira, e depois ela conta o gasto: é o mesmo dinheiro, e o saldo seguinte mostra", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha - 100); await lanca(f); await f.diz("gastei 100 ontem no bazar"); assert.equal(await saldo(f), tinha - 100); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha - 100), 100);
  }));
  it("contou 100 de ontem, lançou os 200 que faltavam, e apagou os 100: eles voltam a faltar", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha - 300); await f.diz("gastei 100 ontem no bazar"); await lanca(f); const id = (await f.ler()).bills.find((b) => /bazar/i.test(b.conta))!.id;
    await tela("deleteBillAction", form({ id })); assert.equal(await saldo(f), tinha - 300); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha - 300), -100);
  }));
  it("o saldo guardado antes desta versão abre e segue a mesma conta: - 300 + 120 = - 180", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha - 300); await f.muda((d) => { delete d.saldos.at(-1)!.jaEra; }); await f.dia("2026-12-16", 15); await f.diz("gastei 120 ontem no bazar"); const era = await livre(f);
    assert.match(await lanca(f), /R\$\s180,00/); assert.equal(await livre(f), era - 180); assert.equal(await saldo(f), tinha - 300); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha - 300), 0);
  }));
  it("desfazer o lançamento traz de volta o que faltava, e só isso", () => casa(async (f, tinha) => {
    await dizSaldo(f, tinha - 300); await f.diz("gastei 100 ontem no bazar"); const era = await livre(f); await lanca(f); assert.equal(await livre(f), era - 200);
    await f.diz("desfazer"); assert.equal(await livre(f), era); await f.dia("2026-12-17"); assert.equal(await dizSaldo(f, tinha - 300), -200);
  }));
});
