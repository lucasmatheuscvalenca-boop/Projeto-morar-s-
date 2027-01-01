// "Paguei a luz no crédito", "a internet eu passei no cartão nubank", "paguei o ipva no crédito em 3x": a conta do mês fecha, o saldo não mexe
// e a compra entra uma vez só, na fatura do cartão. Antes ela saía do saldo e a fatura ficava zerada. Em cada caso, na conta de verdade e no
// modo teste, sem o cérebro e com ele. Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, gasto, limpo, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const JAN = "2027-01", FEV = "2027-02", MAR = "2027-03", HOJE = "2027-01-10", r2 = (n: number) => Math.round(n * 100) / 100;
/** o que o cérebro manda quando lê "pagar conta" */
const paga = (descricao: string, x: Record<string, unknown> = {}) => ({ tipo: "pagar_conta", valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x });
const C = (...acoes: ReturnType<typeof paga>[]) => ({ acoes, mudancas: [], naoDeu: "" });
// fecha no dia 27 e vence no dia 6: o que se compra em 10/1 cai na fatura de fevereiro
const cartao = (nome: string, id?: string) => ({ ...(id ? { id } : {}), nome, fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" });
const ini = (cartoes: number, mexe?: (d: Doc) => void) => (d: Doc) => {
  d.comecoFeito = "2026-12-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = ["2026-12", JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = ["2026-12", JAN].map((m, i) => ganho(i + 1, m, "Salário", 3000, 5, "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Luz", 200, 10, { inicio: "2026-12-01" }), conta(12, "Internet", 100, 20, { inicio: "2026-12-01" })];
  d.recurringPaid = [11, 12].map((recurringId) => ({ recurringId, month: "2026-12", pago: true, paidAt: "2026-12-20T12:00:00Z" }));
  d.bills = [gasto(50, JAN, "IPVA", 300, 12, { tipo: "Fixa", pago: false, previsto: true })];
  if (cartoes) d.settings.cartao = cartao(cartoes > 1 ? "Inter" : "Cartão") as never;
  if (cartoes > 1) d.settings.cartoes = [cartao("Nubank", "nu")] as never;
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
  mexe?.(d);
};
async function nasDuas(fn: (f: Pessoa, onde: string) => Promise<void>, cartoes = 1, mexe?: (d: Doc) => void) {
  await pessoa(ini(cartoes, mexe), HOJE, (f) => fn(f, "conta de verdade"));
  await pessoa(() => {}, HOJE, async (f) => {
    const { comUsuario, emptyDoc, mutate, TESTE } = await import("../src/lib/store");
    await comUsuario(TESTE, async () => {
      await mutate((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k]; Object.assign(d, structuredClone(emptyDoc()), { semIniciativa: true }); ini(cartoes, mexe)(d); });
      await fn(f, "modo teste");
    });
  });
}
/** o que falta pagar em janeiro, as faturas de fevereiro e março, o livre dos três meses e o saldo */
async function como(f: Pessoa) {
  const { getComputed } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia"), { mesCalculado } = await import("../src/lib/perguntas"), dia = (await import("../src/lib/dates")).todayISO(), { c, ds } = await getComputed(dia);
  const mes = (k: string) => mesCalculado(c, ds, k, dia)!, fatura = (k: string) => r2(mes(k).avulsas.filter((b) => b.fatura).reduce((s, b) => s + b.valor, 0));
  return { falta: mes(JAN).aPagar, faturas: [fatura(FEV), fatura(MAR)], livre: [JAN, FEV, MAR].map((k) => r2(livreDoMes(mes(k)).livre)), saldo: (await f.foto()).saldo };
}
type Como = Awaited<ReturnType<typeof como>>;
/** `antes` com a conta de `era` paga no cartão: fecha, some do livre de janeiro e entra na fatura (em `x` vezes) */
const noCartao = (antes: Como, era: number, vale = era, x = 1): Como => ({
  falta: r2(antes.falta - era), saldo: antes.saldo, faturas: [r2(antes.faturas[0] + vale / x), r2(antes.faturas[1] + (x > 1 ? vale / x : 0))],
  livre: [r2(antes.livre[0] + era), r2(antes.livre[1] - vale / x), r2(antes.livre[2] - (x > 1 ? vale / x : 0))],
});
const compras = async (f: Pessoa) => (await f.ler()).bills.filter((b) => b.noCartao);

test("a conta de todo mês e a de uma vez só, com o valor ou sem ele, à vista ou em 3x: vai para a fatura uma vez só, o saldo não mexe e o desfazer volta tudo", async () => {
  await nasDuas(async (f, onde) => {
    const antes = await como(f), era = await f.ler();
    for (const [frase, nome, cheio, v, x] of [
      ["paguei a luz no crédito", "Luz", 200, null, 1], ["a luz eu passei no crédito", "Luz", 200, null, 1], ["passei a luz no cartão", "Luz", 200, null, 1], ["a luz foi no crédito", "Luz", 200, null, 1], ["paguei a luz 210 no crédito em 3x", "Luz", 200, 210, 3], ["luz 200 no crédito", "Luz", 200, 200, 1],
      ["paguei a internet no cartão de crédito", "Internet", 100, null, 1], ["paguei o ipva no crédito", "IPVA", 300, null, 1], ["o ipva eu paguei no cartão", "IPVA", 300, null, 1], ["paguei o ipva no crédito em 3x", "IPVA", 300, null, 3], ["paguei o ipva 330 no cartão", "IPVA", 300, 330, 1],
    ] as const) for (const cerebro of [null, ...(frase.startsWith("luz") ? [C(paga(nome, { tipo: "gasto", valor: v, no_cartao: true }))] : [C(paga(nome, { valor: v, no_cartao: true, parcelas: x > 1 ? x : null })), C(paga(nome, { valor: v }))])]) {
      const r = await f.diz(frase, cerebro), vale = v ?? cheio, em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${r}`;
      assert.deepEqual(await como(f), noCartao(antes, cheio, vale, x), em);
      assert.deepEqual((await compras(f)).map((b) => [b.conta, b.valor, b.parcelas ?? 1]), [[nome, vale, x]], em); assert.match(r, /^Paga: .* · no cartão/, em);
      await f.diz("desfazer"); const d = await f.ler();
      assert.deepEqual([await como(f), d.bills, d.recurringPaid.filter((p) => p.pago), d.recurring], [antes, era.bills, era.recurringPaid, era.recurring], `${em}: desfeito`);
    }
  });
});

test("repetir a mensagem não põe outra compra, nem tira do saldo", async () => {
  await nasDuas(async (f, onde) => {
    const antes = await como(f), certo = noCartao(noCartao(antes, 200), 300);
    await f.diz("paguei a luz no crédito"); await f.diz("paguei o ipva no crédito");
    for (const [frase, nome, v] of [["paguei a luz no crédito", "Luz", null], ["paguei a luz 200 no crédito", "Luz", 200], ["paguei a luz", "Luz", null], ["paguei a luz 200", "Luz", 200], ["paguei o ipva no crédito", "IPVA", null], ["paguei o ipva", "IPVA", null]] as const) for (const cerebro of [null, C(paga(nome, { valor: v, no_cartao: /crédito/.test(frase) }))]) {
      const r = await f.diz(frase, cerebro); assert.match(r, /já está paga, no cartão, com R\$ \d+,00: não anotei de novo\./, `${onde}: ${frase}`); assert.deepEqual(await como(f), certo, `${onde}: ${frase} → ${r}`);
    }
  });
});

test("com mais de um cartão, o nome dito vale; sem o nome, pergunta qual, e a resposta muda a compra de cartão", async () => {
  await nasDuas(async (f, onde) => {
    const antes = await como(f);
    for (const [frase, nome, x] of [["paguei a luz no cartão nubank", "Luz", { cartao: "Nubank", no_cartao: true }], ["paguei o ipva no cartão nubank", "IPVA", { cartao: "Nubank" }]] as const) for (const cerebro of [null, C(paga(nome, x))]) {
      const r = await f.diz(frase, cerebro); assert.deepEqual([(await compras(f)).map((b) => b.cartaoId), await como(f)], [["nu"], noCartao(antes, nome === "Luz" ? 200 : 300)], `${onde}: ${frase} → ${r}`); assert.doesNotMatch(r, /qual cartão/, onde); await f.diz("desfazer");
    }
    for (const cerebro of [null, C(paga("Luz", { no_cartao: true }))]) {
      assert.match(await f.diz("paguei a luz no crédito", cerebro), /Foi em qual cartão\? Por enquanto deixei no \*?Inter/, onde);
      await f.diz("Nubank"); assert.deepEqual([(await compras(f)).map((b) => b.cartaoId), await como(f)], [["nu"], noCartao(antes, 200)], onde);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.deepEqual([await como(f), await compras(f)], [antes, []], onde);
    }
  }, 2);
});

test("no débito, no Pix, em dinheiro, pelo banco ou sem dizer como: sai da conta, e a fatura não mexe", async () => {
  await nasDuas(async (f, onde) => {
    const antes = await como(f);
    for (const [frase, x] of [["paguei a luz", {}], ["paguei a luz", { no_cartao: true }], ["paguei a luz no débito", { forma: "debito" }], ["paguei a luz no cartão de débito", { no_cartao: true }], ["paguei a luz no débito do nubank", { cartao: "Nubank", no_cartao: true }], ["paguei a luz no pix", { forma: "pix" }], ["paguei a luz em dinheiro", { forma: "dinheiro" }], ["paguei a luz no itaú", { cartao: "Itaú" }]] as const) for (const cerebro of [null, C(paga("Luz", x))]) {
      const r = await f.diz(frase, cerebro); assert.deepEqual(await como(f), { ...antes, falta: antes.falta - 200, saldo: antes.saldo! - 200 }, `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${r}`); await f.diz("desfazer");
    }
    // e o que ela só pergunta, planeja ou nega não paga nada
    for (const frase of ["não paguei a luz no crédito", "vou pagar a luz no crédito", "dá para pagar a luz no crédito?", "a luz não foi no crédito"]) { const r = await f.diz(frase); assert.deepEqual(await como(f), antes, `${onde}: ${frase} → ${r}`); }
  });
});

test("cada uma do seu jeito: a luz no crédito e a internet no Pix; e as duas no cartão", async () => {
  await nasDuas(async (f, onde) => {
    const antes = await como(f);
    await f.diz("paguei a luz no crédito e a internet no pix", C(paga("Luz", { no_cartao: true, forma: "credito" }), paga("Internet", { forma: "pix" })));
    assert.deepEqual(await como(f), { ...noCartao(antes, 200), falta: antes.falta - 300, saldo: antes.saldo! - 100 }, onde); await f.diz("desfazer"); assert.deepEqual(await como(f), antes, onde);
    for (const cerebro of [null, C(paga("Luz", { no_cartao: true }), paga("Internet", { no_cartao: true }))]) { await f.diz("paguei a luz e a internet no crédito", cerebro); assert.deepEqual(await como(f), noCartao(noCartao(antes, 200), 100), onde); await f.diz("desfazer"); }
  });
});

test("corrigir logo depois: a que saiu da conta vai para o cartão, a do cartão volta para a conta, e o valor novo muda a fatura", async () => {
  await nasDuas(async (f, onde) => {
    const antes = await como(f), naConta = (v: number): Como => ({ ...antes, falta: antes.falta - v, saldo: antes.saldo! - v });
    for (const [nome, v] of [["luz", 200], ["ipva", 300]] as const) for (const frase of ["foi no crédito", "não, foi no cartão", `paguei ${nome} no crédito`]) {
      await f.diz(`paguei ${nome}`); assert.deepEqual(await como(f), naConta(v), onde);
      const r = await f.diz(frase); assert.deepEqual(await como(f), noCartao(antes, v), `${onde}: ${nome}, ${frase} → ${r}`);
      await f.diz("desfazer"); assert.deepEqual(await como(f), naConta(v), onde); await f.diz("desfazer"); assert.deepEqual(await como(f), antes, onde);
    }
    // com quem leu dizendo que é um gasto, ou outra vez a conta
    for (const a of [paga("Luz", { no_cartao: true }), paga("Luz", { tipo: "gasto", valor: 200, no_cartao: true })]) { await f.diz("paguei a luz", C(paga("Luz"))); await f.diz("na verdade a luz eu coloquei no cartão", C(a)); assert.deepEqual(await como(f), noCartao(antes, 200), onde); await f.diz("desfazer"); await f.diz("desfazer"); }
    await f.diz("paguei a luz no crédito"); await f.diz("foi no débito"); assert.deepEqual(await como(f), naConta(200), onde); await f.diz("desfazer"); await f.diz("desfazer"); assert.deepEqual(await como(f), antes, onde);
    await f.diz("paguei a luz no crédito");
    for (const [frase, v] of [["luz veio 180", 180], ["a luz foi 190", 190]] as const) { const r = await f.diz(frase); assert.deepEqual(await como(f), noCartao(antes, 200, v), `${onde}: ${frase} → ${r}`); await f.diz("desfazer"); }
    // desmarcar a conta tira a compra; apagar a compra reabre a conta
    for (const frase of ["não paguei a luz", "apaga a luz do cartão"]) { const r = await f.diz(frase); assert.deepEqual([await como(f), await compras(f)], [antes, []], `${onde}: ${frase} → ${r}`); await f.diz("desfazer"); assert.deepEqual(await como(f), noCartao(antes, 200), `${onde}: ${frase}, desfeito`); }
  });
});

test("só uma parte no crédito: a parte vai para a fatura, e o resto segue em aberto", async () => {
  await nasDuas(async (f, onde) => {
    const antes = await como(f);
    for (const [frases, falta] of [[["paguei só 50 da luz no crédito"], 150], [["paguei 100 do ipva no crédito", "só uma parte"], 200]] as const) {
      let r = ""; for (const x of frases) r = await f.diz(x);
      const v = falta === 150 ? 50 : 100; assert.deepEqual(await como(f), noCartao(antes, v), `${onde}: ${frases} → ${r}`); assert.match(r, new RegExp(`no cartão\\. Faltam \\*?R\\$.${falta},00`), onde); await f.diz("desfazer"); assert.deepEqual(await como(f), antes, onde);
    }
  });
});

test("na tela, no relatório da conversa e no que vai para quem lê, a conta paga no cartão tem o valor dela; a cópia dos dados guarda a ligação com a compra", async () => {
  const { docToBackup, docFromBackup } = await import("../src/lib/backup"), { emptyDoc } = await import("../src/lib/store");
  await pessoa(ini(1), HOJE, async (f) => {
    await f.diz("paguei a luz no crédito"); const d = await f.ler(), p = d.recurringPaid.find((x) => x.recurringId === 11 && x.month === JAN)!, compra = d.bills.find((b) => b.noCartao)!;
    assert.equal(p.noCartao, compra.id);
    const volta = docFromBackup(JSON.parse(JSON.stringify(docToBackup(d))), emptyDoc()), q = volta.recurringPaid.find((x) => x.month === JAN && x.pago)!;
    assert.deepEqual([q.valor, volta.bills.find((b) => b.id === q.noCartao)?.conta], [0, "Luz"]);
    const tela = limpo(await f.mes()); assert.match(tela, /Luz[^R]{0,60}R\$ 200,00/, tela); assert.doesNotMatch(tela, /Luz[^R]{0,60}R\$ 0,00/);
    for (const [onde, t] of [["quadro", await f.quadro()], ["contas", await f.diz("contas do mês")], ["pagas", await f.diz("quais contas eu já paguei?")]] as const) { assert.doesNotMatch(t, /Luz[^\n]{0,40}R\$ 0,00|Luz[^\n]{0,30}\b0\b/, `${onde}: ${t}`); }
  });
});
