// O que o app diz quando responde sozinho tem que ser verdade: não manda cortar o aluguel, não cobra o que já foi pago,
// não diz que o mês não fecha quando fecha, e o que ela contou não se perde.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reserva-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-12";
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
/** Quem entende de mentira: responde o que o teste manda e guarda o que recebeu. */
async function comCerebro<R>(saidas: Record<string, unknown>[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const pedidos: any[] = [];
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const s = saidas[Math.min(pedidos.length - 1, saidas.length - 1)];
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
}

type F = { manda: (t: string) => Promise<any>; diz: (t: string) => Promise<string>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<unknown> };
let n = 0;
/** Pessoa inventada: salário de R$ 2.800,00 no dia 5, aluguel de R$ 1.300,00 no dia 10 (vencido) e luz de R$ 180,00 no dia 20. */
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `reserva${n}`, `senha-reserva-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [conta(10, "Aluguel", 1300, 10), conta(11, "Luz", 180, 20)];
      d.nextId = 50;
      extra?.(d);
    });
    const manda = (t: string) => runText(t, { source: "whatsapp", today: HOJE, hora: 12 });
    return fn({ manda, diz: async (t) => limpo(await manda(t)), ler: readDoc, muda: (f) => mutate(f) });
  });
}
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const gasto = (id: number, nome: string, valor: number, dia: number, pago = true) => ({ id, month: "2026-12", conta: nome, valor, forma: null, pago, isFatura: false, obs: null, ordem: id, dia, createdAt: `2026-12-${String(dia).padStart(2, "0")}T12:00:00Z` });
const mercado = (d: any) => { d.bills = [gasto(20, "Mercado", 160, 4), gasto(21, "Uber", 24, 6)]; };
/** As contas cabem com R$ 1,00 de sobra, e o que era para guardar não cabe inteiro. */
const apertado = (d: any) => { mercado(d); d.incomes[0].ganhoManual = 1665; };
const limpo = (r: any) => String(r.reply).replace(/ /g, " ").replace(/\*/g, "");
const vivos = (d: any) => d.bills.map((b: any) => [b.conta, b.valor, b.dia]);

test("1. onde dá para segurar nunca é o aluguel, a luz, o remédio nem a escola", async () => {
  for (const frase of ["vou fechar no azul?", "quero economizar", "minha vida financeira ta uma bagunça me ajuda"])
    await comPessoa(async ({ diz }) => {
      const r = await diz(frase);
      assert.match(r, /Mercado/, frase);
      assert.doesNotMatch(r, /(?:foi|por) (?:Casa|Contas|Saúde|Educação|Fatura|Outros)/, frase);
    }, (d) => { mercado(d); d.bills.push(gasto(22, "Farmácia", 400, 5), gasto(23, "Escola", 500, 5)); });
  // só com as contas (e um gasto que ainda não aconteceu), não aponta nada
  await comPessoa(async ({ diz }) => assert.doesNotMatch(await diz("vou fechar no azul?"), /segurar/), (d) => { d.bills = [gasto(20, "Restaurante", 300, 22, false)]; });
  // o aluguel dentro de um grupo que ela criou continua sendo aluguel
  await comPessoa(async ({ diz }) => assert.doesNotMatch(await diz("vou fechar no azul?"), /segurar/), (d) => {
    d.recurring = [conta(11, "Luz", 180, 20)]; d.bills = [gasto(20, "Aluguel", 1300, 10)];
    d.regrasCategoria = [{ termo: "aluguel", categoria: "Minha parte" }];
  });
});

test("2. as contas cabem: isso vem primeiro, e o separado para guardar, depois", async () => {
  await comPessoa(async ({ diz }) => {
    const r = await diz("vou fechar no azul?");
    assert.match(r, /^As contas fecham: pagando tudo, sobram R\$ 1,00\. Só não dá para guardar tudo o que está separado, R\$ 499,50\./);
    assert.doesNotMatch(r, /não sobra nada|não fecha/);
  }, apertado);
  await comPessoa(async ({ diz }) => assert.match(await diz("vou fechar no azul?"), /^Fecha: pagando tudo, sobram R\$ 1\.136,00\. Desses, R\$ 840,00 estão separados para guardar\./), mercado);
  // só não fecha quando não fecha mesmo sem guardar nada
  await comPessoa(async ({ diz }) => assert.match(await diz("vou fechar no azul?"), /^Ainda não fecha: mesmo sem guardar nada, faltam R\$ 164,00 para pagar tudo até o fim de dezembro\./), (d) => { mercado(d); d.incomes[0].ganhoManual = 1500; });
});

test("3. o maior gasto até agora não é um gasto que ainda não aconteceu", async () => {
  const bolo = gasto(30, "Bolo", 300, 22, false);
  await comPessoa(async ({ diz }) => {
    const r = await diz("qual foi meu maior gasto até agora?");
    assert.match(r, /Mercado · R\$ 160,00/);
    assert.doesNotMatch(r, /Bolo/);
  }, (d) => { mercado(d); d.bills.push(bolo); });
  await comPessoa(async ({ diz }) => assert.match(await diz("qual foi meu maior gasto até agora?"), /Nenhum gasto anotado em dezembro ainda\. O que está previsto só entra aqui quando você pagar\./), (d) => { d.bills = [bolo]; });
});

const AINDA = /Ela ainda não disse se comprou/;
test("4. desistiu da compra, ou já anotou: ninguém fica esperando a resposta", async () => {
  // sem ninguém para ler, e o "e se eu parcelar?" de quem mudou de ideia continua sendo da mesma compra
  await comPessoa(async ({ diz, ler }) => {
    await diz("posso comprar um tenis de 280?");
    assert.match(await diz("blz vou deixar pra la entao"), /^Tudo bem, não anotei nada/);
    assert.equal((await ler()).ultimaCompra.desistiu, true);
    await comCerebro([{ resposta: "Oi! Tudo certo por aqui." }], async (p) => {
      await diz("oi, tudo certo por aí?");
      assert.doesNotMatch(JSON.stringify(p[0].system), AINDA);
      assert.match(JSON.stringify(p[0].system), /Ela desistiu da última compra/);
    });
    assert.match(await diz("e se eu parcelar o tenis de 280?"), /tenis/);
    assert.equal((await ler()).ultimaCompra.desistiu, undefined);
  });
  await comPessoa(async ({ diz }) => {
    await diz("posso comprar um tenis de 280?");
    await diz("não comprei");
    assert.match(await diz("e se eu parcelar?"), /depois do tenis/);
  });
  // quem responde é o cérebro, só com uma frase: fecha do mesmo jeito
  await comPessoa(async ({ diz, ler }) => {
    await diz("posso comprar um tenis de 280?");
    await comCerebro([{ resposta: "Combinado, fica para outra hora." }], async () => { await diz("blz vou deixar pra la entao"); });
    assert.equal((await ler()).ultimaCompra.desistiu, true);
  });
  // "ainda vou pensar" não é desistir
  await comPessoa(async ({ diz, ler }) => {
    await diz("posso comprar um tenis de 280?");
    await diz("ainda vou pensar");
    assert.equal((await ler()).ultimaCompra.desistiu, undefined);
  });
  // a compra foi anotada, com outro preço
  await comPessoa(async ({ diz, ler }) => {
    await diz("posso comprar uma tv de 900?");
    await diz("uber 25");
    assert.ok((await ler()).ultimaCompra, "outro gasto não fecha a compra");
    await diz("levei a tv por 850");
    assert.equal((await ler()).ultimaCompra, undefined);
    await comCerebro([{ resposta: "Oi!" }], async (p) => { await diz("oi, tudo certo por aí?"); assert.doesNotMatch(JSON.stringify(p[0].system), AINDA); });
  });
});

test("4. a capa do celular não é o celular", async () => {
  const { eACompraFalada } = await import("../src/lib/compraDesistida");
  const celular = { preco: 1500, descricao: "Celular", vezes: null } as any;
  assert.equal(eACompraFalada({ descricao: "Capa do celular", valor: 40 }, celular), false);
  assert.equal(eACompraFalada({ descricao: "Celular novo", valor: 1400 }, celular), true);
  assert.equal(eACompraFalada({ descricao: "Levei a tv", valor: 850 }, { preco: 900, descricao: "tv", vezes: null } as any), true);
});

test("5. o gasto previsto que passa do livre diz o que falta, sem número negativo solto", async () => {
  await comPessoa(async ({ diz }) => {
    const r = await diz("dia 22 vou gastar 400 no bolo");
    assert.match(r, /As contas continuam cabendo: pagando tudo, sobram R\$ 736,00\. Só faltam R\$ 104,00 para guardar os R\$ 840,00 que estão separados\./);
    assert.doesNotMatch(r, /Ficam -R\$/);
  }, mercado);
  await comPessoa(async ({ diz }) => assert.match(await diz("dia 22 vou gastar 150 no bolo"), /Com isso, faltam R\$ 149,00 para pagar tudo em dezembro\./), apertado);
  await comPessoa(async ({ diz }) => assert.match(await diz("dia 22 vou gastar 100 no bolo"), /Ficam R\$ 196,00 livres no mês\./), mercado);
});

test("6. devolveram um dinheiro que não estava anotado: oferece anotar, e o \"sim\" anota", async () => {
  await comPessoa(async ({ diz, manda, ler }) => {
    const r = await manda("o Bruno me devolveu 50");
    assert.match(limpo(r), /^Não tenho empréstimo de Bruno anotado\. Anoto os R\$ 50,00 como dinheiro que entrou\?/);
    assert.deepEqual(r.botoes?.map((b: any) => b.titulo), ["Anotar", "Não precisa"]);
    assert.equal((await ler()).incomes.length, 1, "nada é anotado antes do sim");
    await diz("sim");
    const [, novo] = (await ler()).incomes;
    assert.deepEqual([novo.descricao, novo.ganhoManual ?? novo.valorRecebido, novo.status], ["Bruno", 50, "Recebido"]);
  });
  await comPessoa(async ({ diz, ler }) => {
    await diz("o Bruno me devolveu 50");
    await diz("não");
    const d = await ler();
    assert.equal(d.incomes.length, 1);
    assert.equal(d.esperando, undefined);
  });
});

test("7. \"o almoço foi 38 e não 32\", sem almoço anotado: oferece o de 38, no dia que ela disse", async () => {
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("ontem o almoço foi 38 e não 32"), /^Não achei Almoço de R\$ 32,00 anotado\. Anoto o de R\$ 38,00, de ontem \(11\/12\)\?/);
    assert.deepEqual((await ler()).bills, []);
    await diz("sim");
    assert.deepEqual(vivos(await ler()), [["Almoço", 38, 11]]);
  });
  await comPessoa(async ({ diz, ler }) => {
    await diz("o almoço foi 38 e não 32");
    await diz("sim");
    assert.deepEqual(vivos(await ler()), [["Almoço", 38, 12]]);
  });
  // com o almoço de 32 lá, corrige; com um almoço de outro valor, não cria um segundo; e ganho não vira gasto
  await comPessoa(async ({ diz, ler }) => { await diz("o almoço foi 38 e não 32"); assert.deepEqual(vivos(await ler()), [["Almoço", 38, 11]]); }, (d) => { d.bills = [gasto(20, "Almoço", 32, 11)]; });
  await comPessoa(async ({ diz, ler }) => { assert.doesNotMatch(await diz("o almoço foi 38 e não 32"), /Anoto/); assert.equal((await ler()).esperando, undefined); }, (d) => { d.bills = [gasto(20, "Almoço", 35, 11)]; });
  await comPessoa(async ({ diz }) => assert.doesNotMatch(await diz("a comissão foi 900 e não 1000"), /Anoto/));
});

test("8. o \"Desfeito\" diz o que foi desfeito", async () => {
  await comPessoa(async ({ diz, ler }) => {
    await comCerebro([{ sobre: ["quer viajar em julho de 2027"], resposta: "Que delícia de plano!" }], async () => { await diz("quero muito viajar em julho do ano que vem com a família"); });
    assert.match((await ler()).actions.at(-1).summary, /o que você me contou \(quer viajar em julho de 2027\)/);
    assert.match(await diz("apaga o último"), /Desfeito: o que você me contou \(quer viajar em julho de 2027\)/);
    assert.equal((await ler()).sobre?.length ?? 0, 0);
  });
  await comPessoa(async ({ diz }) => {
    await diz("dia 22 vou gastar 100 no bolo");
    assert.match(await diz("apaga o último"), /^Desfeito: Anotei como previsto: Bolo · R\$ 100,00 · terça \(22\/12\)\n/);
  });
});

test("9. \"o resto é bobeira minha\": o grupo fica com tudo que não couber nos outros", async () => {
  const { lerSeparacao } = await import("../src/lib/separar");
  const confere = async ({ diz, ler }: F, frase: string) => {
    const r = await diz(frase);
    assert.match(r, /Bobeira/, frase);
    assert.doesNotMatch(r, /Bobeira: o resto/i, frase);
    const d = await ler();
    assert.deepEqual(d.separa.grupos, ["Casa", "Carro", "Menino", "Bobeira"], frase);
    // o que não é de nenhum outro grupo, hoje ou depois, cai nela
    await diz("gastei 30 no cinema");
    const { getComputed } = await import("../src/lib/repo");
    const { c } = await getComputed(HOJE);
    const mes = c.months.find((m) => m.key === "2026-12")!;
    const de = (nome: string) => (mes.avulsas.find((b) => b.conta === nome) ?? mes.recorrentes.find((r) => r.recurring.conta === nome))?.cat;
    assert.deepEqual([de("Aluguel"), de("Mercado"), de("Cinema")], ["Casa", "Bobeira", "Bobeira"], frase);
  };
  for (const frase of ["separo assim: casa, carro, menino e o resto é bobeira minha", "separo assim ó: casa, carro, menino e o resto é bobeira minha", "separo em casa, carro, menino, o que sobrar é bobeira"]) await comPessoa((f) => confere(f, frase), mercado);
  // e quando a leitura vem do cérebro, com "o resto" como item do grupo
  const grupos = [{ nome: "Casa", itens: [] }, { nome: "Carro", itens: [] }, { nome: "Menino", itens: [] }, { nome: "Bobeira", itens: ["o resto"] }];
  await comPessoa((f) => comCerebro([{ separa: { dividiu: true, grupos, ganhos: [] } }], () => confere(f, "eu divido em casa carro menino, e o resto vc põe como bobeira")), mercado);
  // sozinho, só de quem já separa; e história não é grupo
  const sabe = { separa: { grupos: ["Casa", "Carro"], em: "" } } as any;
  assert.equal(lerSeparacao("o resto é bobeira"), null);
  assert.deepEqual((lerSeparacao("o resto é bobeira", sabe) as any)?.grupos, [{ nome: "Bobeira", itens: ["o resto"] }]);
  assert.equal(lerSeparacao("o resto é história", sabe, true), null);
});

test("10. a gíria do celular, sem estragar nome, sigla, tamanho nem R$ 5 p/ pessoa", async () => {
  const { semInternetes } = await import("../src/lib/text");
  const pares: [string, string][] = [
    ["ce acha q da pra i no cinema", "você acha que da pra ir no cinema"], ["Cê acha que dá pra eu i na praia?", "você acha que dá pra eu ir na praia?"],
    ["juntar p comprar um tenis", "juntar para comprar um tenis"], ["da p i amanhã", "da para ir amanhã"],
    ...["R$ 5 p/ pessoa", "camiseta p 50", "camiseta p mulher 50", "tamanho P por 40", "capa p celular 30", "Dona Ce tem 50", "paguei a Ce 50", "fui no CE ver minha mãe", "CE tem praia", "item i do contrato", "pra i food 40", "i phone 3000"].map((t) => [t, t] as [string, string]),
  ];
  for (const [t, certo] of pares) assert.equal(semInternetes(t), certo);
  await comPessoa(async ({ diz, ler }) => {
    const certo = await diz("dá pra ir no cinema?");
    assert.match(certo, /Quanto custa\?/);
    for (const t of ["ce acha q da pra i no cinema", "da pra i no cinema"]) assert.equal(await diz(t), certo, t);
    assert.deepEqual((await ler()).bills, [], "nada é anotado por essa leitura");
  });
});

test("11. a conta vencida pode já ter sido paga: pergunta antes, e o \"sim\" dá baixa", async () => {
  for (const frase of ["vou fechar no azul?", "minha vida financeira ta uma bagunça me ajuda", "fui demitido"])
    await comPessoa(async ({ diz, manda, ler }) => {
      const r = await manda(frase);
      assert.match(limpo(r), /O aluguel ainda aparece em aberto, venceu dia 10\. Já pagou\?$/, frase);
      assert.doesNotMatch(limpo(r), /A próxima conta: Aluguel/, frase);
      assert.ok(r.botoes.length <= 3 && r.botoes[0].titulo === "Já paguei", frase);
      assert.match(await diz("sim"), /^Paga: Aluguel/, frase);
      assert.equal((await ler()).recurringPaid.filter((p: any) => p.recurringId === 10 && p.pago).length, 1, frase);
    }, mercado);
  // a que ainda vai vencer continua sendo só a próxima conta
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("vou fechar no azul?"), /A próxima conta: Luz/);
    assert.equal((await ler()).esperando, undefined);
  }, (d) => { d.recurring = [conta(11, "Luz", 180, 20)]; });
});

test("12. \"se eu guardar 200\" é no lugar do planejado, e só \"a mais\" soma", async () => {
  await comPessoa(async ({ diz }) => {
    const r = await diz("quanto sobra se eu guardar 200 por mês?");
    assert.match(r, /^Neste mês cabe: pagando tudo, sobram R\$ 1\.136,00\. Guardando R\$ 200,00, ficariam R\$ 936,00 para gastar\./);
    assert.match(r, /O planejado é guardar R\$ 840,00/);
    assert.doesNotMatch(r, /além/);
    assert.match(await diz("e se eu guardar 200 a mais por mês?"), /além dos R\$ 840,00 que já estão separados: do livre de R\$ 296,00, ficariam R\$ 96,00\./);
    assert.match(await diz("consigo guardar 2000 por mês?"), /^Neste mês não cabe: pagando tudo, sobram só R\$ 1\.136,00\./);
  }, mercado);
  await comPessoa(async ({ diz }) => assert.match(await diz("quanto sobra se eu guardar 200 por mês?"), /^Neste mês não cabe: pagando tudo, sobra só R\$ 1,00\./), apertado);
  // quem não separa nada para guardar
  await comPessoa(async ({ diz }) => assert.match(await diz("consigo guardar 100 por mês?"), /^Neste mês cabe: pagando tudo, sobram R\$ 1\.136,00\. Guardando R\$ 100,00, ficariam R\$ 1\.036,00 para gastar\.\nPara valer todo mês/), (d) => { mercado(d); d.settings.metaGuardar = 0; });
});
