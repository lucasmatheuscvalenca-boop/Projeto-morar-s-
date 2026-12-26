// A quarta rodada do Testador (26/12), falha por falha, com o Claude de mentira fora do ar: medo não fecha o mês, conta
// contada do jeito da pessoa, reserva, empréstimo, dinheiro que voltou, vírgula falada e troca de plano. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rodada4-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "DADOS_INICIAIS"]) delete process.env[k];
globalThis.fetch = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;

const HOJE = "2026-12-12";
let n = 0;
async function conversa(frases: string[], extra?: (d: any) => void): Promise<{ r: string[]; d: any; gastos: any[] }> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = await criarUsuario(`Gente ${++n}`, `quarta${n}`, `senha-rodada-${n}-123`);
  assert.ok(u.usuario, u.erro);
  return comUsuario(u.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = ["2026-10", "2026-11", "2026-12"].map((month, i) => ({ id: i + 1001, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }));
      d.recurring = [["Internet", 100, 15], ["Academia", 90, 18], ["Luz", 180, 20]].map(([conta, valor, dia], i) => ({ id: 11 + i, conta, valor, dia, ativo: true, inicio: "2026-10", fim: null, parcelas: null, categoria: "Casa", obs: null }));
      d.recurringPaid = ["2026-10", "2026-11"].flatMap((month) => [11, 12, 13].map((recurringId) => ({ recurringId, month, pago: true })));
      d.nextId = 50;
      extra?.(d);
    });
    const r: string[] = [];
    let k = 0;
    for (const f of frases) r.push(String((await runText(f, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(Date.now() + ++k * 1000) })).reply).replace(/\u00a0/g, " "));
    const d = await readDoc();
    return { r, d, gastos: (d as any).bills.map((b: any) => [b.conta, b.valor]) };
  });
}

test("medo, dúvida e vontade nunca fecham o mês; a ordem fecha", async () => {
  for (const f of ["tô com medo de não conseguir fechar o mês", "tá difícil fechar o mês", "não consegui fechar o mês no azul", "quero fechar o mês no azul", "será que fecho o mês?"]) {
    const { r, gastos } = await conversa([f]);
    assert.deepEqual(gastos, [], f);
    assert.doesNotMatch(r[0], /Fechei/, f);
  }
  const { r, gastos } = await conversa(["fecha o mês"]);
  assert.match(r[0], /Fechei dezembro/);
  assert.equal(gastos.length, 1);
});

test("quem lê também não fecha o mês por engano", async () => {
  const { naoEFechar } = await import("../src/lib/parser");
  const { fold } = await import("../src/lib/text");
  for (const f of ["tô com medo de não fechar o mês", "será que dá pra fechar o mês?", "acho que não consigo fechar o mês"]) assert.ok(naoEFechar(fold(f)), f);
  for (const f of ["fecha o mês", "gastei todo o dinheiro de novembro, fiquei zerado"]) assert.ok(!naoEFechar(fold(f)), f);
});

test("a conta contada do jeito da pessoa muda a conta fixa, e não vira gasto", async () => {
  const { d, gastos } = await conversa(["minha internet é 99 dia 20", "minha academia custa 80 todo dia 12"]);
  assert.deepEqual(gastos, []);
  assert.deepEqual(d.recurring.filter((x: any) => !x.fim).map((x: any) => [x.conta, x.valor, x.dia]).sort(), [["Academia", 80, 12], ["Internet", 99, 20], ["Luz", 180, 20]]);
});

test("mexer na reserva: responde com o que a pessoa tem guardado, sem tratar como compra", async () => {
  const { r, gastos } = await conversa(["posso pegar 200 da reserva?", "tenho 800 guardado", "posso pegar 200 da reserva?", "posso pegar 1000 da reserva?", "quanto tenho de reserva?"]);
  assert.match(r[0], /nada guardado/);
  assert.match(r[2], /R\$ 800,00.*R\$ 600,00/);
  assert.match(r[3], /mais do que isso/);
  assert.match(r[4], /R\$ 800,00/);
  assert.deepEqual(gastos, []);
});

test("empréstimo sem valor: pergunta quanto, entende o número sozinho e esquece a compra de antes", async () => {
  const { r, d, gastos } = await conversa(["posso comprar uma tv de 1.500?", "posso pegar um empréstimo?", "2000"]);
  assert.match(r[1], /De quanto seria/);
  assert.match(r[2], /[Ee]mpréstimo/);
  assert.equal(d.ultimaCompra ?? null, null);
  assert.deepEqual(gastos, []);
});

test("a compra de antes continua com o valor da parcela", async () => {
  const { r } = await conversa(["posso comprar uma tv de 1.500?", "e em 10x de 170?"]);
  assert.match(r[1], /10x de R\$ 170,00 dá R\$ 1\.700,00/);
});

test("corrigir o gasto de ontem muda o mesmo gasto", async () => {
  const { gastos } = await conversa(["gastei 60 na farmacia ontem", "a farmacia foi 66"]);
  assert.deepEqual(gastos, [["Farmacia", 66]]);
});

test("trocar um serviço conta só a diferença; uma compra no lugar de outra coisa é compra", async () => {
  const { r } = await conversa(["posso contratar uma internet de 80 no lugar da minha?"]);
  assert.match(r[0], /R\$ 20,00 a menos/);
  const { r: b } = await conversa(["posso comprar uma bicicleta de 500 em vez da academia?"]);
  assert.match(b[0], /depois da bicicleta\./);
  assert.doesNotMatch(b[0], /a menos|a mais\* por mês|bicicleta academia/);
});

test("saí, cheguei e voltei com um número pequeno: pergunta se é hora, e não anota", async () => {
  for (const f of ["saí do hospital 2", "cheguei no trabalho 8"]) {
    const { r, gastos } = await conversa([f]);
    assert.deepEqual(gastos, [], f);
    assert.match(r[0], /hora ou um valor/, f);
  }
});

test("o que voltou não é ganho, e o preço falado vira centavos", async () => {
  const { d } = await conversa(["recebi 45 de devolução da loja"]);
  assert.equal(d.incomes.filter((i: any) => i.tipo === "Fixo").length, 3);
  const { gastos } = await conversa(["gastei dois e cinquenta no pão"]);
  assert.equal(gastos[0]?.[1], 2.5);
});

test("o que o app sabe fica guardado e sai quando a pessoa pede", async () => {
  const { guardadoContado } = await import("../src/lib/sobreMim");
  assert.equal(guardadoContado({ sobre: ["trabalha com vendas", "tem R$ 1.250,50 guardados (poupança)"] }), 1250.5);
  assert.equal(guardadoContado({ sobre: ["tem dois filhos"] }), 0);
  const { d } = await conversa(["esquece que eu trabalho com vendas"], (x) => { x.sobre = ["trabalha com vendas"]; });
  assert.deepEqual(d.sobre ?? [], []);
});

test("o guardado contado soma o que ela guarda depois, desconta o que tira e não conta duas vezes", async () => {
  const { r } = await conversa(["tenho 800 guardado", "guardei 200", "quanto tenho de reserva?", "tirei 300 da reserva", "quanto tenho de reserva?", "desfazer", "quanto tenho de reserva?"]);
  assert.match(r[2], /Guardado: \*R\$ 1\.000,00/);
  assert.match(r[3], /R\$ 300,00.*Restam R\$ 700,00/);
  assert.match(r[4], /Guardado: \*R\$ 700,00/);
  assert.match(r[6], /Guardado: \*R\$ 1\.000,00/);
  const { r: b } = await conversa(["tenho 800 guardado", "guardei 800", "quanto tenho de reserva?"]);
  assert.match(b[2], /Guardado: \*R\$ 800,00/);
  const { r: c } = await conversa(["tenho 800 guardado", "tirei 300 da reserva", "quanto tenho de reserva?"]);
  assert.match(c[2], /Guardado: \*R\$ 500,00/);
});
