// "Era a de janeiro" (#351), onde a troca errava a conta, o valor ou o mês, ou mudava o que não era dela. Tudo inventado, sem rede.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { conta, ganho, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01", DESDE = { inicio: "2026-12-01" }, T = "era a de janeiro";
/** 5/1, com a luz e a internet de dezembro em aberto */
const abre = (fn: (f: Pessoa) => Promise<void>, mexe?: (d: Doc) => void) => pessoa((d) => {
  d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = [DEZ, JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [ganho(1, DEZ, "Salário", 3000, 3, "Recebido", { tipo: "Fixo" }), ganho(2, JAN, "Salário", 3000, 3, "Recebido", { tipo: "Fixo" })];
  d.recurring = [conta(11, "Luz", 200, 15, DESDE), conta(12, "Internet", 100, 20, DESDE)]; d.recurringPaid = [];
  d.bills = [gasto(42, DEZ, "Mercado", 1900, 10)];
  d.settings.cartao = { id: "nu", nome: "Nubank", fechamento: 20, vencimento: 27, limite: null, desde: "2026-10-01" } as never;
  d.seq = { ...d.seq, income: 80, bill: 80, recurring: 80, action: 80 };
  mexe?.(d);
}, "2026-12-31", async (f) => { await f.dia("2027-01-05", 12); await fn(f); });
/** o que está pago (e por quanto, quando não é o de sempre), as compras e o dinheiro na conta */
const esta = async (f: Pessoa) => {
  const d = await f.ler(), vale = (id: number, m: string) => { const r = d.recurring.find((x) => x.id === id)!, v = r.valoresMes?.[m]; return `${r.conta}${r.conta === "Diarista" ? ` dia ${r.dia}` : ""} ${m.slice(5)}${v != null && v !== r.valor ? ` ${v}` : ""}`; };
  return [...d.recurringPaid.filter((p) => p.pago).map((p) => vale(p.recurringId, p.month)), ...d.bills.filter((b) => b.id !== 42 && b.pago).map((b) => `${b.conta} ${b.valor} ${b.month.slice(5)}${b.noCartao ? " cartão" : ""}`)].sort().join(", ");
};
const valores = async (f: Pessoa, id = 12) => (await f.ler()).recurring.find((r) => r.id === id)!.valoresMes ?? {};
const saldo = async (f: Pessoa) => (await f.foto()).saldo!;

describe("a troca paga a mesma conta, pelo mesmo valor", () => {
  it("\"foram 110\", dito depois de pagar, vai junto, e dezembro volta ao valor dele", () => abre(async (f) => {
    const era = await saldo(f); await f.diz("paguei a internet"); await f.diz("foram 110"); assert.equal(await esta(f), "Internet 12 110");
    await f.diz(T); assert.equal(await esta(f), "Internet 01 110"); assert.equal((await valores(f))[DEZ], undefined); assert.equal(await saldo(f), era - 110);
    await f.diz("desfazer"); assert.equal(await esta(f), "Internet 12 110"); await f.diz("desfazer"); await f.diz("desfazer"); assert.equal(await esta(f), ""); assert.equal(await saldo(f), era);
  }));
  it("\"a diarista do dia 22\" continua sendo a do dia 22", () => abre(async (f) => {
    await f.diz("paguei a diarista do dia 22"); assert.equal(await esta(f), "Diarista dia 22 12"); await f.diz(T); assert.equal(await esta(f), "Diarista dia 22 01");
  }, (d) => { d.recurring.push(conta(21, "Diarista", 120, 8, DESDE), conta(22, "Diarista", 130, 22, DESDE)); }));
  it("a conta posta pela tela, sem ser de todo mês, também troca pelo botão", () => abre(async (f) => {
    await f.diz("paguei o iptu"); assert.equal(await esta(f), "IPTU 300 12"); await f.diz(T); assert.equal(await esta(f), "IPTU 320 01"); await f.diz("desfazer"); assert.equal(await esta(f), "IPTU 300 12");
  }, (d) => { d.bills.push(gasto(50, DEZ, "IPTU", 300, 18, { pago: false }), gasto(51, JAN, "IPTU", 320, 18, { pago: false })); }));
  for (const fala of ["paguei o curso", "paguei o curso 160", "paguei o curso 160 no cartão"]) it(`a conta que acabou em dezembro não troca, e nada muda: "${fala}"`, () => abre(async (f) => {
    await f.diz(fala); const era = await esta(f), tem = await saldo(f), r = await f.diz("era o de janeiro"); assert.match(r, /Não achei Curso em janeiro, então não mudei nada/); assert.doesNotMatch(r, /paguei curso de janeiro/);
    assert.equal(await esta(f), era); assert.equal(await saldo(f), tem);
  }, (d) => { d.recurring.push(conta(20, "Curso", 150, 18, { ...DESDE, fim: DEZ })); }));
});

describe("só troca a conta de que ela fala", () => {
  it("com uma parte de outra conta paga depois, \"era a de janeiro\" não mexe na luz", () => abre(async (f) => {
    await f.diz("paguei a luz"); await f.diz("paguei uma parte da internet, 50"); const era = await esta(f); await f.diz(T); assert.equal(await esta(f), era);
    await f.diz("a luz era a de janeiro"); assert.match(await esta(f), /Luz 01/);
  }));
  for (const [antes, fala] of [["quais contas faltam?", "as de janeiro"], ["quanto foi a luz?", "a de janeiro"], [null, "e a de janeiro"], [null, "e a de janeiro?"]] as const) it(`"${fala}"${antes ? `, depois de "${antes}",` : ""} não é a troca`, () => abre(async (f) => {
    await f.diz("paguei a internet"); if (antes) await f.diz(antes); await f.diz(fala); assert.equal(await esta(f), "Internet 12");
  }));
  for (const fala of ["a de janeiro", "é a de janeiro", "Não era de dezembro, era de janeiro", "Ah, na verdade foi a internet de janeiro, tá?"]) it(`"${fala}", logo depois de pagar, é`, () => abre(async (f) => { await f.diz("paguei a internet"); await f.diz(fala); assert.equal(await esta(f), "Internet 01"); }));
  for (const [fala, ficou] of [["a luz", "Internet 12, Luz 01"], ["as duas", "Internet 01, Luz 01"]] as const) it(`"qual era a de janeiro?", respondido por escrito: "${fala}"`, () => abre(async (f) => {
    await f.diz("paguei a luz e a internet"); assert.match(await f.diz(T), /^Qual era a de janeiro: Luz ou Internet\?/); await f.diz(fala); assert.equal(await esta(f), ficou);
  }));
});

describe("a segunda conta nunca sai calada", () => {
  for (const [fala, resposta, ficou, saiu] of [["paguei a internet 110", T, "Internet 01 110", 110], ["paguei a internet de janeiro 110", T, "Internet 01 110", 110], ["paguei a internet 110", "paguei as duas", "Internet 01 110, Internet 12", 210]] as const) it(`com outro valor ("${fala}"), pergunta; "${resposta}"`, () => abre(async (f) => {
    const era = await saldo(f); await f.diz("paguei a internet"); assert.match(await f.diz(fala), /Você pagou as duas, ou era só a de janeiro\?/); assert.equal(await esta(f), "Internet 12");
    await f.diz(resposta); assert.equal(await esta(f), ficou); assert.equal(await saldo(f), era - saiu);
  }));
  it("o botão \"Paguei as duas\", tocado depois de outra mensagem, não vira um gasto chamado Duas", () => abre(async (f) => {
    await f.diz("paguei a internet"); await f.diz("paguei a internet de janeiro"); await f.diz("uber 20"); const r = await f.diz("paguei as duas"); assert.doesNotMatch(r, /anoto Duas/); assert.match(r, /mande paguei internet de janeiro/);
    await f.diz("paguei internet de janeiro"); await f.diz("paguei as duas"); assert.equal(await esta(f), "Internet 01, Internet 12, Uber 20 01"); assert.match(await f.diz("paguei as duas"), /já está anotado/); assert.equal(await esta(f), "Internet 01, Internet 12, Uber 20 01");
  }));
});

describe("as frases novas", () => {
  for (const [fala, ficou] of [["paguei a internet de janeiro no cartão", "Internet 01"], ["paguei a internet de janeiro no cartão em 2x", "Internet 01"]] as const) it(`"${fala}" e "foi no pix": continua a de janeiro, com a de dezembro em aberto`, () => abre(async (f) => {
    await f.diz(fala); assert.match(await f.diz("foi no pix"), /^Certo, a Internet foi no Pix/); assert.equal(await esta(f), ficou);
  }));
  it("a conta que o app ainda está perguntando qual é não \"entrou só como paga\"", () => abre(async (f) => {
    const r = await f.diz("aluguel 900 dia 5\nluz da praia 180 dia 2 paga\nluz 80 dia 9\nescola 450 dia 12"); assert.match(r, /Ainda não mudei nada/); assert.doesNotMatch(r, /entrou só como paga/);
  }, (d) => { d.recurring = []; d.bills = []; }));
});
