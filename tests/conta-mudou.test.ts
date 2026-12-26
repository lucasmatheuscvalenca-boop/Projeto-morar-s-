// "a internet aumentou, agora é 125", "a partir de janeiro o aluguel é 1400", "a conta de luz é 230", "a corrida é 25",
// "não comprei o tênis de corrida": jeitos de falar em que o app sozinho anotava errado. Tudo com dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "conta-mudou-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

import { runText } from "../src/lib/commands";
import { desistiuDaCompra } from "../src/lib/compraDesistida";
import { numeroQueNaoEDinheiro } from "../src/lib/conversaLivre";
import { nomeSemApontar } from "../src/lib/coordenadorPedido";
import { valorNoMes } from "../src/lib/finance";
import { lerFontesInteiro } from "../src/lib/fontes";
import { parseMessage } from "../src/lib/parser";
import { quantoE } from "../src/lib/quantoE";
import { lerSeparacao } from "../src/lib/separar";
import { mutate, readDoc } from "../src/lib/store";

// dezembro parado, para "a partir de janeiro" ser sempre o mês que vem
const HOJE = "2026-12-12", MES = "2026-12", JAN = "2027-01", FEV = "2027-02";
const limpo = (s: unknown) => String(s ?? "").replace(/\u00a0/g, " ").replace(/\s*\n+\s*/g, " / ");
const manda = async (t: string) => limpo((await runText(t, { source: "whatsapp", today: HOJE, hora: 12 })).reply);
const gastos = async () => (await readDoc()).bills.map((b) => `${b.conta} ${b.valor}`);
const vale = async (id: number, mes: string) => valorNoMes((await readDoc()).recurring.find((r) => r.id === id)!, mes);

const vazio = async () => mutate((d: any) => {
  d.comecoFeito = `${MES}-01T12:00:00.000Z`;
  d.settings.comecoEm = `${MES}-01T12:00:00.000Z`;
  d.settings.guardarPct = 0;
  d.months = [{ key: MES, guardado: null }];
  d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 5000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
  d.recurring = [
    { id: 11, conta: "Aluguel", valor: 1200, dia: 28, ativo: true, inicio: MES, fim: null, parcelas: null, tipo: "Fixa", ordem: 1 },
    { id: 12, conta: "Luz", valor: 150, dia: 3, ativo: true, inicio: MES, fim: null, parcelas: null, tipo: "Fixa", ordem: 2 },
    { id: 13, conta: "Internet", valor: 100, dia: 15, ativo: true, inicio: MES, fim: null, parcelas: null, tipo: "Fixa", ordem: 3 },
  ];
  d.recurringPaid = [{ recurringId: 12, month: MES, pago: true }];
  d.bills = []; d.conversa = []; d.actions = []; d.fontes = []; d.categoriasProprias = []; d.regrasCategoria = [];
  delete d.separa; delete d.esperando; delete d.ultimaCompra; delete d.consultaPendente;
  d.nextId = 50;
});

describe("a conta que mudou de valor", () => {
  beforeEach(vazio);
  test("aumentou: muda o cadastro e não vira gasto", async () => {
    for (const [t, v] of [["a internet aumentou, agora é 125", 125], ["aumentaram a internet pra 130", 130], ["a internet subiu de 130 pra 140", 140], ["agora a internet custa 150", 150], ["daqui pra frente a internet é 155", 155]] as const) {
      await manda(t);
      assert.equal(await vale(13, MES), v, t);
    }
    assert.deepEqual(await gastos(), []);
  });
  test("a partir de janeiro: dezembro fica como está", async () => {
    for (const t of ["a partir de janeiro o aluguel é 1400", "mês que vem o aluguel sobe pra 1400", "o aluguel vai pra 1400 em janeiro"]) {
      await vazio();
      const r = await manda(t);
      assert.equal(await vale(11, MES), 1200, `${t} → ${r}`);
      assert.equal(await vale(11, JAN), 1400, `${t} → ${r}`);
      assert.equal(await vale(11, FEV), 1400, t);
      assert.deepEqual(await gastos(), [], t);
    }
  });
  test("desfazer devolve o valor de antes", async () => {
    await manda("a partir de janeiro o aluguel é 1400");
    await manda("desfazer");
    assert.equal(await vale(11, JAN), 1200);
  });
  test("mudar agora, com uma mudança já marcada para depois", async () => {
    await manda("a partir de janeiro o aluguel é 1400");
    await manda("aluguel agora é 1300");
    assert.equal(await vale(11, MES), 1300);
  });
  test("a de dezembro já está paga: o que foi pago não muda", async () => {
    const r = await manda("a luz agora é 180");
    assert.equal(await vale(12, MES), 150, r);
    assert.equal(await vale(12, JAN), 180, r);
    assert.match(r, /já está paga/);
  });
  test("pagar de novo com outro valor pergunta, e não soma duas vezes", async () => {
    assert.match(await manda("paguei a luz 180"), /já está paga, com R\$ 150,00.*luz veio 180/);
    assert.deepEqual(await gastos(), []);
  });
  test("o que não é uma conta dela é só o preço", async () => {
    assert.match(await manda("a gasolina subiu, agora é 6,50"), /só o preço/);
    assert.deepEqual(await gastos(), []);
  });
});

describe("o preço e a conta dita por extenso", () => {
  beforeEach(vazio);
  test("lê centavos, corrida, diária e a segunda sem o é", () => {
    const so = (t: string) => quantoE(t)?.map((x) => `${x.nome} ${x.valor}`).join(" | ") ?? null;
    assert.equal(so("a gasolina é 6,50"), "gasolina 6.5");
    assert.equal(so("o cinema é 40 e a pipoca 25"), "cinema 40 | pipoca 25");
    assert.equal(so("a diária do hotel é 220"), "diária do hotel 220");
        assert.equal(so("a partir de janeiro a natação é 99"), null);
  });
  test("a conta de luz é a Luz", async () => {
    assert.match(await manda("a conta de luz é 190"), /\*Luz\*.*já está paga/);
    assert.match(await manda("a conta de internet é 110"), /Internet/);
    assert.match(await manda("o aluguel é 1200 no pix"), /Aluguel/);
    assert.deepEqual(await gastos(), []);
  });
  test("a corrida pergunta se entrou ou se saiu", async () => {
    assert.match(await manda("a corrida é 25"), /recebe ou o que você paga/);
    assert.deepEqual(await gastos(), []);
  });
  test("conta de luz é a luz; número de conta não é dinheiro", () => {
    assert.equal(Boolean(numeroQueNaoEDinheiro("minha conta de internet é 110")), false);
    assert.equal(Boolean(numeroQueNaoEDinheiro("o celular é 1500")), false);
    assert.equal(Boolean(numeroQueNaoEDinheiro("minha conta termina em 4321")), true);
    assert.equal(Boolean(numeroQueNaoEDinheiro("meu celular termina em 4321")), true);
  });
});

describe("não comprei: qual compra", () => {
  beforeEach(vazio);
  test("é a que ela perguntou, e não a que já anotou", async () => {
    await manda("comprei um tênis de 200");
    await manda("posso comprar um tênis de corrida de 500?");
    const r = await manda("não comprei o tênis de corrida");
    assert.match(r, /não anotei nada/, r);
    assert.deepEqual(await gastos(), ["Tênis 200"]);
  });
  test("é a que anotou, quando é o nome dela", async () => {
    await manda("posso comprar um tênis de corrida de 500?");
    await manda("comprei uma jaqueta de 210");
    assert.match(await manda("não comprei a jaqueta, desisti"), /Apago o que anotei/);
    await manda("sim");
    assert.deepEqual(await gastos(), []);
  });
  test("o motivo não muda a resposta, e outra compra na frase muda", () => {
    assert.equal(desistiuDaCompra("na verdade não comprei, me arrependi", "Mesa", true), "nao");
    assert.equal(desistiuDaCompra("não comprei a mesa, desisti", "Mesa"), "nao");
    assert.equal(desistiuDaCompra("não gastei isso não", "Mesa", true), "nao");
    assert.equal(desistiuDaCompra("não comprei a mesa, comprei a cadeira", "Mesa", true), null);
  });
});

describe("como ela separa", () => {
  beforeEach(vazio);
  test("'o que é farmácia é da minha mãe' cria o grupo, e não é pergunta", () => {
    assert.notEqual(parseMessage("o que é farmácia é da minha mãe", HOJE)[0]?.kind, "explicar");
    assert.equal(parseMessage("o que é reserva?", HOJE)[0]?.kind, "explicar");
    for (const t of ["o que é farmácia é da minha mãe", "tudo que é pet é da minha filha", "tudo de padaria vai pro lanche das crianças"]) assert.ok(lerSeparacao(t, {}, true), t);
  });
  test("o que ela diz que é renda não vira grupo de gastos", () => {
    for (const t of ["tudo que é uber entra como renda", "tudo que é uber é minha renda", "o que entra de uber é meu salário"]) assert.equal(lerSeparacao(t, {}, true), null, t);
    assert.equal(lerFontesInteiro("tudo que é gasolina vai pro trabalho"), null);
  });
});

describe("o nome limpo", () => {
  const nome = (t: string) => (parseMessage(t, HOJE)[0] as { descricao?: string }).descricao;
  test("sai o que aponta, fica o nome de verdade", () => {
    assert.equal(nome("gastei 28 no bar do Ali"), "Bar do Ali");
    assert.equal(nome("um pastel aqui na feira 12"), "Pastel na feira");
    assert.equal(nome("gastei 60 no salão ali da Bia"), "Salão da Bia");
    assert.equal(nome("comprei um boné de 80 aqui"), "Boné");
  });
  test("o jeito de pagar não é o nome da compra", () => {
    assert.equal(nomeSemApontar("celular, parcelo ou pago à vista"), "Celular");
    assert.equal(nomeSemApontar("bicicleta de , compensa parcelar ou dar tudo"), "Bicicleta");
  });
});
