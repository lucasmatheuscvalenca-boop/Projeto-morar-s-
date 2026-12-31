// Duas perguntas (ou duas ofertas de "todo mês") no ar, e ela toca no botão da primeira depois da segunda: vale só para a primeira, e a
// segunda continua no ar. Tocado duas vezes, ou depois de a conta mudar, não mexe em mais nada. Nomes e valores inventados.
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { computeAll, type IncomeView } from "../src/lib/finance";
import { executarPlano, itensDoPlano, pedidoDoPlano, respostaDoPlano, type Mudanca, type RespostaDoPlano } from "../src/lib/mudancas";
import { datasetOf, ops } from "../src/lib/repo";
import { emptyDoc, type Doc } from "../src/lib/store";

const HOJE = "2026-12-12", DEZ = "2026-12", MESES = [DEZ, "2027-01", "2027-02"];
beforeEach(() => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${HOJE}T15:00:00Z`) }); });
/** Gás, Faculdade, Bolsa e Freela abertos; Aluguel e Escola já pagos; a Escola em duas partes. */
const conta = (): Doc => {
  const d = emptyDoc(); d.testeN = 1; d.months = [{ key: DEZ, guardado: null }] as never; d.settings = { ...d.settings, comecoEm: `${DEZ}-01`, metaGuardar: 0 };
  d.recurring = ([["Gás", 90, 20], ["Faculdade", 640, 25], ["Aluguel", 900, 5], ["Condomínio", 300, 6]] as const).map(([nome, valor, dia], k) => ({ id: k + 1, conta: nome, valor, inicio: `${DEZ}-01`, parcelas: null, tipo: "Fixa", dia, ordem: k })) as never;
  d.recurringPaid = [3, 4].map((recurringId) => ({ recurringId, month: DEZ, pago: true, paidAt: `${DEZ}-06T12:00:00Z` })) as never;
  d.incomes = ([["Bolsa", 700, 22], ["Freela", 500, 28]] as const).map(([descricao, ganhoManual, dia], k) => ({ id: k + 1, month: DEZ, descricao, tipo: "Fixo", valorSistema: null, ganhoManual, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: k, dia })) as never;
  d.seq = { ...d.seq, income: 20, recurring: 20, bill: 20 };
  return d;
};
const receber = (d: Doc, i: IncomeView, v: number | null) => ({ undo: ops.updateIncome(d, i.id, v == null || i.recebido + v >= i.ganho - 0.005 ? { status: "Recebido", valorRecebido: null } : { status: "Parcial", valorRecebido: i.recebido + v }) });
const itens = (d: Doc) => itensDoPlano(d, computeAll(datasetOf(d), HOJE), HOJE), cita = (d: Doc, nome: string) => { const i = itens(d).find((x) => x.nome === nome)!; return `${i.codigo} ${i.nome}`; };
const pede = (d: Doc, texto: string, nome: string, campo: Mudanca["campo"], para: string, mais: Partial<Mudanca> = {}) => executarPlano(d, pedidoDoPlano({ mudancas: [{ faz: "mudar", itens: [cita(d, nome)], campo, para, vale: "", desde: "", ...mais }], naoDeu: "" }, itens(d), texto, []), HOJE, receber);
/** o toque, como a conversa faz: a pergunta de agora sai do ar só se o botão for dela */
const toca = (d: Doc, texto: string): RespostaDoPlano => {
  const era = d.esperando, r = respostaDoPlano(texto, d, new Date()); assert.ok(r, texto); if (!("pedido" in r)) return { texto: r.reply, undo: [] };
  delete d.esperando; const f = executarPlano(d, r.pedido, HOJE, receber); if (r.de && r.de !== era?.plano?.de) d.esperando ??= era; return f;
};
/** cada nome, com o que o app mostra de dezembro a fevereiro */
const vejo = (d: Doc): Record<string, string> => {
  const x = structuredClone(d); for (const m of MESES) ops.ensureMonth(x, m); const c = computeAll(datasetOf(x), HOJE), o: Record<string, string> = {};
  for (const k of MESES) { const m = c.months.find((v) => v.key === k)!; for (const r of m.recorrentes) o[r.recurring.conta] = `${o[r.recurring.conta] ?? ""}${r.valor}|${r.recurring.dia}|${r.vence}|${r.pago} `; for (const i of m.incomes) o[i.descricao] = `${o[i.descricao] ?? ""}${i.ganhoManual}|${i.dia}|${i.status} `; for (const b of m.avulsas) o[`avulsa ${b.conta}`] = `${o[`avulsa ${b.conta}`] ?? ""}${b.valor}|${b.pago} `; }
  return o;
};
const mudou = (a: Record<string, string>, b: Record<string, string>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).map((k) => k.replace("avulsa ", "").replace(/ de dezembro$/, "")).filter((k, i, t) => t.indexOf(k) === i);

/** o que deixa um botão no ar, para cada nome */
const NOVO: Record<string, string> = { Gás: "112", Faculdade: "660", Bolsa: "720", Freela: "520" };
const JEITOS: [string, (d: Doc, nome: string) => RespostaDoPlano][] = [
  ["Todo mês (valor)", (d, n) => pede(d, `${n} veio ${NOVO[n]}`, n, "valor", NOVO[n])],
  ["Todo mês (dia)", (d, n) => pede(d, `${n} ficou pro dia 27`, n, "dia", "27")],
  ["Só em dezembro", (d, n) => pede(d, `${n} subiu, agora tá ${NOVO[n]}`, n, "valor", NOVO[n], { vale: "daqui_em_diante" })],
  ["Pode mudar", (d, n) => pede(d, `acho que ${n} é ${NOVO[n]}`, n, "valor", NOVO[n], { vale: "so_este" })],
  ["Desde fevereiro", (d, n) => pede(d, `a partir de fevereiro ${n} é ${NOVO[n]}`, n, "valor", NOVO[n], { vale: "daqui_em_diante" })],
];
test("dois no ar: o botão de antes vale só para a dele, e o da última continua valendo, tocado ou escrito", () => {
  for (const [a, um] of JEITOS) for (const [b, outro] of JEITOS) for (const [x, y] of [["Gás", "Faculdade"], ["Bolsa", "Freela"], ["Gás", "Freela"], ["Bolsa", "Faculdade"]] as const) {
    const d = conta(), r = um(d, x), s = outro(d, y), onde = `${a} de ${x}, depois ${b} de ${y}: ${r.texto} / ${s.texto}`, era = vejo(d); assert.ok(r.botoes?.length && s.botoes?.length, onde);
    assert.ok(a.startsWith(r.botoes[0].titulo) && b.startsWith(s.botoes[0].titulo), onde); assert.notEqual(r.botoes[0].texto, s.botoes[0].texto); assert.ok(r.botoes[0].texto.includes(x) && s.botoes[0].texto.includes(y), r.botoes[0].texto);
    const um1 = toca(d, r.botoes[0].texto), depois = vejo(d); assert.deepEqual(mudou(era, depois), [x], `${onde} => ${um1.texto}`);
    // de novo: nada mais muda
    assert.equal(toca(d, r.botoes[0].texto).undo.length, 0, onde); assert.deepEqual(vejo(d), depois, onde);
    const escrito = structuredClone(d), palavra = s.botoes[0].texto.split(" · ")[0]; toca(d, s.botoes[0].texto); assert.deepEqual(mudou(depois, vejo(d)), [y], onde);
    toca(escrito, palavra); assert.deepEqual(vejo(escrito), vejo(d), `${onde}: escrito "${palavra}"`);
  }
});

test("a mesma conta duas vezes: o botão do primeiro valor não põe o segundo", () => {
  const d = conta(), um = pede(d, "o gás veio 112", "Gás", "valor", "112"), dois = pede(d, "o gás veio 130", "Gás", "valor", "130"), era = vejo(d);
  const r = toca(d, um.botoes![0].texto); assert.match(r.texto, /^Não mudei nada: isso mudou/); assert.deepEqual(vejo(d), era); toca(d, dois.botoes![0].texto); assert.match(vejo(d)["Gás"], /^130\S+ 130\S+ 130/);
  // o mesmo pedido outra vez: cada botão é de uma pergunta
  const e = conta(), a = pede(e, "acho que o gás é 112", "Gás", "valor", "112", { vale: "so_este" }), b = pede(e, "talvez o gás seja 112", "Gás", "valor", "112", { vale: "so_este" }); assert.notEqual(a.botoes![0].texto, b.botoes![0].texto);
});

test("'Deixa como está' de uma pergunta de antes não derruba a de agora, nem diz que ficou como estava depois de mudar", () => {
  const d = conta(), um = JEITOS[3][1](d, "Gás"), dois = JEITOS[3][1](d, "Faculdade"), deixa = um.botoes!.at(-1)!, era = vejo(d); assert.equal(deixa.titulo, "Deixa como está");
  assert.equal(toca(d, deixa.texto).texto, "Certo, ficou tudo como estava."); assert.deepEqual(vejo(d), era); toca(d, "pode mudar"); assert.deepEqual(mudou(era, vejo(d)), ["Faculdade"]); assert.ok(dois);
});

test("botão velho demais, ou de uma pergunta que ninguém guardou: não mexe em nada, e não vai para quem lê", () => {
  const d = conta(), r = JEITOS[0][1](d, "Gás"), t = r.botoes![0].texto, daqui = (h: number) => new Date(Date.now() + h * 3600_000);
  assert.ok("pedido" in respostaDoPlano(t, d, daqui(23), false, true)!); const velho = respostaDoPlano(t, d, daqui(25), false, true); assert.match((velho as { reply: string }).reply, /^Não mudei nada: esse botão é de antes/);
  // escrito por ela, sem ser botão, é conversa
  assert.equal(respostaDoPlano("mercado · 50", d, new Date()), null);
  // cabe no que o WhatsApp aceita, com nomes compridos
  const e = conta(); e.recurring.forEach((x, k) => { x.conta = `${"Mensalidade da escola de natação ".repeat(4)}${k}`; }); const l = executarPlano(e, pedidoDoPlano({ mudancas: [{ faz: "mudar", itens: itens(e).filter((i) => i.nome.startsWith("Mensalidade")).map((i) => `${i.codigo} ${i.nome}`), campo: "valor", para: "+10", vale: "", desde: "" }], naoDeu: "" }, itens(e), "todas subiram dez", []), HOJE, receber); assert.ok(l.botoes?.length, l.texto); for (const b of l.botoes!) assert.ok(b.texto.length < 200, b.texto);
});
