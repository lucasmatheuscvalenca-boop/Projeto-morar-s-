// O que o ensaio com o cérebro achou no app (26/12): a pergunta que virava gasto sem ninguém ler, o "foi no pix" que tirava
// o gasto do grupo dela, a frase de robô no lugar da conversa e o grupo novo que nascia vazio. Falhavam em e666eda, menos 1b, 2c, 3e e 4d, que protegem o que já estava certo.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cerebro-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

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
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const g = (valor: number, descricao: string, categoria: string) => acao({ valor, descricao, categoria });
const gastos = (d: any) => d.bills.map((b: any) => `${b.conta} ${b.valor}`).sort();
const real = async (t: string, o: any = {}) => (await import("../src/lib/commands")).runText(t, { source: "whatsapp", ...o });
/** uma mensagem, com o cérebro respondendo `s`; diz quantas vezes ele foi chamado */
const diz = (t: string, s: Saida = { resposta: "Entendi." }) => comClaude([s], async (ped) => ({ r: await real(t), lidas: ped.length }));
const semCerebro = { status: 500 };
const bill = (id: number, conta: string, valor: number, mais: any = {}) => ({ id, month: hoje().slice(0, 7), conta, tipo: "Variável", dia: Number(hoje().slice(8)), valor, pago: true, noCartao: false, obs: null, comprovante: null, recurringId: null, origem: "app", parcelas: null, createdAt: new Date(Date.now() - 86400_000).toISOString(), ...mais });
const luz = (d: any) => { d.recurring = [{ id: 1, conta: "Luz", valor: 210, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 20, fim: null, categoria: null }]; };
console.error = () => {}; console.warn = () => {};

// ───────── 1. a anotação seca é fechada por dentro ─────────
test("1a. uma palavra que o app não conhece: quem lê é o cérebro", async () => {
  for (const t of ["pd compra um tenis de 300", "pd comprar tenis 300", "pode compra um tenis de 300", "da p compra um tenis de 300", "rola compra um tenis de 300", "mae pd compra um tenis de 300", "nada de mercado 50", "desconto no mercado 10", "fiz uber 80", "padaria fechada 14", "mercado uns 50", "o mercado vem 50", "cancela o uber 25", "paguei a luz da vizinha"])
    await comPessoa(async ({ ler }) => {
      assert.equal((await diz(t)).lidas, 1, t);
      assert.deepEqual(gastos(await ler()), [], t);
    }, luz);
});
test("1b. a anotação seca de verdade continua no app, sem custo", async () => {
  for (const [t, nome] of [["uber 25", "Uber 25"], ["50 no mercado", "Mercado 50"], ["gastei 50 reais no mercado", "Mercado 50"], ["gastei 20 com lanche", "Lanche 20"], ["bom dia, padaria 14", "Padaria 14"], ["um lanche 15", "Lanche 15"], ["lanche da escola 15", "Lanche da escola 15"], ["uber pra casa 25", "Uber pra casa 25"], ["almoço de hoje 32", "Almoço 32"], ["uber eats 45", "Uber eats 45"], ["corte de cabelo 45", "Corte de cabelo 45"], ["fralda 40", "Fralda 40"], ["farmácia da filha 30", "Farmácia da filha 30"]])
    await comPessoa(async ({ ler }) => {
      assert.equal((await diz(t)).lidas, 0, t);
      assert.ok(gastos(await ler()).includes(nome), `${t}: ${gastos(await ler())}`);
      // fralda: o nome ela já usou. Filha: é um grupo dela
    }, (d) => { d.bills = [bill(1, "Fralda", 55)]; d.categoriasProprias = ["Filha"]; d.regrasCategoria = [{ termo: "filha", categoria: "Filha", nome: true, auto: true }]; });
  await comPessoa(async () => { for (const t of ["paguei a luz", "paguei a conta de luz"]) assert.equal((await diz(t)).lidas, 0, t); }, luz);
});
test("1c. o nome errado que ficou anotado não ensina a palavra", async () => comPessoa(async () => {
  assert.equal((await diz("pd um uber 25")).lidas, 1);
}, (d) => { d.bills = [bill(1, "Pd um tenis", 300)]; }));
test("1d. sem o cérebro, \"pd compra…\" é pergunta, e nunca gasto", async () => {
  for (const t of ["pd compra um tenis de 300", "pode comprar tenis 300", "podia comprar um tenis de 300", "posso compra um tenis de 300", "da p compra um tenis de 300", "dá pra compra um tenis de 300", "sera q pd compra um tenis de 300", "consigo compra um tenis de 300", "n consigo comprar um tenis de 300", "rola comprar um tenis de 300", "rola eu comprar um tenis de 300", "oi, pd compra um tenis de 300", "mae pd compra um tenis de 300", "pd compra um tenis de 300 em 3x", "pd leva um tenis de 300"])
    await comPessoa(async ({ ler }) => {
      const { r } = await diz(t, semCerebro), d = await ler();
      assert.deepEqual([d.bills.length, d.recurring.length], [0, 0], t);
      assert.match(limpo(r), /Cabe|Espere|aperta/, `${t}: ${limpo(r)}`);
      assert.equal(d.conversa[0].texto, t, "na conversa fica o que ela escreveu");
    });
  await comPessoa(async () => assert.match(limpo((await diz("pd compra um celular", semCerebro)).r), /Quanto custa o celular/));
  // o que já aconteceu continua sendo gasto
  await comPessoa(async ({ ler }) => { await diz("comprei um tenis de 300", semCerebro); assert.equal((await ler()).bills.length, 1); });
});

// ───────── 2. o jeito de pagar não mexe no grupo ─────────
const filha = (d: any) => { d.categoriasProprias = ["Filha", "Restaurante"]; d.regrasCategoria = [{ termo: "filha", categoria: "Filha", nome: true, auto: true }, { termo: "farmacia", categoria: "Saúde" }]; d.separa = { grupos: ["Filha", "Restaurante"], em: new Date().toISOString() }; };
for (const [dito, a, comando, confere] of [
  ["fomos jantar, deu 138 com a gorjeta", g(138, "Jantar", "Restaurante"), "foi no pix", { categoria: "Restaurante", forma: "pix" }],
  ["fomos jantar, deu 138 com a gorjeta", g(138, "Jantar", "Restaurante"), "foi no débito", { categoria: "Restaurante", forma: "debito" }],
  ["fomos jantar, deu 138 com a gorjeta", g(138, "Jantar", "Restaurante"), "foi em 3x", { categoria: "Restaurante", parcelas: 3 }],
] as const) for (const quem of ["cérebro", "app"] as const) test(`2a. "${comando}" (${quem}) não tira o jantar do Restaurante`, async () => comPessoa(async ({ ler }) => {
  await diz(dito, { acoes: [a] });
  assert.equal((await ler()).bills[0].categoria, "Restaurante");
  const { r } = await diz(comando, quem === "app" ? semCerebro : { comando });
  const d = await ler(), [b, ...mais] = [...d.bills, ...d.recurring]; // parcelado, vira conta de três meses
  assert.equal(mais.length, 0);
  for (const [k, v] of Object.entries(confere)) assert.equal(b[k], v, k);
  assert.doesNotMatch(limpo(r), /Alimentação/);
  if (!("parcelas" in confere)) assert.match(limpo(r), /Jantar \(Restaurante\)/);
}, filha));
test("2b. mesmo com uma regra dela para farmácia: esta foi posta no grupo Filha, e fica lá", async () => comPessoa(async ({ ler, muda }) => {
  await real("farmácia 30");
  await muda((d: any) => { d.bills[0].categoria = "Filha"; });
  await diz("foi no débito", { comando: "foi no débito" });
  const [b, ...mais] = (await ler()).bills;
  assert.deepEqual([mais.length, b.categoria, b.forma], [0, "Filha", "debito"]);
  await real("desfazer");
  assert.equal((await ler()).bills.filter((x: any) => x.forma === "debito").length, 0);
}, filha));
test("2c. sem grupo escolhido, o nome continua mandando", async () => comPessoa(async ({ ler }) => {
  await real("uber 25"); const { r } = await diz("foi no pix", { comando: "foi no pix" });
  assert.match(limpo(r), /Uber \(Transporte\)/); assert.equal((await ler()).bills[0].categoria ?? null, null);
}));

// ───────── 3. a frase escolhida sem nada em aberto ─────────
const ROBO = /outras palavras/;
test("3a. \"não comprei\" depois de apagar e de \"posso gastar\": sai o que ele escreveu", async () => comPessoa(async ({ ler }) => {
  await diz("tenis 300");
  await comClaude([{ acoes: [acao({ tipo: "apagar", descricao: "Tenis", valor: 300 }), acao({ tipo: "posso_gastar", valor: 300 })] }], async () => real("nao comprei n, so queria sabe"));
  const { r } = await diz("ata.. entao deixa quieto o tenis", { comando: "não comprei", resposta: "Sem pressa, tênis não foge." });
  assert.equal(limpo(r), "Sem pressa, tênis não foge.");
  assert.deepEqual(gastos(await ler()), []);
  assert.equal((await ler()).conversa.at(-1).texto, "Sem pressa, tênis não foge.");
}));
test("3b. se a frase diz que mudou alguma coisa, ela não sai; e nem a de robô", async () => {
  for (const [comando, resposta] of [["não comprei", "Pronto, tirei o tênis da lista!"], ["não comprei", ""], ["foi no cartão", "Pronto, mudei para o cartão."], ["tira o 2", "Tirei."]]) await comPessoa(async () => {
    const t = limpo((await diz("ata.. entao deixa quieto isso ai", { comando, resposta })).r);
    assert.doesNotMatch(t, ROBO, comando); assert.doesNotMatch(t, /tirei|mudei para/i, comando); assert.match(t, /como estava|não mudei nada/, comando);
  });
});
test("3c. pedido de mudar sem ter o que mudar: a frase sai, e o app diz que não mudou", async () => comPessoa(async () => {
  const t = limpo((await diz("foi no cartao", { comando: "foi no cartão", resposta: "Certo, no cartão então." })).r);
  assert.match(t, /^Certo, no cartão então\.\n\nPor aqui eu não mudei nada/);
}));
test("3d. junto de um gasto, \"não comprei\" sem compra aberta não vira \"uma parte eu não fiz\"", async () => comPessoa(async ({ ler }) => {
  const { r } = await diz("deixei o tenis pra la, mas gastei 25 no uber da volta", { acoes: [g(25, "Uber", "Transporte")], comando: "não comprei", resposta: "Fez bem." });
  assert.deepEqual(gastos(await ler()), ["Uber 25"]); assert.doesNotMatch(limpo(r), /eu não fiz/);
}));
test("3e. pedido de verdade que o app recusou continua avisado", async () => comPessoa(async () => {
  assert.match(limpo((await diz("tô querendo organizar a vida", { comando: "apaga tudo", resposta: "Entendi." })).r), /Ainda não mexi em nada/);
}));

// ───────── 4. "separa mercado de restaurante" ─────────
const comida = (d: any) => { d.bills = [bill(1, "Café", 12), bill(2, "Jantar", 138), bill(3, "Mercado", 90), bill(4, "Uber", 25), bill(5, "Aluguel", 1200)]; };
const dois = (dividiu: boolean) => ({ separa: { dividiu, grupos: [{ nome: "Mercado", itens: [] }, { nome: "Restaurante", itens: [] }], ganhos: [] } }) as unknown as Saida;
for (const [quem, saida] of [["cérebro", dois(false)], ["cérebro, dividiu", dois(true)], ["reserva", semCerebro]] as const) test(`4a. cria os grupos e pergunta do café e do jantar que já estavam anotados (${quem})`, async () => comPessoa(async ({ ler }) => {
  const { r } = await diz("separa mercado de restaurante pra mim", saida);
  assert.deepEqual((await ler()).separa.grupos, ["Mercado", "Restaurante"]);
  assert.match(limpo(r), /E \*Alimentação\* \(Café e Jantar\), entra em qual\?/);
  assert.equal(r.botoes![0].titulo, "Restaurante");
  await real(r.botoes![0].texto);
  const { categoriaDe } = await import("../src/lib/categorias"), d = await ler();
  assert.deepEqual(d.bills.map((b: any) => categoriaDe(b, d.regrasCategoria)), ["Restaurante", "Restaurante", "Mercado", "Transporte", "Casa"]);
}, comida));
test("4b. a resposta escrita fecha o assunto: não emenda \"e Casa, entra em qual?\"", async () => {
  for (const [t, re] of [["restaurante", /Alimentação\* agora é \*Restaurante/], ["deixa à parte", /fica à parte/]] as const) await comPessoa(async () => {
    await diz("separa mercado de restaurante", dois(false));
    const { r, lidas } = await diz(t);
    assert.equal(lidas, 0, t); assert.match(limpo(r), re, t); assert.doesNotMatch(limpo(r), /entra em qual/, t);
  }, comida);
});
test("4c. os grupos que ela já tinha ficam, e a luz da casa não vira dois grupos", async () => {
  await comPessoa(async ({ ler }) => { await diz("separa mercado de restaurante", semCerebro); assert.deepEqual((await ler()).separa.grupos, ["Carro", "Filha", "Mercado", "Restaurante"]); },
    (d) => { comida(d); d.categoriasProprias = ["Carro", "Filha"]; d.separa = { grupos: ["Carro", "Filha"], divisao: ["Carro", "Filha"], em: new Date().toISOString() }; });
  for (const t of ["separa a luz da casa", "separa o uber do trabalho", "separa o dinheiro do aluguel"]) await comPessoa(async ({ ler }) => { await diz(t, semCerebro); assert.equal((await ler()).separa ?? null, null, t); }, comida);
});
test("4d. sem nada anotado que caiba, não pergunta", async () => comPessoa(async () => {
  assert.doesNotMatch(limpo((await diz("separa mercado de restaurante", dois(false))).r), /entra em qual/);
}, (d) => { d.bills = [bill(3, "Mercado", 90)]; }));
