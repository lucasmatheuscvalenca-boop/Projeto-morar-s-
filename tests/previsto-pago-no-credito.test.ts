// "Dia 19 tenho que pagar 480 do marceneiro" e, no dia ou depois, "paguei o marceneiro no crédito em 3x": a compra vai para a fatura do
// cartão, com as parcelas, a conta prevista fecha e o saldo não mexe. Antes saía do saldo, como dinheiro, e o "em 3x" sumia. Cada caso na conta
// de verdade e no modo teste, sem o cérebro e com ele (que manda "pagar conta"). Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01", FEV = "2027-02", r2 = (n: number) => Math.round(n * 100) / 100, NO_DIA = "2026-12-19", DEPOIS = "2026-12-23";
const MARCA = "dia 19 tenho que pagar 480 do marceneiro", V = 480;
/** o que o cérebro manda quando lê "pagar conta" (os dois últimos campos só existem no modo teste) */
const paga = (x: Record<string, unknown> = {}) => ({ acoes: [{
  tipo: "pagar_conta", valor: null, descricao: "Marceneiro", data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null,
  categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x,
}], mudancas: [], naoDeu: "" });
// o cartão fecha no dia 27 e vence no dia 6: o que se compra até 27/12 cai na fatura de janeiro
const cartao = (nome: string, id?: string) => ({ ...(id ? { id } : {}), nome, fechamento: 27, vencimento: 6, limite: null, desde: "2026-10-01" });
const ini = (cartoes: number) => (d: Doc) => {
  d.comecoFeito = "2026-11-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = ["2026-11", DEZ].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = ["2026-11", DEZ, JAN].map((m, i) => ganho(i + 1, m, "Salário", 4700, 5, m === JAN ? "Pendente" : "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Condomínio", 580, 21, { inicio: "2026-11-01" }), conta(12, "Academia", 95, 19, { inicio: "2026-11-01" })];
  d.recurringPaid = [11, 12].map((recurringId) => ({ recurringId, month: "2026-11", pago: true, paidAt: "2026-11-22T12:00:00Z" }));
  if (cartoes) d.settings.cartao = cartao(cartoes > 1 ? "Inter" : "Cartão") as never;
  if (cartoes > 1) d.settings.cartoes = [cartao("Nubank", "nu")] as never;
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};
async function nasDuas(fn: (f: Pessoa, onde: string) => Promise<void>, cartoes = 1) {
  await pessoa(ini(cartoes), "2026-12-10", (f) => fn(f, "conta de verdade"));
  await pessoa(() => {}, "2026-12-10", async (f) => {
    const { comUsuario, emptyDoc, mutate, TESTE } = await import("../src/lib/store");
    await comUsuario(TESTE, async () => {
      await mutate((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k]; Object.assign(d, structuredClone(emptyDoc()), { semIniciativa: true }); ini(cartoes)(d); });
      await fn(f, "modo teste");
    });
  });
}
const hoje = async () => (await import("../src/lib/dates")).todayISO();
/** quanto cai na fatura de cada mês, o que sobra em dezembro, o que falta da conta prevista e o saldo */
async function como(f: Pessoa) {
  const { getComputed } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia"), { mesCalculado } = await import("../src/lib/perguntas"), dia = await hoje(), { c, ds } = await getComputed(dia);
  const mes = (k: string) => mesCalculado(c, ds, k, dia)!, fatura = (k: string) => r2(mes(k).avulsas.filter((b) => b.fatura).reduce((s, b) => s + b.valor, 0));
  return { faturas: [fatura(JAN), fatura(FEV)], livre: r2(livreDoMes(mes(DEZ)).livre), falta: r2((await f.ler()).bills.filter((b) => !b.pago && b.conta === "Marceneiro").reduce((s, b) => s + b.valor, 0)), saldo: (await f.foto()).saldo };
}
const dela = async (f: Pessoa) => (await f.ler()).bills.filter((b) => /marceneiro/i.test(b.conta));

test("no dia ou depois, com o valor ou sem ele, à vista ou em 3x: vai para a fatura, a conta fecha, o saldo não mexe e o desfazer volta tudo", async () => {
  for (const dia of [NO_DIA, DEPOIS]) await nasDuas(async (f, onde) => {
    const livre = (await como(f)).livre; await f.diz(MARCA); await f.dia(dia);
    const antes = await como(f), contas = await dela(f); assert.deepEqual([antes.falta, antes.livre], [V, r2(livre - V)], onde);
    for (const [frase, v, x, dito] of [
      ["paguei o marceneiro 480 no crédito", V, 1, {}], ["paguei o marceneiro no crédito", null, 1, {}], ["paguei o marceneiro 480 no crédito em 3x", V, 3, { parcelas: 3 }], ["paguei o marceneiro no cartão em 3x", null, 3, { parcelas: 3 }],
      ["paguei o marceneiro à vista no crédito", null, 1, {}], ["passei o marceneiro no cartão", null, 1, {}], ["passei o marceneiro no crédito em 3x", null, 3, { parcelas: 3 }], ["paguei 450 do marceneiro no cartão de crédito", 450, 1, {}], ["paguei marceneiro 510 no crédito em 3x", 510, 3, { parcelas: 3 }],
    ] as const) for (const cerebro of [null, paga({ valor: v, no_cartao: true, ...dito }), paga({ valor: v })]) {
      const r = await f.diz(frase, cerebro), agora = await como(f), b = await dela(f), vale = v ?? V, em = `${onde}, ${dia}, ${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${r}`;
      assert.deepEqual(agora, { faturas: [r2(vale / x), x > 1 ? r2(vale / x) : 0], livre, falta: 0, saldo: antes.saldo }, em);
      assert.deepEqual([b.length, b[0].pago, b[0].noCartao, b[0].valor, b[0].parcelas ?? 1], [1, true, true, vale, x], em);
      assert.match(r, /no cartão/, em); assert.doesNotMatch(r, /qual cartão|previsto para|voltam para o livre|contam no gasto/, em); if (x > 1) assert.match(r, /em 3x de R\$/, em);
      await f.diz("desfazer"); assert.deepEqual([await como(f), await dela(f)], [antes, contas], `${em}: desfeito`);
    }
  });
});

test("antes do dia, sem o valor: vale o previsto, e no mês seguinte também fecha na fatura", async () => {
  for (const dia of ["2026-12-12", "2027-01-04"]) await nasDuas(async (f, onde) => {
    await f.diz(MARCA); await f.dia(dia); const antes = await como(f);
    for (const cerebro of [null, paga({ no_cartao: true })]) {
      const r = await f.diz("paguei o marceneiro no crédito", cerebro), agora = await como(f), em = `${onde}, ${dia}: ${r}`;
      assert.deepEqual([agora.falta, agora.saldo, agora.livre, agora.faturas], [0, antes.saldo, r2(antes.livre + V), dia > "2027" ? [0, V] : [V, 0]], em);
      await f.diz("desfazer"); assert.deepEqual(await como(f), antes, em);
    }
  });
});

test("antes do dia, com o valor: vai para a fatura com as parcelas e pergunta se era o previsto, com o cérebro mandando 'pagar conta' ou sem ele", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz(MARCA); await f.dia("2026-12-12"); const antes = await como(f), contas = await dela(f);
    for (const [frase, x, dito] of [["paguei o marceneiro 480 no crédito em 3x", 3, { parcelas: 3 }], ["paguei o marceneiro 480 no crédito", 1, {}]] as const) for (const cerebro of [null, paga({ valor: V, no_cartao: true, ...dito }), paga({ valor: V })]) {
      const r = await f.diz(frase, cerebro), agora = await como(f), em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${r}`, faturas = [V / x, x > 1 ? V / x : 0];
      assert.match(r, /no cartão[\s\S]*Era o gasto de R\$ 480,00 previsto para 19\/12\?/, em); assert.deepEqual([agora.faturas, agora.falta, agora.saldo], [faturas, V, antes.saldo], em);
      await f.diz("sim"); assert.deepEqual(await como(f), { faturas, livre: r2(antes.livre + V), falta: 0, saldo: antes.saldo }, `${em}: era ele`); assert.deepEqual((await dela(f)).map((b) => [b.pago, b.noCartao, b.parcelas ?? 1]), [[true, true, x]], em);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.deepEqual([await como(f), await dela(f)], [antes, contas], `${em}: desfeito`);
    }
  });
});

test("com dois cartões: pergunta em qual foi, e o dito na frase não pergunta", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz(MARCA); await f.dia(NO_DIA); const era = (await como(f)).saldo, onde2 = async () => (await dela(f)).map((b) => [b.pago, b.noCartao, b.cartaoId ?? "principal", b.parcelas]);
    for (const cerebro of [null, paga({ valor: V, no_cartao: true, parcelas: 3 })]) {
      const r = await f.diz("paguei o marceneiro 480 no crédito em 3x", cerebro); assert.match(r, /Foi em qual cartão\?/, `${onde}: ${r}`);
      assert.deepEqual((await f.ler()).conversa.at(-1)!.cartoes!.botoes!.map((b) => b.titulo), ["Inter", "Nubank"], onde);
      await f.diz("Nubank"); assert.deepEqual([await onde2(), (await como(f)).saldo], [[[true, true, "nu", 3]], era], onde);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.equal((await como(f)).falta, V, onde);
    }
    for (const [frase, cerebro] of [["paguei o marceneiro no cartão do Nubank em 3x", null], ["paguei o marceneiro no nubank em 3x", paga({ cartao: "Nubank", parcelas: 3 })]] as const) {
      const r = await f.diz(frase, cerebro); assert.doesNotMatch(r, /qual cartão/, `${onde}: ${r}`); assert.deepEqual([await onde2(), (await como(f)).saldo], [[[true, true, "nu", 3]], era], `${onde}: ${r}`); await f.diz("desfazer");
    }
  }, 2);
});

test("a fatura já paga, ou paga depois: a conta prevista faz o mesmo que uma compra comum daquele dia", async () => {
  const historia = async (prevista: boolean, ja: boolean) => {
    const fim: unknown[] = [];
    await nasDuas(async (f) => {
      if (prevista) await f.diz(MARCA);
      await f.dia("2026-12-15"); await f.diz("passei 60 da papelaria no cartão");
      const compra = async (quando: string) => { const r = await f.diz(prevista ? `paguei o marceneiro 480${quando} no crédito em 2x` : `gastei 480 no marceneiro${quando} no crédito em 2x`); assert.match(r, /Marceneiro/, r); fim.push(await como(f)); };
      if (!ja) { await f.dia(NO_DIA); await compra(""); }
      await f.dia("2027-01-06"); await f.diz("paguei a fatura do cartão"); if (ja) await compra(" dia 19/12"); fim.push(await como(f));
      await f.dia("2027-02-06"); await f.diz("paguei a fatura do cartão"); fim.push(await como(f));
    });
    return fim;
  };
  for (const ja of [true, false]) { const comum = await historia(false, ja); assert.equal(comum.length, 6); assert.deepEqual(await historia(true, ja), comum, ja ? "a fatura já estava paga" : "a fatura paga depois"); }
});

test("só uma parte no crédito: a parte vai para a fatura e o resto continua em aberto", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz(MARCA); await f.dia(NO_DIA); const antes = await como(f), contas = await dela(f);
    for (const cerebro of [null, paga({ valor: 180, no_cartao: true, parcelas: 2 })]) {
      const r = await f.diz("paguei só 180 do marceneiro no crédito em 2x", cerebro), em = `${onde}: ${r}`; assert.match(r, /Faltam R\$ 300,00/, em);
      assert.deepEqual(await como(f), { faturas: [90, 90], livre: r2(antes.livre + 180), falta: 300, saldo: antes.saldo }, em);
      await f.diz("paguei o resto do marceneiro no crédito"); assert.deepEqual(await como(f), { faturas: [390, 90], livre: r2(antes.livre + V), falta: 0, saldo: antes.saldo }, `${em}: o resto`);
      await f.diz("desfazer"); await f.diz("desfazer"); assert.deepEqual([await como(f), await dela(f)], [antes, contas], `${em}: desfeito`);
    }
  });
  // antes do dia, sem perguntar se os 220 eram os 260 que faltam; e na fatura deste mesmo mês, o valor de hoje não muda: já estava separado
  await nasDuas(async (f, onde) => {
    await f.muda((d) => { Object.assign(d.settings.cartao!, { fechamento: 22, vencimento: 29 }); }); await f.diz(MARCA); await f.dia("2026-12-16");
    const antes = [(await como(f)).livre, (await f.foto()).limite], r = await f.diz("paguei só 220 do marceneiro no crédito");
    assert.doesNotMatch(r, /previsto para/, onde); assert.deepEqual([[(await como(f)).livre, (await f.foto()).limite], (await como(f)).falta], [antes, 260], `${onde}: ${r}`);
    await f.diz("sim"); assert.equal((await como(f)).falta, 260, `${onde}: o "sim" solto não fecha o resto`);
  });
});

test("o que não é a conta prevista no crédito segue igual: no pix, no débito, sem dizer e outra coisa que passou", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz(MARCA); await f.dia(NO_DIA); const antes = await como(f);
    for (const [frase, x] of [["paguei o marceneiro", {}], ["paguei o marceneiro no pix", { forma: "pix" }], ["paguei o marceneiro 480 no débito", { valor: V, forma: "debito" }]] as const) for (const cerebro of [null, paga(x)]) {
      const r = await f.diz(frase, cerebro), agora = await como(f); assert.deepEqual([agora.falta, agora.faturas, r2(antes.saldo - agora.saldo)], [0, [0, 0], V], `${onde}: ${frase} → ${r}`); await f.diz("desfazer");
    }
    for (const cerebro of [null, paga({ descricao: "Academia", valor: 95, no_cartao: true })]) { const r = await f.diz("paguei a academia 95 no crédito", cerebro); assert.match(r, /^Paga: Academia · R\$ 95,00/, onde); if (!cerebro) await f.diz("desfazer"); }
    // a mesma mensagem duas vezes: com o cérebro, a conta de todo mês continua "já paga", e não vira uma compra no cartão
    assert.match(await f.diz("paguei a academia 95 no crédito", paga({ descricao: "Academia", valor: 95, no_cartao: true })), /já está paga/, onde); await f.diz("desfazer");
    for (const frase of ["passei o final de semana no cartão postal", "passei o portão no crédito"]) { await f.diz(frase); assert.deepEqual(await como(f), antes, `${onde}: ${frase}`); }
    // a conta de todo mês também vai para a fatura (conta-no-credito.test.ts)
    await f.diz("passei a academia no cartão"); assert.deepEqual([(await como(f)).faturas, (await como(f)).saldo], [[95, 0], antes.saldo], onde); await f.diz("desfazer"); assert.deepEqual(await como(f), antes, onde);
    await f.diz("paguei o portão no crédito"); assert.deepEqual([await como(f), (await f.ler()).bills.length], [antes, 1], `${onde}: sem o valor e sem conta prevista`);
  });
  // sem cartão cadastrado: o mesmo aviso da compra comum
  await nasDuas(async (f, onde) => {
    await f.diz(MARCA); await f.dia(NO_DIA); const era = (await como(f)).saldo, r = await f.diz("paguei o marceneiro no crédito em 3x");
    assert.match(r, /entra nas contas quando você pagar a fatura/, onde); assert.deepEqual([(await como(f)).falta, (await como(f)).saldo], [0, era], onde);
  }, 0);
});

test("com o cérebro dizendo crédito, ou só o nome do cartão, no que saiu da conta: débito, Pix, o banco e 'paguei o cartão Nubank' seguem saindo do saldo", async () => {
  await nasDuas(async (f, onde) => {
    for (const [marca, nome, valor, frases] of [
      ["dia 19 tenho que pagar 320 da costureira", "Costureira", 320, ["paguei a costureira no débito do nubank", "paguei a costureira no cartão de débito", "paguei a costureira 320 no débito do cartão nubank", "paguei a costureira com pix do nubank", "Paguei a costureira em dinheiro."]],
      ["dia 19 tenho que pagar 900 do nubank", "Nubank", 900, ["paguei o cartão nubank", "já paguei o meu cartão nubank", "paguei a fatura do nubank"]],
    ] as const) {
      await f.dia("2026-12-10"); await f.diz(marca); await f.dia(NO_DIA); const antes = await como(f);
      const sai = async (frase: string, x: Record<string, unknown>) => {
        const r = await f.diz(frase, paga({ descricao: nome, ...x })), agora = await como(f), b = (await f.ler()).bills.filter((y) => y.conta === nome), em = `${onde}: ${frase} ${JSON.stringify(x)} → ${r}`;
        assert.deepEqual([agora.faturas, r2(antes.saldo - agora.saldo), b.length, b[0].pago, b[0].noCartao ?? false], [[0, 0], valor, 1, true, false], em);
        await f.diz("desfazer"); assert.deepEqual(await como(f), antes, `${em}: desfeito`);
      };
      for (const frase of frases) for (const x of [{ cartao: "Nubank" }, { no_cartao: true }, { cartao: "Nubank", no_cartao: true, forma: "credito" }]) await sai(frase, x);
      await sai(nome === "Nubank" ? "paguei o nubank" : "paguei a costureira no itaú", { cartao: nome === "Nubank" ? "Nubank" : "Itaú" });
    }
    // e o que foi mesmo no crédito continua indo para a fatura, inclusive com o Pix de outra coisa na mesma frase
    for (const frase of ["quitei a costureira no cartão nubank", "a costureira foi no crédito, não no débito", "paguei a costureira no cartão e o vidraceiro no pix"]) {
      const antes = await como(f), r = await f.diz(frase, paga({ descricao: "Costureira", no_cartao: true })), agora = await como(f);
      assert.deepEqual([agora.faturas[0], agora.saldo], [320, antes.saldo], `${onde}: ${frase} → ${r}`); await f.diz("desfazer");
    }
  }, 2);
});
