// "o aluguel é 1300", "a gasolina é 6 reais", "tudo que é gasolina vai pro trabalho", "não comprei": ela conta uma coisa, e o
// app não pode anotar outra. Tudo com dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "quanto-e-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

import { categoriaDe } from "../src/lib/categorias";
import { runText } from "../src/lib/commands";
import { todayISO } from "../src/lib/dates";
import { lerFontesInteiro, lerQuemPagaAFonte } from "../src/lib/fontes";
import { quantoE } from "../src/lib/quantoE";
import { lerSeparacao } from "../src/lib/separar";
import { mutate, readDoc } from "../src/lib/store";

const HOJE = todayISO(), MES = HOJE.slice(0, 7);
const limpo = (s: unknown) => String(s ?? "").replace(/\u00a0/g, " ").replace(/\s*\n+\s*/g, " / ");
const manda = async (t: string) => limpo((await runText(t, { source: "whatsapp", today: HOJE, hora: 12 })).reply);
const gastos = async () => (await readDoc()).bills.map((b) => `${b.conta} ${b.valor}`);

const vazio = async () => mutate((d: any) => {
  d.comecoFeito = `${MES}-01T12:00:00.000Z`;
  d.settings.comecoEm = `${MES}-01T12:00:00.000Z`;
  d.settings.guardarPct = 0;
  d.months = [{ key: MES, guardado: null }];
  d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 5000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
  d.recurring = [
    { id: 11, conta: "Aluguel", valor: 1200, dia: 28, ativo: true, inicio: MES, fim: null, parcelas: null, tipo: "Fixa", ordem: 1 },
    { id: 12, conta: "Luz", valor: 150, dia: 3, ativo: true, inicio: MES, fim: null, parcelas: null, tipo: "Fixa", ordem: 2 },
  ];
  d.recurringPaid = [{ recurringId: 12, month: MES, pago: true }];
  d.bills = []; d.conversa = []; d.actions = []; d.fontes = []; d.categoriasProprias = []; d.regrasCategoria = [];
  delete d.separa; delete d.esperando; delete d.ultimaCompra; delete d.consultaPendente;
  d.nextId = 50;
});

describe("quanto é uma coisa", () => {
  beforeEach(vazio);
  test("lê o nome e o valor, um ou vários", () => {
    const so = (t: string) => quantoE(t)?.map((x) => `${x.nome} ${x.valor}`).join(" | ") ?? null;
    assert.equal(so("o aluguel é 1300"), "aluguel 1300");
    assert.equal(so("a luz é 180 e a água é 80"), "luz 180 | água 80");
    assert.equal(so("o dólar é 5 e 40"), "dólar 5.4");
    for (const t of ["gastei 80 no mercado", "o aluguel é dia 10", "meu salário é 3000", "o jogo foi 2 a 1", "meu limite é 800", "a consulta é 14h", "paguei a luz, 180", "isso é 30"]) assert.equal(so(t), null, t);
  });
  test("a conta em aberto muda de valor, e não vira gasto", async () => {
    const r = await manda("o aluguel é 1300");
    assert.match(r, /Aluguel/);
    assert.deepEqual(await gastos(), []);
    assert.equal((await readDoc()).recurringPaid.some((p) => p.recurringId === 11 && p.month === MES && p.pago), false, r);
  });
  test("a conta já paga, com o mesmo valor ou com outro, não é anotada de novo", async () => {
    assert.match(await manda("a luz é 150"), /já está paga/);
    assert.match(await manda("a luz é 190"), /já está paga, com R\$ 150,00.*R\$ 190,00/);
    assert.deepEqual(await gastos(), []);
  });
  test("o preço vira pergunta, e um sim repetido não anota duas vezes", async () => {
    assert.match(await manda("a gasolina é 6 reais"), /já gastou, ou é só o preço/);
    assert.deepEqual(await gastos(), []);
    await manda("sim");
    await manda("sim");
    assert.deepEqual(await gastos(), ["Gasolina 6"]);
  });
  test("o que mudou daqui para a frente continua mudando o cadastro", async () => {
    await manda("aluguel agora é 1450");
    assert.equal((await readDoc()).recurring.find((r) => r.id === 11)!.valor, 1450);
  });
});

describe("como ela separa não é dinheiro que entra", () => {
  beforeEach(vazio);
  const frases: [string, string, string][] = [
    ["tudo que é gasolina vai pro trabalho", "Trabalho", "gasolina"],
    ["o que é gasolina é do carro", "Carro", "gasolina"],
    ["tudo que é uber é do trabalho", "Trabalho", "uber"],
    ["o que for uber é do trabalho, não é lazer", "Trabalho", "uber"],
    ["o que eu gasto com farmácia é da minha filha", "Filha", "farmácia"],
  ];
  for (const [t, grupo, item] of frases) test(t, async () => {
    assert.equal(lerFontesInteiro(t), null);
    assert.equal(lerQuemPagaAFonte(t), null);
    const p = lerSeparacao(t);
    assert.deepEqual(p?.tipo === "separar" ? p.grupos : null, [{ nome: grupo, itens: [item] }]);
    const r = await manda(t);
    assert.deepEqual((await readDoc()).fontes ?? [], [], r);
    await manda(`${item} 25`);
    const d = await readDoc();
    assert.equal(categoriaDe(d.bills[0], d.regrasCategoria), grupo, "o próximo gasto já cai no grupo dela");
  });
  test("a comissão que vai para algum lugar é o destino dela", () => {
    const p = lerSeparacao("tudo que é comissão vai pra poupança");
    assert.deepEqual(p?.tipo === "separar" ? p.ganhos : null, [{ nome: "Comissão", para: "guardar" }]);
  });
  test("o trabalho de outra pessoa não é renda dela", () => assert.equal(lerQuemPagaAFonte("meu irmão é uber"), null));
});

describe("o nome do que foi anotado", () => {
  beforeEach(vazio);
  const casos: [string, string][] = [
    ["comprei um boné aqui de 80", "Boné 80"], ["gastei 35 no bar aqui", "Bar 35"], ["gastei 90 aqui no Marcos", "Marcos 90"],
    ["gastei 230 numa cafeteira", "Cafeteira 230"], ["paguei 60 pro Marcos aqui", "Marcos 60"], ["gastei 25 na padaria aqui perto", "Padaria 25"],
    ["comprei esse tênis de 150", "Tênis 150"], ["gastei 40 no mercado da esquina", "Mercado da esquina 40"],
  ];
  for (const [t, certo] of casos) test(t, async () => { const r = await manda(t); assert.deepEqual(await gastos(), [certo], r); });
});

describe("quantas vezes, sem perguntar o que a loja faz", () => {
  beforeEach(vazio);
  for (const [t, nome] of [["qual a melhor quantidade de parcelas pra uma máquina de lavar de 1800?", /máquina/], ["vou comprar uma cadeira de 1200, à vista ou parcelado?", /cadeira(?! de)/]] as const)
    test(t, async () => {
      const r = await manda(t);
      assert.match(r, /A decisão é sua/);
      assert.doesNotMatch(r, /Em até quantas vezes a loja|quantidade|à vista ou/i);
      assert.match((await readDoc()).ultimaCompra?.descricao.toLowerCase() ?? "", nome);
      assert.deepEqual(await gastos(), []);
    });
});

describe("não comprei, depois de anotado", () => {
  beforeEach(vazio);
  test("oferece apagar, com o nome dito ou sem ele", async () => {
    for (const [compra, nao] of [["comprei um tênis de 320", "não, eu não comprei o tênis"], ["gastei 230 numa cafeteira", "não comprei"]]) {
      await vazio();
      await manda(compra);
      assert.match(await manda(nao), /Apago o que anotei agora/, nao);
      await manda("sim");
      assert.deepEqual(await gastos(), [], nao);
    }
  });
  test("depois do conselho e do comprei", async () => {
    await manda("posso comprar uma jaqueta de 260?");
    await manda("comprei");
    assert.deepEqual(await gastos(), ["Jaqueta 260"]);
    assert.match(await manda("não comprei a jaqueta não"), /Apago o que anotei agora.*Jaqueta/);
  });
  test("a compra perguntada depois do mercado é a que não aconteceu", async () => {
    await manda("mercado 80");
    await new Promise((r) => setTimeout(r, 5));
    await manda("posso comprar um sofá de 1150?");
    assert.doesNotMatch(await manda("não comprei"), /Apago/);
    assert.deepEqual(await gastos(), ["Mercado 80"]);
  });
  test("sem nada anotado, não diz que anotou nem que apagou", async () => {
    assert.match(await manda("não comprei a bolsa"), /não anotei nada agora/);
  });
});
