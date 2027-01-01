// O mesmo de saldo-do-banco-fica.test.ts, na conversa inteira (modo teste), com um cérebro de mentira: o que ela corrige do que já tinha
// acontecido não mexe no saldo que ela leu no banco (#350). Pessoas e valores inventados. Sábado, 12 de dezembro: salário e aula recebidos.
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { casa as dividas, N, P, pagou } from "./dividas-base";
import { comecar, dela, diz, L, livres, M, mexe, parte, tira, zerar, DEZ, HOJE, type Lido } from "./gastos-base";

before(() => comecar());
const r2 = (v: number) => Math.round(v * 100) / 100;
const saldo = async () => { const { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { saldoDeHoje } = await import("../src/lib/saldo"), d = await dela(); return saldoDeHoje(d, computeAll(datasetOf(d), HOJE), "2026-08"); };
/** a água já paga, a aula recebida, um plantão a receber, e um empréstimo antigo */
const casa = () => zerar((d) => {
  d.recurringPaid.push({ recurringId: 11, month: DEZ, pago: true, paidAt: "2026-12-10T12:00:00Z" });
  d.incomes.push({ id: 8, month: DEZ, descricao: "Aula", tipo: "Outro", valorSistema: null, ganhoManual: 600, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 8, dia: 8 } as never);
  d.incomes.push({ id: 9, month: DEZ, descricao: "Plantão", tipo: "Outro", valorSistema: null, ganhoManual: 500, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 9, dia: 20 } as never);
  d.emprestimos = [{ id: 1, pessoa: "Wesley", valor: 100, devolvido: 0, data: "2026-12-02" }];
});
const SALDO = 3000;
/** cada conversa: o que ela diz, o que o cérebro entendeu, e em quanto o saldo fica */
const conversa = async (...falas: [string, Lido, number][]) => {
  await casa(); await diz(`saldo ${SALDO}`); assert.equal(await saldo(), SALDO);
  for (const [t, lido, certo] of falas) { const r = await diz(t, lido); assert.equal(await saldo(), r2(certo), `${t}: ${r}`); }
};
const D = ["desfazer", {}, SALDO] as [string, Lido, number];

describe("no plano, o que é de antes do saldo não mexe nele", () => {
  it("gasto: valor, forma, dia, nome, apagar e dividir em dois", async () => {
    for (const [t, m] of [
      ["o churrasco foi 230", L("Churrasco", "valor", "230")], ["o churrasco foi no cartão nubank", L("Churrasco", "forma", "credito Nubank")], ["a papelaria foi no pix", L("Papelaria", "forma", "pix")],
      ["o churrasco foi dia 3", L("Churrasco", "dia", "3")], ["o churrasco é rodízio", L("Churrasco", "nome", "Rodízio")], ["apaga o churrasco", tira("Churrasco")],
      ["do churrasco, 60 foi de bebida", parte("Churrasco", "60 Bebida; resto")], ["a padaria de hoje foi 40", L("Padaria", "valor", "40")],
    ] as const) {
      await casa(); const era = JSON.stringify(await livres()); await diz(`saldo ${SALDO}`); const x = await diz(t, M(m)); assert.match(x, /^(?:Mudei|Tirei)/, x); assert.equal(await saldo(), SALDO, t);
      const sem = JSON.stringify(await livres()); await diz("desfazer"); assert.equal(await saldo(), SALDO, `${t}, desfeito`); assert.equal(JSON.stringify(await livres()), era);
      // quem nunca informou o saldo vê o mesmo livre e as mesmas faturas
      await casa(); await diz(t, M(m)); assert.equal(JSON.stringify(await livres()), sem, t);
    }
  });
  it("dividir com a Lia e anotar no que te devem: o dinheiro já tinha saído; quando ela devolve, entra", async () => {
    await conversa(["metade do churrasco é da Lia", M(parte("Churrasco", "metade com Lia; resto")), SALDO], ["[Pode anotar]", {}, SALDO], ["a Lia me devolveu 105", { acoes: [] }, SALDO + 105], D, D, D);
    // no gasto de depois do saldo, sai inteiro, seja de quem for
    await conversa(["gastei 80 na pizzaria", { acoes: [{ valor: 80, descricao: "Pizzaria" }] }, SALDO - 80], ["metade da pizzaria é da Lia", M(parte("Pizzaria", "metade com Lia; resto")), SALDO - 40], ["[Pode anotar]", {}, SALDO - 80]);
  });
  it("\"quem pagou foi o Beto, eu só dei 10\": o gasto novo é o mesmo dinheiro", async () => {
    await conversa(["o churrasco quem pagou foi o Beto, eu só devolvi 10 pra ele", { ...M(tira("Churrasco")), acoes: [{ valor: 10, descricao: "Churrasco (Beto)" }] }, SALDO], D);
  });
  it("ganho: valor, não caiu e depois caiu, só uma parte", async () => {
    await conversa(["a aula foi 550", M(L("Aula", "valor", "550")), SALDO], D);
    await conversa(["não recebi a aula", M(L("Aula", "feito", "nao")), SALDO], ["a aula caiu agora", M(L("Aula", "feito", "sim")), SALDO + 600], ["desfazer", {}, SALDO], D);
    await conversa(["o plantão caiu", M(L("Plantão", "feito", "sim")), SALDO + 500], ["o plantão foi 450", M(L("Plantão", "valor", "450")), SALDO + 450], ["desfazer", {}, SALDO + 500], D);
    // a que já tinha caído em parte, antes do saldo: eram 150, e não 200
    await casa(); await mexe((d) => { Object.assign(d.incomes.find((i) => i.id === 8)!, { status: "Parcial", valorRecebido: 200 }); }); await diz(`saldo ${SALDO}`);
    await diz("não recebi nada da aula", M(L("Aula", "feito", "nao"))); const r = await diz("não, foram 150", null); assert.match(r, /já caíram R\$ 150,00, faltam R\$ 450,00/, r); assert.equal(await saldo(), SALDO);
    await diz("desfazer"); assert.equal(await saldo(), SALDO); await diz("caiu o resto da aula", M(L("Aula", "feito", "sim"))); assert.equal(await saldo(), SALDO + 400);
  });
  it("conta: não paguei e depois paguei, só uma parte, e a que foi paga depois", async () => {
    await conversa(["não paguei a água", M(L("Água", "feito", "nao")), SALDO], ["paguei a água agora", M(L("Água", "feito", "sim")), SALDO - 70], D, D);
    await conversa(["paguei o aluguel", M(L("Aluguel", "feito", "sim")), SALDO - 1100], ["não paguei o aluguel", M(L("Aluguel", "feito", "nao")), SALDO], ["desfazer", {}, SALDO - 1100], D);
  });
  it("conta já paga com outro valor, ou paga só em parte: o saldo fica, e o resto sai quando ela paga", async () => {
    await casa(); await diz(`saldo ${SALDO}`); await diz("a água veio 80", M(L("Água", "valor", "80"))); assert.match(await diz("só em dezembro", null), /para R\$ 80,00, só em dezembro/);
    assert.equal((await dela()).recurringPaid.find((p) => p.recurringId === 11 && p.month === DEZ)?.pago, true); assert.equal(await saldo(), SALDO); await diz("desfazer"); assert.equal(await saldo(), SALDO);
    await conversa(["da água eu só paguei 30", M(L("Água", "feito", "nao"), parte("Água", "30 pago; resto")), SALDO], ["paguei o resto da água", M(L("Água", "feito", "sim")), SALDO - 40], D, D);
  });
  it("o que volta atrás traz a hora do pagamento de antes: \"deixa como tava\" e \"desfazer\", também na paga em partes", async () => {
    const fica = async (t: string, lido: Lido) => { const r = await diz(t, lido); assert.equal(await saldo(), SALDO, `${t}: ${r}`); return r; }, paga = async () => (await dela()).recurringPaid.find((p) => p.recurringId === 11 && p.month === DEZ)!;
    await casa(); await fica(`saldo ${SALDO}`, {}); await fica("não paguei a água", M(L("Água", "feito", "nao"))); await diz("desfazer"); await mexe((d) => { const p = d.recurringPaid.find((x) => x.recurringId === 11 && x.month === DEZ)!; p.soubeEm = p.paidAt!; p.paidAt = "2026-12-12T23:30:00Z"; }); assert.equal(await saldo(), SALDO);
    await fica("não paguei a água", M(L("Água", "feito", "nao"))); await fica("deixa a água como tava", { comando: "cancela" }); assert.equal((await paga()).pago, true); await fica("desfazer", {}); assert.equal((await paga()).pago, false); await fica("desfazer", {}); assert.equal((await paga()).pago, true);
    // paga depois do saldo, no mesmo instante (o relógio não andou)
    await casa(); await mexe((d) => { d.recurringPaid = d.recurringPaid.filter((p) => !(p.recurringId === 11 && p.month === DEZ)); }); await diz(`saldo ${SALDO}`); await diz("paguei a água", M(L("Água", "feito", "sim")));
    await mexe((d) => { const p = d.recurringPaid.find((x) => x.recurringId === 11 && x.month === DEZ)!, { em } = d.saldos.at(-1)!; p.paidAt = em; p.soubeEm = new Date(Date.parse(em) + 1).toISOString(); }); assert.equal(await saldo(), SALDO - 70);
    await fica("deixa a água como tava", { comando: "cancela" }); await diz("desfazer", {}); assert.equal(await saldo(), SALDO - 70);
    // paga em duas vezes antes do saldo, com o preço novo depois dele
    await casa(); await mexe((d) => { d.recurringPaid = d.recurringPaid.filter((p) => !(p.recurringId === 11 && p.month === DEZ)); }); await diz("paguei só 30 da água", null); await diz("paguei o resto da água", null); await diz(`saldo ${SALDO}`);
    await mexe((d) => { const p = d.recurringPaid.find((x) => x.recurringId === 11 && x.month === DEZ)!; assert.ok(p.cheia); p.soubeEm = p.paidAt!; p.paidAt = "2026-12-12T23:30:00Z"; }); assert.equal(await saldo(), SALDO);
    await diz("a água veio 80", M(L("Água", "valor", "80"))); await fica("só em dezembro", null); assert.equal((await paga()).cheia, 80); await fica("desfazer", {});
  });
  it("a parcela da dívida, com outro valor ou que não foi paga: a dívida muda, e o saldo só quando ela paga", async () => {
    const carro = () => mexe((d) => {
      d.recurring.push({ id: 21, conta: "Carro", valor: 500, inicio: "2026-08-01", parcelas: 40, tipo: "Fixa", dia: 8, ordem: 21 } as never); d.recurringPaid.push({ recurringId: 21, month: DEZ, pago: true, paidAt: "2026-12-08T12:00:00Z" });
      d.dividas = [{ id: "d1", nome: "Carro", saldo: 13500, juros: 0, parcela: 500, conta: 21, suaConta: true, em: "2026-12-01T12:00:00Z", comeco: 15000, mes: "2026-10", disseEm: "2026-12-01T12:00:00Z", pagas: { "2026-12": 500 } }] as never;
    }), fica = async (t: string, lido: Lido, divida: number, certo: number) => { const r = await diz(t, lido); assert.deepEqual([(await dela()).dividas![0].saldo, await saldo()], [divida, certo], `${t}: ${r}`); };
    await casa(); await carro(); await diz(`saldo ${SALDO}`);
    await fica("não paguei o carro", M(L("Carro", "feito", "nao")), 14000, SALDO); await fica("paguei o carro hoje", M(L("Carro", "feito", "sim")), 13500, SALDO - 500);
    await fica("desfazer", {}, 14000, SALDO); await fica("desfazer", {}, 13500, SALDO);
    await diz("a parcela do carro foi 450", M(L("Carro", "valor", "450"))); assert.match(await diz("só em dezembro", null), /para R\$ 450,00, só em dezembro/); assert.equal(await saldo(), SALDO); await fica("desfazer", {}, 13500, SALDO);
  });
  it("o empréstimo antigo anotado errado: a resposta não promete dinheiro que não volta", async () => {
    await casa(); await diz(`saldo ${SALDO}`); const r = await diz("apaga o wesley, não emprestei nada pra ele", M(tira("Wesley")));
    assert.equal(await saldo(), SALDO); assert.match(r, /O seu saldo não muda/); assert.doesNotMatch(r, /voltam/); await diz("desfazer"); assert.equal(await saldo(), SALDO);
  });
  it("o empréstimo antigo dividido em duas datas continua sendo dinheiro que já tinha saído", async () => {
    await casa(); await diz(`saldo ${SALDO}`); const r = await diz("o wesley me paga 40 dia 20 e 60 dia 10 de janeiro", M(parte("Wesley", "40 2026-12-20; 60 2027-01-10"))); assert.deepEqual((await dela()).emprestimos!.map((e) => e.valor), [40, 60], r); assert.equal(await saldo(), SALDO, r);
  });
  it("uma parte da conta de dezembro, paga em janeiro, sai do saldo de 30/12", async () => {
    const abre = async () => { await casa(); await comecar("2026-12-30"); await diz(`saldo ${SALDO}`); await comecar("2027-01-02"); };
    try {
      await abre(); let r = await diz("paguei 350 do aluguel de dezembro", M(parte("Aluguel", "350 caiu; resto"))); assert.equal(await saldo(), SALDO - 350, r); await diz("desfazer"); assert.equal(await saldo(), SALDO);
      await abre(); r = await diz("paguei 350 do aluguel de dezembro, e o resto pago dia 20 de janeiro", M(parte("Aluguel", "350 caiu; resto 2027-01-20"))); assert.equal(await saldo(), SALDO - 350, r);
      // e a avulsa
      await abre(); await mexe((d) => { d.bills.push({ id: 120, conta: "Marceneiro", valor: 420, month: DEZ, dia: 27, pago: false, tipo: "Fixa", previsto: true, noCartao: false, origem: "whatsapp", createdAt: "2026-12-10T13:00:00.000Z" }); d.saldos.at(-1)!.jaEra!.abertos = [120]; });
      r = await diz("paguei 90 do marceneiro", M(parte("Marceneiro", "90 caiu; resto"))); assert.equal(await saldo(), SALDO - 90, r); await diz("desfazer"); assert.equal(await saldo(), SALDO);
    } finally { await comecar(); }
  });
  it("o que o empréstimo já tinha devolvido: apagado, ou se ela diz que não voltou, o saldo fica", async () => {
    const abre = async () => { await casa(); await mexe((d) => { d.emprestimos![0].devolvido = 45; }); await diz(`saldo ${SALDO}`); };
    await abre(); await diz("o wesley não me devolveu nada", M(L("Wesley", "feito", "nao"))); let r = await diz("[Não voltou]"); assert.equal((await dela()).emprestimos![0].devolvido, 0, r); assert.equal(await saldo(), SALDO, r); await diz("desfazer"); assert.equal(await saldo(), SALDO);
    await abre(); r = await diz("o resto do wesley caiu", M(L("Wesley", "feito", "sim"))); assert.equal((await dela()).emprestimos![0].devolvido, 100, r); assert.equal(await saldo(), SALDO + 55, r); await diz("desfazer"); assert.equal(await saldo(), SALDO);
  });
  it("o plano confere a hora como uma marca do app, e quem guarda é só quem informou o saldo", async () => {
    await casa(); await mexe((d) => { d.saldos = []; }); await diz("o plantão caiu", M(L("Plantão", "feito", "sim"))); await diz("paguei o aluguel", M(L("Aluguel", "feito", "sim")));
    assert.doesNotMatch(JSON.stringify(await dela()), /pagaEm|caiuEm|soubeEm|jaEra/);
  });
});

describe("o pagamento de dívida e o gasto acertados logo depois (#349)", () => {
  const TIA = "D3 Empréstimo da tia", CHE = "D4 Cheque especial", PAGUEI: [string, Lido] = ["mandei 350 pro cheque especial", P(pagou(CHE, "350 pago; resto"))];
  const falta = async (nome: string) => (await dela()).dividas?.find((x) => x.nome === nome)?.saldo;
  /** [o que ela diz, quanto fica devendo no cheque, quanto saiu da conta hoje] */
  const ACERTOS: [string, number, number][] = [["não, foram 320", 1180, 320], ["foi no pix", 1150, 350], ["foi ontem", 1150, 0], ["não, foram 320 no pix ontem", 1180, 0], ["foi no cartão nubank", 1150, 0]];
  for (const [acerta, devendo, saiu] of ACERTOS) it(`"${acerta}": depois do saldo, ele acompanha; com o pagamento de antes do saldo, fica`, async () => {
    for (const antes of [false, true]) {
      await dividas(); if (!antes) await diz(`saldo ${SALDO}`); await diz(...PAGUEI);
      // (o saldo que entra sem passar pela conversa: a última coisa que ela contou continua sendo o pagamento)
      if (antes) { await diz(`saldo ${SALDO}`); await mexe((d) => { d.actions.pop(); }); }
      const r = await diz(acerta, null); assert.deepEqual([await falta("Cheque especial"), await saldo()], [devendo, antes ? SALDO : SALDO - saiu], `${antes}: ${r}`);
      await diz("desfazer"); assert.deepEqual([await falta("Cheque especial"), await saldo()], [1150, antes ? SALDO : SALDO - 350], `${antes}: desfeito`);
      await diz("padaria 29", null); assert.equal(await saldo(), (antes ? SALDO : SALDO - 350) - 29, `${antes}: e o gasto novo sai`);
    }
  });
  it("a quitada com outro valor, e a que 'deixa como tava': só anda com o que saiu depois do saldo", async () => {
    for (const antes of [false, true]) {
      const certo = (v: number) => (antes ? SALDO : SALDO - v), comSaldo = async (...paga: [string, Lido]) => { await dividas(); if (!antes) await diz(`saldo ${SALDO}`); await diz(...paga); if (antes) { await diz(`saldo ${SALDO}`); await mexe((d) => { d.actions.pop(); }); } };
      await comSaldo("quitei a tia com 900", P(N(TIA, "feito", "sim"), N(TIA, "valor", "900"))); assert.match(await diz("não, foram 850", null), /^Troquei/); assert.equal(await saldo(), certo(850)); await diz("desfazer"); assert.equal(await saldo(), certo(900));
      await comSaldo("mandei 270 pra tia", P(pagou(TIA, "270 pago; resto"))); await diz("a dívida da tia deixa como tava", null); assert.deepEqual([await falta("Empréstimo da tia"), await saldo()], [900, SALDO]); await diz("desfazer"); assert.deepEqual([await falta("Empréstimo da tia"), await saldo()], [630, certo(270)]);
    }
  });
  it("trocar uma dívida por outra não mexe no saldo; a parcela nova só sai quando ela paga", async () => {
    await dividas(); await diz(`saldo ${SALDO}`); await diz("troquei o cheque especial por um empréstimo de 1.800 em 9 de 230", P(N(CHE, "feito", "sim"))); await diz("todo dia 15"); assert.deepEqual([await falta("Empréstimo novo"), await saldo()], [1800, SALDO]);
    await diz("paguei o empréstimo novo", P(N("Empréstimo novo", "feito", "sim"))); assert.equal(await saldo(), SALDO - 230); for (const certo of [SALDO, SALDO, SALDO]) { await diz("desfazer"); assert.equal(await saldo(), certo); }
  });
  it("o gasto antigo que era de outra pessoa, e ela vai devolver: já tinha saído; entra quando ela devolve", async () => {
    for (const [f, para, v] of [["o churrasco foi todo da Lia, ela vai me pagar", "210 com Lia", 210], ["metade do churrasco é da Lia, ela vai me pagar", "metade com Lia; metade", 105]] as const) {
      await zerar(); await diz(`saldo ${SALDO}`); await diz(f, M(parte("Churrasco", para))); assert.deepEqual([(await dela()).emprestimos!.map((e) => e.valor), await saldo()], [[v], SALDO], f);
      await diz(`a Lia me devolveu ${v}`, null); assert.equal(await saldo(), SALDO + v); await diz("desfazer"); assert.equal(await saldo(), SALDO); await diz("desfazer"); assert.equal(await saldo(), SALDO);
    }
  });
  it("o gasto de agora acertado na hora: o saldo anda só com o valor certo", async () => {
    for (const [acerta, certo] of [["não, foram 46", SALDO - 46], ["foi no pix", SALDO - 64]] as const) { await zerar(); await diz(`saldo ${SALDO}`); await diz("feira 64", null); await diz(acerta, null); assert.equal(await saldo(), certo, acerta); await diz("desfazer"); assert.equal(await saldo(), SALDO - 64); await diz("desfazer"); assert.equal(await saldo(), SALDO); }
  });
});
