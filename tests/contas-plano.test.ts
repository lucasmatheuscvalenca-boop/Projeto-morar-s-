// As contas que ela paga, no plano do que mudar (mudancas.ts e contasPlano.ts): pagar uma parte e marcar, dia e valor só deste mês ou
// sempre, adiar para outro mês, várias com exceção, cancelar e dividir. Quem confere faz a conta por fora: lê só o que o app mostra
// (finance.ts) e não usa nada do motor. Pessoas e valores inventados.
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { addMonths, monthName } from "../src/lib/dates";
import { computeAll } from "../src/lib/finance";
import type { ItemDela } from "../src/lib/itens";
import { executarPlano, itensDoPlano, pedidoDoPlano, respostaDoPlano, type Mudanca, type PedidoDePlano, type Plano } from "../src/lib/mudancas";
import { datasetOf, ops } from "../src/lib/repo";
import { emptyDoc, type Doc } from "../src/lib/store";

const HOJE = "2026-12-12", DEZ = "2026-12", JAN = "2027-01", FEV = "2027-02", MESES = [DEZ, JAN, FEV, "2027-03", "2027-04"], PASTA = path.join(__dirname, "../scripts/teste-conversa/prova/contas");
beforeEach(() => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) }); });
const conta = (nome: string): Doc => { const { nome: _n, ...dados } = JSON.parse(fs.readFileSync(path.join(PASTA, `${nome}.json`), "utf8")); return Object.assign(emptyDoc(), dados, { testeN: 1 }); };
const cent = (v: number) => Math.round(v * 100) / 100;
const nunca = () => { throw new Error("nenhum ganho entra aqui"); };
const recebe = ((d: Doc, i: { id: number; ganho: number; recebido: number }, v: number | null) => ({ undo: ops.updateIncome(d, i.id, v == null || i.recebido + v >= i.ganho - 0.005 ? { status: "Recebido", valorRecebido: null } : { status: "Parcial", valorRecebido: cent(i.recebido + v) }) })) as never;
const itens = (d: Doc, hoje = HOJE) => itensDoPlano(d, computeAll(datasetOf(d), hoje), hoje);
const acha = (d: Doc, nome: string, mes?: string) => { const i = itens(d).find((x) => /^[CAFV]/.test(x.codigo) && x.nome === nome && (!mes || x.mes === mes)); assert.ok(i, `${nome} não está na lista`); return i; };
const muda = (campo: Mudanca["campo"], para: string, i: ItemDela | ItemDela[], mais: Partial<Mudanca> = {}): Mudanca => ({ faz: "mudar", itens: [i].flat().map((x) => `${x.codigo} ${x.nome}`), campo, para, vale: "", desde: "", ...mais });
const divide = (i: ItemDela, para: string, mais: Partial<Mudanca> = {}) => ({ ...muda("", para, i, mais), faz: "dividir" as const });
const tira = (i: ItemDela | ItemDela[], mais: Partial<Mudanca> = {}) => ({ ...muda("", "", i, mais), faz: "apagar" as const });
const plano = (...mudancas: Mudanca[]): Plano => ({ mudancas, naoDeu: "" });
const pede = (d: Doc, p: Plano, texto: string, hoje = HOJE, receber = nunca as never) => executarPlano(d, pedidoDoPlano(p, itens(d, hoje), texto, []), hoje, receber);
const aperta = (d: Doc, texto: string, receber = nunca as never) => { const r = respostaDoPlano(texto, d, new Date()) as { pedido: PedidoDePlano } | null; assert.ok(r && "pedido" in r, `${texto}: ${JSON.stringify(d.esperando?.plano?.opcoes.map((o) => o.texto))}`); delete d.esperando; return executarPlano(d, r.pedido, HOJE, receber); };
const desfaz = (d: Doc, undo: Parameters<typeof ops.applyUndo>[1][]) => { for (const op of structuredClone(undo).reverse()) ops.applyUndo(d, op); };
const liso = (t: string) => t.replace(/\u00a0/g, " ").replace(/\*/g, "");

/** Cada conta de cada mês, só com o que o app mostra: "mês|nome|valor inteiro|o que já pagou|o que falta|dia". A parte paga entra na conta dela; se a conta foi para outro mês, fica como paga neste. */
function vejo(d: Doc, meses = MESES): string[] {
  const x = structuredClone(d), fica: string[] = [];
  for (const m of meses) ops.ensureMonth(x, m);
  for (const m of computeAll(datasetOf(x), HOJE).months.filter((v) => meses.includes(v.key))) {
    const dia = (v: string | undefined, d0: number | null) => (v ? Number(v.slice(8)) : d0), donas = new Set([...m.recorrentes.map((r) => `rec:${r.recurring.id}:${m.key}`), ...m.avulsas.map((b) => `bill:${b.id}`)]), partes = m.avulsas.filter((b) => b.parteDe && donas.has(b.parteDe)), pago = (ref: string) => cent(partes.filter((b) => b.parteDe === ref).reduce((s, b) => s + b.valor, 0));
    const linha = (ref: string, nome: string, valor: number, foi: boolean, quando: number | null) => fica.push([m.key, nome, cent(valor + pago(ref)), cent((foi ? valor : 0) + pago(ref)), foi ? 0 : cent(valor), quando].join("|"));
    for (const r of m.recorrentes) linha(`rec:${r.recurring.id}:${m.key}`, r.recurring.conta, r.valor, r.pago, dia(r.vence, r.recurring.dia));
    for (const b of m.avulsas) if (!b.fatura && !partes.includes(b)) linha(`bill:${b.id}`, b.conta, b.valor, b.pago, dia(b.vence, b.dia));
  }
  return fica.sort();
}
/** O dinheiro de cada mês, como a tela mostra: o livre, o que falta pagar e o que já pagou. */
const dinheiro = (d: Doc, meses = MESES) => { const x = structuredClone(d); for (const m of meses) ops.ensureMonth(x, m); return computeAll(datasetOf(x), HOJE).months.filter((v) => meses.includes(v.key)).map((v) => ({ mes: v.key, livre: cent(v.restantePrevisto), falta: cent(v.aPagar), pago: cent(v.pago) })); };
/** O dinheiro tem de andar junto com as contas: o que aumentou sai do livre, e o que foi pago uma vez sai uma vez do que falta. */
function dinheiroBate(zero: Doc, d: Doc, como: string): void {
  const soma = (l: string[], mes: string, k: number) => l.filter((x) => x.startsWith(mes)).reduce((s, x) => s + Number(x.split("|")[k]), 0), a = vejo(zero), b = vejo(d), antes = dinheiro(zero), depois = dinheiro(d);
  for (const [n, m] of MESES.entries()) {
    const dif = (k: number) => cent(soma(b, m, k) - soma(a, m, k));
    assert.deepEqual([depois[n].livre, depois[n].pago, depois[n].falta], [cent(antes[n].livre - dif(2)), cent(antes[n].pago + dif(3)), cent(antes[n].falta + dif(4))], `${como}: o dinheiro de ${m} (livre, pago, falta)`);
  }
}
/** só a luz, 200 no dia 20, o aluguel já pago e um salário; com os meses montados até `ate` */
const soLuz = (ate = DEZ, parcelas: number | null = null): Doc => {
  const d = emptyDoc(); d.testeN = 1; d.months = [{ key: DEZ, guardado: null }] as never; d.settings = { ...d.settings, comecoEm: `${DEZ}-01`, metaGuardar: 0 };
  d.incomes = [{ id: 1, month: DEZ, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 5000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as never;
  const c = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: `${DEZ}-01`, parcelas: null, tipo: "Fixa", dia, ordem: id });
  d.recurring = [{ ...c(1, "Luz", 200, 20), ...(parcelas ? { parcelas, tipo: "Parcela" } : {}) }, c(2, "Aluguel", 900, 10)] as never; d.recurringPaid = [{ recurringId: 2, month: DEZ, pago: true, paidAt: `${DEZ}-10T12:00:00Z` }] as never;
  d.seq = { ...d.seq, income: 5, recurring: 5, bill: 5 };
  for (const m of MESES) if (m > DEZ && m <= ate) ops.ensureMonth(d, m);
  return d;
};
const daLuz = (l: string[]) => l.filter((x) => !x.includes("|Aluguel|"));

// ───────── 1. pagar uma parte, e marcar ─────────

test("pagar uma parte: o resto fica em aberto com quanto falta, a parte sai uma vez só, o segundo pagamento fecha e desfazer volta", () => {
  const casos: [string, string, string, number, number, number | null, RegExp][] = [
    // quem, a conta, o que o cérebro diz, o que pagou, o que falta, o dia do que falta
    ["neide", "Aluguel", "400 pago; resto", 400, 300, 12, /Anotei: Aluguel \(R\$ 700,00\): pagos R\$ 400,00, faltam R\$ 300,00/],
    ["neide", "Luz", "metade pago; resto", 71, 71, 16, /Anotei: Luz \(R\$ 142,00\): pagos R\$ 71,00, faltam R\$ 71,00/],
    ["jaqueline", "Prestação do carro", "500 pago; resto 2026-12-30", 500, 390, 30, /Anotei: Prestação do carro \(R\$ 890,00\): pagos R\$ 500,00, faltam R\$ 390,00, para 30 de dezembro/],
    ["caique", "Yuri (eu devo)", "metade pago; resto 2026-12-20", 37.5, 37.5, 20, /Anotei: Yuri \(eu devo\) \(R\$ 75,00\): pagos R\$ 37,50, faltam R\$ 37,50, para 20 de dezembro/],
  ];
  for (const [quem, nome, para, pago, falta, dia, diz] of casos) {
    const d = conta(quem), zero = structuredClone(d), eram = vejo(zero), total = cent(pago + falta), r = pede(d, plano(divide(acha(d, nome, DEZ), para)), `paguei ${pago} de ${nome} hoje e o resto dia ${dia}`);
    assert.match(liso(r.texto), diz);
    assert.deepEqual(vejo(d), eram.map((x) => (x.startsWith(`${DEZ}|${nome}|`) ? `${DEZ}|${nome}|${total}|${pago}|${falta}|${dia}` : x)), nome);
    dinheiroBate(zero, d, `${nome}, uma parte`);
    // a conta continua na lista com o que falta, e o resto fecha
    const i = acha(d, nome, DEZ); assert.deepEqual([i.total, i.falta], [total, falta]); assert.match(i.linha, /^a pagar [\d,]+ de [\d,]+ \|/);
    const f = pede(d, plano(muda("feito", "sim", i)), `paguei o resto de ${nome}`);
    assert.match(liso(f.texto), new RegExp(`Anotei: ${nome.replace(/[()]/g, "\\$&")}.*paga`));
    assert.deepEqual(vejo(d).filter((x) => x.startsWith(`${DEZ}|${nome}|`)).map((x) => x.split("|").slice(0, 5).join("|")), [`${DEZ}|${nome}|${total}|${total}|0`]);
    dinheiroBate(zero, d, `${nome}, o resto`);
    desfaz(d, f.undo); assert.equal(acha(d, nome, DEZ).falta, falta);
    desfaz(d, r.undo); assert.deepEqual(vejo(d), eram, `${nome}: desfazer`); assert.deepEqual(dinheiro(d), dinheiro(zero));
  }
});

test("pagar em três vezes: cada parte soma na que já estava, e a última fecha sozinha", () => {
  const d = soLuz(), zero = structuredClone(d), undo = [];
  for (const [v, falta] of [[60, 140], [90, 50]] as const) {
    const r = pede(d, plano(divide(acha(d, "Luz"), `${v} pago; resto`)), `paguei mais ${v} da luz`);
    assert.match(liso(r.texto), new RegExp(`${v === 60 ? "Luz \\(R\\$ 200,00\\)" : "Luz \\(faltavam R\\$ 140,00\\)"}: pagos R\\$ ${v},00, faltam R\\$ ${falta},00`), r.texto); undo.push(...r.undo);
    assert.deepEqual(daLuz(vejo(d))[0], `${DEZ}|Luz|200|${200 - falta}|${falta}|20`); dinheiroBate(zero, d, `mais ${v}`);
  }
  const r = pede(d, plano(divide(acha(d, "Luz"), "50 pago; resto")), "paguei mais 50 da luz"); undo.push(...r.undo);
  assert.deepEqual(daLuz(vejo(d))[0], `${DEZ}|Luz|200|200|0|20`, r.texto); dinheiroBate(zero, d, "a última");
  desfaz(d, undo); assert.deepEqual(vejo(d), vejo(zero));
});

test("paguei: marca; com multa ou desconto, o valor é o deste mês; 'não paguei' volta inteira, mesmo a que tinha uma parte paga", () => {
  for (const [frase, valor] of [["paguei a luz", null], ["paguei a luz com multa, deu 214,30", "214,30"], ["paguei a luz com desconto, saiu 180", "180"]] as const) {
    const d = soLuz(), zero = structuredClone(d), i = acha(d, "Luz"), r = pede(d, plano(muda("feito", "sim", i), ...(valor ? [muda("valor", valor, i)] : [])), frase), v = valor ? Number(valor.replace(",", ".")) : 200;
    assert.ok(r.undo.length, r.texto);
    assert.deepEqual(daLuz(vejo(d)).slice(0, 2), [`${DEZ}|Luz|${v}|${v}|0|20`, `${JAN}|Luz|200|0|200|20`], frase); dinheiroBate(zero, d, frase);
    const volta = pede(d, plano(muda("feito", "nao", acha(d, "Luz"))), "não paguei a luz não, foi engano");
    assert.deepEqual(daLuz(vejo(d))[0], `${DEZ}|Luz|${v}|0|${v}|20`, volta.texto); assert.match(liso(volta.texto), /voltou para o que falta pagar/);
    desfaz(d, volta.undo); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero), frase);
  }
  const d = soLuz(), zero = structuredClone(d); pede(d, plano(divide(acha(d, "Luz"), "60 pago; resto")), "paguei 60 da luz e o resto depois");
  const volta = pede(d, plano(muda("feito", "nao", acha(d, "Luz"))), "aquilo da luz foi engano, não paguei nada");
  assert.deepEqual(vejo(d), vejo(zero), volta.texto);
});

test("menos que o valor: pergunta se foi uma parte ou a conta toda, e nada muda antes da resposta", () => {
  for (const [botao, fica, seguinte] of [["foi uma parte", `${DEZ}|Luz|200|60|140|20`, 200], ["foi a conta toda", `${DEZ}|Luz|60|60|0|20`, 200]] as const) {
    const d = soLuz(), zero = structuredClone(d), i = acha(d, "Luz"), r = pede(d, plano(muda("feito", "sim", i), muda("valor", "60", i)), "paguei 60 da luz");
    assert.equal(r.undo.length, 0); assert.match(liso(r.texto), /Os R\$ 60,00 foram uma parte, ou a conta toda\?/); assert.deepEqual(vejo(d), vejo(zero));
    const f = aperta(d, botao); assert.ok(f.undo.length, f.texto);
    assert.deepEqual(daLuz(vejo(d)).slice(0, 2), [fica, `${JAN}|Luz|${seguinte}|0|${seguinte}|20`], f.texto); dinheiroBate(zero, d, botao);
    desfaz(d, f.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
});

test("com uma parte já paga, 'paguei, deu X': o que fecha fecha; menos que isso pergunta se foi uma parte; mais que isso pergunta se é fora a parte ou já com ela", () => {
  const casos: [string, Mudanca["para"], string | null, string][] = [
    ["paguei os 140 da luz", "140", null, "200|200|0"], ["paguei a luz, deu 200", "200", null, "200|200|0"], ["paguei o resto da luz, com multa deu 155", "155", null, "215|215|0"], ["paguei a luz com 14,30 de multa", "+14,30", null, "214.3|214.3|0"],
    ["paguei 100 da luz", "100", "foi uma parte", "200|160|40"], ["paguei 100 da luz", "100", "foi a conta toda", "160|160|0"], ["paguei a luz, deu 214,30", "214,30", "já com eles", "214.3|214.3|0"], ["paguei a luz, deu 214,30", "214,30", "são fora eles", "274.3|274.3|0"],
  ];
  for (const [frase, para, botao, fica] of casos) {
    const d = soLuz(); pede(d, plano(divide(acha(d, "Luz"), "60 pago; resto")), "paguei 60 da luz");
    const zero = structuredClone(d), i = acha(d, "Luz"); let r = pede(d, plano(muda("feito", "sim", i), muda("valor", para, i)), frase);
    if (botao) { assert.equal(r.undo.length, 0, r.texto); assert.deepEqual(vejo(d), vejo(zero)); r = aperta(d, botao); }
    assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.deepEqual(daLuz(vejo(d))[0].split("|").slice(2, 5).join("|"), fica, `${frase}, ${botao}\n${r.texto}`); dinheiroBate(zero, d, frase);
    desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
});

test("o que já está pago não é pago de novo, e a parte maior que o que falta não passa", () => {
  const d = conta("rafael"), zero = structuredClone(d);
  const ja = pede(d, plano(muda("feito", "sim", acha(d, "Aluguel"))), "paguei o aluguel"); assert.equal(ja.undo.length, 0); assert.match(liso(ja.texto), /já está paga/); assert.deepEqual(vejo(d), vejo(zero));
  const muito = pede(d, plano(divide(acha(d, "Luz"), "500 pago; resto")), "paguei 500 da luz"); assert.equal(muito.undo.length, 0, muito.texto); assert.deepEqual(vejo(d), vejo(zero));
});

test("ela pagou menos do que o app marcou ('300 não, 200. Faltam 10'): volta a ficar em aberto só com o que falta, e o valor é a soma", () => {
  const luz = (d: Doc) => vejo(d, [DEZ]).filter((x) => x.includes("|Luz|")), paga = () => { const d = conta("priscila"); assert.ok(pede(d, plano(muda("feito", "sim", acha(d, "Luz")), muda("valor", "300", acha(d, "Luz"), { vale: "so_este" })), "paguei 300 da luz").undo.length); assert.deepEqual(luz(d), [`${DEZ}|Luz|300|300|0|16`]); return d; };
  for (const [frase, fica, ...p] of [
    ["300 não, 200. Faltam 10.", "210|200|10|16", (i: ItemDela) => muda("valor", "200+10", i, { vale: "so_este" }), (i: ItemDela) => divide(i, "200 pago; resto", { vale: "so_este" })],
    ["300 não, 200. Faltam 10.", "210|200|10|16", (i: ItemDela) => divide(i, "200 pago; resto 10")],
    ["não, da luz foi 200 só", "300|200|100|16", (i: ItemDela) => divide(i, "200 pago; resto")],
  ] as [string, string, ...((i: ItemDela) => Mudanca)[]][]) {
    const d = paga(), zero = structuredClone(d), r = pede(d, plano(...p.map((f) => f(acha(d, "Luz")))), frase);
    assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.deepEqual(luz(d), [`${DEZ}|Luz|${fica}`], r.texto); assert.match(liso(r.texto), /^Anotei: Luz.*pagos R\$ 200,00, faltam R\$ \d+,00, para 16 de dezembro/); dinheiroBate(zero, d, frase);
    desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
  // sem ela dizer que errou, pode ser outro pagamento: pergunta
  const d = paga(), zero = structuredClone(d), r = pede(d, plano(divide(acha(d, "Luz"), "200 pago; resto")), "paguei 200 da luz"); assert.equal(r.undo.length, 0); assert.match(liso(r.texto), /Luz já estava paga\. Posso mudar\?/); assert.deepEqual(vejo(d), vejo(zero));
  // na que estava em aberto, "paguei 200, faltam 40" também acerta o valor; e o número que ela não disse pergunta
  const a = conta("priscila"); pede(a, plano(divide(acha(a, "Luz"), "200 pago; resto 40")), "paguei 200 da luz, faltam 40"); assert.deepEqual(luz(a), [`${DEZ}|Luz|240|200|40|16`]);
  const b = conta("priscila"); assert.match(pede(b, plano(divide(acha(b, "Luz"), "200 pago; resto 40")), "paguei 200 da luz").texto, /O valor está certo\?/);
});

test("a conta que outra pessoa pagou sai deste mês e não gasta o dinheiro dela; nunca fica como paga", () => {
  for (const [frase, ...p] of [
    ["o telefone a minha filha vai pagar esse mês", (i: ItemDela) => muda("feito", "sim", i)], ["minha filha pagou o telefone de presente", (i: ItemDela) => muda("feito", HOJE, i, { vale: "so_este" })],
    ["o telefone a minha filha vai pagar esse mês", (i: ItemDela) => tira(i, { vale: "so_este" })], ["a Joana pagou o telefone pra mim, deu 60", (i: ItemDela) => muda("feito", "sim", i), (i: ItemDela) => muda("valor", "60", i)],
  ] as [string, ...((i: ItemDela) => Mudanca)[]][]) {
    const d = conta("iracema"), zero = structuredClone(d), r = pede(d, plano(...p.map((f) => f(acha(d, "Telefone")))), frase);
    assert.match(liso(r.texto), /^Tirei: Telefone \(R\$ 49,90\): saiu das contas de dezembro\. Nos outros meses continua\.$/, `${frase}: ${r.texto}`); assert.equal(vejo(d, [DEZ]).some((x) => x.includes("|Telefone|")), false); assert.ok(vejo(d, [JAN]).some((x) => x.includes("|Telefone|49.9|0|49.9|")));
    const [antes, depois] = [zero, d].map((x) => dinheiro(x)[0]); assert.deepEqual([cent(depois.livre - antes.livre), cent(depois.falta - antes.falta), depois.pago], [49.9, -49.9, antes.pago], frase); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
  // só uma parte: a conta dela fica menor
  const d = conta("iracema"); pede(d, plano(divide(acha(d, "Luz"), "50 pago; resto")), "minha filha pagou 50 da luz"); assert.ok(vejo(d, [DEZ]).includes(`${DEZ}|Luz|68.7|0|68.7|18`));
  // todas de presente: tira as cinco, com a pergunta de sempre, e a que ela mesma paga fica
  const e = conta("iracema"), r = pede(e, plano(muda("feito", "sim", ["Farmácia", "Luz", "Água", "Telefone", "Gás"].map((n) => acha(e, n)))), "a minha filha me deu de presente todas as contas que faltavam desse mês, já pagou tudo ela. Só a da Marlene que eu faço questão de pagar eu mesma.");
  assert.match(liso(r.texto), /Fica como está: Faxineira \(Marlene\) \(R\$ 160,00\)\.\n\nTiro todos\?$/); aperta(e, "pode mudar"); assert.equal(dinheiro(e)[0].falta, 160);
  // quem pagou foi ela, ou não dá para saber que foi outra pessoa: continua paga
  for (const frase of ["paguei o telefone", "o telefone pagou já", "o telefone tá pago", "minha filha pediu e eu paguei o telefone", "a gente pagou o telefone", "minha filha pagou o telefone com o meu cartão"]) { const f = conta("iracema"), x = pede(f, plano(muda("feito", "sim", acha(f, "Telefone"))), frase); assert.match(liso(x.texto), /^Anotei: Telefone \(R\$ 49,90\): paga\.$/, `${frase}: ${x.texto}`); }
  // umas ela pagou, e outra a filha: cada uma do seu jeito, mesmo com as duas na mesma linha
  for (const frase of ["paguei a luz, e a minha filha pagou o telefone", "eu paguei a luz e minha filha vai pagar o telefone", "A luz eu já paguei na lotérica. E o telefone a minha filha é que vai pagar pra mim esse mês."]) {
    const f = conta("iracema"), x = pede(f, plano(muda("feito", "sim", [acha(f, "Luz"), acha(f, "Telefone")])), frase); assert.match(liso(x.texto), /• Luz \(R\$ 118,70\): paga\.\n• Telefone \(R\$ 49,90\): saiu das contas de dezembro/, `${frase}: ${x.texto}`);
  }
  // o Tiago pagou a parte dele, e a luz ela pagou: são duas coisas
  const g = conta("priscila"), tiago = itens(g).find((i) => i.tipo === "G" && /Tiago na luz/.test(i.nome))!, s = executarPlano(g, pedidoDoPlano(plano(muda("feito", "sim", tiago), muda("feito", "sim", acha(g, "Luz"))), itens(g), "o tiago pagou a parte dele e a luz ta paga", []), HOJE, ((x: Doc, i: { id: number }) => ({ undo: ops.updateIncome(x, i.id, { status: "Recebido" }) })) as never); assert.match(liso(s.texto), /Luz \(R\$ 210,00\): paga/, s.texto);
  // a fatura é das compras dela: diz que não sabe, e não marca como paga
  const h = conta("caique"), zero = vejo(h), y = pede(h, plano(muda("feito", "sim", acha(h, "Fatura do cartão", DEZ))), "meu pai pagou a fatura do cartão"); assert.match(liso(y.texto), /^Não mudei nada: a Fatura do cartão é feita das suas compras/); assert.deepEqual(vejo(h), zero);
});

test("tirar uma conta que já está paga é só deste mês, sem perguntar; quem cancelou para dali em diante, e o que pagou fica", () => {
  for (const [frase, vale, dez, jan] of [["tira a passagem", "", false, true], ["anotei a passagem errado, tira", "so_este", false, true], ["cancelei a passagem", "", true, false], ["cancelei a passagem", "daqui_em_diante", true, false]] as const) {
    const d = conta("caique"), zero = structuredClone(d), r = pede(d, plano(tira(acha(d, "Passagem"), { vale })), frase), tem = (m: string) => vejo(d, [m]).some((x) => x.includes("|Passagem|"));
    assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.deepEqual([tem(DEZ), tem(JAN)], [dez, jan], r.texto); assert.match(liso(r.texto), dez ? /de janeiro em diante\. A de dezembro fica como estava/ : /saiu das contas de dezembro\. Nos outros meses continua/); dinheiroBate(zero, d, frase);
    desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
});

test("tirar a que foi paga em duas vezes: as duas partes saem juntas, e desfazer volta", () => {
  for (const nome of ["Luz", "Yuri (eu devo)"]) {
    const d = conta(nome === "Luz" ? "priscila" : "caique"), deste = (x: Doc) => vejo(x, [DEZ]).filter((l) => l.includes(`|${nome}|`)), zero = vejo(d);
    pede(d, plano(divide(acha(d, nome), "50 pago; resto")), `paguei 50 do ${nome}`); pede(d, plano(muda("feito", "sim", acha(d, nome))), `paguei o resto do ${nome}`); assert.match(deste(d)[0], /\|0\|\d+$/);
    const paga = structuredClone(d), r = pede(d, plano(tira(acha(d, nome))), `tira ${nome}`); assert.ok(r.undo.length, r.texto); assert.deepEqual(deste(d), [], r.texto); dinheiroBate(paga, d, nome); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(paga)); assert.notDeepEqual(vejo(d), zero);
  }
});

test("a fatura paga com valor a mais: fica paga, e o app diz para onde foi o que passou", () => {
  // quanto falta e quanto já saiu, em dezembro e em janeiro; o livre dos dois meses não muda
  const andou = (d: Doc) => { const a = dinheiro(conta("caique")), b = dinheiro(d); return [0, 1].map((k) => [cent(b[k].falta - a[k].falta), cent(b[k].pago - a[k].pago), cent(b[k].livre - a[k].livre)]); };
  for (const [frase, naoDeu, ...p] of [
    ["paguei 400 no cartao, a fatura era 346,80 mas mandei a mais", "outro", (i: ItemDela) => muda("feito", "sim", i)], ["paguei 400 no cartao, a fatura era 346,80 mas mandei a mais", "", (i: ItemDela) => muda("feito", "sim", i), (i: ItemDela) => muda("valor", "400", i)], ["paguei 400 no cartao, a fatura era 346,80", "outro", (i: ItemDela) => muda("feito", "sim", i), (i: ItemDela) => muda("valor", "400", i)],
  ] as [string, Plano["naoDeu"], ...((i: ItemDela) => Mudanca)[]][]) {
    const d = conta("caique"), r = pede(d, { ...plano(...p.map((f) => f(acha(d, "Fatura do cartão", DEZ)))), naoDeu }, frase); assert.ok(r.undo.length, r.texto);
    assert.match(liso(r.texto), /Fatura do cartão \(R\$ 346,80\): paga\.\n• Fatura do cartão de janeiro .*faltam R\$ 293,60.*\n\nOs R\$ 53,20 a mais entraram na de janeiro\.$/, r.texto); assert.deepEqual(andou(d), [[-346.8, 346.8, 0], [-53.2, 53.2, 0]]);
  }
  // não cabe na seguinte: a deste mês fica paga, e ela sabe que o resto não foi guardado
  const d = conta("caique"), r = pede(d, { ...plano(muda("feito", "sim", acha(d, "Fatura do cartão", DEZ))), naoDeu: "outro" }, "paguei 800 no cartao"); assert.match(liso(r.texto), /^Anotei: Fatura do cartão \(R\$ 346,80\): paga\.\n\nOs R\$ 453,20 a mais eu ainda não guardo como crédito\.$/); assert.deepEqual(andou(d), [[-346.8, 346.8, 0], [0, 0, 0]]);
  // pagou menos do que a fatura: é uma parte, mesmo que quem leu só tenha dito "paga"
  const e = conta("caique"), s = pede(e, plano(muda("feito", "sim", acha(e, "Fatura do cartão", DEZ))), "paguei 300 no cartao"); assert.match(liso(s.texto), /pagos R\$ 300,00, faltam R\$ 46,80/, s.texto); assert.deepEqual(andou(e), [[-300, 300, 0], [0, 0, 0]]);
});

test("os centavos ditos separados, a metade do valor novo e a conta de dividir não viram pergunta", () => {
  for (const [quem, nome, frase, para, vale, fica] of [
    ["neide", "Internet", "inernet aumentou agora é 89 e 90 a partir de janero", "89,90", "daqui_em_diante", /de R\$ 79,90 para R\$ 89,90, de janeiro em diante/], ["iracema", "Farmácia", "a farmácia esse mês foi 228 reais e 50 centavos", "228,50", "so_este", /para R\$ 228,50/], ["neide", "Internet", "a internet esse mês é 89 90", "89.90", "so_este", /para R\$ 89,90/],
    ["priscila", "Condomínio", "o condomínio esse mês fechou em mil quatrocentos e trinta e cinco e vinte", "1435,20", "so_este", /para R\$ 1\.435,20/], ["priscila", "Condomínio", "o condomínio esse mês é a metade de 512", "512/2", "so_este", /para R\$ 256,00/], ["priscila", "Condomínio", "o condomínio esse mês é 512 dividido por 4", "512/4", "so_este", /para R\$ 128,00/],
  ] as const) { const d = conta(quem), r = pede(d, plano(muda("valor", para, acha(d, nome), { vale, desde: vale === "so_este" ? "" : JAN })), frase); if (!/1435/.test(para)) assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.doesNotMatch(r.texto, /O valor está certo/, frase); assert.match(liso(r.texto), fica, frase); }
  // o que ela não disse continua perguntando
  for (const [frase, para] of [["a internet agora é 89 esse mês", "89,90"], ["a internet esse mês é 120", "120/3"]] as const) { const d = conta("neide"); assert.match(pede(d, plano(muda("valor", para, acha(d, "Internet"), { vale: "so_este" })), frase).texto, /O valor está certo\?/, frase); }
});

test("'a república' é a conta República, e não a Internet da república; dito o nome da outra, pergunta", () => {
  const novo = (frase: string, nome: string) => { const d = conta("caique"); return pede(d, plano(muda("dia", "5", acha(d, nome), { vale: "daqui_em_diante", desde: JAN })), frase); };
  const r = novo("o dono da república agora quer todo dia 5, a desse mês já paguei", "República (aluguel)"); assert.ok(r.undo.length, r.texto); assert.match(liso(r.texto), /República \(aluguel\).*para 5 de janeiro, de janeiro em diante\. A de dezembro fica como estava/);
  const x = novo("a internet da república agora é todo dia 5 a partir de janeiro", "República (aluguel)"); assert.equal(x.undo.length, 0); assert.match(x.texto, /Você também tem \*Internet da república\*/);
});

test("o apelido da conta ('a net', 'a facul') vale como o nome; sem nome nenhum, confirma só a que entendeu; o valor dito também serve de nome", () => {
  for (const [quem, nome, frase, pergunta] of [["rafael", "Internet", "paguei a net", false], ["rafael", "Faculdade", "paguei a facul", false], ["rafael", "Internet", "paguei os 99,90", false], ["rafael", "Internet", "ja paguei aquela la", true]] as const) {
    const d = conta(quem), zero = structuredClone(d), r = pede(d, plano(muda("feito", "sim", acha(d, nome))), frase);
    if (!pergunta) { assert.ok(r.undo.length, `${frase}: ${r.texto}`); continue; }
    assert.deepEqual(vejo(d), vejo(zero)); assert.match(liso(r.texto), /É Internet mesmo\?$/); assert.doesNotMatch(r.texto, /Você também tem/); assert.ok(aperta(d, "pode mudar").undo.length);
  }
  // duas com o mesmo nome no meio: continua perguntando qual delas
  const d = soLuz(); d.recurring.push({ ...d.recurring[0], id: 3, conta: "Luz da loja", valor: 150 }); const zero = structuredClone(d);
  for (const [cita, outra] of [["Luz da loja", "Luz"], ["Luz", "Luz da loja"]]) { const r = pede(d, plano(muda("feito", "sim", acha(d, cita))), "paguei a luz"); assert.equal(r.undo.length, 0, r.texto); assert.match(liso(r.texto), new RegExp(`Você também tem ${outra} .*Qual delas é\\?`), r.texto); assert.deepEqual(vejo(d), vejo(zero)); delete d.esperando; }
});

// ───────── 2. dia e valor, só deste mês ou sempre ─────────

test("dia e valor: só deste mês, ou dali em diante; o que ela disse de um mês não muda os outros, e o dinheiro acompanha", () => {
  const so = { vale: "so_este" } as const, d5 = { vale: "daqui_em_diante" } as const, L = (m: string, v: number, dia: number, nome = "Luz") => `${m}|${nome}|${v}|0|${v}|${dia}`;
  const casos: [string, (i: ItemDela) => Mudanca[], string[], RegExp][] = [
    ["a luz só esse mês é dia 27", (i) => [muda("dia", "27", i, so)], [L(DEZ, 200, 27), L(JAN, 200, 20), L(FEV, 200, 20)], /Mudei: Luz \(R\$ 200,00\): do dia 20 para 27 de dezembro, só em dezembro/],
    ["a luz agora é todo dia 27", (i) => [muda("dia", "27", i, d5)], [L(DEZ, 200, 27), L(JAN, 200, 27), L(FEV, 200, 27)], /do dia 20 para 27 de dezembro, de dezembro em diante/],
    ["a luz a partir de janeiro vence dia 5", (i) => [muda("dia", "5", i, { ...d5, desde: JAN })], [L(DEZ, 200, 20), L(JAN, 200, 5), L(FEV, 200, 5)], /do dia 20 para 5 de janeiro, de janeiro em diante. A de dezembro fica como estava/],
    ["a luz deste mês veio 236,40", (i) => [muda("valor", "236,40", i, so)], [L(DEZ, 236.4, 20), L(JAN, 200, 20), L(FEV, 200, 20)], /Luz: de R\$ 200,00 para R\$ 236,40, só em dezembro/],
    ["a luz de janeiro vai vir 236,40", (i) => [muda("valor", "236,40", i, { ...so, desde: JAN })], [L(DEZ, 200, 20), L(JAN, 236.4, 20), L(FEV, 200, 20)], /de R\$ 200,00 para R\$ 236,40, só em janeiro/],
    ["a luz subiu 10%, agora é sempre assim", (i) => [muda("valor", "+10%", i, d5)], [L(DEZ, 220, 20), L(JAN, 220, 20), L(FEV, 220, 20)], /de R\$ 200,00 para R\$ 220,00, de dezembro em diante/],
    ["a luz de dezembro veio 236,40, e de janeiro pra frente fica 210 todo dia 25", (i) => [muda("valor", "236,40", i, so), muda("valor", "210", i, { ...d5, desde: JAN }), muda("dia", "25", i, { ...d5, desde: JAN })], [L(DEZ, 236.4, 20), L(JAN, 210, 25), L(FEV, 210, 25)], /só em dezembro[^]*de janeiro em diante/],
    ["a luz de janeiro é 236,40 e a de fevereiro é 180", (i) => [muda("valor", "236,40", i, { ...so, desde: JAN }), muda("valor", "180", i, { ...so, desde: FEV })], [L(DEZ, 200, 20), L(JAN, 236.4, 20), L(FEV, 180, 20)], /só em janeiro[^]*só em fevereiro/],
    ["paguei 90 da luz, e agora ela é todo dia 27", (i) => [divide(i, "90 pago; resto"), muda("dia", "27", i, d5)], [`${DEZ}|Luz|200|90|110|27`, L(JAN, 200, 27), L(FEV, 200, 27)], /pagos R\$ 90,00, faltam R\$ 110,00, para 27 de dezembro/],
    ["não é luz, é Enel", (i) => [muda("nome", "Enel", i)], [L(DEZ, 200, 20, "Enel"), L(JAN, 200, 20, "Enel"), L(FEV, 200, 20, "Enel")], /agora é Enel/],
  ];
  for (const [frase, p, fica, diz] of casos) for (const ate of [DEZ, JAN]) {
    const d = soLuz(ate), zero = structuredClone(d), r = pede(d, plano(...p(acha(d, "Luz"))), frase);
    assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.match(liso(r.texto), diz, frase);
    assert.deepEqual(daLuz(vejo(d)).slice(0, 3), fica, `${frase} (${ate})\n${r.texto}`); assert.deepEqual(vejo(d).filter((x) => x.includes("Aluguel")), vejo(zero).filter((x) => x.includes("Aluguel")));
    dinheiroBate(zero, d, frase); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero), `desfazer: ${frase}`);
  }
});

test("o valor novo, sem dizer se é só neste mês ou sempre: muda só neste, na hora, com o botão 'Todo mês'; quem já pagou a deste mês muda dali em diante", () => {
  for (const [frase, para, novo] of [["a luz é 230", "230", 230], ["a luz veio 214", "214", 214], ["a luz veio 30 a mais", "+30", 230]] as const) for (const ate of [DEZ, FEV]) {
    const d = soLuz(ate), zero = structuredClone(d), r = pede(d, plano(muda("valor", para, acha(d, "Luz"))), frase);
    assert.match(liso(r.texto), new RegExp(`^Mudei: Luz: de R\\$ 200,00 para R\\$ ${novo},00, só em dezembro\\.\\n\\nSe for todo mês, mande todo mês\\.$`), `${frase}: ${r.texto}`); assert.deepEqual(r.botoes, [{ titulo: "Todo mês", texto: `todo mês · Luz, ${para === "+30" ? "R$ 30,00 a mais" : `R$ ${novo},00`}` }]);
    assert.deepEqual(daLuz(vejo(d)).slice(0, 3), [`${DEZ}|Luz|${novo}|0|${novo}|20`, `${JAN}|Luz|200|0|200|20`, `${FEV}|Luz|200|0|200|20`]); dinheiroBate(zero, d, frase);
    const soDez = structuredClone(d), f = aperta(d, "todo mês");
    assert.match(liso(f.texto), new RegExp(`de R\\$ 200,00 para R\\$ ${novo},00, de janeiro em diante\\. A de dezembro continua em R\\$ ${novo},00\\.$`)); assert.equal(f.botoes, undefined);
    assert.deepEqual(daLuz(vejo(d)).slice(0, 3), [DEZ, JAN, FEV].map((m) => `${m}|Luz|${novo}|0|${novo}|20`), frase); dinheiroBate(zero, d, frase);
    desfaz(d, f.undo); assert.deepEqual(vejo(d), vejo(soDez)); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
  // ela falou de todos os meses, e o cérebro não marcou: aí pergunta, e nada muda antes
  for (const frase of ["a luz é 230 todo mês", "a luz agora é sempre 230", "a luz é 230 por mês daqui pra frente"]) for (const [botao, jan] of [["só em dezembro", "200|0|200|20"], ["todo mês", "230|0|230|20"]] as const) {
    const d = soLuz(), zero = structuredClone(d), r = pede(d, plano(muda("valor", "230", acha(d, "Luz"))), frase);
    assert.equal(r.undo.length, 0, r.texto); assert.match(liso(r.texto), /É só em dezembro ou todo mês\?/); assert.deepEqual(r.botoes?.map((b) => b.titulo).slice(0, 2), ["Só em dezembro", "Todo mês"]); assert.deepEqual(vejo(d), vejo(zero));
    const f = aperta(d, botao); assert.deepEqual(daLuz(vejo(d)).slice(0, 2), [`${DEZ}|Luz|230|0|230|20`, `${JAN}|Luz|${jan}`], `${frase}, ${botao}: ${f.texto}`); dinheiroBate(zero, d, frase);
    desfaz(d, f.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
  // o aluguel de dezembro já foi pago: o valor e o dia novos são da próxima em diante, e o que ela pagou fica
  for (const [m, jan] of [[{ campo: "valor", para: "950" }, "950|0|950|10"], [{ campo: "dia", para: "7" }, "900|0|900|7"]] as const) for (const vale of ["", "daqui_em_diante"] as const) {
    const d = soLuz(), zero = structuredClone(d); let r = pede(d, plano(muda(m.campo, m.para, acha(d, "Aluguel"), { vale })), `o aluguel agora é ${m.para}`);
    // o dia, sem ela dizer de quando: a de dezembro já está paga, e o app confirma
    assert.equal(r.undo.length > 0, !(m.campo === "dia" && !vale) && !(m.campo === "valor" && !vale), r.texto);
    if (m.campo === "dia" && !vale) { assert.match(liso(r.texto), /A de dezembro já está paga\. Mudo de janeiro em diante\?$/); assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Sim, de janeiro", "Deixa como está"]); }
    if (!r.undo.length) { assert.deepEqual(vejo(d), vejo(zero)); r = aperta(d, "todo mês"); }
    assert.ok(r.undo.length, r.texto); assert.match(liso(r.texto), /de janeiro em diante\. A de dezembro fica como estava/);
    assert.deepEqual(vejo(d).filter((x) => x.includes("Aluguel")).slice(0, 2), [`${DEZ}|Aluguel|900|900|0|10`, `${JAN}|Aluguel|${jan}`], r.texto); dinheiroBate(zero, d, r.texto);
  }
});

test("o dia novo da conta, sem dizer até quando: vale só neste mês, na hora, e 'todo mês' leva para os outros; a que já está paga pergunta", () => {
  const mude = (d: Doc, para: string, frase: string, ...quais: string[]) => pede(d, plano(muda("dia", para, quais.map((q) => acha(d, q)))), frase);
  for (const [frase, para, dia] of [["a luz passa pro dia 27", "27", 27], ["a luz vence dia 27", "27", 27], ["empurra a luz uma semana", "+7", 27], ["a luz pro dia 27?", "27", 27], ["tem como a luz ir pro dia 27 não?", "27", 27], ["passa a luz pro dia 27, viu?", "27", 27]] as const) for (const ate of [DEZ, FEV]) {
    const d = soLuz(ate), zero = structuredClone(d), r = mude(d, para, frase, "Luz");
    assert.match(liso(r.texto), /^Mudei: Luz \(R\$ 200,00\): do dia 20 para 27 de dezembro, só em dezembro\.\n\nSe for todo mês, mande todo mês\.$/, `${frase}: ${r.texto}`); assert.deepEqual(r.botoes, [{ titulo: "Todo mês", texto: "todo mês · Luz, dia 27" }]);
    assert.deepEqual(daLuz(vejo(d)).slice(0, 3), [`${DEZ}|Luz|200|0|200|${dia}`, `${JAN}|Luz|200|0|200|20`, `${FEV}|Luz|200|0|200|20`]); dinheiroBate(zero, d, frase);
    const soDez = structuredClone(d), f = aperta(d, "todo mês");
    assert.match(liso(f.texto), /do dia 20 para 27 de janeiro, de janeiro em diante\. A de dezembro continua no dia 27\.$/, f.texto); assert.equal(f.botoes, undefined);
    assert.deepEqual(daLuz(vejo(d)).slice(0, 3), [DEZ, JAN, FEV].map((m) => `${m}|Luz|200|0|200|27`), frase); dinheiroBate(zero, d, frase);
    desfaz(d, f.undo); assert.deepEqual(vejo(d), vejo(soDez)); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
  // ela responde com as palavras dela, e o "ok" ou o "não" solto não muda mais nada
  for (const [diz, faz] of [["é todo mês", "todo"], ["Todos os meses", "todo"], ["sempre", "todo"], ["não, só esse mês", "fica"], ["só em dezembro", "fica"], ["não", "fica"], ["ok", null], ["deixa como está", null], ["só em janeiro", null], ["mercado 45", null]] as const) {
    const d = soLuz(); mude(d, "27", "a luz passa pro dia 27", "Luz"); const r = respostaDoPlano(diz, d, new Date());
    assert.equal(!r ? null : "pedido" in r ? "todo" : r.reply === "Certo, fica só em dezembro." ? "fica" : r.reply, faz, diz);
  }
  // duas de uma vez: as duas, e o todo mês vale para as duas. Com uma já paga no meio, ela fica como está
  const d = conta("rafael"), zero = structuredClone(d), r = mude(d, "20", "todas as conta q vense dia 15 pasa pro 20", "Luz", "Internet"), so = (m: string) => vejo(d).filter((x) => x.startsWith(m) && /\|(?:Luz|Internet)\|/.test(x)).map((x) => x.split("|").pop());
  assert.match(liso(r.texto), /^Mudei:\n• Luz .*, só em dezembro\.\n• Internet .*, só em dezembro\.\n\nFicaram como estavam: .*\n\nSe for todo mês, mande todo mês\.$/s, r.texto); assert.deepEqual([so(DEZ), so(JAN)], [["20", "20"], ["15", "15"]]);
  aperta(d, "todo mês"); assert.deepEqual([so(DEZ), so(JAN)], [["20", "20"], ["20", "20"]]); dinheiroBate(zero, d, "as duas todo mês");
  const e = soLuz(), junto = mude(e, "27", "a luz e o aluguel passam pro dia 27", "Luz", "Aluguel");
  assert.match(liso(junto.texto), /^Mudei: Luz .*só em dezembro\.\n\nJá estava assim: Aluguel \(já está paga\)\.\n\nSe for todo mês/s, junto.texto); assert.deepEqual(vejo(e).filter((x) => x.includes("Aluguel")), vejo(soLuz()).filter((x) => x.includes("Aluguel")));
  // o dia que já passou, e a dúvida de verdade, continuam perguntando
  for (const [frase, para] of [["a luz passa pro dia 5", "5"], ["acho que a luz passa pro dia 27", "27"], ["a luz vence dia 27?", "27"], ["se eu não receber, a luz passa pro dia 27", "27"]] as const) { const g = soLuz(), antes = vejo(g); assert.equal(mude(g, para, frase, "Luz").undo.length, 0, frase); assert.deepEqual(vejo(g), antes); assert.ok(g.esperando?.plano?.opcoes.length, frase); if (para === "5") assert.deepEqual(g.esperando!.plano!.opcoes.map((o) => o.texto), ["só em dezembro", "todo mês"]); }
});

test("a conta que já tem uma parte paga e muda de valor ou de dia: a parte paga fica, e o que falta é a diferença", () => {
  const d = soLuz(); pede(d, plano(divide(acha(d, "Luz"), "60 pago; resto")), "paguei 60 da luz");
  const zero = structuredClone(d), casos: [string, Mudanca[], string[]][] = [
    ["a luz deste mês na verdade é 230", [muda("valor", "230", acha(d, "Luz"), { vale: "so_este" })], [`${DEZ}|Luz|230|60|170|20`, `${JAN}|Luz|200|0|200|20`]],
    ["a luz agora é 230 sempre", [muda("valor", "230", acha(d, "Luz"), { vale: "daqui_em_diante" })], [`${DEZ}|Luz|230|60|170|20`, `${JAN}|Luz|230|0|230|20`]],
    ["o resto da luz é dia 28", [muda("dia", "28", acha(d, "Luz"), { vale: "so_este" })], [`${DEZ}|Luz|200|60|140|28`, `${JAN}|Luz|200|0|200|20`]],
  ];
  for (const [frase, ms, fica] of casos) { const c = structuredClone(d), r = pede(c, plano(...ms), frase); assert.deepEqual(daLuz(vejo(c)).slice(0, 2), fica, r.texto); dinheiroBate(zero, c, frase); desfaz(c, r.undo); assert.deepEqual(vejo(c), vejo(zero), frase); }
  const menos = pede(d, plano(muda("valor", "50", acha(d, "Luz"), { vale: "so_este" })), "a luz é 50"); assert.equal(menos.undo.length, 0); assert.match(liso(menos.texto), /já foram pagos R\$ 60,00/);
});

// ───────── 3. adiar para outro mês ─────────

test("adiar para outro mês: sai da soma deste e entra na do outro, com o nome dizendo de qual é; a de lá continua lá", () => {
  const d = soLuz(), zero = structuredClone(d), r = pede(d, plano(muda("mes", `${JAN}-05`, acha(d, "Luz"))), "a luz desse mês só pago dia 5 de janeiro");
  assert.match(liso(r.texto), /Mudei: Luz \(R\$ 200,00\): de 20 de dezembro para 5 de janeiro\. Nos outros meses não muda/);
  assert.deepEqual(daLuz(vejo(d)).slice(0, 3), [`${JAN}|Luz de dezembro|200|0|200|5`, `${JAN}|Luz|200|0|200|20`, `${FEV}|Luz|200|0|200|20`]);
  const [a, b] = [dinheiro(zero), dinheiro(d)]; assert.deepEqual([b[0].livre - a[0].livre, b[0].falta - a[0].falta, b[1].livre - a[1].livre, b[1].falta - a[1].falta], [200, -200, -200, 200]); dinheiroBate(zero, d, "adiada");
  // dá para pagar a que foi, sem mexer na de janeiro
  const i = acha(d, "Luz de dezembro"), p = pede(d, plano(muda("feito", "sim", i)), "paguei a luz de dezembro"); assert.ok(p.undo.length, p.texto);
  assert.deepEqual(daLuz(vejo(d)).slice(0, 2), [`${JAN}|Luz de dezembro|200|200|0|5`, `${JAN}|Luz|200|0|200|20`]);
  desfaz(d, p.undo); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  // a avulsa vai inteira, com o nome dela
  const y = conta("caique"), z = structuredClone(y), f = pede(y, plano(muda("mes", `${JAN}-10`, acha(y, "Yuri (eu devo)"))), "o que devo pro yuri eu pago dia 10 de janeiro");
  assert.deepEqual(vejo(y).filter((x) => x.includes("Yuri")), [`${JAN}|Yuri (eu devo)|75|0|75|10`], f.texto); dinheiroBate(z, y, "Yuri"); desfaz(y, f.undo); assert.deepEqual(vejo(y), vejo(z));
});

test("adiar o que falta de uma conta que ela já pagou em parte: o pago fica neste mês, e só o resto vai para o outro", () => {
  for (const juntos of [true, false]) {
    const d = soLuz(), zero = structuredClone(d), undo = [];
    if (juntos) undo.push(...pede(d, plano(divide(acha(d, "Luz"), `60 pago; resto ${JAN}-08`)), "paguei 60 da luz e o resto fica pra 8 de janeiro").undo);
    else for (const [m, t] of [[() => divide(acha(d, "Luz"), "60 pago; resto"), "paguei 60 da luz"], [() => muda("mes", `${JAN}-08`, acha(d, "Luz")), "o resto da luz fica pra 8 de janeiro"]] as const) { const r = pede(d, plano(m()), t); assert.ok(r.undo.length, r.texto); undo.push(...r.undo); }
    const l = daLuz(vejo(d)); assert.deepEqual(l.filter((x) => x.startsWith(JAN)), [`${JAN}|Luz de dezembro|140|0|140|8`, `${JAN}|Luz|200|0|200|20`], String(juntos));
    assert.deepEqual(l.filter((x) => x.startsWith(DEZ)).map((x) => x.split("|").slice(2, 5).join("|")), ["60|60|0"], l.join("\n"));
    dinheiroBate(zero, d, `o resto adiado, ${juntos}`); desfaz(d, undo); assert.deepEqual(vejo(d), vejo(zero));
  }
});

test("'paguei 400, o resto fica pra janeiro': o resto só com o mês vai para lá, no dia de sempre, sem perguntar em que mês é", () => {
  for (const [nome, para, frase, pago, falta] of [["Aluguel", "400 pago; resto 2027-01", "paguei 400 do aluguel e o resto fica pra janeiro", 400, 300], ["Aluguel", "resto 2027-01; 400 pago", "paguei 400 do aluguel e o resto eu pago mês que vem", 400, 300], ["Luz", "50 pago; resto 2027-01", "paguei 50 da luz, o resto só ano que vem", 50, 92]] as const) {
    const d = conta("neide"), zero = structuredClone(d), i = acha(d, nome, DEZ), r = pede(d, plano(divide(i, para)), frase); assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.match(liso(r.texto), /para (?:12|16) de janeiro\. Nos outros meses não muda/);
    const era = vejo(zero), novo = vejo(d).filter((x) => !era.includes(x)); assert.deepEqual(novo.map((x) => x.split("|").slice(0, 5).join("|")).sort(), [`${DEZ}|${nome}|${pago}|${pago}|0`, `${JAN}|${nome} de dezembro|${falta}|0|${falta}`]); assert.equal(vejo(d).length, era.length + 1);
    desfaz(d, r.undo); assert.deepEqual(vejo(d), era);
  }
});
test("adiar sem dizer o dia: 'pro começo de janeiro' pergunta o dia, e nada muda; 'fica pra janeiro' guarda o dia de sempre e diz qual é", () => {
  const d = conta("priscila"), zero = structuredClone(d), r = pede(d, plano(muda("mes", JAN, acha(d, "Sofá"))), "o sofá de dezembro vai ficar pro começo de janeiro");
  assert.equal(r.undo.length, 0); assert.match(liso(r.texto), /Em que dia de janeiro você paga Sofá/); assert.deepEqual(vejo(d), vejo(zero));
  delete d.esperando;
  const f = pede(d, plano(muda("mes", JAN, acha(d, "Sofá"))), "o sofá de dezembro fica pra janeiro"); assert.match(liso(f.texto), /de 28 de dezembro para 28 de janeiro/); dinheiroBate(zero, d, "Sofá");
  assert.deepEqual(vejo(d).filter((x) => x.includes("Sofá")).slice(0, 2), [`${JAN}|Sofá de dezembro|230|0|230|28`, `${JAN}|Sofá|230|0|230|28`]);
});

test("a fatura que fechou: o mínimo pago, o resto para o mês que vem sai desta e entra na de lá, com o aviso dos juros", () => {
  const d = conta("jaqueline"), zero = structuredClone(d), f = itens(d).find((x) => x.codigo.startsWith("F") && x.mes === DEZ)!, r = pede(d, plano(divide(f, `190 pago; resto ${JAN}-28`)), "paguei 190 do cartão e o resto vai pro dia 28 de janeiro");
  assert.match(liso(r.texto), /pagos R\$ 190,00, faltam R\$ 1\.070,00, para 28 de janeiro\. No banco ela continua vencendo dia 28, e o que ficar sem pagar lá tem juros/);
  const [a, b] = [dinheiro(zero), dinheiro(d)]; assert.deepEqual([cent(b[0].falta - a[0].falta), cent(b[1].falta - a[1].falta), cent(b[0].livre - a[0].livre), cent(b[1].livre - a[1].livre)], [-1260, 1070, 1070, -1070]);
  desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero)); assert.deepEqual(dinheiro(d), dinheiro(zero));
});

// ───────── o sorteio: a conta feita por fora ─────────

interface Regra { campo: "valor" | "dia" | "nome" | "mes" | "paga" | "parte" | "apagar" | "partes"; para: string; mes: string; sempre: boolean; calou?: true }
/** Como cada mês tem de ficar, feito só das regras: a conta é de 200, dia 20, e de dezembro ela já podia ter pago `tinha`. (Do que já foi pago, o dia não importa.) */
function porFora(regras: Regra[], tinha = 0, acaba = MESES[MESES.length - 1]): string[] {
  const fica: string[] = [], linha = (mes: string, nome: string, total: number, pago: number, dia: number) => { if (MESES.includes(mes)) fica.push([mes, nome, cent(total), cent(pago), cent(total - pago), total - pago > 0.004 ? dia : "-"].join("|")); };
  const nome = regras.find((r) => r.campo === "nome")?.para ?? "Luz";
  for (const m of MESES.filter((k) => k <= acaba)) {
    const vale = (campo: Regra["campo"]) => regras.find((r) => r.campo === campo && !r.sempre && r.mes === m)?.para ?? regras.filter((r) => r.campo === campo && r.sempre && r.mes <= m).sort((a, b) => a.mes.localeCompare(b.mes)).pop()?.para;
    const ja = m === DEZ ? tinha : 0;
    if (vale("apagar") !== undefined) { if (ja) linha(m, nome, ja, ja, 0); continue; }
    // "já paguei, deu 150", com 40 já pagos: os 150 são o que saiu agora; se passa do que faltava, o app pergunta, e aqui são já com os 40
    const so = regras.find((r) => r.campo === "valor" && !r.sempre && r.mes === m), alem = ja && vale("paga") !== undefined && so && Number(so.para) < 200 ? ja : 0;
    const valor = Number(vale("valor") ?? 200) + alem, dia = Number(vale("dia") ?? 20), pago = ja + Number(vale("parte") ?? 0), foi = vale("mes"), partes = vale("partes")?.split(";").map(Number), deQual = `${nome} de ${monthName(m).toLowerCase()}`;
    if (vale("paga") !== undefined) linha(m, nome, valor, valor, dia);
    else if (foi) { if (pago) linha(m, nome, pago, pago, dia); linha(foi.slice(0, 7), deQual, valor - pago, 0, Number(foi.slice(8))); }
    else if (partes) partes.forEach((d, n) => linha(m, n ? `${nome} (2 de 2)` : nome, n ? valor - pago - cent((valor - pago) / 2) : pago + cent((valor - pago) / 2), n ? 0 : pago, d));
    else linha(m, nome, valor, pago, dia);
  }
  return fica.sort();
}
const semDiaDaPaga = (l: string[]) => l.map((x) => (x.split("|")[4] === "0" ? `${x.split("|").slice(0, 5).join("|")}|-` : x)).sort();

test("sorteio: planos de uma a quatro linhas da mesma conta (pagar, pagar uma parte, valor, dia, nome, adiar, dividir, cancelar), cada uma com o seu mês: cada mês e o dinheiro ficam como a conta feita por fora, ou o app pergunta", () => {
  let s = 20261230; const sorte = (n: number) => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return (s >> 8) % n; }, um = <T,>(l: T[]) => l[sorte(l.length)];
  let gravou = 0, botoes = 0; const juntos = new Set<string>(), nao: string[] = [];
  for (let k = 0; k < Number(process.env.SORTEIO ?? 500); k++) {
    // às vezes ela já tinha pago uma parte da de dezembro
    // (e às vezes é a primeira de três parcelas)
    const tres = sorte(4) === 0, d = soLuz(um([DEZ, JAN, FEV]), tres ? 3 : null), tinha = um([0, 0, 40]), regras: Regra[] = [];
    if (tinha) assert.ok(pede(d, plano(divide(acha(d, "Luz"), "40 pago; resto")), "paguei 40 da luz").undo.length);
    const zero = structuredClone(d);
    for (let n = 1 + sorte(4), volta = 0; regras.length < n && volta < 40; volta++) {
      const campo = um<Regra["campo"]>(["valor", "valor", "dia", "dia", "nome", "mes", "paga", "parte", "parte", "apagar", "partes"]), sempre = ["valor", "dia", "apagar"].includes(campo) && sorte(2) === 0, mes = ["paga", "parte"].includes(campo) ? DEZ : campo === "nome" ? DEZ : um(MESES.slice(0, 3));
      const para = campo === "valor" ? String(um([150, 230, 260, 310, 410])) : campo === "dia" ? String(um([14, 18, 21, 27, 28])) : campo === "nome" ? um(["Enel", "Energia da casa"]) : campo === "mes" ? `${addMonths(mes, 1)}-0${um([5, 8])}` : campo === "partes" ? um(["14;28", "15;27"]) : campo === "parte" ? String(um([60, 90, 120])) : "";
      const nova = { campo, para, mes, sempre }, alcanca = (a: Regra, b: Regra) => a.mes === b.mes || (a.sempre && a.mes < b.mes), no = (r: Regra, ...c: Regra["campo"][]) => c.includes(r.campo) && r.mes === mes && !r.sempre;
      // o que ela não diria junto: a mesma coisa duas vezes, tirar e mudar, pagar e adiar, mudar o dia do que vai para outro mês
      const briga = (a: Regra, b: Regra) => (["mes", "partes", "paga"].includes(a.campo) && no(b, "mes", "partes", "paga")) || (["mes", "partes", "paga"].includes(a.campo) && b.campo === "dia" && !b.sempre && a.mes === b.mes) || (a.campo === "parte" && no(b, "paga", "partes"));
      if (regras.some((r) => (r.campo === campo && r.mes === mes && r.sempre === sempre) || (r.campo === "nome" && campo === "nome") || (r.campo === "apagar" && (campo === "apagar" || alcanca(r, nova))) || (campo === "apagar" && alcanca(nova, r)) || briga(r, nova) || briga(nova, r))) continue;
      regras.push(nova);
    }
    // às vezes ela não diz se é só neste mês ou sempre: o app pergunta, e ela aperta
    const quieta = regras.find((r) => (r.campo === "valor" || r.campo === "dia") && r.mes === DEZ);
    if (quieta && sorte(3) && regras.every((r) => r === quieta || r.campo === "nome" || (r.campo === "parte" && quieta.campo === "dia"))) quieta.calou = true;
    const i = acha(d, "Luz"), mudancas: Mudanca[] = [];
    for (const r of regras) {
      const mais = { vale: r.calou || r.campo === "nome" ? "" as const : r.sempre ? "daqui_em_diante" as const : "so_este" as const, desde: r.calou || (r.mes === DEZ && sorte(2)) ? "" : r.mes }, foi = regras.find((x) => x.campo === "mes" && x.mes === r.mes);
      // "paguei 60 e o resto fica para 8 de janeiro" é uma linha só
      if (r.campo === "mes" && regras.some((x) => x.campo === "parte" && x.mes === r.mes)) continue;
      if (r.campo === "parte") mudancas.push(divide(i, `${r.para} pago; resto${foi ? ` ${foi.para}` : ""}`, { ...mais, vale: um(["", "so_este"]) }));
      else if (r.campo === "partes") mudancas.push(divide(i, r.para.split(";").map((x) => `metade ${r.mes}-${x}`).join("; "), mais));
      else mudancas.push(r.campo === "apagar" ? tira(i, mais) : r.campo === "paga" ? muda("feito", "sim", i) : muda(r.campo, r.para, i, r.campo === "mes" ? { ...mais, desde: r.mes === DEZ ? "" : r.mes } : mais));
    }
    const diz = (r: Regra) => { const mes = monthName(r.mes).toLowerCase(), o = r.campo === "apagar" ? "não pago mais" : r.campo === "paga" ? "já paguei" : r.campo === "parte" ? `paguei ${r.para}` : r.campo === "nome" ? `chama ${r.para}` : r.campo === "mes" ? `só pago dia ${Number(r.para.slice(8))} de ${monthName(r.para.slice(0, 7)).toLowerCase()}` : r.campo === "dia" ? `é dia ${r.para}` : r.campo === "partes" ? `pago metade dia ${r.para.replace(";", " e metade dia ")}` : `é ${r.para}`; return ["paga", "parte", "nome"].includes(r.campo) || r.calou ? o : r.sempre ? `a partir de ${mes} ${o}` : `a de ${mes} ${o}`; };
    const frase = `a luz ${regras.map(diz).join(", e ")}`, como = `${mudancas.map((m) => [m.faz === "mudar" ? `${m.campo} ${m.para}` : `${m.faz} ${m.para}`, m.vale, m.desde].join(" ")).join("; ")}\n${frase}`;
    let r = pede(d, plano(...mudancas), frase); const undo = [...r.undo];
    for (let v = 0; v < 3 && !undo.length && d.esperando?.plano?.opcoes.length; v++) {
      assert.deepEqual(vejo(d), vejo(zero), `perguntou e gravou: ${como}`);
      const l = d.esperando.plano.opcoes, b = l.find((x) => /todo mês/i.test(x.texto)), c = regras.find((x) => x.calou); if (c && b) botoes++;
      if (c && b && c.campo === "valor") c.sempre = sorte(2) === 0;
      r = aperta(d, (l.find((x) => x.texto === "foi a conta toda" || x.texto === "já com eles") ?? (c && b && c.sempre ? b : l[0])).texto); undo.push(...r.undo);
    }
    // o dia ou o valor novo, sem ela dizer até quando: ficou só neste mês, e às vezes ela aperta "todo mês"
    const quieto = regras.find((x) => x.calou);
    if (quieto && undo.length && d.esperando?.plano?.oferta) { quieto.sempre = sorte(2) === 0; if (quieto.sempre) { botoes++; const mais = aperta(d, "todo mês"); assert.ok(mais.undo.length, `${como}\n${mais.texto}`); undo.push(...mais.undo); } }
    if (!undo.length) { nao.push(`${como}: ${liso(r.texto)}`); assert.deepEqual(vejo(d), vejo(zero), `recusou e gravou: ${como}`); continue; }
    gravou++; juntos.add(regras.map((x) => `${x.campo}${x.sempre ? "+" : ""}`).sort().join());
    assert.deepEqual(semDiaDaPaga(daLuz(vejo(d))), porFora(regras, tinha, tres ? FEV : undefined), `${tres ? "três parcelas; " : ""}${tinha ? `já tinha pago ${tinha}; ` : ""}${como}\n${liso(r.texto)}`); dinheiroBate(zero, d, como);
    desfaz(d, undo); assert.deepEqual(vejo(d), vejo(zero), `desfazer: ${como}`);
  }
  if (process.env.SORTEIO) console.error(`gravou ${gravou}, ${juntos.size} combinações, ${botoes} botões\n${nao.slice(0, 40).join("\n")}`);
  assert.ok(gravou > 440, `gravou só ${gravou}; ${nao.slice(0, 12).join("\n")}`);
  assert.ok(juntos.size > 70 && botoes > 10, `${juntos.size} combinações, ${botoes} de "todo mês"`);
});

test("a conta avulsa: todas as combinações de até três mudanças ficam como a conta feita por fora, ou o app recusa sem gravar", () => {
  const usa = (["valor", "dia", "nome", "mes", "paga", "parte", "apagar", "partes"] as const), para = { valor: "260", dia: "27", nome: "Dentista da Ana", mes: `${JAN}-08`, paga: "", parte: "90", apagar: "", partes: "14;28" };
  const comDentista = (outra: boolean) => { const d = soLuz(); d.recurring = d.recurring.filter((r) => r.id !== 1); const b = (id: number, month: string) => ({ id, month, conta: "Dentista", tipo: "Fixa", dia: 20, valor: 200, pago: false, noCartao: false, previsto: true, origem: "app", createdAt: `${DEZ}-01T12:00:00Z` }); d.bills = [b(1, DEZ), ...(outra ? [b(2, JAN)] : [])] as never; return d; };
  let gravou = 0;
  for (const outra of [false, true]) for (let k = 1; k < 1 << usa.length; k++) {
    const c = usa.filter((_, n) => k & (1 << n)), tem = (x: string) => c.includes(x as never);
    if (c.length > 3 || (tem("apagar") && c.length > 1) || (tem("paga") && (tem("mes") || tem("parte") || tem("partes") || tem("dia"))) || (tem("partes") && (tem("mes") || tem("dia") || tem("parte"))) || (tem("mes") && tem("dia"))) continue;
    const d = comDentista(outra), zero = structuredClone(d), i = itens(d).find((x) => x.nome === "Dentista" && x.mes === DEZ)!, ms = c.flatMap((x): Mudanca[] => (x === "apagar" ? [tira(i)] : x === "paga" ? [muda("feito", "sim", i)] : x === "parte" ? [divide(i, `90 pago; resto${tem("mes") ? ` ${para.mes}` : ""}`)] : x === "partes" ? [divide(i, `metade ${DEZ}-14; metade ${DEZ}-28`)] : x === "mes" && tem("parte") ? [] : [muda(x, para[x], i)]));
    const frase = `o dentista de dezembro: ${c.map((x) => ({ valor: "é 260", dia: "é dia 27", nome: "chama Dentista da Ana", mes: "só dia 8 de janeiro", paga: "já paguei", parte: "paguei 90", apagar: "não vou mais", partes: "metade dia 14 e metade dia 28" })[x]).join(", ")}`;
    let r = pede(d, plano(...ms), frase); const undo = [...r.undo];
    for (let v = 0; v < 2 && !undo.length && d.esperando?.plano?.opcoes.length; v++) { assert.deepEqual(vejo(d), vejo(zero)); const l = d.esperando.plano.opcoes; r = aperta(d, (l.find((x) => x.texto === "foi a conta toda") ?? l[0]).texto); undo.push(...r.undo); }
    const nome = tem("nome") ? para.nome : "Dentista", valor = tem("valor") ? 260 : 200, dia = tem("dia") ? 27 : 20, pago = tem("parte") ? 90 : 0, linha = (mes: string, n: string, t: number, p: number, q: number) => [mes, n, t, p, t - p, t - p ? q : "-"].join("|");
    const fica = [...(outra ? [`${JAN}|Dentista|200|0|200|20`] : []), ...(tem("apagar") ? [] : tem("paga") ? [linha(DEZ, nome, valor, valor, 0)] : tem("mes") ? [...(pago ? [linha(DEZ, nome, 90, 90, 0)] : []), linha(JAN, outra && !tem("nome") ? "Dentista de dezembro" : nome, valor - pago, 0, 8)] : tem("partes") ? [linha(DEZ, `${nome} (1 de 2)`, valor / 2, 0, 14), linha(DEZ, `${nome} (2 de 2)`, valor / 2, 0, 28)] : [linha(DEZ, nome, valor, pago, dia)])].sort();
    assert.ok(undo.length, `${frase}: ${r.texto}`); gravou++;
    assert.deepEqual(semDiaDaPaga(vejo(d).filter((x) => !x.includes("Aluguel"))), fica, `${frase}\n${liso(r.texto)}`); dinheiroBate(zero, d, frase);
    desfaz(d, undo); assert.deepEqual(vejo(d), vejo(zero), `desfazer: ${frase}`);
  }
  assert.ok(gravou > 40, String(gravou));
});

test("a fatura: paga, uma parte, o dia e o resto para outro mês, nas seis contas da prova; o que não dá para fazer é dito e nada muda", () => {
  let gravou = 0; const nao: string[] = [];
  for (const quem of fs.readdirSync(PASTA).map((f) => f.replace(".json", ""))) for (const f of itens(conta(quem)).filter((x) => x.codigo.startsWith("F") && x.falta && x.mes === DEZ)) {
    const parte = cent(f.falta * 0.4), falta = cent(f.falta - parte), n2 = (v: number) => v.toFixed(2).replace(".", ","), casos: [string, Mudanca[], number, number, number][] = [
      // o que muda em dezembro (o que falta pagar), no livre de dezembro e no que falta em janeiro
      ["paguei a fatura", [muda("feito", "sim", f)], -f.falta, 0, 0], [`paguei ${n2(parte)} da fatura`, [divide(f, `${n2(parte)} pago; resto`)], -parte, 0, 0], ["a fatura eu só pago dia 29", [muda("dia", "29", f)], 0, 0, 0],
      [`paguei ${n2(parte)} da fatura, o resto dia 28 de janeiro`, [divide(f, `${n2(parte)} pago; resto ${JAN}-28`)], -f.falta, falta, falta], ["a fatura fica pro dia 28 de janeiro", [muda("mes", `${JAN}-28`, f)], -f.falta, f.falta, f.falta],
    ];
    for (const [frase, ms, dez, livre, jan] of casos) {
      const d = conta(quem), zero = structuredClone(d); let r = pede(d, plano(...ms), frase);
      if (!r.undo.length && d.esperando?.plano?.opcoes.length) r = aperta(d, d.esperando.plano.opcoes[0].texto);
      if (!r.undo.length) { nao.push(`${quem}: ${frase}: ${liso(r.texto)}`); assert.deepEqual(vejo(d), vejo(zero)); assert.deepEqual(dinheiro(d), dinheiro(zero)); continue; }
      const [a, b] = [dinheiro(zero), dinheiro(d)]; gravou++;
      assert.deepEqual([cent(b[0].falta - a[0].falta), cent(b[0].livre - a[0].livre), cent(b[1].falta - a[1].falta), cent(b[1].livre - a[1].livre)], [dez, livre, jan, jan ? -jan : 0], `${quem}: ${frase}\n${liso(r.texto)}`);
      desfaz(d, r.undo); assert.deepEqual(dinheiro(d), dinheiro(zero), `desfazer: ${frase}`);
    }
  }
  assert.ok(gravou >= 12, `${gravou}\n${nao.join("\n")}`);
  for (const x of nao) assert.match(x, /anotadas uma a uma|ainda não confirmou/, x);
});

// ───────── 4 a 6. várias com exceção, cancelar, dividir ─────────

test("'paguei tudo menos a luz', nas seis contas da prova: todas as outras deste mês, a exceção fica e é dita, e de cinco em diante pergunta antes", () => {
  let perguntou = 0, direto = 0;
  for (const quem of fs.readdirSync(PASTA).map((f) => f.replace(".json", ""))) for (const salva of itens(conta(quem)).filter((x) => /^[CA]/.test(x.codigo) && x.falta && x.mes === DEZ)) {
    const d = conta(quem), zero = structuredClone(d), eram = vejo(zero), todas = itens(d).filter((x) => /^[CAF]/.test(x.codigo) && x.falta && x.mes === DEZ && x.codigo !== salva.codigo), frase = `ja paguei tudo desse mes, menos ${salva.nome}`;
    if (!todas.length) continue;
    let r = pede(d, plano(muda("feito", "sim", todas)), frase);
    if (!r.undo.length) { perguntou++; assert.deepEqual(vejo(d), eram); assert.match(liso(r.texto), /Fica como está: /, r.texto); assert.ok(liso(r.texto).includes(`Fica como está: ${salva.nome}`)); r = aperta(d, d.esperando!.plano!.opcoes[0].texto); } else { direto++; assert.ok(todas.length < 5, `${quem}: ${todas.length} sem perguntar`); assert.ok(liso(r.texto).includes(`Ficou como estava: ${salva.nome}`), r.texto); }
    assert.ok(r.undo.length, `${quem}: ${r.texto}`);
    const quais = new Set(todas.map((x) => x.nome)), a = dinheiro(zero)[0], b = dinheiro(d)[0], paga = cent(todas.reduce((s, x) => s + x.falta, 0));
    assert.deepEqual(vejo(d), eram.map((x) => { const [m, nome, t, , f, dia] = x.split("|"); return m === DEZ && quais.has(nome) && f !== "0" ? [m, nome, t, t, 0, dia].join("|") : x; }), `${quem}: ${frase}`);
    assert.deepEqual([b.livre, b.falta, b.pago], [a.livre, cent(a.falta - paga), cent(a.pago + paga)], `${quem}: ${frase}`);
    desfaz(d, r.undo); assert.deepEqual(dinheiro(d), dinheiro(zero)); assert.deepEqual(vejo(d), eram);
  }
  assert.ok(perguntou > 3 && direto > 3, `${perguntou} ${direto}`);
});

test("várias para outro mês, menos uma; e as de valor diferente numa mensagem só", () => {
  const d = conta("rafael"), zero = structuredClone(d), quais = itens(d).filter((x) => /^C/.test(x.codigo) && x.falta && x.dia! > 15), r = pede(d, plano(muda("mes", `${JAN}-05`, quais)), "tudo que eu tenho pra pagar depois do dia 15 joga pro dia 5 de janeiro, menos o cartão");
  assert.ok(r.undo.length, r.texto); assert.ok(quais.length === 2); assert.match(liso(r.texto), /Ficaram como estavam: .*Fatura do cartão/); dinheiroBate(zero, d, "várias adiadas");
  assert.deepEqual(vejo(d).filter((x) => / de dezembro\|/.test(x)), quais.map((x) => `${JAN}|${x.nome} de dezembro|${x.total}|0|${x.falta}|5`).sort()); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  // tudo ou nada: uma que não dá para fazer, e nenhuma muda
  const n = pede(d, plano(muda("feito", "sim", quais), divide(acha(d, "Luz"), "500 pago; resto")), "paguei tudo depois do dia 15 e 500 da luz"); assert.equal(n.undo.length, 0, n.texto); assert.deepEqual(vejo(d), vejo(zero));
});

test("cancelar: só este mês, dali em diante, ou depois de pagar a última; com uma parte já paga, ela fica", () => {
  const casos: [string, (i: ItemDela) => Mudanca[], string[], RegExp][] = [
    ["esse mês não pago a luz", (i) => [tira(i, { vale: "so_este" })], ["", "200|0|200|20", "200|0|200|20"], /saiu das contas de dezembro\. Nos outros meses continua/],
    ["cancelei a luz de vez", (i) => [tira(i, { vale: "daqui_em_diante" })], ["", "", ""], /saiu das suas contas, de dezembro em diante/],
    ["cancelei a luz mas esse mês ainda cobra", (i) => [tira(i, { vale: "daqui_em_diante", desde: JAN })], ["200|0|200|20", "", ""], /de janeiro em diante\. A de dezembro fica como estava/],
    ["cancelei a luz, já paguei a última hoje", (i) => [muda("feito", "sim", i), tira(i, { vale: "daqui_em_diante", desde: JAN })], ["200|200|0|20", "", ""], /paga[^]*de janeiro em diante/],
    ["em janeiro não vou pagar a luz", (i) => [tira(i, { vale: "so_este", desde: JAN })], ["200|0|200|20", "", "200|0|200|20"], /saiu das contas de janeiro\. Nos outros meses continua/],
  ];
  for (const [frase, p, fica, diz] of casos) for (const ate of [DEZ, FEV]) {
    const d = soLuz(ate), zero = structuredClone(d); let r = pede(d, plano(...p(acha(d, "Luz"))), frase);
    if (!r.undo.length) { assert.deepEqual(vejo(d), vejo(zero)); r = aperta(d, d.esperando!.plano!.opcoes[0].texto); }
    assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.match(liso(r.texto), diz, frase);
    assert.deepEqual([DEZ, JAN, FEV].map((m) => daLuz(vejo(d)).filter((x) => x.startsWith(m)).map((x) => x.split("|").slice(2).join("|")).join(" + ")), fica, `${frase} (${ate})\n${r.texto}`);
    dinheiroBate(zero, d, frase); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero), `desfazer: ${frase}`);
  }
  // sem dizer se é só neste mês ou de vez, pergunta
  const d = soLuz(), r = pede(d, plano(tira(acha(d, "Luz"))), "não vou pagar a luz"); assert.equal(r.undo.length, 0); assert.match(liso(r.texto), /É só em dezembro ou todo mês\?/);
  // a que já tinha uma parte paga: o que ela pagou fica, e some só o que faltava
  for (const [quem, vale] of [["Luz", "so_este"], ["Luz", "daqui_em_diante"], ["Dentista", ""]] as const) {
    const e = soLuz(), sempre = vale === "daqui_em_diante"; e.bills = [{ id: 1, month: DEZ, conta: "Dentista", tipo: "Fixa", dia: 20, valor: 200, pago: false, noCartao: false, previsto: true, origem: "app", createdAt: `${DEZ}-01T12:00:00Z` }] as never;
    assert.ok(pede(e, plano(divide(acha(e, quem), "60 pago; resto")), `paguei 60 de ${quem}`).undo.length);
    const antes = structuredClone(e); let f = pede(e, plano(tira(acha(e, quem), { vale })), `o resto de ${quem} não precisa mais, pode tirar`);
    if (!f.undo.length) f = aperta(e, e.esperando!.plano!.opcoes[0].texto);
    assert.match(liso(f.texto), /Os R\$ 60,00 que já foram pagos ficam/, f.texto); assert.deepEqual(vejo(e).filter((x) => x.includes(quem)).slice(0, 2).map((x) => x.split("|").slice(0, 5).join("|")), [`${DEZ}|${quem}|60|60|0`, ...(quem === "Luz" && !sempre ? [`${JAN}|Luz|200|0|200`] : [])]);
    dinheiroBate(antes, e, `${quem} ${vale}`); desfaz(e, f.undo); assert.deepEqual(vejo(e), vejo(antes));
  }
});

test("a última parcela: paga ou adiada com o valor novo, ela fecha, e o app não procura a do mês que não existe", () => {
  const ultima = () => soLuz(DEZ, 1), d5 = { vale: "daqui_em_diante" } as const, casos: [string, (i: ItemDela) => Mudanca[], string[] | null][] = [
    ["paguei a última da luz, veio 230", (i) => [muda("feito", "sim", i), muda("valor", "230", i, { ...d5, desde: DEZ })], [`${DEZ}|Luz|230|230|0|20`]],
    ["a última da luz agora é 230, e só pago dia 8 de janeiro", (i) => [muda("valor", "230", i, d5), muda("mes", `${JAN}-08`, i)], [`${JAN}|Luz de dezembro|230|0|230|8`]],
    ["a última da luz agora é dia 27", (i) => [muda("dia", "27", i, d5)], [`${DEZ}|Luz|200|0|200|27`]],
    ["já paguei a luz de janeiro, que é a última, e a partir de janeiro ela é todo dia 27", (i) => [muda("feito", "sim", i, { desde: JAN }), muda("dia", "27", i, { ...d5, desde: JAN })], null],
  ];
  for (const [frase, p, fica] of casos) {
    const d = fica ? ultima() : soLuz(DEZ, 2), zero = structuredClone(d); let r = pede(d, plano(...p(acha(d, "Luz"))), frase);
    if (!r.undo.length && d.esperando?.plano?.opcoes.length) r = aperta(d, d.esperando.plano.opcoes[0].texto);
    if (!fica) { assert.equal(r.undo.length, 0); assert.match(liso(r.texto), /a de janeiro é a última de Luz/); assert.deepEqual(vejo(d), vejo(zero)); continue; }
    assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.deepEqual(daLuz(vejo(d)), fica, r.texto); dinheiroBate(zero, d, frase); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
});

test("renegociou as parcelas: 'em vez das 5 que faltam, agora é 3 de 420'; as que ela já pagou ficam", () => {
  const d = conta("rafael"), zero = structuredClone(d), i = acha(d, "Empréstimo"), r = pede(d, plano(muda("valor", "420", i, { vale: "daqui_em_diante" }), tira(i, { vale: "daqui_em_diante", desde: "2027-03" })), "renegociei o empréstimo mano, em vez das 5 que falta agora é 3 de 420"), f = r.undo.length ? r : aperta(d, d.esperando!.plano!.opcoes[0].texto);
  assert.ok(f.undo.length, f.texto); assert.deepEqual(vejo(d, ["2026-11", ...MESES]).filter((x) => x.includes("Empréstimo")).map((x) => x.split("|").slice(0, 5).join("|")), ["2026-11|Empréstimo|240|240|0", ...[DEZ, JAN, FEV].map((m) => `${m}|Empréstimo|420|0|420`)], f.texto);
  dinheiroBate(zero, d, "renegociou"); desfaz(d, f.undo); assert.deepEqual(vejo(d), vejo(zero));
});

test("dividir: em duas ou três, no mesmo mês ou em outros, com o que já foi pago fora da conta; todo mês em partes, ele diz que ainda não faz", () => {
  const casos: [string, string, string[]][] = [
    ["divide a luz em duas, metade dia 14 e metade dia 28", `metade ${DEZ}-14; metade ${DEZ}-28`, [`${DEZ}|Luz|100|0|100|14`, `${DEZ}|Luz (2 de 2)|100|0|100|28`]],
    ["a luz eu pago metade dia 20 e metade dia 10 de janeiro", `metade ${DEZ}-20; metade ${JAN}-10`, [`${DEZ}|Luz|100|0|100|20`, `${JAN}|Luz de dezembro|100|0|100|10`]],
    ["parcelei a luz em 3 vezes, dia 20 de dezembro, 20 de janeiro e 20 de fevereiro", `1/3 ${DEZ}-20; 1/3 ${JAN}-20; 1/3 ${FEV}-20`, [`${DEZ}|Luz|66.67|0|66.67|20`, `${JAN}|Luz de dezembro (1 de 2)|66.67|0|66.67|20`, `${FEV}|Luz de dezembro (2 de 2)|66.66|0|66.66|20`]],
    ["paguei 80 da luz, 50 dia 18 e o resto dia 26", `80 pago; 50 ${DEZ}-18; resto ${DEZ}-26`, [`${DEZ}|Luz|130|80|50|18`, `${DEZ}|Luz (2 de 2)|70|0|70|26`]],
  ];
  for (const [frase, para, fica] of casos) {
    const d = soLuz(), zero = structuredClone(d), r = pede(d, plano(divide(acha(d, "Luz"), para)), frase);
    assert.ok(r.undo.length, `${frase}: ${r.texto}`); const novas = daLuz(vejo(d)).filter((x) => !vejo(zero).includes(x)); assert.deepEqual(novas, [...fica].sort(), `${frase}\n${r.texto}`);
    dinheiroBate(zero, d, frase); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero), `desfazer: ${frase}`);
  }
  const d = soLuz(), zero = structuredClone(d), r = pede(d, plano(divide(acha(d, "Luz"), `metade ${DEZ}-14; metade ${DEZ}-28`, { vale: "daqui_em_diante" })), "a luz todo mês é metade dia 14 e metade dia 28");
  assert.match(liso(r.texto), /dividir Luz em partes todo mês eu ainda não faço\. Só neste mês, dá/); assert.deepEqual(vejo(d), vejo(zero));
});

// ───────── o que ela disse, e o cérebro leu pela metade ─────────

/** pergunta, sem mudar nada, e devolve os botões */
const pergunta = (d: Doc, p: Plano, frase: string, hoje = HOJE) => { const zero = structuredClone(d), r = pede(d, p, frase, hoje, recebe); assert.deepEqual([r.undo.length, vejo(d)], [0, vejo(zero)], `${frase}: ${r.texto}`); assert.ok(r.botoes?.length, `${frase}: ${r.texto}`); return { t: liso(r.texto), botoes: r.botoes.map((b) => b.titulo), toca: (k: number) => aperta(d, r.botoes![k].texto, recebe) }; };

test("'ano que vem', 'no ano novo', 'na próxima', 'o próximo' também dizem o mês: sem ele no plano, pergunta, e o primeiro botão começa em janeiro", () => {
  for (const frase of ["ano que vem a luz vai pra 230", "no ano novo a luz passa pra 230", "a luz vai pra 230 no próximo ano", "na virada do ano a luz sobe pra 230", "na próxima a luz já é 230", "a luz, o próximo já vem 230", "a luz da próxima é 230", "no outro mês a luz é 230"]) for (const vale of ["", "daqui_em_diante"] as const) {
    const d = soLuz(), zero = structuredClone(d), r = pergunta(d, plano(muda("valor", "230", acha(d, "Luz"), { vale })), frase); assert.match(r.botoes[0], /janeiro/i, `${frase}: ${r.t}`);
    const f = r.toca(0); assert.deepEqual(daLuz(vejo(d)).slice(0, 3), [`${DEZ}|Luz|200|0|200|20`, `${JAN}|Luz|230|0|230|20`, `${FEV}|Luz|${vale ? 230 : 200}|0|${vale ? 230 : 200}|20`], `${frase} (${vale})\n${f.texto}`); dinheiroBate(zero, d, frase);
  }
  // com o mês certo no plano, é feito na hora; e "na próxima semana" não é mês
  let d = soLuz(), r = pede(d, plano(muda("valor", "230", acha(d, "Luz"), { vale: "daqui_em_diante", desde: JAN })), "ano que vem a luz vai pra 230"); assert.ok(r.undo.length, r.texto); assert.deepEqual(daLuz(vejo(d)).slice(0, 2), [`${DEZ}|Luz|200|0|200|20`, `${JAN}|Luz|230|0|230|20`]);
  d = soLuz(); r = pede(d, plano(muda("valor", "230", acha(d, "Luz"), { vale: "so_este" })), "a luz que vem na próxima semana é 230"); assert.ok(r.undo.length, r.texto); assert.equal(daLuz(vejo(d))[0], `${DEZ}|Luz|230|0|230|20`);
});

test("a conta que ficou para trás: 'todo mês', 'a partir de fevereiro' ou 'a de janeiro' perguntam se é só ela; o que é só dela é feito na hora", () => {
  const hoje = "2027-01-02", V = "V112 Luz", de = (l: string[]) => l.filter((x) => /\|Luz/.test(x)).slice(0, 3).map((x) => x.split("|").filter((_, k) => k === 0 || k === 2 || k === 5).join(" "));
  const casos: [string, (i: ItemDela) => Mudanca, RegExp, string[], string[]][] = [
    ["a luz agora é 230 todo mês", (i) => muda("valor", "230", i), /^Desde janeiro$/, [`${DEZ} 200 20`, `${JAN} 230 20`, `${FEV} 230 20`], [`${DEZ} 230 20`, `${JAN} 200 20`, `${FEV} 200 20`]],
    ["a partir de fevereiro a luz é 230", (i) => muda("valor", "230", i, { vale: "daqui_em_diante", desde: FEV }), /^Desde fevereiro$/, [`${DEZ} 200 20`, `${JAN} 200 20`, `${FEV} 230 20`], [`${DEZ} 230 20`, `${JAN} 200 20`, `${FEV} 200 20`]],
    ["a luz de janeiro vai vir 230", (i) => muda("valor", "230", i), /^A de janeiro$/, [`${DEZ} 200 20`, `${JAN} 230 20`, `${FEV} 200 20`], [`${DEZ} 230 20`, `${JAN} 200 20`, `${FEV} 200 20`]],
    ["a luz agora vence sempre dia 25", (i) => muda("dia", "25", i, { vale: "daqui_em_diante" }), /^Desde janeiro$/, [`${DEZ} 200 20`, `${JAN} 200 25`, `${FEV} 200 25`], []],
    ["cancelei a luz, não quero mais", (i) => tira(i, { vale: "daqui_em_diante" }), /^Desde janeiro$/, [`${DEZ} 200 20`], [`${JAN} 200 20`, `${FEV} 200 20`, "2027-03 200 20"]],
  ];
  for (const [frase, p, botao, sim, so] of casos) for (const k of [0, 1]) {
    mock.timers.setTime(Date.parse(`${hoje}T15:00:00Z`)); const d = soLuz(JAN), i = itens(d, hoje).find((x) => x.tipo === "V")!; assert.equal(`${i.codigo} ${i.nome}`, V);
    const r = pergunta(d, plano(p(i)), frase, hoje); assert.match(r.botoes[0], botao, `${frase}: ${r.t}`); assert.equal(r.botoes[1], "Só a de dezembro");
    const q = respostaDoPlano(d.esperando!.plano!.opcoes[k].texto, d, new Date()) as { pedido: PedidoDePlano }, f = executarPlano(d, q.pedido, hoje, nunca as never), certo = [sim, so][k]; assert.ok(f.undo.length, `${frase} [${k}]: ${f.texto}`); if (certo.length) assert.deepEqual(de(vejo(d)), certo, `${frase} [${k}]\n${f.texto}`);
  }
  // "a luz de dezembro veio 230": é ela mesma, na hora
  mock.timers.setTime(Date.parse(`${hoje}T15:00:00Z`)); const d = soLuz(JAN), r = pede(d, plano(muda("valor", "230", itens(d, hoje).find((x) => x.tipo === "V")!)), "a luz de dezembro veio 230", hoje); assert.ok(r.undo.length, r.texto); assert.deepEqual(de(vejo(d)), [`${DEZ} 230 20`, `${JAN} 200 20`, `${FEV} 200 20`]);
});

test("de que lado é: 'recebi', 'me pagou' e 'o inquilino pagou' não dão baixa numa conta sem perguntar, nem 'paguei' num ganho; quem paga por ela continua valendo", () => {
  const casa = () => { const d = soLuz(); d.recurringPaid = [] as never; d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Aluguel da casinha", tipo: "Outro", ganhoManual: 700, status: "Pendente", dia: 20, ordem: 2 }); return d; }, ganho = (d: Doc) => d.incomes.filter((i) => i.descricao === "Aluguel da casinha").map((i) => [i.ganhoManual, i.status].join(" "));
  for (const [frase, p, botoes] of [
    ["recebi o aluguel", (d: Doc) => muda("feito", "sim", acha(d, "Aluguel")), ["Entrou para mim", "Eu que paguei"]],
    ["caiu o aluguel hoje na conta", (d: Doc) => muda("feito", "sim", acha(d, "Aluguel")), ["Entrou para mim", "Eu que paguei"]],
    ["o inquilino pagou 300 do aluguel", (d: Doc) => divide(acha(d, "Aluguel"), "300 pago; resto"), ["Entrou para mim", "Pagaram a conta"]],
    ["o tiago me pagou 90 da luz", (d: Doc) => divide(acha(d, "Luz"), "90 pago; resto"), ["Pagaram a conta"]],
    ["a bia me transferiu a parte dela da luz", (d: Doc) => muda("valor", "90", acha(d, "Luz")), ["Pagaram a conta"]],
  ] as [string, (d: Doc) => Mudanca, string[]][]) {
    const d = casa(), r = pergunta(d, plano(p(d)), frase); assert.deepEqual(r.botoes.filter((b) => b !== "Deixa como está"), botoes, `${frase}: ${r.t}`); assert.match(r.t, /é uma conta que você paga\./); if (botoes.length < 2) assert.match(r.t, /Se entrou para você, mande recebi, com o valor e de quem foi/);
    assert.deepEqual(ganho(d), ["700 Pendente"]);
  }
  // "Eu que paguei" marca a conta; "Entrou para mim" vai para o que ela recebe, e a conta continua aberta
  let d = casa(), r = pergunta(d, plano(muda("feito", "sim", acha(d, "Aluguel"))), "recebi o aluguel"); r.toca(1); assert.ok(vejo(d).includes(`${DEZ}|Aluguel|900|900|0|10`), vejo(d)[0]); assert.deepEqual(ganho(d), ["700 Pendente"]);
  d = casa(); r = pergunta(d, plano(muda("feito", "sim", acha(d, "Aluguel"))), "recebi o aluguel"); r.toca(0); assert.deepEqual(ganho(d), ["700 Recebido"]); assert.ok(vejo(d).includes(`${DEZ}|Aluguel|900|0|900|10`));
  // o contrário: "paguei 500 do aluguel", e o plano cita o ganho
  d = casa(); const g = itens(d).find((x) => x.nome === "Aluguel da casinha")!; r = pergunta(d, plano(divide(g, "500 caiu; resto")), "paguei 500 do aluguel, falta o resto"); assert.match(r.t, /é um dinheiro que você recebe/); assert.deepEqual(ganho(d), ["700 Pendente"]); assert.equal(r.botoes[1], "Eu que paguei"); r.toca(1); assert.ok(vejo(d).includes(`${DEZ}|Aluguel|900|500|400|10`), vejo(d).join("\n"));
  // sem dúvida nenhuma: feito na hora
  for (const [frase, p, fica] of [
    ["minha mãe pagou 100 da luz pra mim", (d: Doc) => divide(acha(d, "Luz"), "100 pago; resto"), "Luz|100|0|100|20"], ["meu marido pagou a luz", (d: Doc) => muda("feito", "sim", acha(d, "Luz")), ""],
    ["recebi hoje e já paguei a luz", (d: Doc) => muda("feito", "sim", acha(d, "Luz")), "Luz|200|200|0|20"], ["recebi o salário, a luz agora é 230", (d: Doc) => muda("valor", "230", acha(d, "Luz")), "Luz|230|0|230|20"], ["recebi a conta de luz, deu 230", (d: Doc) => muda("valor", "230", acha(d, "Luz")), "Luz|230|0|230|20"],
    ["caiu no débito a luz", (d: Doc) => muda("feito", "sim", acha(d, "Luz")), "Luz|200|200|0|20"], ["eu e a bia pagamos a luz", (d: Doc) => muda("feito", "sim", acha(d, "Luz")), "Luz|200|200|0|20"],
  ] as [string, (d: Doc) => Mudanca, string][]) { const d = casa(), r = pede(d, plano(p(d)), frase); assert.ok(r.undo.length, `${frase}: ${r.texto}`); assert.deepEqual(vejo(d, [DEZ]).filter((x) => x.includes("|Luz|")), fica ? [`${DEZ}|${fica}`] : [], frase); }
});

test("dia 29, 30 ou 31 que vai para fevereiro sem dizer o dia: fica no último dia do mês, e o que ela já pagou é anotado", () => {
  const hoje = "2027-01-12"; mock.timers.setTime(Date.parse(`${hoje}T15:00:00Z`));
  for (const dia of [29, 30, 31]) for (const [frase, p, janeiro, fevereiro] of [
    ["a luz desse mês fica pro mês que vem", (i: ItemDela) => muda("mes", "+1", i), [], "Luz de janeiro|200|0|200|28"], ["a luz desse mês fica pro mês que vem", (i: ItemDela) => muda("dia", FEV, i), [], "Luz de janeiro|200|0|200|28"],
    ["paguei 50 da luz, o resto só mês que vem", (i: ItemDela) => divide(i, `50 pago; resto ${FEV}`), [`${JAN}|Luz|50|50|0|${dia}`], "Luz de janeiro|150|0|150|28"],
  ] as [string, (i: ItemDela) => Mudanca, string[], string][]) {
    const d = soLuz(FEV); d.recurring[0].dia = dia; d.recurringPaid.push({ recurringId: 1, month: DEZ, pago: true } as never); const zero = structuredClone(d), i = itens(d, hoje).find((x) => x.nome === "Luz" && x.mes === JAN)!, r = pede(d, plano(p(i)), frase, hoje);
    assert.ok(r.undo.length || d.esperando?.plano, `${dia} ${frase}: ${r.texto}`); const f = r.undo.length ? r : executarPlano(d, (respostaDoPlano(d.esperando!.plano!.opcoes[0].texto, d, new Date()) as { pedido: PedidoDePlano }).pedido, hoje, nunca as never); assert.ok(f.undo.length, `${dia} ${frase}: ${r.texto} / ${f.texto}`); assert.match(liso(f.texto), /28 de fevereiro/);
    const v = vejo(d); assert.deepEqual(v.filter((x) => x.startsWith(`${JAN}|Luz`)), janeiro, `${dia} ${frase}`); assert.ok(v.includes(`${FEV}|${fevereiro}`), `${dia} ${frase}\n${v.join("\n")}`); assert.ok(v.some((x) => x.startsWith(`${FEV}|Luz|200|0|200`))); desfaz(d, f.undo); assert.deepEqual(vejo(d), vejo(zero));
  }
});

test("mudou o dia com 'todo mês' e depois o valor, ou o contrário: o valor novo vale em todos os meses, com o dia de cada um", () => {
  for (const ate of [DEZ, FEV]) {
    const d = soLuz(ate), zero = structuredClone(d); let r = pede(d, plano(muda("dia", "31", acha(d, "Luz"))), "a luz fica pro dia 31"); const u1 = r.undo; r = aperta(d, r.botoes![0].texto); const u2 = r.undo, meio = structuredClone(d); assert.ok(u2.length, r.texto);
    r = pede(d, plano(muda("valor", "230", acha(d, "Luz"), { vale: "daqui_em_diante" })), "a luz agora é 230 todo mês"); assert.ok(r.undo.length, r.texto); assert.deepEqual(daLuz(vejo(d)).slice(0, 3).map((x) => x.split("|").slice(0, 5).join("|")), [DEZ, JAN, FEV].map((m) => `${m}|Luz|230|0|230`), r.texto); assert.deepEqual(daLuz(vejo(d)).slice(0, 2).map((x) => x.split("|")[5]), ["31", "31"]);
    dinheiroBate(meio, d, "valor depois do dia"); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(meio)); desfaz(d, u2); desfaz(d, u1); assert.deepEqual(vejo(d), vejo(zero));
  }
});

test("a conferência das contas segura o que a gravação fizer de errado: outra conta mexida, valor errado, mês a mais ou uma conta que nasceu", (t) => {
  const certa = ops.mudarValorFixa, frase = "a luz agora é 230 todo mês", manda = (d: Doc) => pede(d, plano(muda("valor", "230", acha(d, "Luz"), { vale: "daqui_em_diante" })), frase);
  assert.ok(manda(soLuz(FEV)).undo.length);
  // (cada erro vem com o seu desfazer, e o dinheiro que falta pode nem mudar: quem segura é a conferência das contas, e não a do desfazer)
  const mexe = (d: Doc, k: number, x: Partial<Doc["recurring"][number]>) => { const volta = { op: "restoreRecurring" as const, row: structuredClone(d.recurring[k]) }; Object.assign(d.recurring[k], x); return [volta]; };
  const DELAS = /mudou uma (?:conta|linha) que ela não pediu|nasceu uma conta a mais|a soma das contas de/, erros: [string, (d: Doc, id: number, mes: string) => ReturnType<typeof ops.updateBill>][] = [
    ["muda o dia do aluguel", (d) => mexe(d, 1, { dia: 11 })], ["muda o valor do aluguel", (d) => mexe(d, 1, { valor: 950 })], ["desmarca o aluguel", (d) => ops.setRecurringPaid(d, 2, DEZ, false)],
    ["nasce um gasto pago com outro nome", (d, _id, mes) => ops.addBill(d, { month: mes, conta: "Padaria", valor: 30, dia: 20, pago: true, tipo: "Fixa" })], ["grava outro valor", (d) => mexe(d, 0, { valor: 231 })], ["some um mês", (d) => mexe(d, 0, { pula: [FEV] })],
    ["marca como paga", (d, id, mes) => ops.setRecurringPaid(d, id, mes, true)], ["nasce outra Luz, já paga", (d, _id, mes) => ops.addBill(d, { month: mes, conta: "Luz", valor: 30, dia: 20, pago: true, tipo: "Fixa" })],
  ];
  for (const [nome, erra] of erros) {
    const disse: string[] = [], m = t.mock.method(ops, "mudarValorFixa", (d: Doc, id: number, v: number, mes: string) => { const u = certa.call(ops, d, id, v, mes); return [...u, ...erra(d, id, mes)]; }), avisos = t.mock.method(console, "warn", (x: string) => { disse.push(String(x)); });
    const d = soLuz(FEV), zero = structuredClone(d), r = manda(d); m.mock.restore(); avisos.mock.restore();
    assert.deepEqual([r.undo.length, vejo(d)], [0, vejo(zero)], `${nome}: ${r.texto}`); assert.match(liso(r.texto), /^Não consegui mudar isso\. Me manda de novo, uma coisa de cada vez, com o nome e o valor ou o dia\?$/, nome); assert.match(disse.join(), DELAS, nome);
  }
});

test("'até março': o valor ou o dia novo vale até lá e volta ao que era no mês seguinte, com as duas coisas ditas; nunca fica sem fim calado", () => {
  const luz = (d: Doc) => daLuz(vejo(d)).map((x) => x.split("|")).map((x) => `${x[2]} ${x[5]}`), vales = ["", "so_este", "daqui_em_diante"] as const;
  // [frase, o que o cérebro manda, dezembro a abril, o que a resposta diz]
  const casos: [string, (i: ItemDela, vale: Mudanca["vale"]) => Mudanca[], string[], RegExp][] = [
    ["a luz é 150 até março", (i, vale) => [muda("valor", "150", i, { vale })], ["150 20", "150 20", "150 20", "150 20", "200 20"], /de R\$ 200,00 para R\$ 150,00, de dezembro a março\.[^]*Luz: em abril volta a R\$ 200,00/],
    ["a luz fica 150 por três meses", (i, vale) => [muda("valor", "150", i, { vale })], ["150 20", "150 20", "150 20", "200 20", "200 20"], /de dezembro a fevereiro\.[^]*em março volta a R\$ 200,00/],
    ["a luz é 150 até o mês que vem", (i, vale) => [muda("valor", "150", i, { vale })], ["150 20", "150 20", "200 20", "200 20", "200 20"], /de dezembro a janeiro\.[^]*em fevereiro volta a R\$ 200,00/],
    ["até fevereiro a luz vence dia 25", (i, vale) => [muda("dia", "25", i, { vale })], ["200 25", "200 25", "200 25", "200 20", "200 20"], /do dia 20 para 25 de dezembro, de dezembro a fevereiro\.[^]*Luz: em março volta para o dia 20/],
    ["a luz é 30 a menos até fevereiro", (i, vale) => [muda("valor", "-30", i, { vale })], ["170 20", "170 20", "170 20", "200 20", "200 20"], /em março volta a R\$ 200,00/],
    ["em janeiro a luz vai pra 150, até fevereiro", (i) => [muda("valor", "150", i, { vale: "daqui_em_diante", desde: JAN })], ["200 20", "150 20", "150 20", "200 20", "200 20"], /de janeiro a fevereiro\. A de dezembro fica como estava\.[^]*em março volta a R\$ 200,00/],
    ["a luz é 150 até dezembro", (i, vale) => [muda("valor", "150", i, { vale })], ["150 20", "200 20", "200 20", "200 20", "200 20"], /só em dezembro\.$/],
    // o cérebro já escreveu a volta (no mês certo ou no errado), ou o que vem depois
    ["a luz é 150 até março", (i) => [muda("valor", "150", i, { vale: "daqui_em_diante" }), muda("valor", "200", i, { vale: "daqui_em_diante", desde: "2027-04" })], ["150 20", "150 20", "150 20", "150 20", "200 20"], /em abril volta a R\$ 200,00/],
    ["a luz é 150 até março, depois 220", (i) => [muda("valor", "150", i, { vale: "daqui_em_diante" }), muda("valor", "220", i, { vale: "daqui_em_diante", desde: "2027-03" })], ["150 20", "150 20", "150 20", "150 20", "220 20"], /de dezembro a março\.[^]*em abril passa a R\$ 220,00/],
  ];
  for (const [frase, p, fica, diz] of casos) for (const vale of vales) for (const ate of [DEZ, FEV]) {
    const d = soLuz(ate), zero = structuredClone(d), onde = `${frase} (${vale}, ${ate})`; let r = pede(d, plano(...p(acha(d, "Luz"), vale)), frase); if (!r.undo.length && r.botoes?.[0].titulo === "Pode mudar") r = aperta(d, r.botoes[0].texto);
    assert.ok(r.undo.length, `${onde}: ${r.texto}`); assert.deepEqual(luz(d), fica, `${onde}\n${r.texto}`); assert.match(liso(r.texto), diz, onde); assert.doesNotMatch(r.texto, /todo mês|em diante/, onde); dinheiroBate(zero, d, onde); desfaz(d, r.undo); assert.deepEqual(vejo(d), vejo(zero), onde);
  }
  // o que ela recebe também (o de dezembro já caiu)
  const d = soLuz(), zero = structuredClone(d), i = itens(d).find((x) => x.nome === "Salário")!, r = executarPlano(d, pedidoDoPlano(plano(muda("valor", "5200", i, { vale: "daqui_em_diante" })), itens(d), "o salário é 5200 até março", []), HOJE, recebe); assert.ok(r.undo.length, r.texto); assert.match(liso(r.texto), /de janeiro a março\. O de dezembro fica como estava\.[^]*Salário: em abril volta a R\$ 5\.000,00/);
  assert.deepEqual(dinheiro(d).map((m, k) => cent(m.livre - dinheiro(zero)[k].livre)), [0, 200, 200, 200, 0]); desfaz(d, r.undo); assert.deepEqual(dinheiro(d), dinheiro(zero));
  // de qual das duas é o fim; e quando não dá para saber, pergunta
  const duas = (frase: string, vale: Mudanca["vale"] = "daqui_em_diante") => { const d = soLuz(); d.recurring.push({ ...d.recurring[0], id: 3, conta: "Escola", valor: 350, dia: 25, ordem: 3 }); return { d, r: pede(d, plano(muda("valor", "340", acha(d, "Escola"), { vale }), muda("valor", "150", acha(d, "Luz"), { vale: "daqui_em_diante" })), frase) }; }, abril = (d: Doc) => ["Escola", "Luz"].map((n) => vejo(d).find((x) => x.startsWith(`2027-04|${n}|`))!.split("|")[2]);
  let x = duas("a escola é 340 e a luz 150 até março"); assert.equal(x.r.undo.length, 0); assert.match(liso(x.r.texto), /Até março vale para as duas\?$/); aperta(x.d, x.r.botoes![0].texto); assert.deepEqual(abril(x.d), ["350", "200"]); x = duas("a escola é 340 e a luz 150 até março"); aperta(x.d, x.r.botoes![1].texto); assert.deepEqual(abril(x.d), ["340", "200"]);
  x = duas("a escola veio 340 e a luz fica 150 até março", "so_este"); assert.ok(x.r.undo.length, x.r.texto); assert.deepEqual([abril(x.d), vejo(x.d).filter((y) => y.includes("|Escola|")).map((y) => y.split("|")[2])], [["350", "200"], ["340", "350", "350", "350", "350"]]);
  for (const [frase, p] of [["a luz é 150 até o ano que vem", (i: ItemDela) => muda("valor", "150", i, { vale: "daqui_em_diante" })], ["a luz vai subir pra 230 até março", (i: ItemDela) => muda("valor", "230", i, { vale: "daqui_em_diante" })], ["a luz é 150 até dia 10 de março", (i: ItemDela) => muda("valor", "150", i)], ["cancela a luz até março", (i: ItemDela) => tira(i, { vale: "daqui_em_diante" })]] as [string, (i: ItemDela) => Mudanca][]) {
    const d = soLuz(), r = pergunta(d, plano(p(acha(d, "Luz"))), frase); assert.match(r.t, /Você disse até .*, e (?:disso eu não sei o fim|tirar só por um tempo eu ainda não sei)\. Como fica\?$/, frase); assert.deepEqual(r.botoes.slice(0, 2), ["Só em dezembro", frase.startsWith("cancela") ? "Tira de vez" : "Vale sempre"]); r.toca(0); assert.equal(luz(d).at(-1), "200 20", frase); assert.equal(luz(d).length, frase.startsWith("cancela") ? 4 : 5);
  }
  // o prazo de pagar não é isto
  const e = soLuz(); assert.ok(pede(e, plano(muda("feito", "sim", acha(e, "Luz"))), "já paguei a luz, tinha até janeiro").undo.length);
});

test("com uma parte já paga, o valor deste mês e o de todo mês na mesma frase: 'já com eles' deixa este mês no valor que ela disse", () => {
  const d5 = { vale: "daqui_em_diante", desde: DEZ } as const, so = { vale: "so_este" } as const;
  for (const [frase, dela, sempre] of [["a luz já paguei, e a partir de dezembro é 310, e a de dezembro é 260", 260, 310], ["a luz já paguei, a de dezembro é 410, e a partir de dezembro é 150", 410, 150]] as const) for (const [texto, total] of [["já com eles", dela], ["são fora eles", dela + 40]] as const) {
    const d = soLuz(); assert.ok(pede(d, plano(divide(acha(d, "Luz"), "40 pago; resto")), "paguei 40 da luz").undo.length); const era = vejo(d), i = acha(d, "Luz"), zero = structuredClone(d);
    let r = pede(d, plano(muda("feito", "sim", i), muda("valor", String(sempre), i, d5), muda("valor", String(dela), i, so)), frase); assert.equal(r.undo.length, 0); assert.match(liso(r.texto), /são fora eles, ou já com eles\?/);
    r = aperta(d, texto); assert.ok(r.undo.length, `${frase} [${texto}]: ${r.texto}`); assert.deepEqual(semDiaDaPaga(daLuz(vejo(d))).slice(0, 2), [`${DEZ}|Luz|${total}|${total}|0|-`, `${JAN}|Luz|${sempre}|0|${sempre}|20`], r.texto); dinheiroBate(zero, d, frase); desfaz(d, r.undo); assert.deepEqual(vejo(d), era);
  }
});
test("duas contas com o mesmo nome: sem o valor nem o dia, pergunta qual é, e o botão diz o valor; com um deles, faz na hora", () => {
  const duas = (paga = false): Doc => { const d = soLuz(), [luz] = d.recurring; d.recurring = [{ ...luz, id: 1, conta: "Escola", valor: 500, dia: 25 }, { ...luz, id: 2, conta: "Escola", valor: 350, dia: 20 }] as never; d.recurringPaid = (paga ? [{ recurringId: 2, month: DEZ, pago: true, paidAt: `${DEZ}-10T12:00:00Z` }] : []) as never; return d; };
  const uma = (d: Doc, dia: number) => itens(d).find((x) => x.tipo === "C" && x.nome === "Escola" && x.dia === dia)!, daEscola = (d: Doc) => vejo(d).filter((x) => x.includes("|Escola|")).slice(0, 4).map((x) => x.split("|").filter((_, k) => k !== 1 && k !== 3).join(" "));
  for (const [dia, k] of [[20, 0], [20, 1], [25, 0]] as const) {
    const d = duas(), p = pergunta(d, plano(muda("feito", "sim", uma(d, dia))), "paguei a escola do caçula"); assert.match(p.t, /Você também tem Escola de R\$ (?:500|350),00.*Qual delas é\?/); assert.deepEqual(p.botoes.slice(0, 2).map(liso), dia === 20 ? ["Escola de R$ 350,00", "Escola de R$ 500,00"] : ["Escola de R$ 500,00", "Escola de R$ 350,00"]);
    const r = p.toca(k), foi = (dia === 20) === (k === 0) ? 350 : 500; assert.ok(r.undo.length, r.texto); assert.deepEqual(daEscola(d).slice(0, 2).sort(), [`${DEZ} 350 ${foi === 350 ? 0 : 350} 20`, `${DEZ} 500 ${foi === 500 ? 0 : 500} 25`]);
  }
  for (const [frase, dia] of [["paguei a escola de 350", 20], ["paguei a escola do dia 20", 20], ["paguei a escola de 500", 25]] as const) { const d = duas(), r = pede(d, plano(muda("feito", "sim", uma(d, dia))), frase); assert.ok(r.undo.length, `${frase}: ${r.texto}`); }
  // uma já paga em dezembro: a que muda é a de janeiro, e a pergunta é a mesma
  const d = duas(true), q = pergunta(d, plano(muda("valor", "380", uma(d, 20), { vale: "daqui_em_diante" })), "a escola do caçula agora é 380 todo mês"); assert.deepEqual(q.botoes.slice(0, 2).map(liso), ["Escola de R$ 350,00", "Escola de R$ 500,00"]);
  // o mesmo valor nas duas: o que muda é o dia; o nome que não cabe no botão sai
  const e = duas(); for (const x of e.recurring) Object.assign(x, { conta: "Mensalidade da escola", valor: 350 }); assert.deepEqual(pergunta(e, plano(muda("feito", "sim", itens(e).find((x) => x.tipo === "C" && x.dia === 20)!)), "paguei a mensalidade da escola do caçula").botoes.slice(0, 2), ["A do dia 20", "A do dia 25"]);
});
test("'a internet de novembro foi 120', em dezembro: a de um mês que passou não é a de agora, e o app pergunta", () => {
  for (const frase of ["a luz de novembro foi 230", "a luz do mês passado veio 230"]) {
    const d = soLuz(), p = pergunta(d, plano(muda("valor", "230", acha(d, "Luz"))), frase); assert.match(p.t, /Luz de novembro já passou, e por aqui eu ainda não mudo\. É a de dezembro\?/); assert.equal(p.botoes[0], "A de dezembro");
    const r = p.toca(0); assert.ok(r.undo.length); assert.deepEqual(daLuz(vejo(d)).slice(0, 2), [`${DEZ}|Luz|230|0|230|20`, `${JAN}|Luz|200|0|200|20`]);
  }
  // com a de dezembro em aberto, em janeiro: dá para escolher as duas
  const hoje = "2027-01-02"; mock.timers.setTime(Date.parse(`${hoje}T15:00:00Z`));
  for (const k of [0, 1]) { const d = soLuz(JAN), i = itens(d, hoje).find((x) => x.tipo === "C" && x.nome === "Luz" && x.mes === JAN)!, p = pergunta(d, plano(muda("valor", "230", i)), "a luz de dezembro foi 230", hoje); assert.deepEqual(p.botoes.slice(0, 2), ["A de dezembro", "A de janeiro"]); const q = respostaDoPlano(d.esperando!.plano!.opcoes[k].texto, d, new Date()) as { pedido: PedidoDePlano }, r = executarPlano(d, q.pedido, hoje, nunca as never); assert.ok(r.undo.length, r.texto); assert.deepEqual(daLuz(vejo(d)).slice(0, 2).map((x) => x.split("|")[2]), k ? ["200", "230"] : ["230", "200"], r.texto); }
  mock.timers.setTime(Date.parse(`${HOJE}T15:00:00Z`));
  for (const frase of ["a luz veio 230, em novembro foi 190", "a luz de novembro foi 190, a de dezembro 230", "a luz agora é 230, a de novembro foi 190"]) { const d = soLuz(), r = pede(d, plano(muda("valor", "230", acha(d, "Luz"))), frase); assert.ok(r.undo.length, `${frase}: ${r.texto}`); }
});
test("a conta de uma vez por ano, já paga ou mudada neste: a frase diz de que ano é", () => {
  const seguro = () => { const d = soLuz(); Object.assign(d.recurring[0], { conta: "Seguro", valor: 700, anual: true }); return d; }, sempre = (d: Doc) => pede(d, plano(muda("valor", "760", acha(d, "Seguro"), { vale: "daqui_em_diante" })), "o seguro agora é 760");
  const paga = seguro(); assert.ok(pede(paga, plano(muda("feito", "sim", acha(paga, "Seguro"))), "paguei o seguro").undo.length); const nao = sempre(paga); assert.equal(nao.undo.length, 0); assert.match(liso(nao.texto), /Seguro é uma vez por ano, e a deste ano já está paga\. A do ano que vem eu ainda não mudo por aqui/);
  const d = seguro(); assert.ok(pede(d, plano(muda("valor", "760", acha(d, "Seguro"), { vale: "so_este" })), "o seguro veio 760").undo.length);
  const i = acha(d, "Seguro"), r = pede(d, plano(muda("valor", "760", i, { vale: "daqui_em_diante" })), "o seguro agora é 760"); assert.ok(r.undo.length, r.texto); assert.match(liso(r.texto), /de R\$ 700,00 para R\$ 760,00, de dezembro de 2027 em diante\. A de dezembro de 2026 continua em R\$ 760,00/);
});
test("a última parcela de uma dívida, com multa ou não: a dívida acaba, as dos outros meses saem, a frase diz, e desfazer volta tudo", () => {
  for (const [saldo, valor, acaba] of [[294, "310", true], [294, null, true], [600, "310", false]] as const) {
    const d = soLuz(FEV); Object.assign(d.recurring[0], { conta: "Empréstimo do banco", valor: 300, parcelas: 10, tipo: "Parcela" }); d.dividas = [{ id: "d1", nome: "Empréstimo do banco", tipo: "emprestimo", juros: 0.02, saldo, parcela: 300, dia: 20, conta: 1, em: "2026-10-01T12:00:00Z" }] as never;
    const zero = structuredClone(d), i = acha(d, "Empréstimo do banco", DEZ), r = pede(d, plano(muda("feito", "sim", i), ...(valor ? [muda("valor", valor, i)] : [])), `paguei o empréstimo do banco${valor ? `, veio ${valor} com multa` : ""}`), dele = (x: Doc) => vejo(x).filter((l) => l.includes("Empréstimo"));
    assert.ok(r.undo.length, r.texto); assert.equal(/Era a última: essa dívida acabou, e a parcela sai das contas daqui para a frente/.test(liso(r.texto)), acaba, r.texto); assert.equal(dele(d).length, acaba ? 1 : dele(zero).length); assert.match(dele(d)[0], new RegExp(`^${DEZ}\\|Empréstimo do banco\\|${valor ?? 300}\\|${valor ?? 300}\\|0`));
    assert.equal(((d.dividas ?? []) as { saldo: number }[]).filter((x) => x.saldo > 0.004).length, acaba ? 0 : 1); desfaz(d, r.undo); assert.deepEqual([vejo(d), d.dividas], [vejo(zero), zero.dividas]);
  }
});
