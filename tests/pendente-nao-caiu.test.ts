// "O salário ainda não caiu", dito sem o app perguntar (revisor, 30/12): para de contar na hora, igual à resposta da pergunta. A pessoa é a de
// pendente-base.ts, que nunca marcou recebimento: salário de 3.000 no dia 5, luz de 200 e internet de 100. O livre de janeiro é 2.700.
// Só vale quando a frase diz UM ganho esperado pelo nome e nega que ele caiu; na dúvida, nada muda (terceira volta do revisor).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

const nunca = (mexe: (d: Doc) => void = () => {}) => base({ tudo: true, semComissao: true, mexe: (d) => { for (const i of d.incomes) i.status = "Pendente"; mexe(d); } });
const comJoao = nunca((d) => { d.incomes.push(ganho(20, "2027-01", "Aluguel do João", 300, 4, "Pendente")); });
const HOJE = "quanto posso gastar hoje?", CONTEI = /(?<!Não c|c)Contei [^\n]*o salário/, NAO = /Não contei [^\n]*o salário/;
const em = (dia: string, fn: (f: Pessoa) => Promise<void>, ini = nunca()) => pessoa(ini, "2026-12-31", async (f) => { await f.dia(dia); await fn(f); });
const LEU = { resposta: "Poxa, vamos com calma até ele cair." };

describe("para de contar na hora", () => {
  it("cada jeito de dizer, com e sem quem lê: o por dia cai, a resposta seguinte diz \"Não contei\", e desfazer volta", async () => {
    for (const fala of ["o salário ainda não caiu", "Meu salário atrasou", "meu salário ainda não caiu!", "não recebi o salário ainda", "nada ainda do salário"])
      for (const leu of [null, LEU]) await em("2027-01-06", async (f) => {
        assert.equal((await f.foto()).porDia, 103.85); assert.match(await f.diz(HOJE), CONTEI); // 2.700 ÷ 26
        const r = await f.diz(fala, leu); assert.match(r, leu ? /^Poxa, vamos com calma até ele cair\.$/ : /segura até ele cair|^Tudo bem\. Quando cair, é só me contar\.$/, `${fala}: ${r}`);
        assert.equal((await f.foto()).porDia, 0, fala); const h = await f.diz(HOJE); assert.match(h, NAO, h); assert.doesNotMatch(h, CONTEI, h); assert.match(await f.quadro(), /Salário R\$ 3\.000,00, dia 5\/1\. Não conte/);
        await f.diz("desfazer"); assert.equal((await f.foto()).porDia, 103.85, `desfazer, ${fala}`); assert.match(await f.diz(HOJE), CONTEI);
      });
  });
  it("e quando cai, volta", async () => {
    await em("2027-01-06", async (f) => { await f.diz("o salário ainda não caiu"); await f.dia("2027-01-08"); assert.equal((await f.foto()).porDia, 0); await f.diz("recebi o salário"); const h = await f.diz(HOJE); assert.doesNotMatch(h, /[Cc]ontei/, h); assert.equal((await f.ler()).incomes.find((i) => i.month === "2027-01" && i.descricao === "Salário")!.status, "Recebido"); });
  });
  it("\"o João ainda não me pagou\": só o dele", async () => {
    for (const leu of [null, LEU]) await em("2027-01-06", async (f) => {
      assert.equal((await f.foto()).porDia, 115.38); await f.diz("o João ainda não me pagou", leu); assert.equal((await f.foto()).porDia, 103.85); // 3.000 ÷ 26, e sem os 300
      const h = await f.diz(HOJE); assert.match(h, /Contei o salário/); assert.match(h, /Não contei o aluguel do João/);
    }, comJoao);
  });
  it("com pergunta junto, a resposta já é a do número novo", async () => {
    await em("2027-01-06", async (f) => { const r = await f.diz("o salário ainda não caiu, quanto posso gastar hoje?"); assert.match(r, NAO, r); assert.doesNotMatch(r, /103,85/, r); });
  });
  it("quem leu respondeu com o por dia de antes: sai a resposta do app, sem esse número", async () => {
    for (const resposta of ["Poxa. Mesmo assim, hoje dá R$ 103,85.", "Calma: são R$ 103,85 por dia até o fim do mês."]) await em("2027-01-06", async (f) => {
      const r = await f.diz("o salário ainda não caiu", { resposta }); assert.match(r, /segura até ele cair/, r); assert.doesNotMatch(r, /103,85/, r); assert.equal((await f.foto()).porDia, 0);
    });
  });
  it("no próprio dia 5, e \"vai atrasar\" dito antes dele", async () => {
    await em("2027-01-05", async (f) => { await f.diz("o salário ainda não caiu"); assert.equal((await f.foto()).porDia, 0); assert.match(await f.diz(HOJE), NAO); assert.match(await f.quadro(), /Salário R\$ 3\.000,00, dia 5\/1\. Não conte/); });
    await em("2027-01-04", async (f) => { await f.diz("o salário vai atrasar"); await f.dia("2027-01-06"); assert.equal((await f.foto()).porDia, 0); assert.match(await f.diz(HOJE), NAO); });
  });
});

// três esperados, e uma conta que também se chama aluguel
const TRES = nunca((d) => {
  d.incomes.push(ganho(20, "2027-01", "Aluguel do João", 300, 4, "Pendente"), ganho(21, "2027-01", "Comissão", 200, 3, "Pendente", { tipo: "Comissão" }), ganho(22, "2027-01", "Freela 2 do site", 150, 2, "Pendente"));
  d.recurring.push({ ...d.recurring[0], id: 14, conta: "Aluguel", dia: 25 });
});
const PARA: [de: string, falas: string[]][] = [
  ["Salário", ["o salário ainda não caiu", "salario ainda n caiu", "meu salário, nada ainda", "nada ainda do salário", "ainda nada do salário", "não caiu nada do salário ainda", "ainda não me pagaram o salário", "a empresa ainda não pagou o salário", "o salário não caiu na conta", "o salário de janeiro ainda não caiu", "poxa, o salário não caiu hoje", "não caiu ainda, o salário", "o salário tá atrasado", "o salário vai atrasar", "o ordenado ainda não caiu", "o salário não caiu, quanto posso gastar?", "gastei 30 no mercado e o salário ainda não caiu", "a comissão caiu, mas o salário não caiu", "a luz veio 200 e o salário não caiu", "Não caiu o salário. O que eu faço?"]],
  ["Comissão", ["a comissão ainda não caiu", "minha comissão atrasou"]],
  ["Aluguel do João", ["o João ainda não me pagou", "o João não pagou o aluguel", "o aluguel do João não caiu"]],
  ["Freela 2 do site", ["o freela 2 do site não caiu"]],
];
const NAO_MEXE = [
  // não diz de qual
  "nada ainda", "hoje nada ainda", "nada ainda hoje", "nada por enquanto", "não entrou nada hoje", "caiu nada", "não caiu nada ainda", "ainda não recebi", "ainda não me pagaram", "a empresa ainda não depositou", "não caiu tudo", "essa semana não caiu nada",
  // diz que caiu
  "o salário não caiu ontem, caiu hoje", "o salário não caiu no Nubank, caiu no Inter", "o salário caiu, não veio atrasado", "o salário caiu e não veio desconto", "não atrasou, o salário caiu", "o salário não caiu mas já tá na conta", "o salário não caiu inteiro", "o salário não veio, veio só metade", "o salário não atrasou", "o salário não tá atrasado",
  // é de outra coisa
  "ainda não gastei nada", "ainda não gastei nada do salário", "o João não me pagou o almoço", "o João não me pagou de volta", "o João não veio hoje", "o Bruno não me pagou", "o aluguel atrasou", "o site não entrou", "o salário não veio com o aumento", "não veio o desconto no salário", "a luz ainda não veio", "minha encomenda atrasou", "não recebi o cartão novo",
  // é de outra pessoa ou de outro mês
  "o salário do meu marido não caiu", "o salário da minha mãe atrasou", "o salário de novembro não caiu", "a comissão do Pedro não caiu", "todo mês o salário atrasa",
  // pergunta ou supõe
  "o salário já caiu?", "o salário não caiu?", "o salário não caiu, né?", "será que o salário não caiu", "se o salário não caiu eu ligo lá", "acho que o salário não caiu",
];
describe("a frase diz UM ganho pelo nome, e nega que ele caiu", () => {
  it("para de contar esse, e só ele", async () => {
    for (const [de, falas] of PARA) for (const fala of falas) for (const leu of [null, LEU]) await em("2027-01-06", async (f) => {
      await f.diz(fala, leu); const d = await f.ler(), janeiro = d.incomes.filter((i) => i.month === "2027-01" && d.aindaDevo && `inc:${i.id}` in d.aindaDevo);
      assert.deepEqual(janeiro.map((i) => i.descricao), [de], fala); assert.equal(janeiro[0].status, "Pendente", fala);
    }, TRES);
  });
  it("na dúvida, nada muda: nem o que está anotado, nem o por dia", async () => {
    for (const fala of NAO_MEXE) for (const leu of [null, LEU]) await em("2027-01-06", async (f) => {
      const antes = (await f.foto()).porDia; await f.diz(fala, leu); assert.equal((await f.ler()).aindaDevo, undefined, fala); assert.equal((await f.foto()).porDia, antes, fala);
    }, TRES);
  });
  it("\"veio\", \"chegou\" e \"atrasou\" também são de gente e de coisa: com um nome assim, só \"não caiu\", \"não pagou\" e \"não depositou\"", async () => {
    const NOMES = ["João", "Uber", "Bolsa", "Presente"], ini = nunca((d) => { d.incomes.push(...["Pensão da Bia", ...NOMES].map((n, k) => ganho(20 + k, "2027-01", n, 300, 4, "Pendente"))); });
    const guarda = (fala: string, de: string[]) => em("2027-01-06", async (f) => { await f.diz(fala); const d = await f.ler(); assert.deepEqual(d.incomes.filter((i) => `inc:${i.id}` in (d.aindaDevo ?? {})).map((i) => i.descricao), de, fala); }, ini);
    for (const n of NOMES) { for (const x of ["não veio hoje", "atrasou", "não chegou", "ainda não chegou"]) await guarda(`o ${n} ${x}`, []); for (const x of ["não caiu", "não pagou", "ainda não depositou"]) await guarda(`o ${n} ${x}`, [n]); }
    for (const x of ["não veio", "atrasou", "não chegou"]) { await guarda(`a pensão ${x}`, ["Pensão da Bia"]); await guarda(`o salário ${x}`, ["Salário"]); }
  });
  it("\"nada ainda\" segue valendo como resposta, quando a pergunta era se o dinheiro caiu", async () => {
    await em("2027-01-06", async (f) => {
      await f.muda((d) => { d.esperando = { nome: "Salário", entrada: true, em: new Date().toISOString() } as never; }); await f.diz("nada ainda"); assert.equal((await f.foto()).porDia, 0);
    });
  });
  it("se o João também deve a ela, pode ser disso", async () => {
    await em("2027-01-06", async (f) => { await f.diz("emprestei 50 pro João"); await f.diz("o João ainda não me pagou"); assert.equal((await f.ler()).aindaDevo, undefined); }, comJoao);
  });
});

describe("o dia novo encerra o \"não caiu\", e desfazer devolve", () => {
  const marca = base({ tudo: true, semComissao: true }), naTela = (dia: string, mais: Record<string, string> = {}) => async (f: Pessoa) => {
    const acoes = await import("../src/app/actions"), i = (await f.ler()).incomes.find((x) => x.month === "2027-01" && x.descricao === "Salário")!, c = new FormData();
    for (const [k, v] of Object.entries({ id: String(i.id), month: i.month, descricao: i.descricao, tipo: i.tipo, ganhoManual: "3000", status: "Pendente", dia, ...mais })) c.set(k, v);
    await acoes.saveIncomeAction(c);
  };
  it("dito ou mudado na tela: no dia 9, o de sempre; depois, quem nunca marca segue com ele, e quem marca, não", async () => {
    for (const muda of [(f: Pessoa) => f.diz("o salário só cai dia 9"), naTela("9")]) for (const [ini, depois] of [[nunca(), [122.73, 225, 2700]], [marca, [0, 0, 0]]] as const) await em("2027-01-05", async (f) => {
      await f.diz("o salário ainda não caiu"); assert.equal((await f.foto()).porDia, 0); await muda(f); assert.equal((await f.ler()).aindaDevo, undefined);
      await f.dia("2027-01-09"); assert.equal((await f.foto()).porDia, 117.39); // 2.700 ÷ 23
      for (const [n, dia] of ["10", "20", "31"].entries()) { await f.dia(`2027-01-${dia}`); assert.equal((await f.foto()).porDia, depois[n], `${dia}/1`); }
    }, ini);
  });
  it("dito de qualquer jeito, com e sem quem lê: \"vou receber\", \"recebo\", \"cai\", \"entra\", \"me pagam\", \"vão me pagar\" (contador, 30/12)", async () => {
    const JEITOS = ["NOME só cai dia 9", "vou receber NOME dia 9", "recebo NOME dia 9", "NOME cai dia 9", "NOME vai cair dia 9", "NOME entra dia 9", "NOME vai entrar dia 9", "me pagam NOME dia 9", "vão me pagar NOME dia 9", "dia 9 eu vou receber NOME", "vai cair dia 9, NOME", "vou receber NOME no dia 9 de janeiro"];
    for (const [nome, i] of [["o salário", "Salário"], ["o meu salário", "Salário"], ["a comissão", "Comissão"], ["o aluguel do João", "Aluguel do João"]] as const) for (const jeito of [...JEITOS, ...(i === "Salário" ? ["a empresa vai pagar NOME dia 9", "NOME vai ser dia 9", "não caiu ainda, vou receber NOME dia 9"] : [])]) for (const leu of [null, { resposta: "Combinado!" }]) await em("2027-01-05", async (f) => {
      const fala = jeito.replace("NOME", nome), ver = async () => { const d = await f.ler(), x = d.incomes.find((y) => y.month === "2027-01" && y.descricao === i)!; return [x.dia, x.status, `inc:${x.id}` in (d.aindaDevo ?? {})]; };
      await f.diz(`${nome} ainda não caiu`); const era = await ver(); assert.equal(era[2], true, fala); await f.diz(fala, leu); assert.deepEqual(await ver(), [9, "Pendente", false], `${fala} ${leu ? "(conversou)" : ""}`);
      await f.diz("desfazer"); assert.deepEqual(await ver(), era, fala);
    }, TRES);
    await em("2027-01-05", async (f) => { await f.diz("o salário ainda não caiu"); assert.equal((await f.foto()).porDia, 0); await f.diz("vou receber o salário dia 9"); await f.dia("2027-01-09"); assert.equal((await f.foto()).porDia, 117.39); }); // 2.700 ÷ 23
  });
  it("o salário que já caiu em parte: o dia novo não vai parar no de fevereiro (revisor, 30/12)", async () => {
    const leu = { resposta: "Combinado." }, casos = [["vou receber o salário dia 20", null], ["vou receber o salário dia 20", leu], ["o salário vai cair dia 20", null], ["o salário vai cair dia 20", leu], ["recebo o salário dia 20", leu], ["o salário cai dia 20", leu]] as const;
    for (const parte of ["recebi 1000 do salário", "caiu 1500 do salário"]) for (const [fala, saida] of casos) await em("2027-01-06", async (f) => {
      await f.diz(parte); const ver = async () => [(await f.foto()).porDia, (await f.ler()).incomes.filter((i) => i.month >= "2027-01" && !i.auto).map((i) => [i.descricao, i.month, i.dia, i.status, i.valorRecebido, i.adiou])], era = await ver();
      assert.equal(era[0], parte.includes("1000") ? 26.67 : 43.33); // 100 de dezembro + 1.000 (ou 1.500) − 300 de janeiro, em 30 dias (até 5/2)
      await f.diz(fala, saida); assert.deepEqual(await ver(), era, `${parte}, ${fala}, ${saida ? "com" : "sem"} quem lê`);
    }, marca);
  });
  it("e só quando diz o dia de um deles: pergunta, dois juntos, de outra pessoa, de outra coisa, dia que passou, não mudam nada", async () => {
    for (const fala of ["vou receber o salário dia 9?", "quando vou receber o salário?", "vou receber o salário do meu marido dia 9", "quando eu receber o salário dia 9 pago a luz", "vou receber o salário e a comissão dia 9", "vou receber dia 9", "recebo dia 9", "quero receber o salário dia 9", "vou receber o salário dia 3", "vou receber o salário todo dia 9", "se eu receber o salário dia 9 dá?", "o aluguel vai sair dia 9", "o João vem dia 9", "vou receber o João dia 9"]) for (const leu of [null, { resposta: "Certo!" }]) await em("2027-01-05", async (f) => {
      const ver = async () => (await f.ler()).incomes.filter((i) => i.month >= "2027-01" && !i.auto).map((i) => [i.descricao, i.month, i.dia]); const era = await ver(); await f.diz("o salário ainda não caiu"); await f.diz(fala, leu); assert.deepEqual(await ver(), era, fala); assert.ok((await f.ler()).aindaDevo, fala);
    }, TRES);
  });
  it("desfazer o dia novo, a marca ou a exclusão traz o \"não caiu\" de volta; mudar só o valor não encerra", async () => {
    const { ops } = await import("../src/lib/repo");
    const id = async (f: Pessoa) => (await f.ler()).incomes.find((x) => x.month === "2027-01" && x.descricao === "Salário")!.id;
    for (const muda of [(f: Pessoa) => f.diz("o salário só cai dia 9"), naTela("9"), (f: Pessoa) => f.diz("recebi o salário"), naTela("5", { status: "Recebido" }), async (f: Pessoa) => { const k = await id(f); await f.muda((d) => { ops.log(d, "app", "Ganho excluído", ops.deleteIncome(d, k)); }); }, async (f: Pessoa) => { const k = await id(f); await f.muda((d) => { ops.log(d, "app", "Passado para fevereiro", ops.moverGanho(d, k, "2027-02")); }); }]) await em("2027-01-06", async (f) => {
      await f.diz("o salário ainda não caiu"); const era = (await f.ler()).aindaDevo; assert.deepEqual(Object.keys(era!), [`inc:${await id(f)}`]);
      await muda(f); assert.equal((await f.ler()).aindaDevo, undefined); await f.diz("desfazer"); assert.deepEqual((await f.ler()).aindaDevo, era); assert.equal((await f.foto()).porDia, 0);
    });
    await em("2027-01-06", async (f) => { await f.diz("o salário ainda não caiu"); await naTela("5", { ganhoManual: "3100" })(f); assert.ok((await f.ler()).aindaDevo); assert.equal((await f.foto()).porDia, 0); });
  });
});

describe("desfazer devolve quando a conta foi marcada", () => {
  // só a luz foi paga, e dentro de dezembro: é ela que diz que a pessoa marca o que paga
  const soLuz = base({ semComissao: true });
  it("a luz de dezembro, desmarcada por engano em 2/1", async () => {
    await pessoa(soLuz, "2026-12-30", async (f) => {
      await f.dia("2027-01-02"); const antes = (await f.foto()).porDia, paga = (await f.ler()).recurringPaid; assert.equal(antes, 33.33); // (200 na conta − 100 da internet de dezembro) ÷ 3 dias até o salário
      await f.diz("não paguei a luz de dezembro"); assert.deepEqual([(await f.foto()).saldo, (await f.foto()).porDia], [400, antes]); // volta para a conta, e sai de novo como em aberto: (400 − 300) ÷ 3
      await f.diz("desfazer"); assert.equal((await f.foto()).porDia, antes); assert.deepEqual((await f.ler()).recurringPaid, paga);
    });
  });
  it("a fatura, inteira ou em parte, e a conta fixa que ela encerrou", async () => {
    const { ops } = await import("../src/lib/repo");
    await pessoa(soLuz, "2026-12-30", async (f) => {
      await f.muda((d) => { ops.setFaturaPaga(d, "2026-12", true); ops.setFaturaParcial(d, "2026-11", 50); }); await f.dia("2027-01-02");
      for (const muda of [(d: Doc) => ops.setFaturaPaga(d, "2026-12", false), (d: Doc) => ops.setFaturaParcial(d, "2026-11", 0), (d: Doc) => ops.setFaturaPaga(d, "2026-10", true), (d: Doc) => ops.encerrarFixa(d, 11, "2027-01", "2026-11")]) {
        const antes = await f.ler(); await f.muda((d) => { ops.log(d, "app", "teste", muda(d)); }); await f.muda((d) => { ops.undoLast(d); }); const agora = await f.ler();
        for (const k of ["faturasPagas", "faturasParciais", "faturasDepois"] as const) assert.deepEqual(agora[k] ?? {}, antes[k] ?? {}, `${k}, ${muda}`);
        const pagas = (d: Doc) => d.recurringPaid.map((p) => `${p.recurringId} ${p.month} ${p.pago} ${p.paidAt}`).sort(); assert.deepEqual(pagas(agora), pagas(antes), String(muda));
      }
    });
  });
});
