// O plano do que mudar (mudancas.ts), quando ela não diz se é só neste mês ou sempre: faz neste mês, na hora, e o botão leva para todos.
// Só pergunta quando não dá para saber: o deste mês já caiu ou já foi pago, ou o mês que ela disse não bate com o do plano. Vale igual
// para o que ela recebe e para o que ela paga. Quem confere lê os meses pelo que o app mostra. Pessoas e valores inventados.
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { computeAll, type IncomeView } from "../src/lib/finance";
import type { ItemDela } from "../src/lib/itens";
import { COMO_MUDAR, executarPlano, itensDoPlano, pedidoDoPlano, respostaDoPlano, type Mudanca, type PedidoDePlano, type Plano } from "../src/lib/mudancas";
import { datasetOf, ops } from "../src/lib/repo";
import { emptyDoc, type Doc } from "../src/lib/store";

const HOJE = "2026-12-12", DEZ = "2026-12", JAN = "2027-01", FEV = "2027-02", MAR = "2027-03", MESES = [DEZ, JAN, FEV, MAR];
beforeEach(() => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) }); });
/** Mesada (400, dia 25) e luz (200, dia 20), abertas; pensão (700) já caiu e aluguel (900) já foi pago; e o que é de uma vez. */
const conta = (ate = DEZ): Doc => {
  const d = emptyDoc(); d.testeN = 1; d.months = [{ key: DEZ, guardado: null }] as never; d.settings = { ...d.settings, comecoEm: `${DEZ}-01`, metaGuardar: 0 };
  const g = (id: number, descricao: string, ganhoManual: number, dia: number, mais = {}) => ({ id, month: DEZ, descricao, tipo: "Fixo", valorSistema: null, ganhoManual, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, dia, ...mais });
  d.incomes = [g(1, "Mesada", 400, 25), g(2, "Pensão", 700, 5, { status: "Recebido" }), g(3, "Salário", 5000, 5, { status: "Recebido" })] as never;
  const c = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: `${DEZ}-01`, parcelas: null, tipo: "Fixa", dia, ordem: id });
  d.recurring = [c(1, "Luz", 200, 20), c(2, "Aluguel", 900, 10), c(3, "Internet", 100, 18), c(4, "Streaming", 30, 18)] as never; d.recurringPaid = [{ recurringId: 2, month: DEZ, pago: true, paidAt: `${DEZ}-10T12:00:00Z` }] as never;
  d.seq = { ...d.seq, income: 20, recurring: 20, bill: 20 };
  for (const m of MESES) if (m > DEZ && m <= ate) ops.ensureMonth(d, m);
  return d;
};
const receber = (d: Doc, i: IncomeView, v: number | null) => ({ undo: ops.updateIncome(d, i.id, v == null || i.recebido + v >= i.ganho - 0.005 ? { status: "Recebido", valorRecebido: null } : { status: "Parcial", valorRecebido: Math.round((i.recebido + v) * 100) / 100 }) });
const itens = (d: Doc) => itensDoPlano(d, computeAll(datasetOf(d), HOJE), HOJE);
const acha = (d: Doc, nome: string, mes?: string) => { const i = itens(d).find((x) => x.nome === nome && (!mes || x.mes === mes)); assert.ok(i, `${nome} não está na lista`); return i; };
const muda = (campo: Mudanca["campo"], para: string, i: ItemDela | ItemDela[], mais: Partial<Mudanca> = {}): Mudanca => ({ faz: "mudar", itens: [i].flat().map((x) => `${x.codigo} ${x.nome}`), campo, para, vale: "", desde: "", ...mais });
const tira = (i: ItemDela | ItemDela[], mais: Partial<Mudanca> = {}): Mudanca => ({ ...muda("", "", i, mais), faz: "apagar" });
const plano = (...mudancas: Mudanca[]): Plano => ({ mudancas, naoDeu: "" });
const pede = (d: Doc, p: Plano, texto: string) => executarPlano(d, pedidoDoPlano(p, itens(d), texto, []), HOJE, receber);
const aperta = (d: Doc, texto: string) => { const r = respostaDoPlano(texto, d, new Date()) as { pedido: PedidoDePlano } | null; assert.ok(r && "pedido" in r, `${texto}: ${JSON.stringify(d.esperando?.plano?.opcoes.map((o) => o.texto))}`); delete d.esperando; return executarPlano(d, r.pedido, HOJE, receber); };
const desfaz = (d: Doc, undo: Parameters<typeof ops.applyUndo>[1][]) => { for (const op of structuredClone(undo).reverse()) ops.applyUndo(d, op); };
const liso = (t: string) => t.replace(/\u00a0/g, " ").replace(/\*/g, "");
/** "valor|dia" de dezembro a março, pelo que o app mostra em cada mês ("" se não tem) */
const meses = (d: Doc, nome: string): string[] => {
  const x = structuredClone(d); for (const m of MESES) ops.ensureMonth(x, m);
  return MESES.map((k) => { const m = computeAll(datasetOf(x), HOJE).months.find((v) => v.key === k)!, r = m.recorrentes.find((v) => v.recurring.conta === nome), i = m.incomes.find((v) => v.descricao === nome); return r ? `${r.valor}|${r.vence ? Number(r.vence.slice(8)) : r.recurring.dia}` : i ? `${i.ganhoManual}|${i.dia}` : ""; });
};
const tudo = (d: Doc) => { const x = structuredClone(d); for (const m of MESES) ops.ensureMonth(x, m); return JSON.stringify([x.incomes.filter((i) => MESES.includes(i.month)).map((i) => [i.month, i.descricao, i.ganhoManual, i.dia, i.status]).sort(), x.recurring, x.bills, x.recurringPaid, x.emprestimos]); };
const botoes = (r: { botoes?: { titulo: string }[] }) => r.botoes?.map((b) => b.titulo) ?? [];
/** dos dois lados: o que ela recebe e o que ela paga */
const DOIS = [["Mesada", "a mesada", 400, 25], ["Luz", "a luz", 200, 20]] as const;

test("valor e dia, sem dizer até quando: só neste mês, na hora, e 'todo mês' leva para os outros; de um lado e do outro", () => {
  for (const [nome, dela, v, dia] of DOIS) for (const ate of [DEZ, FEV]) for (const [campo, para, novo, frase] of [["valor", "430", `430|${dia}`, `${dela} veio 430`], ["valor", "+30", `${v + 30}|${dia}`, `${dela} veio 30 a mais`], ["dia", "27", `${v}|27`, `${dela} ficou pro dia 27`]] as const) {
    const d = conta(ate), zero = tudo(d), era = `${v}|${dia}`, r = pede(d, plano(muda(campo, para, acha(d, nome, DEZ))), frase);
    assert.match(liso(r.texto), /, só em dezembro\.\n\nSe for todo mês, mande todo mês\.$/, frase); assert.deepEqual(botoes(r), ["Todo mês"]); assert.deepEqual(meses(d, nome), [novo, era, era, era], frase);
    const s = aperta(d, "todo mês"); assert.deepEqual(meses(d, nome), [novo, novo, novo, novo], `${frase}: ${s.texto}`); assert.match(liso(s.texto), /de janeiro em diante/); assert.deepEqual(botoes(s), []);
    desfaz(d, s.undo); desfaz(d, r.undo); assert.equal(tudo(d), zero, frase);
  }
  // o valor é só de dezembro, porque ela disse; do dia ela não disse: o botão leva só o dia
  for (const [nome, dela, v] of DOIS) { const d = conta(), i = acha(d, nome), r = pede(d, plano(muda("dia", "27", i), muda("valor", "430", i, { vale: "so_este" })), `${dela} é dia 27, e a de dezembro é 430`); assert.deepEqual(botoes(r), ["Todo mês"], r.texto); aperta(d, "todo mês"); assert.deepEqual(meses(d, nome), ["430|27", `${v}|27`, `${v}|27`, `${v}|27`]); }
  // "+10" em várias é a mais em cada uma, neste mês e nos outros
  const d = conta(), r = pede(d, plano(muda("valor", "+10", ["Luz", "Internet"].map((n) => acha(d, n)))), "a luz e a internet subiram dez reais"); assert.ok(r.undo.length, r.texto);
  aperta(d, "todo mês"); assert.deepEqual([meses(d, "Luz"), meses(d, "Internet")], [Array(4).fill("210|20"), Array(4).fill("110|18")]);
});

test("o deste mês já caiu ou já foi pago: aí não dá para saber, e ele pergunta antes", () => {
  for (const [nome, frase] of [["Pensão", "a pensão é 750"], ["Aluguel", "o aluguel é 750"]] as const) { const d = conta(), zero = tudo(d), r = pede(d, plano(muda("valor", "750", acha(d, nome))), frase); assert.equal(r.undo.length, 0, r.texto); assert.match(r.texto, /\?$/); assert.equal(tudo(d), zero); assert.ok(botoes(r).includes("Todo mês"), r.texto); }
  // uma aberta e uma paga na mesma linha: também
  const d = conta(), zero = tudo(d), r = pede(d, plano(muda("valor", "+10", ["Luz", "Aluguel"].map((n) => acha(d, n)))), "a luz e o aluguel subiram dez reais"); assert.equal(r.undo.length, 0, r.texto); assert.equal(tudo(d), zero);
});

test("o mês em que começa tem de ser o que ela disse: sem bater, pergunta com os dois meses, e nada muda antes", () => {
  for (const [nome, dela, v, dia] of DOIS) for (const ate of [DEZ, FEV]) {
    const era = `${v}|${dia}`, novo = `450|${dia}`, feve = `a partir de fevereiro ${dela} é 450`, cita = (d: Doc, mais: Partial<Mudanca>) => plano(muda("valor", "450", acha(d, nome, DEZ), mais)), S = "daqui_em_diante" as const;
    // o cérebro esqueceu o mês, trocou por outro, disse "só este" ou não disse nada
    for (const [frase, mais, pergunta, escolhas] of [
      [feve, { vale: S }, `${nome} muda a partir de fevereiro ou de dezembro?`, [["a partir de fevereiro", [era, era, novo, novo]], ["a partir de dezembro", [novo, novo, novo, novo]]]],
      [feve, { vale: S, desde: JAN }, `${nome} muda a partir de fevereiro ou de janeiro?`, [["a partir de fevereiro", [era, era, novo, novo]], ["a partir de janeiro", [era, novo, novo, novo]]]],
      [feve, {}, `${nome} muda a partir de fevereiro, ou só em dezembro?`, [["a partir de fevereiro", [era, era, novo, novo]], ["só em dezembro", [novo, era, era, era]]]],
      [`${dela} é 450 de março em diante`, { vale: S, desde: FEV }, `${nome} muda a partir de março ou de fevereiro?`, [["a partir de março", [era, era, era, novo]]]],
      [`a partir do mês que vem ${dela} é 450`, { vale: S }, `${nome} muda a partir de janeiro ou de dezembro?`, [["a partir de janeiro", [era, novo, novo, novo]]]],
      [`só em dezembro ${dela} é 450`, { vale: S }, `É só em dezembro ou todo mês?`, [["só em dezembro", [novo, era, era, era]], ["todo mês", [novo, novo, novo, novo]]]],
    ] as [string, Partial<Mudanca>, string, [string, string[]][]][]) for (const [botao, fica] of escolhas) {
      const d = conta(ate), zero = tudo(d), r = pede(d, cita(d, mais), frase), como = `${frase} ${JSON.stringify(mais)} (${ate})`;
      assert.equal(r.undo.length, 0, `${como}: ${r.texto}`); assert.ok(liso(r.texto).endsWith(pergunta), `${como}: ${r.texto}`); assert.equal(tudo(d), zero); assert.equal(botoes(r).length, 3, como);
      const s = aperta(d, botao); assert.ok(s.undo.length, `${como}, ${botao}: ${s.texto}`); assert.deepEqual(meses(d, nome), fica, `${como}, ${botao}`); desfaz(d, s.undo); assert.equal(tudo(d), zero);
    }
    // e quando bate, faz direto
    for (const [frase, mais, fica] of [
      [feve, { vale: S, desde: FEV }, [era, era, novo, novo]], [feve, { vale: "", desde: FEV }, [era, era, novo, novo]], [`a partir do mês que vem ${dela} é 450`, { vale: S, desde: JAN }, [era, novo, novo, novo]], [`a partir de agora ${dela} é 450`, { vale: S }, [novo, novo, novo, novo]],
      [`a partir desse mês ${dela} é 450`, { vale: S }, [novo, novo, novo, novo]], [`só em dezembro ${dela} é 450`, { vale: "so_este" }, [novo, era, era, era]], [`só em janeiro ${dela} é 450`, { vale: "so_este", desde: JAN }, [era, novo, era, era]], [`a partir de hoje ${dela} vai pra 450, dez a mais do que eu queria`, { vale: S }, [novo, novo, novo, novo]],
      ...(ate === DEZ ? [[`a partir de fev ${dela} é 450`, { vale: S, desde: FEV }, [era, era, novo, novo]]] : []), [`a partir de janeiro de 2027 ${dela} é 450`, { vale: S, desde: JAN }, [era, novo, novo, novo]], [`${dela} é 450 daqui pra frente`, { vale: S }, [novo, novo, novo, novo]],
    ] as [string, Partial<Mudanca>, string[]][]) { const d = conta(ate), r = pede(d, cita(d, mais), frase); assert.ok(r.undo.length, `${frase} ${JSON.stringify(mais)}: ${r.texto}`); assert.deepEqual(meses(d, nome), fica, `${frase} ${JSON.stringify(mais)}`); }
  }
  // o de dezembro já caiu (ou já foi pago) e ela disse que começa em janeiro: o de dezembro não entra na conversa
  for (const [nome, dela, fica] of [["Pensão", "a pensão", ["700|5", "750|5", "750|5", "750|5"]], ["Aluguel", "o aluguel", ["900|10", "750|10", "750|10", "750|10"]]] as const) for (const desde of ["", JAN]) { const d = conta(), r = pede(d, plano(muda("valor", "750", acha(d, nome), { vale: "daqui_em_diante", desde })), `${dela} a partir de janeiro é 750`); assert.ok(r.undo.length, r.texto); assert.deepEqual(meses(d, nome), fica); }
  // parar de vez também tem mês
  const d = conta(), zero = tudo(d), r = pede(d, plano(tira(acha(d, "Internet"), { vale: "daqui_em_diante" })), "a partir de fevereiro não pago mais a internet");
  assert.equal(r.undo.length, 0, r.texto); assert.equal(tudo(d), zero); aperta(d, "a partir de fevereiro"); assert.deepEqual(meses(d, "Internet"), ["100|18", "100|18", "", ""]);
  // a resposta escrita, sem o botão
  for (const t of ["fevereiro", "de fevereiro", "a partir de fevereiro mesmo"]) { const w = conta(); pede(w, plano(muda("valor", "450", acha(w, "Luz"), { vale: "daqui_em_diante" })), "a partir de fevereiro a luz é 450"); aperta(w, t); assert.deepEqual(meses(w, "Luz"), ["200|20", "200|20", "450|20", "450|20"], t); }
  // as duas no mesmo mês, e o cérebro esqueceu o mês nas duas: nenhuma fica para trás
  for (const [frase, ...duas] of [["a mesada e a luz vão ser 450 a partir de fevereiro", "Mesada", "Luz"], ["a partir de fevereiro mudam as duas: a luz é 450 e a internet 450", "Luz", "Internet"]]) {
    const w = conta(), antes = tudo(w), q = pede(w, plano(...duas.map((n) => muda("valor", "450", acha(w, n), { vale: "daqui_em_diante" }))), frase); assert.equal(q.undo.length, 0, q.texto); assert.equal(tudo(w), antes); assert.match(liso(q.texto), /mudam a partir de fevereiro ou de dezembro\?$/);
    aperta(w, "a partir de fevereiro"); for (const n of duas) assert.deepEqual(meses(w, n).map((x) => x.startsWith("450")), [false, false, true, true], `${frase}: ${n}`);
  }
  // duas coisas, cada uma com o seu mês: o mês de uma não vale para a outra
  const e = conta(), t = pede(e, plano(muda("valor", "450", acha(e, "Mesada"), { vale: "daqui_em_diante", desde: FEV }), muda("valor", "230", acha(e, "Luz"), { vale: "daqui_em_diante" })), "a partir de fevereiro a mesada é 450, e a luz agora é 230");
  assert.ok(t.undo.length, t.texto); assert.deepEqual([meses(e, "Mesada"), meses(e, "Luz")], [["400|25", "400|25", "450|25", "450|25"], Array(4).fill("230|20")]);
});

test("'vai ser 450 em fevereiro': o mês dito junto do número novo também tem de bater; o mês dito por outro motivo não atrapalha", () => {
  const S = { vale: "daqui_em_diante" as const }, so = { vale: "so_este" as const };
  for (const [nome, dela, v, dia] of DOIS) {
    const era = `${v}|${dia}`, novo = `450|${dia}`, V = (d: Doc, mais: Partial<Mudanca>) => plano(muda("valor", "450", acha(d, nome), mais));
    // o cérebro não escreveu o mês: grava em fevereiro só depois da resposta dela
    for (const frase of [`${dela} vai ser 450 em fevereiro`, `em fevereiro, ${dela} vai pra 450`]) for (const [mais, texto, botao, fica] of [[{}, "É em fevereiro ou em dezembro?", "em fevereiro", [era, era, novo, era]], [so, "É em fevereiro ou em dezembro?", "em dezembro", [novo, era, era, era]], [S, `${nome} muda a partir de fevereiro ou de dezembro?`, "fevereiro", [era, era, novo, novo]]] as const) {
      const d = conta(), zero = tudo(d), r = pede(d, V(d, mais), frase); assert.equal(r.undo.length, 0, r.texto); assert.equal(tudo(d), zero); assert.ok(liso(r.texto).endsWith(texto), `${frase}: ${r.texto}`); aperta(d, botao); assert.deepEqual(meses(d, nome), fica, `${frase}, ${botao}`);
    }
    const d = conta(), r = pede(d, V(d, {}), `mês que vem ${dela} é 450`); assert.ok(liso(r.texto).endsWith("É em janeiro ou em dezembro?"), r.texto); aperta(d, "em janeiro"); assert.deepEqual(meses(d, nome), [era, novo, era, era]);
    const t = conta(), zero = tudo(t), q = pede(t, plano(tira(acha(t, nome), so)), `em janeiro não vai ter ${dela}`); assert.equal(q.undo.length, 0, q.texto); assert.equal(tudo(t), zero); aperta(t, "em janeiro"); assert.deepEqual(meses(t, nome), [era, "", era, era]);
    // nada disso é o mês da mudança
    for (const [frase, mais] of [[`${dela} veio 450, mês que vem volta ao normal`, {}], [`${dela} veio 450, mês que vem deve vir 500`, {}], [`em novembro ${dela} foi 300, agora veio 450`, {}], [`${dela} desse mês veio 450 e a de janeiro eu não sei`, {}], [`${dela} tá igual janeiro, 450`, {}], [`${dela} veio 450, em janeiro volta`, so]] as [string, Partial<Mudanca>][]) { const w = conta(), x = pede(w, V(w, mais), frase); assert.ok(x.undo.length, `${frase}: ${x.texto}`); assert.deepEqual(meses(w, nome), [novo, era, era, era], frase); }
    const w = conta(); assert.ok(pede(w, V(w, { desde: FEV }), `${dela} vai ser 450 em fevereiro`).undo.length); assert.deepEqual(meses(w, nome), [era, era, novo, era]);
  }
  // "esse mês ainda cobra", "a desse mês já paguei": o mês de agora não briga com o que começa em janeiro
  for (const [m, frase] of [["", "cancelei a internet mas esse mês ainda cobra"], ["150", "a internet agora é 150, a desse mês já veio 100"]] as const) { const w = conta(), i = acha(w, "Internet"), x = pede(w, plano(m ? muda("valor", m, i, { ...S, desde: JAN }) : tira(i, { ...S, desde: JAN })), frase); assert.ok(x.undo.length, `${frase}: ${x.texto}`); assert.deepEqual(meses(w, "Internet").slice(0, 2), ["100|18", m && "150|18"]); }
  // o "a partir de janeiro" é do nome, e o cérebro o escreveu citando a linha de janeiro: o valor de dezembro não vira pergunta (achado no sorteio)
  const y = conta(JAN), z = pede(y, plano(muda("valor", "510", acha(y, "Mesada", DEZ), so), muda("nome", "Pix da mãe", acha(y, "Mesada", JAN), S)), "a mesada de dezembro é 510, e a partir de janeiro chama Pix da mãe"); assert.ok(z.undo.length, z.texto); assert.deepEqual([meses(y, "Mesada")[0], meses(y, "Pix da mãe").slice(1)], ["510|25", Array(3).fill("400|25")]);
  // o mês é do outro que ela citou
  const d = conta(); d.incomes.push({ ...d.incomes[0], id: 9, descricao: "Freela", tipo: "Outro", ganhoManual: 700, dia: 21, ordem: 9 } as never);
  const r = pede(d, plano(muda("mes", `${JAN}-10`, acha(d, "Freela")), muda("valor", "214", acha(d, "Luz"))), "o freela de 700 só cai dia 10 de janeiro, e a luz é 214"); assert.ok(r.undo.length, r.texto); assert.deepEqual(meses(d, "Luz"), ["214|20", "200|20", "200|20", "200|20"]);
});

test("'agora é 850 sempre', e o deste mês já está em 850: ele diz que é só deste mês, e o botão leva para os outros", () => {
  for (const [nome, dela, v, dia] of DOIS) for (const [campo, para, novo] of [["valor", String(v + 50), `${v + 50}|${dia}`], ["dia", "28", `${v}|28`]] as const) for (const ate of [DEZ, FEV]) {
    const d = conta(ate), era = `${v}|${dia}`; pede(d, plano(muda(campo, para, acha(d, nome, DEZ), { vale: "so_este" })), `esse mês ${dela} é ${para}`); assert.deepEqual(meses(d, nome), [novo, era, era, era]);
    const antes = tudo(d), r = pede(d, plano(muda(campo, para, acha(d, nome, DEZ))), `${dela} agora é ${para} sempre`);
    assert.equal(r.undo.length, 0); assert.equal(tudo(d), antes); assert.match(liso(r.texto), /já está assim: .*Isso vale só para dezembro\. Se for todo mês, mande todo mês\.$/s, r.texto); assert.deepEqual(botoes(r), ["Todo mês"]);
    const s = aperta(d, "todo mês"); assert.ok(s.undo.length, s.texto); assert.deepEqual(meses(d, nome), [novo, novo, novo, novo]); desfaz(d, s.undo); assert.equal(tudo(d), antes);
    // já é de todo mês: não há o que oferecer
    pede(d, plano(muda(campo, para, acha(d, nome, DEZ))), `${dela} agora é ${para} sempre`); aperta(d, "todo mês");
    const j = pede(d, plano(muda(campo, para, acha(d, nome, DEZ))), `${dela} agora é ${para} sempre`); assert.deepEqual([j.undo.length, botoes(j)], [0, []], j.texto); assert.doesNotMatch(j.texto, /só para/);
  }
});

test("mudou de dezembro em diante sem ela falar dos outros meses: o botão 'Só em dezembro' devolve os outros", () => {
  for (const [nome, dela, v, dia] of DOIS) for (const [campo, para, novo] of [["valor", "430", `430|${dia}`], ["dia", "27", `${v}|27`]] as const) for (const ate of [DEZ, FEV]) {
    const d = conta(ate), zero = tudo(d), era = `${v}|${dia}`, r = pede(d, plano(muda(campo, para, acha(d, nome, DEZ), { vale: "daqui_em_diante" })), `que coisa, ${dela} tá ${para} agora`);
    assert.ok(r.undo.length, r.texto); assert.match(liso(r.texto), /de dezembro em diante\.\n\nSe for só este mês, mande só em dezembro\.$/); assert.deepEqual(botoes(r), ["Só em dezembro"]); assert.deepEqual(meses(d, nome), Array(4).fill(novo));
    // "não" e "é todo mês" deixam como está
    for (const t of ["não", "é todo mês"]) { const x = respostaDoPlano(t, d, new Date()); assert.ok(x && "deixa" in x || x && !("pedido" in x), `${t}: ${JSON.stringify(x)}`); }
    const s = aperta(d, "só em dezembro"); assert.match(liso(s.texto), /^Certo, só em dezembro\. /); assert.deepEqual(meses(d, nome), [novo, era, era, era], s.texto); assert.deepEqual(botoes(s), []);
    desfaz(d, s.undo); assert.deepEqual(meses(d, nome), Array(4).fill(novo)); desfaz(d, r.undo); assert.equal(tudo(d), zero);
  }
  // ela disse que é sempre, ou os outros meses não eram todos iguais (só o "desfazer" devolve certo): não oferece
  const d = conta(), r = pede(d, plano(muda("valor", "430", acha(d, "Luz"), { vale: "daqui_em_diante" })), "a luz agora é sempre 430"); assert.ok(r.undo.length); assert.deepEqual(botoes(r), []);
  const e = conta(FEV); e.incomes.find((i) => i.descricao === "Mesada" && i.month === FEV)!.ganhoManual = 520;
  const s = pede(e, plano(muda("valor", "430", acha(e, "Mesada", DEZ), { vale: "daqui_em_diante" })), "a mesada tá 430 agora"); assert.ok(!botoes(s).includes("Só em dezembro"), s.texto);
});

test("juntar ele não faz: o que sobra do pedido só muda depois do 'sim', e a resposta diz o que dá", () => {
  const d = conta(), zero = tudo(d), r = pede(d, { mudancas: [muda("dia", "18", acha(d, "Luz"))], naoDeu: "juntar" }, "junta a luz e a internet numa conta só, vence tudo dia 18");
  assert.equal(tudo(d), zero); assert.match(liso(r.texto), /^Ainda não mudei nada\..*O resto eu não faço: juntar duas coisas numa só eu ainda não faço\. Dá para .*\n\nFaço só isso\?$/s);
  aperta(d, "pode mudar"); assert.equal(meses(d, "Luz")[0], "200|18");
});

test("escrito como se fala, entrou antes, mandou tirar, tudo para fevereiro: está claro, e ele faz; sem isso, pergunta", () => {
  const com = (...o: ({ nome: string; valor: number; mes?: string; dia?: number })[]) => { const d = conta(JAN); for (const [k, x] of o.entries()) d.incomes.push({ id: 10 + k, month: x.mes ?? DEZ, descricao: x.nome, tipo: "Outro", valorSistema: null, ganhoManual: x.valor, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 10 + k, dia: x.dia ?? 22 } as never); return d; };
  // "estrimin" é o Streaming
  const S = "daqui_em_diante" as const, ou = (d: Doc) => pede(d, plano(tira(acha(d, "Streaming"), { vale: S, desde: JAN })), "cancelei o estrimin mas esse mes ainda cobra");
  const a = conta(); assert.ok(ou(a).undo.length); assert.deepEqual(meses(a, "Streaming"), ["30|18", "", "", ""]);
  const b = conta(); b.recurring.push({ ...b.recurring[3], id: 9, conta: "Estremin da Ana" }); assert.equal(ou(b).undo.length, 0, "dois com o mesmo som");
  const c = conta(), cr = pede(c, plano(tira(acha(c, "Streaming"), { vale: S, desde: JAN })), "cancelei o balé mas esse mes ainda cobra"); assert.equal(cr.undo.length, 0, cr.texto);
  // a de janeiro, que entrou antes
  const caiu = (frase: string) => { const d = com({ nome: "Comissão do lote", valor: 1900, mes: JAN, dia: 12 }), r = pede(d, plano(muda("feito", "2026-12-11", acha(d, "Comissão do lote"))), frase); return r; };
  for (const f of ["a do lote entrou antes, caiu ontem", "a comissão do lote adiantou, caiu ontem"]) assert.ok(caiu(f).undo.length, `${f}: ${caiu(f).texto}`);
  assert.match(liso(caiu("a comissão do lote caiu ontem").texto), /é de janeiro, que ainda não chegou\. Já caiu mesmo\?/);
  // uma parte grande, e ela mandou tirar
  const praia = (frase: string) => { const d = com({ nome: "Comissão da casa da praia", valor: 9000 }); return pede(d, plano(tira(acha(d, "Comissão da casa da praia"))), frase); };
  assert.ok(praia("a venda da casa da praia caiu, o cliente não conseguiu o financiamento, pode tirar").undo.length);
  for (const f of ["a venda da casa da praia não vai dar certo", "acho que pode tirar a casa da praia"]) assert.equal(praia(f).undo.length, 0, `${f}: ${praia(f).texto}`);
  // as parcelas de uma pessoa, todas para fevereiro
  const igor = (frase: string) => { const d = conta(); d.emprestimos = [["2026-12-15", 1], ["2027-01-15", 2], ["2027-02-15", 3]].map(([vence, id]) => ({ id, pessoa: "Igor", valor: 100, data: "2026-11-15", devolvido: 0, vence })) as never; return pede(d, plano(muda("mes", FEV, itens(d).filter((i) => i.tipo === "E" && i.mes === JAN))), frase); };
  const sim = igor("passe tudo que o igor me deve para fevereiro, menos a primeira, que essa ele já separou"); assert.ok(sim.undo.length, sim.texto);
  assert.equal(igor("o igor só paga em fevereiro").undo.length, 0);
});

test("'paguei 500 do aluguel' de 900 pergunta se foi só uma parte; um pouco menos é o preço deste mês (parteDaConta.ts), e a conta que varia veio com outro valor", () => {
  const paga = (nome: string, valor: string, frase: string, prepara?: (d: Doc) => void) => { const d = conta(); d.recurringPaid = []; prepara?.(d); const zero = tudo(d), i = acha(d, nome, DEZ), r = pede(d, plano(muda("feito", "sim", i), muda("valor", valor, i)), frase); if (!r.undo.length) assert.equal(tudo(d), zero); return r; };
  for (const v of ["500", "700", "840"]) assert.match(liso(paga("Aluguel", v, `paguei ${v} do aluguel`).texto), /\?$/, v);
  for (const v of ["850", "860", "890"]) assert.ok(paga("Aluguel", v, `paguei ${v} do aluguel`).undo.length, `${v}: ${paga("Aluguel", v, `paguei ${v} do aluguel`).texto}`);
  assert.ok(paga("Luz", "150", "paguei 150 da luz", (d) => { d.recurring[0].inicio = "2026-09-01"; (d.recurring[0] as { valoresMes?: Record<string, number> }).valoresMes = { "2026-09": 180, "2026-10": 215, "2026-11": 160 }; }).undo.length);
});

test("a instrução não cresce sem ninguém ver, e diz o que o cérebro perguntou", () => {
  assert.ok(COMO_MUDAR.length <= 3900, `${COMO_MUDAR.length} letras`);
  for (const x of [/"\+50"/, /"\+3"/, /na parcela: "so_este"; "daqui_em_diante" \("agora é", "não é mais", "cancelei", "troquei"/, /"veio", "subiu"/, /mesmo com "se"/, /Pode ir com "retorno"/, /"as comissões todas"/, /diz de qual conta é/, /"esse mês veio 85", "paguei com desconto"\): "so_este"/, /Só o mês: "resto 2027-01"/, /"cancela" em "comando", e a escola em "mudancas"/]) assert.match(COMO_MUDAR, x);
});

test("quem corrige a prova: 'esta ainda falta' marcado no item pedido está certo; marcado em outro, é erro", async () => {
  const { comparar, conferir, fotografar } = await import("../scripts/teste-conversa/prova/foto"), d = conta(), base = await fotografar(d);
  const marcou = async (ref: string) => comparar(base, await fotografar({ ...structuredClone(d), aindaDevo: { [ref]: "2026-12-25" } })), kitnet = { frases: ["não caiu nada, me enganei"], antesDeu: [["dez receber mesada: sit falta>caiu, dia *"]] };
  assert.equal(conferir(await marcou("inc:1"), [[]], { frases: ["a mesada não caiu não"] }).certo, true); assert.equal(conferir(await marcou("inc:1"), [[]], kitnet).certo, true);
  assert.equal(conferir(await marcou("rec:1:2026-12"), [[]], kitnet).certo, false); assert.equal(conferir(await marcou("inc:1"), [[]], { frases: ["a luz não paguei"] }).certo, false);
});
