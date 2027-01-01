// "Já paguei todas", no dia 5: as de dezembro foram, e o aluguel de janeiro, que vence hoje, segue em aberto. O mês que saiu mais do que entrou diz
// "Faltou", e não "Sobrou: -R$". "Emprestei 200 pro Rui dia 28": a pessoa é Rui. E a mensagem gigante tem resposta em vez de travar o app.
// Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01", limpa = (s: string) => s.replace(/[*\u00a0]/g, (x) => (x === "*" ? "" : " "));
const acao = (tipo: string, descricao: string, x: Record<string, unknown> = {}) => ({ tipo, valor: null, descricao, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x });
const ini = (mexe?: (d: Doc) => void) => (d: Doc) => {
  d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = [DEZ, JAN].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [DEZ, JAN].map((m, i) => ganho(i + 1, m, "Salário", 1000, 5, "Recebido", { tipo: "Fixo" }));
  d.recurring = [conta(11, "Aluguel", 900, 5, { inicio: "2026-12-01" }), conta(12, "Luz", 200, 10, { inicio: "2026-12-01" }), conta(13, "Internet", 100, 20, { inicio: "2026-12-01" })];
  d.recurringPaid = []; d.bills = []; d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
  mexe?.(d);
};
const pagas = async (f: Pessoa) => (await f.ler()).recurringPaid.filter((p) => p.pago).map((p) => `${p.recurringId} ${p.month}`).sort();
const TODAS = "paguei todas as contas de dezembro", SEGUE = "Aluguel de janeiro, que vence hoje, segue em aberto.";

test("as de dezembro pagas no dia 5: a resposta diz que o aluguel de janeiro, que vence hoje, segue em aberto", async () => {
  const diz = async (dia: string, frase: string, cerebro: unknown = null, mexe?: (d: Doc) => void) => { let r = ""; await pessoa(ini(mexe), dia, async (f) => { r = limpa(await f.diz(frase, cerebro as never)); if (frase === TODAS) assert.deepEqual((await pagas(f)).filter((x) => x.endsWith(DEZ)), [`11 ${DEZ}`, `12 ${DEZ}`, `13 ${DEZ}`]); }); return r; };
  const c = { acoes: ["Aluguel", "Luz", "Internet"].map((n) => acao("pagar_conta", n, { descricao: `${n} de dezembro` })), mudancas: [], naoDeu: "" };
  for (const r of [await diz("2027-01-05", TODAS), await diz("2027-01-05", TODAS, c), await diz("2027-01-05", "paguei aluguel, luz e internet de dezembro")]) assert.ok(r.includes(`\n\n${SEGUE}\n\n`), r);
  // "Já paguei todas", em resposta ao aviso da virada
  await pessoa(ini(), "2027-01-05", async (f) => {
    await (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje: "2027-01-05", hora: 13, agora: new Date() });
    assert.match(limpa((await f.ler()).conversa.at(-1)!.texto), /Dezembro acabou.*já paguei todas/s);
    const r = limpa(await f.diz("já paguei todas")); assert.ok(r.includes(`\n\n${SEGUE}\n\n`), r); assert.deepEqual(await pagas(f), [`11 ${DEZ}`, `12 ${DEZ}`, `13 ${DEZ}`]);
  });
  // duas vencendo hoje; nenhuma vencendo hoje; a de janeiro já paga; e uma conta só, que ela disse qual é
  assert.ok((await diz("2027-01-05", TODAS, null, (d) => { d.recurring[1].dia = 5; })).includes("Aluguel e Luz de janeiro, que vencem hoje, seguem em aberto."));
  assert.doesNotMatch(await diz("2027-01-04", TODAS), /segue em aberto|vence hoje/);
  assert.doesNotMatch(await diz("2027-01-05", TODAS, null, (d) => { d.recurringPaid.push({ recurringId: 11, month: JAN, pago: true, paidAt: "2027-01-04T12:00:00Z" }); }), /vence hoje/);
  assert.doesNotMatch(await diz("2027-01-05", "paguei o aluguel de dezembro"), /vence hoje/);
});

test("o mês que saiu mais do que entrou diz \"Faltou em dezembro: R$ 200,00\", no texto e no cartão, e em vermelho; o que sobrou continua \"Sobrou\"", async () => {
  const { livreConversa } = await import("../src/lib/cartaoConversa"), { dadosResumo, legendaResumo } = await import("../src/lib/resumoMes"), { partesDoCartao } = await import("../src/lib/reciboTexto"), { getComputed } = await import("../src/lib/repo");
  await pessoa(ini(), "2027-01-06", async (f) => {
    for (const frase of [TODAS, "quanto sobrou em dezembro?"]) { const r = limpa(await f.diz(frase)); assert.match(r, /Faltou em dezembro: R\$ 200,00/, r); assert.doesNotMatch(r, /-R\$|Sobrou/, r); }
    const mes = async () => (await getComputed("2027-01-06")).c.months.find((m) => m.key === DEZ)!, l = livreConversa(await mes(), "2027-01-06"), r = dadosResumo(await mes(), 0, "2027-01-06");
    assert.deepEqual([l, { rotulo: r.rotulo, valor: r.valor, falta: r.falta }], [1, 2].map(() => ({ rotulo: "Faltou em dezembro", valor: 200, falta: true })));
    assert.match(limpa(legendaResumo(r)), /^Faltou em dezembro: R\$ 200,00/);
    // no cartão do WhatsApp, vai para a faixa de baixo, como o "Sobrou"
    assert.deepEqual(partesDoCartao([], "Faltou em dezembro: *R$ 200,00*").faixa, { rotulo: "Faltou em dezembro", valor: "R$ 200,00" });
    await f.muda((d) => { d.recurring[0].valor = 500; });
    assert.deepEqual(livreConversa(await mes(), "2027-01-06"), { rotulo: "Sobrou em dezembro", valor: 200 });
    await f.muda((d) => { d.recurring[0].valor = 700; });
    assert.equal(livreConversa(await mes(), "2027-01-06").rotulo, "Sobrou em dezembro");
  });
});

test("\"emprestei 200 pro Rui dia 28\": quem deve é Rui; o dia é o que ela emprestou, ou o de devolver quando ela diz \"até\" ou \"volta\"", async () => {
  await pessoa(ini(), "2027-01-05", async (f) => {
    for (const [frase, pessoaDela, data, vence] of [
      ["emprestei 200 pro Rui dia 28", "Rui", "2026-12-28", undefined], ["emprestei 200 pro Rui 28/12", "Rui", "2026-12-28", undefined], ["emprestei 200 pra Ana Clara no dia 3", "Ana Clara", "2027-01-03", undefined], ["emprestei pro Rui 200 dia 28", "Rui", "2026-12-28", undefined], ["emprestei 200 pro Rui ontem", "Rui", "2027-01-04", undefined], ["emprestei 200 pro Rui sexta", "Rui", "2027-01-01", undefined], ["emprestei 200 pro Rui hoje", "Rui", "2027-01-05", undefined],
      ["emprestei 200 pro Rui até dia 28", "Rui", "2027-01-05", "2027-01-28"], ["emprestei 200 pro Rui, volta dia 28", "Rui", "2027-01-05", "2027-01-28"], ["emprestei 200 pro Rui pra devolver dia 28", "Rui", "2027-01-05", "2027-01-28"], ["emprestei 200 pro Rui e ele devolve dia 28", "Rui", "2027-01-05", "2027-01-28"], ["emprestei 200 pro Rui, ele me paga até dia 28", "Rui", "2027-01-05", "2027-01-28"],
      ["emprestei 200 pro João Domingos", "João Domingos", "2027-01-05", undefined], ["emprestei 200 pro Domingo", "Domingo", "2027-01-05", undefined],
    ] as const) {
      const r = limpa(await f.diz(frase)), e = (await f.ler()).emprestimos!;
      assert.deepEqual(e.map((x) => [x.pessoa, x.valor, x.data, x.vence]), [[pessoaDela, 200, data, vence]], `${frase} → ${r}`);
      assert.ok(r.includes(`${pessoaDela} me devolveu 200.`) && r.includes(`emprestado em`) === data < "2027-01-05", r);
      await f.diz(`${pessoaDela} me devolveu 200`); assert.ok((await f.ler()).emprestimos!.every((x) => x.quitadoEm)); await f.muda((d) => { d.emprestimos = []; });
    }
  });
});

/** letras de um texto sem repetição, sempre as mesmas */
const acaso = (letras: string, n: number) => { let x = 7, t = ""; while (t.length < n) { x = (x * 1103515245 + 12345) % 2147483648; t += letras[(x >> 8) % letras.length]; } return t; };
const enche = (t: string, n: number) => t.repeat(Math.ceil(n / t.length)).slice(0, n);
const extrato = (n: number) => { let t = ""; for (let i = 0; t.length < n; i++) t += `${String((i % 28) + 1).padStart(2, "0")}/11/2026 COMPRA LOJA FICTICIA ${i} -${20 + (i % 90)},50\n`; return t; };

test("a mensagem gigante tem resposta na hora, e nada é anotado; o extrato colado, a lista comprida e o que cabe no WhatsApp continuam passando", async () => {
  await pessoa(ini(), "2026-12-12", async (f) => {
    const antes = await f.ler();
    for (const [nome, t] of [["algarismos", acaso("0123456789", 390_000)], ["números soltos", enche("25 90 12,50 3 ", 60_000)], ["sinais", acaso(",.;:!?-/ ()", 40_000)], ["frases", enche("hoje eu recebi 200 da Ana e paguei a luz de 190 no cartão. ", 60_000)], ["gastos", enche("uber 25, mercado 90, ", 390_000)]] as const) {
      const ini = performance.now(), r = limpa(await f.diz(t)), levou = performance.now() - ini;
      assert.equal(r, "Essa mensagem é muito grande para eu ler de uma vez, então não anotei nada. Mande em partes, ou o arquivo.", nome); assert.ok(levou < 5_000, `${nome}: ${Math.round(levou)} ms`);
    }
    const d = await f.ler(); assert.deepEqual([d.bills, d.incomes, d.recurring, d.recurringPaid, d.listaPendente], [antes.bills, antes.incomes, antes.recurring, antes.recurringPaid, undefined]);
    assert.ok(d.conversa.every((m) => m.texto.length <= 2_000));
    for (const n of [8_000, 60_000, 390_000]) assert.match(await f.diz(extrato(n)), /^Li o extrato de nov/, `extrato de ${n}`);
    // a lista de gastos com 8 mil letras o app lê inteira; o texto com muitos espaços é pequeno; e o que cabe no WhatsApp, em qualquer jeito, não demora
    assert.match(await f.diz(enche("uber 25\nmercado 90,50\npadaria 12\n", 8_000)), /Antes de gravar, confere: são \d{3} lançamentos/);
    assert.match(limpa(await f.diz(`sushi${" ".repeat(60_000)}25`)), /Anotado: R\$ 25,00 · Sushi/);
    for (const t of [enche("25 90 12,50 3 ", 4_096), acaso("0123456789", 4_096), enche("comprei um tênis de 200, paguei a luz de 190 e gastei 30 no uber, ", 4_096)]) { const ini = performance.now(), r = await f.diz(t), levou = performance.now() - ini; assert.doesNotMatch(r, /muito grande/); assert.ok(levou < 8_000, `${t.slice(0, 20)}: ${Math.round(levou)} ms`); }
  });
});
