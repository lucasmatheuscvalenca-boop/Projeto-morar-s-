// "o condomínio ainda não paguei" > "Quando pagar, mande *paguei condomínio*" > "paguei sim": o app respondia "eu anoto *Sim* nos gastos",
// e "paguei sim 380" gravava um gasto chamado "Sim". Contas inventadas, com e sem o Claude.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, pessoa, type Doc } from "./pendente-base";
import { pagueiSim } from "../src/lib/contasConversa";

const acao = (tipo: string, descricao: string, mais = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais });

const COND = conta(81, "Condomínio", 400, 10), NAO = "o condomínio ainda não paguei", NADA = { acoes: [], comando: "", resposta: "" };
const com = (...contas: unknown[]) => base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(...(structuredClone(contas) as Doc["recurring"])); } });
const pagas = (d: Doc) => d.recurringPaid.filter((p) => p.pago && p.month >= "2026-11").map((p) => `${d.recurring.find((r) => r.id === p.recurringId)?.conta} ${p.month}`).sort();
const ja = async (f: { ler(): Promise<Doc> }) => pagas(await f.ler());
const semSim = (d: Doc, r: string) => assert.ok(!d.bills.some((b) => /^(?:sim|ela|eu)$/i.test(b.conta)), r);

describe("\"paguei sim\" é da conta que o app acabou de dizer", () => {
  for (const x of ["paguei sim", "já paguei sim", "sim, paguei", "Paguei sim!", "paguei sim ontem", "eu já paguei", "paguei ela", "paguei", "paguei ontem", "acabei de pagar", "paguei no pix"])
    for (const leu of [null, NADA]) it(`"${x}", ${leu ? "com quem leu sem achar nada" : "sem o Claude"}`, () => pessoa(com(COND), "2026-12-12", async (f) => {
      const antes = await ja(f); assert.match(await f.diz(NAO), /mande \*?paguei condomínio/);
      const r = await f.diz(x, leu), d = await f.ler();
      assert.match(r, /^Paga: Condomínio de dezembro 2026 · R\$ 400,00/); assert.deepEqual(pagas(d), [...antes, "Condomínio 2026-12"].sort(), r); semSim(d, r);
      await f.diz("desfazer"); assert.deepEqual(await ja(f), antes);
    }));
  it("com o valor: é o que ela pagou, e não um gasto chamado Sim", async () => {
    for (const x of ["paguei sim 380", "paguei sim, foram 380", "ontem eu paguei sim, foi R$ 380,00"]) await pessoa(com(COND), "2026-12-12", async (f) => {
      const gastos = (await f.ler()).bills.length; await f.diz(NAO); const r = await f.diz(x), d = await f.ler();
      assert.match(r, /^Paga: Condomínio de dezembro 2026 · R\$ 380,00/); assert.equal(d.recurring.find((c) => c.id === 81)!.valoresMes?.["2026-12"], 380, r); assert.equal(d.bills.length, gastos, r);
    });
  });
  it("no cartão, e com ponto ou número no nome", async () => {
    await pessoa(com(conta(83, "Dr. Silva", 150, 12)), "2026-12-12", async (f) => {
      await f.diz("o dr. silva ainda não paguei"); const r = await f.diz("paguei sim no cartão"), b = (await f.ler()).bills.at(-1)!;
      assert.match(r, /^Paga: Dr\. Silva de dezembro 2026 · R\$ 150,00 · no cartão/); assert.deepEqual([b.conta, b.valor, b.noCartao], ["Dr. Silva", 150, true], r);
    });
    await pessoa(com(conta(84, "Curso 2", 150, 12)), "2026-12-12", async (f) => {
      await f.diz("o curso 2 ainda não paguei"); const r = await f.diz("paguei sim"); assert.match(r, /^Paga: Curso 2 de dezembro 2026 · R\$ 150,00/);
    });
  });
  // (a luz, que venceu dia 10, paga antes: com ela em aberto e o condomínio só para o dia 20, o app pergunta qual. Ver troca-sem-repetir)
  it("o mês é o que o app disse, mesmo com a de novembro em aberto", () => pessoa(com(COND), "2026-12-12", async (f) => {
    await f.diz("paguei a luz"); assert.match(await f.diz("vou pagar o condomínio dia 20"), /Condomínio\*? de dezembro fica para/); const r = await f.diz("paguei sim"), p = await ja(f);
    assert.ok(p.includes("Condomínio 2026-12") && !p.includes("Condomínio 2026-11"), r);
  }));
  // o resto da frase é lido com um nome qualquer ("luz"): ele não pode ir parar na anotação, nem quando a conta já não está na lista
  it("o nome é sempre o que o app disse, também na compra que vai para a fatura", () => {
    const d = { recurring: [], conversa: [{ de: "banqueiro", texto: "Quando pagar, mande *paguei academia*.", at: "2026-12-12T12:00:00Z", via: "app" }] } as unknown as Doc, i = pagueiSim("paguei sim 50 no cartão", d, "2026-12-12")!;
    assert.equal(i.length, 1); assert.ok(i[0].kind === "pagar" && i[0].descricao === "academia" && i[0].valor === 50 && i[0].noCartao?.descricao === "academia", JSON.stringify(i)); assert.doesNotMatch(JSON.stringify(i), /luz/i);
  });
  it("a de toda semana: uma semana, e não o mês inteiro", () => pessoa(com(conta(21, "Faxina", 100, null, { semana: 5 })), "2026-12-12", async (f) => {
    await f.diz("a faxina ainda não paguei"); const r = await f.diz("paguei sim"); assert.match(r, /^Pago: R\$ 100,00 de Faxina/); assert.ok(!(await ja(f)).some((x) => /Faxina/.test(x)), r);
  }));
});

describe("sem dar para saber de qual, o app pergunta", () => {
  for (const [nome, antes, x, diz] of [
    ["ninguém falou de conta", [], "paguei sim", /^Qual conta você pagou\? Estas estão em aberto: .*Condomínio.*\. Mande \*?paguei\*? e o nome\.$/],
    ["com o valor", [], "paguei sim 380", /^Qual conta você pagou\?.* Mande \*?paguei\*?, o nome e o valor\.$/],
    ["duas contas na mesma resposta", ["o condomínio e a luz ainda não paguei"], "paguei sim", /^Qual conta você pagou\?/],
    ["outro assunto no meio", [NAO, "uber 25"], "paguei sim", /^Qual conta você pagou\?/],
    ["de novo, com a conta já paga", [NAO, "paguei sim"], "paguei sim", /^Qual conta você pagou\? Estas estão em aberto: (?!.*Condomínio)/],
    ["a repetida, que o app não anotou de novo", ["paguei a luz 210", "paguei a luz 210"], "paguei sim", /^Qual conta você pagou\?/],
  ] as const) for (const leu of [null, { acoes: [acao("pagar_conta", "Sim", { valor: /380/.test(x) ? 380 : null })] }]) it(`${nome}, ${leu ? "com quem leu" : "sem o Claude"}`, () => pessoa(com(COND), "2026-12-12", async (f) => {
    for (const a of antes) await f.diz(a);
    const era = await f.ler(), r = await f.diz(x, leu), d = await f.ler();
    assert.match(r, diz); semSim(d, r); assert.deepEqual([pagas(d), d.bills, d.esperando], [pagas(era), era.bills, era.esperando], r);
  }));
  it("depois de dar baixa em dezembro, \"paguei ontem\" não paga a de novembro", () => pessoa(com(COND), "2026-12-12", async (f) => {
    assert.match(await f.diz("paguei o condomínio"), /A de novembro também está em aberto/); await f.diz("paguei ontem"); assert.ok(!(await ja(f)).includes("Condomínio 2026-11"));
  }));
});

describe("quem leu vale mais", () => {
  it("achou outra conta: é ela", () => pessoa(com(COND), "2026-12-12", async (f) => {
    await f.diz(NAO); const r = await f.diz("paguei sim", { acoes: [acao("pagar_conta", "Luz")] }); assert.match(r, /^Paga: Luz/); assert.ok(!(await ja(f)).includes("Condomínio 2026-12"), r);
  }));
  it("perguntou: a pergunta dele fica", () => pessoa(com(COND), "2026-12-12", async (f) => {
    await f.diz(NAO); const antes = await ja(f); assert.match(await f.diz("paguei sim", { ...NADA, resposta: "Você pagou este mês ou o passado?" }), /^Você pagou este mês ou o passado\?$/); assert.deepEqual(await ja(f), antes);
  }));
  it("só disse \"boa, menos uma!\": a baixa acontece", () => pessoa(com(COND), "2026-12-12", async (f) => {
    await f.diz(NAO); const r = await f.diz("paguei sim", { ...NADA, resposta: "Boa, menos uma!" }); assert.ok((await ja(f)).includes("Condomínio 2026-12"), r);
  }));
  it("a conta que se chama mesmo \"Ela\" continua sendo ela", () => pessoa(com(COND, conta(82, "Ela", 50, 9)), "2026-12-12", async (f) => {
    await f.diz(NAO); assert.match(await f.diz("paguei ela"), /^Paga: Ela · R\$ 50,00/);
  }));
});
