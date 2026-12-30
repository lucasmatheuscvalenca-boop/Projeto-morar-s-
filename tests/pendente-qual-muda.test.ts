// "Qual muda para dia 10 de janeiro: Luz de dezembro ou Internet de dezembro?" (o Juiz, 30/12): "a luz" marcava a luz como PAGA, e "os
// dois", depois de "só recebo dia 10", somava dinheiro que não caiu. A resposta muda a data. E "já paguei todas e a comissão caiu" (o CEO,
// 30/12) marcava só a comissão e esquecia as contas. A pessoa é a de pendente-base.ts: a luz (200, dia 10) e a internet (100, dia 20) de
// dezembro sem resposta, e a comissão (800, dia 22).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, mandou, pessoa, type Doc, type Pessoa } from "./pendente-base";

const uma = async (hoje: string, hora: number) => (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje, hora, agora: new Date() });
/** só contas; contas e a comissão; só recebimentos (a aula de 300 e a comissão) */
const TIPOS = {
  contas: base({ nunca: true, semComissao: true }),
  misto: base({ nunca: true }),
  recebe: base({ tudo: true, mexe: (d) => { d.incomes.find((i) => i.descricao === "Comissão")!.status = "Pendente"; d.incomes.push(ganho(10, "2026-12", "Aula", 300, 20, "Pendente")); } }),
};
type Canal = "whatsapp" | "app";
/** com o Claude, ele só diria "Combinado.": o que muda é o app que faz, na hora */
const COM = { resposta: "Combinado." };
/** 1/1, com a pergunta da virada no ar. `d.diz` fala no canal do teste */
const naVirada = (tipo: keyof typeof TIPOS, fn: (diz: (t: string) => Promise<string>, f: Pessoa) => Promise<void>, canais: Canal[] = ["whatsapp", "app"], leitores: (typeof COM | null)[] = [null, COM]) =>
  Promise.all([]).then(async () => { for (const canal of canais) for (const claude of leitores) await pessoa(TIPOS[tipo], "2026-12-28", async (f) => {
    await f.dia("2027-01-01", 13); assert.ok(await uma("2027-01-01", 13)); await f.dia("2027-01-01", 15);
    await fn((t) => f.diz(t, claude, canal), f);
  }); });
const NOMES: Record<number, string> = { 11: "luz", 12: "internet" };
/** o que ficou: as pagas de dezembro, os dias novos, os recebimentos e se há pergunta no ar */
const ficou = (d: Doc) => ({
  pagas: d.recurringPaid.filter((p) => p.pago && p.month === "2026-12").map((p) => NOMES[p.recurringId]).sort(),
  dias: Object.fromEntries(Object.entries(d.aindaDevo ?? {}).filter(([k]) => k.startsWith("rec:")).map(([k, v]) => [NOMES[Number(k.split(":")[1])], v])),
  caiu: d.incomes.filter((i) => ["Comissão", "Aula"].includes(i.descricao) && i.status === "Recebido").map((i) => i.descricao).sort(),
  em: Object.fromEntries(d.incomes.filter((i) => ["Comissão", "Aula"].includes(i.descricao) && i.status !== "Recebido").map((i) => [i.descricao, `${i.month}-${i.dia}`])),
});
type Ficou = ReturnType<typeof ficou>;
const NADA: Record<keyof typeof TIPOS, Ficou> = {
  contas: { pagas: [], dias: {}, caiu: [], em: {} },
  misto: { pagas: [], dias: {}, caiu: [], em: { "Comissão": "2026-12-22" } },
  recebe: { pagas: ["internet", "luz"], dias: {}, caiu: [], em: { "Comissão": "2026-12-22", Aula: "2026-12-20" } },
};
const DEZ = "2027-01-10", QUAL = /^Qual muda para dia 10 de janeiro: .* ou .*\? Ainda não mudei nada\.$/;
/** pergunta, responde, confere, e um "desfazer" volta tudo */
const muda = (tipo: keyof typeof TIPOS, abre: string, falas: string[], fica: Partial<Ficou>, diz: RegExp[], canais?: Canal[], leitores?: (typeof COM | null)[]) => it(`${tipo}, "${abre}" e ${falas.map((x) => `"${x}"`).join(", ")}`, async () => {
  for (const fala of falas) await naVirada(tipo, async (d, f) => {
    assert.match(await d(abre), QUAL); assert.deepEqual(ficou(await f.ler()), NADA[tipo]);
    const r = await d(fala); assert.doesNotMatch(r, /^(?:Paga|Recebido)/m, r); for (const x of diz) assert.match(r, x, `${fala}: ${r}`);
    assert.deepEqual(ficou(await f.ler()), { ...NADA[tipo], ...fica }, `${fala}: ${r}`); assert.equal((await f.ler()).esperando, undefined, fala);
    assert.match(await d("desfazer"), /^Desfeito/); assert.deepEqual(ficou(await f.ler()), NADA[tipo], `desfazer de "${fala}"`);
  }, canais, leitores);
});

describe("\"Qual muda para dia 10?\": a resposta muda a data, e nunca dá baixa", () => {
  const LUZ = [/Luz de dezembro fica para 10\/01/], NET = [/Internet de dezembro fica para 10\/01/];
  muda("contas", "vou pagar dia 10", ["a luz"], { dias: { luz: DEZ } }, LUZ);
  muda("contas", "vou pagar dia 10", ["luz", "a luz de dezembro", "Só a luz.", "a primeira", "1", "todas menos a internet", "a luz, por favor"], { dias: { luz: DEZ } }, LUZ, ["whatsapp"], [null]);
  muda("contas", "vou pagar dia 10", ["só a internet", "a segunda", "2", "tudo menos a luz"], { dias: { internet: DEZ } }, NET, ["app"], [null]);
  muda("contas", "vou pagar dia 10", ["as duas"], { dias: { luz: DEZ, internet: DEZ } }, [...LUZ, ...NET]);
  muda("contas", "vou pagar dia 10", ["todas", "tudo", "os dois", "a luz e a internet", "as duas dia 10"], { dias: { luz: DEZ, internet: DEZ } }, [...LUZ, ...NET], ["whatsapp"], [null]);
  muda("contas", "vou pagar dia 10", ["a luz, mas dia 12", "a luz dia 12", "a luz eu pago dia 12"], { dias: { luz: "2027-01-12" } }, [/Luz de dezembro fica para 12\/01/], ["whatsapp"], [null]);
  muda("recebe", "só recebo dia 10", ["os dois"], { em: { "Comissão": "2027-01-10", Aula: "2027-01-10" } }, [/Passei para 10 de janeiro:/, /Comissão: R\$ 800,00/, /Aula: R\$ 300,00/]);
  muda("recebe", "só recebo dia 10", ["a comissão", "só a comissão de dezembro", "a segunda"], { em: { "Comissão": "2027-01-10", Aula: "2026-12-20" } }, [/Passei para 10 de janeiro:/, /Comissão: R\$ 800,00/], ["whatsapp"], [null]);
  muda("misto", "dia 10", ["tudo"], { dias: { luz: DEZ, internet: DEZ }, em: { "Comissão": "2027-01-10" } }, [...LUZ, ...NET, /Passei para 10 de janeiro:\n• Comissão/]);
  muda("misto", "dia 10", ["todas", "a comissão, a luz e a internet"], { dias: { luz: DEZ, internet: DEZ }, em: { "Comissão": "2027-01-10" } }, [...LUZ, ...NET, /Comissão: R\$ 800,00/], ["app"], [null]);
  muda("misto", "dia 10", ["a luz e a comissão"], { dias: { luz: DEZ }, em: { "Comissão": "2027-01-10" } }, [...LUZ, /Comissão: R\$ 800,00/], ["whatsapp"], [null]);

  it("o botão da pergunta faz o mesmo que o nome, na hora e no dia seguinte, com a pergunta já vencida", async () => {
    const botoes = async (f: Pessoa) => (await f.ler()).conversa.filter((m) => m.de === "banqueiro").at(-1)?.cartoes?.botoes ?? [];
    for (const outroDia of [false, true]) {
      await naVirada("misto", async (diz, f) => {
        await diz("dia 10"); const b = await botoes(f); assert.deepEqual(b.map((x) => x.titulo), ["Luz de dezembro", "Internet de dezembro", "Comissão de dezembro"]);
        if (outroDia) await f.dia("2027-01-02", 20);
        const r = await diz(b[2].texto); assert.deepEqual(ficou(await f.ler()), { ...NADA.misto, em: { "Comissão": DEZ } }, `${b[2].texto}: ${r}`);
        const q = await diz(b[0].texto); assert.deepEqual(ficou(await f.ler()), { ...NADA.misto, dias: { luz: DEZ }, em: { "Comissão": DEZ } }, `${b[0].texto}: ${q}`);
      }, ["app"]);
    }
  });
  it("um \"sim\" não diz qual: pergunta de novo, curto, sem mudar nada, e a resposta seguinte ainda vale", async () => {
    for (const fala of ["sim", "pode", "ok"]) await naVirada("contas", async (diz, f) => {
      await diz("vou pagar dia 10"); assert.equal(await diz(fala), "Qual delas: Luz de dezembro ou Internet de dezembro? Se for tudo, mande tudo."); assert.deepEqual(ficou(await f.ler()), NADA.contas);
      await diz("a internet"); assert.deepEqual(ficou(await f.ler()), { ...NADA.contas, dias: { internet: DEZ } });
    }, fala === "sim" ? undefined : ["whatsapp"], fala === "sim" ? undefined : [null]);
    await naVirada("recebe", async (diz, f) => { await diz("só recebo dia 10"); await diz("sim"); assert.deepEqual(ficou(await f.ler()), NADA.recebe); });
  });
  it("\"não\", \"deixa\" e \"nenhuma\": não muda nada, e a pergunta fecha", async () => {
    for (const fala of ["não", "deixa", "nenhuma", "deixa pra lá", "não, nenhuma das duas"]) await naVirada("contas", async (diz, f) => {
      await diz("vou pagar dia 10"); assert.equal(await diz(fala), "Certo, não mudei nada.", fala); assert.deepEqual(ficou(await f.ler()), NADA.contas); assert.equal((await f.ler()).esperando, undefined);
    }, fala === "não" ? undefined : ["whatsapp"], fala === "não" ? undefined : [null]);
  });
  it("\"já paguei a luz\" e \"a comissão caiu\": ela disse que aconteceu, e aí dá baixa, só nessa", async () => {
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); assert.match(await diz("já paguei a luz"), /^Paga: Luz de dezembro/); assert.deepEqual(ficou(await f.ler()), { ...NADA.contas, pagas: ["luz"] }); });
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); await diz("já paguei as duas"); assert.deepEqual(ficou(await f.ler()), { ...NADA.contas, pagas: ["internet", "luz"] }); }, ["whatsapp"], [null]);
    await naVirada("recebe", async (diz, f) => { await diz("só recebo dia 10"); assert.match(await diz("a comissão caiu"), /^Recebido de Comissão/); assert.deepEqual(ficou(await f.ler()).caiu, ["Comissão"]); });
    // a pergunta era das contas, e a comissão continua podendo cair
    await naVirada("misto", async (diz, f) => { await diz("vou pagar dia 10"); await diz("a comissão caiu"); assert.deepEqual([ficou(await f.ler()).caiu, ficou(await f.ler()).pagas], [["Comissão"], []]); }, ["whatsapp"], [null]);
    // só o verbo não diz qual, e as duas coisas na mesma frase o app não adivinha
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); assert.match(await diz("já paguei"), /^Qual: Luz de dezembro ou Internet de dezembro\?/); assert.deepEqual(ficou(await f.ler()), NADA.contas); }, ["whatsapp"], [null]);
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); assert.match(await diz("a luz, já paguei a internet"), QUAL); assert.deepEqual(ficou(await f.ler()), NADA.contas); }, ["whatsapp"], [null]);
  });
  it("o que ela negou não muda: \"a comissão não, só a luz\" lia o \"não\" como \"no\", e mudava as duas (o revisor, 30/12)", async () => {
    for (const [tipo, abre, falas] of [
      ["misto", "dia 10", ["a comissão não, só a luz", "a comissão não", "a luz não, só a internet"]],
      ["contas", "vou pagar dia 10", ["a luz não, só a internet", "a luz sim, a internet não", "a internet, a luz não", "a luz não", "todas não"]],
      ["recebe", "só recebo dia 10", ["a comissão não, só a aula", "a aula não"]],
    ] as [keyof typeof TIPOS, string, string[]][]) for (const fala of falas) await naVirada(tipo, async (diz, f) => {
      await diz(abre); const r = await diz(fala); assert.deepEqual(ficou(await f.ler()), NADA[tipo], `${fala}: ${r}`); assert.doesNotMatch(r, /fica para|Passei para|^Paga|^Recebido/m, r);
    }, ["whatsapp"]);
    // e o nome que ela diz depois resolve
    await naVirada("misto", async (diz, f) => { await diz("dia 10"); await diz("a comissão não, só a luz"); await diz("a luz"); assert.deepEqual(ficou(await f.ler()), { ...NADA.misto, dias: { luz: DEZ } }); }, ["whatsapp"], [null]);
  });
  it("\"tudo pago\" é que já aconteceu: não muda a data de nada", async () => {
    for (const fala of ["tudo pago", "já tá tudo pago", "as duas pagas"]) await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); await diz(fala); assert.deepEqual(ficou(await f.ler()).dias, {}, fala); }, ["whatsapp"], [null]);
    await naVirada("misto", async (diz, f) => { await diz("dia 10"); await diz("tudo pago"); const x = ficou(await f.ler()); assert.deepEqual([x.dias, x.caiu, x.em], [{}, [], NADA.misto.em]); }, ["whatsapp"], [null]);
  });
  it("outro dia pergunta de novo, com o dia novo; outro assunto segue o caminho dele", async () => {
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); assert.match(await diz("dia 12"), /^Qual muda para dia 12 de janeiro:/); await diz("a luz"); assert.deepEqual(ficou(await f.ler()).dias, { luz: "2027-01-12" }); }, ["app"], [null]);
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); assert.match(await diz("mercado 45"), /^Anotado: R\$ 45,00/); assert.deepEqual(ficou(await f.ler()), NADA.contas); });
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); assert.match(await diz("quanto posso gastar hoje?"), /Para hoje dá|não gastar/); assert.deepEqual(ficou(await f.ler()), NADA.contas); }, ["whatsapp"], [null]);
    // a resposta e um gasto junto: os dois
    await naVirada("contas", async (diz, f) => { await diz("vou pagar dia 10"); assert.match(await diz("a luz, e gastei 20 no mercado"), /Anotado: R\$ 20,00/); assert.deepEqual(ficou(await f.ler()).dias, { luz: DEZ }); }, ["whatsapp"], [null]);
  });
  it("num dia comum (28/12), com as contas que ela acabou de contar", async () => {
    for (const canal of ["whatsapp", "app"] as const) for (const claude of [null, COM]) await pessoa(base({ tudo: true }), "2026-12-28", async (f) => {
      const diz = (t: string) => f.diz(t, claude, canal), pagas = async () => { const d = await f.ler(); return d.recurringPaid.filter((p) => p.recurringId > 12).length; };
      await f.diz("natação 80 todo dia 26 e judô 60 todo dia 27", null, canal); assert.match(await diz("vou pagar dia 30"), /^Qual muda para dia 30 de dezembro: Natação ou Judô\?/);
      assert.match(await diz("judô"), /Judô de dezembro fica para 30\/12/); assert.equal(await pagas(), 0); assert.deepEqual(Object.values((await f.ler()).aindaDevo ?? {}), ["2026-12-30"]);
      await diz("desfazer"); assert.deepEqual((await f.ler()).aindaDevo ?? {}, {});
    });
  });
  it("a pergunta guarda o dia, e quem lê fica sabendo que o nome sozinho muda a data", async () => {
    await naVirada("contas", async (diz, f) => {
      // (a do mês que virou é "o que já aconteceu?", como sempre)
      assert.equal((await f.ler()).esperando!.muda, undefined); await diz("vou pagar dia 10"); assert.deepEqual((await f.ler()).esperando!.muda, { mes: "2027-01", dia: 10 });
      assert.equal(await diz("aquela que vence primeiro"), "Combinado."); assert.match(mandou.texto, /Qual destas muda para dia 10 de janeiro, e ainda não mudou: luz de dezembro; internet de dezembro\./); assert.doesNotMatch(mandou.texto, /O que já aconteceu disto/);
    }, ["whatsapp"], [COM]);
  });
});

describe("\"Como ficou?\": só o nome, ou só \"sim\", não diz se caiu", () => {
  it("quem lê é o Claude; sem ele, o app pergunta, e a resposta seguinte resolve", async () => {
    for (const [tipo, fala, pergunta, depois, fica] of [
      ["misto", "a comissão", "Comissão de dezembro: já caiu? Mande sim, ou o dia: a comissão só cai dia 10.", "sim", { caiu: ["Comissão"], em: {} }],
      ["misto", "a comissão", "Comissão de dezembro: já caiu? Mande sim, ou o dia: a comissão só cai dia 10.", "a comissão só cai dia 10", { em: { "Comissão": "2027-01-10" } }],
      ["misto", "a comissão", "Comissão de dezembro: já caiu? Mande sim, ou o dia: a comissão só cai dia 10.", "ainda não", {}],
      ["contas", "luz", "Luz de dezembro: já pagou? Mande sim, ou o dia: vou pagar a luz dia 10.", "sim", { pagas: ["luz"] }],
      ["contas", "a luz e a internet", "Luz de dezembro e Internet de dezembro: já pagou? Mande tudo, ou o dia: vou pagar a luz dia 10.", "tudo", { pagas: ["internet", "luz"] }],
      ["contas", "sim", "Luz de dezembro e Internet de dezembro: já pagou? Mande tudo, ou o dia: vou pagar a luz dia 10.", "vou pagar a luz dia 10", { dias: { luz: DEZ } }],
      ["misto", "sim", "Luz de dezembro, Internet de dezembro e Comissão de dezembro: já aconteceu? Mande tudo, ou o dia: vou pagar a luz dia 10.", "a comissão caiu", { caiu: ["Comissão"], em: {} }],
      ["recebe", "a aula e a comissão", "Aula de dezembro e Comissão de dezembro: já caíram? Mande tudo, ou o dia: a aula só cai dia 10.", "tudo", { caiu: ["Aula", "Comissão"], em: {} }],
    ] as [keyof typeof TIPOS, string, string, string, Partial<Ficou>][]) {
      await naVirada(tipo, async (diz, f) => { assert.equal(await diz(fala), pergunta); assert.deepEqual(ficou(await f.ler()), NADA[tipo]); const r = await diz(depois); assert.deepEqual(ficou(await f.ler()), { ...NADA[tipo], ...fica }, `${fala}, ${depois}: ${r}`); }, ["whatsapp"], [null]);
      await naVirada(tipo, async (diz, f) => { assert.equal(await diz(fala), "Combinado."); assert.match(mandou.texto, /Como ficou cada uma destas, se já aconteceu ou mudou de dia: /); assert.deepEqual(ficou(await f.ler()), NADA[tipo]); }, ["app"], [COM]);
    }
  });
});

describe("com a pergunta da virada no ar, o nome com um dia que ainda vem é a data, e não a baixa", () => {
  const caso = (tipo: keyof typeof TIPOS, falas: string[], fica: Partial<Ficou>, leitores: (typeof COM | null)[] = [null, COM]) => it(`${tipo}: ${falas.join(", ")}`, async () => {
    for (const fala of falas) await naVirada(tipo, async (diz, f) => { const r = await diz(fala); assert.deepEqual(ficou(await f.ler()), { ...NADA[tipo], ...fica }, `${fala}: ${r}`); }, ["whatsapp"], leitores);
  });
  caso("misto", ["a comissão só dia 10"], { em: { "Comissão": "2027-01-10" } });
  caso("misto", ["a internet só dia 10"], { dias: { internet: DEZ } });
  caso("contas", ["as duas só dia 10"], { dias: { luz: DEZ, internet: DEZ } });
  caso("contas", ["a luz dia 10"], { dias: { luz: DEZ } }, [null]);
  // sem certeza, quem lê primeiro é o Claude
  caso("contas", ["a luz dia 10"], {}, [COM]);
  // o que já foi continua sendo o dia em que foi
  caso("contas", ["a luz dia 30", "a luz foi dia 10", "paguei a luz dia 10"], { pagas: ["luz"] });
});

describe("\"já paguei todas e a comissão caiu\": cada coisa com o que ela disse, numa resposta só", () => {
  const caso = (tipo: keyof typeof TIPOS, falas: string[], fica: Partial<Ficou>, diz: RegExp[] = [], leitores: (typeof COM | null)[] = [null]) => it(`${tipo}: ${falas.join(" | ")}`, async () => {
    for (const fala of falas) await naVirada(tipo, async (d, f) => {
      const r = await d(fala); for (const x of diz) assert.match(r, x, `${fala}: ${r}`); assert.deepEqual({ ...ficou(await f.ler()), dias: {} }, { ...NADA[tipo], ...fica }, `${fala}: ${r}`);
      await d("desfazer"); assert.deepEqual(ficou(await f.ler()), NADA[tipo], `desfazer de "${fala}"`);
    }, leitores.length > 1 ? undefined : ["whatsapp"], leitores);
  });
  const TUDO: Partial<Ficou> = { pagas: ["internet", "luz"], caiu: ["Comissão"], em: {} }, DISSE = [/Paga: Luz de dezembro/, /Paga: Internet de dezembro/, /Recebido de Comissão/];
  caso("misto", ["já paguei todas e a comissão caiu", "já paguei tudo e a comissão caiu", "a comissão caiu e já paguei todas"], TUDO, DISSE, [null, COM]);
  caso("misto", ["paguei as duas e a comissão caiu também", "paguei todas as contas e a comissão caiu", "já paguei todas ontem e a comissão caiu hoje", "paguei a luz e a internet e a comissão caiu", "sim, paguei e recebi", "já paguei e já recebi tudo"], TUDO, DISSE);
  const SO_CONTAS: Partial<Ficou> = { pagas: ["internet", "luz"] }, NAO_CAIU = [/Paga: Luz de dezembro/, /Paga: Internet de dezembro/, /Quando a comissão cair, é só me contar\./];
  caso("misto", ["já paguei todas, só a comissão que não caiu"], SO_CONTAS, NAO_CAIU, [null, COM]);
  caso("misto", ["já paguei todas, a comissão ainda não caiu", "paguei a luz e a internet, a comissão não", "a comissão não caiu, mas paguei todas", "já paguei a luz de dezembro e a internet de dezembro, a comissão ainda não caiu"], SO_CONTAS, NAO_CAIU);
  caso("misto", ["já paguei todas menos a luz"], { pagas: ["internet"] }, [/Paga: Internet de dezembro/, /Luz de dezembro segue em aberto/]);
  caso("misto", ["paguei a luz, a internet ainda não, e a comissão caiu", "paguei a luz e a comissão caiu, a internet não"], { pagas: ["luz"], caiu: ["Comissão"], em: {} }, [/Internet de dezembro segue em aberto/]);
  caso("misto", ["paguei a luz e recebi"], { pagas: ["luz"], caiu: ["Comissão"], em: {} });
  caso("contas", ["todas menos a luz", "tudo menos a luz", "paguei a internet, a luz não"], { pagas: ["internet"] }, [/Paga: Internet de dezembro/, /Luz de dezembro segue em aberto/], [null, COM]);
  caso("recebe", ["a aula caiu, a comissão não"], { caiu: ["Aula"], em: { "Comissão": "2026-12-22" } }, [/Recebido de Aula/, /Quando a comissão cair/]);

  it("sem certeza, quem lê é o Claude; sem ele, o app pergunta, e nunca marca metade", async () => {
    for (const fala of ["paguei a luz e a internet e a comissão não", "as duas", "todas", "todas menos a luz", "já paguei todas e a comissão caiu 500"]) {
      await naVirada("misto", async (diz, f) => { assert.equal(await diz(fala), "Qual: Luz de dezembro, Internet de dezembro ou Comissão de dezembro? Se foi tudo, mande tudo.", fala); assert.deepEqual(ficou(await f.ler()), NADA.misto); }, ["whatsapp"], [null]);
      await naVirada("misto", async (diz, f) => { assert.equal(await diz(fala), "Combinado.", fala); assert.deepEqual(ficou(await f.ler()), NADA.misto); }, ["whatsapp"], [COM]);
    }
  });
});

describe("conta e recebimento com o mesmo nome, na virada", () => {
  // "Aluguel" que ela paga (1.200) e "Aluguel" que ela recebe (800): "o aluguel caiu", a frase que a mensagem ensina, marcava a conta
  const dois = (nome: string) => base({ tudo: true, mexe: (d) => { d.recurring.push(conta(21, "Aluguel", 1200, 15)); d.incomes.push(ganho(10, "2026-12", nome, 800, 20, "Pendente")); } });
  const caso = async (nome: string, falas: string[], pagou: boolean, caiu: boolean) => { for (const fala of falas) await pessoa(dois(nome), "2026-12-28", async (f) => {
    await f.dia("2027-01-01", 13); const m = await uma("2027-01-01", 13); assert.match(m?.texto ?? "", /A pagar: \*aluguel\*[^]*A receber: \*aluguel/); await f.dia("2027-01-01", 15);
    const r = await f.diz(fala, null, "whatsapp"), d = await f.ler();
    assert.deepEqual([d.recurringPaid.some((p) => p.recurringId === 21 && p.month === "2026-12" && p.pago), d.incomes.find((i) => i.id === 10)!.status === "Recebido"], [pagou, caiu], `${nome}, ${fala}: ${r}`);
  }); };
  it("o que caiu é o que ela recebe", async () => { await caso("Aluguel", ["o aluguel caiu", "recebi o aluguel"], false, true); await caso("Aluguel do João", ["o aluguel caiu", "recebi o aluguel do joão"], false, true); });
  it("e o que ela pagou é a conta", async () => { await caso("Aluguel", ["já paguei o aluguel", "paguei o aluguel de dezembro"], true, false); await caso("Aluguel do João", ["já paguei o aluguel"], true, false); });
});

describe("uma já foi, e a outra ainda vem, na mesma frase", () => {
  it("\"paguei a luz, a internet só dia 10\" não dá baixa nas duas", async () => {
    await naVirada("contas", async (diz, f) => { const r = await diz("paguei a luz, a internet só dia 10"); assert.notDeepEqual(ficou(await f.ler()).pagas, ["internet", "luz"], r); assert.ok(!ficou(await f.ler()).pagas.includes("internet"), r); }, ["whatsapp"], [null]);
  });
});
