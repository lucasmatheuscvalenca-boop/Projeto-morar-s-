// O coordenador do mês: meta com prazo, sair das dívidas, onde usar o dinheiro extra, a reserva e "posso comprar?".
// As contas são feitas com o plano da pessoa, sem o Claude. Tudo com valores de exemplo.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coordenador-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

import { andamentoDasDividas, distribuir, emMeses, feminino, nomeCurto, ondeUsarExtra, ordemDasDividas, pedidoCriarMeta, planoDaMeta, planoDeSaida, possoComprar, quitar, situacaoReserva, textoDoCoordenador, type ContextoCoord, type RespostaCoord } from "../src/lib/coordenador";
import { lerPedidoCoordenador, lerPrazo } from "../src/lib/coordenadorPedido";
import { linhasNaLargura } from "../src/lib/larguraLetras";

const T = "2026-12-12";
const ROT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** Doze meses de 2027: entra 5.200, guarda 600, sobra 900 (fevereiro aperta com o IPVA). */
const meses = (sobras: number[]) =>
  sobras.map((s, i) => ({ key: `2027-${String(i + 1).padStart(2, "0")}`, rotulo: ROT[i], renda: 5200, guardar: 600, sobra: s, parcelas: 0, ...(i === 1 ? { motivo: "IPVA" } : {}) }));
const ctx = (over: Partial<ContextoCoord> = {}): ContextoCoord => ({
  atual: "2026-12",
  meses: meses([900, 200, 900, 900, 900, 900, 900, 900, 900, 900, 900, 900]),
  livreHoje: 1200,
  rendaAtual: 5200,
  diasAteFim: 19,
  guardado: 4000,
  custoMes: 3400,
  mesesReserva: 6,
  metas: [],
  dividas: [
    { id: "a", nome: "Empréstimo", saldo: 4000, juros: 0.03, parcela: 400, em: "2026-12-01" },
    { id: "b", nome: "Cartão Nubank", saldo: 1500, juros: 0.12, em: "2026-12-01" },
  ],
  parceladas: [{ nome: "Geladeira", parcela: 250, restantes: 6 }],
  cdiAno: 0.1415,
  jurosRecentes: false,
  rendaIrregular: false,
  ...over,
});
const ok = (r: RespostaCoord | { erro: string }): RespostaCoord => {
  assert.ok(!("erro" in r), "erro" in r ? r.erro : "");
  return r as RespostaCoord;
};
const titulos = (r: RespostaCoord) => r.botoes.map((b) => b.titulo);

describe("as contas", () => {
  test("distribuir enche os meses com folga e diz quando não dá", () => {
    assert.deepEqual(distribuir(900, [500, 500, 500]), [300, 300, 300]);
    // o mês apertado leva só o que cabe; os outros completam
    assert.deepEqual(distribuir(900, [500, 100, 500]), [400, 100, 400]);
    assert.equal(distribuir(2000, [500, 100, 500]), null);
  });

  test("quitar: quantos meses e quanto de juros; pagamento menor que os juros nunca acaba", () => {
    const q = quitar(1500, 0.12, 400)!;
    assert.equal(q.meses, 6);
    // 5 parcelas de 400 e a última de uns 115: perto de 615 de juros
    assert.ok(q.juros > 580 && q.juros < 650, String(q.juros));
    assert.equal(quitar(1500, 0.12, 150), null);
  });

  test("os textos pequenos: meses, gênero e o botão de criar meta", () => {
    assert.equal(emMeses(0.8), "0,8 mês");
    assert.equal(emMeses(2.5), "2,5 meses");
    assert.equal(feminino("Fatura do cartão"), true);
    assert.equal(feminino("Cartão Nubank"), false);
    assert.equal(feminino("IPVA"), false, "sigla é masculina");
    assert.equal(pedidoCriarMeta("Viagem", 5000, "2027-07", "2026-12"), "criar meta: Viagem, R$ 5000 até julho");
    // depois de 12 meses, o nome do mês seria lido como o do ano que vem: vai em meses
    assert.equal(pedidoCriarMeta("Carro", 20000, "2028-10", "2026-12"), "criar meta: Carro, R$ 20000 até 22 meses");
  });
});

describe("meta com prazo", () => {
  test("dá: quanto por mês, o mês que aperta guarda menos, e o botão cria a meta", () => {
    const r = ok(planoDaMeta({ nome: "Viagem", alvo: 5000, prazo: "2027-07" }, ctx()));
    assert.equal(r.cartao.tom, "bom");
    assert.match(r.cartao.veredito, /^Dá: R\$ 787,00 por mês, menos em fevereiro\.$/);
    assert.ok(r.cartao.porque.some((p) => /por causa do IPVA/.test(p)), "o IPVA é masculino");
    assert.equal(r.botoes[0].texto, "criar meta: Viagem, R$ 5000 até julho");
    assert.match(r.cartao.aviso, /A decisão é sua/);
  });

  test("não cabe: acha o primeiro prazo que dá e mostra o que cabe até o pedido", () => {
    const r = ok(planoDaMeta({ nome: "Carro", alvo: 20000, prazo: "2027-03" }, ctx()));
    assert.equal(r.cartao.tom, "atencao");
    assert.match(r.cartao.veredito, /^Até março não cabe\. Até outubro de 2028, dá\.$/);
    assert.equal(r.botoes[0].texto, "criar meta: Carro, R$ 20000 até 22 meses");
  });

  test("prazo que já passou: explica com um exemplo", () => {
    const r = planoDaMeta({ nome: "Viagem", alvo: 5000, prazo: "2026-12" }, ctx());
    assert.ok("erro" in r);
  });
});

describe("sair das dívidas", () => {
  test("a mais cara primeiro, o parcelado sem juros corre, e o aviso de quando os juros passam do que se paga", () => {
    const r = ordemDasDividas(ctx());
    assert.match(r.cartao.veredito, /^Sem dívidas em [a-zç]+(?: de \d{4})?\.$/, "a data em que a última acaba é a resposta");
    assert.deepEqual(r.cartao.lista!.map((l) => l.nome), ["Cartão Nubank", "Empréstimo", "Geladeira"]);
    assert.equal(r.cartao.lista![0].destaque, true);
    assert.match(r.cartao.lista![2].sub, /sem juros: deixe correr/);
    assert.ok(r.cartao.porque.some((p) => /R\$ 180,00 por mês/.test(p)));
    assert.deepEqual(titulos(r), ["Mudar as dívidas", "Minha reserva", "Ver tudo que eu faço"]);
  });

  test("o plano: o mês em que cada uma acaba, a que acaba passa a parcela para a próxima e a parcela fora das contas sai do que sobra", () => {
    const doze = ctx({ meses: meses(Array(12).fill(900)) });
    const p = planoDeSaida(doze)!;
    assert.equal(p.extra, 450, "metade do que dá para separar no mês");
    assert.deepEqual(p.ordem.map((d) => d.nome), ["Cartão Nubank", "Empréstimo"]);
    assert.ok(p.ordem[0].acaba! < p.ordem[1].acaba!, "a mais cara acaba primeiro");
    assert.equal(p.fim, p.ordem[1].acaba);
    // sozinho, na parcela de 400, o empréstimo vai até janeiro de 2028; com o plano, bem antes
    const so = planoDeSaida({ ...doze, dividas: [doze.dividas[0]] })!;
    assert.equal(so.semPlano.fim, "2028-01");
    assert.ok(so.fim! < "2027-07" && so.juros < so.semPlano.juros);
    // a parcela que ainda não está nas contas do mês sai do que sobra antes de pôr a mais
    assert.equal(planoDeSaida({ ...doze, dividas: [{ ...doze.dividas[0], nasContas: false }] })!.extra, 250);
    // o que se deve só diminui com o plano, e o que já saiu aparece na barra
    assert.equal(andamentoDasDividas(doze.dividas), null, "ainda não andou");
    const anda = andamentoDasDividas([{ ...doze.dividas[0], saldo: 2000, comeco: 4000 }], [{ nome: "Cartão", comeco: 1000, em: "2026-12-01" }])!;
    assert.equal(anda.quitadas, 1);
    assert.equal(anda.parte, 0.6);
  });

  test("os juros maiores que o pagamento e sem sobra: não promete data", () => {
    const apertado = ctx({ meses: meses(Array(12).fill(0)).map((m) => ({ ...m, guardar: 0 })), dividas: [{ id: "x", nome: "Cheque especial", saldo: 6000, juros: 0.12, parcela: 300, em: "2026-12-01" }] });
    assert.equal(planoDeSaida(apertado)!.fim, null);
    const r = ordemDasDividas(apertado);
    assert.equal(r.cartao.veredito, "Comece pelo cheque especial.");
    assert.match(r.cartao.porque[0], /não cobre os juros/);
  });

  test("os jeitos de pedir o plano", () => {
    for (const t of ["como saio do vermelho?", "quero sair do vermelho", "plano para sair do vermelho", "como saio das dívidas?"]) assert.deepEqual(lerPedidoCoordenador(t, T), { tipo: "dividas" }, t);
    for (const t of ["vou ficar no vermelho?", "gastei 30 na sair do vermelho"]) assert.notDeepEqual(lerPedidoCoordenador(t, T), { tipo: "dividas" }, t);
  });

  test("dívida demais: as de juros mais baixos viram uma linha, nenhuma some", () => {
    const dividas = [
      { id: "a", nome: "Empréstimo consignado", saldo: 125000, juros: 0.019, parcela: 2400, em: "2026-12-01" },
      { id: "b", nome: "Cartão Black", saldo: 8350.5, juros: 0.149, em: "2026-12-01" },
      { id: "c", nome: "Cheque especial", saldo: 2200, juros: 0.08, em: "2026-12-01" },
      { id: "d", nome: "Financiamento do carro", saldo: 48000, juros: 0.015, parcela: 1350, em: "2026-12-01" },
    ];
    const r = ordemDasDividas(ctx({ dividas }));
    assert.deepEqual(r.cartao.lista!.map((l) => [l.nome, l.valor]), [["Cartão Black", 8350.5], ["Cheque especial", 2200], ["Outras dívidas", 173000], ["Geladeira", 1500]]);
    assert.equal(r.cartao.lista![2].sub, "2 com juros menores");
    // sem parcelada, as quatro cabem
    assert.equal(ordemDasDividas(ctx({ dividas, parceladas: [] })).cartao.lista!.length, 4);
  });

  test("sem dívida anotada: ensina a anotar", () => {
    const r = ordemDasDividas(ctx({ dividas: [] }));
    assert.equal(r.cartao.veredito, "Sem dívida com juros anotada.");
    assert.equal(r.botoes[0].titulo, "Anotar uma dívida");
  });
});

describe("dinheiro extra", () => {
  test("com dívida cara, quita primeiro e o resto vai para a reserva", () => {
    const r = ondeUsarExtra({ valor: 3000, origem: "décimo terceiro" }, ctx());
    assert.equal(r.cartao.veredito, "Quite o cartão Nubank primeiro.");
    assert.deepEqual(r.cartao.lados!.map((l) => [l.rotulo, l.valor]), [["Quitar o cartão Nubank", 1500], ["Guardar", 1500]]);
  });

  test("sem dívida, vai para a reserva (que ainda não chegou na meta)", () => {
    const r = ondeUsarExtra({ valor: 3000, origem: "décimo terceiro" }, ctx({ dividas: [] }));
    assert.equal(r.cartao.veredito, "Guarde na reserva.");
    assert.equal(r.botoes[0].texto, "guardei 3000");
  });
});

describe("reserva", () => {
  test("quantos meses cobre e quando chega na meta", () => {
    const r = situacaoReserva(ctx());
    assert.equal(r.cartao.veredito, "Sua reserva cobre 1,2 mês.");
    assert.deepEqual(r.cartao.barra, { de: 4000 / 3400, ate: 6, rotulo: r.cartao.barra!.rotulo });
    assert.equal(r.botoes[0].texto, "guardei 600");
  });
});

describe("reserva zerada", () => {
  test("sem nada guardado, não fala em 0 mês", () => {
    const r = situacaoReserva(ctx({ guardado: 0 }));
    assert.equal(r.cartao.veredito, "Você ainda não tem reserva.");
    assert.equal(emMeses(0), "0 meses");
    const x = ondeUsarExtra({ valor: 3000, origem: "bônus" }, ctx({ guardado: 0, dividas: [] }));
    assert.ok(!x.cartao.porque.some((p) => /0 m[eê]s/.test(p)), x.cartao.porque.join(" | "));
  });
});

describe("posso comprar?", () => {
  test("cabe no livre: mostra o por dia antes e depois", () => {
    const r = possoComprar({ preco: 800, descricao: "Tênis", vezes: null, consumo: false }, ctx());
    assert.equal(r.cartao.veredito, "Cabe no livre do mês.");
    assert.deepEqual(r.cartao.lados!.map((l) => l.valor), [1200, 400]);
    assert.equal(r.botoes[0].texto, "gastei 800 tênis");
  });

  test("não cabe agora: o mês em que dá à vista, sem apertar, e a meta até lá", () => {
    const r = possoComprar({ preco: 3500, descricao: "Geladeira", vezes: null, consumo: false }, ctx());
    assert.equal(r.cartao.veredito, "Fevereiro aperta. Em abril, cabe à vista.");
    assert.equal(r.botoes[0].texto, "criar meta: Geladeira, R$ 3500 até abril");
    assert.equal(r.botoes[1].texto, "geladeira de 3500: parcelo ou à vista?");
    // nada de palavra sozinha no fim nem número separado do R$ no texto do card
    const texto = textoDoCoordenador(r.cartao);
    assert.doesNotMatch(texto, /R\$\n/);
  });
});

describe("o card em imagem", () => {
  test("o nome comprido na etiqueta fica numa linha", () => {
    assert.equal(nomeCurto("Viagem para a Europa com a família inteira"), "Viagem para a Europa");
    assert.equal(nomeCurto("Notebook gamer com placa de vídeo"), "Notebook gamer");
    assert.equal(nomeCurto("Geladeira"), "Geladeira");
    const r = ok(planoDaMeta({ nome: "Viagem para a Europa com a família inteira", alvo: 85000, prazo: "2027-11" }, ctx()));
    assert.equal(r.cartao.tag, "Meta com prazo · Viagem para a Europa");
  });

  test("sem caber em 12 meses: todos os meses no vermelho, e nada de falar em meta", () => {
    const r = possoComprar({ preco: 14999.9, descricao: "Notebook", vezes: 12, consumo: false }, ctx({ guardado: 0, livreHoje: -150 }));
    assert.equal(r.cartao.veredito, "Nos próximos 12 meses, não cabe.");
    assert.equal(r.cartao.lados!.at(-1)!.sub, "todos os meses ficam no vermelho");
    assert.ok(!r.cartao.porque.some((p) => /meta/i.test(p)), r.cartao.porque.join(" | "));
  });

  test("conta as linhas pela largura das letras", () => {
    assert.equal(linhasNaLargura("Além do que você já separa para guardar, sai um pouco do livre de cada mês.", 22, 400, 576), 2);
    assert.equal(linhasNaLargura("Cabe no livre do mês.", 38, 700, 576), 1);
    assert.equal(linhasNaLargura("Dá: R$\u00a0787,00 por mês, menos em\u00a0fevereiro.", 38, 700, 576), 2);
    assert.equal(linhasNaLargura("um\ndois", 22, 400, 576), 2);
  });
});

describe("o que a pessoa escreve", () => {
  test("cada pergunta vai para a conta certa; anotar gasto e conta segue o caminho de sempre", () => {
    assert.deepEqual(lerPedidoCoordenador("quero juntar 5 mil até julho", T), { tipo: "meta", nome: "Minha meta", alvo: 5000, prazo: "2027-07" });
    assert.deepEqual(lerPedidoCoordenador("como saio das dívidas?", T), { tipo: "dividas" });
    assert.deepEqual(lerPedidoCoordenador("vou receber o décimo terceiro de 3.000: quito a fatura ou guardo?", T), { tipo: "extra", valor: 3000, origem: "décimo terceiro" });
    assert.deepEqual(lerPedidoCoordenador("quanto tenho de reserva?", T), { tipo: "reserva" });
    assert.deepEqual(lerPedidoCoordenador("posso comprar uma geladeira de 3.500?", T), { tipo: "comprar", preco: 3500, descricao: "Geladeira", vezes: null });
    assert.deepEqual(lerPedidoCoordenador("empréstimo 4.000 a 3% ao mês, parcela 400", T), { tipo: "anotarDivida", nome: "Empréstimo", saldo: 4000, juros: 0.03, parcela: 400 });
    assert.deepEqual(lerPedidoCoordenador("quitei a dívida do empréstimo", T), { tipo: "quitarDivida", nome: "Empréstimo" });
    for (const t of ["paguei a luz 160", "gastei 50 no mercado", "quero guardar 300 por mês", "quanto posso gastar hoje?", "guardei 300 para viagem"]) assert.equal(lerPedidoCoordenador(t, T), null, t);
  });

  test("o prazo: mês, mês com ano, fim do ano e em meses", () => {
    assert.equal(lerPrazo("ate julho", T), "2027-07");
    assert.equal(lerPrazo("ate julho de 2028", T), "2028-07");
    assert.equal(lerPrazo("em 6 meses", T), "2027-06");
  });
});

describe("na conversa", () => {
  test("anotar a dívida, ver a ordem no card com botões e tirar quando quitar", async () => {
    const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
    const { criarUsuario } = await import("../src/lib/usuarios");
    const { ops } = await import("../src/lib/repo");
    const { runText } = await import("../src/lib/commands");
    const r = await criarUsuario("Otto Teste", "ottoteste", "senha-de-teste-123");
    assert.ok(r.usuario, r.erro);
    await comUsuario(r.usuario!.id, async () => {
      await mutate((d) => {
        d.comecoFeito = "2026-11-01";
        d.settings.comecoEm = "2026-11-01";
        ops.ensureMonth(d, "2026-12");
        ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 5200, status: "Recebido", valorRecebido: 5200, obs: null, dia: 5 } as never);
        d.recurring.push({ id: 1, conta: "Aluguel", valor: 1800, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 1 } as never);
      });
      const anota = await runText("empréstimo 4.000 a 3% ao mês, parcela 400", { source: "app", today: T });
      assert.match(anota.reply, /Anotei: \*Empréstimo\*/);
      assert.equal((await readDoc()).dividas?.length, 1);
      const ordem = await runText("como saio das dívidas?", { source: "whatsapp", today: T });
      assert.equal(ordem.coordenador?.cartao.tipo, "dividas");
      assert.match(ordem.coordenador!.cartao.veredito, /^Sem dívidas em [a-zç]+(?: de \d{4})?\.$/);
      assert.ok((ordem.botoes?.length ?? 0) >= 2, "a resposta leva os botões");
      const quita = await runText("quitei a dívida do empréstimo", { source: "app", today: T });
      assert.match(quita.reply, /Tirei \*Empréstimo\* da lista/);
      assert.equal((await readDoc()).dividas?.length ?? 0, 0);
      assert.equal((await readDoc()).dividasPagas?.[0]?.comeco, 4000, "a que acabou conta no andamento do plano");
      // a pergunta de compra com valor responde com o card
      const compra = await runText("posso comprar uma geladeira de 3.500?", { source: "whatsapp", today: T });
      assert.equal(compra.coordenador?.cartao.tipo, "comprar");
      assert.match(compra.coordenador!.cartao.tag, /Geladeira/);
    });
  });
});
