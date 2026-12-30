// Nome com número (contador, 30/12): o app manda escrever "recebi a semana 5", e lia R$ 5,00. Toda frase que ele sugere, com qualquer nome,
// tem de fazer o mesmo que faz com um nome sem número. A pessoa é a de pendente-base.ts, com um ganho (ou uma conta) de 350 sem marcar.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

const GANHOS = [["Semana 5", "Semana extra"], ["Comissão apê 302", "Comissão apê novo"], ["13º", "Abono"], ["Freela 500", "Freela"]] as const;
const CONTAS = [["Parcela 3 do sofá", "Carnê do sofá"], ["Internet 500 mega", "Internet mega"], ["Cartão 2", "Cartão extra"]] as const;
const doc = (nome: string, eConta: boolean) => base({ tudo: true, semComissao: true, mercado: 2400, mexe: (d) => {
  if (!eConta) { d.incomes.push(ganho(9, "2026-12", nome, 350, 29, "Pendente")); return; }
  d.recurring.push(conta(13, nome, 350, 18));
  for (const month of ["2026-10", "2026-11"]) d.recurringPaid.push({ recurringId: 13, month, pago: true, paidAt: `${month}-18T12:00:00Z` });
} });
const PERGUNTAS = ["quanto posso gastar hoje?", "resumo", "o que falta pagar?", "o que falta receber?", "como fica meu saldo até o fim do mês?"];

/** O que está anotado, sem o nome: de uma pessoa para a outra, tem de ser igual. */
async function anotado(f: Pessoa, nome: string): Promise<string> {
  const d = await f.ler(), x = {
    ganhos: d.incomes.filter((i) => !i.auto).map((i) => [i.month, i.descricao, i.ganhoManual, i.status, i.valorRecebido, i.dia]), avulsas: d.bills.map((b) => [b.month, b.conta, b.valor, b.pago, b.dia]),
    fixas: d.recurring.map((r) => [r.conta, r.valor, r.valoresMes, r.dia]), pagas: d.recurringPaid.filter((p) => p.recurringId === 13).map((p) => [p.month, p.pago]), devo: d.aindaDevo, agenda: d.compromissos,
  };
  return JSON.stringify(x, null, 1).split(nome).join("NOME");
}
/** Tudo o que o app manda escrever sobre esse nome, naquele dia: nas respostas, nos botões, nos avisos e no que quem conversa lê. */
async function sugeridas(nome: string, eConta: boolean, dia: string): Promise<string[]> {
  const { runText } = await import("../src/lib/commands"), { rodarIniciativa } = await import("../src/lib/rodarIniciativa"), { fold } = await import("../src/lib/text"), todas = new Set<string>();
  const junta = (t: string, botoes: { texto: string }[] = []) => { for (const m of t.matchAll(/\*([^*\n]+)\*/g)) todas.add(m[1]); for (const b of botoes) todas.add(b.texto); };
  await pessoa(doc(nome, eConta), "2026-12-28", async (f) => { await f.dia(dia); for (const q of PERGUNTAS) { const r = await runText(q, { source: "whatsapp", today: dia, hora: 12, agora: new Date() }); junta(r.reply, r.botoes); } junta(await f.quadro()); });
  await pessoa(doc(nome, eConta), "2026-12-28", async (f) => {
    for (let hora = 9; hora < 20; hora++) { await f.dia(dia, hora); const r = await rodarIniciativa({ hoje: dia, hora, agora: new Date() }); if (r) junta(r.texto); }
    for (const m of (await f.ler()).conversa) junta("", m.cartoes?.botoes ?? []);
  });
  return [...todas].filter((x) => fold(x).includes(fold(nome).split(" ")[0]) && /\b(?:recebi|caiu|cai|paguei|pagar|pago)\b/.test(fold(x)));
}
const DELA = { ganho: ["recebi a NOME", "a NOME caiu", "já caiu a NOME", "recebi NOME de dezembro", "recebi 50 da NOME", "recebi 5 da NOME", "a NOME ainda não caiu"], conta: ["paguei a NOME", "não paguei NOME", "já paguei a NOME?", "vou pagar a NOME dia 10", "paguei 400 da NOME"] };

describe("a frase com o nome faz o mesmo que com um nome sem número", () => {
  for (const [lista, eConta] of [[GANHOS, false], [CONTAS, true]] as const) for (const [nome, liso] of lista) it(nome, async () => {
    let doApp = 0;
    for (const dia of eConta ? ["2026-12-31", "2027-01-10"] : ["2026-12-31", "2027-01-02"]) {
      const daqui = await sugeridas(nome, eConta, dia); doApp += daqui.length;
      for (const frase of new Set([...daqui, ...(eConta ? DELA.conta : DELA.ganho).map((x) => x.replace("NOME", nome.toLowerCase()))])) {
        const sem = frase.replace(new RegExp(nome, "i"), (t) => (t === t.toLowerCase() ? liso.toLowerCase() : liso)); assert.notEqual(sem, frase);
        const faz = async (n: string, t: string) => { let r = "", x = ""; await pessoa(doc(n, eConta), "2026-12-28", async (f) => { await f.dia(dia); r = await f.diz(t); x = await anotado(f, n); }); return { r, x }; };
        const a = await faz(nome, frase), b = await faz(liso, sem); assert.equal(a.x, b.x, `${dia}, "${frase}": ${a.r}\n"${sem}": ${b.r}`);
      }
    }
    assert.ok(doApp > 0, "o app não sugeriu nada com esse nome");
  });
});

describe("o número do fim do nome não come o valor (revisor, 30/12)", () => {
  // cada jeito de escrever um valor que começa pelo número do nome, e o que ele vale. Null: não disse valor, e é o esperado inteiro (350)
  const JEITOS: [jeito: string, vale: (n: number) => number | null][] = [
    ["N.500", (n) => n * 1000 + 500], ["N500", (n) => n * 1000 + 500], ["N.500,00", (n) => n * 1000 + 500], ["N.500,75", (n) => n * 1000 + 500.75], ["N.500 reais", (n) => n * 1000 + 500], ["R$ N.500", (n) => n * 1000 + 500], ["R$N.500", (n) => n * 1000 + 500], ["de N.500", (n) => n * 1000 + 500],
    ["N mil", (n) => n * 1000], ["Nmil", (n) => n * 1000], ["N mil reais", (n) => n * 1000], ["Nk", (n) => n * 1000], ["N,5 mil", (n) => n * 1000 + 500], ["N,5k", (n) => n * 1000 + 500], ["N5", (n) => n * 10 + 5], ["N50", (n) => n * 100 + 50],
    ["N,50", (n) => n + 0.5], ["R$ N", (n) => n], ["R$ N,00", (n) => n], ["N reais", (n) => n], ["N conto", (n) => n],
    // aqui o número é do nome, e o valor vem depois
    ["N de 500", () => 500], ["N 500", () => 500], ["N, 500", () => 500], ["N 2.500", () => 2500], ["N 500 reais", () => 500], ["N de 1,5 mil", () => 1500],
    ["N", () => null], ["N!", () => null], ["N de dezembro", () => null],
  ];
  const eles = (nome: string) => { const n = Number(nome.match(/\d+$/)![0]), base = nome.replace(/\d+$/, "").toLowerCase(); return JEITOS.map(([j, vale]) => ({ dito: base + j.replace("N", String(n)), vale: vale(n) })); };
  for (const nome of ["Comissão 2", "Semana 1", "Venda 3", "Freela do site 4"]) it(`recebi: ${nome}`, async () => {
    for (const { dito, vale } of eles(nome)) for (const [comeco, fim] of [["recebi ", ""], ["recebi a ", " hoje"], ["caiu a ", ""]] as const) await pessoa(doc(nome, false), "2026-12-28", async (f) => {
      const fala = comeco + dito + fim; await f.dia("2026-12-31"); const { saldo } = await f.foto(), r = await f.diz(fala); assert.equal((await f.foto()).saldo, Math.round((saldo + (vale ?? 350)) * 100) / 100, `${fala}: ${r}`);
      assert.notEqual((await f.ler()).incomes.find((i) => i.id === 9)!.status, "Pendente", fala); await f.diz("desfazer"); assert.equal((await f.foto()).saldo, saldo, fala);
    });
  });
  it("\"4x\" não é valor: entra o esperado inteiro, ou nada", async () => {
    for (const nome of ["Comissão 2", "Freela do site 4"]) await pessoa(doc(nome, false), "2026-12-31", async (f) => { const { saldo } = await f.foto(); await f.diz(`recebi ${nome.toLowerCase()}x`); assert.ok([saldo, saldo + 350].includes((await f.foto()).saldo), nome); });
  });
  it("com quem lê: o valor que ele entendeu fica", async () => {
    const acao = (valor: number) => ({ tipo: "recebimento", valor, descricao: "Comissão", categoria: "", data: "", parcelas: 0, noCartao: false, banco: "", dia: 0, ate: "", desde: "" });
    for (const [fala, valor] of [["recebi comissão 2.500", 2500], ["recebi a comissão 2 mil hoje, até que enfim", 2000], ["recebi comissão 2,5 mil", 2500]] as const) await pessoa(doc("Comissão 2", false), "2026-12-31", async (f) => {
      const { saldo } = await f.foto(); await f.diz(fala, { acoes: [acao(valor)], resposta: "Boa!" }); assert.equal((await f.foto()).saldo, saldo + valor, fala);
    });
  });
  for (const [nome, liso] of [["Escola 1", "Escola nova"], ["Cartão 2", "Cartão extra"]] as const) it(`paguei: ${nome}, igual a ${liso}`, async () => {
    for (const { dito, vale } of eles(nome)) {
      const faz = async (n: string, t: string) => { let r = "", x = ""; await pessoa(doc(n, true), "2026-12-28", async (f) => { await f.dia("2026-12-31"); r = await f.diz(t); x = await anotado(f, n); }); return { r, x }; };
      const deles = `paguei ${liso.toLowerCase()}${vale == null ? "" : ` ${String(vale).replace(".", ",")}`}`, a = await faz(nome, `paguei ${dito}`), b = await faz(liso, deles); assert.equal(a.x, b.x, `"paguei ${dito}": ${a.r}\n"${deles}": ${b.r}`);
    }
  });
});

describe("os números do contador: 31/12, 200 na conta e a Semana 5 de 350", () => {
  const em = (dia: string, fn: (f: Pessoa) => Promise<void>) => pessoa(doc("Semana 5", false), "2026-12-28", async (f) => { await f.dia(dia); await fn(f); });
  it("\"recebi a semana 5\": os 350, e desfazer volta", async () => {
    for (const fala of ["recebi a semana 5", "recebi semana 5", "Recebi a Semana 5!", "a semana 5 caiu", "a semana 5 já caiu", "recebi a semana 5 do patrão"]) await em("2026-12-31", async (f) => {
      const { saldo } = await f.foto(), r = await f.diz(fala); assert.match(r, /Semana 5: R\$ 350,00/, r); assert.equal((await f.foto()).saldo, saldo + 350, fala); await f.diz("desfazer"); assert.equal((await f.foto()).saldo, saldo);
    });
  });
  it("com outra coisa na frase, e com quem lê pondo o 5 como valor", async () => {
    await em("2026-12-31", async (f) => { const { saldo } = await f.foto(); await f.diz("recebi a semana 5 e gastei 30 no mercado"); assert.equal((await f.foto()).saldo, saldo + 320); });
    await em("2026-12-31", async (f) => { const { saldo } = await f.foto(); await f.diz("opa, recebi a semana 5 hoje cedo, finalmente", { comando: "recebi semana 5", resposta: "" }); assert.equal((await f.foto()).saldo, saldo + 350); });
    const acao = { tipo: "recebimento", valor: 5, descricao: "Semana 5", categoria: "", data: "", parcelas: 0, noCartao: false, banco: "", dia: 0, ate: "", desde: "" };
    await em("2026-12-31", async (f) => { const { saldo } = await f.foto(); await f.diz("a semana 5 finalmente caiu aqui, viu", { acoes: [acao], resposta: "Boa!" }); assert.equal((await f.foto()).saldo, saldo + 350); });
  });
  it("\"recebi 5\" e \"recebi 5 da semana 5\" continuam sendo R$ 5,00", async () => {
    for (const fala of ["recebi 5 da semana 5", "recebi R$ 5 da semana 5"]) await em("2026-12-31", async (f) => { const { saldo } = await f.foto(); await f.diz(fala); assert.equal((await f.foto()).saldo, saldo + 5, fala); });
    await em("2026-12-31", async (f) => { const antes = (await f.ler()).incomes.find((i) => i.id === 9); await f.diz("recebi 5"); assert.deepEqual((await f.ler()).incomes.find((i) => i.id === 9), antes); });
  });
  it("de quem recebe da 99, \"recebi 99 da semana 5\" é o valor", async () => {
    await em("2026-12-31", async (f) => { await f.muda((d) => { d.incomes.push(ganho(8, "2026-12", "99", 400, 30, "Pendente")); }); const { saldo } = await f.foto(); await f.diz("recebi 99 da semana 5"); assert.equal((await f.foto()).saldo, saldo + 99); });
  });
  it("dita duas vezes, não entra de novo", async () => {
    await em("2026-12-31", async (f) => { await f.diz("recebi a semana 5"); const { ganhos } = await f.foto(); await f.diz("recebi a semana 5"); assert.equal((await f.foto()).ganhos, ganhos); });
  });
});
