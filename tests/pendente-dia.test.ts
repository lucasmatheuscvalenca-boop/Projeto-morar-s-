// "Não, vou receber tal outro dia; não, vou pagar tal outro dia. O app muda a data." (Lucas, 30/12). A resposta com dia, à pergunta do
// dia e sozinha: muda só aquele mês, nunca a conta de todo mês, e o livre dos meses e a soma ficam iguais. A pessoa é a de
// pendente-base.ts: em 28/12, sem dizer da internet (100, dia 20) nem da comissão (800, dia 22). Contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, limpo, pessoa, trecho, type Doc, type Pessoa } from "./pendente-base";

/** O app acabou de perguntar: "Já pagou a internet?" ou "A comissão já caiu?". */
const perguntou = (f: Pessoa, e: Partial<NonNullable<Doc["esperando"]>>) => f.muda((d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), ...e }; });
const responde = async (f: Pessoa, pedido: string, t: string) => { await perguntou(f, { um: [pedido] }); return f.diz(t); };
const em = (dia: string, fn: (f: Pessoa) => Promise<void>, ini = base()) => pessoa(ini, "2026-12-28", async (f) => { if (dia !== "2026-12-28") await f.dia(dia); await fn(f); });
const fixa = async (f: Pessoa, id = 12) => (await f.ler()).recurring.find((r) => r.id === id)!;
const pede = async (f: Pessoa) => limpo(trecho(await f.mes(), "Pede atenção", "</section>"));

const agendou = (descricao: string) => ({ tipo: "compromisso", valor: null, descricao, data: "2027-01-10", no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" });

describe("a conta: \"vou pagar dia 10\"", () => {
  it("cada jeito de dizer o dia, no dia 28/12 e em 1/1: muda só a de dezembro, e a soma dos meses fica igual", async () => {
    for (const [dia, fala, data] of [
      ["2026-12-28", "vou pagar dia 30", "30/12"], ["2026-12-28", "vou pagar dia 10", "10/01"], ["2026-12-28", "não, vou pagar dia 10", "10/01"], ["2026-12-28", "só dia 10", "10/01"],
      ["2026-12-28", "semana que vem", "04/01"], ["2026-12-28", "vou pagar semana que vem", "04/01"], ["2026-12-28", "mês que vem", "20/01"], ["2026-12-28", "ainda não, só consigo pagar dia 8 de janeiro", "08/01"],
      ["2026-12-31", "vou pagar dia 10", "10/01"], ["2027-01-01", "vou pagar dia 10", "10/01"], ["2027-01-08", "vou pagar amanhã", "09/01"], ["2027-01-31", "vou pagar dia 10", "10/02"], ["2027-02-01", "vou pagar dia 10", "10/02"], ["2027-03-01", "semana que vem", "08/03"],
    ] as const) await em(dia, async (f) => {
      const antes = await f.foto(), soma = await f.soma();
      const r = await responde(f, dia < "2027" ? "paguei internet" : "paguei internet de dezembro", fala);
      assert.match(r, new RegExp(`Internet de dezembro.*${data}`), `${dia}, ${fala}: ${r}`);
      const x = await f.foto(); assert.deepEqual([x.livre, x.saldo, x.contas], [antes.livre, antes.saldo, antes.contas], `${dia}, ${fala}`);
      assert.deepEqual(await f.soma(), soma); assert.equal((await fixa(f)).dia, 20); assert.equal((await f.ler()).compromissos?.length ?? 0, 0);
      await f.diz("desfazer"); assert.deepEqual(await f.foto(), antes, `${dia}, ${fala}`);
    });
  });
  it("a de dezembro, para 10/1: na Agenda e na lista com o dia novo, sem \"venceu\"; em 10/1 ela pede atenção", async () => {
    await em("2026-12-28", async (f) => {
      await responde(f, "paguei internet", "vou pagar dia 10"); assert.doesNotMatch(limpo(await f.agenda()), /Internet/); assert.match(limpo(await f.agenda("2027-01")), /Internet de dezembro vence dom, 10/);
      await f.dia("2027-01-01");
      const r = await f.diz("o que falta pagar?"); assert.match(r, /De dezembro, em aberto\nInternet: R\$ 100,00 · fica para 10\/01/, r);
      const ag = limpo(await f.agenda()); assert.doesNotMatch(ag, /Vencidas/, ag.slice(0, 400)); assert.match(ag, /Internet de dezembro vence dom, 10/, ag);
      assert.doesNotMatch(await pede(f), /Internet de dezembro/); assert.match(await f.quadro(), /Internet R\$ 100,00, ela disse que paga em 10\/1/);
      assert.equal((await f.foto()).icone, 0); assert.equal((await f.foto()).porDia, 25); // a conta continua reservada: 100 em 4 dias
      await f.dia("2027-01-10"); assert.match(await pede(f), /Internet de dezembro/); assert.equal((await f.foto()).icone, 2); // com a luz de janeiro, também do dia 10
      await f.diz("paguei a internet"); assert.ok((await f.ler()).recurringPaid.some((p) => p.recurringId === 12 && p.month === "2026-12" && p.pago)); assert.doesNotMatch(limpo(await f.agenda()), /Internet de dezembro/);
    });
  });
  it("quem não marca conta nenhuma respondeu: agora ela sai do que dá por dia", async () => {
    // com o saldo dito, em 8/1 ela só está na lista: 3.200 − 300 de janeiro = 2.900 em 28 dias. Com a internet de dezembro, 2.800
    await em("2026-12-31", async (f) => {
      await f.diz("saldo 200"); await f.dia("2027-01-05"); await f.diz("recebi o salário"); await f.dia("2027-01-08"); assert.equal((await f.foto()).porDia, 103.57);
      await responde(f, "paguei internet de dezembro", "vou pagar dia 10"); assert.equal((await f.foto()).porDia, 100);
    }, base({ nunca: true, mercado: 2800 }));
  });
  it("\"vou pagar hoje\" e o dia que ela já tem não mudam nada", async () => {
    await em("2026-12-28", async (f) => { const antes = JSON.stringify((await f.ler()).recurring); for (const t of ["vou pagar hoje", "ainda não"]) { const r = await responde(f, "paguei internet", t); assert.match(r, /fica como está/, r); } const d = await f.ler(); assert.equal(JSON.stringify(d.recurring), antes); assert.equal(d.aindaDevo, undefined); });
  });
  it("sem pergunta: a frase inteira muda o dia, e não cria mais o lembrete \"Pagar a internet só\"", async () => {
    for (const fala of ["vou pagar a internet só dia 10 de janeiro", "vou pagar a internet dia 10", "a internet eu só consigo pagar dia 10", "ainda não paguei a internet, vou pagar dia 10"]) await em("2026-12-28", async (f) => {
      const r = await f.diz(fala); assert.match(r, /Internet de dezembro.*10\/01/, `${fala}: ${r}`); assert.equal((await f.ler()).compromissos?.length ?? 0, 0, fala); assert.equal((await fixa(f)).dia, 20, fala);
    });
    // quem lê entendeu como agenda: dá no mesmo
    await em("2026-12-28", async (f) => { const r = await f.diz("olha, a internet acho que só vou conseguir pagar lá pro dia 10", { acoes: [agendou("Pagar a internet só")] }); assert.match(r, /Internet de dezembro.*10\/01/, r); assert.equal((await f.ler()).compromissos?.length ?? 0, 0); });
  });
  it("em aberto em mais de um mês: a que já passou do dia agora; antes disso, a do mês que acabou", async () => {
    // a internet de dezembro e a de janeiro em aberto
    for (const [dia, fala, ref] of [["2027-02-02", "vou pagar a internet dia 10", "rec:12:2027-01"], ["2027-02-02", "vou pagar a internet de dezembro dia 10", "rec:12:2026-12"], ["2027-01-22", "vou pagar a internet dia 30", "rec:12:2027-01"]] as const) await em("2027-01-22", async (f) => {
      await f.muda((d) => { d.recurringPaid.push({ recurringId: 11, month: "2027-01", pago: true, paidAt: "2027-01-10T12:00:00Z" }); });
      if (dia > "2027-01-22") await f.dia(dia); const r = await f.diz(fala), d = await f.ler(); assert.deepEqual(Object.keys(d.aindaDevo ?? {}), [ref], `${dia}, ${fala}: ${r}`);
    });
  });
  it("o que não é conta daqui continua sendo lembrete, e \"muda a internet para dia 10\" muda todos os meses", async () => {
    await em("2026-12-28", async (f) => { await f.diz("olha, acho que vou pagar o dentista lá pro dia 10", { acoes: [agendou("Pagar o dentista")] }); await f.diz("então me lembra da internet lá pro dia 10", { acoes: [agendou("Pagar a internet")] }); assert.equal((await f.ler()).compromissos?.length, 2); assert.equal((await f.ler()).aindaDevo, undefined); });
    await em("2026-12-28", async (f) => { await f.diz("muda a internet para dia 10"); assert.equal((await fixa(f)).dia, 10); });
  });
  it("a conta de uma vez só: no mesmo mês muda o dia dela; em outro, continua em dezembro com o dia novo", async () => {
    const ini = base({ mexe: (d) => { d.bills.push({ ...d.bills[2], id: 50, conta: "Dentista", tipo: "Fixa", dia: 15, valor: 60, pago: false }); } });
    await em("2026-12-28", async (f) => {
      await responde(f, "paguei dentista", "vou pagar dia 30"); assert.equal((await f.ler()).bills.find((b) => b.id === 50)!.dia, 30);
      await responde(f, "paguei dentista", "vou pagar dia 10"); const b = (await f.ler()).bills.find((x) => x.id === 50)!; assert.equal(b.month, "2026-12"); assert.equal(await f.livre("2026-12"), 840);
      await f.dia("2027-01-02"); assert.match(limpo(await f.agenda()), /Dentista de dezembro vence dom, 10/);
    }, ini);
  });
});

describe("o recebimento: \"só recebo dia 8\"", () => {
  it("cada jeito de dizer: sai de dezembro e entra em janeiro, no dia dito", async () => {
    for (const [fala, dia] of [["só recebo dia 8", 8], ["não, vou receber dia 8", 8], ["só dia 8", 8], ["atrasou, só cai dia 8", 8], ["semana que vem", 4], ["mês que vem", null]] as const) for (const jeito of ["um", "nome"] as const) await em("2026-12-28", async (f) => {
      const antes = await f.foto(); await perguntou(f, jeito === "um" ? { um: ["recebi comissão"] } : { nome: "Comissão", entrada: true });
      const r = await f.diz(fala), i = (await f.ler()).incomes.find((x) => x.descricao === "Comissão")!;
      assert.deepEqual([i.month, i.dia ?? null, i.status], ["2027-01", dia, "Pendente"], `${fala}: ${r}`); assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01")], [100, 3500]);
      await f.diz("desfazer"); assert.deepEqual(await f.foto(), antes, fala);
    });
  });
  it("no mesmo mês: \"só dia 30\" volta a contar com ele, a partir do dia 30", async () => {
    // 200 na conta, menos a internet: 100 até o dia 30, em 2 dias
    await em("2026-12-28", async (f) => { await responde(f, "recebi comissão", "só dia 30"); const x = await f.foto(); assert.deepEqual([x.livre, x.porDia], [900, 50]); assert.doesNotMatch(await f.diz("quanto posso gastar hoje?"), /Não contei/); });
  });
  it("depois da virada: a de dezembro ganha um dia em janeiro, e a soma dos meses não muda", async () => {
    for (const [dia, certo] of [["2027-01-01", "2027-01"], ["2027-01-08", "2027-01"], ["2027-02-01", "2027-02"], ["2027-03-01", "2027-03"]] as const) await em(dia, async (f) => {
      const soma = await f.soma(); await responde(f, "recebi comissão de dezembro", "só recebo dia 20");
      const i = (await f.ler()).incomes.find((x) => x.id === 9)!; assert.deepEqual([i.month, i.dia, i.movidoDe], [certo, 20, "2026-12"], dia); assert.deepEqual(await f.soma(), soma, dia); assert.doesNotMatch(await f.diz("o que falta receber?"), /De dezembro/, dia);
    });
  });
  it("o salário: só este mês muda de dia, e fevereiro continua no dia 5", async () => {
    await em("2027-01-08", async (f) => { await responde(f, "recebi salário", "só recebo dia 12"); await f.dia("2027-02-01"); const s = (await f.ler()).incomes.filter((i) => i.descricao === "Salário" && i.month >= "2027-01"); assert.deepEqual(s.map((i) => [i.month, i.dia]), [["2027-01", 12], ["2027-02", 5]]); }, base({ tudo: true }));
  });
  it("\"ainda não\" continua sem mudar nada", async () => {
    await em("2026-12-28", async (f) => { const antes = await f.foto(); assert.match(await responde(f, "recebi comissão", "ainda não"), /Quando cair/); assert.deepEqual(await f.foto(), antes); });
  });
});

it("a cópia de segurança leva o dia que ela disse, e começar do zero esquece", async () => {
  const { docToBackup, validarBackup } = await import("../src/lib/backup");
  await em("2026-12-28", async (f) => { await responde(f, "paguei internet", "vou pagar dia 10"); const d = await f.ler(); assert.deepEqual(d.aindaDevo, { "rec:12:2026-12": "2027-01-10" }); assert.deepEqual(validarBackup(JSON.parse(JSON.stringify(docToBackup(d)))).aindaDevo, d.aindaDevo); const { ops } = await import("../src/lib/repo"); await f.muda((x) => ops.recomecar(x, "2026-12-28")); assert.equal((await f.ler()).aindaDevo, undefined); });
});
