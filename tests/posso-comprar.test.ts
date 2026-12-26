// "posso comprar um PS5 de 3.500?": o melhor jeito para a pessoa, com o que entra e o que sai, em que datas. E as
// continuações ("e em 10x?"), a parcela de todo mês e o nome da compra. Dados inventados.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { textoDoCoordenador, type ContextoCoord } from "../src/lib/coordenador";
import { continuaCompra, lerPedidoCoordenador } from "../src/lib/coordenadorPedido";
import { lerPerguntaConsultor, soQuerSaberComo } from "../src/lib/consultorPedido";
import { lerCompraNaDuvida } from "../src/lib/compraNaDuvida";
import { linhasAte, livreEm, possoComprar } from "../src/lib/possoComprar";
import type { Movimento } from "../src/lib/agendaDinheiro";

const T = "2026-12-12";
const meses = (sobra: number[], renda = 5200, guardar = 0) =>
  sobra.map((s, i) => {
    const n = i + 1;
    return { key: `2027-${String(n).padStart(2, "0")}`, rotulo: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][i], renda, guardar, sobra: s, parcelas: 0 };
  });
const ctx = (over: Partial<ContextoCoord> = {}): ContextoCoord => ({
  atual: "2026-12", meses: meses(Array(12).fill(1200)), livreHoje: 400, rendaAtual: 5200, diasAteFim: 20, guardado: 0, custoMes: 3400, mesesReserva: 6,
  metas: [], dividas: [], parceladas: [], cdiAno: 0.14, jurosRecentes: false, rendaIrregular: false, ...over,
});
/** 400 hoje, contas dia 15 e 20, comissão que varia dia 20, salário dia 5, contas de janeiro. */
const movimentos: Movimento[] = [
  { data: "2026-12-15", nome: "Internet", valor: -100 },
  { data: "2026-12-18", nome: "Academia", valor: -90 },
  { data: "2026-12-20", nome: "Comissão", valor: 650, varia: true },
  { data: "2026-12-22", nome: "Luz", valor: -180 },
  { data: "2027-01-05", nome: "Salário", valor: 5200 },
  { data: "2027-01-10", nome: "Aluguel", valor: -2000 },
  { data: "2027-01-20", nome: "Comissão", valor: 650, varia: true },
  { data: "2027-02-05", nome: "Salário", valor: 5200 },
  { data: "2027-02-10", nome: "Aluguel", valor: -2000 },
  { data: "2027-03-05", nome: "Salário", valor: 5200 },
];
const agenda = (diaADia: number | null = 900) => ({ hoje: T, base: 770, movimentos, ate: "2027-03-31", diaADia, fatura: null });
const ps5 = { preco: 2500, descricao: "PS5", vezes: null, consumo: false };

describe("o melhor jeito", () => {
  test("falta pouco: espera até o dia em que o dinheiro cai, com as datas e a saída para quem não pode esperar", () => {
    const r = possoComprar(ps5, ctx({ agenda: agenda() }));
    assert.equal(r.cartao.veredito, "Espere até 5 de janeiro e pague à vista.");
    assert.equal(r.cartao.lados![0].rotulo, "À vista em 5 de janeiro");
    assert.match(r.cartao.lados![1].rotulo, /^Em \d+x agora$/);
    assert.deepEqual(r.cartao.agenda!.linhas.map((l) => [l.quando, l.nome, l.valor]), [
      ["15/12 a 18/12", "Internet e academia", -190], ["20/12", "Comissão", 650], ["22/12", "Luz", -180], ["5/1", "Salário", 5200],
    ]);
    assert.match(r.cartao.porque[0], /^O salário cai no dia 5\. Com isso, as contas ficam pagas e o PS5 cabe\.$/);
    assert.ok(r.cartao.porque.some((p) => /900,00 por mês para o seu dia\sa\sdia/.test(p)));
    assert.equal(r.botoes[0].texto, "me lembre de comprar o PS5 dia 5 de janeiro");
    assert.match(textoDoCoordenador(r.cartao), /• 20\/12: Comissão, \+R\$\s650,00/);
  });

  test("o dinheiro que varia entra pelo valor dos meses fracos, e isso é dito", () => {
    const r = possoComprar({ ...ps5, preco: 500 }, ctx({ agenda: agenda(300), livreHoje: 100 }));
    assert.equal(r.cartao.veredito, "Espere até 20 de dezembro e pague à vista.");
    assert.match(r.cartao.porque[0], /^A comissão cai perto do dia 20: contei só R\$\s650,00, o valor dos meses fracos/);
  });

  test("sobra para as contas e para o dia a dia: pode à vista hoje", () => {
    const r = possoComprar({ ...ps5, preco: 800, descricao: "Tênis" }, ctx({ livreHoje: 2000, agenda: { ...agenda(), base: 2400 } }));
    assert.equal(r.cartao.veredito, "Cabe: pode comprar à vista hoje.");
    assert.deepEqual(r.cartao.lados!.map((l) => l.valor), [2000, 1200]);
    assert.equal(r.botoes[0].texto, "gastei 800 tênis");
    assert.ok(r.cartao.porque.some((p) => /continua cabendo/.test(p)));
  });

  test("cabe no papel, mas come o dia a dia: espera o dinheiro que cai logo", () => {
    const r = possoComprar({ ...ps5, preco: 300, descricao: "Tênis" }, ctx({ livreHoje: 450, agenda: agenda() }));
    assert.match(r.cartao.veredito, /^Espere até /);
  });

  test("longe demais para esperar e a parcela cabe com folga: parcela sem juros, e quando não compensa", () => {
    const r = possoComprar({ ...ps5, preco: 9000, descricao: "Notebook" }, ctx({ meses: meses(Array(12).fill(2200)), agenda: { ...agenda(), fatura: { cartao: "Nubank", vence: "2027-01-03" } } }));
    // em 10x a parcela levaria mais de 40% do que sobra: 12x fica leve, e a loja que só faz 10x também serve
    assert.equal(r.cartao.veredito, "Parcele em 12x, se for sem juros.");
    assert.match(r.cartao.porque[0], /A primeira cai na fatura do Nubank, dia 3 de janeiro/);
    assert.match(r.cartao.porque[1], /^Se a loja só fizer até 10x, também cabe: R\$\s900,00 por mês\.$/);
    assert.ok(r.cartao.porque.length === 2 || /^Com juros não compensa/.test(r.cartao.porque[2]));
    assert.equal(r.cartao.lados![0].forte, true);
  });

  test("a parcela só cabe guardando menos: diz isso, em vez de falar em vermelho", () => {
    const r = possoComprar({ ...ps5, preco: 3500 }, ctx({ meses: meses(Array(12).fill(250), 2800, 840), livreHoje: 200 }));
    assert.match(r.cartao.veredito, /^Agora aperta\. O melhor é em .+, à vista\.$/);
    assert.ok(r.cartao.porque.some((p) => /você guardaria R\$\s388,89 a menos por mês até setembro/.test(p)), r.cartao.porque.join(" | "));
    assert.ok(!JSON.stringify(r.cartao).includes("vermelho"));
  });

  test("reserva cheia: usa o guardado; reserva curta com parcela folgada: não mexe nela", () => {
    const cheia = possoComprar({ ...ps5, preco: 3000 }, ctx({ guardado: 30000 }));
    assert.equal(cheia.cartao.veredito, "Compre à vista, com o guardado.");
    const curta = possoComprar({ ...ps5, preco: 3000 }, ctx({ guardado: 8000 }));
    assert.equal(curta.cartao.veredito, "Parcele em 7x, se for sem juros.");
    assert.ok(curta.cartao.porque.includes("Assim você não mexe na sua reserva."));
  });

  test("não cabe de jeito nenhum: diz até quanto caberia", () => {
    const r = possoComprar({ ...ps5, preco: 40000, descricao: "Carro", vezes: 12 }, ctx({ meses: meses(Array(12).fill(700)) }));
    assert.equal(r.cartao.veredito, "Agora não cabe, nem parcelado.");
    assert.ok(r.cartao.porque.some((p) => /Hoje caberia algo de até uns R\$\s[\d.]+,00, em 10x sem juros/.test(p)), r.cartao.porque.join(" | "));
    const zero = possoComprar({ ...ps5, preco: 14999.9, vezes: 12 }, ctx({ meses: meses(Array(12).fill(50)), livreHoje: -150 }));
    assert.equal(zero.cartao.lados!.at(-1)!.sub, "todos os meses ficam no vermelho");
  });

  test("dívida com juros de cartão vem antes da compra que pode esperar", () => {
    const divida = { id: "a", nome: "Cartão Nubank", saldo: 1500, juros: 0.12, em: "2026-12-01" };
    const r = possoComprar(ps5, ctx({ agenda: agenda(), dividas: [divida] }));
    assert.equal(r.cartao.veredito, "Primeiro o cartão Nubank, depois o PS5.");
    assert.equal(r.cartao.lados![0].valor, 180);
    // a dívida barata (consignado) não trava
    assert.match(possoComprar(ps5, ctx({ agenda: agenda(), dividas: [{ ...divida, juros: 0.018 }] })).cartao.veredito, /^Espere/);
  });

  test("todo mês: cabe, pesa, só guardando menos, ou não cabe", () => {
    const m = (preco: number, over = {}, descricao = "Curso") => possoComprar({ preco, descricao, vezes: null, consumo: false, mensal: true }, ctx(over)).cartao;
    assert.equal(m(250).veredito.replace(/\s/g, " "), "Cabe: R$ 250,00 por mês.");
    assert.equal(m(1000, { meses: meses(Array(12).fill(1800), 3000) }).veredito, "Cabe, mas pesa na sua renda.");
    const menos = m(250, { meses: meses(Array(12).fill(245), 2800, 840) });
    assert.equal(menos.veredito, "Cabe, se você guardar menos.");
    assert.deepEqual([menos.lados![1].valor, menos.meses], [550, undefined]);
    assert.equal(m(900, { meses: meses(Array(12).fill(300), 5200) }).veredito, "Hoje não cabe no seu mês.");
  });
});

describe("as datas", () => {
  test("o livre de cada dia olha as contas dos 35 dias seguintes", () => {
    const l = livreEm(ctx({ agenda: agenda(0) }));
    assert.equal(l[0].data, T);
    // hoje: 770 − 100 − 90 = 580 é o ponto mais baixo antes do próximo dinheiro
    assert.equal(l[0].livre, 580);
    assert.equal(l.find((x) => x.data === "2027-01-05")!.entrada!.nome, "Salário");
    assert.deepEqual(livreEm(ctx()), []);
  });

  test("muita coisa até lá cabe em seis linhas, sem perder nenhum valor", () => {
    const muitos: Movimento[] = Array.from({ length: 24 }, (_, i) => ({ data: `2026-12-${String(i + 5).padStart(2, "0")}`, nome: i % 2 ? `Conta ${i}` : `Ganho ${i}`, valor: i % 2 ? -10 : 30 }));
    const l = linhasAte(muitos, "2026-12-05", "2026-12-31");
    assert.ok(l.length <= 6, String(l.length));
    assert.equal(l.reduce((a, x) => a + (x.valor ?? 0), 0), 12 * 30 - 12 * 10);
  });
});

describe("o que a pessoa escreve", () => {
  test("cada jeito de perguntar por uma compra", () => {
    const c = (preco: number, descricao: string, vezes: number | null = null, mensal = false) => ({ tipo: "comprar", preco, descricao, vezes, ...(mensal ? { mensal: true } : {}) });
    for (const [t, esperado] of [
      ["posso comprar um ps5 de 3500?", c(3500, "PS5")],
      ["quero um PS5 de 3.500, melhor à vista ou parcelado?", c(3500, "PS5")],
      ["to querendo um sofá de 1800", c(1800, "Sofá")],
      ["será que dá pra comprar um iphone 15 de 4200 em 12x?", c(4200, "Iphone 15", 12)],
      ["queria uma viagem de 5 mil", c(5000, "Viagem")],
      ["dá pra assumir uma parcela de 600 de carro?", c(600, "Carro", null, true)],
      ["consigo pagar um curso de 250 por mês?", c(250, "Curso", null, true)],
    ] as const) assert.deepEqual(lerPedidoCoordenador(t, T), esperado, t);
    for (const t of ["quero um resumo de 2026", "quero uma meta de 500 por mês", "to querendo um empréstimo de 5000", "posso pagar 300 da dívida?", "comprei um ps5 de 3500"]) assert.notEqual(lerPedidoCoordenador(t, T)?.tipo, "comprar", t);
  });

  test("dívida não vira compra", () => {
    for (const t of ["tenho uma dívida de 3 mil no cartão, o que eu faço?", "empréstimo de 5000, pego?", "to devendo 800, e agora?"]) assert.equal(lerCompraNaDuvida(t, T), null, t);
  });

  test("a continuação usa a última compra", () => {
    const u = { preco: 3500, descricao: "PS5", vezes: null };
    assert.deepEqual(continuaCompra("e em 10x?", u), { tipo: "comprar", preco: 3500, descricao: "PS5", vezes: 10 });
    assert.deepEqual(continuaCompra("e se for 3.000?", u), { tipo: "comprar", preco: 3000, descricao: "PS5", vezes: null });
    assert.deepEqual(continuaCompra("e se eu parcelar em 6 vezes", u), { tipo: "comprar", preco: 3500, descricao: "PS5", vezes: 6 });
    assert.deepEqual(continuaCompra("e à vista?", { ...u, vezes: 10 }), { tipo: "comprar", preco: 3500, descricao: "PS5", vezes: null, soVista: true });
    // sem dizer em quantas, o app escolhe o número: não é mais sempre 10x
    assert.deepEqual(continuaCompra("e parcelado?", u), { tipo: "comprar", preco: 3500, descricao: "PS5", vezes: null, parcelado: true });
    for (const t of ["padaria 14", "gastei 30 no mercado", "3000", "e o aluguel?", "e a luz 180"]) assert.equal(continuaCompra(t), false, t);
  });

  test("o nome: sigla com número, modelo com número, e o preço fora dele", () => {
    for (const [t, nome] of [["ps5 de 3500", "PS5"], ["playstation 5 por 3.500", "Playstation 5"], ["tv de 2 mil", "TV"], ["geladeira nova de 3.500", "Geladeira nova"], ["celular de 2.000 em 10x", "Celular"]] as const) assert.equal(lerPerguntaConsultor(t).descricao, nome, t);
    const p = (t: string) => soQuerSaberComo(t, lerPerguntaConsultor(t));
    assert.equal(p("quero um ps5 de 3500, melhor à vista ou parcelado?"), true);
    assert.equal(p("ps5 de 3500: parcelo ou à vista?"), false);
    assert.equal(p("quero um ps5 de 3500 em 10x ou 3200 no pix?"), false);
  });
});

test("o que ela já guardou, os dois preços da loja e o que não dá para esperar entram na conta", () => {
  const le = (t: string) => { const p = lerPedidoCoordenador(t, T); assert.ok(p && p.tipo === "comprar", t); return p; };
  assert.equal(le("tenho 1000 guardado, posso comprar um sofá de 1600?").jaTem, 1000);
  assert.equal(le("posso financiar um carro de 35 mil em 48x de 1100?").custa, 35000);
  assert.equal(le("eh pra eu comprar ou nao uma tv de 1800").preco, 1800);
  for (const t of ["e se eu receber 2 mil de comissão?", "posso apostar 100 no tigrinho?", "e se eu usar o 13?"]) assert.equal(lerPedidoCoordenador(t, T), null, t);
  const apertado = ctx({ livreHoje: 0, meses: meses(Array(12).fill(-200), 2000), rendaAtual: 2000, custoMes: 2200 });
  const texto = (o: Partial<Parameters<typeof possoComprar>[0]>, c = apertado) => textoDoCoordenador(possoComprar({ preco: 80, descricao: "Remédio", vezes: null, consumo: false, ...o }, c).cartao!).replace(/\u00a0/g, " ");
  assert.match(texto({}), /saúde vem primeiro/);
  assert.match(texto({ preco: 1800, descricao: "Geladeira", vezes: 10 }), /menor parcela/);
  assert.doesNotMatch(texto({ preco: 1800, descricao: "Videogame", vezes: 10 }), /menor parcela/);
});
