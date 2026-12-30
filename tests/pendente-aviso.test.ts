// "Quando for virar o mês, ele tira do mês atual, coloca para o próximo e manda essa ressalva" (Lucas, 30/12). Uma mensagem só, com
// tudo junto: o que ficou em aberto no mês que acabou, quanto é, e o que mandar. A pessoa é a de pendente-base.ts: a internet (100,
// dia 20) e a comissão (800, dia 22) de dezembro sem resposta.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, limpo, pessoa, type Pessoa } from "./pendente-base";

const uma = async (hoje: string, hora: number) => (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje, hora, agora: new Date() });
/** Os avisos de um dia inteiro, de hora em hora, como o agendamento faz. */
const noDia = async (f: Pessoa, dia: string) => {
  const saiu: { hora: number; texto: string; zap: boolean }[] = [];
  for (let hora = 0; hora < 24; hora++) { await f.dia(dia, hora); const r = await uma(dia, hora); if (r) saiu.push({ hora, texto: r.texto.replace(/\u00a0/g, " "), zap: r.zap }); }
  await f.dia(dia, 20);
  return saiu;
};
const em = (dia: string, fn: (f: Pessoa) => Promise<void>, ini = base()) => pessoa(ini, "2026-12-28", async (f) => { await f.dia(dia); await fn(f); });
const paga = async (f: Pessoa, id: number, mes: string) => (await f.ler()).recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago);
const comissao = async (f: Pessoa) => { const i = (await f.ler()).incomes.find((x) => x.descricao === "Comissão")!; return [i.month, i.status, i.dia ?? null]; };

describe("a mensagem da troca do mês", () => {
  it("em 1/1: uma só, das 10h às 20h, com os dois, quanto é cada um, e nenhum número muda por causa dela", async () => {
    await em("2027-01-01", async (f) => {
      const antes = await f.foto(), soma = await f.soma(), saiu = await noDia(f, "2027-01-01");
      assert.equal(saiu.length, 1); assert.ok(saiu[0].hora >= 10 && saiu[0].hora < 20, String(saiu[0].hora)); assert.equal(saiu[0].zap, false); // sem a janela grátis do WhatsApp, é o aviso do celular
      assert.equal(saiu[0].texto, "Dezembro acabou, e ficou sem resposta:\nA pagar: *internet* (R$ 100,00)\nA receber: *comissão* (R$ 800,00)\nPassei para janeiro, para não sumir. Como ficou? Mande *já paguei a internet de dezembro*, *a comissão caiu* ou *vou pagar a internet dia 10*.");
      assert.deepEqual(await f.foto(), antes); assert.deepEqual(await f.soma(), soma);
      for (const d of ["2027-01-02", "2027-01-03", "2027-01-08"]) assert.deepEqual((await noDia(f, d)).filter((x) => /acabou/.test(x.texto)), [], d);
      // e na conversa do app, com os botões
      const c = (await f.ler()).conversa.find((m) => /Dezembro acabou/.test(m.texto))!; assert.deepEqual(c.cartoes?.botoes, [{ titulo: "Já paguei", texto: "paguei internet de dezembro" }, { titulo: "Já caiu", texto: "recebi comissão de dezembro" }]);
    });
  });
  it("o botão \"Já paguei todas\" paga todas, com número no nome e com duas \"Escola\"; de novo, não paga as de janeiro", async () => {
    await em("2027-01-02", async (f) => {
      await noDia(f, "2027-01-02"); const b = (await f.ler()).conversa.find((m) => /Dezembro acabou/.test(m.texto))!.cartoes!.botoes![0]; assert.equal(b.titulo, "Já paguei todas");
      const pagas = async () => (await f.ler()).recurringPaid.filter((p) => p.pago && p.month >= "2026-12").map((p) => `${p.recurringId}:${p.month}`).sort();
      const r = await f.diz(b.texto); assert.deepEqual(await pagas(), [11, 12, 13, 14, 15].map((id) => `${id}:2026-12`), `${b.texto}\n${r}`);
      await f.diz(b.texto); assert.deepEqual(await pagas(), [11, 12, 13, 14, 15].map((id) => `${id}:2026-12`));
    }, base({ nunca: true, semComissao: true, mexe: (d) => { d.recurring.push(conta(13, "Parcela 2 do carro", 500, 12), conta(14, "Escola", 300, 7), conta(15, "Escola", 250, 8)); } }));
  });
  it("em cada virada, só o que é do mês que acabou de acabar", async () => {
    for (const [dia, mes, passado] of [["2027-02-01", "2027-01", "Janeiro"], ["2027-03-01", "2027-02", "Fevereiro"]] as const) await em("2027-01-01", async (f) => {
      if (mes === "2027-02") { await f.dia("2027-01-28"); await f.vive("2027-01"); }
      await f.dia(`${mes}-28`); await f.vive(mes); await f.muda((d) => { d.recurringPaid = d.recurringPaid.filter((p) => !(p.recurringId === 11 && p.month === mes)); });
      const saiu = (await noDia(f, dia)).filter((x) => /acabou/.test(x.texto)); assert.equal(saiu.length, 1, dia);
      assert.match(saiu[0].texto, new RegExp(`^${passado} acabou, e ficou sem resposta:\nA pagar: \\*luz\\* \\(R\\$ 200,00\\)\nPassei para (?:fevereiro|março), para não sumir\\.`), saiu[0].texto); assert.doesNotMatch(saiu[0].texto, /internet|comissão/i);
    });
  });
  it("sem nada em aberto, e em 28/12, 31/12, 8/1 e 31/1, não tem mensagem", async () => {
    await em("2027-01-01", async (f) => { assert.deepEqual((await noDia(f, "2027-01-01")).filter((x) => /acabou/.test(x.texto)), []); }, base({ tudo: true }));
    for (const d of ["2026-12-28", "2026-12-31", "2027-01-08", "2027-01-31"]) await em(d, async (f) => { assert.deepEqual((await noDia(f, d)).filter((x) => /acabou/.test(x.texto)), [], d); });
  });
  it("o que ela já disse não entra: a conta que vai pagar dia 10, e a comissão que mudou para o dia 20", async () => {
    await em("2026-12-28", async (f) => { await f.diz("vou pagar a internet só dia 10"); const saiu = await noDia(f, "2027-01-01"); assert.match(saiu[0].texto, /^Dezembro acabou, e ficou sem resposta:\nA receber: \*comissão\* \(R\$ 800,00\)\nPassei para janeiro, para não sumir\. Como ficou\? Mande \*a comissão caiu\* ou \*a comissão só cai dia 10\*\.$/); });
    await em("2026-12-28", async (f) => { await f.muda((d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), um: ["recebi comissão"] }; }); await f.diz("só recebo dia 20 de janeiro"); assert.doesNotMatch((await noDia(f, "2027-01-01"))[0]?.texto ?? "", /comissão/i); });
  });
  it("quem não marca nenhuma recebe a lista: as duas já saíram do que dá por dia, e responder não tira de novo", async () => {
    await em("2027-01-01", async (f) => {
      const saiu = await noDia(f, "2027-01-01"); assert.match(saiu[0].texto, /\nA pagar: \*luz\* \(R\$ 200,00\) e \*internet\* \(R\$ 100,00\)\nA receber: \*comissão\* \(R\$ 800,00\)\nPassei para janeiro, para não sumir\. Como ficou\? Mande \*já paguei todas\*, \*a comissão caiu\* ou \*vou pagar a luz dia 10\*\.$/);
      assert.equal((await f.foto()).porDia, 50); // 500 na conta, menos 300 = 200, em 4 dias até o salário
      await f.diz("a internet não paguei"); assert.equal((await f.foto()).porDia, 50); await f.diz("paguei a luz de dezembro"); assert.equal((await f.foto()).porDia, 50);
    }, base({ nunca: true, mercado: 2500 }));
  });
  it("muita coisa: as primeiras pelo nome, e o resto contado e somado certo", async () => {
    await em("2027-01-01", async (f) => {
      const t = (await noDia(f, "2027-01-01"))[0].texto; assert.match(t, / e mais 5 contas \(R\$ 250,00\)\nA receber: /, t); assert.ok(t.length < 700, String(t.length));
      await f.diz("já paguei todas"); for (const id of [12, 13, 14, 20, 21]) assert.ok(await paga(f, id, "2026-12"), String(id)); assert.equal((await comissao(f))[1], "Pendente");
    }, base({ mexe: (d) => { for (let k = 0; k < 9; k++) d.recurring.push(conta(13 + k, `Conta ${"ABCDEFGHI"[k]}`, 50, 21)); } }));
  });
  it("quem desligou os avisos ou pediu para não perguntar não recebe", async () => {
    for (const mexe of [(d: any) => { d.lembretes.modo = "off"; }, (d: any) => { d.semIniciativa = true; }]) await em("2027-01-01", async (f) => { assert.deepEqual(await noDia(f, "2027-01-01"), []); }, base({ mexe }));
  });
});

/** Só dezembro, e o que ficou nele: as contas pagas, o dia novo de cada uma e o que caiu. */
const estado = async (f: Pessoa) => { const d = await f.ler(); return { pagas: d.recurringPaid.filter((p) => p.pago && p.month === "2026-12").length, dias: Object.entries(d.aindaDevo ?? {}).filter(([k]) => k.startsWith("rec:")).map(([, v]) => v), ganhos: d.incomes.filter((i) => ["Comissão", "Aula"].includes(i.descricao)).map((i) => `${i.descricao} ${i.status === "Recebido" ? "caiu" : i.month === "2026-12" ? "espera" : `dia ${i.dia}`}`) }; };
describe("cada frase que a mensagem sugere, mandada de volta, funciona", () => {
  const recebe = (nomes: string[]) => base({ tudo: true, mexe: (d) => { d.incomes = d.incomes.filter((i) => i.descricao !== "Comissão"); nomes.forEach((n, i) => d.incomes.push(ganho(9 + i, "2026-12", n, 800, 22, "Pendente"))); } });
  const casos: [string, (d: any) => void, [string, Awaited<ReturnType<typeof estado>>][]][] = [
    ["só contas", base({ nunca: true, semComissao: true }), [["já paguei todas", { pagas: 2, dias: [], ganhos: [] }], ["vou pagar a luz dia 10", { pagas: 0, dias: ["2027-01-10"], ganhos: [] }]]],
    ["uma conta só", base({ semComissao: true }), [["já paguei a internet de dezembro", { pagas: 2, dias: [], ganhos: [] }], ["vou pagar a internet dia 10", { pagas: 1, dias: ["2027-01-10"], ganhos: [] }]]],
    ["só um recebimento", recebe(["Comissão"]), [["a comissão caiu", { pagas: 2, dias: [], ganhos: ["Comissão caiu"] }], ["a comissão só cai dia 10", { pagas: 2, dias: [], ganhos: ["Comissão dia 10"] }]]],
    ["dois recebimentos", recebe(["Aula", "Comissão"]), [["a aula caiu", { pagas: 2, dias: [], ganhos: ["Aula caiu", "Comissão espera"] }], ["a aula só cai dia 10", { pagas: 2, dias: [], ganhos: ["Aula dia 10", "Comissão espera"] }]]],
    ["os dois", base({ nunca: true }), [["já paguei todas", { pagas: 2, dias: [], ganhos: ["Comissão espera"] }], ["a comissão caiu", { pagas: 0, dias: [], ganhos: ["Comissão caiu"] }], ["vou pagar a luz dia 10", { pagas: 0, dias: ["2027-01-10"], ganhos: ["Comissão espera"] }]]],
    ["uma conta e um recebimento", base(), [["já paguei a internet de dezembro", { pagas: 2, dias: [], ganhos: ["Comissão espera"] }], ["a comissão caiu", { pagas: 1, dias: [], ganhos: ["Comissão caiu"] }], ["vou pagar a internet dia 10", { pagas: 1, dias: ["2027-01-10"], ganhos: ["Comissão espera"] }]]],
  ];
  for (const [quem, ini, frases] of casos) it(quem, async () => {
    for (const [k, [frase, fica]] of frases.entries()) for (const canal of ["app", "whatsapp"] as const) for (const claude of canal === "app" ? [null, { resposta: "Combinado." }] : [null]) await em("2027-01-01", async (f) => {
      const t = (await noDia(f, "2027-01-01"))[0].texto, sugeridas = [...t.split("Mande ")[1].matchAll(/\*([^*]+)\*/g)].map((x) => x[1]);
      // só as que servem para ela, nessa ordem
      assert.deepEqual(sugeridas, frases.map((x) => x[0])); assert.equal(sugeridas[k], frase); assert.doesNotMatch(t, /você não me disse|até você me dizer/);
      const r = await f.diz(frase, claude, canal); assert.deepEqual(await estado(f), fica, `${quem}, "${frase}": ${r}`);
    }, ini);
  });
});

describe("o aviso das 8h, com o salário esquecido", () => {
  const as8 = async (f: Pessoa, dia: string) => {
    await f.dia(dia, 8); const { getComputed } = await import("../src/lib/repo"), { escolherLembrete } = await import("../src/lib/lembretes"), { c, ds, doc } = await getComputed(dia);
    return escolherLembrete(c, doc, dia, 8, { ds })!.payload.body.replace(/\u00a0/g, " ");
  };
  it("em 6/1 diz que não contou com ele, e o número é o mesmo da conversa; antes do dia dele, e depois que caiu, não diz", async () => {
    for (const [dia, valor] of [["2027-01-04", "96,43"], ["2027-01-05", "100,00"]] as const) await em(dia, async (f) => { const t = await as8(f, dia); assert.ok(t.startsWith(`Hoje você pode gastar até R$ ${valor}. No mês ficam livres R$ 2.700,00`), t); assert.doesNotMatch(t, /Não contei/); }, base({ tudo: true }));
    await em("2027-01-06", async (f) => {
      const t = await as8(f, "2027-01-06"); assert.ok(t.startsWith('Hoje você pode gastar até R$ 0,00. Não contei o salário (R$ 3.000,00), que era para o dia 5. Já caiu? Mande "recebi o salário". No mês ficam livres R$ 2.700,00'), t); assert.equal((await f.foto()).limite, 0);
      await f.diz("recebi o salário"); const d = await as8(f, "2027-01-06"); assert.doesNotMatch(d, /Não contei/); assert.match(d, /^Hoje você pode gastar até R\$ 103,85\./);
    }, base({ tudo: true }));
  });
  it("na conversa, o motivo é o salário, e não a conta, que tem R$ 600,00 além das contas", async () => {
    await em("2027-01-06", async (f) => {
      const fim = /Não contei o salário \(R\$ 3\.000,00\), que era para o dia 5\. Já caiu\? Mande recebi o salário\.$/;
      const r = await f.diz("quanto posso gastar hoje?"); assert.match(r, /Hoje o ideal é não gastar: sem o salário, não há folga\. O mês tem R\$ 2\.700,00 livres, contando com esse dinheiro\./); assert.match(r, fim); assert.equal((await f.foto()).saldo, 900);
      for (const t of ["quanto posso gastar hoje?", "quanto gastei hoje?", "trabalhei, mereço?", "e amanhã?"]) { const x = await f.diz(t); assert.doesNotMatch(x, /já tem destino/, t); assert.match(x, /o salário/, t); }
      await f.diz("mercado 30"); const h = await f.diz("quanto gastei hoje?"); assert.match(h, /Saiu R\$ 30,00: sem o salário, não há folga\./); assert.match(h, fim);
      // o que a frase manda dizer funciona
      await f.diz("recebi o salário"); assert.doesNotMatch(await f.diz("quanto posso gastar hoje?"), /Não contei|sem o salário/);
    }, base({ tudo: true }));
  });
});

describe("a resposta à mensagem", () => {
  it("cada jeito de responder dá baixa no de dezembro, e não no de janeiro", async () => {
    for (const [fala, internet, com] of [
      ["já paguei", true, ["2026-12", "Pendente", 22]], ["paguei a internet", true, ["2026-12", "Pendente", 22]], ["paguei internet de dezembro", true, ["2026-12", "Pendente", 22]], ["paguei tudo de dezembro", true, ["2026-12", "Pendente", 22]],
      ["caiu", false, ["2027-01", "Recebido", 1]], ["a comissão caiu", false, ["2027-01", "Recebido", 1]], ["recebi comissão de dezembro", false, ["2027-01", "Recebido", 1]],
      ["a comissão caiu dia 30", false, ["2026-12", "Recebido", 22]], ["caiu dia 30/12", false, ["2026-12", "Recebido", 22]],
      ["vou pagar dia 10", false, ["2026-12", "Pendente", 22]], ["só recebo dia 20", false, ["2027-01", "Pendente", 20]], ["ainda não", false, ["2026-12", "Pendente", 22]],
    ] as const) await em("2027-01-01", async (f) => {
      await noDia(f, "2027-01-01"); const soma = await f.soma(), r = await f.diz(fala);
      assert.equal(await paga(f, 12, "2026-12"), internet, `${fala}: ${r}`); assert.equal(await paga(f, 12, "2027-01"), false, fala); assert.deepEqual(await comissao(f), com, `${fala}: ${r}`);
      assert.deepEqual(await f.soma(), soma, fala); assert.equal((await f.ler()).aindaDevo?.["rec:12:2026-12"], fala === "vou pagar dia 10" ? "2027-01-10" : undefined);
    });
  });
  it("o que a mensagem ensina a mandar funciona, também depois de a pergunta vencer", async () => {
    for (const [fala, certo] of [["a comissão só cai dia 10", ["2027-01", "Pendente", 10]], ["vou pagar a internet dia 10", ["2026-12", "Pendente", 22]]] as const) for (const dia of ["2027-01-01", "2027-01-03"]) await em("2027-01-01", async (f) => {
      await noDia(f, "2027-01-01"); await f.dia(dia, 20); const r = await f.diz(fala); assert.deepEqual(await comissao(f), certo, `${dia}, ${fala}: ${r}`); assert.equal((await f.ler()).aindaDevo?.["rec:12:2026-12"], /pagar/.test(fala) ? "2027-01-10" : undefined, r);
    });
  });
  it("o botão tocado no dia seguinte faz o mesmo", async () => {
    await em("2027-01-01", async (f) => { await noDia(f, "2027-01-01"); await f.dia("2027-01-03"); await f.diz("paguei internet de dezembro"); await f.diz("recebi comissão de dezembro"); assert.ok(await paga(f, 12, "2026-12")); assert.deepEqual(await comissao(f), ["2027-01", "Recebido", 3]); assert.doesNotMatch(limpo(await f.agenda()), /de dezembro/); });
  });
});
