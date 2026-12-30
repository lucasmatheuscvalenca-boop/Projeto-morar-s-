// O saldo do banco é o que existe (conta do contador, 30/12): o recebimento que ela não marcou não soma nem tira dele; quando ela diz o
// dia, e ele é depois do saldo, soma; e o "desfazer" devolve o saldo de antes, também quando uma parte já tinha caído.
// Eva: salário de 3.200 no dia 5, aluguel de 900 no dia 10 e internet de 100 no dia 20. Em dezembro sobram 260: 3.200 − 1.000 − 1.940.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, limpo, pessoa, type Doc, type Pessoa } from "./pendente-base";

const eva = (mais: (d: Doc) => void = () => {}) => base({ tudo: true, semComissao: true, mexe: (d) => {
  for (const i of d.incomes) i.ganhoManual = 3200;
  d.recurring = [conta(11, "Aluguel", 900, 10), conta(12, "Internet", 100, 20)];
  for (const b of d.bills) b.valor = b.month === "2026-12" ? 1940 : 2200;
  mais(d);
} });
const comComissao = eva((d) => { d.incomes.push(ganho(9, "2026-12", "Comissão", 800, 22, "Pendente")); });
/** nunca marcou nenhum recebimento */
const nunca = eva((d) => { for (const i of d.incomes) i.status = "Pendente"; });
const HOJE = "quanto posso gastar hoje?", TENIS = "posso comprar um tênis de 300?", FIM = "como fica meu saldo até o fim do mês?";
const saldo = async (f: Pessoa) => (await f.foto()).saldo;
type Passo = [dia: string, fala: string];
const vive = (ini: (d: Doc) => void, passos: Passo[], fn: (f: Pessoa, ultima: string) => Promise<void>) => pessoa(ini, "2026-12-31", async (f) => {
  let hoje = "2026-12-31", r = "";
  for (const [dia, fala] of passos) { if (dia !== hoje) { await f.dia(dia); hoje = dia; } r = await f.diz(fala); }
  await fn(f, r);
});

describe("o salário do dia 5 sem marcar, e o saldo que ela mandou", () => {
  it("saldo de 3.460 em 6/1: 82,00 por dia, o mesmo de depois de \"recebi o salário\"", async () => {
    // (3.460 − 1.000) ÷ 30 = 82,00: de 6/1 a 4/2, véspera do salário de fevereiro
    for (const antes of [true, false]) await vive(eva(), [...(antes ? [["2026-12-31", "saldo 260"] as Passo] : []), ["2027-01-06", "saldo 3460"]], async (f, s) => {
      assert.doesNotMatch(s, /já tem destino/, s);
      const x = await f.foto(); assert.deepEqual([x.saldo, x.porDia, x.livre], [3460, 82, 2200], String(antes));
      assert.equal(x.previsao!.fim, 410); // 3.460 − 1.000 − 25 dias de 82
      const r = await f.diz(HOJE); assert.match(r, /R\$ 82,00/, r); assert.doesNotMatch(r, /R\$ 0,00|já tem destino/, r);
      assert.match(limpo(await f.mes()), /82,00/);
      await f.diz("recebi o salário"); const y = await f.foto(); assert.deepEqual([y.saldo, y.porDia], [3460, 82]);
    });
  });
  it("com 8.000 no banco, dito antes ou depois do dia 5: o livre do mês cabe na conta", async () => {
    // na conta sobram 7.000 depois das contas, para 28 dias (250,00); o livre do mês é menor: 2.200 ÷ 24 = 91,67
    for (const dia of ["2026-12-31", "2027-01-08"]) await vive(eva(), [[dia, "saldo 8000"]], async (f) => {
      await f.dia("2027-01-08"); const x = await f.foto(); assert.deepEqual([x.saldo, x.porDia], [8000, 91.67], dia);
      assert.match(await f.diz(HOJE), /R\$ 91,67/); assert.match(await f.diz(TENIS), /^Cabe/);
      assert.equal(x.previsao!.fim, 4800); // 8.000 − 1.000 − 2.200 (o livre do mês)
    });
  });
  it("o que não caiu continua sem contar: vale só o que existe, até o fim do mês", async () => {
    // 260 na conta e 1.000 de contas: nada. O saldo é de antes do dia 5
    await vive(eva(), [["2026-12-31", "saldo 260"]], async (f) => { await f.dia("2027-01-08"); assert.equal((await f.foto()).porDia, 0); assert.match(await f.diz(HOJE), /Não contei o salário \(R\$ 3\.200,00\)/); });
    // 1.500 na conta, mais 500 de um freela no dia 10, menos 1.000 de contas: 1.000 em 24 dias
    await vive(eva(), [["2027-01-08", "saldo 1500"]], async (f) => {
      await f.muda((d) => { d.incomes.push(ganho(50, "2027-01", "Freela", 500, 10, "Pendente")); });
      assert.equal((await f.foto()).porDia, 41.67);
    });
  });
});

describe("ela disse o dia, e ele é depois do saldo: soma", () => {
  it("o salário: 5.000 em 5/1, e caiu em 6/1", async () => {
    for (const fala of ["recebi o salário hoje", "o salário caiu hoje", "caiu o salário agora", "recebi o salário dia 6", "recebi o salário dia 6/1", "recebi 3200 de salário hoje"])
      await vive(eva(), [["2026-12-31", "saldo 5000"], ["2027-01-05", "saldo 5000"], ["2027-01-06", fala]], async (f, r) => {
        assert.doesNotMatch(r, /Não somei/, `${fala}: ${r}`); assert.equal(await saldo(f), 8200, fala);
        await f.diz("desfazer"); assert.equal(await saldo(f), 5000, fala);
      });
  });
  it("sem dizer o dia, ou com um dia de antes do saldo: o dinheiro já estava nele", async () => {
    for (const fala of ["recebi o salário", "recebi o salário ontem", "recebi o salário\ngastei 25 no mercado hoje"])
      await vive(eva(), [["2026-12-31", "saldo 1800"], ["2027-01-05", "saldo 5000"], ["2027-01-06", fala]], async (f, r) => { assert.match(r, /Não somei o salário/, `${fala}: ${r}`); assert.equal(await saldo(f), /25/.test(fala) ? 4975 : 5000, fala); });
  });
  it("no dia do saldo, \"hoje\" não diz se foi antes ou depois: vale o que veio a mais nele", async () => {
    await vive(eva(), [["2026-12-31", "saldo 260"], ["2027-01-06", "saldo 3460"], ["2027-01-06", "recebi o salário hoje"]], async (f) => assert.equal(await saldo(f), 3460));
    await vive(eva(), [["2026-12-31", "saldo 260"], ["2027-01-06", "saldo 260"], ["2027-01-06", "recebi o salário hoje"]], async (f) => assert.equal(await saldo(f), 3460));
  });
  it("a comissão de dezembro: 1.060 em 31/12, e caiu em 8/1", async () => {
    for (const fala of ["recebi a comissão hoje", "a comissão de dezembro caiu hoje", "recebi a comissão dia 8", "a comissão caiu dia 8 de janeiro", "recebi 800 da comissão hoje"])
      await vive(comComissao, [["2026-12-31", "saldo 1060"], ["2027-01-08", fala]], async (f, r) => {
        assert.doesNotMatch(r, /Não somei|ainda em dezembro/, `${fala}: ${r}`); assert.equal(await saldo(f), 1860, fala);
        assert.equal((await f.ler()).incomes.find((i) => i.id === 9)!.month, "2027-01", fala);
      });
  });
  it("respondendo ao app: \"caiu hoje\", e o valor sem dizer de quê", async () => {
    await vive(eva(), [["2026-12-31", "saldo 5000"], ["2027-01-05", "saldo 5000"]], async (f) => {
      await f.dia("2027-01-06"); await f.muda((d) => { d.esperando = { nome: "", entrada: false, um: ["recebi o salário"], em: new Date().toISOString() } as never; });
      await f.diz("caiu hoje"); assert.equal(await saldo(f), 8200);
    });
    await vive(comComissao, [["2026-12-31", "saldo 1060"], ["2027-01-08", "caiu 800 hoje"]], async (f, r) => {
      if (/De onde|Esse é|Esses são/i.test(r)) r = await f.diz("a comissão");
      assert.equal(await saldo(f), 1860, r);
    });
  });
});

describe("\"desfazer\", quando uma parte já tinha caído antes do saldo", () => {
  it("o salário: o saldo volta a ser o que ela disse", async () => {
    // 1.000 em 5/1; o saldo de 8/1 (3.460) já tem os 3.200 inteiros
    await vive(eva(), [["2026-12-31", "saldo 260"], ["2027-01-05", "recebi 1000 do salário"], ["2027-01-08", "saldo 3460"], ["2027-01-08", "recebi o salário"]], async (f, r) => {
      assert.match(r, /Não somei o salário/, r); assert.equal(await saldo(f), 3460);
      await f.diz("desfazer"); assert.equal(await saldo(f), 3460);
      await f.dia("2027-01-09"); assert.match(await f.diz("saldo 3460"), /É o valor do salário, que aqui ainda não caiu/);
      await f.diz("recebi o salário"); assert.equal(await saldo(f), 3460); assert.match(await f.diz("saldo 3460"), /Bateu/);
    });
  });
  it("a comissão de dezembro, na virada", async () => {
    // 260 em 31/12; caem 300 em 2/1; o saldo de 4/1 (1.060) já tem os 800 inteiros
    await vive(comComissao, [["2026-12-31", "saldo 260"], ["2027-01-02", "recebi 300 da comissão"], ["2027-01-04", "saldo 1060"], ["2027-01-04", "recebi o resto da comissão"]], async (f) => {
      assert.equal(await saldo(f), 1060); await f.diz("desfazer"); assert.equal(await saldo(f), 1060);
    });
  });
  it("uma parte dentro do saldo, outra depois, e o \"põe no saldo\": cada \"desfazer\" volta uma", async () => {
    await vive(eva(), [["2026-12-31", "saldo 260"], ["2027-01-05", "saldo 1260"], ["2027-01-05", "recebi 1000 do salário"]], async (f) => {
      assert.equal(await saldo(f), 1260);
      await f.dia("2027-01-06"); await f.diz("recebi 2200 do salário hoje"); assert.equal(await saldo(f), 3460);
      await f.diz("desfazer"); assert.equal(await saldo(f), 1260);
      await f.diz("põe no saldo"); assert.equal(await saldo(f), 2260); await f.diz("desfazer"); assert.equal(await saldo(f), 1260);
      await f.diz("desfazer"); assert.equal(await saldo(f), 1260);
    });
  });
});

describe("quem nunca marca recebimento", () => {
  const CONTEI = "Contei o salário (R$ 3.200,00), que era para dia 5 e você não me confirmou.";
  it("do dia 6 ao fim do mês o app segue contando com o dinheiro, e diz", async () => {
    // o livre de janeiro, 3.200 − 1.000 = 2.200, pelos dias que faltam
    for (const [dia, certo] of [["2027-01-05", 81.48], ["2027-01-06", 84.62], ["2027-01-15", 129.41], ["2027-01-31", 2200]] as const) await pessoa(nunca, "2026-12-31", async (f) => {
      await f.dia(dia); assert.equal((await f.foto()).porDia, certo, dia);
      const r = await f.diz(HOJE); assert.equal(r.includes(CONTEI), dia > "2027-01-05", `${dia}: ${r}`); assert.doesNotMatch(r, /Não contei/, r);
    });
  });
  it("também no resumo, no que quem conversa lê e com um saldo de antes do dia 5", async () => {
    await vive(nunca, [["2026-12-31", "saldo 260"]], async (f) => {
      await f.dia("2027-01-08"); const x = await f.foto(); assert.equal(x.porDia, 91.67); // 2.200 ÷ 24
      assert.ok((await f.diz("resumo")).includes(CONTEI)); assert.ok((await f.diz(FIM)).includes(CONTEI)); assert.match(await f.quadro(), /contado no livre e no por dia, sem ela ter confirmado/i);
    });
  });
  it("disse o saldo no dia 5 ou depois: vale o que existe", async () => {
    await vive(nunca, [["2027-01-06", "saldo 3460"]], async (f) => { assert.equal((await f.foto()).porDia, 82); assert.ok(!(await f.diz(HOJE)).includes("Contei o salário")); });
    await vive(nunca, [["2027-01-08", "saldo 0"]], async (f) => { assert.equal((await f.foto()).porDia, 0); });
  });
  it("respondeu que não caiu: não conta mais. Anotou outro dinheiro: segue contando", async () => {
    await pessoa(nunca, "2026-12-31", async (f) => {
      await f.dia("2027-01-06"); await f.muda((d) => { d.esperando = { nome: "", entrada: false, um: ["recebi o salário"], em: new Date().toISOString() } as never; });
      const r = await f.diz("ainda não"); assert.match(r, /Tudo bem\. Quando cair, é só me contar\./, r); assert.equal((await f.foto()).porDia, 0);
      assert.match(await f.diz(HOJE), /Não contei o salário/);
      await f.diz("desfazer"); assert.equal((await f.foto()).porDia, 84.62);
    });
    await pessoa(nunca, "2026-12-31", async (f) => { await f.dia("2027-01-06"); await f.diz("recebi 100 de freela"); assert.equal((await f.foto()).porDia, 88.46); /* 2.300 ÷ 26 */ assert.ok((await f.diz(HOJE)).includes(CONTEI)); });
  });
});
