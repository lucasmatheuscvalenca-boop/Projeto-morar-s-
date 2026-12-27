// O recibo que a pessoa lê na conversa: o que anotou e o que ainda dá hoje, e só. E mais duas do ensaio do cérebro: o mesmo
// aperto tem a mesma resposta (tênis e jantar), e "o dia de ana já passou" vira pergunta de gente. Dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "recibo-gente-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

type D = any;
const HOJE = "2026-12-12";
const liso = (t: unknown) => String(t ?? "").replace(/\u00a0/g, " ");
const CONTAS = [["Aluguel", 1300, 10], ["Internet", 100, 15], ["Luz", 180, 20], ["Academia", 90, 18], ["Netflix", 45, 22]] as const;
const gasto = (id: number, data: string, valor: number, conta = "Mercado", extra: D = {}) => ({ id, month: data.slice(0, 7), conta, tipo: "Variável", dia: Number(data.slice(8)), valor, pago: true, noCartao: false, origem: "app", createdAt: `${data}T12:00:00Z`, ...extra });

/**
 * Entra `salario` no dia 5 e as contas somam 1.715. Com 4.000 e 30% para guardar (1.200): 1.085 livres, em 20 dias = 54,25
 * por dia. `jaUsa`: quantas anotações ela já fez.
 */
async function cliente({ salario = 4000, meta = 0.3, jaUsa = 40, status = "Recebido", muda = (() => {}) as (d: D) => void } = {}): Promise<void> {
  const { mutate } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  await mutate((d: D) => {
    for (const k of ["bills", "incomes", "months", "recurring", "recurringPaid", "fontes", "conversa", "actions", "metas", "regrasCategoria", "sent"]) d[k] = [];
    for (const k of ["ultimaCompra", "esperando", "consultaPendente", "dividas", "esperas", "perguntaCartao", "listaPendente"]) delete d[k];
    d.dicas = { vistas: [], desligadas: true };
    d.zapVideo = "x";
    d.comecoFeito = d.settings.comecoEm = "2026-10-01";
    d.settings.metaGuardar = meta;
    delete d.settings.cartoes;
    d.settings.guardarEscolha = "x";
    for (const k of ["2026-10", "2026-11", "2026-12"]) {
      ops.ensureMonth(d, k);
      d.incomes = d.incomes.filter((i: D) => i.month !== k);
      ops.addIncome(d, { month: k, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: salario, status: k === "2026-12" ? status : "Recebido", valorRecebido: null, obs: null, dia: 5 } as never);
    }
    CONTAS.forEach(([conta, valor, dia], i) => d.recurring.push({ id: 101 + i, conta, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: i }));
    for (const month of ["2026-10", "2026-11"]) CONTAS.forEach((_, i) => d.recurringPaid.push({ recurringId: 101 + i, month, pago: true }));
    // fecha dia 26 e vence dia 3: a compra de 12/12 entra na fatura de janeiro
    d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
    d.actions = Array.from({ length: jaUsa }, (_, i) => ({ id: 5000 + i, source: "whatsapp", summary: `Anotado: gasto ${i}`, undo: null, undone: false, createdAt: "2026-11-01T12:00:00Z" }));
    d.seq = { ...d.seq, income: 500, bill: 5000, recurring: 500, action: 9000 };
    muda(d);
  });
}
const manda = async (t: string, o: D = {}): Promise<D> => {
  const { runText } = await import("../src/lib/commands");
  const r: D = await runText(t, { source: "whatsapp", today: HOJE, hora: 12, ...o } as never);
  return { ...r, reply: liso(r.reply), whatsapp: r.whatsapp && liso(r.whatsapp) };
};
const doc = async () => (await import("../src/lib/store")).readDoc() as Promise<D>;
const primeira = (r: D) => r.reply.split("\n")[0];
const ERROU = /Errou\? Mande \*desfazer\*\./;

/** O Claude de mentira devolve isto. */
async function comClaude<R>(resposta: D, fn: () => Promise<R>): Promise<R> {
  const antes = globalThis.fetch, chave = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "sk-ant-teste";
  globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body ?? "{}"));
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: JSON.stringify(resposta) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(); } finally { globalThis.fetch = antes; if (chave) process.env.ANTHROPIC_API_KEY = chave; else delete process.env.ANTHROPIC_API_KEY; }
}

describe("mesmo aperto, mesma resposta", () => {
  // entra 2.800, contas 1.715, 840 para guardar: 245 livres, 12,25 por dia
  test("com 245 livres, o jantar de 300 ouve o mesmo que o tênis de 300", async () => {
    await cliente({ salario: 2800 });
    const tenis = await manda("posso comprar um tênis de 300?"), jantar = await manda("posso comprar um jantar de 300?");
    for (const r of [tenis, jantar]) {
      assert.equal(primeira(r), "*Cabe, se você guardar menos.*");
      assert.match(r.reply, /R\$ 245,00 saem do livre do mês\. Os outros R\$ 55,00 saem do que você guardaria\./);
    }
    // o que muda é a sugestão: jantar não se parcela
    assert.ok(tenis.botoes.some((b: D) => b.titulo === "Tem desconto à vista?"));
    assert.ok(!jantar.botoes.some((b: D) => /desconto|parcel/i.test(b.titulo)));
  });
  test("a régua é a mesma em todos os preços, com e sem dia a dia, e nenhum dos dois diz que cabe quando não cabe", async () => {
    const diaADia = (d: D) => d.bills.push(gasto(900, "2026-10-04", 500), gasto(901, "2026-11-04", 536), gasto(902, "2026-12-04", 184));
    for (const [salario, meta, muda] of [[2800, 0.3, undefined], [2800, 0.3, diaADia], [2800, 0, undefined], [1900, 0.3, diaADia]] as const) {
      await cliente({ salario, meta, ...(muda ? { muda } : {}) });
      const livre = salario - 1715 - salario * meta - (muda ? 184 : 0), guardar = salario * meta;
      for (const preco of [40, 150, 200, 240, 300, 600, 900, 1500]) {
        const [tenis, jantar] = [await manda(`posso comprar um tênis de ${preco}?`), await manda(`posso gastar ${preco} num jantar?`)];
        const onde = `${salario}/${meta}/${muda ? "com" : "sem"} dia a dia, ${preco}: ${primeira(tenis)} | ${primeira(jantar)}`;
        if (/Cabe, se/.test(primeira(tenis))) assert.match(primeira(jantar), /Cabe, se/, onde);
        // o jantar cabe guardando menos: o tênis também mostra que hoje dá, mesmo quando esperar é melhor
        if (/Cabe, se/.test(primeira(jantar))) assert.match(tenis.reply, /Cabe, se você guardar menos|Hoje, guardando menos|\dx agora/, onde);
        if (/Não cabe/.test(primeira(jantar))) assert.doesNotMatch(primeira(tenis), /^\*(?:Cabe|Dá)/, onde);
        if (/^\*(?:Cabe|Dá)/.test(primeira(jantar))) assert.ok(preco <= Math.max(0, livre) + guardar + Math.min(0, livre) + 0.01, onde);
      }
    }
  });
  /** Outubro e novembro gastos até o fim, e as contas do mês pagas: na conta fica só o livre. */
  const semSobra = (meses: string[], mais = (_d: D) => {}) => (d: D) => {
    for (const month of meses) d.bills.push(gasto(d.bills.length + 800, `${month}-10`, 2285));
    CONTAS.forEach((_, i) => d.recurringPaid.push({ recurringId: 101 + i, month: "2026-12", pago: true }));
    mais(d);
  };
  test("no último dia do mês, o de hoje é o que dá até o dinheiro cair, e não o livre inteiro", async () => {
    const pergunta = async (t: string, o: D) => { await cliente(o); return manda(t, { today: "2026-12-31" }); };
    // 1.085 livres até 5/1: 217 por dia. Gastar tudo hoje deixa zero para os 4 dias seguintes
    const curto = { muda: semSobra(["2026-10", "2026-11"]) };
    assert.match((await pergunta("quanto dá para gastar hoje?", curto)).reply, /Para hoje dá \*R\$ 217,00\*/);
    for (const x of ["tênis", "jantar"]) assert.equal(primeira(await pergunta(`posso comprar um ${x} de 1085?`, curto)), "*Cabe, se você guardar menos.*", x);
    // sem guardar, e com o aluguel no dia 1: 985 sem destino na conta, 197 por dia
    const aluguel = { meta: 0, muda: semSobra(["2026-10", "2026-11"], (d) => { d.recurring[0].dia = 1; }) };
    assert.equal(primeira(await pergunta("posso comprar um tênis de 985?", aluguel)), "*Cabe, mas o mês fica curto.*");
    assert.equal(primeira(await pergunta("posso comprar um jantar de 985?", aluguel)), "*Hoje não cabe: ainda dá R$ 197,00.*");
    // com sobra de antes na conta, hoje dá os 1.085: gastar todos fecha o mês, e o tênis não ouve só "pode comprar"
    assert.equal(primeira(await pergunta("posso comprar um tênis de 1085?", { muda: semSobra([]) })), "*Cabe, mas o mês fica curto.*");
  });
  test("na virada, no fim de janeiro e na véspera do salário, o jantar responde pelo mesmo número de \"quanto dá hoje\"", async () => {
    const { ops } = await import("../src/lib/repo");
    const mesNovo = (dia: number, status: string, pagas: boolean) => (d: D) => {
      ops.ensureMonth(d, "2027-01");
      d.incomes = d.incomes.filter((i: D) => i.month !== "2027-01");
      ops.addIncome(d, { month: "2027-01", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status, valorRecebido: null, obs: null, dia } as never);
      if (pagas) CONTAS.forEach((_, i) => d.recurringPaid.push({ recurringId: 101 + i, month: "2027-01", pago: true }));
      d.bills.push(gasto(890, "2026-12-10", 2285));
    };
    const casos: [string, (d: D) => void][] = [
      ["2026-12-30", semSobra(["2026-10", "2026-11"])], ["2026-12-31", semSobra(["2026-10", "2026-11"])],
      ["2027-01-01", semSobra(["2026-10", "2026-11"], mesNovo(5, "Pendente", false))], ["2027-01-01", semSobra([], mesNovo(5, "Pendente", false))],
      ["2027-01-04", semSobra(["2026-10", "2026-11"], mesNovo(5, "Pendente", false))], ["2027-01-04", semSobra([], mesNovo(5, "Pendente", false))],
      ["2027-01-31", semSobra(["2026-10", "2026-11"], mesNovo(5, "Recebido", true))],
    ];
    const deu = new Set<string>();
    for (const [today, muda] of casos) for (const meta of [0.3, 0]) {
      await cliente({ meta, muda });
      const hoje = (await manda("quanto dá para gastar hoje?", { today })).reply;
      const v = Number(hoje.match(/Para hoje dá \*R\$ ([\d.]+,\d\d)\*/)?.[1].replace(/\./g, "").replace(",", ".") ?? 0);
      if (!v) {
        // a conta já tem destino até o salário cair: nem o jantar de 30
        assert.match(hoje, /Hoje o ideal é não gastar/, today);
        assert.equal(primeira(await manda("posso gastar 30 num jantar?", { today })), "*Cabe no mês, mas não na conta agora.*", today);
        continue;
      }
      deu.add(today);
      const dentro = Math.floor(v) - 1, fora = Math.ceil(v) + 1;
      assert.match(primeira(await manda(`posso gastar ${dentro} num jantar?`, { today })), /^\*Dá[.,]/, `${today}, ${dentro} de ${v}`);
      const passa = primeira(await manda(`posso gastar ${fora} num jantar?`, { today }));
      assert.doesNotMatch(passa, /^\*(?:Dá|Cabe no|Cabe:)/, `${today}, ${fora} de ${v}: ${passa}`);
      // tudo o que é livre, de uma vez: nunca "pode comprar à vista hoje"
      const livre = meta ? 1085 : 2285;
      assert.doesNotMatch(primeira(await manda(`posso comprar um tênis de ${livre}?`, { today })), /pode comprar à vista/, today);
    }
    assert.equal(deu.size, 5, "todo dia da lista teve um caso com dinheiro");
  });
  test("com o livre negativo, nada cabe: a data, igual para o tênis e o jantar, e a linha do que ela separou", async () => {
    // 1.085 - 1.300 = -215, e ainda há 985 dos 1.200 que ela guardaria
    const estourou = { muda: (d: D) => { d.bills.push(gasto(850, "2026-12-08", 1300)); } };
    for (const preco of [30, 120, 500]) for (const x of ["tênis", "jantar", "presente"]) {
      await cliente(estourou);
      const r = await manda(`posso comprar um ${x} de ${preco}?`);
      assert.equal(primeira(r), "*Espere até 5 de janeiro e pague à vista.*", `${x} de ${preco}`);
      assert.match(r.reply, /Hoje, só caberia tirando do que você separou para guardar\./, `${x} de ${preco}`);
    }
    await cliente(estourou);
    // parcelado também espera; o que passa de tudo o que ela separou não ganha a linha
    assert.match(primeira(await manda("posso comprar uma tv de 4000 em 10x?")), /^\*Espere até 5 de janeiro e parcele em 10x\.\*$/);
    assert.doesNotMatch((await manda("posso comprar um tênis de 1100?")).reply, /separou para guardar/);
  });
  test("\"guardar menos\" só quando muda: nunca R$ 1.200,00 em vez de R$ 1.200,00", async () => {
    // livre 1.085 no dia 30. Um jantar de 900 deixa 185 para os dias que faltam, sem tocar no que ela vai guardar
    for (const preco of [700, 850, 900, 985]) for (const x of ["tênis", "jantar"]) {
      await cliente({ muda: semSobra([]) });
      const r = await manda(`posso comprar um ${x} de ${preco}?`, { today: "2026-12-30" });
      assert.doesNotMatch(r.reply, /R\$ 1\.200,00\*? \((?:em vez de|e não) R\$ 1\.200,00|R\$ 1\.200,00 neste mês, e não R\$ 1\.200,00/, `${x} de ${preco}`);
    }
  });
  test("um palpite de dinheiro não piora a resposta", async () => {
    // salário por cair hoje, dia 20. Sem palpite: "em janeiro". Com 700 que ela acha que vêm, saía "espere até 20 de fevereiro"
    const comPalpite = (valor: number, dia: number, status: string) => cliente({ salario: 2800, status, muda: (d) => {
      d.incomes.forEach((i: D) => { i.dia = dia; });
      if (valor) d.fontes = [{ id: "f", nome: "Comissão", dias: [], de: valor, ate: valor, em: "2026-12-14T00:00:00Z", so: true, previsto: { mes: "2026-12", valor, dia: 22 } }];
    } });
    for (const valor of [0, 300, 700, 1100]) {
      await comPalpite(valor, 20, "Pendente");
      assert.equal(primeira(await manda("posso comprar um celular de 500?", { today: "2026-12-20" })), "*Agora aperta. O melhor é em janeiro, à vista.*", `palpite de ${valor}`);
      // o salário já caiu: hoje dá, guardando menos, com e sem o palpite
      await comPalpite(valor, 5, "Recebido");
      assert.equal(primeira(await manda("posso comprar um celular de 500?", { today: "2026-12-20" })), "*Cabe, se você guardar menos.*", `palpite de ${valor}`);
    }
  });
  test("o jantar que cabe no mês e passa do dia diz as duas coisas", async () => {
    await cliente({ salario: 2800 });
    assert.equal(primeira(await manda("posso comprar um tênis de 150?")), "*Cabe no livre do mês.*");
    const r = await manda("posso gastar 150 num jantar?");
    assert.equal(primeira(r), "*Hoje não cabe: ainda dá R$ 12,25.*");
    // (245 - 150) / 19
    assert.match(r.reply, /No mês cabe\. Se for, os próximos dias ficam em R\$ 5,00\./);
  });
});

describe("o recibo: o que anotou e o que ainda dá hoje", () => {
  test("gasto simples: duas linhas, sem o resto do mês", async () => {
    await cliente();
    const r = await manda("gastei 32 no almoço");
    // 54,25 - 32
    assert.equal(r.reply, "Anotado: *R$ 32,00* · Almoço (Alimentação)\n\nHoje ainda dá R$ 22,25.");
    assert.equal(r.whatsapp, "✅ *Gasto anotado*\n> *Almoço* · R$ 32,00\n> Alimentação · 12/12\n\nHoje ainda dá R$ 22,25.");
  });
  test("os cartões não mudam: a faixa da imagem e o cartão do app continuam com o livre do mês", async () => {
    const { partesDoCartao } = await import("../src/lib/reciboTexto");
    const { partesDaResposta } = await import("../src/lib/cartaoConversa");
    await cliente();
    const r = await manda("gastei 32 no almoço");
    assert.equal(r.reply.includes("Livre no mês"), false);
    const p = partesDoCartao(r.recibos, r.reply, r.faixa);
    assert.deepEqual([p.faixa?.rotulo, liso(p.faixa?.valor), p.resto, p.errou], ["Livre no mês", "R$ 1.053,00", "Hoje ainda dá R$ 22,25.", ""]);
    // a conta paga mexeu no que falta pagar: a legenda da imagem diz isso, em vez de repetir o cartão
    const luz = await manda("paguei a luz");
    assert.equal(partesDoCartao(luz.recibos, luz.reply, luz.faixa).resto, "A pagar R$ 1.535,00");
    await manda("uber 10", { source: "app" });
    const a = partesDaResposta((await doc()).conversa.at(-1));
    assert.deepEqual([a.recibos?.length, a.livre?.rotulo, liso(a.livre?.valor), liso(a.resto), typeof a.acao], [1, "Livre no mês", "R$ 1.043,00", "Hoje ainda dá R$ 12,25.", "number"]);
    await manda("paguei a internet", { source: "app" });
    const c = partesDaResposta((await doc()).conversa.at(-1));
    assert.deepEqual([liso(c.livre?.valor), c.resto], ["R$ 1.043,00", ""]);
  });
  test("passou do valor do dia: na primeira vez, o aviso à parte; depois, uma linha", async () => {
    await cliente();
    const r = await manda("mercado 90");
    assert.ok(r.ritmo, "o aviso do dia sai no cartão dele");
    assert.equal(r.reply, "Anotado: *R$ 90,00* · Mercado (Mercado)\n\nLivre no mês: *R$ 995,00*");
    // 90 + 8 - 54,25; (1.085 - 98) / 19
    assert.equal((await manda("padaria 8")).reply, "Anotado: *R$ 8,00* · Padaria (Alimentação)\n\nHoje passou R$ 43,75; amanhã dá R$ 51,95 por dia.");
  });
  test("a pagar e a receber só quando a anotação mexeu nisso, e sem linha de zero", async () => {
    await cliente({ status: "Pendente" });
    assert.equal((await manda("paguei a internet")).reply, "Paga: *Internet* · R$ 100,00\n\nLivre no mês: *R$ 1.085,00*\nA pagar R$ 1.615,00 · A receber R$ 4.000,00");
    assert.equal((await manda("recebi o salário")).reply, "Recebido de *Salário*: R$ 4.000,00, agora *recebido*\n\nLivre no mês: *R$ 1.085,00*\nA pagar R$ 1.615,00");
    assert.match((await manda("escola 200 dia 25 todo mês")).reply, /\nA pagar R\$ 1\.815,00$/);
    for (const t of ["gastei 12 na padaria", "guardei 50", "apaga o padaria"]) assert.doesNotMatch((await manda(t)).reply, /A pagar|A receber/, t);
  });
  test("na pergunta, nada muda: as contas em aberto e o que falta receber continuam", async () => {
    await cliente({ status: "Pendente" });
    assert.match((await manda("contas")).reply, /Contas em aberto[\s\S]*Total \*R\$ 1\.715,00\*/);
    assert.match((await manda("a receber")).reply, /A receber[\s\S]*Total \*R\$ 4\.000,00\*/);
  });
});

describe("Errou? Mande desfazer", () => {
  test("nas 10 primeiras anotações vai; na 11ª, não", async () => {
    await cliente({ jaUsa: 8 });
    assert.match((await manda("uber 5")).reply, ERROU, "a 9ª");
    assert.match((await manda("padaria 6")).reply, ERROU, "a 10ª");
    assert.doesNotMatch((await manda("farmácia 7")).reply, ERROU, "a 11ª");
  });
  test("quem já usava o app e começa agora no WhatsApp também ouve: só conta o que veio de lá", async () => {
    await cliente({ jaUsa: 30, muda: (d) => d.actions.forEach((x: D) => { x.source = "app"; }) });
    assert.match((await manda("uber 5")).reply, ERROU);
  });
  test("na dúvida, em mais de uma coisa e quando apagou, vai sempre", async () => {
    await cliente();
    assert.match((await manda("biribinha 9")).reply, /Biribinha \(Outros\)[\s\S]*Errou\? Mande \*desfazer\*\.$/, "não soube onde pôr");
    assert.doesNotMatch((await manda("biribinha 8")).reply, ERROU, "a segunda vez já é conhecida");
    assert.match((await manda("mercado 4\nuber 3\npadaria 2")).reply, ERROU, "três de uma vez");
    assert.match((await manda("apaga o gasto uber")).reply, /^Apaguei[\s\S]*Errou\?/, "apagou");
  });
  test("com dois cartões, a pergunta de qual foi é dúvida", async () => {
    await cliente({ muda: (d) => { d.settings.cartoes = [{ id: "c2", nome: "Inter", fechamento: 20, vencimento: 28, desde: "2026-10-01" }]; } });
    const r = await manda("uber 5 no cartão");
    assert.match(r.reply, /Foi em qual cartão\?[\s\S]*Errou\? Mande \*desfazer\*\.$/);
  });
  test("sem o aviso, o desfazer continua funcionando, e o \"não\" logo depois também", async () => {
    await cliente();
    assert.doesNotMatch((await manda("uber 5")).reply, ERROU);
    assert.match((await manda("desfazer")).reply, /^Desfeito: Anotado: R\$ 5,00 · Uber/);
    assert.equal((await doc()).bills.length, 0);
    // conta nova não tem cartão: era o aviso que dizia ao app do que era o "não"
    assert.doesNotMatch((await manda("escola 200 dia 25 todo mês")).reply, ERROU);
    assert.match((await manda("não")).reply, /^Desfaço o que acabei de anotar\?/);
  });
});

describe("a compra que cai na próxima fatura", () => {
  test("o recibo diz em qual entra, porque o valor de hoje não muda", async () => {
    await cliente();
    const r = await manda("gastei 200 no cartão no tênis");
    assert.equal(r.reply, "Anotado: *R$ 200,00* · Tênis (Compras) · no cartão\n\nEntra só na fatura de janeiro. Hoje ainda dá R$ 54,25.");
    assert.match(r.whatsapp, /\n\nEntra só na fatura de janeiro\. Hoje ainda dá R\$ 54,25\.$/);
    assert.match((await manda("fone 300 em 3x no cartão")).reply, /\n\nEntra só a partir da fatura de janeiro\. Hoje ainda dá R\$ 54,25\.$/);
    assert.match((await manda("uber 5 e mochila 100 no cartão")).reply, /\n\nOs R\$ 100,00 do cartão entram só na fatura de janeiro\. Hoje ainda dá R\$ 49,25\./);
  });
  test("a que ainda cai na fatura deste mês conta no de hoje, e não leva a linha", async () => {
    await cliente({ muda: (d) => { d.settings.cartao = { fechamento: 20, vencimento: 28, desde: "2026-10-01", nome: "Nubank" }; } });
    const r = await manda("gastei 20 no cartão no tênis");
    assert.doesNotMatch(r.reply, /fatura de /);
    assert.match(r.reply, /Hoje ainda dá R\$ 34,25\.$/);
  });
  test("com o mês sem folga hoje, a linha vai junto do livre do mês", async () => {
    await cliente({ muda: (d) => d.bills.push(gasto(900, "2026-12-03", 1200)) });
    assert.match((await manda("gastei 200 no cartão no tênis")).reply, /\n\nEntra só na fatura de janeiro\.\nLivre no mês: \*-R\$ 115,00\*$/);
  });
});

const acao = (o: D): D => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const vazio = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };

test("a frase de gente vem primeiro, e o recibo fica embaixo em duas linhas", async () => {
  await cliente();
  const r = await comClaude({ ...vazio, acoes: [acao({ valor: 42, descricao: "Almoço", data: HOJE, categoria: "Alimentação" })], resposta: "Almoçar fora de vez em quando faz bem." }, () => manda("hj almocei fora com a turma do trabalho, saiu 42"));
  assert.equal(r.reply, "Almoçar fora de vez em quando faz bem.\n\nAnotado: *R$ 42,00* · Almoço (Alimentação)\n\nHoje ainda dá R$ 12,25.");
});

describe("dois pedidos numa mensagem: uma resposta só", () => {
  const uber = acao({ valor: 25, descricao: "Uber", categoria: "Transporte", data: HOJE });
  const pede = (texto: string, resposta: D, o: D = {}) => comClaude({ ...vazio, acoes: [uber], ...resposta }, () => manda(texto, o));
  const vezes = (t: string, re: RegExp) => (t.match(re) ?? []).length;
  /** a resposta é uma mensagem só, na hora e no que fica guardado, com um fecho só */
  const umaSo = async (r: D) => {
    assert.equal((r.partes ?? [r]).length, 1);
    const c = (await doc()).conversa;
    assert.deepEqual([c.at(-2).de, c.at(-1).de, liso(c.at(-1).texto)], ["voce", "banqueiro", r.reply]);
    for (const t of [r.reply, r.whatsapp ?? r.reply]) assert.ok(vezes(t, /Hoje ainda dá|Hoje passou|Livre no mês/g) === 1 && vezes(t, /Errou\?/g) <= 1, t);
  };

  test("o empréstimo e o gasto: a fala antes, uma linha para cada, e o fecho embaixo", async () => {
    await cliente();
    const r = await pede("uber 25 e emprestei 50 pro Bruno", { comando: "emprestei 50 para o Bruno", resposta: "Que amigo bom." });
    await umaSo(r);
    assert.match(r.reply, /^Que amigo bom\.\n\nAnotado: \*R\$ 25,00\* · Uber \(Transporte\)\n\nAnotado: \*Bruno\* te deve \*R\$ 50,00\*[^\n]*\n\nHoje ainda dá R\$ 29,25\.\n\nErrou\? Mande \*desfazer\*\.$/);
    // no WhatsApp, o cartão do Uber e a linha do Bruno (ela sumia junto das linhas do recibo)
    assert.match(r.whatsapp, /^Que amigo bom\.\n\n✅ \*Gasto anotado\*\n> \*Uber\* · R\$ 25,00\n[^\n]*\n\nAnotado: \*Bruno\* te deve/);
    // e o desfazer volta os dois
    await manda("desfazer");
    const d = await doc();
    assert.deepEqual([d.bills.length, (d.emprestimos ?? []).length], [0, 0]);
    // no áudio, o que foi ouvido vem antes de tudo, uma vez
    const audio = await pede("uber 25 e emprestei 50 pro Bruno", { comando: "emprestei 50 para o Bruno", resposta: "Que amigo bom." }, { prefixo: "Ouvi: uber 25 e emprestei 50 pro Bruno" });
    await umaSo(audio);
    for (const t of [audio.reply, audio.whatsapp]) assert.match(t, /^Ouvi: uber 25 e emprestei 50 pro Bruno\n\nQue amigo bom\.\n\n(?:Anotado|✅)/);
    assert.equal(vezes(audio.reply, /Ouvi:|Que amigo bom/g), 2);
  });
  test("o segundo pedido muda a conta: o número do fim já conta com ele", async () => {
    await cliente();
    // guardar 300 no lugar de 1.200: de 1.085 para 1.965 livres, em 20 dias = 98,25; menos os 25 do Uber
    const r = await pede("uber 25 e quero guardar 300 por mês", { comando: "quero guardar 300 por mês" });
    await umaSo(r);
    assert.match(r.reply, /^Anotado: [^\n]*Uber[\s\S]*Mudei a sua meta[\s\S]*\n\nHoje ainda dá R\$ 73,25\./);
  });
  test("dois gastos, um deles a compra de que falavam: um cartão, uma soma, e o aviso do dia com a conta dos dois", async () => {
    for (const source of ["whatsapp", "app"]) {
      await cliente();
      await manda("posso comprar um tênis de 300?", { source });
      const r = await pede("comprei o tênis no pix e teve 25 de uber", { comando: "comprei no pix" }, { source });
      assert.equal((r.partes ?? [r]).length, 1, source);
      assert.deepEqual(r.recibos.map((x: D) => [x.conta, x.valor]), [["Tênis", 300], ["Uber", 25]]);
      assert.equal(liso(r.faixa.valor), "R$ 760,00");
      // 325 - 54,25
      assert.match(liso(source === "app" ? r.reply : r.ritmo.texto), /Hoje já saíram R\$ 325,00: R\$ 270,75 acima do valor do dia/);
      assert.equal(vezes(r.reply, /Hoje já saíram|Livre no mês/g), 1, r.reply);
      const m = (await doc()).conversa.filter((x: D) => x.recibos?.length);
      assert.deepEqual([m.length, m[0].recibos.length], [1, 2], "um cartão na conversa");
      // o Desfazer do cartão volta os dois
      const { mutate } = await import("../src/lib/store"), { desfazerDoCartao } = await import("../src/lib/desfazerCartao");
      await mutate((d) => desfazerDoCartao(d, m[0].cartoes.acao));
      assert.equal((await doc()).bills.length, 0);
    }
  });
  test("tudo em ações (a luz de amanhã, os 300 do João) já saía junto, e continua", async () => {
    await cliente();
    const luz = await pede("uber 25 e me lembra da luz amanhã", { acoes: [uber, acao({ tipo: "compromisso", descricao: "Pagar a luz", data: "2026-12-13" })], resposta: "Boa." });
    await umaSo(luz);
    assert.match(luz.reply, /^Boa\.\n\nAnotado: [^\n]*Uber[\s\S]*Pagar a luz[\s\S]*\n\nHoje ainda dá R\$ 29,25\./);
    await cliente();
    const joao = await pede("uber 25 e recebi 300 do João", { acoes: [uber, acao({ tipo: "recebimento", valor: 300, descricao: "João" })] });
    await umaSo(joao);
    assert.match(joao.reply, /Uber[\s\S]*João[\s\S]*Hoje ainda dá R\$ 39,75\./);
  });
  test("a pergunta junto do gasto continua numa mensagem à parte, sem outro fecho", async () => {
    await cliente();
    const r = await pede("teve 25 de uber, e quanto dá amanhã?", { comando: "quanto dá pra gastar amanhã?" });
    assert.equal(r.partes.length, 2);
    assert.equal(vezes(r.reply, /Hoje ainda dá/g), 1);
    assert.match(liso(r.partes[1].reply), /^Amanhã dá/);
  });
});

describe("o gasto previsto no cartão", () => {
  const livre = async () => {
    const { getComputed } = await import("../src/lib/repo");
    return (await getComputed(HOJE)).c.months.find((m) => m.key === "2026-12")!;
  };
  test("a mesma linha da próxima fatura, e dezembro não separa um dinheiro que só sai em janeiro", async () => {
    await cliente();
    const r = await manda("sexta vou gastar 200 no cartão com o tênis");
    assert.match(r.reply, /^Anotei como \*previsto\*: Tênis · R\$ 200,00 · sexta \(18\/12\) · no cartão\. Não conta como gasto de hoje, e no dia eu lembro\.\n[^\n]*\*paguei tênis\*[^\n]*\n\nEntra só na fatura de janeiro\.\nLivre no mês: \*R\$ 1\.085,00\*$/);
    const { faturasDoMes } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo");
    assert.equal(faturasDoMes(datasetOf(await doc()), "2027-01"), 200);
    // no dia, o aviso sai; a pagar em dezembro, não
    const { contasAbertasDoMes } = await import("../src/lib/contasAbertas");
    const m = await livre();
    assert.deepEqual(contasAbertasDoMes(m).filter((a) => a.previsto).map((a) => [a.nome, a.data, a.noCartao]), [["Tênis", "2026-12-18", true]]);
    assert.equal(m.aPagar, 1715);
    assert.equal(m.comprasCartao.length, 0, "ainda não é compra");
  });
  test("aconteceu: \"paguei tênis\" e \"gastei 210 no tênis\" viram a compra no cartão, uma vez só", async () => {
    for (const [t, valor] of [["paguei tênis", 200], ["gastei 210 no tênis", 210], ["gastei 210 no tênis no cartão", 210]] as const) {
      await cliente();
      await manda("sexta vou gastar 200 no cartão com o tênis");
      const r = await manda(t, { today: "2026-12-18" });
      assert.deepEqual((await doc()).bills.map((b: D) => [b.conta, b.valor, b.noCartao, b.pago, b.dia]), [["Tênis", valor, true, true, 18]], t);
      assert.match(r.reply, /Entra só na fatura de janeiro\./, t);
      assert.equal((await livre()).previstosNoCartao, undefined);
    }
  });
  test("pelo cérebro também, e junto de um gasto de hoje a linha diz quanto é do cartão", async () => {
    await cliente();
    const r = await comClaude({ ...vazio, acoes: [acao({ valor: 25, descricao: "Uber", categoria: "Transporte", data: HOJE }), acao({ tipo: "gasto_previsto", valor: 200, descricao: "Tênis", data: "2026-12-18", no_cartao: true })] }, () => manda("teve uber de 25, e na sexta vou pegar um tênis de 200 no cartão"));
    assert.match(r.reply, /\n\nOs R\$ 200,00 do cartão entram só na fatura de janeiro\. Hoje ainda dá R\$ 29,25\./);
  });
  test("na fatura que vence neste mês, e sem cartão, continua separado do livre de dezembro", async () => {
    await cliente({ muda: (d) => { d.settings.cartao = { fechamento: 20, vencimento: 28, desde: "2026-10-01", nome: "Nubank" }; } });
    const r = await manda("sexta vou gastar 200 no cartão com o tênis");
    assert.match(r.reply, /já separei do livre de dezembro[\s\S]*Livre no mês: \*R\$ 885,00\*/);
    assert.doesNotMatch(r.reply, /Entra só/);
    await cliente();
    assert.match((await manda("sexta vou gastar 200 no tênis")).reply, /já separei do livre de dezembro[\s\S]*Livre no mês: \*R\$ 885,00\*/);
    await cliente({ muda: (d) => { delete d.settings.cartao; } });
    assert.match((await manda("sexta vou gastar 200 no cartão com o tênis")).reply, /previsto\*: Tênis[\s\S]*já separei do livre de dezembro/);
  });
});

describe("o dia que já passou vira pergunta de gente", () => {
  const pagas = (d: D): string[] => d.recurring.filter((c: D) => d.recurringPaid.some((p: D) => p.recurringId === c.id && p.month === "2026-12" && p.pago)).map((c: D) => c.conta);
  /** Cadastra, ouve a pergunta e responde. */
  const responde = async (cadastro: string, t: string) => { await cliente(); await manda(cadastro); const r = await manda(t); return { r, d: await doc() }; };
  test("o dinheiro da Ana: a pergunta, o botão e o nome com maiúscula", async () => {
    await cliente();
    const r = await manda("ganho fixo ana 400 dia 10");
    assert.match(r.reply, /O dinheiro de Ana já caiu\? Era para vir no dia 10\./);
    assert.doesNotMatch(r.reply, /já passou|mande: \*recebi/);
    assert.deepEqual(r.botoes, [{ titulo: "Já caiu", texto: "recebi ana" }]);
  });
  test("\"já\", \"caiu\", \"caiu ontem\" e \"sim, 380\" dão baixa; \"ainda não\" deixa como está", async () => {
    const daAna = async () => (await doc()).incomes.find((i: D) => i.descricao === "Ana" && i.month === "2026-12");
    for (const [t, status] of [["já", "Recebido"], ["caiu", "Recebido"], ["Já caiu!", "Recebido"], ["caiu ontem", "Recebido"], ["sim, 380", "Parcial"], ["ainda não", "Pendente"], ["não caiu", "Pendente"]] as const) {
      await cliente();
      await manda("ganho fixo ana 400 dia 10");
      const r = await manda(t);
      assert.equal((await daAna()).status, status, `${t}: ${r.reply}`);
      if (status === "Pendente") assert.equal(r.reply, "Tudo bem. Quando cair, é só me contar.");
    }
  });
  test("a mensagem que é outra coisa não vira a resposta", async () => {
    await cliente();
    await manda("ganho fixo ana 400 dia 10");
    assert.match((await manda("uber 12")).reply, /^Anotado: \*R\$ 12,00\* · Uber/);
    assert.equal((await doc()).incomes.find((i: D) => i.descricao === "Ana").status, "Pendente");
  });
  test("a conta que já venceu: o mesmo jeito de perguntar", async () => {
    await cliente();
    const r = await manda("natação 80 dia 5 todo mês");
    assert.match(r.reply, /Você já pagou a natação\? Venceu no dia 5\./);
    assert.deepEqual(r.botoes, [{ titulo: "Já paguei", texto: "paguei natação" }]);
    assert.match((await manda("já")).reply, /^Paga: \*Natação\*/);
  });
  test("duas contas: o dia de cada uma, e \"paguei as duas\" dá baixa nas duas", async () => {
    await cliente();
    const r = await manda("natação 80 dia 8 e judô 90 dia 6 todo mês");
    assert.match(r.reply, /Você já pagou a natação \(dia 8\) e o judô \(dia 6\)\? Se foi só uma, mande o nome: \*paguei natação\*\./);
    assert.match((await manda("paguei as duas")).reply, /^Paga: \*Natação\* · R\$ 80,00\n+Paga: \*Judô\* · R\$ 90,00/);
  });
  test("o botão \"Já paguei todas\" paga todas: com quatro contas, com \"e\" no nome e com o seguro (que ouvia a privacidade)", async () => {
    for (const contas of [["Água", "Luz", "Gás", "Escola da Ana"], ["Água e esgoto", "Luz", "Luz do sítio"], ["Aluguel", "Netflix", "Seguro do carro"]]) for (const como of ["botão", "já", "depois de outra mensagem"]) {
      await cliente({ muda: (d) => { d.recurring = []; } });
      const r = await manda(contas.map((n, i) => `${n.toLowerCase()} ${80 + i * 10} dia ${5 + i} todo mês`).join("\n"));
      const b = r.botoes.find((x: D) => x.titulo === "Já paguei todas");
      if (como === "depois de outra mensagem") await manda("uber 12");
      const depois = await manda(como === "já" ? "já" : b.texto, { botao: como !== "já" });
      const d = await doc();
      assert.deepEqual(pagas(d).map((n: string) => n.toLowerCase()), contas.map((n) => n.toLowerCase()), `${como}: ${depois.reply}`);
      assert.equal((depois.reply.match(/^Paga: /gm) ?? []).length, contas.length, depois.reply);
    }
  });
  test("\"paguei netflix e seguro do carro\" escrito não é pergunta de privacidade, e a pergunta continua respondida", async () => {
    await cliente();
    assert.doesNotMatch((await manda("paguei netflix e seguro do carro")).reply, /Outra pessoa não vê/);
    assert.match((await manda("isso é seguro?")).reply, /Outra pessoa não vê/);
  });
  test("uma parte: baixa no mesmo item, com quanto falta, e nada novo por cima", async () => {
    for (const t of ["caiu metade", "metade", "sim, 200", "caiu só 200", "já caiu 200"]) {
      const { d, r } = await responde("ganho fixo ana 400 dia 10", t);
      assert.match(r.reply, /^Recebido de \*Ana\*: R\$ 200,00, \*parcial\* \(faltam R\$ 200,00\)/, t);
      assert.deepEqual(d.incomes.filter((i: D) => i.month === "2026-12").map((i: D) => [i.descricao, i.status]), [["Salário", "Recebido"], ["Ana", "Parcial"]], t);
    }
    const { livreDoMes } = await import("../src/lib/diaADia"), { getComputed } = await import("../src/lib/repo");
    const livre = async () => livreDoMes((await getComputed(HOJE)).c.overview.atual!).livre;
    for (const t of ["já paguei só 40", "paguei metade", "sim, 40", "paguei 40"]) {
      await cliente();
      await manda("natação 80 dia 8 todo mês");
      const antes = await livre(), r = await manda(t);
      assert.match(r.reply, /^Pago: \*R\$ 40,00\* de \*Natação\*\. Faltam \*R\$ 40,00\* \(de R\$ 80,00\)\./, t);
      assert.equal(await livre(), antes, "o livre já contava a natação inteira");
      assert.equal(pagas(await doc()).includes("Natação"), false, "o resto continua em aberto");
      assert.match((await manda("paguei natação")).reply, /^Paga: \*Natação\* · R\$ 40,00/);
      assert.equal(await livre(), antes);
    }
    // e o desfazer volta a conta inteira
    await responde("natação 80 dia 8 todo mês", "paguei metade");
    await manda("desfazer");
    const d = await doc(), n = d.recurring.find((x: D) => x.conta === "Natação");
    assert.deepEqual([n.valoresMes, d.bills.length], [undefined, 0]);
  });
  test("um número solto longe do valor não paga nada sozinho: o app pergunta; o parecido é a resposta", async () => {
    for (const [cadastro, t] of [["natação 80 dia 8 todo mês", "40"], ["natação 80 dia 8 todo mês", "25"], ["ganho fixo ana 400 dia 10", "200"]]) {
      const { d, r } = await responde(cadastro, t);
      assert.match(r.reply, /saíram do seu bolso ou entraram para você\?/, t);
      assert.deepEqual([d.bills.length, pagas(d).includes("Natação"), d.incomes.filter((i: D) => i.month === "2026-12" && i.status !== "Pendente").length], [0, false, 1], t);
    }
    assert.deepEqual(pagas((await responde("natação 80 dia 8 todo mês", "85")).d), ["Natação"]);
  });
  test("sem dizer quanto ou de qual, pergunta; a resposta seguinte entra no item certo", async () => {
    const um = await responde("natação 80 dia 8 todo mês", "paguei só uma parte");
    assert.equal(um.r.reply, "Quanto você já pagou? Pode mandar só o valor.");
    assert.match((await manda("30")).reply, /^Pago: \*R\$ 30,00\* de \*Natação\*\. Faltam \*R\$ 50,00\*/);
    const dois = await responde("natação 80 dia 8 e judô 90 dia 6 todo mês", "paguei só 40");
    assert.equal(dois.r.reply, "De qual: Natação ou Judô? Mande o nome e o valor, por exemplo: *natação 40*.");
    assert.equal(dois.d.bills.length, 0);
    assert.match((await manda("judô 40")).reply, /^Pago: \*R\$ 40,00\* de \*Judô\*\. Faltam \*R\$ 50,00\*/);
  });
  test("\"já caiu na conta\", \"só a ana\", \"só a natação\" e \"já, e gastei 20 no mercado\"", async () => {
    const ganhos = (d: D) => d.incomes.filter((i: D) => i.month === "2026-12" && i.descricao !== "Salário").map((i: D) => [i.descricao, i.status]);
    for (const t of ["já caiu na conta", "tá na conta", "caiu na conta ontem", "caiu dia 30"]) assert.deepEqual(ganhos((await responde("ganho fixo ana 400 dia 10", t)).d), [["Ana", "Recebido"]], t);
    const DOIS = "ganho fixo ana 400 dia 10\nganho fixo luca 300 dia 8";
    for (const t of ["só a ana", "a ana já", "ana", "só o da ana"]) assert.deepEqual(ganhos((await responde(DOIS, t)).d), [["Ana", "Recebido"], ["Luca", "Pendente"]], t);
    for (const t of ["os dois", "tudo"]) assert.deepEqual(ganhos((await responde(DOIS, t)).d), [["Ana", "Recebido"], ["Luca", "Recebido"]], t);
    // "Algum destes já caiu?" e só "já": não dá para saber qual
    const qual = await responde(DOIS, "já");
    assert.equal(qual.r.reply, "Qual: Ana ou Luca? Se foi tudo, mande *tudo*.");
    assert.deepEqual(ganhos(qual.d), [["Ana", "Pendente"], ["Luca", "Pendente"]]);
    await manda("luca");
    assert.deepEqual(ganhos(await doc()), [["Ana", "Pendente"], ["Luca", "Recebido"]]);
    for (const t of ["só a natação", "natação", "a natação já"]) assert.deepEqual(pagas((await responde("natação 80 dia 8 e judô 90 dia 6 todo mês", t)).d), ["Natação"], t);
    for (const [cad, foi] of [["ganho fixo ana 400 dia 10", (d: D) => ganhos(d)[0][1] === "Recebido"], ["natação 80 dia 8 todo mês", (d: D) => pagas(d).includes("Natação")]] as const) {
      const { d, r } = await responde(cad, "já, e gastei 20 no mercado");
      assert.ok(foi(d), r.reply);
      assert.deepEqual(d.bills.map((b: D) => [b.conta, b.valor]), [["Mercado", 20]], r.reply);
    }
  });
  test("o artigo certo: as contas da casa, os remédios, a creche; e o nome de uma pessoa vai com \"de\"", async () => {
    const pergunta = async (t: string) => { await cliente(); return (await manda(t)).reply; };
    assert.match(await pergunta("contas da casa 80 dia 5 todo mês"), /Você já pagou as contas da casa\?/);
    assert.match(await pergunta("remédios 80 dia 5 todo mês"), /Você já pagou os remédios\?/);
    assert.match(await pergunta("creche 80 dia 5 todo mês"), /Você já pagou a creche\?/);
    assert.match(await pergunta("gás 80 dia 5 todo mês"), /Você já pagou o gás\?/);
    for (const n of ["Luca", "Joshua", "Bruno"]) assert.match(await pergunta(`ganho fixo ${n.toLowerCase()} 400 dia 10`), new RegExp(`O dinheiro de ${n} já caiu\\?`));
    const { deQuem } = await import("../src/lib/coordenador");
    assert.deepEqual(["Pai", "Mãe", "Comissão", "Aluguel", "Freela", "Vendas"].map(deQuem), ["do Pai", "da Mãe", "da Comissão", "do Aluguel", "do Freela", "das Vendas"]);
  });
  test("o dia que ainda vem não pergunta nada", async () => {
    await cliente();
    const r = await manda("ganho fixo ana 400 dia 20");
    assert.doesNotMatch(r.reply, /já caiu|Era para vir/);
    assert.equal(r.botoes, undefined);
  });
});
