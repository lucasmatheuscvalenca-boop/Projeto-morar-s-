// O gasto previsto no cartão ("sexta vou gastar 200 no cartão com o tênis"): em qual fatura entra, quando acontece com outro
// valor, no pix ou depois da virada, e o que o app diz dele. Dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "previsto-cartao-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

type D = any;
const HOJE = "2026-12-12", SEXTA = "2026-12-18";
const TENIS = "sexta vou gastar 200 no cartão com o tênis";
const liso = (t: unknown) => String(t ?? "").replace(/\u00a0/g, " ");
const CONTAS = [["Aluguel", 1300, 10], ["Internet", 100, 15], ["Luz", 180, 20], ["Academia", 90, 18], ["Netflix", 45, 22]] as const;
/** Fecha 26 e vence 3: a compra de 18/12 cai na fatura de janeiro. */
const NUBANK = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
/** Fecha 20 e vence 28: a de 18/12 cai na de dezembro. */
const DESTE_MES = { ...NUBANK, fechamento: 20, vencimento: 28 };

/** 4.000 no dia 5, contas de 1.715 e 30% para guardar: 1.085 livres em cada mês. */
async function conta(cartao: D = NUBANK, muda: (d: D) => void = () => {}): Promise<void> {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await mutate((d: D) => {
    for (const k of ["bills", "incomes", "months", "recurring", "recurringPaid", "fontes", "conversa", "metas", "regrasCategoria", "sent"]) d[k] = [];
    for (const k of ["ultimaCompra", "esperando", "consultaPendente", "esperas", "perguntaCartao", "listaPendente", "faturasInformadas", "faturasPagas", "faturasParciais", "semIniciativa"]) delete d[k];
    d.faturasPagas = {};
    d.dicas = { vistas: [], desligadas: true };
    d.zapVideo = "x";
    d.comecoFeito = d.settings.comecoEm = "2026-10-01";
    d.settings.metaGuardar = 0.3;
    d.settings.guardarEscolha = "x";
    delete d.settings.cartoes;
    d.settings.cartao = cartao;
    for (const k of ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]) {
      ops.ensureMonth(d, k);
      d.incomes = d.incomes.filter((i: D) => i.month !== k);
      ops.addIncome(d, { month: k, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: k <= "2026-12" ? "Recebido" : "Pendente", valorRecebido: null, obs: null, dia: 5 } as never);
    }
    CONTAS.forEach(([nome, valor, dia], i) => d.recurring.push({ id: 101 + i, conta: nome, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: i }));
    for (const month of ["2026-10", "2026-11"]) CONTAS.forEach((_, i) => d.recurringPaid.push({ recurringId: 101 + i, month, pago: true }));
    d.actions = Array.from({ length: 40 }, (_, i) => ({ id: 5000 + i, source: "whatsapp", summary: `Anotado: gasto ${i}`, undo: null, undone: false, createdAt: "2026-11-01T12:00:00Z" }));
    d.seq = { ...d.seq, income: 500, bill: 5000, recurring: 500, action: 9000 };
    muda(d);
  });
}
const manda = async (t: string, today = HOJE): Promise<string> => liso((await (await import("../src/lib/commands")).runText(t, { source: "whatsapp", today, hora: 12 } as never) as D).reply);
const doc = async () => (await import("../src/lib/store")).readDoc() as Promise<D>;
/** [fatura, livre] de cada mês pedido. */
async function meses(...ks: string[]): Promise<[number, number][]> {
  const { computeAll } = await import("../src/lib/finance") as D;
  const { datasetOf } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const c = computeAll(datasetOf(await doc()), HOJE);
  return ks.map((k) => { const m = c.months.find((x: D) => x.key === k); return [[m.fatura, ...m.faturasExtras].reduce((s: number, f: D) => s + (f?.valor ?? 0), 0), Math.round(livreDoMes(m).livre * 100) / 100]; });
}

describe("o previsto no cartão", () => {
  test("parcelado: uma parcela em cada fatura, e o nome sem o \"em 3x\"", async () => {
    for (const t of ["sexta vou comprar um tênis de 600 no cartão em 3x", "sexta vou gastar 600 em 3x no cartão com o tênis"]) {
      await conta();
      assert.match(await manda(t), /\*previsto\*: Tênis · R\$ 600,00 em 3x de R\$ 200,00 · sexta \(18\/12\) · no cartão\.[\s\S]*a partir da fatura de janeiro/, t);
      assert.deepEqual(await meses("2026-12", "2027-01", "2027-02", "2027-03"), [[0, 1085], [200, 885], [200, 885], [200, 885]], t);
      await manda("paguei tênis", SEXTA);
      assert.deepEqual(await meses("2027-01", "2027-03"), [[200, 885], [200, 885]], t);
    }
  });
  test("a fatura que ela informou não engole o que ainda vai comprar", async () => {
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    const r = await manda("próxima fatura do cartao ta 650");
    assert.match(r, /Você já tinha anotado R\$ 150,00 em compras nela/);
    assert.match(r, /Fora os R\$ 200,00 que você ainda vai gastar no cartão/);
    assert.deepEqual(await meses("2027-01"), [[850, 235]]);
    await manda("paguei tênis", SEXTA);
    assert.deepEqual(await meses("2027-01"), [[850, 235]]);
  });
  test("saiu mais caro na fatura deste mês: a diferença sai do valor de hoje, como o recibo diz", async () => {
    await conta(DESTE_MES);
    await manda(TENIS);
    assert.match(await manda("gastei 260 no tênis", SEXTA), /os R\$ 60,00 a mais contam no gasto de hoje[\s\S]*Hoje ainda dá R\$ 3,21\./);
    assert.match(await manda("quanto gastei hoje?", SEXTA), /Saiu \*R\$ 60,00\* de R\$ 63,21: sobram R\$ 3,21/);
  });
  test("na do mês que vem, a diferença não é gasto de hoje, e nada \"saiu do livre\"", async () => {
    await conta();
    await manda(TENIS);
    assert.doesNotMatch(await manda("gastei 260 no tênis", SEXTA), /a mais contam no gasto de hoje/);
    const r = await manda("quanto gastei hoje?", SEXTA);
    assert.match(r, /R\$ 260,00 no cartão vão para a fatura do mês que vem\./);
    assert.doesNotMatch(r, /já estavam previstos/);
    assert.deepEqual(await meses("2026-12", "2027-01"), [[0, 1085], [260, 825]]);
  });
  test("era no cartão e foi no pix: sai do mês e conta no gasto de hoje", async () => {
    for (const t of ["gastei 200 no tênis no pix", "paguei tênis no pix"]) {
      await conta();
      await manda(TENIS);
      await manda(t, SEXTA);
      assert.deepEqual(await meses("2026-12", "2027-01"), [[0, 885], [0, 1085]], t);
      assert.match(await manda("quanto gastei hoje?", SEXTA), /Saiu \*R\$ 200,00\* de R\$ 77,50/, t);
    }
  });
  test("\"quanto dá amanhã?\" diz no cartão, e não separado", async () => {
    await conta();
    await manda(TENIS);
    assert.match(await manda("quanto dá amanhã?", "2026-12-17"), /Amanhã tem previsto o tênis, R\$ 200,00, no cartão\./);
  });
  test("sem o dia, a pergunta leva o cartão junto", async () => {
    await conta();
    assert.match(await manda("mês que vem vou gastar 200 no cartão com o tênis"), /\*vou gastar 200 no cartão com tênis dia 10\/01\*/);
    await manda("dia 10");
    assert.deepEqual(await meses("2027-01", "2027-02"), [[0, 1085], [200, 885]]);
  });
  test("de 31/12, pago em 1/1: continua na fatura de fevereiro", async () => {
    await conta();
    await manda("amanhã vou gastar 200 no cartão com o tênis", "2026-12-30");
    assert.match(await manda("paguei tênis", "2027-01-01"), /^Paga: \*Tênis\*, de 31\/12 · R\$ 200,00/);
    assert.deepEqual(await meses("2027-01", "2027-02"), [[0, 1085], [200, 885]]);
  });
  test("disse o cartão: vai para ele, sem perguntar", async () => {
    await conta(undefined, (d) => { d.settings.cartoes = [{ id: "principal", ...NUBANK }, { id: "c2", ...NUBANK, nome: "Itaú", fechamento: 5, vencimento: 28 }]; });
    const r = await manda("sexta vou gastar 200 no cartão do Itaú com o tênis");
    assert.match(r, /\*previsto\*: Tênis · R\$ 200,00 · sexta \(18\/12\) · cartão Itaú\./);
    assert.doesNotMatch(r, /Foi em qual cartão/);
    assert.equal((await doc()).bills[0].cartaoId, "c2");
  });
  test("a fatura separa o que comprou do que ainda vai gastar", async () => {
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    assert.match(await manda("quanto tá a fatura?"), /\*R\$ 350,00\* em 1 compra, contando R\$ 200,00 que você ainda vai gastar\./);
  });
  test("o cartão de natal é o presente, e não o crédito", async () => {
    await conta();
    assert.match(await manda("sexta vou gastar 100 com o cartão de natal da Ana"), /\*previsto\*: Cartão de natal da Ana · R\$ 100,00/);
    assert.deepEqual(await meses("2026-12", "2027-01"), [[0, 985], [0, 1085]]);
  });
  test("conta antiga: o gasto marcado \"Compra no cartão\" na tela já é compra, e o de hoje não o troca", async () => {
    await conta(undefined, (d) => d.bills.push({ id: 1, month: "2026-12", conta: "Mercado", tipo: "Variável", dia: 18, valor: 200, pago: false, noCartao: true, previsto: true, origem: "whatsapp", createdAt: "2026-12-10T12:00:00Z" }));
    assert.match(await manda("quanto gastei com mercado?", SEXTA), /R\$ 200,00/);
    await manda("gastei 90 no mercado", "2026-12-19");
    assert.deepEqual((await doc()).bills.map((b: D) => [b.valor, b.noCartao]), [[200, true], [90, false]]);
  });
  test("contado no dia seguinte, sem dizer o dia: não pula de fatura sozinho (o app pergunta, revisor7c.test.ts)", async () => {
    await conta();
    await manda("dia 25 vou gastar 200 no cartão com o tênis");
    await manda("paguei tênis", "2026-12-26");
    assert.deepEqual(await meses("2027-01", "2027-02"), [[200, 885], [0, 1085]]);
  });
});

/** O que o app pergunta sozinho às 10h deste dia, com a resposta guardada como na vida real. */
async function pergunta(hoje: string): Promise<D> {
  const { rodarIniciativa } = await import("../src/lib/rodarIniciativa");
  const agora = new Date(`${hoje}T13:00:00Z`);
  // a conversa do teste tem a hora de agora: sai, para o app achar que ela está há um tempo sem falar
  await (await import("../src/lib/store")).mutate((x: D) => { x.conversa = []; });
  const antes = 0, r = await rodarIniciativa({ hoje, hora: 10, agora });
  const d = await doc();
  // as respostas do teste chegam agora, e não no relógio de 2026
  if (r) await (await import("../src/lib/store")).mutate((x: D) => { x.esperando.em = new Date().toISOString(); });
  return { texto: r && liso(r.texto), botoes: r ? d.conversa[antes].cartoes?.botoes : null };
}

describe("o previsto no cartão que não aconteceu", () => {
  test("passado o dia, pergunta uma vez, com Sim e Não; sem resposta, continua reservado", async () => {
    await conta();
    await manda(TENIS);
    assert.equal((await pergunta(SEXTA)).texto, null, "no próprio dia, não");
    const p = await pergunta("2026-12-19");
    assert.equal(p.texto, "O tênis de R$ 200,00 foi comprado?");
    assert.deepEqual(p.botoes, [{ titulo: "Sim", texto: "paguei tênis" }, { titulo: "Não", texto: "apaga o gasto tênis" }]);
    // (as contas de dezembro pagas: senão, em 2/1 sai a mensagem da troca do mês, pendente-aviso.test.ts)
    await (await import("../src/lib/store")).mutate((d: D) => { d.recurringPaid.push(...d.recurring.map((r: D) => ({ recurringId: r.id, month: "2026-12", pago: true }))); });
    for (const dia of ["2026-12-20", "2026-12-21", "2027-01-02"]) assert.equal((await pergunta(dia)).texto, null, dia);
    assert.deepEqual(await meses("2027-01"), [[200, 885]]);
  });
  test("o gênero, o plural e o que não é coisa de comprar", async () => {
    const { perguntaDaCompra } = await import("../src/lib/iniciativa");
    const q = (nome: string) => liso(perguntaDaCompra({ conta: nome, valor: 80, month: "2026-12", dia: 18, createdAt: "" }));
    assert.deepEqual(["Bolsa", "Remédios", "Mercado", "Gasto previsto"].map(q), [
      "A bolsa de R$ 80,00 foi comprada?", "Os remédios de R$ 80,00 foram comprados?", "Você gastou os R$ 80,00 de mercado no cartão?", "Você gastou os R$ 80,00 previstos para 18/12 no cartão?",
    ]);
  });
  test("a resposta: sim, por outro valor, no pix, não e ainda não, no botão ou escrita", async () => {
    const casos: [string[], [number, number][], RegExp][] = [
      [["sim", "comprei", "foi", "já", "paguei tênis"], [[0, 1085], [200, 885]], /^Paga: \*Tênis\* · R\$ 200,00/],
      [["sim, 230", "comprei por 230", "foi 230"], [[0, 1085], [230, 855]], /^Paga: \*Tênis\* · R\$ 230,00 \(era R\$ 200,00\)/],
      [["sim, 120"], [[0, 1085], [120, 965]], /^Paga: \*Tênis\* · R\$ 120,00/],
      [["sim, no pix", "comprei no pix"], [[0, 885], [0, 1085]], /^Paga: \*Tênis\* · R\$ 200,00/],
      [["não", "não comprei", "desisti", "apaga o gasto tênis"], [[0, 1085], [0, 1085]], /^Apaguei o gasto \*Tênis\*/],
      [["ainda não", "vou comprar amanhã"], [[0, 1085], [200, 885]], /^Certo, continua reservado\. Quando comprar, é só me contar\.$/],
    ];
    for (const [respostas, fica, resposta] of casos) for (const t of respostas) {
      await conta();
      await manda(TENIS);
      await pergunta("2026-12-19");
      assert.match(await manda(t, "2026-12-19"), resposta, t);
      assert.deepEqual(await meses("2026-12", "2027-01"), fica, t);
    }
  });
  test("o \"não\" tira o previsto, e não outro tênis de R$ 200,00 já comprado", async () => {
    for (const t of ["não", "apaga o gasto tênis"]) {
      await conta();
      await manda("gastei 200 no tênis no cartão");
      await manda(TENIS);
      await pergunta("2026-12-19");
      await manda(t, "2026-12-19");
      assert.deepEqual((await doc()).bills.map((b: D) => [b.dia, b.pago]), [[12, true]], t);
    }
  });
  test("outra mensagem não é resposta: o uber entra, e o tênis continua reservado", async () => {
    await conta();
    await manda(TENIS);
    await pergunta("2026-12-19");
    await manda("uber 25", "2026-12-19");
    assert.deepEqual((await doc()).bills.map((b: D) => [b.conta, b.valor, b.pago]), [["Tênis", 200, false], ["Uber", 25, true]]);
  });
  test("quem desligou as perguntas recebe o aviso, com Sim e Não; os outros não recebem duas vezes", async () => {
    const { buildDailyAlerts } = await import("../src/lib/notify");
    const { tirarPorRef } = await import("../src/lib/contaPorRef");
    await conta();
    await manda(TENIS);
    const doTenis = async () => (await buildDailyAlerts("2026-12-19")).filter((x) => /Tênis/i.test(`${x.payload.title} ${x.payload.body}`));
    assert.deepEqual(await doTenis(), []);
    await (await import("../src/lib/store")).mutate((d: D) => { d.semIniciativa = true; });
    const [a] = await doTenis();
    assert.equal(liso(a.payload.body), "O tênis de R$ 200,00 foi comprado?");
    assert.deepEqual(a.payload.acoes!.map((x) => x.titulo), ["Sim", "Não"]);
    assert.equal((await tirarPorRef(a.payload.ref!, "app")).ok, true);
    assert.deepEqual(await meses("2027-01"), [[0, 1085]]);
    assert.equal((await tirarPorRef(a.payload.ref!, "app")).ok, false, "só tira o que ela ainda ia comprar");
  });
  test("o aviso de vencimento da fatura não soma o que ela não confirmou, e diz à parte", async () => {
    const { buildDailyAlerts } = await import("../src/lib/notify");
    const { contasDaManha } = await import("../src/lib/quatroAvisos");
    const { escolherLembrete } = await import("../src/lib/lembretes");
    const { amanhaTexto } = await import("../src/lib/amanha");
    const { computeAll } = await import("../src/lib/finance") as D;
    const { datasetOf } = await import("../src/lib/repo");
    const { dadosSemana, contasSemana } = await import("../src/lib/semana");
    const { mutate } = await import("../src/lib/store");
    const FORA = "Fora da fatura: Tênis (R$ 200,00), que você ainda não confirmou.";
    const daFatura = async (hoje: string) => (await buildDailyAlerts(hoje)).filter((x) => /Fatura/.test(`${x.payload.title} ${x.payload.body}`)).map((x) => liso(x.payload.body));
    const em = async (hoje: string) => { const d = await doc(), ds = datasetOf(d), c = computeAll(ds, hoje); return { d, ds, c, m: c.months.find((v: D) => v.key === hoje.slice(0, 7)) }; };
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    // hoje, amanhã, em 3 dias e vencida
    assert.deepEqual(await daFatura("2027-01-03"), [`R$ 150,00. ${FORA} Já pagou? Toque em "Paguei".`]);
    assert.deepEqual(await daFatura("2027-01-02"), [`R$ 150,00. ${FORA} Se já pagou, toque em "Paguei".`]);
    assert.deepEqual(await daFatura("2026-12-31"), [`Fatura Nubank R$ 150,00. ${FORA}`]);
    assert.ok((await daFatura("2027-01-05")).some((t) => t.includes("Fatura Nubank") && t.includes("150,00") && t.includes(FORA)));
    // os 4 avisos por dia, o lembrete, "e amanhã?" e a semana
    await mutate((d: D) => { for (const r of d.recurring) d.recurringPaid.push({ recurringId: r.id, month: "2026-12", pago: true }); d.months.find((x: D) => x.key === "2026-12").guardado = 1200; });
    const x = await em("2027-01-03");
    assert.ok(liso(contasDaManha(x.c, x.m, x.ds, [], "2027-01-03").texto).startsWith(`Para pagar hoje: Fatura Nubank (R$ 150,00). ${FORA} Já pagou?`));
    assert.match(liso(escolherLembrete(x.c, x.d, "2027-01-03", 14, { ds: x.ds } as D)?.payload.body), /^R\$ 150,00\. Fora da fatura: Tênis/);
    const v = await em("2027-01-02");
    assert.ok(liso(amanhaTexto("amanha" as D, v.d, v.ds, v.c, "2027-01-02")).includes(`Amanhã vence a fatura Nubank, R$ 150,00, que já está separada. ${FORA}`));
    assert.ok(liso(contasSemana(dadosSemana(v.c, "2027-01-02", v.ds)!)).includes(`Fatura Nubank amanhã R$ 150,00. ${FORA}`));
    // pagou uma parte: falta o resto, ainda sem o tênis
    await manda("paguei 50 da fatura", "2027-01-02");
    assert.deepEqual(await daFatura("2027-01-03"), [`R$ 100,00. ${FORA} Já pagou? Toque em "Paguei".`]);
    // confirmou: entra no valor, e não tem mais o que dizer à parte
    await manda("desfazer", "2027-01-02");
    await manda("paguei tênis", SEXTA);
    assert.deepEqual(await daFatura("2027-01-03"), ['R$ 350,00. Já pagou? Toque em "Paguei".']);
    // só tem o que ela não confirmou: continua avisando, e diz o que é
    await conta();
    await manda(TENIS);
    assert.deepEqual(await daFatura("2027-01-03"), ['R$ 200,00. Na fatura só falta: Tênis (R$ 200,00), que você ainda não confirmou. Já pagou? Toque em "Paguei".']);
    // dois cartões: cada fatura com o que é dela
    await conta();
    await mutate((d: D) => { d.settings.cartoes = [{ ...NUBANK, id: "c2", nome: "Inter" }]; });
    await manda("gastei 150 na farmácia no cartão do Nubank");
    await manda("gastei 90 na padaria no cartão do Inter");
    await manda("sexta vou gastar 200 no cartão do Inter com o tênis");
    assert.deepEqual((await daFatura("2027-01-03")).sort(), ['R$ 150,00. Já pagou? Toque em "Paguei".', `R$ 90,00. ${FORA} Já pagou? Toque em "Paguei".`]);
  });
  test("ao pagar a fatura, o que ela não confirmou fica de fora, e o app diz", async () => {
    for (const t of ["paguei a fatura", "paguei 150 da fatura"]) {
      await conta();
      await manda("gastei 150 na farmácia no cartão");
      await manda(TENIS);
      assert.match(await manda(t, "2027-01-03"), /^Paga: \*Fatura Nubank\* · R\$ 150,00\nFora dela: \*Tênis\* \(R\$ 200,00\), que você ainda não confirmou\. Se comprou, mande \*paguei tênis\*\./, t);
      assert.deepEqual(await meses("2027-01"), [[150, 935]], t);
      assert.match(await manda("quanto tá a fatura de janeiro?", "2027-01-03"), /Paga: R\$ 150,00\./);
      await manda("desfazer", "2027-01-03");
      assert.deepEqual(await meses("2027-01"), [[350, 735]], "o desfazer volta a reserva");
    }
    // uma parte: o que falta também é sem ele
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    assert.match(await manda("paguei 100 da fatura", "2027-01-03"), /Faltam \*R\$ 50,00\* \(de R\$ 150,00\)/);
    // parcelado: fica de fora a parte desta fatura, e as outras seguem reservadas
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda("sexta vou comprar um tênis de 600 no cartão em 3x");
    assert.match(await manda("paguei a fatura", "2027-01-03"), /R\$ 150,00\nFora dela: \*Tênis\* \(R\$ 200,00\)/);
    assert.deepEqual(await meses("2027-01", "2027-02", "2027-03"), [[150, 935], [200, 885], [200, 885]]);
  });
  test("pagou o total com ele, ou a fatura só tinha ele: foi comprado", async () => {
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    assert.match(await manda("paguei 350 da fatura", "2027-01-03"), /^Paga: \*Fatura Nubank\* · R\$ 350,00(?!\nFora)/);
    assert.deepEqual(await meses("2027-01"), [[350, 735]]);
    await conta();
    await manda(TENIS);
    assert.match(await manda("paguei a fatura", "2027-01-03"), /^Paga: \*Fatura Nubank\* · R\$ 200,00/);
    assert.equal((await doc()).bills[0].pago, true);
  });
});

describe("o arquivo da fatura do banco", () => {
  const arquivo = async (...compras: string[]) => {
    await conta();
    await manda("gastei 150 na farmácia no cartão");
    await manda(TENIS);
    const { importarFaturaArquivo } = await import("../src/lib/faturaArquivo");
    return liso(await importarFaturaArquivo(["date,title,amount", ...compras].join("\n"), { source: "app", rotulo: "fatura.csv" }));
  };
  test("trouxe o tênis: foi comprado, uma vez só", async () => {
    await arquivo("2026-12-12,Farmacia Lua,150.00", "2026-12-18,Loja Sol,200.00");
    assert.deepEqual((await doc()).bills.map((b: D) => [b.conta, b.valor, b.pago]), [["Farmácia", 150, true], ["Tênis", 200, true]]);
    await manda("paguei a fatura", "2027-01-03");
    assert.deepEqual(await meses("2027-01"), [[350, 735]]);
  });
  test("não trouxe: continua reservado, e o app não diz que ele falta na fatura", async () => {
    assert.doesNotMatch(await arquivo("2026-12-12,Farmacia Lua,150.00", "2026-12-14,Padaria Sol,20.00"), /Tênis/);
    assert.deepEqual(await meses("2027-01"), [[370, 715]]);
  });
});

describe("gasto antes do dia previsto", () => {
  test("\"mercado 35\" dois dias antes dos 200 são dois gastos, no cartão ou não", async () => {
    for (const [t, fica] of [["sexta vou gastar 200 no mercado", [[0, 850], [0, 1085]]], ["sexta vou gastar 200 no mercado no cartão", [[0, 1050], [200, 885]]]] as const) {
      await conta();
      await manda(t);
      const r = await manda("mercado 35", "2026-12-16");
      assert.doesNotMatch(r, /previsto/, t);
      assert.deepEqual((await doc()).bills.map((b: D) => [b.valor, b.pago, b.noCartao]), [[200, false, t.endsWith("cartão")], [35, true, false]], t);
      assert.deepEqual(await meses("2026-12", "2027-01"), fica, t);
    }
  });
  test("do dia previsto em diante, com o nome, toma o lugar dele", async () => {
    for (const dia of [SEXTA, "2026-12-19", "2026-12-21"]) {
      await conta();
      await manda("sexta vou gastar 200 no mercado");
      assert.match(await manda("mercado 180", dia), /Era o gasto previsto/, dia);
      assert.deepEqual((await doc()).bills.map((b: D) => [b.valor, b.pago]), [[180, true]], dia);
    }
  });
  test("antes do dia e de valor parecido, pergunta: \"era ele\" fica com um só, \"é outro\" com os dois", async () => {
    const compra = async (t: string) => { await conta(); await manda(t); return manda("tênis 210 no cartão", "2026-12-16"); };
    assert.match(await compra(TENIS), /Era o gasto de R\$ 200,00 previsto para 18\/12\?/);
    assert.match(await manda("era ele", "2026-12-16"), /^Certo, era ele: tirei o previsto de R\$ 200,00\. Fica só \*Tênis\*, R\$ 210,00\./);
    assert.deepEqual(await meses("2027-01"), [[210, 875]]);
    await compra(TENIS);
    assert.match(await manda("é outro", "2026-12-16"), /^Certo, são dois gastos\. O previsto continua\./);
    assert.deepEqual(await meses("2027-01"), [[410, 675]]);
    // fora do cartão, os 200 já tinham saído do livre: só os 10 a mais são de hoje
    await conta();
    await manda("sexta vou gastar 200 com o tênis");
    await manda("tênis 210", "2026-12-16");
    await manda("sim", "2026-12-16");
    assert.match(await manda("quanto gastei hoje?", "2026-12-16"), /Saiu \*R\$ 10,00\*/);
    assert.deepEqual(await meses("2026-12"), [[0, 875]]);
  });
});
