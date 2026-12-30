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
