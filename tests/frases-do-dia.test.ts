// As falhas que o Testador achou em 26/12, uma por uma, com o Claude de mentira fora do ar: o app lê sozinho, pergunta ou
// não anota, e nunca anota errado. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "frases-"));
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
  const u = await criarUsuario(`Pessoa ${++n}`, `frases${n}`, `senha-frases-${n}-123`);
  assert.ok(u.usuario, u.erro);
  return comUsuario(u.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = ["2026-10", "2026-11", "2026-12"].map((month, i) => ({ id: i + 1, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }));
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

test("número que não é dinheiro não vira gasto; o que é dinheiro continua valendo", async () => {
  const { r, gastos } = await conversa(["minha nota foi 8,5", "meu voo é 1530", "minha glicose deu 110", "o ônibus é o 302", "tirou 9,5 na prova", "fiz 7,2 na prova", "peguei o ônibus 174", "corri 5 km hoje", "perdi 3 quilos"]);
  for (const x of r) assert.match(x, /não é dinheiro/);
  assert.deepEqual(gastos, []);
  const b = await conversa(["a nota do mercado foi 85", "ônibus 4,50", "exame de glicose 45"]);
  assert.deepEqual(b.gastos.map((g) => g[1]), [85, 4.5, 45]);
});

test("o acerto logo depois do gasto refaz a anotação, uma vez só", async () => {
  const a = await conversa(["gastei 200 no tenis", "foi no cartão", "em 3x"]);
  assert.deepEqual(a.gastos.map((g) => g.slice(1, 4)), [[200, true, 3]]);
  const b = await conversa(["gastei 200 no tenis", "foi no cartão", "em 3x", "não, foi à vista", "foi no pix"]);
  assert.deepEqual(b.gastos.map((g) => g.slice(1)), [[200, false, null, "pix"]]);
  const c = await conversa(["mercado 300", "na verdade foi 280", "em 3x"]);
  assert.deepEqual(c.gastos.map((g) => g.slice(1, 4)), [[280, true, 3]]);
  const d = await conversa(["gastei 50", "no mercado"]);
  assert.deepEqual(d.gastos.map((g) => g.slice(0, 2)), [["Mercado", 50]]);
  const e = await conversa(["mercado 300", "apaga isso"]);
  assert.deepEqual(e.gastos, []);
  const f = await conversa(["comprei um sofá", "2000", "em 5x no cartão"]);
  assert.deepEqual(f.gastos.map((g) => g.slice(0, 4)), [["Sofá", 2000, true, 5]]);
});

test("sem gasto por perto, o acerto não mexe em nada", async () => {
  const { gastos } = await conversa(["foi no pix", "em 3x", "no mercado"]);
  assert.deepEqual(gastos, []);
});

test("\"luz 210\" com a luz em aberto: pergunta, e o sim paga a conta", async () => {
  const { r, d } = await conversa(["luz 210", "sim"]);
  assert.match(r[0], /são o pagamento dela/);
  assert.match(r[1], /Paga: \*Luz\* · R\$ 210,00/);
  assert.equal(d.bills.length, 0);
});

test("dinheiro que já tinha, vendas e gasto sem valor: não mexem no mês", async () => {
  const { r, d } = await conversa(["tenho 900 guardado na poupança", "vendi 8 mil esse mês", "gastei um dinheirão hoje", "uns 400"]);
  assert.match(r[0], /já tem \*R\$ 900,00\* guardados/);
  assert.match(r[1], /total que você vendeu, ou o que entrou/);
  assert.match(r[2], /Quanto foi/);
  assert.match(r[3], /saíram do seu bolso ou entraram/);
  assert.equal(d.bills.length, 0);
  assert.equal(d.incomes.length, 3);
  assert.ok(d.sobre.some((x: string) => /900,00/.test(x)));
});

test("fato e pergunta juntos: o que já foi gasto não é a compra", async () => {
  const { r, d } = await conversa(["já gastei 500 esse mês, posso gastar mais?"]);
  assert.match(r[0], /Livre no mês/);
  assert.equal(d.bills.length, 0);
  const b = await conversa(["gastei 1200 no cartão, como faço pra pagar?"]);
  assert.deepEqual(b.gastos.map((g) => g.slice(0, 3)), [["Gasto", 1200, true]]);
  assert.match(b.r[0], /no app do seu banco/);
});

test("contas, ganhos e 13º ditos de um jeito diferente", async () => {
  const a = await conversa(["pago 250 de escola dia 20"]);
  assert.deepEqual(a.d.recurring.filter((x: any) => x.conta === "Escola").map((x: any) => [x.valor, x.dia]), [[250, 20]]);
  const b = await conversa(["veio 1.150 de comissão e 380 do combustivel"]);
  assert.equal(b.d.bills.length, 0);
  assert.deepEqual(b.d.incomes.slice(3).map((i: any) => [i.descricao, i.ganhoManual ?? i.valorRecebido]), [["Comissão", 1150], ["Reembolso de combustível", 380]]);
  const c = await conversa(["recebi a segunda parcela do 13, 1.250", "recebo o 13º dia 20, 900"]);
  assert.deepEqual(c.d.incomes.slice(3).map((i: any) => i.ganhoManual ?? i.valorRecebido), [1250, 900]);
  const p = await conversa(["recebo PLR em março e setembro, uns 2 mil"]);
  assert.deepEqual(p.d.fontes.find((f: any) => /particip/i.test(f.nome)).meses, [3, 9]);
  const g = await conversa(["meu benefício mudou pro dia 10"]);
  assert.match(g.r[0], /benefício\* no dia 10\. Quanto cai/);
});

test("a compra em várias mensagens: preço, vezes, o que já tem e a loja", async () => {
  const a = await conversa(["posso comprar uma bicicleta?", "novecentos reais", "tenho 300 guardado", "comprei"]);
  assert.match(a.r[0], /Quanto custa a bicicleta/);
  assert.match(a.r[2], /faltam R\$ 600,00 dos R\$ 900,00/);
  assert.deepEqual(a.gastos.map((g) => g.slice(0, 2)), [["Bicicleta", 900]]);
  const b = await conversa(["essa tv é 2.300 à vista ou 10x de 270, qual vale mais?", "parcelei em 10x"]);
  assert.deepEqual(b.gastos.map((g) => g.slice(1, 4)), [[2700, true, 10]]);
  const c = await conversa(["quero comprar um carro de 45 mil", "dou 10 mil de entrada"]);
  assert.match(c.r[1], /faltam R\$ 35\.000,00 dos R\$ 45\.000,00/);
  const d = await conversa(["posso comprar uma geladeira? a minha queimou"]);
  assert.match(d.r[0], /Quanto custa a geladeira\?/);
});

test("nomes: a coisa, e não a história", async () => {
  const { nomeDaCompra } = await import("../src/lib/frasesDoDia");
  assert.equal(nomeDaCompra("Gastei muito", "gastei muito, posso comprar um tênis de 250?"), "Tênis");
  const { parseMessage } = await import("../src/lib/parser");
  const it = parseMessage("o carro quebrou de novo, vou ter que gastar uns 800", HOJE)[0] as any;
  assert.deepEqual([it.kind, it.descricao, it.valor], ["gastoPrevisto", "Conserto do carro", 800]);
});

test("\"esquece tudo\" apaga também o que ele ia perguntar, e dá para desfazer", async () => {
  const { r, d } = await conversa(["o que você sabe de mim?", "esquece tudo que você sabe de mim", "desfazer"], (x) => { x.retornos = [{ id: "r", data: "2026-12-14", pergunta: "Conseguiu falar com o banco?", em: "2026-12-11" }]; });
  assert.match(r[0], /14\/12: Conseguiu falar com o banco\?/);
  assert.match(r[1], /o que eu ia te perguntar/);
  assert.equal(d.retornos.length, 1);
  const e = await conversa(["esquece tudo que você sabe de mim"], (x) => { x.retornos = [{ id: "r", data: "2026-12-14", pergunta: "Conseguiu?", em: "2026-12-11" }]; });
  assert.equal(e.d.retornos, undefined);
  assert.deepEqual([e.d.fontes, e.d.sobre], [[], []]);
});

test("o salário já caiu: a mudança vale do mês que vem, e o que não existe não é apagado", async () => {
  const a = await conversa(["não recebo mais o bônus"]);
  assert.match(a.r[0], /Não achei \*bônus\*/);
  const b = await conversa(["não recebo mais o reembolso"]);
  assert.deepEqual(b.d.fontes.map((f: any) => f.nome), ["Comissão"]);
  const c = await conversa(["o reembolso agora é 500"]);
  assert.equal(c.d.fontes.find((f: any) => /reembolso/i.test(f.nome)).de, 500);
});

test("a resposta do Claude só sai se o livre e o guardado estiverem no lugar certo", async () => {
  const { respostaSegura } = await import("../src/lib/quadro");
  const quadro = "Livre até o fim de dezembro: R$ 800,00 para 20 dias (R$ 40,00 por dia).\nVai entrar: 5/1 Salário R$ 2.800,00.\nVai sair: 20/12 Luz R$ 180,00.\nGuardado: R$ 1.500,00.\nDepois das contas, deve sobrar: janeiro R$ 620,00.";
  const v = (r: string, mensagem = "e aí?") => respostaSegura(r, { quadro, mensagem, hoje: HOJE });
  for (const x of ["Seu livre é de R$ 2.800,00.", "Você tem R$ 180,00 guardados.", "Você tem R$ 2.800,00 livres."]) assert.equal(v(x), null, x);
  for (const x of ["Seu livre é de R$ 800,00.", "Você tem R$ 1.500,00 guardados.", "Em janeiro, o livre é de R$ 620,00.", "São R$ 40,00 livres por dia."]) assert.equal(v(x), x);
  assert.ok(v("Seu livre fica em R$ 500,00.", "e se eu gastar 300?"));
});

test("perguntar como paga não é pagar; reclamar que gastou mostra os números; o dia que mudou fica guardado", async () => {
  const { r, d } = await conversa(["como eu pago a fatura?", "gastei demais esse mes né", "a comissão passou pro dia 25", "tem o 13º ainda"]);
  assert.match(r[0], /no app do seu banco/);
  assert.match(r[1], /Gastos de dezembro|Total/);
  assert.deepEqual(d.fontes.find((f: any) => f.nome === "Comissão").dias, [25]);
  assert.match(r[3], /Quanto é o 13º/);
  assert.equal(d.incomes.length, 3);
  assert.equal(d.bills.length, 0);
});
