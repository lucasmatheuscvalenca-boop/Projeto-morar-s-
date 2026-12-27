// A terceira rodada do Testador (26/12), falha por falha, com o Claude de mentira fora do ar: histórias que não são gasto,
// correção de ontem, parcelado da loja, troca de plano e o que a pessoa pede para esquecer. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rodada3-"));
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
  const u = await criarUsuario(`Gente ${++n}`, `terceira${n}`, `senha-rodada-${n}-123`);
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

const ganhos = (d: any, month: string) => d.incomes.filter((i: any) => i.month === month && !i.auto).map((i: any) => [i.descricao, i.ganhoManual]).sort();

test("salário com desconto: só o deste mês muda, e o desfazer volta", async () => {
  const { r, d } = await conversa(["esse mes meu salario veio com desconto, caiu 2.430"]);
  assert.match(r[0], /R\$ 2\.430,00.*era R\$ 2\.800,00/);
  assert.match(r[0], /salário agora é 2\.430/);
  assert.deepEqual(ganhos(d, "2026-12"), [["Salário", 2430]]);
  assert.deepEqual(ganhos(d, "2027-01"), [["Salário", 2800]]);
  const v = await conversa(["esse mes meu salario veio com desconto, caiu 2.430", "desfazer"]);
  assert.deepEqual(ganhos(v.d, "2026-12"), [["Salário", 2800]]);
});

test("emprego novo: pergunta, e os dois botões fazem o que dizem", async () => {
  const p = await conversa(["comecei num emprego novo, 2.900 dia 5"]);
  assert.match(p.r[0], /no lugar dele ou além dele\?/);
  assert.deepEqual(ganhos(p.d, "2026-12"), [["Salário", 2800]]);
  const no = await conversa(["no lugar do salário, comecei num emprego novo, 2.900 dia 5"]);
  assert.deepEqual(ganhos(no.d, "2027-01"), [["Salário", 2900]]);
  assert.deepEqual(ganhos(no.d, "2026-12"), [["Salário", 2800]], "o que já caiu fica");
  const mais = await conversa(["além do salário, comecei num emprego novo, 2.900 dia 5"]);
  assert.deepEqual(ganhos(mais.d, "2027-01"), [["Salário", 2800], ["Segundo emprego", 2900]]);
});

test("empréstimo não vira compra nem ganho", async () => {
  for (const f of ["posso pegar um empréstimo de 2 mil?", "posso usar 500 do cheque especial?", "vale a pena um empréstimo de 3.000 em 12x de 320?"]) {
    const { r, d, gastos } = await conversa([f]);
    assert.doesNotMatch(r[0], /Cabe|Anotado|Novo ganho/, f);
    assert.match(r[0], /volta|juros/i, f);
    assert.equal(gastos.length, 0, f);
    assert.deepEqual(ganhos(d, "2026-12"), [["Salário", 2800]], f);
  }
  const { r } = await conversa(["vale a pena um empréstimo de 3.000 em 12x de 320?"]);
  assert.match(r[0], /R\$ 3\.840,00.*R\$ 840,00 a mais/);
});

test("o gasto de outra pessoa pergunta antes, e a resposta vale", async () => {
  const { r, gastos } = await conversa(["minha irmã gastou 400 no salão", "foi sua irmã quem pagou"]);
  assert.match(r[0], /saíram do seu bolso ou foi sua irmã quem pagou\?/);
  assert.match(r[1], /não anotei nada/);
  assert.equal(gastos.length, 0);
  const meu = await conversa(["minha irmã gastou 400 no salão", "gastei 400 no salão"]);
  assert.deepEqual(meu.gastos.map((g) => g.slice(0, 2)), [["Salão", 400]]);
});

test("corrigir no dia seguinte acerta o gasto de ontem, sem criar outro", async () => {
  const { gastos } = await conversa(["ontem gastei 80 no mercado", "não, o mercado foi 88"]);
  assert.deepEqual(gastos.map((g) => g.slice(0, 2)), [["Mercado", 88]]);
});

test("parcelado da loja: usa a parcela dita e avisa quanto sai a mais", async () => {
  const { r } = await conversa(["sofá de 1.500 em 10x de 180, cabe?"]);
  assert.match(r[0], /10x de R\$ 180,00 dá R\$ 1\.800,00/);
  assert.match(r[0], /o sofá cabe|sofá/);
  assert.doesNotMatch(r[0], /\bde de\b/);
  const sem = await conversa(["relogio de 499 em 3 vezes sem juros pesa muito?"]);
  // livre de 1.780 menos o preço inteiro, e não 3 vezes a parcela arredondada
  assert.match(sem.r[0], /Depois da compra: \*R\$ 1\.281,00\*/);
  assert.doesNotMatch(sem.r[0], /desconto para pagar/);
});

test("trocar de plano conta só a diferença", async () => {
  const comNet = (d: any) => d.recurring.push({ id: 12, conta: "Internet", valor: 100, dia: 15, ativo: true, inicio: "2026-10", fim: null, parcelas: null, categoria: "Casa", obs: null });
  const mais = await conversa(["dá pra bancar um plano de internet de 160 no lugar do meu?"], comNet);
  assert.match(mais.r[0], /R\$ 60,00 a mais/);
  const menos = await conversa(["posso trocar meu plano de internet por um de 60?"], comNet);
  assert.match(menos.r[0], /R\$ 40,00 a menos/);
});

test("duas coisas na mesma frase: nenhuma some", async () => {
  const { r, d } = await conversa(["recebi 1.150 de comissão e paguei a luz"]);
  assert.match(r[0], /R\$ 1\.150,00/);
  assert.ok(d.incomes.some((i: any) => i.month === "2026-12" && i.ganhoManual === 1150));
  assert.ok(d.recurringPaid.some((p: any) => p.recurringId === 11 && p.month === "2026-12" && p.pago));
});

test("esquecer o que não existe, apagar os gastos do dia e privacidade", async () => {
  const { r } = await conversa(["apaga o que vc sabe sobre a participação", "apaga os gastos de hoje", "gastei 30 no uber", "apaga os gastos de hoje", "vc mostra meus gasto pra alguem?"]);
  assert.match(r[0], /Não tenho nada guardado/);
  assert.equal(r[1], "Hoje não tem nada anotado.");
  assert.equal(r[3], "Você anotou uma coisa hoje: uber. Apago?");
  assert.match(r[4], /Outra pessoa não vê/);
  assert.doesNotMatch(r[4], /Claude|Anthropic|administrador/i);
});

test("quem está sofrendo recebe o telefone do CVV na hora", async () => {
  for (const f of ["to sem vontade de viver", "não aguento mais viver"]) assert.match((await conversa([f])).r[0], /188/, f);
});

test("número que não é dinheiro não vira gasto", async () => {
  for (const f of ["tô com 38 de febre", "voo dia 28 as 6", "meu ônibus é o 472"]) assert.equal((await conversa([f])).gastos.length, 0, f);
});

test("conta de casa com dia, de quem ainda não a tem: todo mês ou uma vez?", async () => {
  const { r, gastos } = await conversa(["aluguel 650 dia 10"]);
  assert.match(r[0], /conta de todo mês/);
  assert.equal(gastos.length, 0);
  // logo depois de o app pedir as contas de todo mês, com esse mesmo exemplo, é a resposta: não pergunta de novo
  const pediu = await conversa(["aluguel 650 dia 10"], (d) => d.conversa.push({ de: "banqueiro", em: new Date().toISOString(), texto: "Então me conte o que entra e o que sai todo mês, do seu jeito:\n\n*salário 3000 dia 5*\n*aluguel 900 dia 8*" }));
  assert.ok(pediu.d.recurring.some((x: any) => x.conta === "Aluguel" && x.valor === 650 && x.dia === 10), pediu.r[0]);
  const sim = await conversa(["aluguel 650 todo dia 10"]);
  assert.ok(sim.d.recurring.some((x: any) => x.conta === "Aluguel" && x.valor === 650 && x.dia === 10));
});
