// A frase explica o número que está ali, e nada além dele (contador, 30/12). A pessoa é a de pendente-base.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, gasto, limpo, pessoa, type Doc, type Pessoa } from "./pendente-base";

/** Autônomo: 350 por semana, aluguel de 600 no dia 5 e MEI de 75,90 no dia 20. Ficou o MEI de dezembro; em janeiro, a semana do dia 8. */
const autonomo = (d: Doc) => {
  base({ tudo: true, semComissao: true })(d);
  // (já esperadas, e marcadas por ela dentro do mês)
  const semanas = (m: string, dias: number[], id: number) => dias.map((dia, k) => ganho(id + k, m, `Semana ${k + 1}`, 350, dia, "Recebido", { marcou: true }));
  d.incomes = [...semanas("2026-11", [6, 13, 20, 27], 70), ...semanas("2026-12", [4, 11, 18, 26], 80)];
  d.recurring = [conta(11, "Aluguel", 600, 5, { inicio: "2026-11-01" }), conta(12, "MEI", 75.9, 20, { inicio: "2026-11-01" })];
  d.recurringPaid = [["2026-11", 11], ["2026-11", 12], ["2026-12", 11]].map(([month, recurringId]) => ({ recurringId, month, pago: true }) as never);
  d.bills = [gasto(40, "2026-11", "Mercado", 500, 9), gasto(41, "2026-12", "Mercado", 410, 9)];
};
const janeiro = (d: Doc) => {
  for (const [k, dia] of [2, 8, 15, 22, 29].entries()) d.incomes.push(ganho(90 + k, "2027-01", `Semana ${k + 1}`, 350, dia, dia === 8 ? "Pendente" : "Recebido", dia === 8 ? {} : { marcou: true }));
  for (const id of [11, 12]) d.recurringPaid.push({ recurringId: id, month: "2027-01", pago: true } as never);
  d.bills.push(gasto(42, "2027-01", "Mercado", 90, 6));
};
/** tudo que fala do valor por dia naquele dia: as respostas, os cartões (texto e números), o fim da semana e a tela do mês */
async function tudoQueFala(f: Pessoa, hoje: string): Promise<Record<string, string>> {
  const { getComputed } = await import("../src/lib/repo"), { apertoDoMes, projecaoSaldo, gastandoTexto } = await import("../src/lib/projecao");
  const { cartaoGastar, cartaoHoje } = await import("../src/lib/cartaoConversa"), { dadosSemana, textoSemana } = await import("../src/lib/semana");
  const { doc, ds, c } = await getComputed(hoje), m = c.months.find((v) => v.key === hoje.slice(0, 7))!, a = apertoDoMes(c, m, doc, hoje), p = projecaoSaldo(c, m, doc, hoje), s = dadosSemana(c, hoje, ds, a);
  const out: Record<string, string> = { cartao: JSON.stringify(cartaoGastar(m, 0, hoje, a)), cartaoHoje: JSON.stringify(cartaoHoje(m, hoje, a)), semana: s ? textoSemana(s) : "", previsao: p ? gastandoTexto(p) : "", tela: limpo(await f.mes()) };
  for (const t of ["quanto posso gastar hoje?", "quanto posso gastar?", "posso gastar 50?", "trabalhei hoje, mereço?"]) out[t] = await f.diz(t);
  return out;
}

describe("a frase só cita o que entrou na conta", () => {
  it("autônomo em 31/1: 634,10 não tirou o MEI de dezembro, e dia 31 não é dia de dinheiro", async () => {
    for (const saldo of [false, true]) await pessoa(autonomo, "2026-12-31", async (f) => {
      await f.dia("2027-01-10"); await f.muda(janeiro); await f.dia("2027-01-31");
      // na conta: novembro 224,10 + dezembro 390 + janeiro 634,10 = 1.248,20
      if (saldo) assert.match(await f.diz("saldo 1248,20"), /^Bateu/);
      // ganhos 1.750 − contas 765,90 = 984,10 de livre, menos os 350 que não caíram = 634,10. Com o MEI, 1.172,30 na conta: não é ela que manda.
      // Com o saldo dito hoje, os 984,10 existem mesmo
      const certo = saldo ? 984.1 : 634.1; assert.equal((await f.foto()).porDia, certo);
      const falas = await tudoQueFala(f, "2027-01-31");
      for (const [onde, t] of Object.entries(falas)) {
        assert.doesNotMatch(t, /Tirei também|MEI de dezembro \(R\$/, `${onde}: ${t}`);
        assert.doesNotMatch(t, /cair \(dia 31\)|cair, (?:no )?dia 31|"entra":31|até o dia 31|dia 31, quando/, `${onde}: ${t}`);
      }
      for (const onde of ["quanto posso gastar hoje?", "quanto posso gastar?"]) assert.match(falas[onde], saldo ? /984,10/ : /634,10[\s\S]*Não contei a semana 2 \(R\$ 350,00\)/, `${onde}: ${falas[onde]}`);
    });
  });
  it("quando a conta tirou mesmo, a frase continua", async () => {
    await pessoa(autonomo, "2026-12-31", async (f) => {
      await f.dia("2027-01-10"); await f.muda(janeiro); await f.dia("2027-01-31");
      // 400 na conta − 75,90 = 324,10, menos que os 634,10 do mês
      await f.diz("saldo 400");
      assert.equal((await f.foto()).porDia, 324.1); assert.match(await f.diz("quanto posso gastar?"), /324,10[\s\S]*Tirei também[\s\S]*MEI[\s\S]*75,90/);
    });
  });
  it("sem folga e com livre no mês, o cartão não diz que o mês está no vermelho", async () => {
    // a semana 2 não caiu e a conta está zerada: 984,10 de livre, 0 por dia, e ninguém sabe o dia do próximo dinheiro
    await pessoa(autonomo, "2026-12-31", async (f) => {
      await f.dia("2027-01-10"); await f.muda(janeiro); await f.dia("2027-01-31"); await f.diz("saldo 0");
      const { getComputed } = await import("../src/lib/repo"), { apertoDoMes } = await import("../src/lib/projecao"), { cartaoHoje } = await import("../src/lib/cartaoConversa"), { legendaDoValor } = await import("../src/lib/cartaoZap");
      const { doc, c } = await getComputed("2027-01-31"), m = c.months.find((v) => v.key === "2027-01")!, k = cartaoHoje(m, "2027-01-31", apertoDoMes(c, m, doc, "2027-01-31"));
      assert.deepEqual([k.semFolga, k.entra, legendaDoValor(k)], [true, null, "a conta aperta até o dinheiro cair"]);
      assert.match(await f.diz("quanto posso gastar hoje?"), /não gastar: sem a semana 2, não há folga\. O mês tem R\$ 984,10 livres, contando com esse dinheiro\./);
    });
  });
});

describe("o mesmo dinheiro numa linha só, em 30 e 31/12", () => {
  it("a comissão de novembro está no \"Saldo do mês anterior\": não aparece de novo, e o quadro não diz que ela está fora do livre", async () => {
    await pessoa(base({ tudo: true, mexe: (d) => { d.incomes.push(ganho(20, "2026-11", "Comissão", 640.25, 26, "Pendente"), ganho(21, "2026-12", "Saldo do mês anterior", 0, null, "Pendente", { tipo: "Saldo anterior", auto: true, ganhoManual: null })); } }), "2026-12-30", async (f) => {
      for (const dia of ["2026-12-30", "2026-12-31"]) {
        await f.dia(dia); const r = await f.diz("o que falta receber?");
        assert.equal(r.split("640,25").length - 1 <= 2, true, r); assert.doesNotMatch(r, /De novembro/, r);
        const { getComputed } = await import("../src/lib/repo"), { c } = await getComputed(dia), dez = c.months.find((v) => v.key === "2026-12")!;
        assert.equal(dez.incomes.filter((i) => Math.abs(i.falta - 640.25) < 0.005).length, 1, dia);
        const q = await f.quadro(); assert.doesNotMatch(q, /de novembro[^.]*fora do livre|Fora do livre[^.]*640,25/i, q);
        const ag = limpo(await f.agenda()); assert.equal(ag.split("640,25").length - 1 <= 1, true, ag);
      }
    });
  });
});

it("em 20/1, o próximo dinheiro é o de fevereiro: o dia leva o mês, e não se confunde com o salário do dia 5 que não caiu", async () => {
  await pessoa(base({ tudo: true, semComissao: true }), "2026-12-31", async (f) => {
    await f.dia("2027-01-10"); await f.diz("paguei a luz"); await f.dia("2027-01-20"); await f.diz("paguei a internet"); await f.diz("saldo 800");
    assert.equal((await f.foto()).porDia, 50); // 800 em 16 dias: 12 de janeiro e 4 de fevereiro
    const falas: Record<string, string> = { ...await tudoQueFala(f, "2027-01-20"), resumo: await f.diz("resumo"), semanaDita: await f.diz("resumo da semana"), saldo: await f.diz("como fica meu saldo até o fim do mês?") };
    for (const [onde, t] of Object.entries(falas)) assert.doesNotMatch(t, /cair,? \(?dia 5(?! de fevereiro)|"entra":5/, `${onde}: ${t}`);
    for (const onde of ["quanto posso gastar hoje?", "quanto posso gastar?", "semana", "previsao", "resumo", "semanaDita", "saldo"]) assert.match(falas[onde], /dia 5 de fevereiro/, `${onde}: ${falas[onde]}`);
    assert.match(falas.cartao, /"entra":"5 de fevereiro"/); assert.match(falas["quanto posso gastar hoje?"], /salário \(R\$ 3\.000,00\), que era para o dia 5\./);
  });
  // no mesmo mês, o dia vai sozinho; e quem pergunta em dezembro por um dia de janeiro lê o mês
  const { diaDeCair } = await import("../src/lib/projecao");
  assert.deepEqual([diaDeCair({ entra: 20 }, "2027-01-12"), diaDeCair({ entra: 5, proximoMes: true }, "2026-12-20"), diaDeCair({ entra: 8 }, "2027-01-02", "2026-12-31"), diaDeCair({ entra: 31, semData: true }, "2027-01-12"), diaDeCair(null, "2027-01-12")], [20, "5 de janeiro", "8 de janeiro", null, null]);
});
