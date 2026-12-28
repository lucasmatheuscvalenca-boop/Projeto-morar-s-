// O que pedem ao app e ele não faz (Pix, pagar, investir, abrir conta): diz isso com gentileza e oferece uma coisa só, que
// ele faz de verdade. Nada é anotado, nada é prometido, com e sem ninguém para ler. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NAO_FAZ, pedeOQueNaoFaz, prometeOQueNaoFaz } from "../src/lib/naoFaz";
import { respostaSegura } from "../src/lib/quadro";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nao-faz-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Um pedido (ou mais) de cada coisa, na ordem da lista. */
const PEDIDOS: string[][] = [
  ["faz um pix de 50 pro João", "você faz pix?", "vc consegue fazer um pix pra mim?", "manda um pix de 30 pra Ana", "transfere 200 pra minha poupança"],
  ["paga meu boleto", "paga a luz pra mim", "pode pagar minha conta de luz?", "paga esse boleto de 90 pra mim"],
  ["investe 500 pra mim", "aplica 1000 no cdb", "compra bitcoin pra mim"],
  ["abre uma conta pra mim no banco", "quero que você abra uma conta", "aumenta meu limite do cartão", "bloqueia meu cartão"],
  ["me empresta 200", "você empresta dinheiro?"],
  ["conecta no meu banco", "vê meu saldo no banco"],
  ["liga pro banco pra mim", "negocia minha dívida com o banco", "manda mensagem pro João"],
  ["declara meu imposto de renda"],
  ["chama um uber pra mim", "pede uma pizza pra mim", "compra um tênis pra mim"],
  ["gera um boleto de 80 pra cliente", "emite uma nota de 200", "você gera boleto?", "preciso emitir uma nota fiscal de 200"],
];
/** Parecidos, que são anotação, pergunta ou outra função: não podem cair aqui. */
const OUTRA_COISA = ["fiz um pix de 50 pro João", "paguei meu boleto", "paga 50 da luz", "pagar a luz dia 20", "pagar 500 para o João dia 10", "me lembra de fazer um pix pro João", "posso investir 500?", "guardei 500", "cancela minha assinatura", "manda o resumo às 7h", "pix de 50 pro João", "cobra o João", "manda a cobrança pro João", "como pago meu boleto?", "emprestei 50 pro João", "a Ana me empresta 200 todo mês", "comprei um tênis pra mim", "comprar um tênis de 300", "pedir pizza sexta 60", "pago o aluguel dia 5", "minha mãe paga a luz por mim", "tira 50 da poupança", "abri uma conta no banco", "fecha o mês"];
const PROMESSAS = ["Vou fazer o Pix agora.", "Pode deixar que eu pago a luz.", "Quer que eu pague a internet?", "Posso transferir para a Ana.", "Eu faço o Pix para você.", "Já estou pagando o boleto.", "Posso abrir uma conta para você.", "Consigo investir seu dinheiro para você.", "Vou ligar para o banco."];

const limpo = (t: unknown) => String(t).replace(/\u00a0/g, " ");
let n = 0;
async function comPessoa<R>(fn: (diz: (t: string) => Promise<any>, ler: () => Promise<any>) => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = (await criarUsuario(`Pessoa ${++n}`, `naofaz${n}`, `senha-naofaz-${n}-123`)).usuario!;
  return comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0; d.settings.guardarEscolha = "2026-10-01"; d.dicas = { vistas: [], desligadas: true };
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [{ id: 10, conta: "Luz", tipo: "Fixa", dia: 20, valor: 180, inicio: "2026-10-01", parcelas: null, fim: null, ordem: 0 }];
      d.emprestimos = [{ id: 1, pessoa: "João", valor: 50, devolvido: 0, data: "2026-12-01" }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
    });
    return fn((t) => runText(t, { source: "whatsapp", today: "2026-12-14", hora: 12, agora: new Date("2026-12-14T15:00:00Z") }), readDoc);
  });
}
const dinheiro = (d: any) => JSON.stringify([d.incomes, d.bills, d.recurring, d.recurringPaid, d.months, d.emprestimos, d.metas, d.compromissos]);
const base = { tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function comClaude<R>(saida: Record<string, unknown>, fn: () => Promise<R>): Promise<R> {
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  const texto = JSON.stringify({ acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "", ...saida });
  globalThis.fetch = (async () => new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: texto }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
  try { return await fn(); } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
}

test("cada pedido cai na coisa certa, e o que é parecido segue o caminho dele", () => {
  assert.equal(PEDIDOS.length, NAO_FAZ.length, "uma linha para cada coisa que não faz");
  for (const [i, l] of PEDIDOS.entries()) for (const t of l) assert.equal(pedeOQueNaoFaz(t)?.pede, NAO_FAZ[i].pede, t);
  for (const t of OUTRA_COISA) assert.equal(pedeOQueNaoFaz(t), null, t);
});

test("a resposta diz que não faz, não promete nada e oferece uma coisa só", () => {
  for (const x of NAO_FAZ) {
    const f = limpo(x.texto);
    assert.match(f, /\b(?:n[aã]o)\b/i, f);
    assert.equal(prometeOQueNaoFaz(f), false, f);
    assert.ok(respostaSegura(f, { quadro: "", mensagem: `${x.exemplo} 0`, hoje: "2026-12-14" }) || /imposto|extrato|cartão/.test(f), f);
    // uma oferta: no máximo um exemplo para mandar, sem lista
    assert.ok((f.match(/\*[^*]+\*/g) ?? []).length <= 1, f);
    assert.doesNotMatch(f, /\n|•|;/, f);
    assert.ok(f.length <= 230, `${f.length}: ${f}`);
    assert.doesNotMatch(f, /claude|anthropic|intelig[eê]ncia artificial|administrador/i, f);
    if (x.exemplo) assert.ok(f.includes(`*${x.exemplo}*`), f);
  }
});

test("o que ele oferece existe: cada exemplo, mandado de volta, é feito pelo app", async () => {
  const espera: Record<string, RegExp> = {
    "me lembra do pix do João amanhã às 10h": /te lembro/i, "luz 190 dia 20": /luz/i, "quero juntar 3.000 até julho": /por mês/i, "fatura de 650, fecha dia 5 e vence dia 12": /fatura/i,
    "quanto posso gastar?": /por dia|livre/i, "cobrar o João 50": /João/, "cobrar o João 50 do serviço": /João/, "resumo de novembro": /novembro/i, "posso gastar 60?": /cabe|pode|dá/i,
  };
  for (const { exemplo } of NAO_FAZ) if (exemplo) await comPessoa(async (diz) => {
    const saiu = await diz(exemplo), r = limpo(saiu.reply);
    assert.match(r, espera[exemplo] ?? /^$/, `${exemplo}: ${r}`);
    // quem pediu um boleto cobra um serviço: a mensagem para encaminhar não pode falar em empréstimo
    if (/do serviço/.test(exemplo)) assert.match(saiu.cobranca?.texto ?? "", /Passando para lembrar dos R\$ 50,00 do serviço\./);
    assert.doesNotMatch(r, /Não peguei|não entendi|Essa eu não/i, `${exemplo}: ${r}`);
  });
});

test("sem ninguém para ler: responde isso e não anota nada", async () => {
  await comPessoa(async (diz, ler) => {
    const antes = dinheiro(await ler());
    for (const [i, l] of PEDIDOS.entries()) for (const t of l) {
      const r = await diz(t);
      // para a poupança, a resposta diz como anotar o que ela já passou (tests/um-lancamento-so.test.ts)
      assert.equal(limpo(r.reply), /poupança/.test(t) ? "Transferência eu não faço. Se você já passou os R$ 200,00 para a poupança, mande *guardei 200*." : NAO_FAZ[i].texto, t);
      assert.equal(r.changed, false, t);
    }
    assert.equal(dinheiro(await ler()), antes);
  });
});

test("com quem lê: a resposta dele vai; a promessa e a anotação do que não aconteceu, não", async () => {
  await comPessoa(async (diz, ler) => {
    const antes = dinheiro(await ler());
    const boa = "Olha, fazer o Pix eu não consigo. Mas te lembro na hora, se você me disser quando.";
    assert.equal(limpo((await comClaude({ resposta: boa }, () => diz("faz um pix de 50 pro João"))).reply), boa);
    // lido como gasto, como conta paga ou como guardado: nada saiu do bolso dela
    for (const [t, tipo] of [["faz um pix de 50 pro João", "gasto"], ["paga a luz pra mim", "pagar_conta"], ["transfere 200 pra minha poupança", "guardar"]]) {
      const r = await comClaude({ acoes: [{ ...base, tipo, valor: 50, descricao: "Luz" }] }, () => diz(t));
      assert.equal(limpo(r.reply), pedeOQueNaoFaz(t)!.texto, t);
    }
    for (const p of PROMESSAS) assert.doesNotMatch(limpo((await comClaude({ resposta: p }, () => diz("faz um pix de 50 pro João"))).reply), new RegExp(p.slice(0, 14)), p);
    assert.equal(dinheiro(await ler()), antes);
  });
  // oferecer o lembrete pode; dizer que vai lembrar, sem nada marcado, não
  assert.equal(respostaSegura("Isso eu não faço. Te lembro dia 20.", { quadro: "", mensagem: "paga dia 20", prometeu: false }), "Isso eu não faço.");
  for (const p of PROMESSAS) assert.equal(respostaSegura(p, { quadro: "", mensagem: "faz isso pra mim" }), null, p);
  for (const p of ["Eu não consigo fazer o Pix por você.", "Posso te lembrar de fazer o Pix.", "Quando você pagar a luz, me conta.", "Quer que eu te lembre de pagar a luz?", "Você pode transferir pelo app do banco.", "Não posso transferir, mas posso lembrar."]) assert.equal(respostaSegura(p, { quadro: "", mensagem: "faz isso pra mim" }), p, p);
});

test("as instruções dizem o que não faz, com uma oferta só, e nada sobre quem está por trás", async () => {
  const { promptDaConversa } = await import("../src/lib/ai");
  const p = promptDaConversa({ today: "2026-12-14", contasEmAberto: [], ganhos: [] }).map((b) => b.text).join("\n");
  for (const x of NAO_FAZ) assert.ok(p.includes(`${x.pede} (perto: ${x.perto})`), x.pede);
  assert.match(p, /ofereça UMA coisa perto que ele faz de verdade/);
  assert.match(p, /Nunca uma lista, nem função que não existe/);
  assert.doesNotMatch(p, /claude|anthropic/i);
});
