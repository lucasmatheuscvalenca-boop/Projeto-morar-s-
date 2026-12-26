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
import { lerFontesInteiro, lerQuemPagaAFonte } from "../src/lib/fontes";
import { eOutraConta } from "../src/lib/mesmaConta";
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

describe("conta parecida não é a mesma conta", () => {
  beforeEach(vazio);
  const nadaMudou = async (t: string) => {
    const r = await runText(t, { source: "whatsapp", today: HOJE, hora: 12 });
    assert.deepEqual([await vale(11, MES), await vale(11, JAN), await vale(12, JAN), await vale(13, JAN)], [1200, 1200, 150, 100], `${t} → ${limpo(r.reply)}`);
    assert.deepEqual(await gastos(), [], `${t} → ${limpo(r.reply)}`);
    assert.equal((await readDoc()).recurringPaid.length, 1, `${t} → ${limpo(r.reply)}`);
    return { texto: limpo(r.reply), botoes: (r as any).botoes ?? [] };
  };
  test("o aluguel do carro não muda, não paga e não apaga o aluguel da casa", async () => {
    for (const t of ["o aluguel do carro subiu, agora é 500", "o aluguel do carro é 500", "a partir de janeiro o aluguel do carro é 500", "mês que vem o aluguel do carro é 500", "aumentaram a luz do salão pra 300", "a luz do salão veio 90",
      "corrige aluguel do carro para 500", "paguei o aluguel do carro 500", "paguei a internet da minha mãe 80"]) {
      await vazio();
      const { texto } = await nadaMudou(t);
      assert.match(texto, /é a sua conta \*(?:Aluguel|Luz|Internet)\*.*ou é outra\?/, `${t} → ${texto}`);
    }
    assert.match((await nadaMudou("paguei o aluguel do carro")).texto, /é a sua conta/);
    assert.match((await nadaMudou("apaga a conta aluguel do carro")).texto, /Não achei essa conta/);
  });
  test("cada botão da pergunta faz o que diz", async () => {
    const { botoes } = await nadaMudou("o aluguel do carro subiu, agora é 500");
    assert.deepEqual(botoes.map((b: any) => b.titulo), ["É essa conta", "É outra conta", "Só comentei"]);
    assert.match(await manda(botoes[2].texto), /não mudei nada/);
    await manda(botoes[1].texto);
    const d = await readDoc();
    assert.deepEqual(d.recurring.map((r) => [r.conta, r.valor]).filter(([n]) => /aluguel/i.test(String(n))), [["Aluguel", 1200], ["Aluguel do carro", 500]]);
    // agora ela tem as duas: cada uma muda sozinha
    await manda("o aluguel do carro subiu, agora é 550");
    await manda("o aluguel subiu, agora é 1300");
    assert.deepEqual((await readDoc()).recurring.map((r) => [r.conta, r.valor]).filter(([n]) => /aluguel/i.test(String(n))), [["Aluguel", 1300], ["Aluguel do carro", 550]]);
    await vazio();
    await manda(botoes[0].texto);
    assert.equal(await vale(11, MES), 500);
  });
  test("o que não muda de que conta se fala segue direto", async () => {
    for (const [t, id, v] of [["o aluguel do apartamento subiu, agora é 1350", 11, 1350], ["a conta de luz agora é 210", 12, 210], ["a energia subiu, agora é 215", 12, 215], ["a internet da claro subiu, agora é 120", 13, 120], ["corrige aluguel para 1500", 11, 1500]] as const) {
      const r = await manda(t);
      assert.equal(await vale(id, JAN), v, `${t} → ${r}`);
    }
    assert.match(await manda("paguei a internet da claro"), /Paga: \*Internet\*/);
    assert.deepEqual(await gastos(), []);
  });
  test("eOutraConta", () => {
    for (const [dito, conta] of [["aluguel do carro", "Aluguel"], ["academia da minha filha", "Academia"], ["internet do celular", "Internet"]] as const) assert.equal(eOutraConta(dito, conta), true, dito);
    for (const [dito, conta] of [["luz de casa", "Luz"], ["energia", "Luz"], ["conta de luz", "Luz"], ["aluguel", "Aluguel da loja"], ["internet da claro", "Internet"], ["condomínio", "Cond."]] as const) assert.equal(eOutraConta(dito, conta), false, dito);
    // no pagamento, só estranha quando ela diz de quem é
    assert.equal(eOutraConta("escola do joão", "Escola", "dono"), false);
    assert.equal(eOutraConta("academia da minha filha", "Academia", "dono"), true);
    // o seguro já é do carro, e a escola já é do filho
    for (const [dito, conta] of [["seguro do carro", "Seguro"], ["escola da minha filha", "Escola"], ["prestação da moto", "Prestação"]] as const) for (const so of [undefined, "dono"] as const) assert.equal(eOutraConta(dito, conta, so), false, dito);
  });
});

describe("a conta do mês que vem e do ano que vem", () => {
  beforeEach(vazio);
  test("vale só dali em diante, e nunca vira gasto de hoje", async () => {
    for (const t of ["mês que vem o aluguel é 1400", "em janeiro o aluguel é 1400", "ano que vem o aluguel vai ser 1400", "o aluguel vai ser 1400 em janeiro", "o aluguel em janeiro vai ser 1400", "em janeiro o aluguel sobe pra 1400"]) {
      await vazio();
      const r = await manda(t);
      assert.deepEqual([await vale(11, MES), await vale(11, JAN), await vale(11, FEV)], [1200, 1400, 1400], `${t} → ${r}`);
      assert.deepEqual(await gastos(), [], t);
    }
  });
  test("a conta que ela ainda não tem: pergunta se é de todo mês ou só dessa vez", async () => {
    const r = await runText("mês que vem a escola é 900", { source: "whatsapp", today: HOJE, hora: 12 });
    assert.match(limpo(r.reply), /É de todo mês, ou só desta vez\?/);
    const b = (r as any).botoes;
    await manda(b[1].texto);
    await manda("dia 10");
    assert.deepEqual((await readDoc()).bills.map((x) => [x.conta, x.valor, x.month, x.dia, x.pago]), [["Escola", 900, JAN, 10, false]]);
    await vazio();
    await manda(b[0].texto);
    const e = (await readDoc()).recurring.find((x) => x.conta === "Escola");
    assert.deepEqual([e?.valor, String(e?.inicio).slice(0, 7)], [900, JAN]);
  });
  test("um mês que já passou não vai parar no ano que vem", async () => {
    assert.match(await manda("em novembro a luz é 200"), /agora em diante\?/);
    assert.equal(await vale(12, JAN), 150);
    await manda("a partir de novembro o aluguel é 1400");
    assert.equal(await vale(11, MES), 1400);
  });
  test("a parcela, o empréstimo e o dólar não viram gasto", async () => {
    for (const t of ["a parcela do carro subiu, agora é 800", "o empréstimo aumentou, agora é 300", "o dólar subiu, agora é 5,80", "a entrada do cinema subiu, agora é 40", "mês que vem é 1450"]) {
      const r = await manda(t);
      assert.deepEqual(await gastos(), [], `${t} → ${r}`);
      assert.doesNotMatch(r, /Anotado/, t);
    }
  });
  test("o motivo não atrapalha, e o valor pode vir antes do nome", async () => {
    await manda("o aluguel caiu pra 1100 porque negociei");
    assert.equal(await vale(11, MES), 1100);
    await manda("agora pago 1420 de aluguel");
    assert.equal(await vale(11, MES), 1420);
    assert.equal((await readDoc()).incomes.filter((i) => !i.auto && i.month === MES).length, 1);
    assert.match(await manda("a partir do dia 20 a internet é 130"), /já na conta deste mês, ou só na de janeiro\?/);
  });
  test("mudança já marcada para depois continua marcada", async () => {
    await manda("a partir de fevereiro a internet é 130");
    const r = await manda("a internet agora é 115");
    assert.deepEqual([await vale(13, MES), await vale(13, JAN), await vale(13, FEV)], [115, 115, 130], r);
    assert.match(r, /A partir de fevereiro, R\$ 130,00, como você já tinha dito/);
    await manda("desfazer");
    assert.deepEqual([await vale(13, MES), await vale(13, JAN), await vale(13, FEV)], [100, 100, 130]);
  });
  test("o salário do mês que vem é do salário, com o nome certo", async () => {
    await manda("em janeiro meu salário é 5500");
    const d = await readDoc();
    assert.deepEqual(d.incomes.filter((i) => !i.auto).map((i) => [i.descricao, i.ganhoManual, i.month]), [["Salário", 5000, MES], ["Salário", 5500, JAN]]);
  });
});

test("tudo que é uber é minha renda: é o que ela recebe; e é do trabalho: é como ela separa", () => {
  assert.deepEqual(lerQuemPagaAFonte("tudo que é uber é minha renda"), { nome: "Corridas", tambem: "uber" });
  assert.deepEqual(lerQuemPagaAFonte("o que é comissão é renda"), { nome: "Comissão", tambem: "comissão" });
  assert.equal(lerQuemPagaAFonte("tudo que é gasolina vai pro trabalho"), null);
});

test("corrige mercado para 50 não vira o gasto Corrige mercado", () => {
  assert.equal(parseMessage("corrige mercado para 50", HOJE)[0].kind, "corrigir");
  assert.equal(parseMessage("troca de óleo por 180", HOJE)[0].kind, "gasto");
  assert.equal((parseMessage("gastei 60 no Aqui Tem Pizza", HOJE)[0] as any).descricao, "Aqui Tem Pizza");
  assert.equal((parseMessage("recebi 200 do Paulo aqui", HOJE)[0] as any).de, "Paulo");
});

test("o preço que ela não pagou não é outro gasto", () => {
  for (const [t, v] of [["comprei uma tv em 12x de 200, à vista era 1900", 2400], ["comprei uma tv de 1900 à vista, era 2400 em 12x", 1900], ["comprei uma tv por 1900, parcelado era 2400", 1900], ["comprei um tênis por 200, era 300", 200]] as const)
    assert.deepEqual(parseMessage(t, HOJE).map((i: any) => [i.kind, i.valor]), [["gasto", v]], t);
  assert.equal(parseMessage("comprei uma tv 1900, o frete foi 50", HOJE).length, 2);
  for (const t of ["comprei uma tv de 1900 à vista", "comprei uma tv por 1900 a vista", "comprei uma tv à vista por 1900"]) assert.equal((parseMessage(t, HOJE)[0] as any).descricao, "Tv", t);
});

test("não comprei a bicicleta, depois do capacete de bicicleta: é a bicicleta que ela perguntou", async () => {
  await vazio();
  await manda("posso comprar uma bicicleta de 700?");
  await manda("comprei um capacete de bicicleta de 90");
  assert.match(await manda("não comprei a bicicleta"), /R\$ 700,00/);
  assert.deepEqual(await gastos(), ["Capacete de bicicleta 90"]);
});

test("não comprei a bicicleta, com a bicicleta e o capacete anotados: apaga a bicicleta", async () => {
  await vazio();
  await manda("comprei uma bicicleta 800");
  await manda("capacete da bicicleta 90");
  assert.match(await manda("não comprei a bicicleta"), /Apago o que anotei \(\*Bicicleta · R\$ 800,00\*\)/);
  await manda("sim");
  assert.deepEqual(await gastos(), ["Capacete da bicicleta 90"]);
  // o último anotado continua saindo pelo nome dele
  await manda("comprei uma bicicleta 800");
  assert.match(await manda("não comprei a bicicleta"), /Bicicleta/);
  await manda("sim");
  assert.deepEqual(await gastos(), ["Capacete da bicicleta 90"]);
});

test("conta parecida não é a mesma: o que ela disse a mais e o que o nome tem de diferente", () => {
  const outra = [["a parcela do carro", "Seguro do carro"], ["o financiamento do carro", "Aluguel do carro"], ["a prestação da moto", "Seguro da moto"], ["o plano da vivo", "Plano de saúde"], ["o empréstimo do nubank", "Empréstimo do Itaú"], ["o seguro da casa", "Seguro do carro"], ["o financiamento da casa", "Financiamento do carro"], ["o aluguel da casa", "Aluguel da loja"], ["o aluguel da maquininha", "Aluguel"], ["o aluguel da outra casa", "Aluguel"], ["o aluguel do seu carro", "Aluguel"], ["a internet da claro", "Internet Vivo"], ["o carro", "Seguro do carro"]];
  for (const [a, b] of outra) assert.equal(eOutraConta(a, b), true, `${a} | ${b}`);
  const mesma = [["o aluguel deste mês", "Aluguel"], ["nosso aluguel", "Aluguel"], ["o aluguel do ap", "Aluguel"], ["o aluguel do seu joão", "Aluguel"], ["a internet daqui de casa", "Internet"], ["a energia elétrica", "Luz"], ["a luz da celesc", "Luz"], ["a internet da brisanet", "Internet 500 mega"], ["o plano da unimed", "Plano de saúde"], ["o seguro da porto", "Seguro do carro"], ["a parcela do carro", "Financiamento do carro"], ["a parcela do seguro", "Seguro do carro"], ["a luz da casa", "Luz Enel"], ["a escola", "Escola do João"], ["condomínio", "Cond"]];
  for (const [a, b] of mesma) assert.equal(eOutraConta(a, b), false, `${a} | ${b}`);
});

test("dinheiro que entra, dívida, limite e cotação não viram conta a pagar", async () => {
  await vazio();
  await manda("salário 2800 dia 5");
  await manda("aluguel 1300 dia 10");
  const antes = await gastos();
  for (const t of ["em janeiro a comissão é 1500", "a comissão subiu, agora é 1500", "o décimo terceiro subiu, agora é 1000", "minha dívida subiu, agora é 3000", "o limite do cartão subiu, agora é 5000", "o euro foi pra 6,40"]) {
    assert.doesNotMatch(await manda(t), /É de todo mês, ou só desta vez/, t);
    assert.deepEqual(await gastos(), antes, t);
  }
});

test("duas contas com o mesmo começo: pergunta qual delas; a mudança marcada para depois continua valendo", async () => {
  await vazio();
  await manda("escola do joão 600 todo dia 7");
  await manda("escola da ana 500 todo dia 7");
  assert.match(await manda("a escola subiu, agora é 700"), /Qual delas: \*Escola do joão\*.*\*Escola da ana\*/);
  assert.match(await manda("escola da ana agora é 700"), /Escola da ana\*: R\$ 500,00 → \*R\$ 700,00/);
  await manda("internet 100 todo dia 15");
  await manda("a partir de fevereiro a internet é 130");
  assert.match(await manda("em janeiro a internet é 120"), /A partir de fevereiro, R\$ 130,00, como você já tinha dito/);
});

test("o salário de quem é? o dela muda; o da esposa entra à parte; o da empregada é conta a pagar", async () => {
  const ganhos = async () => (await readDoc()).incomes.filter((i) => i.month === MES && i.tipo === "Fixo" && !i.auto).map((i) => `${i.descricao} ${i.ganhoManual}`).sort();
  await vazio();
  await manda("salário 2800 dia 5");
  await manda("meu salário da padaria subiu, agora é 3000");
  assert.deepEqual(await ganhos(), ["Salário 3000"]);
  for (const t of ["o salário da minha esposa subiu, agora é 2000", "o salário da minha esposa agora é 2200", "muda o salário da minha esposa para 2400"]) await manda(t);
  assert.deepEqual(await ganhos(), ["Salário 3000", "Salário da esposa 2400"]);
  assert.match(await manda("o salário da minha esposa aumentou 200"), /não é o seu salário/);
  assert.match(await manda("o salário da empregada subiu, agora é 1600"), /Empregada\*, R\$ 1\.600,00: não achei nas suas contas/);
  await manda("empregada 1500 dia 5 todo mês");
  assert.match(await manda("o salário da empregada subiu, agora é 1600"), /Empregada\*: R\$ 1\.500,00 → \*R\$ 1\.600,00/);
  assert.deepEqual(await ganhos(), ["Salário 3000", "Salário da esposa 2400"]);
});

test("a bolsa, a pensão e a consultoria que entram mudam no ganho, e nunca viram conta a pagar", async () => {
  await vazio();
  await manda("recebo pensão das crianças 700 todo dia 10");
  await manda("recebo consultoria 900 todo dia 10");
  await manda("a pensão das crianças subiu, agora é 800");
  await manda("a consultoria subiu, agora é 1000");
  const d = await readDoc();
  assert.deepEqual(d.incomes.filter((i) => i.month === MES && !i.auto && i.descricao !== "Salário").map((i) => i.ganhoManual).sort(), [1000, 800]);
  const contas = d.recurring.length;
  await manda("minha bolsa do estágio subiu, agora é 900");
  assert.match(await manda("em janeiro a rescisão é 900"), /entra para você ou sai\?/);
  assert.equal((await readDoc()).recurring.length, contas);
});

test("outro dono no nome é outra conta; multa, juros e quem fornece não são", () => {
  const outra = [["o seguro da moto", "Seguro do carro"], ["o financiamento da moto", "Financiamento do carro"], ["a escola da minha filha", "Escola do João"], ["a faculdade do meu filho", "Faculdade da Ana"], ["a ração do gato", "Ração do cachorro"], ["o financiamento da casa", "Consórcio da casa"]];
  for (const [a, b] of outra) assert.equal(eOutraConta(a, b), true, `${a} | ${b}`);
  const mesma = [["o seguro do carro", "Seguro Porto"], ["a escola da minha filha", "Escola"], ["a escola", "Escola do João"], ["a parcela da casa", "Consórcio da casa"], ["a luz com multa", "Luz"], ["o aluguel com atraso", "Aluguel"], ["o aluguel com iptu", "Aluguel"], ["a luz da cpfl paulista", "Luz"], ["a internet do provedor", "Internet"]];
  for (const [a, b] of mesma) assert.equal(eOutraConta(a, b), false, `${a} | ${b}`);
});

test("com o seguro e o financiamento do carro, a parcela paga é a do financiamento", async () => {
  await vazio();
  await manda("seguro do carro 180 dia 12 todo mês");
  await manda("financiamento do carro 700 dia 8 todo mês");
  assert.match(await manda("paguei a parcela do carro 700"), /Paga: \*Financiamento do carro\*/);
});

test("multa, IPTU e taxa não mudam a conta principal, e o salário da secretaria é o dela", async () => {
  const outra = [["a multa do aluguel", "Aluguel"], ["o iptu da casa", "Financiamento da casa"], ["o iptu do apartamento", "Parcela do apartamento"], ["a multa do carro", "Financiamento do carro"], ["a taxa da escola", "Escola do João"], ["o consórcio da moto", "Consórcio da casa"], ["o plano da amil", "Plano de saúde Unimed"], ["o empréstimo da casa", "Empréstimo do Itaú"]];
  for (const [a, b] of outra) assert.equal(eOutraConta(a, b), true, `${a} | ${b}`);
  const mesma = [["o iptu da casa", "IPTU"], ["o iptu", "IPTU da casa"], ["a taxa do condomínio", "Condomínio"], ["a luz com multa e juros", "Luz"], ["a parcela do apartamento", "Financiamento da casa"], ["a luz da casa", "Luz Enel"]];
  for (const [a, b] of mesma) assert.equal(eOutraConta(a, b), false, `${a} | ${b}`);
  await vazio();
  for (const t of ["a multa do aluguel é 130", "em janeiro a multa do aluguel é 130", "o iptu da casa subiu, agora é 210", "a multa da luz veio 12", "paguei a multa do aluguel 130"]) await manda(t);
  assert.deepEqual([await vale(11, MES), await vale(11, JAN), await vale(12, MES), await vale(13, JAN)], [1200, 1200, 150, 100]);
  await manda("meu salário da secretaria subiu, agora é 5200");
  assert.equal((await readDoc()).incomes.find((i) => i.id === 1)!.ganhoManual, 5200);
  await manda("escola do joão 600 dia 10 todo mês");
  assert.match(await manda("paguei a escola do meu filho"), /Paga: \*Escola do joão\*/);
});

test("aluguel com IPTU, luz com multa e taxa de luz são a própria conta, com um valor a mais", async () => {
  for (const [a, b] of [["aluguel mais o iptu", "Aluguel"], ["aluguel e iptu", "Aluguel"], ["aluguel + iptu", "Aluguel"], ["luz com multa + juros", "Luz"], ["aluguel com condomínio e iptu", "Aluguel"], ["academia, com a matrícula", "Academia"], ["taxa de luz", "Luz"], ["taxa da academia", "Academia"]])
    for (const so of [undefined, "dono"] as const) assert.equal(eOutraConta(a, b, so), false, `${a} | ${b}`);
  for (const [a, b] of [["multa e os juros do aluguel", "Aluguel"], ["taxa extra do condomínio", "Condomínio"], ["taxa de matrícula da academia", "Academia"], ["multa do iptu", "IPTU"]]) assert.equal(eOutraConta(a, b), true, `${a} | ${b}`);
  await vazio();
  assert.match(await manda("o aluguel com multa foi 1250"), /\*Aluguel\* está nas suas contas deste mês.*são o pagamento dela/);
  assert.match(await manda("sim"), /Paga: \*Aluguel\*/);
  assert.match(await manda("paguei a taxa da internet mais multa 105"), /Paga: \*Internet\* · R\$ 105,00/);
  assert.deepEqual((await readDoc()).bills.filter((b) => /multa|taxa/i.test(b.conta)), []);
});
