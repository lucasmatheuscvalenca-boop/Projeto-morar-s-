// Quem chegou ontem e ainda está nos primeiros passos ouve o mesmo que quem já usa. As respostas ao começo guiado tinham um caminho
// só delas, e "gera um boleto de 80" virava gasto só para quem é novo. As frases principais das cinco correções de 27/12, para quem
// já usa e para quem está no começo (com as contas anotadas, e sem nada ainda), com e sem ninguém para ler. Pessoas e valores inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chega-agora-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
const redeDeVerdade = globalThis.fetch;
after(() => { globalThis.fetch = redeDeVerdade; fs.rmSync(dir, { recursive: true, force: true }); });

type Doc = import("../src/lib/store").Doc;
type Saida = Record<string, unknown>;
/** O que quem lê devolve; ou o erro dele: fora do ar (500) ou chave recusada (401). */
type Leitura = Saida | 500 | 401;
// quem chega de 23/12 em diante também escolhe se quer guardar: é o começo de hoje, com as cinco perguntas
const HOJE = "2027-01-12", MES = "2027-01", ONTEM = "2027-01-11";
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
const quemLe = (l: Leitura) => {
  globalThis.fetch = (async () => typeof l === "number"
    ? new Response(JSON.stringify({ type: "error", error: { type: l === 401 ? "authentication_error" : "api_error", message: "falhou" } }), { status: l, headers: cabeca })
    : new Response(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...l }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { headers: cabeca })) as typeof fetch;
};
const acao = (a: Saida): Saida => ({ acoes: [{ tipo: "", descricao: "", valor: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...a }] });

interface Dito { reply: string; doc: Doc }
let n = 0;
/** `comeco`: ainda está nos primeiros passos. `vazia`: não anotou nada ainda. */
async function conversa(falas: string[], quem: { comeco: boolean; vazia: boolean }, leitura: Leitura = 500, onde: "whatsapp" | "app" = "whatsapp", ini?: (d: Doc) => void): Promise<Dito[]> {
  const { criarUsuario } = await import("../src/lib/usuarios"), { comUsuario, mutate, readDoc } = await import("../src/lib/store"), { runText } = await import("../src/lib/commands");
  const u = await criarUsuario(`Pessoa ${++n}`, `chega${n}`, `senha-de-teste-${n}-123`);
  return comUsuario(u.usuario!.id, async () => {
    await mutate((d) => {
      if (!quem.comeco) d.comecoFeito = ONTEM;
      d.settings.comecoEm = ONTEM;
      d.settings.metaGuardar = 0.3;
      // as dicas do dia são só de quem já passou do começo
      d.dicas = { vistas: [], desligadas: true } as unknown as Doc["dicas"];
      d.months = [{ key: MES, guardado: null }] as Doc["months"];
      if (!quem.vazia) {
        d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as Doc["incomes"];
        d.recurring = ([[10, "Aluguel", 1300, 15], [11, "Luz", 180, 20], [12, "Internet", 95, 20]] as const).map(([id, conta, valor, dia]) => ({ id, conta, valor, inicio: `${MES}-01`, parcelas: null, tipo: "Fixa", dia, ordem: id })) as Doc["recurring"];
      }
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50, action: 50 };
      ini?.(d);
    });
    const xs: Dito[] = [];
    try {
      for (const t of falas) {
        quemLe(leitura);
        const reply = (await runText(t, { source: onde, today: HOJE, hora: 12, agora: new Date() })).reply.replace(/\u00a0/g, " ").replace(/\*/g, "");
        xs.push({ reply, doc: await readDoc() });
      }
    } finally { quemLe(500); }
    return xs;
  });
}
/** O dinheiro que ficou anotado. */
const anotado = (d: Doc) => ({
  ganhos: d.incomes.map((i) => [i.descricao, i.ganhoManual, i.status, i.month, i.dono?.para ?? null]),
  gastos: d.bills.map(({ createdAt: _c, ...b }) => b),
  contas: d.recurring.map((r) => [r.conta, r.valor, r.dia, r.inicio, r.fim ?? null]),
  pagas: d.recurringPaid.map((p) => [p.recurringId, p.month, p.pago]),
  guardado: d.months.map((m) => [m.key, m.guardado]),
});
const NO_COMECO = /Passo \d+ de \d+/;

const FRASES: [string, string[], Saida?][] = [
  ["1. o dinheiro com destino", ["caiu 700 de comissão, é pra viagem"], acao({ tipo: "recebimento", descricao: "Comissão", valor: 700, data: HOJE })],
  ["1. o salário na poupança", ["recebi 2800 de salário, é pra poupança"], acao({ tipo: "recebimento", descricao: "Salário", valor: 2800, data: HOJE })],
  ["2. a conta que volta", ["paguei a internet", "apaga a internet", "internet 95 todo dia 20"]],
  ["3. a compra de quem não pode esperar", ["Minha geladeira quebrou, posso comprar uma de 3.500?"], acao({ tipo: "posso_gastar", descricao: "Geladeira", valor: 3500 })],
  ["4. o boleto que ele não gera", ["gera um boleto de 80"], acao({ tipo: "gasto", descricao: "Boleto", valor: 80, data: HOJE })],
  ["4. a nota, e o dinheiro que entrou", ["emite uma nota de 1500, recebi hoje da Ana"], acao({ tipo: "recebimento", descricao: "Ana", valor: 1500, data: HOJE })],
  ["4. o boleto que é dela", ["boleto de 80 pra eu pagar dia 20"], acao({ tipo: "conta_avulsa", descricao: "Boleto", valor: 80, data: "2027-01-20", vencimento: "2027-01-20" })],
  ["4. o Pix que ele não faz", ["faz um pix de 50 pro João"], acao({ tipo: "gasto", descricao: "João", valor: 50, data: HOJE })],
  ["4. o gasto junto do pedido", ["gastei 50 no mercado e gera um boleto de 80 pra cliente"], acao({ tipo: "gasto", descricao: "Mercado", valor: 50, data: HOJE })],
  ["4. o Pix de uma conta dela", ["faz o pix do aluguel 1300", "sim"]],
  ["5. o código do SMS", ["chegou aqui o código 483920"]],
];

describe("quem está no começo ouve o mesmo que quem já usa", () => {
  for (const [nome, todas, saida] of FRASES) for (const vazia of [false, true]) for (const onde of ["whatsapp", "app"] as const)
    it(`${nome} (${vazia ? "sem nada anotado" : "com as contas"}, ${onde})`, async () => {
      // sem conta nenhuma, o app não pergunta do aluguel: o "sim" seria da pergunta do começo
      const falas = vazia ? todas.filter((t) => t !== "sim") : todas;
      for (const leitura of [500, 401, ...(saida ? [saida] : [])] as Leitura[]) {
        const antiga = await conversa(falas, { comeco: false, vazia }, leitura, onde), nova = await conversa(falas, { comeco: true, vazia }, leitura, onde);
        for (const [k, t] of falas.entries()) {
          const como = `"${t}" (${typeof leitura === "number" ? leitura : "quem lê"})`;
          assert.doesNotMatch(antiga[k].reply, NO_COMECO, "quem já usa não ouve os passos");
          // no começo, a pergunta do passo pode vir depois da mesma resposta
          assert.ok(nova[k].reply.startsWith(antiga[k].reply), `${como}\nquem já usa: ${antiga[k].reply}\nno começo: ${nova[k].reply}`);
          assert.deepEqual(anotado(nova[k].doc), anotado(antiga[k].doc), como);
        }
      }
    });
  it("a recusa não come a pergunta do começo: ela vem junto, uma vez, e a resposta dela continua valendo", async () => {
    const [recusa, segue] = await conversa(["gera um boleto de 80", "sem extrato"], { comeco: true, vazia: true });
    assert.match(recusa.reply, /^Não consigo te ajudar com isso\. [\s\S]*\n\nPasso 1 de 5\n/);
    assert.equal(recusa.reply.match(NO_COMECO)?.length, 1);
    assert.match(segue.reply, /^Combinado, começamos sem o extrato\./);
    assert.equal(segue.doc.semMaisExtratos, true);
    const guardar = (d: Doc) => { d.semMaisExtratos = true; d.contasDepois = true; d.semCartao = true; d.saldos = [{ id: 1, data: HOJE, valor: 250, diferenca: null }] as unknown as Doc["saldos"]; };
    const [, faz] = await conversa(["faz um pix de 50 pro João", "sim"], { comeco: true, vazia: false }, 500, "whatsapp", guardar);
    assert.equal(faz.doc.settings.metaGuardar, 0.3);
    assert.ok(faz.doc.settings.guardarEscolha, faz.reply);
  });
  it("e o \"sim\" para a conta dela é da conta, e não do passo", async () => {
    const [pergunta, paga] = await conversa(["faz o pix do aluguel 1300", "sim"], { comeco: true, vazia: false });
    assert.match(pergunta.reply, /Você já pagou o aluguel\?$/);
    assert.deepEqual(paga.doc.recurringPaid.map((p) => [p.recurringId, p.pago]), [[10, true]], paga.reply);
  });
  it("\"luz 190 dia 20\" no começo é a conta que ela está contando, e não uma dúvida de mês", async () => {
    const [cheia] = await conversa(["luz 190 dia 20"], { comeco: true, vazia: false }), [vazia] = await conversa(["luz 190 dia 20"], { comeco: true, vazia: true });
    for (const r of [cheia, vazia]) assert.doesNotMatch(r.reply, /já aconteceu/);
    // é quanto a Luz dela é neste mês: um lançamento a mais deixava as duas em aberto, a de 180 e a de 190
    assert.deepEqual([cheia.doc.bills.length, cheia.doc.recurring.find((r) => r.conta === "Luz")?.valoresMes?.[MES]], [0, 190], cheia.reply);
    assert.match(vazia.reply, /é uma conta de todo mês, ou só desta vez\?/);
  });
  it("nenhuma resposta às perguntas do começo é lida como pedido, nem como boleto dela", async () => {
    const { pedidoNaMensagem, contaNoBoleto } = await import("../src/lib/naoFaz");
    for (const t of ["sim", "não", "250", "nubank 250, itau 0", "não quero guardar", "sem extrato", "vou mandar", "depois", "guardar 200 por mês", "10%", "não uso", "a fatura tá 650, fecha 28 e vence 4", "recebo 2800 dia 5", "aluguel 1300 dia 15", "tira o 2"]) {
      assert.equal(pedidoNaMensagem(t), null, t);
      assert.equal(contaNoBoleto(t), null, t);
    }
  });
});
