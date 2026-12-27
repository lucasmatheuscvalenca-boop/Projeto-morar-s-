// O revisor dos documentos: outro Opus confere a leitura com o documento na mão e devolve só as correções; o app aplica e
// só aceita o que não afasta a conta do saldo do banco. O Claude é de mentira. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { anoInventado, csvSimples, HOJE_ANO, leituraDe, MESES_DO_ANO, type Conta } from "./apoio-ano";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "revisor-")), "dados.json");
process.env.AUTH_SECRET = "teste";
process.env.ESPERA_CLAUDE_MS = "5,5";
for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];

const OPUS = "claude-opus-5-6";
interface Pedido { modelo: string; quem: "leitor" | "revisor" | "conjunto"; esforco: string; texto: string; temPdf: boolean }
type Leitura = { banco: string; saldo_inicial: number; saldo_inicial_data: string; saldos: string[]; saldo_final: number; saldo_data: string; meses: { mes: string; linhas: string[] }[] };
let pedidos: Pedido[] = [];
let leitor: (p: Pedido, vez: number) => object | number = () => ({});
let revisor: (p: Pedido, vez: number) => string[] | number = () => [];
let conjunto: (p: Pedido) => string[] | number = () => [];
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = (async (url: unknown, init: { body: string }) => {
  if (!String(url).includes("api.anthropic.com")) throw new Error("rede bloqueada no teste");
  const c = JSON.parse(String(init.body));
  const system = JSON.stringify(c.system);
  const quem = /de vários meses já foi lido/.test(system) ? "conjunto" : /Você é o revisor/.test(system) ? "revisor" : "leitor";
  const p: Pedido = { modelo: c.model, quem, esforco: c.output_config.effort, texto: c.messages[0].content.flatMap((b: { text?: string }) => b.text ?? []).join("\n"), temPdf: JSON.stringify(c.messages).includes('"document"') };
  pedidos.push(p);
  const vez = pedidos.filter((x) => x.quem === quem).length;
  const r = quem === "leitor" ? leitor(p, vez) : quem === "revisor" ? revisor(p, vez) : conjunto(p);
  if (typeof r === "number") return json({ type: "error", error: { type: r === 529 ? "overloaded_error" : "invalid_request_error", message: "de mentira" } }, r);
  const saida = Array.isArray(r) ? { correcoes: r } : r;
  return json({ id: "m", type: "message", role: "assistant", model: c.model, stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: JSON.stringify(saida) }], usage: { input_tokens: 1000, output_tokens: 500 } });
}) as never;
const zerar = () => { pedidos = []; leitor = () => ({}); revisor = () => []; conjunto = () => []; };

const { azul } = anoInventado(7);
const lida = (c: Conta, meses: string[], semSaldo = false) => JSON.parse(JSON.stringify(leituraDe(c, meses, semSaldo))) as Leitura;
const pdf = Buffer.from("%PDF de mentira").toString("base64");
async function ler(base64 = pdf) {
  const { aiParse } = await import("../src/lib/ai");
  return aiParse("", { today: HOJE_ANO, contasEmAberto: [], ganhos: [] }, { apiKey: "chave-de-teste", model: OPUS, anexo: { base64, mime: "application/pdf" } });
}
const chaves = (xs: { data: string; valor: number; entrada: boolean }[]) => xs.map((l) => `${l.data}|${(l.entrada ? l.valor : -l.valor).toFixed(2)}`).sort();
const certas = (c: Conta, meses: string[]) => c.movs.filter((m) => meses.includes(m.data.slice(0, 7))).map((m) => `${m.data}|${m.valor.toFixed(2)}`).sort();
const doApp = (r: Awaited<ReturnType<typeof ler>>) => chaves(r.extrato!.lidos.flatMap((l) => l.lancs));

test("a conta fecha com o saldo do banco: ninguém revisa de novo, a resposta sai na primeira leitura", async () => {
  zerar();
  leitor = () => ({ acoes: [], extrato: [lida(azul, ["2026-11"])], fatura: [] });
  const r = await ler();
  assert.deepEqual(doApp(r), certas(azul, ["2026-11"]));
  assert.deepEqual(pedidos.map((p) => [p.quem, p.modelo, p.esforco]), [["leitor", OPUS, "low"]]);
  assert.deepEqual([r.registro!.revisou, r.registro!.correcoes, r.registro!.fechou, r.registro!.meses], [false, 0, true, 1]);
});

test("linha que faltou, valor trocado e linha a mais: o revisor acha os três com o documento na mão e a conta fecha", async () => {
  zerar();
  const e = lida(azul, ["2026-11"]);
  const ls = e.meses[0].linhas;
  const some = ls[3], errada = ls[8], [dia, v, ...resto] = errada.split("|");
  ls[8] = [dia, (Number(v) - 90).toFixed(2), ...resto].join("|");
  ls.push("20|-55.00|compra|Mercado|Loja Que Não Existe");
  ls.splice(3, 1);
  leitor = () => ({ acoes: [], extrato: [e], fatura: [] });
  revisor = (p) => {
    assert.match(p.texto, /A CONTA NÃO FECHA/);
    assert.ok(p.temPdf, "o revisor recebe o documento, não só a lista");
    const num = (t: string) => p.texto.split("\n").find((l) => l.includes(t))!.split("|")[0];
    return [
      `FALTOU|2026-11-${some}`,
      `TROCAR|${num((Number(v) - 90).toFixed(2))}|2026-11-${errada}`,
      `TIRAR|${num("Loja Que Não Existe")}`,
    ];
  };
  const r = await ler();
  assert.deepEqual(doApp(r), certas(azul, ["2026-11"]));
  assert.deepEqual(pedidos.map((p) => [p.quem, p.modelo, p.esforco]), [["leitor", OPUS, "low"], ["revisor", OPUS, "medium"]]);
  assert.deepEqual([r.registro!.revisou, r.registro!.correcoes, r.registro!.fechou], [true, 3, true]);
});

test("correção que afasta a conta do saldo do banco não entra", async () => {
  zerar();
  const e = lida(azul, ["2026-11"]);
  const perdida = e.meses[0].linhas.splice(2, 1)[0];
  leitor = () => ({ acoes: [], extrato: [e], fatura: [] });
  revisor = () => ["TIRAR|1", "TIRAR|4", "FALTOU|2026-11-10|-9999.00|compra|Mercado|Inventado"];
  const r = await ler();
  assert.equal(doApp(r).length, certas(azul, ["2026-11"]).length - 1, "fica a leitura de antes");
  assert.ok(!doApp(r).some((x) => x.includes("9999")));
  assert.equal(pedidos.filter((p) => p.quem === "revisor").length, 1, "revisão recusada não vira volta sem fim");
  assert.deepEqual([r.registro!.correcoes, r.registro!.fechou], [0, false]);
  assert.ok(perdida);
});

test("a primeira revisão melhora mas não fecha: tem uma segunda volta, e só uma", async () => {
  zerar();
  const e = lida(azul, ["2026-10"]);
  const [a] = e.meses[0].linhas.splice(1, 1), [b] = e.meses[0].linhas.splice(6, 1);
  leitor = () => ({ acoes: [], extrato: [e], fatura: [] });
  // tira a que mais pesa primeiro: o erro que sobra é menor que o de antes
  const [maior, menor] = [a, b].sort((x, y) => Math.abs(Number(y.split("|")[1])) - Math.abs(Number(x.split("|")[1])));
  revisor = (_, vez) => [`FALTOU|2026-10-${vez === 1 ? maior : menor}`];
  const r = await ler();
  assert.deepEqual(doApp(r), certas(azul, ["2026-10"]));
  assert.equal(pedidos.filter((p) => p.quem === "revisor").length, 2);
});

test("extrato sem nenhum saldo: não dá para provar a conta, então o revisor compara linha por linha", async () => {
  zerar();
  const e = lida(azul, ["2026-11"], true);
  const perdida = e.meses[0].linhas.splice(5, 1)[0];
  leitor = () => ({ acoes: [], extrato: [e], fatura: [] });
  revisor = (p) => { assert.match(p.texto, /não mostra saldo que prove/); return [`FALTOU|2026-11-${perdida}`]; };
  const r = await ler();
  assert.deepEqual(doApp(r), certas(azul, ["2026-11"]));
  // sem prova, uma revisão que troca quase tudo não entra
  zerar();
  leitor = () => ({ acoes: [], extrato: [lida(azul, ["2026-11"], true)], fatura: [] });
  revisor = () => Array.from({ length: 15 }, (_, i) => `TIRAR|${i + 1}`);
  assert.deepEqual(doApp(await ler()), certas(azul, ["2026-11"]));
});

test("o Opus ocupado: o app espera e pede ao próprio Opus de novo, sem passar para outro modelo", async () => {
  zerar();
  leitor = (_, vez) => (vez < 3 ? 529 : { acoes: [], extrato: [lida(azul, ["2026-11"])], fatura: [] });
  const r = await ler();
  assert.deepEqual(doApp(r), certas(azul, ["2026-11"]));
  assert.deepEqual(pedidos.map((p) => p.modelo), [OPUS, OPUS, OPUS]);
  assert.equal(r.registro!.reserva, undefined);
});

test("o Opus fora do ar na leitura: o reserva lê, e o que ele leu passa pelo revisor, que é o Opus", async () => {
  zerar();
  leitor = (p) => (p.modelo === OPUS ? 529 : { acoes: [], extrato: [lida(azul, ["2026-11"])], fatura: [] });
  const r = await ler();
  assert.deepEqual(doApp(r), certas(azul, ["2026-11"]));
  assert.deepEqual(pedidos.at(-1), { ...pedidos.at(-1)!, quem: "revisor", modelo: OPUS });
  assert.equal(r.registro!.reserva, true);
});

test("o revisor não respondeu: vale a leitura, sem erro para a pessoa", async () => {
  zerar();
  const e = lida(azul, ["2026-11"]);
  e.meses[0].linhas.splice(2, 1);
  leitor = () => ({ acoes: [], extrato: [e], fatura: [] });
  revisor = () => 400;
  const r = await ler();
  assert.equal(doApp(r).length, certas(azul, ["2026-11"]).length - 1);
  assert.equal(r.registro!.fechou, false);
  assert.ok(pedidos.every((p) => p.modelo === OPUS), "o revisor nunca é outro modelo");
});

test("o ano inteiro num PDF grande: cada parte é lida e revisada por si, e no fim o conjunto acerta o que é cada nome", async () => {
  zerar();
  const { PDFDocument } = await import("pdf-lib");
  const d = await PDFDocument.create();
  for (let i = 0; i < 24; i++) d.addPage([300, 400]);
  const grande = Buffer.from(await d.save()).toString("base64");
  // 24 páginas, duas por mês: as partes de 5 páginas viram fatias dos lançamentos do ano
  const ano = certas(azul, MESES_DO_ANO);
  const movs = azul.movs;
  const porPagina = Math.ceil(movs.length / 24);
  leitor = (p) => {
    if (/primeiras páginas|DE QUE DOCUMENTO/i.test(p.texto) || !/as páginas \d+ a \d+/.test(p.texto)) return { tipo: "extrato", banco: "Banco Azul" };
    const [, de, ate] = p.texto.match(/as páginas (\d+) a (\d+)/)!.map(Number);
    const fatia = movs.slice((de - 1) * porPagina, ate * porPagina);
    // o leitor pula uma linha na parte do meio, e chama a aposentadoria de ganho
    const linhas = fatia.filter((_, i) => !(de > 8 && de < 12 && i === 4));
    const saldo = (ate2: number) => Math.round((azul.inicial * 100 + movs.slice(0, ate2).reduce((s, m) => s + Math.round(m.valor * 100), 0))) / 100;
    const meses = [...new Set(linhas.map((m) => m.data.slice(0, 7)))];
    const inicio = (de - 1) * porPagina, fim = Math.min(movs.length, ate * porPagina);
    return { extrato: {
      banco: "Banco Azul", periodo_de: "", periodo_ate: "", saldo_inicial: saldo(inicio), saldo_inicial_data: movs[Math.max(0, inicio - 1)].data,
      meses: meses.map((mes) => ({ mes, linhas: linhas.filter((m) => m.data.startsWith(mes)).map((m) => `${m.data.slice(8)}|${m.valor.toFixed(2)}|${m.tipo === "salario" ? "ganho" : m.tipo}|${m.categoria ?? ""}|${m.nome}${m.parcela ? `|${m.parcela}` : ""}`) })),
      saldos: [], saldo_final: saldo(fim), saldo_data: movs[fim - 1].data,
    } };
  };
  revisor = (p) => {
    const tem = p.texto.split("\n").filter((l) => /^\d+\|2026/.test(l)).map((l) => l.split("|").slice(1, 3).join("|"));
    const falta = movs.filter((m) => m.data >= tem[0].slice(0, 10) && m.data <= tem.at(-1)!.slice(0, 10)).filter((m) => { const i = tem.indexOf(`${m.data}|${m.valor.toFixed(2)}`); if (i < 0) return true; tem.splice(i, 1); return false; });
    // nas pontas da parte há lançamentos que são da parte vizinha: o revisor de mentira só devolve os do meio
    const dias = p.texto.split("\n").filter((l) => /^\d+\|2026/.test(l)).map((l) => l.split("|")[1]);
    return falta.filter((m) => m.data > dias[0] && m.data < dias.at(-1)!).map((m) => `FALTOU|${m.data}|${m.valor.toFixed(2)}|${m.tipo}|${m.categoria ?? ""}|${m.nome}`);
  };
  conjunto = (p) => p.texto.split("\n").filter((l) => /Aposentadoria/.test(l)).map((l) => `${l.split("|")[0]}|salario||Aposentadoria INSS`);
  const r = await ler(grande);
  assert.deepEqual(doApp(r), ano);
  assert.equal(pedidos.filter((p) => p.quem === "conjunto").length, 1);
  assert.equal(pedidos.filter((p) => p.quem === "revisor").length, 1, "só a parte que não fechou volta para o revisor");
  // a página virou no meio do dia em várias partes: mesmo assim cada mês fecha com o saldo do banco
  const { anoPassado, guardarNoHistorico } = await import("../src/lib/historico");
  let h: Parameters<typeof guardarNoHistorico>[0];
  for (const l of r.extrato!.lidos) h = guardarNoHistorico(h, l, "2027-01", "2026-12-23T12:00:00.000Z").h;
  assert.equal(anoPassado(h)!.meses.length, 12);
  assert.ok(pedidos.every((p) => p.modelo === OPUS));
  assert.deepEqual([r.registro!.paginas, r.registro!.meses, r.registro!.fechou, r.registro!.revisou], [24, 12, true, true]);
});

test("a página virou no meio do dia: a parte sozinha parece não fechar, mas a conta do arquivo fecha e ninguém é chamado à toa", async () => {
  const { contaDe, quemRevisar, trechosConferidos } = await import("../src/lib/revisor");
  const { lerLinha } = await import("../src/lib/extratoLinhas");
  const l = (x: string) => lerLinha(x, "2026-04")!;
  const base = { banco: "Banco Azul", de: null, ate: null };
  // o saldo do dia 15 está no pé da página, e o ganho do dia 16 também: o saldo do 16 só aparece na página seguinte
  const p1 = { ...base, inicial: 100, lancs: [l("15|-20.00|compra|Mercado|Boa Vista"), l("16|500.00|ganho||Renata")], meio: [{ d: "2026-04-15", v: 80 }], final: { valor: 80, data: "2026-04-15" } };
  const p2 = { ...base, inicial: 80, lancs: [l("19|-30.00|compra|Mercado|Boa Vista")], meio: [{ d: "2026-04-19", v: 550 }], final: { valor: 550, data: "2026-04-19" } };
  assert.ok(trechosConferidos(p2).some((t) => t.dif), "sozinha, a segunda parte não fecha");
  assert.ok(trechosConferidos(contaDe([p1, p2])).every((t) => !t.dif));
  assert.deepEqual(quemRevisar([{ p: p1 }, { p: p2 }]), []);
  // saldo do meio do dia no pé da página (o banco que mostra o saldo em cada linha)
  const q1 = { ...base, inicial: 100, lancs: [l("15|-20.00|compra|Mercado|Boa Vista")], meio: [], final: { valor: 80, data: "2026-04-15" } };
  const q2 = { ...base, inicial: 80, lancs: [l("15|-5.00|compra|Mercado|Boa Vista"), l("19|-30.00|compra|Mercado|Boa Vista")], meio: [], final: { valor: 45, data: "2026-04-19" } };
  assert.deepEqual(quemRevisar([{ p: q1 }, { p: q2 }]), []);
  // faltou uma linha na segunda parte: o trecho é dela (e a diferença vem com o valor certo)
  const q3 = { ...q2, lancs: q2.lancs.slice(0, 1).concat(l("18|-1.00|compra|Mercado|Boa Vista")) };
  const quem = quemRevisar([{ p: q1 }, { p: q3 }]);
  assert.ok(quem.some((x) => x.i === 1) && quem.every((x) => x.trechos[0].dif === -2900));
});

test("o conjunto nunca muda data nem valor, e o arquivo do banco também passa por ele", async () => {
  const { aplicarNoConjunto, nomesDoConjunto, precisaVerConjunto } = await import("../src/lib/revisor");
  const { montarExtrato, pedacoDoArquivo } = await import("../src/lib/extratoLinhas");
  const { extratoDoCsv } = await import("../src/lib/extratoArquivo");
  const { aiRevisarArquivo } = await import("../src/lib/ai");
  zerar();
  const lido = extratoDoCsv(csvSimples(azul, MESES_DO_ANO), HOJE_ANO, "extrato.csv")!;
  const p = pedacoDoArquivo(lido, new Map());
  assert.ok(precisaVerConjunto(p.lancs) && !precisaVerConjunto(p.lancs.filter((l) => l.data < "2026-03")), "um ou dois meses não precisam");
  const ns = nomesDoConjunto(p.lancs);
  const x = aplicarNoConjunto(p.lancs, ns, ns.map((_, i) => `${i + 1}|compra|Mercado|Tudo Igual|-1.00`));
  assert.deepEqual(chaves(x.lancs), chaves(p.lancs), "data, valor e sinal ficam os do arquivo");
  const r = await aiRevisarArquivo(p, HOJE_ANO, { apiKey: "k", inicio: Date.now() });
  assert.deepEqual(chaves(montarExtrato([r.p], HOJE_ANO).lidos.flatMap((l) => l.lancs)), certas(azul, MESES_DO_ANO));
  assert.deepEqual(pedidos.map((q) => q.quem), ["conjunto"]);
  assert.deepEqual([r.registro.tipo, r.registro.meses, r.registro.revisou], ["arquivo", 12, true]);
});

test("o registro das leituras guarda só tempo e quantidades, e as 40 últimas", async () => {
  const { recordUsage } = await import("../src/lib/ai");
  const { mutate, readDoc } = await import("../src/lib/store");
  const { resumoDasLeituras } = await import("../src/lib/revisor");
  await mutate((d) => { d.settings.comecoEm = HOJE_ANO; });
  const reg = { em: "2026-12-24T10:00:00.000Z", tipo: "extrato" as const, meses: 1, lancamentos: 40, revisou: true, correcoes: 1, fechou: true };
  for (let i = 0; i < 45; i++) await recordUsage(0.01, HOJE_ANO, true, { ...reg, segundos: i });
  const xs = (await readDoc()).aiUsage.leituras!;
  assert.equal(xs.length, 40);
  assert.deepEqual(Object.keys(xs[0]).sort(), ["correcoes", "em", "fechou", "lancamentos", "meses", "revisou", "segundos", "tipo"]);
  assert.deepEqual(resumoDasLeituras(xs), { n: 40, meio: 25, maior: 44, revisadas: 40, corrigidas: 40, fechou: 40, comProva: 40 });
});

test("o limite geral do Claude sobe para US$ 100 e passa a ser por mês, uma vez só cada, e nunca abaixa um maior", async () => {
  const { acertarLimite, faltaAcertarLimite } = await import("../src/lib/config");
  const doc = (limitUsd: number) => ({ ai: { model: "m", limitUsd, periodo: "total" as const }, migracoes: undefined as string[] | undefined });
  const a = doc(20);
  acertarLimite(a);
  assert.deepEqual([a.ai.limitUsd, a.ai.periodo, faltaAcertarLimite(a)], [100, "mensal", false]);
  Object.assign(a.ai, { limitUsd: 30, periodo: "total" }); // mudou depois na Gestão: fica como a pessoa deixou
  acertarLimite(a);
  assert.deepEqual([a.ai.limitUsd, a.ai.periodo], [30, "total"]);
  // um maior fica, e 0 (sem limite escolhido) também
  for (const [antes, depois] of [[150, 150], [80, 100], [0, 0]]) {
    const b = doc(antes);
    acertarLimite(b);
    assert.equal(b.ai.limitUsd, depois);
  }
  // ele passou a ler todas as mensagens: o teto por pessoa sobe junto; 0 (sem teto) e um maior ficam
  for (const [antes, depois] of [[1, 5], [0, 0], [8, 8]]) {
    const p = { ...doc(50), ai: { ...doc(50).ai, tetoPessoaUsd: antes } };
    acertarLimite(p);
    assert.equal(p.ai.tetoPessoaUsd, depois);
  }
  // quem já tinha recebido os US$ 50 (o app de verdade): falta o resto
  const c = { ...doc(50), migracoes: ["2026-12-limite-claude-50"] };
  assert.equal(faltaAcertarLimite(c), true);
  acertarLimite(c);
  assert.deepEqual([c.ai.limitUsd, c.ai.periodo, c.migracoes.length], [100, "mensal", 4]);
  // e quem já tinha recebido tudo menos os US$ 100 (aprovados em 27/12): só o limite muda
  const e = { ...doc(50), migracoes: c.migracoes.filter((m) => !m.endsWith("-100")) };
  assert.equal(faltaAcertarLimite(e), true);
  acertarLimite(e);
  assert.deepEqual([e.ai.limitUsd, e.ai.periodo, faltaAcertarLimite(e)], [100, "total", false]);
});

test("limite por mês: chegou nos US$ 100, para; virou o mês, recomeça do zero sozinho, e os avisos também", async () => {
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const { acertarLimite, aiState } = await import("../src/lib/config");
  const { avisoDoLimite, recordUsage } = await import("../src/lib/ai");
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  try {
    await mutateDe(ADMIN, (d) => { acertarLimite(d); d.aiUsage = { ...d.aiUsage, totalUsd: 30, byMonth: { "2026-11": 30 }, avisos: [] }; });
    const como = async (dia: string) => { const e = aiState(await readDocDe(ADMIN), dia); return [e.gasto, e.limit, e.ligado, e.motivo]; };
    // o que foi gasto em novembro não conta em dezembro
    assert.deepEqual(await como("2026-12-01"), [0, 100, true, null]);
    await recordUsage(81, "2026-12-20");
    assert.deepEqual(await como("2026-12-20"), [81, 100, true, null]);
    await recordUsage(19, "2026-12-31");
    assert.deepEqual(await como("2026-12-31"), [100, 100, false, "limite atingido"]);
    assert.deepEqual((await readDocDe(ADMIN)).aiUsage.avisos, ["limite:2026-12:100:80", "limite:2026-12:100:100"]);
    // 1º de janeiro: o ano virou e o limite recomeçou
    assert.deepEqual(await como("2027-01-01"), [0, 100, true, null]);
    const d = await readDocDe(ADMIN);
    d.aiUsage.byMonth["2027-01"] = 100;
    assert.match(avisoDoLimite(d, "2027-01-15")!.body, /Voltam sozinhos em 01\/02, ou antes, se o limite subir/);
    // o que o dono lê quando acaba: a data em que volta
    const { comUsuario } = await import("../src/lib/store");
    const { runText } = await import("../src/lib/commands");
    const { reply } = await comUsuario(ADMIN, () => runText("", { source: "app", today: "2026-12-31", anexo: { base64: pdf, mime: "application/pdf" } }));
    assert.match(reply, /Ele volta sozinho em 01\/01; para voltar antes, aumente o limite em Gestão/);
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    await mutateDe(ADMIN, (d) => { d.aiUsage = { ...d.aiUsage, totalUsd: 0, byMonth: {}, avisos: [] }; });
  }
});

test("a leitura falhou: a pessoa não vê o nome de quem lê por trás do app; quem cuida do app vê", async () => {
  const { ADMIN, comUsuario } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  try {
    const id = (await criarUsuario("Pessoa Teste", "pessoanome", "senha-teste-123")).usuario!.id;
    const mandar = (quem: string, mime: string) => comUsuario(quem, () => runText("", { source: "whatsapp", today: HOJE_ANO, anexo: { base64: pdf, mime } }));
    for (const erro of [529, 408, 401, 402, 400]) {
      for (const mime of ["application/pdf", "image/jpeg"]) {
        zerar();
        leitor = () => erro;
        const { reply } = await mandar(id, mime);
        assert.match(reply, /[Nn]ão consig|[Nn]ão consegui/, `${erro} ${mime}`);
        assert.doesNotMatch(reply, /claude|opus|sonnet|anthropic|gestão/i, `${erro} ${mime}`);
      }
    }
    zerar();
    leitor = () => 529;
    assert.match((await mandar(ADMIN, "application/pdf")).reply, /o Claude está sobrecarregado/);
  } finally { delete process.env.ANTHROPIC_API_KEY; }
});

/** O relógio anda 7 ms a cada olhada, como na vida real: nenhuma conta de tempo cai em número redondo. */
async function comRelogioAndando<T>(fn: () => Promise<T>): Promise<T> {
  const real = Date.now;
  let agora = real();
  Date.now = () => (agora += 7);
  try { return await fn(); } finally { Date.now = real; }
}

test("quem lê é sempre o Opus: PDF grande, planilha do banco e segunda tentativa, com o tempo passando", async () => {
  const { PDFDocument } = await import("pdf-lib");
  const d = await PDFDocument.create();
  for (let i = 0; i < 24; i++) d.addPage([300, 400]);
  const grande = Buffer.from(await d.save()).toString("base64");
  const ehTipo = (p: Pedido) => !/as páginas \d+ a \d+/.test(p.texto);
  const parte = lida(azul, ["2026-11"]);
  const soOpus = (caso: string) => { assert.ok(pedidos.length > 0, caso); assert.deepEqual(pedidos.filter((p) => p.modelo !== OPUS).map((p) => p.modelo), [], caso); };

  zerar();
  leitor = (p) => (ehTipo(p) ? { tipo: "extrato", banco: "Banco Azul" } : { extrato: parte });
  await comRelogioAndando(() => ler(grande));
  assert.ok(pedidos.some(ehTipo) && pedidos.some((p) => !ehTipo(p)));
  soOpus("PDF grande");

  // ocupado na primeira vez, inclusive na pergunta rápida de que documento é: pede de novo ao Opus
  zerar();
  const jaFoi = new Set<string>();
  leitor = (p) => { if (!jaFoi.has(p.texto)) { jaFoi.add(p.texto); return 529; } return ehTipo(p) ? { tipo: "extrato", banco: "Banco Azul" } : { extrato: parte }; };
  await comRelogioAndando(() => ler(grande));
  soOpus("segunda tentativa");

  const { aiNomes } = await import("../src/lib/ai");
  zerar();
  leitor = () => ({ cartao: false, linhas: ["1|compra|Mercado|Mercado Modelo"] });
  const { nomes } = await comRelogioAndando(() => aiNomes([{ data: "2026-11-03", descricao: "COMPRA MERCADO MODELO", valor: 50, entrada: false }], HOJE_ANO, { apiKey: "k" }));
  assert.equal([...nomes.values()][0].nome, "Mercado Modelo");
  soOpus("planilha do banco");
});
