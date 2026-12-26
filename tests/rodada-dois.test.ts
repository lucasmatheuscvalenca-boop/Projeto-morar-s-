// A segunda rodada do Testador (26/12), falha por falha, com o Claude de mentira fora do ar: renda contada do jeito da pessoa,
// número que não é dinheiro, frase que continua a de antes e compra com juros. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rodada2-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "DADOS_INICIAIS"]) delete process.env[k];
globalThis.fetch = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;

const HOJE = "2026-12-12";
let n = 0;
/** Uma conversa inteira com alguém de comissão: devolve as respostas e o que ficou guardado. */
async function conversa(frases: string[], extra?: (d: any) => void): Promise<{ r: string[]; d: any; gastos: any[] }> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = await criarUsuario(`Pessoa ${++n}`, `rodada${n}`, `senha-rodada-${n}-123`);
  assert.ok(u.usuario, u.erro);
  return comUsuario(u.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = ["2026-10", "2026-11", "2026-12"].map((month, i) => ({ id: i + 1001, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }));
      d.recurring = [{ id: 11, conta: "Luz", valor: 180, dia: 20, ativo: true, inicio: "2026-10", fim: null, parcelas: null, categoria: "Casa", obs: null }];
      d.fontes = [
        { id: "a", nome: "Comissão", dias: [20], de: 900, ate: 1300, em: "2026-10-01" },
        { id: "b", nome: "Reembolso de combustível", dias: [10], de: 300, ate: 450, em: "2026-10-01" },
      ];
      d.recurringPaid = ["2026-10", "2026-11"].map((month) => ({ recurringId: 11, month, pago: true }));
      d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
      d.nextId = 50;
      extra?.(d);
    });
    const r: string[] = [];
    let k = 0;
    for (const f of frases) r.push(String((await runText(f, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(Date.now() + ++k * 1000) })).reply).replace(/\u00a0/g, " "));
    const d = await readDoc();
    return { r, d, gastos: (d as any).bills.map((b: any) => [b.conta, b.valor, b.noCartao, b.parcelas ?? null, b.forma ?? null]) };
  });
}

const salarios = (d: any, month: string) => d.incomes.filter((i: any) => i.month === month && i.tipo === "Fixo").map((i: any) => [i.descricao, i.ganhoManual, i.dia]).sort((a: any, b: any) => a[2] - b[2]);

test("salário em dois dias continua sendo dois", async () => {
  for (const f of ["recebo 1200 dia 5 e 1200 dia 20", "recebo quinzenal, 1.200 dia 5 e 1.200 dia 20"]) {
    const { d } = await conversa([f]);
    assert.deepEqual(salarios(d, "2027-01"), [["Salário", 1200, 5], ["Salário (dia 20)", 1200, 20]], f);
    assert.deepEqual(salarios(d, "2026-12"), [["Salário", 2800, 5]], "o que já caiu fica como está");
  }
});

test("contar de novo o mesmo salário não vira um segundo", async () => {
  const { d } = await conversa(["recebo uns 2.800 dia 5"]);
  assert.equal(d.incomes.filter((i: any) => i.month === "2026-12").length, 1);
  assert.equal((d.fontes ?? []).filter((f: any) => /sal[aá]rio|pagamento/i.test(f.nome)).length, 0);
});

test("aumento: soma a diferença, e só do mês que vem em diante", async () => {
  for (const [f, v] of [["meu salário aumentou 200 reais", 3000], ["ganhei um aumento de 300", 3100], ["meu salário caiu 200", 2600], ["meu salário subiu 10%", 3080]] as const) {
    const { r, d } = await conversa([f]);
    assert.deepEqual([salarios(d, "2026-12")[0][1], salarios(d, "2027-01")[0][1]], [2800, v], f);
    assert.doesNotMatch(r[0], /já passou/, "o deste mês já caiu: não manda anotar de novo");
  }
});

test("lista de ganhos sem verbo: guarda todos, e o que ficou de fora é dito", async () => {
  const { r, d } = await conversa(["comissão dia 25, reembolso do combustível dia 12, salário 3200 dia 5"], (x) => { x.fontes = []; });
  assert.deepEqual(d.fontes.map((f: any) => [f.nome, f.dias]), [["Comissão", [25]], ["Reembolso de combustível", [12]]]);
  assert.match(r[0], /Salário\*: dia 5, R\$ 3\.200,00/);
  const { d: contas } = await conversa(["luz dia 20, internet dia 15, aluguel 1300 dia 10"]);
  assert.equal(contas.bills.length, 0, "uma lista de contas não vira um gasto só");
});

test("quanto ela faz vezes quanto vale: diarista", async () => {
  const { d } = await conversa(["sou diarista, faço 3 casas por semana a 180 cada"], (x) => { x.fontes = []; });
  assert.deepEqual(d.fontes.map((f: any) => [f.nome, f.de]), [["Faxinas", 2160]]);
});

test("hora, número do sapato, sala e nota não viram gasto", async () => {
  const { r, gastos, d } = await conversa(["a reunião é às 15", "meu sapato é 38", "a nota dele foi 9", "o prazo é 15", "acordei as 7", "o filme é às 21h15", "são 3 amigos vindo jantar", "assisti 4 episódios ontem", "caiu minha internet", "quase gastei 200 num sapato mas desisti", "paguei o aluguel atrasado com 50 de multa", "recebi uma multa de 130"]);
  assert.deepEqual(gastos, []);
  assert.equal(d.incomes.filter((i: any) => i.tipo !== "Fixo").length, 0);
  assert.match(r[0], /me lembra da reunião hoje às 15h/);
  assert.doesNotMatch(r[4], /me lembra/);
  assert.match(r[5], /21h15/);
});

test("a conta com o mesmo nome em aberto: pergunta antes de contar duas vezes", async () => {
  const { r, gastos } = await conversa(["a luz foi 210"]);
  assert.match(r[0], /são o pagamento dela/);
  assert.deepEqual(gastos, []);
});

test("frase que continua a de antes", async () => {
  const uber = await conversa(["uber 25", "outro de 18"]);
  assert.deepEqual(uber.gastos.map((g) => g.slice(0, 2)), [["Uber", 25], ["Uber", 18]]);
  const ontem = await conversa(["mercado 80", "aliás foi ontem"]);
  assert.equal(ontem.d.bills[0].dia, 11);
  const emprestei = await conversa(["emprestei 200 pro Beto", "ele me devolveu 50"]);
  assert.match(emprestei.r[1], /Beto\* devolveu R\$ 50,00.*150,00/s);
  const luz = await conversa(["a luz aumentou 20"]);
  assert.equal(luz.d.recurring[0].valor, 200);
});

test("3 mil e quinhentos, do áudio, é 3.500", async () => {
  const { gastos } = await conversa(["gastei 3 mil e quinhentos no dentista em 5x"]);
  assert.deepEqual(gastos.map((g) => [g[1], g[3]]), [[3500, 5]]);
});

test("a pergunta de compra usa o que a pessoa tem, os juros e a escolha de esperar", async () => {
  const tem = await conversa(["tenho 3 mil guardado posso comprar um celular de 2 mil?"]);
  assert.match(tem.r[0], /Fica guardado: \*R\$ 1\.000,00\*/);
  assert.equal(tem.gastos.length, 0);
  const juros = await conversa(["posso comprar um sofá de 4.000 em 6x com juros de 4% ao mês?"]);
  assert.match(juros.r[0], /763,05/);
  const espera = await conversa(["posso comprar um celular de 1200 à vista ou melhor esperar?"]);
  assert.match(espera.r[0], /[Àà] vista|Espere/);
  const ajuda = await conversa(["posso guardar 200?", "quero dar entrada num ap ano que vem, por onde começo?"]);
  assert.equal((await ajuda.d).months.find((m: any) => m.key === "2026-12").guardado, null, "pergunta não anota");
  assert.doesNotMatch(ajuda.r[1], /Sou o seu banqueiro/);
});
