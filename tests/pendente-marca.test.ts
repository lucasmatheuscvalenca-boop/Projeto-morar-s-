// Quem "marca o que recebe" (contador, 30/12): anotar dinheiro que entrou não é marcar o que era esperado. A pessoa é a de pendente-base.ts,
// com salário de 3.200 no dia 5, que ela nunca marcou, aluguel de 900 no dia 10, internet de 100 no dia 20 e 260 na conta em 31/12.
// O livre de janeiro é 3.200 − 1.000 = 2.200. Contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

const nunca = (mexe: (d: Doc) => void = () => {}) => base({ tudo: true, semComissao: true, mexe: (d) => {
  for (const i of d.incomes) Object.assign(i, { ganhoManual: 3200, status: "Pendente" });
  d.recurring = [conta(11, "Aluguel", 900, 10), conta(12, "Internet", 100, 20)];
  for (const b of d.bills) b.valor = b.month === "2026-12" ? 1940 : 2200;
  mexe(d);
} });
const HOJE = "quanto posso gastar hoje?", CONTEI = "Contei o salário (R$ 3.200,00), que era para dia 5 e você não me confirmou.", NAO = /Não contei o salário/;
/** O número e a frase dele, em todo lugar que fala do por dia: a resposta, o resumo, o cartão e o que quem conversa lê. */
async function confere(f: Pessoa, hoje: string, porDia: number, contei = true) {
  const { getComputed } = await import("../src/lib/repo"), { apertoDoMes } = await import("../src/lib/projecao"), { cartaoGastar } = await import("../src/lib/cartaoConversa");
  assert.equal((await f.foto()).porDia, porDia, hoje);
  for (const r of [await f.diz(HOJE), await f.diz("resumo")]) { assert.equal(r.includes(CONTEI), contei, `${hoje}: ${r}`); (contei ? assert.doesNotMatch : assert.match)(r, NAO, `${hoje}: ${r}`); }
  const { doc, c } = await getComputed(hoje), m = c.months.find((v) => v.key === hoje.slice(0, 7))!, cartao = cartaoGastar(m, 0, hoje, apertoDoMes(c, m, doc, hoje));
  assert.equal(Math.round((cartao.porDia ?? 0) * 100) / 100, porDia, `cartão, ${hoje}`);
  assert.match(await f.quadro(), contei ? /Salário R\$ 3\.200,00, dia 5\/1\. Contado no livre e no por dia/ : /Salário R\$ 3\.200,00, dia 5\/1\. Não conte como dinheiro que ela já tem/, hoje);
}

describe("quem nunca marca o salário segue contando com ele, com o aviso", () => {
  it("\"recebi 100 de freela\" no dia 2 ou no dia 6: soma os 100, e o salário fica", async () => {
    for (const dia of ["2027-01-02", "2027-01-06"]) await pessoa(nunca(), "2026-12-31", async (f) => {
      await f.dia(dia); await f.diz("recebi 100 de freela"); await f.dia("2027-01-06"); await confere(f, "2027-01-06", 88.46); // 2.300 ÷ 26
    });
  });
  it("o freela de 100 recebido em dezembro: 91,67 em 8/1, com o salário", async () => {
    // já anotado antes desta versão, ou dito em dezembro. 2.200 ÷ 24
    await pessoa(nunca((d) => { d.incomes.push(ganho(9, "2026-12", "Freela", 100, 15, "Recebido")); }), "2026-12-31", async (f) => { await f.dia("2027-01-08"); await confere(f, "2027-01-08", 91.67); });
    await pessoa(nunca(), "2026-12-28", async (f) => { await f.diz("recebi 100 de freela"); await f.dia("2027-01-08"); await confere(f, "2027-01-08", 91.67); });
  });
  it("\"Já caiu\" do salário de dezembro, tocado em 1/1: 84,62 em 6/1", async () => {
    const { marcarRecebido } = await import("../src/lib/receberDeAntes");
    for (const toca of [(f: Pessoa) => f.diz("recebi salário de dezembro"), (f: Pessoa) => f.muda((d) => { marcarRecebido(d, 3, "2027-01-01"); })]) await pessoa(nunca(), "2026-12-31", async (f) => {
      await f.dia("2027-01-01"); await toca(f); assert.ok((await f.ler()).incomes.some((i) => i.id === 3 && i.status === "Recebido")); await f.dia("2027-01-06");
      const { porDia } = await f.foto(); await confere(f, "2027-01-06", porDia); assert.equal(porDia, 84.62); // 2.200 ÷ 26
    });
  });
  it("\"recebi 30 de volta do Bruno\" em 6/1: soma os 30", async () => {
    await pessoa(nunca(), "2026-12-31", async (f) => { await f.dia("2027-01-06"); await f.diz("recebi 30 de volta do Bruno"); await confere(f, "2027-01-06", 85.77); }); // 2.230 ÷ 26
  });
  it("a comissão que ela esperava e marcou não fala do salário, mas fala da comissão do mês que vem", async () => {
    const comissoes = nunca((d) => { d.incomes.push(ganho(9, "2026-12", "Comissão", 800, 22, "Pendente"), ganho(10, "2027-01", "Comissão", 500, 4, "Pendente")); });
    // 2.700 de livre: sem a comissão de janeiro, 2.200 ÷ 26; com ela, 2.700 ÷ 26
    for (const [fala, porDia] of [["recebi a comissão", 84.62], ["recebi 100 de freela", 103.85]] as const) await pessoa(comissoes, "2026-12-28", async (f) => {
      await f.diz(fala); await f.dia("2027-01-06"); assert.equal((await f.foto()).porDia, porDia, fala); const r = await f.diz(HOJE), marca = fala === "recebi a comissão";
      assert.match(r, marca ? /Contei o salário \(R\$ 3\.200,00\), que era para dia 5/ : /Contei o salário \(R\$ 3\.200,00\) e a comissão \(R\$ 500,00\)/, r);
      (marca ? assert.match : assert.doesNotMatch)(r, /Não contei a comissão \(R\$ 500,00\)/, r);
    });
  });
});

describe("quem marca o salário e não marcou o de janeiro segue sem ele", () => {
  it("disse \"recebi o salário\" em dezembro, ou já estava marcado antes desta versão", async () => {
    await pessoa(nunca(), "2026-12-28", async (f) => { await f.diz("recebi o salário"); await f.dia("2027-01-06"); await confere(f, "2027-01-06", 0, false); });
    await pessoa(nunca((d) => { for (const i of d.incomes) i.status = "Recebido"; }), "2026-12-31", async (f) => { await f.dia("2027-01-06"); await confere(f, "2027-01-06", 0, false); });
  });
  it("corrigir em janeiro o valor do que marcou em dezembro não apaga a marca; e o mês novo não a leva junto", async () => {
    const { ops } = await import("../src/lib/repo");
    await pessoa(nunca(), "2026-12-28", async (f) => {
      await f.diz("recebi o salário"); await f.dia("2027-01-06"); await f.muda((d) => { ops.updateIncome(d, 3, { ganhoManual: 3150 }); });
      const d = await f.ler(); assert.equal(d.incomes.find((i) => i.id === 3)!.marcou, true); assert.ok(d.incomes.filter((i) => i.month === "2027-01").every((i) => !("marcou" in i)));
      assert.equal((await f.foto()).porDia, 0);
    });
  });
  it("\"desfazer\" volta: sem a marca, o salário de janeiro conta de novo", async () => {
    await pessoa(nunca(), "2026-12-28", async (f) => { await f.diz("recebi o salário"); await f.diz("desfazer"); await f.dia("2027-01-06"); await confere(f, "2027-01-06", 84.62); });
  });
});

describe("as contas, do mesmo jeito", () => {
  // luz de 200 e internet de 100 de dezembro sem marcar; 3.000 − 2.800 = 200 na conta. Com o saldo dito em 31/12 e o salário no dia 5, quem não
  // marca nenhuma tem em 8/1: 3.200 − 300 de janeiro = 2.900 em 28 dias = 103,57, e as de dezembro ficam só na lista
  const ate8 = async (f: Pessoa, saldo: number) => { await f.dia("2026-12-31"); await f.diz(`saldo ${saldo}`); await f.dia("2027-01-05"); await f.diz("recebi o salário"); await f.dia("2027-01-08"); return (await f.foto()).porDia; };
  const sem = (mexe: (d: Doc) => void = () => {}) => base({ nunca: true, mercado: 2800, semComissao: true, mexe });
  it("pagar em janeiro a internet de dezembro responde só por ela: a luz não sai do por dia", async () => {
    await pessoa(sem(), "2026-12-31", async (f) => { assert.equal(await ate8(f, 200), 103.57); await f.diz("paguei a internet de dezembro"); assert.equal((await f.foto()).porDia, 100); }); // 2.800 ÷ 28
  });
  it("pagar a internet em dezembro é de quem marca: a luz sai", async () => {
    await pessoa(sem(), "2026-12-28", async (f) => { await f.diz("paguei a internet"); assert.equal(await ate8(f, 100), 92.86); }); // 3.100 − 300 − 200 = 2.600 ÷ 28
  });
  it("um gasto anotado em dezembro não é uma conta marcada", async () => {
    await pessoa(sem(), "2026-12-28", async (f) => { await f.diz("gastei 40 na farmácia"); assert.equal(await ate8(f, 160), 102.14); }); // 3.160 − 300 = 2.860 ÷ 28
  });
  it("a fatura de dezembro, paga em janeiro, também responde só por ela; paga em parte em dezembro, é de quem marca", async () => {
    const { ops } = await import("../src/lib/repo");
    const cartao = sem((d) => { d.settings.cartao = { fechamento: 3, vencimento: 15 } as never; d.bills.push({ ...d.bills[0], id: 50, month: "2026-11", conta: "Tênis", valor: 60, dia: 20, noCartao: true }); });
    for (const [marca, quando] of [[(d: Doc) => ops.setFaturaPaga(d, "2026-12", true), "2027-01-01"], [(d: Doc) => ops.setFaturaParcial(d, "2026-12", 30), "2026-12-28"]] as const) await pessoa(cartao, "2026-12-28", async (f) => {
      if (quando > "2027") { await f.dia("2026-12-31"); await f.diz("saldo 200"); await f.dia(quando); }
      const { getComputed } = await import("../src/lib/repo"), { tirarDeAntes } = await import("../src/lib/contasAbertas");
      await f.muda((d) => { marca(d); }); if (quando < "2027") { await f.dia("2026-12-31"); await f.diz("saldo 200"); } await f.dia("2027-01-08"); const { c, doc } = await getComputed("2027-01-08"), nomes = tirarDeAntes(c, "2027-01-08").map((x) => x.nome);
      assert.ok(c.months.some((m) => m.avulsas.some((b) => b.fatura && b.month === "2026-12")), JSON.stringify(doc.settings.cartao)); assert.equal(nomes.includes("Luz"), quando < "2027", nomes.join());
    });
  });
});

describe("começou a marcar só em janeiro, sem saldo dito (contador, 30/12)", () => {
  // a autônoma: cinco semanas de 350 por mês (dias 1, 8, 15, 22 e 29), aluguel de 600 e MEI de 75,90 pagos, mercado de 800 em dezembro e de 90 em
  // janeiro; novembro sobrou 224,10. O livre de janeiro é 1.750 − 765,90 = 984,10; a semana 2, que ela não marcou, fica de fora (634,10), com o aviso
  const MESES = ["2026-11", "2026-12", "2027-01"], SEMANAS = [1, 8, 15, 22, 29].map((dia, n) => [n + 1, dia] as const);
  const autonoma = (dezembro: "Recebido" | "Pendente") => (d: Doc) => {
    base({ tudo: true, semComissao: true })(d); d.settings.comecoEm = d.comecoFeito = "2026-11-01T12:00:00Z";
    d.months = MESES.map((key) => ({ key, guardado: 0 })) as Doc["months"]; d.recurring = [conta(11, "Aluguel", 600, 5, { inicio: "2026-11-01" }), conta(12, "MEI", 75.9, 20, { inicio: "2026-11-01" })];
    d.incomes = [ganho(1, "2026-11", "Semana", 1400, 5, "Recebido")].concat(SEMANAS.flatMap(([n, dia]) => [ganho(10 + n, "2026-12", `Semana ${n}`, 350, dia, dezembro), ganho(20 + n, "2027-01", `Semana ${n}`, 350, dia, "Pendente")]));
    d.bills = [gasto(41, "2026-11", "Mercado", 500, 10), gasto(42, "2026-12", "Mercado", 800, 10), gasto(43, "2027-01", "Mercado", 90, 6)];
    d.recurringPaid = MESES.flatMap((month) => [11, 12].map((recurringId) => ({ recurringId, month, pago: true, paidAt: `${month}-20T12:00:00Z` })));
  };
  const marcando = (dezembro: "Recebido" | "Pendente", fn: (f: Pessoa, porDia: Record<number, number>) => Promise<void>) => pessoa(autonoma(dezembro), "2027-01-01", async (f) => {
    const { ops } = await import("../src/lib/repo"), porDia: Record<number, number> = {};
    for (const [n, dia] of SEMANAS) { await f.dia(`2027-01-${String(dia).padStart(2, "0")}`); if (n === 2) continue; await f.muda((d) => { ops.updateIncome(d, 20 + n, { status: "Recebido" }); }); porDia[dia] = (await f.foto()).porDia; }
    await f.dia("2027-01-31"); porDia[31] = (await f.foto()).porDia; await fn(f, porDia);
  });
  it("o por dia não zera: 37,30 em 15/1 e 634,10 em 31/1, igual a quem marcou dezembro", async () => {
    for (const dezembro of ["Recebido", "Pendente"] as const) await marcando(dezembro, async (f, porDia) => {
      assert.deepEqual([porDia[15], porDia[22], porDia[29], porDia[31]], [37.3, 63.41, 211.37, 634.1], dezembro); // 634,10 ÷ 17, 10, 3 e 1
      assert.match(await f.diz(HOJE), /Não contei a semana 2 \(R\$ 350,00\)/);
    });
  });
  it("com o saldo dito, vale o saldo", async () => {
    await marcando("Pendente", async (f) => { await f.diz("saldo 1248,20"); assert.equal((await f.foto()).porDia, 984.1); await f.diz("saldo 200"); assert.equal((await f.foto()).porDia, 200); });
  });
  it("e o salário que não caiu segue sem contar: saldo 0 dito, salário do dia 5, dia 8", async () => {
    await pessoa(nunca(), "2026-12-31", async (f) => { await f.dia("2027-01-06"); await f.diz("saldo 0"); await f.dia("2027-01-08"); assert.equal((await f.foto()).porDia, 0); });
  });
});

describe("sem saldo dito, o anotado só deixa de servir de partida depois de um mês passado sem nada marcado, e nunca dá mais do que dava (contador e revisor, 30/12)", () => {
  // salário de 3.200 no dia 5, contas de 1.000. Outubro fecha em zero: tudo marcado e mercado de 2.200, ou o que `outubro` disser
  type Mes = { marcou?: boolean; mercado?: number; pagou?: boolean };
  const viveu = (x: { outubro?: Mes; novembro?: Mes; dezembro?: Mes }) => nunca((d) => {
    const meses = Object.entries({ "2026-10": x.outubro, "2026-11": x.novembro, "2026-12": x.dezembro }).map(([k, v]) => [k, { marcou: true, mercado: k === "2026-12" ? 1940 : 2200, pagou: true, ...v }] as const);
    for (const i of d.incomes) i.status = Object.fromEntries(meses)[i.month].marcou ? "Recebido" : "Pendente";
    d.bills = meses.filter(([, v]) => v.mercado).map(([k, v], n) => gasto(40 + n, k, "Mercado", v.mercado, 10));
    d.recurringPaid = meses.filter(([, v]) => v.pagou).flatMap(([month]) => [11, 12].map((recurringId) => ({ recurringId, month, pago: true, paidAt: `${month}-20T12:00:00Z` })));
  });
  const nosDias = async (f: Pessoa, dias: Record<string, number>, oQue = "") => { for (const [dia, porDia] of Object.entries(dias)) { await f.dia(dia); assert.equal((await f.foto()).porDia, porDia, `${dia} ${oQue}`); } };
  const TENIS = "posso comprar um tênis de 300?";
  // em 31/12, 100 na conta: novembro deixou 1.200, e dezembro gastou 1.100 sem o salário cair
  const atrasouEmDezembro = viveu({ novembro: { mercado: 1000 }, dezembro: { marcou: false, mercado: 100 } });
  it("o salário de dezembro não caiu, com 100 na conta: 25,00 em 1/1 e 33,33 em 2/1, dito em 28/12, dito em 2/1 ou calada", async () => {
    await pessoa(atrasouEmDezembro, "2026-12-28", async (f) => {
      await f.diz("o salário ainda não caiu"); await nosDias(f, { "2027-01-01": 25 }); assert.match(await f.diz(TENIS), /não na conta agora/); await nosDias(f, { "2027-01-02": 33.33 }); // 100 ÷ 4 e ÷ 3
    });
    for (const fala of [null, "o salário de dezembro ainda não caiu", "o salário do mês passado não caiu"]) await pessoa(atrasouEmDezembro, "2026-12-31", async (f) => {
      await f.dia("2027-01-02"); if (fala) await f.diz(fala); await nosDias(f, { "2027-01-02": 33.33 }, fala ?? ""); assert.match(await f.diz(TENIS), /não na conta agora/);
    });
  });
  it("e dito de dezembro em janeiro fica guardado, só dele: com o de janeiro também atrasado, segue o que está na conta", async () => {
    for (const fala of ["o salário de dezembro ainda não caiu", "o salário do mês passado não caiu"]) for (const leu of [null, { resposta: "Poxa." }]) await pessoa(atrasouEmDezembro, "2026-12-31", async (f) => {
      await f.dia("2027-01-02"); await f.diz(fala, leu); const de = (await f.ler()).incomes.find((i) => i.month === "2026-12" && !i.auto)!; assert.deepEqual((await f.ler()).aindaDevo, { [`inc:${de.id}`]: "" }, fala);
      await f.diz("desfazer"); assert.equal((await f.ler()).aindaDevo, undefined, fala);
    });
    for (const fala of ["o salário de novembro ainda não caiu", "o salário de dezembro do meu marido não caiu", "o salário de dezembro já caiu?"]) await pessoa(atrasouEmDezembro, "2026-12-31", async (f) => { await f.dia("2027-01-02"); await f.diz(fala); assert.equal((await f.ler()).aindaDevo, undefined, fala); });
  });
  it("um mês antigo sem marcar e sem gasto não desliga a conta: 32,50, 52,00 e, depois do salário, 492,00", async () => {
    for (const x of [{ outubro: { marcou: false, mercado: 0, pagou: false } }, { outubro: { marcou: false, mercado: 0, pagou: false }, novembro: { marcou: false, mercado: 0, pagou: false } }]) await pessoa(viveu(x), "2026-12-28", async (f) => {
      await nosDias(f, { "2026-12-28": 32.5, "2026-12-31": 52, "2027-01-01": 65 }); // 260 ÷ 8, ÷ 5 e ÷ 4
      await f.dia("2027-01-05"); await f.diz("recebi o salário"); await nosDias(f, { "2027-01-28": 307.5, "2027-01-31": 492 }); // 2.460 ÷ 8 e ÷ 5
    });
  });
  it("começou em novembro, não marcou novembro e marcou o resto: continua o que o app já mostrava", async () => {
    await pessoa(viveu({ outubro: { marcou: false, mercado: 0, pagou: false }, novembro: { marcou: false } }), "2026-12-28", async (f) => {
      await nosDias(f, { "2026-12-28": 0, "2026-12-30": 0, "2026-12-31": 0, "2027-01-02": 0 }); await f.dia("2027-01-05"); await f.diz("recebi o salário"); await nosDias(f, { "2027-01-08": 0, "2027-01-31": 0 });
    });
  });
  it("em nenhum jeito de marcar ele passa do livre repartido pelos dias, e só com o de agora atrasado ele deixa o anotado", async () => {
    const { ops } = await import("../src/lib/repo");
    for (const novembro of [true, false]) for (const dezembro of [true, false]) for (const janeiro of [true, false]) await pessoa(viveu({ novembro: { marcou: novembro }, dezembro: { marcou: dezembro } }), "2026-12-31", async (f) => {
      for (const dia of ["2026-12-31", "2027-01-02", "2027-01-05", "2027-01-08", "2027-01-31"]) {
        await f.dia(dia); if (janeiro && dia === "2027-01-05") await f.muda((d) => { ops.updateIncome(d, d.incomes.find((i) => i.month === "2027-01" && !i.auto)!.id, { status: "Recebido" }); });
        const { porDia, livre, dias, saldo } = await f.foto(), quem = `${dia}, ${[novembro, dezembro, janeiro]}`; assert.ok(porDia <= Math.max(0, livre) / dias + 0.005, quem);
        // com tudo o que já era para cair marcado ou ainda por vir, vale o que está na conta: no negativo, zero
        if (saldo < 0 && (dia < "2027-01-05" ? dezembro : janeiro)) assert.equal(porDia, 0, quem);
      }
    });
  });
});
