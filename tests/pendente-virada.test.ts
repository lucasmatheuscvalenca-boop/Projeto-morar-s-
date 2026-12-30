// "Se não responder nada, segue. Quando virar o mês, passa para o próximo e diz." (Lucas, 30/12). A conta e o recebimento que ela não
// marcou em dezembro continuam à vista, com o mês escrito, até ela dizer. A conta sai uma vez só do que dá por dia; o dinheiro que não
// caiu não conta como dinheiro que já existe. Os totais dos meses não mudam com a passagem. Contas feitas à mão em cada caso.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, gasto, limpo, pessoa, toque, trecho, type Doc, type Pessoa } from "./pendente-base";

const DIAS = ["2026-12-28", "2026-12-31", "2027-01-01", "2027-01-08", "2027-01-31", "2027-02-01", "2027-03-01"] as const;
/** Anda até o dia, com janeiro e fevereiro vividos: em 8/1 só o salário caiu; em 31/1 e depois, o mês está pago. */
const chegou = new WeakMap<Pessoa, string>();
async function ate(f: Pessoa, dia: string) {
  for (const d of DIAS) {
    if (d > dia) return;
    if (d <= (chegou.get(f) ?? "")) continue;
    chegou.set(f, d);
    if (d === "2027-01-31") { await f.dia("2027-01-10"); await f.vive("2027-01"); }
    if (d === "2027-03-01") { await f.dia("2027-02-10"); await f.vive("2027-02"); }
    await f.dia(d);
    if (d === "2027-01-08") await f.muda((x) => { for (const i of x.incomes) if (i.month === "2027-01" && i.descricao === "Salário") i.status = "Recebido"; });
  }
}
const emCada = async (ini: Parameters<typeof pessoa>[0], fn: (f: Pessoa, dia: string) => Promise<void>, dias: readonly string[] = DIAS) => pessoa(ini, "2026-12-28", async (f) => {
  for (const d of dias) { await ate(f, d); await fn(f, d); }
});
const pede = (html: string) => limpo(trecho(html, "Pede atenção", "</section>"));
const LISTA = "o que falta pagar?", RECEBER = "o que falta receber?", HOJE = "quanto posso gastar hoje?";
const depoisDaVirada = DIAS.slice(2);

describe("os números, feitos à mão", () => {
  // na conta: 3.000 − 200 (luz) − 2.600 (mercado) = 200, menos os 100 da internet que venceu = 100, e a comissão não conta
  const CERTO: Record<string, [livre: number, porDia: number, saldo: number]> = {
    "2026-12-28": [900, 12.5, 200], // 100 em 8 dias (até o salário, em 5/1)
    "2026-12-31": [900, 20, 200], // 100 em 5
    "2027-01-01": [2700, 25, 200], // 100 em 4
    "2027-01-08": [2700, 100, 3200], // 3.200 − 100 − 200 (luz) − 100 (internet de janeiro) = 2.800 em 28
    "2027-01-31": [100, 40, 300], // 300 − 100 = 200 em 5
    "2027-02-01": [2700, 50, 300], // 200 em 4
    "2027-03-01": [2700, 75, 400], // 400 − 100 = 300 em 4
  };
  it("o livre, o por dia e o saldo, com a internet e a comissão de dezembro sem resposta", async () => {
    await emCada(base(), async (f, dia) => { const x = await f.foto(); assert.deepEqual([x.livre, x.porDia, x.saldo], CERTO[dia], dia); });
  });
  it("dezembro guarda o registro dele, e a soma dos meses não muda porque o mês virou", async () => {
    // o livre de cada mês: dezembro 900, janeiro 100, fevereiro 100 e o mês novo inteiro (3.000 − 300)
    const SOMA: Record<string, number> = { "2026-12-28": 900, "2026-12-31": 900, "2027-01-01": 3600, "2027-01-08": 3600, "2027-01-31": 1000, "2027-02-01": 3700, "2027-03-01": 3800 };
    await emCada(base(), async (f, dia) => { assert.equal(await f.livre("2026-12"), 900, dia); assert.equal((await f.soma()).livre, SOMA[dia], dia); });
  });
  it("quem marca tudo não vê diferença nenhuma", async () => {
    const TUDO: Record<string, [number, number, number]> = {
      "2026-12-28": [900, 112.5, 900], "2026-12-31": [900, 180, 900], "2027-01-01": [2700, 87.1, 900], "2027-01-08": [2700, 112.5, 3900],
      "2027-01-31": [100, 100, 1000], "2027-02-01": [2700, 96.43, 1000], "2027-03-01": [2700, 87.1, 1100],
    };
    await emCada(base({ tudo: true }), async (f, dia) => {
      const x = await f.foto(); assert.deepEqual([x.livre, x.porDia, x.saldo], TUDO[dia], dia);
      for (const q of [LISTA, RECEBER, HOJE]) assert.doesNotMatch(await f.diz(q), /De dezembro, em aberto|Internet de dezembro|Comissão|Não contei/, `${dia}, ${q}`);
      if (dia > "2026-12-31") { assert.doesNotMatch(limpo(await f.agenda()), /(?:Internet|Comissão) de dezembro/, dia); assert.doesNotMatch(await f.quadro(), /em aberto aqui|ainda não caiu/, dia); }
    });
  });
  it("com o saldo do banco, a previsão tira a internet uma vez e não soma a comissão", async () => {
    await emCada(base({ mexe: (d) => { d.saldos = []; } }), async (f, dia) => {
      const s = (await f.foto()).saldo; await f.muda((d) => { d.saldos = []; });
      await f.diz(`saldo ${s}`); const p = (await f.foto()).previsao!;
      assert.equal(p.base, s, dia);
      // sem gastar mais que o por dia: o fim do mês é o que está na conta, menos a internet de dezembro e o que ainda vai sair
      if (dia === "2026-12-31") assert.deepEqual([p.menor, p.fim], [100, 100], dia);
      if (dia === "2027-01-31") assert.deepEqual([p.menor, p.fim], [200, 200], dia);
    });
  });
});

describe("à vista até ela dizer, com o mês escrito", () => {
  it("a conta: na lista da conversa, na Agenda, em Pede atenção, no ícone e no que quem conversa lê", async () => {
    await emCada(base(), async (f, dia) => {
      const r = await f.diz(LISTA); assert.match(r, /De dezembro, em aberto[\s\S]*Internet/, `${dia}: ${r}`);
      const ag = limpo(await f.agenda()); assert.match(ag, /Internet de dezembro venceu/, `${dia}: ${ag.slice(0, 500)}`);
      assert.match(pede(await f.mes()), /Internet de dezembro.*venceu 20\/12.*R\$ 100,00/, dia);
      assert.match(await f.quadro(), /De dezembro, ainda em aberto aqui: Internet R\$ 100,00, venceu 20\/12/, dia);
      assert.ok((await f.foto()).icone >= 1, dia);
    }, depoisDaVirada);
  });
  it("o recebimento: na conversa, no mês dele e no que quem conversa lê; e nunca como dinheiro que já existe", async () => {
    await emCada(base(), async (f, dia) => {
      const r = await f.diz(RECEBER); assert.match(r, /De dezembro[\s\S]*Comissão[\s\S]*R\$ 800,00/, `${dia}: ${r}`);
      // (fica no Mês de dezembro; na Agenda de janeiro, a linha dele espera o Lucas escolher onde entra, e o valor não conta)
      assert.match(limpo(await f.mes("2026-12")), /Comissão R\$ 800,00 Marcar como recebido/, dia);
      const ag = limpo(await f.agenda()); assert.doesNotMatch(ag, /Comissão/, `${dia}: ${ag.slice(0, 700)}`); assert.doesNotMatch(ag, /A receber R\$ 3\.800,00/, dia);
      assert.match(await f.quadro(), /De dezembro, ainda não caiu aqui: Comissão R\$ 800,00, era para 22\/12/, dia);
    }, depoisDaVirada);
  });
  it("antes da virada, o que passou do dia não conta, e a resposta diz por quê", async () => {
    await emCada(base(), async (f, dia) => { const r = await f.diz(HOJE); assert.match(r, /Não contei a comissão \(R\$ 800,00\)/, `${dia}: ${r}`); }, DIAS.slice(0, 2));
  });
  it("duas contas com o mesmo nome aparecem as duas, com o mês; e as de dois meses, cada uma no seu", async () => {
    await pessoa(base(), "2026-12-31", async (f) => {
      await ate(f, "2027-02-01"); await f.dia("2027-02-21"); await f.muda((d) => { d.recurringPaid = [...d.recurringPaid.filter((p) => !(p.recurringId === 12 && p.month === "2027-01")), { recurringId: 11, month: "2027-02", pago: true, paidAt: "2027-02-10T12:00:00Z" }]; });
      const r = await f.diz(LISTA); assert.match(r, /De dezembro, em aberto[\s\S]*Internet[\s\S]*De janeiro, em aberto[\s\S]*Internet/, r);
      const ag = limpo(await f.agenda()); for (const x of ["Internet de dezembro", "Internet de janeiro"]) assert.equal(ag.split(x).length - 1, 1, `${x}: ${ag.slice(0, 700)}`);
      const p = pede(await f.mes()); assert.match(p, /Internet de dezembro.*Internet de janeiro/); assert.equal(p.split("Internet").length - 1, 3, p);
    });
  });
  it("a conta sem dia marcado também passa", async () => {
    await pessoa(base({ mexe: (d) => { d.bills.push(gasto(50, "2026-12", "Costureira", 60, null, { tipo: "Fixa", pago: false })); } }), "2026-12-31", async (f) => {
      for (const dia of ["2027-01-01", "2027-02-01"]) {
        await ate(f, dia); assert.match(await f.diz(LISTA), /De dezembro, em aberto[\s\S]*Costureira/, dia); assert.match(limpo(await f.agenda()), /Costureira de dezembro/, dia);
      }
      // 300 na conta em 1/2, menos 100 e 60: 140 em 4 dias
      assert.equal((await f.foto()).porDia, 35);
    });
  });
});

describe("ela responde", () => {
  it("\"paguei a internet\", na conversa: marca a de dezembro, em dezembro, e o por dia não muda (já tinha saído)", async () => {
    for (const dia of depoisDaVirada) await pessoa(base(), "2026-12-28", async (f) => {
      await ate(f, dia); const antes = await f.foto(), soma = await f.soma();
      const r = await f.diz("paguei a internet"); assert.match(r, /dezembro/, `${dia}: ${r}`);
      const x = await f.foto(); assert.deepEqual([x.livre, x.porDia, x.saldo], [antes.livre, antes.porDia, antes.saldo - 100], dia); assert.deepEqual(await f.soma(), soma, dia);
      assert.ok((await f.ler()).recurringPaid.some((p) => p.recurringId === 12 && p.month === "2026-12" && p.pago), dia);
      assert.doesNotMatch(await f.diz(LISTA), /De dezembro, em aberto/, dia);
      await f.diz("paguei a internet de dezembro"); // já estava: nada muda
      assert.equal((await f.foto()).saldo, antes.saldo - 100, dia);
    });
  });
  it("e pelo \"Paguei\" da Agenda e do mês", async () => {
    const acoes = await import("../src/app/actions");
    for (const dia of depoisDaVirada) for (const onde of ["agenda", "mes"] as const) await pessoa(base(), "2026-12-28", async (f) => {
      await ate(f, dia); const antes = await f.foto(), campos = toque(await f[onde](), /Internet de dezembro como paga/i);
      assert.ok(campos, `${dia}, ${onde}`); await acoes.toggleRecurringAction(campos!);
      const x = await f.foto(); assert.deepEqual([x.livre, x.porDia, x.saldo], [antes.livre, antes.porDia, antes.saldo - 100], `${dia}, ${onde}`);
      assert.doesNotMatch(limpo(await f[onde]()), /Internet de dezembro/, `${dia}, ${onde}`);
    });
  });
  it("\"a comissão caiu\": entra no mês em que caiu, sai de dezembro, e o desfazer devolve tudo", async () => {
    // 8/1: 3.200 + 800 − 400 = 3.600 em 28; 1/2: 300 + 800 − 100 = 1.000 em 4, e o livre (3.500 em 28) é menor
    const DEPOIS: Record<string, [number, number, number]> = { "2027-01-01": [3500, 112.9, 1000], "2027-01-08": [3500, 128.57, 4000], "2027-01-31": [900, 200, 1100], "2027-02-01": [3500, 125, 1100], "2027-03-01": [3500, 112.9, 1200] };
    for (const dia of depoisDaVirada) await pessoa(base(), "2026-12-28", async (f) => {
      await ate(f, dia); const antes = await f.foto(), soma = await f.soma();
      const r = await f.diz("a comissão caiu"); assert.match(r, /dezembro/, `${dia}: ${r}`);
      const x = await f.foto(); assert.deepEqual([x.livre, x.porDia, x.saldo], DEPOIS[dia], `${dia}: ${r}`);
      assert.equal(await f.livre("2026-12"), 100, dia); assert.deepEqual(await f.soma(), soma, dia);
      assert.doesNotMatch(await f.diz(RECEBER), /Comissão/, dia);
      await f.diz("desfazer"); assert.deepEqual(await f.foto(), antes, dia); assert.deepEqual(await f.soma(), soma, dia);
      assert.match(await f.diz(RECEBER), /De dezembro[\s\S]*Comissão/, dia);
    });
  });
  it("e pelo toque no Mês de dezembro, com o mesmo resultado", async () => {
    const acoes = await import("../src/app/actions");
    for (const dia of depoisDaVirada) await pessoa(base(), "2026-12-28", async (f) => {
      await ate(f, dia); const soma = await f.soma(), campos = toque(await f.mes("2026-12"), /Comissão como recebido/i);
      assert.ok(campos, dia); await acoes.receiveIncomeAction(campos!);
      assert.equal(await f.livre("2026-12"), 100, dia); assert.deepEqual(await f.soma(), soma, dia);
      assert.equal(toque(await f.mes("2026-12"), /Marcar Comissão como recebido/i), null, dia);
    });
  });
  it("\"a comissão de dezembro caiu dia 30/12\": ela disse quando, e fica em dezembro", async () => {
    await pessoa(base(), "2026-12-28", async (f) => {
      await ate(f, "2027-01-08"); await f.diz("recebi a comissão dia 30/12");
      assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01"), (await f.foto()).saldo], [900, 2700, 4000]);
    });
  });
  it("caiu só uma parte: a parte entra agora, e o resto continua esperando em dezembro", async () => {
    await pessoa(base(), "2026-12-28", async (f) => {
      await ate(f, "2027-01-08"); const soma = await f.soma(); await f.diz("recebi 300 da comissão");
      assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01"), (await f.foto()).saldo], [600, 3000, 3500]); assert.deepEqual(await f.soma(), soma);
      const r = await f.diz(RECEBER); assert.match(r, /De dezembro[\s\S]*Comissão[\s\S]*R\$ 500,00/, r);
      await f.diz("desfazer"); assert.deepEqual([await f.livre("2026-12"), await f.livre("2027-01"), (await f.foto()).saldo], [900, 2700, 3200]);
    });
  });
});

describe("quem não marcou nenhuma conta naquele mês", () => {
  it("vê na lista e na Agenda; com o saldo dito, do dia 8 em diante não sai do por dia até ela responder", async () => {
    // o saldo é 200; com o salário, 3.200, menos os 300 de janeiro: 2.900 em 28 dias = 103,57. Com a internet respondida, 2.800 = 100
    await pessoa(base({ nunca: true, mercado: 2800 }), "2026-12-31", async (f) => {
      await f.diz("saldo 200"); await f.dia("2027-01-05"); await f.diz("recebi o salário"); await f.dia("2027-01-08");
      const r = await f.diz(LISTA); assert.match(r, /De dezembro, em aberto[\s\S]*Luz[\s\S]*Internet/, r);
      assert.match(limpo(await f.agenda()), /Luz de dezembro[\s\S]*Internet de dezembro/); assert.match(await f.quadro(), /De dezembro, ainda em aberto aqui: Luz/);
      assert.equal((await f.foto()).porDia, 103.57); assert.doesNotMatch(await f.diz(HOJE), /Tirei também/); assert.doesNotMatch(await f.quadro(), /mas já tirada do que a conta aguenta/);
      await f.diz("ainda não paguei a internet de dezembro"); assert.equal((await f.foto()).porDia, 100); assert.match(await f.quadro(), /mas já tirada do que a conta aguenta/);
      assert.match(await f.diz(HOJE), /Tirei também a internet de dezembro \(R\$ 100,00\)/);
      await f.diz("desfazer"); assert.equal((await f.foto()).porDia, 103.57);
      // pagou a internet, já em janeiro: respondeu só por ela, e a luz segue sem sair
      await f.diz("paguei a internet de dezembro"); assert.equal((await f.foto()).porDia, 100);
    });
  });
  it("e em março também; sem saldo dito, as duas seguem saindo do anotado", async () => {
    await pessoa(base({ nunca: true, mercado: 2800 }), "2026-12-28", async (f) => { await ate(f, "2027-03-01"); assert.match(await f.diz(LISTA), /De dezembro, em aberto/); assert.equal((await f.foto()).porDia, 25); /* 400 − 300 de dezembro = 100, em 4 */ });
  });
});

describe("no mesmo mês", () => {
  it("o salário do dia 5 que ela não disse se caiu não conta no por dia", async () => {
    // nada na conta (o mercado levou tudo) e o salário de janeiro sem marcar: em 5/1 é o dia dele; em 8/1 não há com o que contar
    await pessoa(base({ tudo: true, semComissao: true, mercado: 2700 }), "2026-12-31", async (f) => {
      await f.dia("2027-01-08"); const x = await f.foto(); assert.deepEqual([x.livre, x.porDia, x.saldo], [2700, 0, 0]);
      const r = await f.diz(HOJE); assert.match(r, /Não contei o salário \(R\$ 3\.000,00\)/, r);
      const compra = await f.diz("posso comprar um tênis de 300?"); assert.match(compra, /^Cabe no mês, mas não na conta agora/, compra);
      await f.diz("recebi o salário"); assert.equal((await f.foto()).porDia, 96.43); // 3.000 − 300 = 2.700 em 28 (até 5/2)
      assert.match(await f.diz("posso comprar um tênis de 300?"), /^Cabe: pode comprar à vista hoje/);
    });
  });
  it("sem nenhum dinheiro anotado antes: conta com ele, até ela mandar o saldo do dia 5 em diante", async () => {
    await pessoa((d) => { base({ tudo: true, semComissao: true })(d); d.incomes = [ganho(1, "2026-12", "Salário", 3000, 5, "Pendente", { tipo: "Fixo" })]; d.bills = []; d.recurringPaid = []; d.months = [{ key: "2026-12", guardado: 0 }]; d.settings.comecoEm = "2026-12-01T12:00:00Z"; }, "2026-12-08", async (f) => {
      assert.equal((await f.foto()).porDia, 112.5); // 3.000 − 300 = 2.700 em 24 dias
      await f.diz("saldo 0"); assert.equal((await f.foto()).porDia, 0);
    });
  });
});

it("o que sobrou de dezembro, no fechamento: sem a conta que ainda vai sair e sem o dinheiro que não caiu", async () => {
  const { livreQueSobrou } = await import("../src/lib/fechar");
  for (const [o, certo] of [[{}, 100], [{ tudo: true }, 900], [{ mercado: 2500 }, 200]] as const) await pessoa(base(o), "2026-12-31", async (f) => {
    await f.dia("2027-01-01"); assert.equal(livreQueSobrou(await f.ler(), "2026-12", "2027-01-01"), certo);
  });
});
void conta;

describe("dinheiro bem maior do que o que faltava, sem dizer o nome, não é a resposta da mensagem do mês que acabou", () => {
  it("\"recebi 3000\" é o salário, e não a comissão de 800 (o revisor, 30/12)", async () => {
    const { rodarIniciativa } = await import("../src/lib/rodarIniciativa");
    const caso = async (fala: string, fn: (d: Doc, r: string) => void, claude: unknown = null) => pessoa(base({ nunca: true }), "2026-12-28", async (f) => {
      await f.dia("2027-01-01", 13); assert.match((await rodarIniciativa({ hoje: "2027-01-01", hora: 13, agora: new Date() }))?.texto ?? "", /A receber: \*comissão\*/); await f.dia("2027-01-01", 15);
      const r = await f.diz(fala, claude as null, "whatsapp"); fn(await f.ler(), r);
    });
    // a que cai muda para o mês em que caiu
    const com = (d: Doc) => d.incomes.filter((i) => i.descricao === "Comissão").sort((a, b) => a.id - b.id)[0];
    for (const claude of [null, { resposta: "Combinado." }]) for (const fala of ["recebi 3000", "caiu 3000"]) await caso(fala, (d, r) => { assert.equal(com(d).status, "Pendente", `${fala}: ${r}`); assert.equal(com(d).ganhoManual, 800, `${fala}: ${r}`); }, claude);
    // o parecido, e o que ela diz pelo nome, seguem valendo
    for (const fala of ["recebi 800", "recebi 900", "recebi 3000 da comissão"]) await caso(fala, (d, r) => assert.equal(com(d).status, "Recebido", `${fala}: ${r}`));
  });
});
