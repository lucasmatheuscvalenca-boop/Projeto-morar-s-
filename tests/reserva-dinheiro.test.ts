// A leitura do próprio app, terceira volta (26/12): o que gravava dinheiro errado sem o Claude (o salário trocado, a conta
// que ainda vai vir, o amigo que ainda vai devolver, o porquinho), o delivery e o "mereço?". Pessoas e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "reserva-dinheiro-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
console.warn = () => {};
console.error = () => {};

const HOJE = "2026-12-12", MES = "2026-12";
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const gasto = (id: number, nome: string, valor: number, dia: number) => ({ id, month: MES, conta: nome, valor, forma: null, pago: true, isFatura: false, obs: null, ordem: id, dia, createdAt: `2026-12-${String(dia).padStart(2, "0")}T12:00:00Z` });
const limpo = (r: any) => String(r.reply).replace(/\u00a0/g, " ").replace(/\*/g, "");
type F = { id: string; manda: (t: string, hoje?: string) => Promise<any>; diz: (t: string, hoje?: string) => Promise<string>; ler: () => Promise<any> };
let n = 0;
/** Salário de R$ 2.800 (dia 5, recebido), aluguel de R$ 1.300 (dia 10, em aberto), luz de R$ 180 (dia 20), mercado de 160 e uber de 24. */
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `reservadin${n}`, `senha-dinheiro-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3;
      d.months = ["2026-10", "2026-11", MES].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [conta(10, "Aluguel", 1300, 10), conta(11, "Luz", 180, 20)];
      d.bills = [gasto(20, "Mercado", 160, 4), gasto(21, "Uber", 24, 6)];
      d.seq = { ...d.seq, bill: 100, income: 100, recurring: 100, action: 100 };
      extra?.(d);
    });
    const manda = (t: string, hoje = HOJE) => runText(t, { source: "whatsapp", today: hoje, hora: 12 });
    return fn({ id: r.usuario!.id, manda, diz: async (t, hoje) => limpo(await manda(t, hoje)), ler: readDoc });
  });
}
const novos = (d: any) => d.bills.filter((b: any) => b.id > 100).map((b: any) => [b.conta, b.valor]);

const salarios = (d: any) => d.incomes.filter((i: any) => !i.auto).map((i: any) => [i.descricao, i.ganhoManual]);
const luz = (d: any) => d.recurring.find((r: any) => r.id === 11);

test("1. dinheiro de todo mês sem dizer de quem: o salário não muda, e o nome que vem depois cria o ganho", async () => {
  for (const frase of ["me paga 400 todo mês", "me pagam 400 todo mês", "recebo 400 todo mês", "ganho 400 por mês", "recebo 2.900 dia 5"])
    await comPessoa(async ({ diz, ler }) => {
      const r = await diz(frase);
      assert.deepEqual(salarios(await ler()), [["Salário", 2800]], `${frase}: ${r}`);
      assert.match(r, /^Seu salário aqui é R\$ 2\.800,00, e não mexi nele\. De quem, ou do quê, são esses R\$ (?:400|2\.900),00/, frase);
    });
  for (const [quem, nome] of [["a Ana", "Ana"], ["é da minha mãe", "Mãe"], ["pensão", "Pensão"]])
    await comPessoa(async ({ diz, ler }) => {
      await diz("me paga 400 todo mês");
      await diz(quem);
      assert.deepEqual(salarios(await ler()), [["Salário", 2800], [nome, 400]], quem);
    });
  // o que não é um nome não cria ganho
  for (const outra of ["não sei", "quanto posso gastar?", "tô cansada", "resumo"])
    await comPessoa(async ({ diz, ler }) => { await diz("me paga 400 todo mês"); await diz(outra); assert.deepEqual(salarios(await ler()), [["Salário", 2800]], outra); });
  // junto com outra coisa, também não
  await comPessoa(async ({ diz, ler }) => { await diz("recebo 400 todo mês e gastei 20 no uber"); assert.deepEqual((await ler()).incomes.find((i: any) => i.id === 1).ganhoManual, 2800); });
});
test("1. falando do salário, ele muda; e quem ainda não tem salário anota como sempre", async () => {
  for (const frase of ["meu salário é 3.000", "agora recebo 3.000 dia 5", "meu salário mudou para 3000"])
    await comPessoa(async ({ diz, ler }) => { await diz(frase); assert.deepEqual(salarios(await ler()), [["Salário", 3000]], frase); });
  await comPessoa(async ({ diz, manda, ler }) => {
    const r = await manda("recebo 3.000 todo mês");
    assert.equal(r.botoes[0].titulo, "O salário mudou");
    await diz(r.botoes[0].texto);
    assert.deepEqual(salarios(await ler()), [["Salário", 3000]]);
  });
  await comPessoa(async ({ diz, ler }) => { await diz("recebo 3.000 dia 5"); assert.deepEqual(salarios(await ler()), [["Salário", 3000]]); }, (d) => { d.incomes = []; });
});

test("2. a conta que ainda vai vir nunca é um gasto de hoje: muda o valor da conta fixa", async () => {
  for (const frase of ["a luz vai dar 200 sexta", "a luz vai dar 200", "a luz vai vir 200", "a luz deve vir 200", "a luz vem 200 dia 20", "luz deve dar 200"])
    await comPessoa(async ({ diz, ler }) => {
      const r = await diz(frase), d = await ler();
      assert.deepEqual(novos(d), [], `${frase}: ${r}`);
      assert.equal(luz(d).valoresMes?.[MES], 200, `${frase}: ${r}`);
      assert.equal(d.recurringPaid.length, 0, frase);
    });
  // a deste mês já está paga: é a do mês que vem, e o que foi pago não muda
  await comPessoa(async ({ diz, ler }) => {
    await diz("paguei a luz");
    const r = await diz("a luz vai vir 200");
    assert.match(r, /Luz de janeiro: R\$ 200,00/);
    assert.deepEqual(luz(await ler()).valoresMes, { "2027-01": 200 });
  });
  for (const frase of ["a luz de janeiro vai vir 200", "a luz deve vir 200 mês que vem"]) await comPessoa(async ({ diz, ler }) => { await diz(frase); assert.deepEqual(luz(await ler()).valoresMes, { "2027-01": 200 }); });
});
test("2. sem conta fixa com o nome: com o dia, fica previsto; sem o dia, pergunta; e o que ninguém sabe se paga ou recebe, também", async () => {
  await comPessoa(async ({ diz, ler }) => {
    await diz("a água vai dar 90 dia 18");
    assert.deepEqual((await ler()).bills.filter((b: any) => b.id > 100).map((b: any) => [b.conta, b.valor, b.dia, b.pago]), [["Água", 90, 18, false]]);
  });
  await comPessoa(async ({ diz, ler }) => { assert.match(await diz("a água vai vir 90"), /^Para quando é Água \(R\$ 90,00\)\?/); assert.deepEqual(novos(await ler()), []); });
  await comPessoa(async ({ manda, diz, ler }) => {
    const r = await manda("o conserto vai dar 200 dia 18");
    assert.match(limpo(r), /^Esses R\$ 200,00 você vai pagar ou vai receber\?/);
    assert.deepEqual(novos(await ler()), []);
    await diz(r.botoes[0].texto);
    assert.deepEqual((await ler()).bills.at(-1).pago, false);
  });
  // o que já veio continua como era
  await comPessoa(async ({ diz, ler }) => { await diz("a luz veio 210"); assert.equal(luz(await ler()).valoresMes?.[MES], 210); });
});

const emprestou = (d: any) => { d.emprestimos = [{ id: 1, pessoa: "João", valor: 100, data: "2026-12-01", devolvido: 0 }]; };
test("3. \"o João vai me devolver 100\": nada entra; com o empréstimo anotado, diz quanto ele deve", async () => {
  for (const frase of ["o João vai me devolver 100", "o joão vai me devolver 100 sexta", "o João ficou de me devolver 100", "o João vai me pagar 100 sexta", "vou receber 100 do João"])
    await comPessoa(async ({ manda, diz, ler }) => {
      const r = await manda(frase);
      assert.match(limpo(r), /^João te deve R\$ 100,00\. Ainda não caiu, então não mudei nada\./, frase);
      const d = await ler();
      assert.deepEqual([d.incomes.length, d.emprestimos[0].devolvido], [1, 0], frase);
      assert.equal(r.botoes[0].titulo, "Já devolveu");
      await diz(r.botoes[0].texto);
      const f = await ler();
      assert.deepEqual([f.incomes.length, f.emprestimos[0].devolvido], [1, 100], `${frase}: a baixa, sem virar ganho`);
    }, emprestou);
  // mais do que ele deve, por um serviço: é outro dinheiro
  await comPessoa(async ({ diz, ler }) => { await diz("fiz um serviço pro João, ele vai me pagar 300 sexta"); assert.equal((await ler()).incomes.at(-1).ganhoManual, 300); }, emprestou);
});
test("3. sem empréstimo anotado, pergunta o que é", async () => {
  await comPessoa(async ({ manda, diz, ler }) => {
    const r = await manda("a Ana vai me devolver 100 dia 18");
    assert.match(limpo(r), /^Não tenho empréstimo de Ana anotado, então não mudei nada\. Você emprestou esses R\$ 100,00\?/);
    assert.deepEqual([(await ler()).incomes.length, (await ler()).emprestimos ?? []], [1, []]);
    await diz("sim");
    const d = await ler();
    assert.deepEqual([d.incomes.length, d.emprestimos.map((e: any) => [e.pessoa, e.valor, e.vence])], [1, [["Ana", 100, "2026-12-18"]]]);
  });
  await comPessoa(async ({ manda, diz, ler }) => {
    const r = await manda("a Ana vai me devolver 100 dia 18");
    await diz(r.botoes[1].texto);
    assert.deepEqual((await ler()).incomes.slice(1).map((i: any) => [i.descricao, i.ganhoManual, i.status]), [["Ana", 100, "Pendente"]]);
  });
});

test("4. \"sim uber 20\": o \"sim\" não é do nome", async () => {
  for (const frase of ["sim uber 20", "sim, uber 20", "Sim! uber 20", "ok uber 20"]) await comPessoa(async ({ diz, ler }) => { await diz(frase); assert.deepEqual(novos(await ler()), [["Uber", 20]], frase); });
});

const pedidos = (d: any) => { d.bills = [gasto(20, "iFood", 40, 2), gasto(21, "Rappi", 25, 3), gasto(22, "Zé Delivery", 50, 5), { ...gasto(23, "Ifood", 35, 12), noCartao: true }, gasto(24, "Padaria", 12, 4), gasto(25, "Pizza", 45, 6), gasto(26, "Uber", 24, 6), gasto(27, "Taxa de entrega", 8, 9)]; };
test("5. delivery é só o que veio de entrega, e não a Alimentação inteira", async () => {
  for (const frase of ["pedi muito delivery?", "quanto gastei com delivery?", "quantos deliveries esse mês?", "gasto muito com delivery?", "tô pedindo muito delivery?", "quanto pedi de delivery?"])
    await comPessoa(async ({ diz, ler }) => {
      assert.equal(await diz(frase), "5 pedidos este mês, contando hoje: R$ 158,00.", frase);
      assert.deepEqual(novos(await ler()), [], frase);
    }, pedidos);
  await comPessoa(async ({ diz }) => assert.match(await diz("quantas vezes pedi delivery?"), /^5 vezes .*R\$ 158,00/), pedidos);
  await comPessoa(async ({ diz }) => assert.match(await diz("quanto gastei com delivery de 01/12 a 04/12?"), /R\$ 65,00 em 2 lançamentos/), pedidos);
  await comPessoa(async ({ diz }) => assert.equal(await diz("quanto gastei com delivery em novembro?"), "1 pedido em novembro: R$ 30,00."), (d) => { d.bills = [{ ...gasto(20, "iFood", 30, 8), month: "2026-11" }]; });
  // sem nenhum: diz que não achou, e quanto foi em Alimentação
  await comPessoa(async ({ diz }) => assert.equal(await diz("pedi muito delivery?"), "Não achei entrega anotada este mês. Em Alimentação foram R$ 57,00."), (d) => { d.bills = [gasto(24, "Padaria", 12, 4), gasto(25, "Pizza", 45, 6)]; });
  await comPessoa(async ({ diz }) => assert.equal(await diz("pedi muito delivery?"), "Não achei entrega anotada este mês, nem nada em Alimentação."));
  // a categoria inteira continua onde estava
  await comPessoa(async ({ diz }) => assert.match(await diz("quanto gastei com alimentação?"), /^Alimentação · dezembro: R\$ 2(?:07|15),00/), pedidos);
});

test("6. \"mereço?\": até quanto hoje, e a verdade com carinho quando não dá", async () => {
  for (const frase of ["trabalhei, mereço?", "eu mereço um mimo?", "mereço?", "trabalhei muito hoje, eu mereço um presente?", "será que eu mereço um docinho?"])
    await comPessoa(async ({ diz, ler }) => { assert.equal(await diz(frase), "Merece, até R$ 12,33 hoje.", frase); assert.deepEqual(novos(await ler()), []); });
  // já saiu mais do que o de hoje
  await comPessoa(async ({ diz }) => assert.match(await diz("mereço?"), /^Merece, sim\. Só que o de hoje já foi: saíram R\$ 50,00, e dava R\$ [\d,]+\. Amanhã tem mais\.$/), (d) => { d.bills.push(gasto(22, "Bar", 50, 12)); });
  // sobra, mas é o que está separado para guardar
  await comPessoa(async ({ diz }) => assert.match(await diz("mereço?"), /^Merece, sim\. Só que o livre deste mês acabou, e o que sobra está separado para guardar\. Hoje, um mimo que não custa nada\?$/), (d) => { d.bills.push(gasto(22, "Presente", 400, 11)); });
  // no vermelho
  await comPessoa(async ({ diz }) => assert.match(await diz("mereço?"), /^Merece, sim\. Só que este mês está no vermelho: faltam R\$ 64,00 para pagar tudo\. Hoje, um mimo que não custa nada\?$/), (d) => { d.bills.push(gasto(22, "Celular", 1200, 11)); });
  await comPessoa(async ({ diz }) => assert.match(await diz("mereço?"), /^Merece\. Para eu dizer quanto ainda dá para gastar, mande quanto você ganha\./), (d) => { d.incomes = []; });
  // com o preço, a conta é a da compra; e o "não mereço" não é pergunta
  await comPessoa(async ({ diz }) => assert.doesNotMatch(await diz("não mereço isso"), /^Merece/));
});

test("7. porquinho, cofrinho, cofre, poupança e caixinha são o guardado", async () => {
  const guardou = (d: any) => { d.months[2].guardado = 200; };
  const ver = async (ler: any) => { const d = await ler(); return [d.months.find((m: any) => m.key === MES).guardado, novos(d)]; };
  for (const onde of ["do porquinho", "do meu porquinho", "do cofrinho", "do cofre", "da poupança", "da caixinha", "do guardado"])
    await comPessoa(async ({ diz, ler }) => { assert.match(await diz(`tirei 60 ${onde}`), /^Tirei do guardado: R\$ 60,00\. Restam R\$ 140,00/, onde); assert.deepEqual(await ver(ler), [140, []], onde); }, guardou);
  for (const frase of ["guardei 50 no porquinho", "coloquei 50 no porquinho", "pus 50 no meu porquinho", "botei 50 no cofrinho", "guardei 50 no cofre", "coloquei 50 no cofre", "depositei 50 na poupança", "guardei 50 na caixinha", "50 no porquinho"])
    await comPessoa(async ({ diz, ler }) => { await diz(frase); assert.deepEqual(await ver(ler), [250, []], frase); }, guardou);
  for (const [frase, valor] of [["comprei um porquinho por 30", 30], ["comprei um cofre de 200", 200], ["dei 20 de caixinha pro porteiro", 20]] as [string, number][])
    await comPessoa(async ({ diz, ler }) => { await diz(frase); const [g, n] = await ver(ler); assert.deepEqual([g, n.map((x: any) => x[1])], [200, [valor]], frase); }, guardou);
  // "gastei 50 do porquinho" pergunta antes, como já fazia com a poupança
  for (const onde of ["do porquinho", "do cofre", "da poupança"]) await comPessoa(async ({ diz, ler }) => { assert.match(await diz(`gastei 50 ${onde}`), /^Esses R\$ 50,00 saíram do que você tinha guardado\?/, onde); assert.deepEqual(await ver(ler), [200, []], onde); }, guardou);
  await comPessoa(async ({ diz, ler }) => { assert.match(await diz("quanto tem no porquinho?"), /R\$ 200,00/); assert.deepEqual(await ver(ler), [200, []]); }, guardou);
});

// ───────── com o Claude ligado (a resposta dele é de mentira) ─────────
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const fonte = (nome: string, de: number, dias: number[] = []) => ({ nome, dias, semana: -1, meses: [], fixo: true, de, ate: de, no_extrato: "", acabou: false });
const vazio = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
let lidas = 0;
/** Cada mensagem recebe a resposta da vez. */
async function comClaude<R>(saidas: Partial<typeof vazio>[], fn: () => Promise<R>): Promise<R> {
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  let k = 0;
  globalThis.fetch = (async () => {
    lidas++;
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...vazio, ...saidas[Math.min(k++, saidas.length - 1)] }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(); } finally { globalThis.fetch = semRede; delete process.env.ANTHROPIC_API_KEY; }
}
const ganhoFixo = (descricao: string, valor: number, mais = {}) => acao({ tipo: "ganho_fixo", descricao, valor, ...mais });
const PERGUNTA = /^Seu salário aqui é R\$ 2\.800,00, e não mexi nele\. De quem, ou do quê, são esses R\$ [\d.]+,00 todo mês\?/;

test("8. Claude: \"me paga 400 todo mês\" lido como salário não troca o salário, e pergunta", async () => {
  const erros: [string, Partial<typeof vazio>][] = [
    ["ação", { acoes: [ganhoFixo("Salário", 400)], resposta: "Atualizei teu salário!" }],
    ["fontes", { fontes: [fonte("Salário", 400)] }],
    ["corrigir", { acoes: [acao({ tipo: "corrigir", alvo: "ganho", descricao: "Salário", valor_novo: 400 })] }],
    ["a partir do mês que vem", { acoes: [ganhoFixo("Salário", 400, { data: "2027-01-01" })] }],
  ];
  for (const [jeito, saida] of erros) for (const frase of ["me paga 400 todo mês", "tem uma pessoa que me passa 400 por mês, sempre"])
    await comPessoa(async ({ manda, ler }) => {
      const antes = lidas;
      const r = await comClaude([saida], () => manda(frase));
      assert.ok(lidas > antes, "passou pelo Claude");
      assert.match(limpo(r), PERGUNTA, `${jeito}: ${frase}`);
      assert.equal(r.botoes[0].titulo, "O salário mudou");
      const d = await ler();
      assert.deepEqual([salarios(d), d.fontes ?? []], [[["Salário", 2800]], []], jeito);
    });
  // junto com um gasto: o gasto entra, e a pergunta vem depois
  await comPessoa(async ({ manda, ler }) => {
    const r = await comClaude([{ acoes: [ganhoFixo("Salário", 400), acao({ valor: 20, descricao: "Uber" })] }], () => manda("me pagam 400 todo mês e hoje foram 20 no uber"));
    const d = await ler();
    assert.deepEqual([salarios(d), novos(d)], [[["Salário", 2800]], [["Uber", 20]]]);
    assert.match(limpo(r), /De quem, ou do quê, são esses R\$ 400,00 todo mês\?/);
  });
});
test("8. Claude: quem ela diz que paga vira um ganho à parte, mesmo que ele tenha escrito Salário", async () => {
  for (const nome of ["Ana", "Salário"])
    await comPessoa(async ({ manda, ler }) => {
      await comClaude([{ acoes: [ganhoFixo(nome, 400)] }], () => manda("a Ana me paga 400 todo mês"));
      assert.deepEqual(salarios(await ler()), [["Salário", 2800], ["Ana", 400]], nome);
    });
  // e a resposta curta à pergunta também
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ acoes: [ganhoFixo("Salário", 400)] }, { acoes: [ganhoFixo("Ana", 400)] }], async () => { await manda("me paga 400 todo mês"); await manda("a Ana"); });
    assert.deepEqual(salarios(await ler()), [["Salário", 2800], ["Ana", 400]]);
  });
});
test("8. Claude: falando do salário, ou respondendo quanto ele é, troca como hoje", async () => {
  for (const frase of ["agora ganho 3.200", "meu salário é 3.200", "tive um aumento, tô ganhando 3.200", "passei a ganhar 3.200", "meu ordenado é 3.200", "caiu de 2.800 pra 3.200"])
    for (const saida of [{ acoes: [ganhoFixo("Salário", 3200)] }, { fontes: [fonte("Salário", 3200)] }])
      await comPessoa(async ({ manda, ler }) => { await comClaude([saida], () => manda(frase)); assert.deepEqual(salarios(await ler()), [["Salário", 3200]], frase); });
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ resposta: "Boa! E de quanto ficou o salário?" }, { acoes: [ganhoFixo("Salário", 3200)] }], async () => { await manda("olha, me deram um cargo melhor hoje"); await manda("3.200"); });
    assert.deepEqual(salarios(await ler()), [["Salário", 3200]]);
  });
  // o mesmo salário em dois dias: o deste mês já caiu inteiro, e a divisão começa em janeiro
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ acoes: [ganhoFixo("Salário", 1500, { dia: 5 }), ganhoFixo("Salário (dia 20)", 1300, { dia: 20 })] }], () => manda("meu salário é 1500 dia 5 e 1300 dia 20"));
    assert.deepEqual(salarios(await ler()), [["Salário", 2800], ["Salário", 1500], ["Salário (dia 20)", 1300]]);
    assert.deepEqual([await rendaDe(HOJE, MES), await rendaDe(HOJE, "2027-01")], [2800, 2800]);
  });
});
test("8. Claude: outro ganho já anotado também só muda quando ela fala dele", async () => {
  const pensao = (d: any) => { d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Pensão", ganhoManual: 600, dia: 10, status: "Pendente" }); };
  await comPessoa(async ({ manda, ler }) => {
    const r = await comClaude([{ acoes: [ganhoFixo("Pensão", 400)] }], () => manda("me paga 400 todo mês"));
    assert.match(limpo(r), /^Pensão aqui é R\$ 600,00, e não mexi nisso\. De quem, ou do quê, são esses R\$ 400,00 todo mês\?/);
    assert.deepEqual(salarios(await ler()), [["Salário", 2800], ["Pensão", 600]]);
    await comClaude([{ acoes: [ganhoFixo("Pensão", 400)] }], () => manda(r.botoes[0].texto));
    assert.deepEqual(salarios(await ler()), [["Salário", 2800], ["Pensão", 400]]);
  }, pensao);
});
test("1. sem o Claude, a dúvida sai da lista em vez de somar um ganho a mais", async () => {
  await comPessoa(async ({ diz, ler }) => { assert.match(await diz("ganho 3 mil por mês mais comissão que varia"), /De quem, ou do quê, são esses R\$ 3\.000,00/); assert.deepEqual(salarios(await ler()), [["Salário", 2800]]); });
});

test("9. Claude: a conta que ainda vai vir, lida como gasto ou conta paga, não é gasto de hoje", async () => {
  for (const errada of [acao({ valor: 200, descricao: "Luz" }), acao({ valor: 200, descricao: "Conta de luz", data: "2026-12-18" }), acao({ tipo: "pagar_conta", valor: 200, descricao: "Luz" })])
    for (const frase of ["a luz vai dar 200 sexta", "nossa, a luz desse mês deve vir uns duzentos reais, socorro"])
      await comPessoa(async ({ manda, ler }) => {
        const r = await comClaude([{ acoes: [errada], resposta: "Anotei a luz." }], () => manda(frase)), d = await ler();
        assert.deepEqual([novos(d), luz(d).valoresMes?.[MES], d.recurringPaid.length], [[], 200, 0], `${frase}: ${limpo(r)}`);
        assert.doesNotMatch(limpo(r), /Anotei a luz/);
      });
  // o que ela já pagou continua gasto
  await comPessoa(async ({ manda, ler }) => { await comClaude([{ acoes: [acao({ valor: 30, descricao: "Feira" })] }], () => manda("gastei 30 na feira, e acho que a luz vai dar 200")); assert.deepEqual(novos(await ler()), [["Feira", 30]]); });
});
test("9. Claude: \"o João vai me devolver 100\", lido como dinheiro que caiu, não entra nem dá baixa", async () => {
  const erradas: Partial<typeof vazio>[] = [
    { acoes: [acao({ tipo: "recebimento", valor: 100, descricao: "João" })], resposta: "Que bom que ele pagou!" }, { acoes: [ganhoFixo("João", 100)] }, { acoes: [acao({ valor: 100, descricao: "João" })] },
    { comando: "o João me devolveu 100" }, { comando: "o João me deve 100" },
  ];
  for (const saida of erradas) for (const frase of ["o João vai me devolver 100", "ufa, o joão falou que vai me devolver 100 semana que vem"])
    await comPessoa(async ({ manda, ler }) => {
      const r = await comClaude([saida], () => manda(frase)), d = await ler();
      assert.match(limpo(r), /^João te deve R\$ 100,00\. Ainda não caiu, então não mudei nada\./, `${JSON.stringify(saida).slice(0, 60)} ${frase}`);
      assert.deepEqual([d.incomes.length, novos(d), d.emprestimos.map((e: any) => [e.valor, e.devolvido])], [1, [], [[100, 0]]], frase);
    }, emprestou);
  // o que já voltou dá baixa
  await comPessoa(async ({ manda, ler }) => { await comClaude([{ comando: "o João me devolveu 100" }], () => manda("o João me devolveu 100 agora")); assert.equal((await ler()).emprestimos[0].devolvido, 100); }, emprestou);
});

test("10. os três pequenos: \"vão me devolver\", \"quebrei o porquinho\" e \"mereço 100 reais de presente\"", async () => {
  await comPessoa(async ({ manda, ler }) => {
    const r = await manda("vão me devolver 100");
    assert.match(limpo(r), /^Quem vai te devolver os R\$ 100,00\?/);
    assert.equal((r.botoes ?? []).length, 0);
    assert.deepEqual([(await ler()).incomes.length, novos(await ler())], [1, []]);
  });
  for (const frase of ["quebrei o porquinho, tinha 80", "quebrei meu cofrinho e tinha 80", "abri o cofre, tinha 80 dentro"])
    await comPessoa(async ({ diz, ler }) => { assert.match(await diz(frase), /^Tirei do guardado: R\$ 80,00\. Restam R\$ 120,00/, frase); assert.deepEqual(novos(await ler()), [], frase); }, (d) => { d.months[2].guardado = 200; });
  for (const frase of ["mereço 100 reais de presente", "eu mereço um presente de 100", "mereço um aumento de 500"])
    await comPessoa(async ({ diz, ler }) => { const r = await diz(frase); assert.doesNotMatch(r, /Anotado/, `${frase}: ${r}`); assert.deepEqual([novos(await ler()), (await ler()).incomes.length], [[], 1], frase); });
});

const DUAS = "recebo 1500 dia 5 e 1300 dia 20";
/** Cada ganho fixo: [mês, nome, valor, dia] */
const porMes = (d: any) => d.incomes.filter((i: any) => i.tipo === "Fixo").map((i: any) => [i.month, i.descricao, i.ganhoManual, i.dia]);
const rendaDe = async (hoje: string, mes: string) => {
  const { getComputed } = await import("../src/lib/repo");
  const { mesCalculado } = await import("../src/lib/perguntas");
  const { c, ds } = await getComputed(hoje) as any;
  return mesCalculado(c, ds, mes, hoje)!.incomes.reduce((a: number, i: any) => a + (i.auto ? 0 : i.ganho), 0);
};
test("11. o salário de 2.800 dito em duas datas é o mesmo dinheiro: não soma, com e sem o Claude", async () => {
  const lidas: (Partial<typeof vazio> | null)[] = [
    null,
    { acoes: [ganhoFixo("Salário", 1500, { dia: 5 }), ganhoFixo("Salário (dia 20)", 1300, { dia: 20 })] },
    { acoes: [ganhoFixo("Salário", 1500, { dia: 5 }), ganhoFixo("Salário", 1300, { dia: 20 })] },
    { acoes: [ganhoFixo("Pagamento do dia 5", 1500, { dia: 5 }), ganhoFixo("Pagamento do dia 20", 1300, { dia: 20 })] },
    { fontes: [fonte("Primeira parte", 1500, [5]), fonte("Segunda parte", 1300, [20])] },
    { acoes: [ganhoFixo("Salário", 1500, { dia: 5 }), ganhoFixo("Salário (dia 20)", 1300, { dia: 20 })], fontes: [fonte("Pagamento do dia 5", 1500, [5]), fonte("Pagamento do dia 20", 1300, [20])] },
  ];
  for (const [k, saida] of lidas.entries()) {
    const manda = (f: F) => (saida ? comClaude([saida], () => f.manda(DUAS)) : f.manda(DUAS));
    // o deste mês já caiu inteiro: fica como está, e a divisão começa em janeiro
    await comPessoa(async (f) => {
      const r = await manda(f), d = await f.ler();
      assert.deepEqual(porMes(d), [[MES, "Salário", 2800, 5], ["2027-01", "Salário", 1500, 5], ["2027-01", "Salário (dia 20)", 1300, 20]], `${k}: ${limpo(r)}`);
      assert.deepEqual([await rendaDe(HOJE, MES), await rendaDe(HOJE, "2027-01")], [2800, 2800], `${k}`);
      // dito de novo, nada muda
      await manda(f);
      assert.deepEqual([await rendaDe(HOJE, MES), await rendaDe(HOJE, "2027-01")], [2800, 2800], `${k}, de novo`);
    });
    // ainda não caiu: divide já
    await comPessoa(async (f) => { await manda(f); assert.deepEqual(porMes(await f.ler()), [[MES, "Salário", 1500, 5], [MES, "Salário (dia 20)", 1300, 20]], `${k}, a receber`); }, (d) => { d.incomes[0].status = "Pendente"; });
    // quem não tem ganho nenhum: entra uma vez
    await comPessoa(async (f) => { await manda(f); assert.deepEqual([(await f.ler()).incomes.filter((i: any) => i.tipo === "Fixo").length, await rendaDe(HOJE, MES)], [2, 2800], `${k}, sem ganho`); }, (d) => { d.incomes = []; });
  }
});
test("11. centavos de diferença ainda é o mesmo; se a soma não bate, pergunta; se uma das datas já está anotada, só a outra é nova", async () => {
  await comPessoa(async ({ diz, ler }) => { await diz(DUAS); assert.deepEqual(porMes(await ler()).slice(-2).map((x: any) => x[2]), [1500, 1300]); assert.equal(await rendaDe(HOJE, MES), 2800.4); }, (d) => { d.incomes[0].ganhoManual = 2800.4; });
  for (const saida of [null, { acoes: [ganhoFixo("Pagamento do dia 5", 500, { dia: 5 }), ganhoFixo("Pagamento do dia 20", 300, { dia: 20 })] }])
    await comPessoa(async ({ manda, diz, ler }) => {
      const frase = "recebo 500 dia 5 e 300 dia 20", r = await (saida ? comClaude([saida], () => manda(frase)) : manda(frase));
      assert.match(limpo(r), /^Seu salário aqui é R\$ 2\.800,00, e não mexi nele\. De quem, ou do quê, são esses R\$ 800,00 todo mês\?/);
      assert.deepEqual(salarios(await ler()), [["Salário", 2800]]);
      await diz(r.botoes[0].texto);
      assert.deepEqual(porMes(await ler()), [[MES, "Salário", 2800, 5], ["2027-01", "Salário", 500, 5], ["2027-01", "Salário (dia 20)", 300, 20]], "o que já caiu fica");
    });
  await comPessoa(async ({ diz, ler }) => { await diz(DUAS); assert.deepEqual(porMes(await ler()), [[MES, "Salário", 1500, 5], [MES, "Pagamento do dia 20", 1300, 20]]); }, (d) => { d.incomes[0].ganhoManual = 1500; });
  // o ganho principal tem outro nome
  await comPessoa(async ({ diz, ler }) => { await diz(DUAS); assert.deepEqual(porMes(await ler()).slice(1), [["2027-01", "Loja Azul", 1500, 5], ["2027-01", "Loja Azul (dia 20)", 1300, 20]]); }, (d) => { d.incomes[0].descricao = "Loja Azul"; });
});

test("12. \"tirei 50 da poupança pra pagar o uber\": sai do guardado e o gasto entra, uma vez cada, sem virar ganho", async () => {
  const guardou = (d: any) => { d.months[2].guardado = 200; };
  const ver = async (ler: any) => { const d = await ler(); return [d.months.find((m: any) => m.key === MES).guardado, novos(d), d.incomes.length]; };
  for (const [frase, nome] of [["tirei 50 da poupança pra pagar o uber", "Uber"], ["peguei 50 do porquinho para pagar o uber", "Uber"], ["tirei 50 da reserva pra comprar remédio", "Remédio"], ["tirei 50 da poupança e paguei o uber", "Uber"], ["tirei 50 da poupança pro uber", "Uber"]])
    await comPessoa(async ({ diz, ler }) => {
      const r = await diz(frase);
      assert.deepEqual(await ver(ler), [150, [[nome, 50]], 1], `${frase}: ${r}`);
      assert.doesNotMatch(r, /anote o gasto também/, frase);
    }, guardou);
  // a conta do mês: a baixa é dela, e não um gasto a mais
  await comPessoa(async ({ diz, ler }) => { await diz("tirei 180 da poupança pra pagar a luz"); const d = await ler(); assert.deepEqual([await ver(ler), d.recurringPaid.length], [[20, [], 1], 1]); }, guardou);
  // sem saber o que é, só o guardado muda
  await comPessoa(async ({ diz, ler }) => { assert.match(await diz("tirei 50 da poupança para o João"), /anote o gasto também/); assert.deepEqual(await ver(ler), [150, [], 1]); }, guardou);
  // com o Claude: certo, e os três jeitos de errar
  const uber = acao({ valor: 50, descricao: "Uber" }), tirou = acao({ tipo: "guardar", valor: -50 });
  for (const acoes of [[tirou, uber], [uber], [uber, acao({ tipo: "recebimento", valor: 50, descricao: "Poupança" })], [tirou, acao({ tipo: "pagar_conta", valor: 50, descricao: "Uber" })], [acao({ tipo: "guardar", valor: 50 }), uber]])
    await comPessoa(async ({ manda, ler }) => { await comClaude([{ acoes }], () => manda("tirei 50 da poupança pra pagar o uber")); assert.deepEqual(await ver(ler), [150, [["Uber", 50]], 1], JSON.stringify(acoes.map((a: any) => a.tipo))); }, guardou);
});

test("13. \"minha comissão vai dar 500 dia 20\": Comissão, a receber no dia 20, sem contar como recebido", async () => {
  const ganhos = (d: any) => d.incomes.slice(1).map((i: any) => [i.descricao, i.ganhoManual, i.dia ?? null, i.status, i.tipo]);
  for (const [frase, nome, valor, dia] of [
    ["minha comissão vai dar 500 dia 20", "Comissão", 500, 20], ["a comissão deve vir 500 dia 20", "Comissão", 500, 20], ["minha comissao vai cair 500 dia 20", "Comissão", 500, 20],
    ["minha comissão vai dar 500", "Comissão", 500, null], ["o freela vai dar 300 sexta", "Freela", 300, 18],
  ] as [string, string, number, number | null][])
    await comPessoa(async ({ diz, ler }) => { const r = await diz(frase), d = await ler(); assert.deepEqual([ganhos(d), d.incomes[0].ganhoManual, novos(d)], [[[nome, valor, dia, "Pendente", "Outro"]], 2800, []], `${frase}: ${r}`); });
  // a comissão deste mês já está a receber: muda o valor dela, sem uma segunda, e a de janeiro continua a de sempre
  await comPessoa(async ({ diz, ler }) => {
    assert.match(await diz("minha comissão vai dar 500 dia 20"), /^Comissão de dezembro: R\$ 500,00, dia 20 \(era R\$ 900,00\)\./);
    assert.deepEqual(ganhos(await ler()).filter((g: any) => g[4] !== "Saldo anterior"), [["Comissão", 500, 20, "Pendente", "Fixo"], ["Salário", 2800, 5, "Pendente", "Fixo"], ["Comissão", 900, 18, "Pendente", "Fixo"]]);
  }, (d) => { d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Comissão", ganhoManual: 900, dia: 18, status: "Pendente" }); });
  // o Claude lendo como dinheiro que caiu, como ganho de todo mês, como salário ou como gasto
  for (const a of [acao({ tipo: "recebimento", valor: 500, descricao: "Comissão" }), ganhoFixo("Comissão", 500, { dia: 20 }), ganhoFixo("Salário", 500, { dia: 20 }), acao({ valor: 500, descricao: "Comissão" }), ganhoFixo("Comissão", 500, { dia: 20, parcelas: 1 })])
    await comPessoa(async ({ manda, ler }) => { await comClaude([{ acoes: [a] }], () => manda("minha comissão vai dar 500 dia 20")); const d = await ler(); assert.deepEqual([ganhos(d), d.incomes[0].ganhoManual, novos(d)], [[["Comissão", 500, 20, "Pendente", "Outro"]], 2800, []], `${a.tipo} ${a.descricao}`); });
  // a conta que vem continua conta
  await comPessoa(async ({ diz, ler }) => { await diz("a luz vai dar 200 dia 20"); assert.deepEqual([ganhos(await ler()), luz(await ler()).valoresMes?.[MES]], [[], 200]); });
});

test("14. Claude: \"paguei 50 dia 10\": o 50 é o valor que ela disse, e não 50 dias (perguntava \"Quanto foi?\")", async () => {
  await comPessoa(async ({ manda, ler }) => {
    await comClaude([{ acoes: [acao({ valor: 50, descricao: "Uber", data: "2026-12-10" })] }], () => manda("paguei 50 dia 10 no uber, tava chovendo demais"));
    assert.deepEqual((await ler()).bills.filter((b: any) => b.id > 100).map((b: any) => [b.conta, b.valor, b.dia]), [["Uber", 50, 10]]);
  });
  // "50 dias" continua sem ser dinheiro: valor que ninguém disse não entra
  await comPessoa(async ({ manda, ler }) => { await comClaude([{ acoes: [acao({ valor: 50, descricao: "Curso" })] }], () => manda("fiz um curso que durou 50 dias, adorei demais")); assert.deepEqual(novos(await ler()), []); });
});
