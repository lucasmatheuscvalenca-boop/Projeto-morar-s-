// Em quantas vezes parcelar (o número certo para cada renda) e o que a pessoa conta depois do conselho: "não comprei",
// "achei caro", "vou pensar", "paguei no pix". Tudo com dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "decidida-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

import { desistiuDaCompra } from "../src/lib/compraDesistida";
import { pagouACompra } from "../src/lib/compraNaDuvida";
import { vezesCertas, type Contexto } from "../src/lib/consultor";
import type { ContextoCoord } from "../src/lib/coordenador";
import { lerPedidoCoordenador, nomeSemApontar } from "../src/lib/coordenadorPedido";
import { possoComprar } from "../src/lib/possoComprar";

const T = "2026-12-12";
const ROT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const meses = (sobra: number[], guardar = 0) => sobra.map((s, i) => ({ key: `2027-${String(i + 1).padStart(2, "0")}`, rotulo: ROT[i], renda: 4000, guardar, sobra: s, parcelas: 0 }));
const ctx = (over: Partial<ContextoCoord> = {}): ContextoCoord => ({
  atual: "2026-12", meses: meses(Array(12).fill(1200)), livreHoje: 100, rendaAtual: 4000, diasAteFim: 20, guardado: 0, custoMes: 2500, mesesReserva: 6,
  metas: [], dividas: [], parceladas: [], cdiAno: 0.14, jurosRecentes: false, rendaIrregular: false, ...over,
});
const compra = (preco: number, over: Partial<ContextoCoord> = {}, vezes: number | null = null) => {
  const r = possoComprar({ preco, descricao: "Celular", vezes, parcelado: true, consumo: false }, ctx(over));
  return { ...r.cartao, n: Number(r.cartao.veredito.match(/(\d+)x/)?.[1] ?? 0), tudo: r.cartao.porque.join(" ").replace(/\s/g, " ") };
};

describe("em quantas vezes parcelar", () => {
  test("o número muda com o preço e com o que sobra: não é sempre 10x", () => {
    assert.deepEqual([400, 1500, 3500, 6000].map((p) => compra(p).n), [2, 4, 8, 12]);
    // quem tem mais folga termina antes
    assert.deepEqual([1500, 3500, 6000].map((p) => compra(p, { meses: meses(Array(12).fill(2500)).map((m) => ({ ...m, renda: 8000 })) }).n), [2, 4, 6]);
  });
  test("diz por que não menos nem mais", () => {
    assert.match(compra(1500).tudo, /Em 3x, R\$ 500,00 pesariam em janeiro; em 10x seriam R\$ 150,00, mas só acaba em outubro\./);
    assert.match(compra(6000).tudo, /Se a loja só fizer até 10x, também cabe: R\$ 600,00 por mês\./);
  });
  test("um mês apertado lá na frente encurta; um mês apertado agora estica", () => {
    const junho = compra(3500, { meses: meses([1500, 1500, 1500, 1500, 1500, 400, 400, 400, 400, 400, 400, 400]) });
    assert.ok(junho.n >= 3 && junho.n <= 5, junho.veredito);
    assert.match(junho.tudo, /junho já ficaria apertado/);
    assert.equal(compra(780, { meses: meses([500, ...Array(11).fill(1500)]) }).n, 8);
  });
  test("as vezes que a pessoa disse são respeitadas, com o caminho mais curto ao lado", () => {
    const r = compra(1500, {}, 10);
    assert.equal(r.n, 10);
    assert.match(r.tudo, /Em 4x também cabe: R\$ 375,00 por mês, e acaba em abril\./);
  });
  test("todas dependem da comissão: menos meses contando com ela", () => {
    const c: Contexto = { cdiAno: 0.14, dataTaxa: null, meses: meses(Array(12).fill(1200)).map((m) => ({ key: m.key, rotulo: m.rotulo, folga: m.sobra, renda: m.renda, parcelas: 0 })), disponivel: 0, reservaMinima: 0, comprasParceladas: 0, rendaIrregular: true, jurosRecentes: false, viaja: false, consumo: false };
    assert.equal(vezesCertas(1500, 12, c, () => true).melhor!.n, 4);
    // se 10x ou mais não depende dela, é por aí
    assert.equal(vezesCertas(1500, 12, c, (o) => o.n < 10).melhor!.n, 10);
  });
  test("quem guarda todo mês: também menos vezes, e não o máximo", () => {
    const r = possoComprar({ preco: 300, descricao: "Bolsa", vezes: null, parcelado: true, consumo: false }, ctx({ meses: meses(Array(12).fill(40), 840) }));
    assert.match(r.cartao.lados!.map((l) => l.rotulo).join("|"), /Em 2x agora/);
  });
});

describe("o que a pessoa escreve", () => {
  test("a frase falada na loja vira a pergunta da compra, com o nome limpo", () => {
    for (const [t, preco, nome] of [
      ["eu to vendo um casaco aqui de 780 reais, será que eu posso comprar?", 780, "Casaco"],
      ["tô vendo um casaco aqui de 780, posso comprar?", 780, "Casaco"],
      ["posso comprar um casaco aqui de 780?", 780, "Casaco"],
      ["achei uma bolsa de 300, posso?", 300, "Bolsa"],
      ["to olhando um celular de 1500 reais, será que dá pra eu comprar?", 1500, "Celular"],
      ["estou aqui na loja vendo uma jaqueta de 450 reais, sera que eu consigo comprar", 450, "Jaqueta"],
      ["tem um sofá de 2 mil aqui, dá pra eu levar?", 2000, "Sofá"],
      ["posso comprar esse tênis de 300?", 300, "Tênis"],
    ] as const) {
      const p = lerPedidoCoordenador(t, T);
      assert.ok(p && p.tipo === "comprar", t);
      assert.deepEqual([p.preco, p.descricao], [preco, nome], t);
    }
    // quem vende não está comprando
    for (const t of ["to vendo minha bicicleta por 500, vale a pena?", "estou vendo um celular por 500 pra comprar outro, posso?"]) assert.equal(lerPedidoCoordenador(t, T), null, t);
    assert.deepEqual(["casaco aqui", "esse tênis", "Bolsa ali", "Casa", "Uma TV"].map(nomeSemApontar), ["Casaco", "Tênis", "Bolsa", "Casa", "TV"]);
  });
  test("não comprou, achou caro, ainda pensa; e o que é outra coisa", () => {
    for (const t of ["Nao comprei", "não comprei", "não comprei não", "acabei não comprando", "desisti", "desisti da compra", "não vou comprar mais", "resolvi não comprar", "não levei", "não comprei o casaco", "eu não comprei nada", "não quero mais comprar"]) assert.equal(desistiuDaCompra(t, "Casaco"), "nao", t);
    for (const t of ["achei caro", "tá muito caro", "não comprei, achei caro"]) assert.equal(desistiuDaCompra(t, "Casaco", true), "caro", t);
    for (const t of ["ainda não comprei", "ainda não decidi", "vou pensar", "vou esperar um pouco", "to na dúvida", "não comprei ainda"]) assert.equal(desistiuDaCompra(t, "Casaco", true), "pensando", t);
    for (const t of ["não comprei o arroz", "não comprei o casaco, comprei uma bolsa de 200", "não paguei a luz", "desisti do emprego", "vou esperar o salário", "não recebi", "comprei"]) assert.equal(desistiuDaCompra(t, "Casaco", true), null, t);
    // sem a compra em assunto, "achei caro" e "vou pensar" são de outra conversa
    for (const t of ["achei caro", "vou pensar", "mudei de ideia"]) assert.equal(desistiuDaCompra(t, "Casaco"), null, t);
  });
  test("pagou: o jeito que ela conta", () => {
    assert.deepEqual(["paguei no pix", "foi à vista", "paguei em 3x", "paguei a luz", "paguei 50 no pix"].map(pagouACompra), ["comprei no pix", "comprei a vista", "parcelei em 3x", null, null]);
  });
});

describe("a conversa inteira", () => {
  test("pergunta, compara, desiste: nada é anotado e o assunto fecha", async () => {
    const { runText } = await import("../src/lib/commands");
    const { mutate, readDoc } = await import("../src/lib/store");
    await mutate((d: any) => {
      d.comecoFeito = d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.settings.guardarPct = 0;
      d.months = ["2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.nextId = 50;
    });
    const gastos = async () => (await readDoc()).bills.filter((b) => /casaco/i.test(b.conta)).map((b) => b.valor);
    const diz = async (t: string) => runText(t, { source: "whatsapp", today: "2026-12-14", hora: 12 });
    await diz("posso comprar um casaco aqui de 780?");
    assert.equal((await readDoc()).ultimaCompra?.descricao, "Casaco");
    const pergunta = await diz("Parcelo ou à vista?");
    assert.match(pergunta.reply, /Faço a conta \(Casaco\)\. Em até quantas vezes a loja faz sem juros\?/);
    await diz("12x");
    await diz("5%");
    const nao = await diz("Nao comprei");
    assert.match(nao.reply.replace(/\s/g, " "), /^Tudo bem, não anotei nada\. São \*R\$ 7[48][01],00\* que continuam com você\.$/);
    assert.deepEqual(await gastos(), []);
    // o assunto fica à mão: se ela mudar de ideia ("comprei por 240"), o banqueiro sabe do que é
    assert.equal((await readDoc()).ultimaCompra?.descricao, "Casaco");
    // comprou e voltou atrás: oferece apagar, e só apaga com o ok
    await diz("posso comprar um casaco de 780?");
    await diz("comprei");
    assert.deepEqual(await gastos(), [780]);
    const volta = await diz("não comprei");
    assert.match(volta.reply.replace(/\s/g, " "), /Apago o que anotei agora \(\*R\$ 780,00 · Casaco/);
    assert.deepEqual(await gastos(), [780]);
    await diz("sim");
    assert.deepEqual(await gastos(), []);
  });
  test("“não comprei” depois de outro gasto não oferece apagar o que não tem nada a ver", async () => {
    const { mutate, readDoc } = await import("../src/lib/store");
    const { runText } = await import("../src/lib/commands");
    const diz = async (t: string) => (await runText(t, { source: "whatsapp", today: "2026-12-14", hora: 12 })).reply.replace(/\s/g, " ");
    await mutate((d: any) => { d.bills = []; d.actions = []; delete d.ultimaCompra; delete d.esperando; });
    await diz("posso comprar um casaco de 780?");
    await diz("gastei 30 no mercado");
    assert.doesNotMatch(await diz("não comprei"), /Apago/);
    assert.deepEqual((await readDoc()).bills.filter((b) => !b.pago || b.valor === 30).map((b) => b.valor), [30]);
    // mudou de ideia: agora comprou, por menos
    assert.match(await diz("comprei por 240"), /R\$ 240,00/);
  });
  test("desconto dito por extenso é desconto, não um gasto de 100", async () => {
    const { mutate, readDoc } = await import("../src/lib/store");
    const { runText } = await import("../src/lib/commands");
    const diz = async (t: string) => (await runText(t, { source: "whatsapp", today: "2026-12-14", hora: 12 })).reply.replace(/\s/g, " ");
    await mutate((d: any) => { d.bills = []; d.actions = []; delete d.ultimaCompra; delete d.esperando; });
    await diz("posso comprar um casaco de 780?");
    assert.match(await diz("tem 10 por cento à vista"), /R\$ 702,00/);
    assert.deepEqual((await readDoc()).bills.map((b) => b.valor), []);
  });
});
