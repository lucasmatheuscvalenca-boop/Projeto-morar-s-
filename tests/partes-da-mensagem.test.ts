// O que uma parte da mensagem não pode fazer com a outra: o pedido que o app não faz não leva junto o gasto, a correção da
// lista não apaga a lista, o que vai voltar não apaga o que já foi, e o salário que caiu é o salário. Pessoas inventadas.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { relogioDe } from "./relogio-de";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cerebro-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;
after(() => fs.rmSync(dir, { recursive: true, force: true }));

relogioDe("2026-12-14T15:00:00Z"); // as datas daqui são de dezembro
const HOJE = "2026-12-14";
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | { status: number };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function comClaude<R>(saidas: Saida[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const s = saidas[Math.min(pedidos.length - 1, saidas.length - 1)] as any;
    if (s.status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: s.status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; }
}
let n = 0;
type F = { manda: (t: string, o?: Record<string, unknown>) => Promise<any>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<unknown> };
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `cerebro${n}`, `senha-cerebro-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 }; // sem isto, um ganho novo pega o número do salário
      extra?.(d);
    });
    let k = 0;
    return fn({ manda: (t, o) => runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000), ...o }), ler: readDoc, muda: (f) => mutate(f) });
  });
}
const limpo = (r: any) => String(r.reply).replace(/ /g, " ");

const agora = () => new Date().toISOString();
const real = async (t: string, o: Record<string, unknown> = {}) => (await import("../src/lib/commands")).runText(t, { source: "whatsapp", ...o });
const gastos = (d: any) => d.bills.map((b: any) => `${b.conta} ${b.valor}`).sort();
const ganhos = (d: any) => d.incomes.filter((i: any) => i.month === "2026-12" && i.ganhoManual != null).map((i: any) => `${i.descricao} ${i.ganhoManual} ${i.status}`).sort();
const g = (valor: number, descricao: string) => acao({ valor, descricao });
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const daLista = (valor: number, descricao: string) => ({ kind: "gasto", valor, descricao, data: hoje(), noCartao: false });
const lista = (d: any) => { d.listaPendente = { em: agora(), intents: [daLista(20, "Farmácia"), daLista(45, "Uber"), daLista(60, "Mercado")] }; };
const deve = (d: any) => { d.emprestimos = [{ id: 1, pessoa: "Bruno", valor: 100, data: "2026-12-01", devolvido: 0 }]; };
/** uma mensagem, com o que o cérebro devolve (sem nada: fora do ar) */
const uma = (t: string, s: Saida | null, ver: (d: any, r: string) => void, ini?: (d: any) => void) =>
  comPessoa(async ({ ler }) => { const r = await comClaude([s ?? { status: 500 }], () => real(t)); ver(await ler(), limpo(r)); }, ini);

test("1. \"manda um pix de 50 pra ana, e gastei 20 no uber\": o app não faz o pix, e o uber entra", async () => {
  for (const [t, s, certo] of [
    ["manda um pix de 50 pra ana, e gastei 20 no uber", { acoes: [g(20, "Uber")] }, ["Uber 20"]],
    ["chama um uber pra mim, acabei de gastar 40 no mercado", { acoes: [g(40, "Mercado")] }, ["Mercado 40"]],
    ["manda um pix de 50 pra ana, e gastei 20 no uber", { acoes: [g(50, "Ana"), g(20, "Uber")] }, ["Uber 20"]],
    ["manda um pix de 50 pra ana, e gastei 20 no uber", null, ["Uber 20"]],
    ["faz um pix de 50 pro joão", { acoes: [g(50, "João")] }, []],
  ] as [string, Saida | null, string[]][]) await uma(t, s, (d, r) => { assert.deepEqual(gastos(d), certo, `${t}: ${r}`); assert.match(r, /não (?:faço|consigo)/); });
  await uma("paga minha fatura e recebi 300 da ana", { acoes: [acao({ tipo: "recebimento", valor: 300, descricao: "Ana" })] }, (d) => assert.ok(ganhos(d).includes("Ana 300 Recebido")));
});

test("2. \"compra uma geladeira pra mim\" não é investimento, e o limite do mercado não é o do banco", async () => {
  const { pedeOQueNaoFaz } = await import("../src/lib/naoFaz");
  const qual = (t: string) => pedeOQueNaoFaz(t)?.pede.split(" ")[0] ?? null;
  assert.deepEqual(["compra uma geladeira pra mim", "investe 500 pra mim", "compra bitcoin pra mim", "aumenta o limite do mercado pra 600", "aumenta o limite do cartao", "aumenta meu limite"].map(qual), ["pedir", "investir", "investir", null, "abrir", "abrir"]);
});

test("3. \"sim, menos o uber, que foi 50\", lido certo: o valor muda e os três entram", async () => {
  for (const [t, comando, v] of [["sim, menos o uber, que foi 50", "o 2 é 50; sim", 50], ["tudo certo menos o uber, foi 50", "o 2 é 50; sim", 50], ["sim, gastei menos no uber, 40", "o 2 é 40; sim", 40]] as [string, string, number][])
    await uma(t, { comando }, (d) => assert.deepEqual(gastos(d), ["Farmácia 20", "Mercado 60", `Uber ${v}`], t), lista);
  // o que já valia
  await uma("sim, menos o uber", { comando: "sim" }, (d) => assert.deepEqual(gastos(d), ["Farmácia 20", "Mercado 60"]), lista);
  // sem saber qual, pergunta, e a lista continua lá para o "tira o 2"
  await uma("pode gravar, menos o que eu não paguei", { comando: "sim" }, (d, r) => { assert.match(r, /O que eu tiro da lista/); assert.equal(d.listaPendente?.intents.length, 3); assert.deepEqual(gastos(d), []); }, lista);
});

test("4. o que vai voltar não apaga o que já foi: o empréstimo novo, o dinheiro que caiu e o gasto de hoje", async () => {
  const emp = (d: any) => (d.emprestimos ?? []).map((e: any) => `${e.pessoa} ${e.valor} ${e.devolvido}`);
  await uma("emprestei 50 pro Bruno, ele vai me devolver os 50 sexta", { comando: "emprestei 50 para o Bruno" }, (d) => assert.deepEqual(emp(d), ["Bruno 100 0", "Bruno 50 0"]), deve);
  await uma("o Bruno me devolveu 50 hoje e vai devolver 50 dia 30", { comando: "o Bruno me devolveu 50" }, (d) => assert.deepEqual(emp(d), ["Bruno 100 50"]), deve);
  await uma("recebi 50 da Ana e o Bruno vai me devolver 50 amanhã", { acoes: [acao({ tipo: "recebimento", valor: 50, descricao: "Ana" })] }, (d) => assert.ok(ganhos(d).includes("Ana 50 Recebido")), deve);
  await uma("gastei 200 no mercado, amanhã vai dar 200 de novo na feira", { acoes: [g(200, "Mercado")] }, (d) => assert.deepEqual(gastos(d), ["Mercado 200"]));
  // o que já valia: ainda não caiu, então nada muda
  for (const t of ["o Bruno vai me devolver 100 sexta", "o Bruno vai me devolver os 100 que emprestei"]) await uma(t, { comando: "o Bruno me devolveu 100" }, (d) => assert.deepEqual(emp(d), ["Bruno 100 0"], t), deve);
  await uma("a luz vai dar 200 sexta", { acoes: [g(200, "Luz")] }, (d) => assert.ok(d.bills.every((b: any) => !b.pago)));
});

test("5. \"o Carrefour me paga 3200 todo mês\", de quem tem um salário de 2.800: pergunta, e a renda não dobra", async () => {
  await uma("o Carrefour me paga 3200 todo mês", { acoes: [acao({ tipo: "ganho_fixo", valor: 3200, descricao: "Salário" })] }, (d, r) => { assert.deepEqual(ganhos(d), ["Salário 2800 Recebido"]); assert.match(r, /De quem|salário/i); });
  await uma("a Ana me paga 400 todo mês", { acoes: [acao({ tipo: "ganho_fixo", valor: 400, descricao: "Salário" })] }, (d) => assert.equal(ganhos(d).length, 2));
});

test("6. \"Deixa pra lá\" e \"O salário mudou\" não são o nome de quem paga", async () => {
  for (const t of ["Deixa pra lá", "Esquece", "Tá errado", "Tanto faz", "Pera", "O salário mudou", "É o salário novo"]) await comPessoa(async ({ ler }) => {
    await comClaude([{ status: 500 }], async () => { assert.match(limpo(await real("me paga 400 todo mês")), /De quem/); await real(t); });
    assert.deepEqual(ganhos(await ler()), ["Salário 2800 Recebido"], t);
  });
  await comPessoa(async ({ ler }) => { await comClaude([{ status: 500 }], async () => { await real("me paga 400 todo mês"); await real("a Vera"); }); assert.equal(ganhos(await ler()).length, 2); });
});

test("7. \"recebi 2800\", com o salário de 2.800 a receber: é ele, e não mais 2.800", async () => {
  const pend = (d: any) => { d.incomes[0].status = "Pendente"; d.incomes[0].dia = 20; };
  for (const [t, s] of [["recebi 2800", null], ["caiu 2.800 hoje", null], ["entrou 2800 na conta", null], ["recebi 2800", { acoes: [acao({ tipo: "recebimento", valor: 2800 })] }]] as [string, Saida | null][])
    await comPessoa(async ({ ler }) => { await comClaude([s ?? { status: 500 }], () => real(t, { today: "2026-12-20" })); assert.deepEqual(ganhos(await ler()), ["Salário 2800 Recebido"], t); }, pend);
  // outro valor, ou com nome: é outro dinheiro
  for (const t of ["recebi 300", "recebi 2800 da Ana"]) await comPessoa(async ({ ler }) => { await comClaude([{ status: 500 }], () => real(t, { today: "2026-12-20" })); assert.equal(ganhos(await ler()).length, 2, t); }, pend);
  // e diz, em uma linha, que foi o salário e como desfazer; o "desfazer" volta tudo
  await comPessoa(async ({ ler }) => {
    const r = limpo(await comClaude([{ status: 500 }], () => real("recebi 2800", { today: "2026-12-20" })));
    assert.match(r, /Salário/); assert.match(r, /Se for outro dinheiro, mande \*desfazer\*/);
    await real("desfazer", { today: "2026-12-20" });
    assert.deepEqual(ganhos(await ler()), ["Salário 2800 Pendente"]);
  }, pend);
});

test("8. sem dizer de quem, perto do dia do salário: valor parecido, dia longe ou duas fontes iguais viram pergunta; 50 não se confunde com 2.800", async () => {
  const salario = (dia: number, status = "Pendente") => (d: any) => { d.incomes[0].status = status; d.incomes[0].dia = dia; };
  const aluguel = (d: any) => { salario(20)(d); d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Aluguel da casa", ordem: 2, dia: 22 }); };
  const dia20 = { today: "2026-12-20" };
  // [o que ela tem, o que manda, o que responde depois, como fica]
  for (const [ini, t, depois, certo] of [
    [salario(20), "recebi 2500", "do salário", ["Salário 2800 Parcial"]],
    [salario(20), "recebi 1400", "salário", ["Salário 2800 Parcial"]],
    [salario(20), "recebi 4200", "é outro dinheiro", ["Recebimento 4200 Recebido", "Salário 2800 Pendente"]],
    [salario(20), "recebi 2500", "da Ana", ["Ana 2500 Recebido", "Salário 2800 Pendente"]],
    [salario(5), "recebi 2800", "o salário", ["Salário 2800 Recebido"]],
    [aluguel, "recebi 2800", "aluguel", ["Aluguel da casa 2800 Recebido", "Salário 2800 Pendente"]],
  ] as [(d: any) => void, string, string, string[]][]) for (const s of [{ status: 500 }, { acoes: [acao({ tipo: "recebimento", valor: Number(t.replace(/\D/g, "")) })], resposta: "Que bom!" }] as Saida[]) await comPessoa(async ({ ler }) => {
    const antes = ganhos(await ler());
    const r = limpo(await comClaude([s], () => real(t, dia20)));
    assert.match(r, /De onde veio: .*Salário.* ou outro dinheiro\? Ainda não anotei/, `${t}: ${r}`);
    assert.deepEqual(ganhos(await ler()), antes, t);
    const r2 = limpo(await comClaude([{ status: 500 }], () => real(depois, dia20)));
    assert.deepEqual(ganhos(await ler()), certo, `${t} / ${depois}: ${r2}`);
  }, ini);
  // os botões da pergunta fazem o mesmo
  await comPessoa(async ({ ler }) => {
    const r = await comClaude([{ status: 500 }], () => real("recebi 2500", dia20));
    assert.deepEqual(r.botoes!.map((b: any) => b.titulo), ["Salário", "Outro dinheiro"]);
    await comClaude([{ status: 500 }], () => real(r.botoes![1].texto, dia20));
    assert.deepEqual(ganhos(await ler()), ["Recebimento 2500 Recebido", "Salário 2800 Pendente"]);
  }, salario(20));
  // menos da metade ou mais de uma vez e meia do salário, longe do dia dele, ou com ele já recebido: entra na hora, com o desfazer
  for (const [ini, t] of [[salario(20), "recebi 50"], [salario(20), "recebi 1399"], [salario(20), "recebi 4201"], [salario(5), "recebi 2500"], [salario(20, "Recebido"), "recebi 2500"]] as [(d: any) => void, string][])
    for (const s of [{ status: 500 }, { acoes: [acao({ tipo: "recebimento", valor: Number(t.replace(/\D/g, "")) })] }] as Saida[]) await comPessoa(async ({ ler }) => {
      const r = limpo(await comClaude([s], () => real(t, dia20)));
      assert.match(r, /Novo ganho[\s\S]*desfazer/, t);
      assert.equal(ganhos(await ler()).length, 2, t);
    }, ini);
  // na virada, o salário do dia 30 que caiu no dia 2 é o de dezembro
  await comPessoa(async ({ ler }) => {
    await comClaude([{ status: 500 }], () => real("recebi 2800", { today: "2027-01-02" }));
    assert.deepEqual((await ler()).incomes.filter((i: any) => !i.auto).map((i: any) => `${i.month} ${i.descricao} ${i.status}`).sort(), ["2026-12 Salário Recebido", "2027-01 Salário Pendente"]);
  }, (d) => { salario(30)(d); d.months.push({ key: "2027-01", guardado: null }); d.incomes.push({ ...d.incomes[0], id: 2, month: "2027-01" }); });
});

test("9. a segunda senha também não sai do app, nem vira gasto; e o valor que vem perto dela continua valor", async () => {
  const { semSegredos, semSenha } = await import("../src/lib/segredos");
  for (const t of ["mercado 50 senha antiga 4821 nova 5932", "mercado 50, senha antiga 4821, a nova é 5932", "mercado 50, troquei a senha 4821 por 5932", "mercado 50, a senha era 4821, agora é 5932", "mercado 50 senha do app 4821 e do banco 5932", "mercado 50, mudei a senha para 5932 de 4821", "mercado 50, mudei de 4821 para 5932 a senha do banco", "mercado 50, troquei 4821 por 5932 na senha", "mercado 50, senha 4821 e 5932", "mercado 50 senha antiga pato4821 nova gato5932"]) {
    assert.doesNotMatch(semSegredos(t), /4821|5932/, t);
    assert.match(semSegredos(t), /mercado 50/, t);
    assert.doesNotMatch(semSenha(t), /4821|5932/, t);
    // com o cérebro: o pedido que sai não leva nenhuma das duas; sem ele: só o mercado entra
    for (const s of [{ acoes: [g(50, "Mercado")] }, { status: 500 }] as Saida[]) await comPessoa(async ({ ler }) => {
      await comClaude([s], async (pedidos) => { await real(t); assert.doesNotMatch(JSON.stringify(pedidos), /4821|5932/, t); });
      assert.deepEqual(gastos(await ler()), ["Mercado 50"], t);
    });
  }
  for (const [t, fica] of [["senha antiga 4821, nova geladeira 900", "900"], ["senha 4821 e 1200 de luz", "1200"], ["senha 4821 e do mercado 1500", "1500"], ["senha 4821 e 150 no mercado", "150"], ["mudei a senha de 4821 para 5932 e 1200 de aluguel", "1200"], ["mudei a senha para 5932 de 4821 e gastei 300", "300"], ["mudei a conta de 300 para 400 e a senha do app", "300 para 400"], ["comprei tv nova 1500 e a senha é 4821", "1500"]]) { assert.match(semSegredos(t), new RegExp(fica), t); assert.match(semSenha(t), new RegExp(fica), t); }
});

test("10. \"recebi 50 da Ana e emprestei pro Bruno\": o ganho entra, e o valor do empréstimo é perguntado", async () => {
  const rec = acao({ tipo: "recebimento", valor: 50, descricao: "Ana" });
  for (const s of [{ status: 500 }, { acoes: [rec], comando: "emprestei 50 para o Bruno" }] as Saida[]) await comPessoa(async ({ ler }) => {
    const r = limpo(await comClaude([s], () => real("recebi 50 da Ana e emprestei pro Bruno")));
    assert.match(r, /Quanto você emprestou para \*Bruno\*/);
    let d = await ler();
    assert.deepEqual(ganhos(d), ["Ana 50 Recebido", "Salário 2800 Recebido"], r);
    assert.deepEqual(d.emprestimos ?? [], []);
    await comClaude([{ status: 500 }], () => real("30"));
    d = await ler();
    assert.deepEqual([d.emprestimos.map((e: any) => [e.pessoa, e.valor]), ganhos(d).length, gastos(d)], [[["Bruno", 30]], 2, []]);
  });
  // com o valor dito, é ele; e o que é uma coisa só entra uma vez
  await uma("recebi 50 da Ana e emprestei os 50 pro Bruno", { acoes: [rec], comando: "emprestei 50 para o Bruno" }, (d) => { assert.equal(ganhos(d).length, 2); assert.equal(d.emprestimos[0].valor, 50); });
  // os dois valores e os dois nomes foram ditos: sem o cérebro, os dois entram também
  for (const t of ["recebi 50 da Ana e emprestei 30 pro Bruno", "emprestei 30 pro Bruno e recebi 50 da Ana", "recebi 50 da Ana, emprestei pro Bruno 30", "recebi 50 da Ana e emprestei uns 30 pro Bruno"]) await uma(t, null, (d, r) => {
    assert.deepEqual([ganhos(d), d.emprestimos?.map((e: any) => [e.pessoa, e.valor]), gastos(d)], [["Ana 50 Recebido", "Salário 2800 Recebido"], [["Bruno", 30]], []], `${t}: ${r}`);
  });
  await uma("recebi 50 da Ana, emprestei 30 pro Bruno e gastei 20 no uber", null, (d) => assert.deepEqual([ganhos(d).length, d.emprestimos?.length, gastos(d)], [2, 1, ["Uber 20"]]));
  await uma("emprestei 50 pro Bruno e gastei 20 no uber", null, (d) => { assert.deepEqual(d.emprestimos.map((e: any) => [e.pessoa, e.valor]), [["Bruno", 50]]); assert.deepEqual(gastos(d), ["Uber 20"]); });
  await uma("recebi 50 do Bruno, que me devia", { acoes: [acao({ tipo: "recebimento", valor: 50, descricao: "Bruno" })], comando: "o Bruno me devolveu 50" }, (d) => { assert.equal(ganhos(d).length, 1); assert.equal(d.emprestimos[0].devolvido, 50); }, deve);
  await uma("o Bruno me devolveu 50, já foi embora no mercado", { acoes: [g(50, "Mercado")], comando: "o Bruno me devolveu 50" }, (d) => { assert.deepEqual(gastos(d), ["Mercado 50"]); assert.equal(d.emprestimos[0].devolvido, 50); }, deve);
});

test("11. o \"recebi\" que é parte do pedido não vira ganho", async () => {
  for (const t of ["transfere 100 pra quem recebi 100 ontem", "faz um pix de 100 pra pessoa de quem eu recebi 100"]) await uma(t, null, (d, r) => { assert.deepEqual(ganhos(d), ["Salário 2800 Recebido"], t); assert.match(r, /não faço/); });
});
