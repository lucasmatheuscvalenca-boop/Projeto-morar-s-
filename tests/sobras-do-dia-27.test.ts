// O que ainda escapava em 27/12 (revisor): o presente com o nome de quem apagou a conta, a pergunta da conta em cima de uma
// conta fixa, o Pix junto de "e anota 20 no uber", as senhas fora de ordem e o telefone sem DDD nos erros. Pessoas inventadas; nada sai.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import disco from "node:fs/promises";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sobras-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];

const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
const gasto = (valor: number, descricao: string) => ({ tipo: "gasto", valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: "Outros", alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" });
let leu: Record<string, unknown> | null = null, saiu = "";
globalThis.fetch = (async (_u: unknown, i?: { body?: unknown }) => {
  saiu += String(i?.body ?? "");
  const headers = { "content-type": "application/json", "x-should-retry": "false" };
  return leu ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...leu }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers }) : new Response("{}", { status: 400, headers });
}) as typeof fetch;

let n = 0;
async function manda(texto: string, claude: Record<string, unknown> | null, opts: Record<string, unknown> = {}, contas: [string, number][] = []) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const id = (await criarUsuario(`Pessoa ${++n}`, `sobra${n}`, `senha-da-sobra-${n}`)).usuario!.id;
  return comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.months = [{ key: "2026-12", guardado: null }];
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [{ id: 11, conta: "Netflix", valor: 44.9, dia: 20, ativo: true, inicio: "2026-10", fim: null, parcelas: null, tipo: "Fixa", categoria: null, obs: null }];
      for (const [i, [conta, valor]] of contas.entries()) d.recurring.push({ id: 20 + i, conta, valor, dia: 20, ativo: true, inicio: "2026-12", fim: null, parcelas: null, tipo: "Fixa", categoria: null, obs: null });
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
    });
    leu = claude; saiu = ""; if (claude) process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    try {
      const r = await runText(texto, { source: "whatsapp", today: "2026-12-14", hora: 12, agora: new Date("2026-12-14T15:00:00Z"), ...opts });
      const d = (await readDoc()) as any;
      return { reply: String(r.reply).replace(/\u00a0/g, " "), gastos: d.bills.map((b: any) => [b.conta, b.valor]).sort(), pagas: d.recurringPaid.filter((x: any) => x.pago).map((x: any) => d.recurring.find((c: any) => c.id === x.recurringId)?.conta).sort(), botoes: r.botoes ?? [], doc: JSON.stringify(d), saiu };
    } finally { leu = null; delete process.env.ANTHROPIC_API_KEY; }
  });
}

test("conta apagada: o presente com o nome dela sai do ar, e o que ela ganhou não diz mais para quem era", async () => {
  const { apagarUsuario, criarUsuario } = await import("../src/lib/usuarios");
  const { cupomVale, vendaDe } = await import("../src/lib/acesso");
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const ela = (await criarUsuario("Rosana Inventada", "rosana", "senha-da-rosana-1")).usuario!.id, outra = (await criarUsuario("Bento Inventado", "bento", "senha-do-bento-12")).usuario!.id;
  const cupom = (codigo: string, de: string, nome: string, mais: object = {}) => ({ codigo, neutro: true as const, de, nome, criadoEm: "2026-12-01T12:00:00Z", usos: [], ...mais });
  await mutateDe(ADMIN, (d: any) => {
    d.venda = { modo: "automatico", preco: 29.9, diasGratis: 30, cobrancas: [], cupons: [cupom("aaaaa2", ela, "Rosana Inventada"), cupom("bbbbb2", outra, "Bento Inventado"), cupom("ccccc2", ADMIN, "Quem dá", { semCusto: true, para: "Rosana", usos: [{ id: ela, em: "2026-12-02T12:00:00Z" }] }), cupom("ddddd2", ADMIN, "Quem dá", { semCusto: true, para: "Bento", usos: [{ id: outra, em: "2026-12-02T12:00:00Z" }] })],
      convites: [{ codigo: "conv1", criadoEm: "2026-12-01T12:00:00Z", ate: "2026-12-31", nota: "Rosana", usadoPor: ela }, { codigo: "conv2", criadoEm: "2026-12-01T12:00:00Z", ate: "2026-12-31", nota: "Bento", usadoPor: outra }] };
    d.casa = { itens: [], acertos: [], pix: { [ela]: { chave: "chave-dela", tipo: "aleatoria", nome: "Rosana" }, [outra]: { chave: "chave-dele", tipo: "aleatoria", nome: "Bento" } } };
  });
  await apagarUsuario(ela);
  const d = await readDocDe(ADMIN);
  assert.ok(!JSON.stringify(d).includes("Rosana"), "nenhum nome dela");
  assert.equal(cupomVale(vendaDe(d), "aaaaa2", d.usuarios ?? []), null);
  assert.deepEqual(d.venda!.cupons!.map((c) => [c.codigo, c.para]), [["bbbbb2", undefined], ["ccccc2", undefined], ["ddddd2", "Bento"]], "o das outras pessoas fica");
  assert.deepEqual(d.venda!.convites!.map((c) => c.nota), [undefined, "Bento"]);
  assert.deepEqual(Object.keys(d.casa!.pix!), [outra]);
});

test("conta apagada: na meta do casal sai o que era dela, e a outra pessoa da casa segue igual", async () => {
  const { apagarUsuario, criarUsuario } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutateDe, readDocDe } = await import("../src/lib/store");
  const { verMetaCasal } = await import("../src/lib/casal");
  const ela = (await criarUsuario("Rosana Inventada", "rosanacasal", "senha-da-rosana-1")).usuario!.id, dele = { uid: ADMIN, nome: "Bento", inicial: 3000, ritmo: 400 };
  const casa = { itens: [{ id: "i1", descricao: "Mercado", valor: 200, pagou: ADMIN, data: "2026-12-10", doOutro: 100, por: ADMIN }], acertos: [] };
  await mutateDe(ADMIN, (d: any) => {
    d.metaCasal = { nome: "Viagem", alvo: 10000, prazo: "2027-08", inicio: "2026-12", criadaEm: "2026-12-01T12:00:00Z", pessoas: [{ ...dele }, { uid: ela, nome: "Rosana", inicial: 777, ritmo: 55 }] };
    d.casa = structuredClone(casa); d.months = [{ key: "2026-12", guardado: 300 }];
  });
  const vista = () => comUsuario(ADMIN, () => verMetaCasal("2026-12-14")), antes = (await vista())!;
  await apagarUsuario(ela);
  const d = await readDocDe(ADMIN), depois = (await vista())!;
  assert.deepEqual(d.metaCasal!.pessoas, [dele, { uid: ela, nome: null, inicial: null, ritmo: null }]);
  assert.deepEqual(d.casa, casa);
  assert.deepEqual([depois.eu, depois.meta.alvo], [antes.eu, antes.meta.alvo], "os números de quem ficou não mudam");
  assert.deepEqual(depois.aneis.map((a) => a.nome), ["Bento", "A outra pessoa"]);
  await mutateDe(ADMIN, (x: any) => { delete x.metaCasal; delete x.casa; });
});

test("o banco cai no meio de apagar a conta: ela continua na lista, parada, a falha fica anotada sem o nome, e apagar de novo termina", async () => {
  const { apagarUsuario, criarUsuario, entrarComSenha } = await import("../src/lib/usuarios");
  const { ADMIN, mutateDe, readDocDe } = await import("../src/lib/store");
  const senha = "senha-da-rosana-1", erros = async () => ((await readDocDe(ADMIN)).saude?.erros ?? []).filter((e) => e.onde === "conta: apagar"), log = console.error;
  // primeiro, falha ao apagar os dados; depois, falha ao tirar da lista, com os dados já apagados
  for (const [i, onde] of (["dados", "lista"] as const).entries()) {
    const u = (await criarUsuario("Rosana Inventada", `rosanabanco${i}`, senha)).usuario!;
    await mutateDe(ADMIN, (d: any) => { d.saude = {}; d.usuarios.find((x: any) => x.id === u.id).whatsapp = "5581900000777"; });
    await mutateDe(u.id, (d: any) => { d.sobre = ["dado dela"]; });
    const { rm, rename } = disco;
    let apagou = false;
    disco.rm = (async (...a: Parameters<typeof rm>) => { if (onde === "dados") throw new Error("Redis: o banco não respondeu a 5581900000777"); await rm(...a); apagou = true; }) as typeof rm;
    // só a gravação da lista cai; a da Saúde, logo depois, já passa
    disco.rename = (async (...a: Parameters<typeof rename>) => { if (apagou) { apagou = false; throw new Error("Redis: o banco não respondeu"); } return rename(...a); }) as typeof rename;
    console.error = () => {};
    try { await assert.rejects(apagarUsuario(u.id), /o banco não respondeu/); } finally { disco.rm = rm; disco.rename = rename; console.error = log; }
    const parada = (await readDocDe(ADMIN)).usuarios!.find((x) => x.id === u.id);
    assert.equal(parada?.ativo, false, `${onde}: continua na lista, e desativada`);
    assert.equal(await entrarComSenha(u.login, senha), null, "não entra enquanto isso");
    assert.equal(JSON.stringify(await readDocDe(u.id)).includes("dado dela"), onde === "dados");
    const anotou = await erros();
    assert.equal(anotou.length, 1, onde);
    assert.match(anotou[0].msg, /não terminou de ser apagada.*apague de novo/);
    assert.ok(!["Rosana", "0777", u.id, u.login].some((x) => JSON.stringify(anotou).includes(x)), JSON.stringify(anotou));
    await apagarUsuario(u.id);
    assert.ok(!(await readDocDe(ADMIN)).usuarios!.some((x) => x.id === u.id), "de novo: sai da lista");
    assert.ok(!JSON.stringify(await readDocDe(u.id)).includes("dado dela"), "e os dados também");
    assert.equal((await erros()).length, 1, "sem outro erro");
  }
});

test("\"removi a sua conta fixa Netflix\" não é a conta dela no app: ninguém pergunta se é para apagar tudo", async () => {
  const { disseQueApagou } = await import("../src/lib/cancelarApp");
  for (const r of ["Pronto, removi a sua conta fixa Netflix.", "Excluí sua conta Netflix das fixas.", "Apaguei a sua conta parcelada da geladeira."]) assert.equal(disseQueApagou(r, "apaga a netflix"), false, r);
  for (const r of ["Pronto, apaguei a sua conta e os seus dados.", "Sua conta foi excluída.", "Excluí sua conta do Meu Banqueiro.", "Apaguei sua conta.", "Vou excluir a sua conta agora.", "Excluí a sua conta com sucesso.", "Apaguei a sua conta como você pediu.", "Apaguei a sua conta permanentemente."]) assert.equal(disseQueApagou(r, "apaga tudo que é meu"), true, r);
  // e nada foi removido: a frase dele não sai
  for (const resposta of ["Pronto, removi a sua conta fixa Netflix.", "Excluí a Netflix das suas contas.", "Prontinho! Netflix removida das suas contas.", "Tirei a Netflix."]) {
    const x = await manda("apaga a netflix pra mim", { resposta });
    assert.doesNotMatch(x.reply, /apagar a sua conta e todos/, resposta);
    assert.doesNotMatch(x.reply, /removi|exclu|tirei/i, resposta);
  }
  const { conferirResposta } = await import("../src/lib/quadro");
  for (const r of ["Esse valor já exclui as contas do mês.", "Já tirei as contas do mês dessa conta."]) assert.ok("texto" in conferirResposta(r, { quadro: "", mensagem: "quanto sobra?" } as any), r);
});

test("o Pix pedido junto de \"e anota 20 no uber\" ou \"e 20 no uber\": o aviso sai uma vez, e só o uber entra", async () => {
  for (const t of ["faz um pix de 50 pra ana e anota 20 no uber", "faz um pix de 50 pra ana e anota uber 20", "transfere 50 pra minha mãe e anota 20 de uber", "manda um pix de 50 pra ana e 20 no uber"])
    for (const c of [null, { acoes: [gasto(20, "Uber")] }, { acoes: [gasto(20, "Uber"), gasto(50, "Pix pra Ana")] }]) {
      const r = await manda(t, c);
      assert.deepEqual(r.gastos, [["Uber", 20]], `${t}: ${r.reply}`);
      assert.equal(r.reply.split("Pix e transferência eu não faço").length, 2, `${t}: ${r.reply}`);
    }
  const { pedidoNaMensagem } = await import("../src/lib/naoFaz");
  for (const t of ["anota um pix de 50 pra ana", "anota aí, manda um pix pra ana de 50", "fiz um pix de 50 pra ana e anota 20 no uber"]) assert.equal(pedidoNaMensagem(t), null, t);
  for (const t of ["manda um pix de 50 pra ana e 20 pro joão", "transfere 100 pra conta, 50 no itaú"]) assert.equal(pedidoNaMensagem(t)?.resto, "", t);
});

test("o Pix pedido junto de uma pergunta: o aviso e a resposta dela, sem ler os 50 como uma compra", async () => {
  const { pedidoNaMensagem } = await import("../src/lib/naoFaz"), AVISO = "Pix e transferência eu não faço";
  for (const t of ["faz um pix de 50 pra ana e me diz quanto posso gastar", "faz um pix de 50 pra ana e quanto posso gastar hoje?", "me diz quanto posso gastar e faz um pix de 50 pra ana"]) {
    const r = await manda(t, null);
    assert.deepEqual(r.gastos, [], t);
    assert.equal(r.reply.split(AVISO).length, 2, `${t}: ${r.reply}`);
    assert.match(r.reply, /Livre no mês|Para hoje dá/, `${t}: ${r.reply}`);
    assert.doesNotMatch(r.reply, /Ainda sobram/, `${t}: ${r.reply}`);
  }
  const c = await manda("faz um pix de 50 pra ana e me diz quanto posso gastar", { resposta: "O Pix eu não faço. Hoje dá para gastar, sim." });
  assert.equal(c.reply.split(AVISO).length, 2, c.reply);
  assert.match(c.reply, /Hoje dá para gastar, sim\./);
  // a pergunta com o pedido dentro, e com o "também"
  for (const t of ["consegue fazer um pix de 50 pra ana?", "oi, bom dia! faz um pix de 50 pra ana?"]) assert.equal((await manda(t, null)).reply.split(AVISO).length, 2, t);
  for (const t of ["20 no uber, e também manda um pix de 50 pra ana", "você pode mandar um pix de 50 pra ana e anotar 20 no uber?"]) assert.deepEqual((await manda(t, null)).gastos, [["Uber", 20]], t);
  // o que ela já fez continua sendo gasto, e "quanto" e "como" dentro do pedido não são outra coisa
  for (const x of [null, { acoes: [gasto(50, "Ana")] }]) assert.deepEqual((await manda("paguei 50 no pix pra Ana", x)).gastos, [["Ana", 50]]);
});

test("a última senha da fila dita no áudio também some: a frase chega entre aspas", async () => {
  for (const t of ["gastei 50 no mercado, senhas 4821, 5932", "mercado 50, a senha do cartão 4821, do banco 5932", "mercado 50, senha do cofre 48-21-59", "senhas:\n1) 4821\n2) 5932", "senhas:\n1- 4821\n2- 5932"]) {
    const gastos = /50/.test(t.slice(0, 20)) ? [gasto(50, "Mercado")] : [], r = await manda(t, { acoes: gastos, resposta: "Tudo certo." }, { rotulo: `Áudio: “${t}”`, prefixo: `Ouvi: “${t}”` });
    assert.deepEqual(r.gastos, gastos.map(() => ["Mercado", 50]), t);
    for (const s of ["4821", "5932", "48-21"]) assert.ok(!`${r.reply}${r.doc}${r.saiu}`.includes(s), `${t}: ${s}`);
  }
});

test("a senha com o número na frente, sem vírgula, em lista e com traço: não vira valor, não fica guardada e não sai", async () => {
  for (const [t, gastos] of [
    ["4821 senha do cartão", []], ["4821 senha do cartão e 5932 senha do banco", []], ["4821 senha do cartão e gastei 50 no mercado", [["Mercado", 50]]], ["mercado 50\n4821 senha do cartão", [["Mercado", 50]]],
    ["gastei 50 no mercado e 4821 senha do cartão", [["Mercado", 50]]], ["senhas: 1. 4821 2. 5932", []], ["senhas:\n4821 banco\n5932 cartão", []], ["minhas senhas:\n4821\n5932", []], ["senha do cofre 48-21-59", []], ["senha cofre 48-21-59", []],
    ["48-21-59 é a senha do cofre", []], ["48-21-59 senha do cofre", []], ["minha senha é 4821, a da minha mãe é 5932", []],
  ] as [string, [string, number][]][]) for (const claude of [null, { acoes: gastos.map(([nome, v]) => gasto(v, nome)), resposta: "Tudo certo." }]) {
    const r = await manda(t, claude);
    assert.deepEqual(r.gastos, gastos, `${t}: ${r.reply}`);
    for (const s of ["4821", "5932", "48-21", "4.821", "5.932"]) assert.ok(!`${r.reply}${r.doc}${r.saiu}`.includes(s), `${t}: ${s}`);
  }
  const { semSegredos } = await import("../src/lib/segredos");
  // o que é valor continua à vista
  for (const t of ["120 senha do estacionamento", "mercado 50 e 120 senha do estacionamento", "paguei 1200 senha do banco travou", "recebi 1200\nsenha do banco"]) assert.equal(semSegredos(t), t);
  assert.ok(!semSegredos("senha: mercado 250").includes("250"), "na dúvida, some: como já era");
});

test("telefone sem DDD some da lista de erros; valor, data e código ficam", async () => {
  const { semDadosPessoais } = await import("../src/lib/erros");
  for (const x of ["90000-0000", "900000000", "9 0000-0000", "9 0000 0000", "90000 0000", "3000-0000", "telefone 30000000", "mobilePhone: 30000000", "Telefone informado 30000000 inválido"]) assert.doesNotMatch(semDadosPessoais(`o número ${x}, tente de novo`), /0000/, x);
  for (const x of ["R$ 1.234,56", "R$ 900000000", "R$ 1234567890", "valor 33334444", "12345678,90", "2026-12-27", "27/12/2026", "20261227", "2026-2027", "2026-1227", "pay_900000000", "cus_000005219613", "90000 ms", "das 10:00 às 20:00"]) assert.equal(semDadosPessoais(`cobrança ${x} recusada`), `cobrança ${x} recusada`);
});

const CONTAS: [string, number][] = [["Aluguel", 950], ["Luz", 165], ["Internet", 100]];
const pagar = (descricao: string, valor: number | null) => ({ ...gasto(0, descricao), tipo: "pagar_conta", valor });
const PIX = "Pix e transferência eu não faço: não mexo no seu dinheiro.", PAGAR = "Pagar eu não consigo: quem paga é você";

test("pedir para o app pagar nunca dá baixa: \"faz o pix do aluguel 950\", \"paga minha luz e internet 100\"", async () => {
  for (const [t, aviso, gastos, lido] of [
    ["faz o pix do aluguel 950", PIX, [], [pagar("Aluguel", 950)]], ["manda o pix do aluguel 950", PIX, [], [pagar("Aluguel", 950)]], ["faz a transferencia do aluguel 950", PIX, [], [pagar("Aluguel", 950)]],
    ["faz o pix da conta de luz 165", PIX, [], [pagar("Luz", 165)]], ["faz um pix de 165 da luz", PIX, [], [pagar("Luz", 165)]], ["faz um pix 165 da luz", PIX, [], [pagar("Luz", 165)]], ["aluguel 950, faz o pix", PIX, [], [pagar("Aluguel", 950)]],
    ["faz o pix\naluguel 950", PIX, [], [pagar("Aluguel", 950)]], ["faz um pix de 50 pra ana, luz 165", PIX, [], [pagar("Luz", 165)]], ["manda o pix do almoço 35", PIX, [], [gasto(35, "Almoço")]], ["faz a transferencia da faculdade 900", PIX, [], [gasto(900, "Faculdade")]],
    ["paga minha luz e internet 100", PAGAR, [], [pagar("Luz", null), pagar("Internet", 100)]], ["paga meu aluguel e a luz 165", PAGAR, [], [pagar("Aluguel", null), pagar("Luz", 165)]], ["paga minha internet 100", PAGAR, [], [pagar("Internet", 100)]],
    ["paga pra mim:\nluz 165\ninternet 100", PAGAR, [], [pagar("Luz", 165), pagar("Internet", 100)]], ["paga meu aluguel 950", PAGAR, [], [gasto(950, "Aluguel")]],
    // o que ela contou junto continua entrando
    ["gastei 20 no uber e faz o pix do aluguel 950", PIX, [["Uber", 20]], [gasto(20, "Uber"), pagar("Aluguel", 950)]], ["gastei 20 no uber e paga meu aluguel", PAGAR, [["Uber", 20]], [gasto(20, "Uber"), pagar("Aluguel", null)]],
    ["faz um pix de 50 pra ana, mercado 30", PIX, [["Mercado", 30]], [gasto(30, "Mercado")]], ["faz o pix do almoço 35 e uber 20", PIX, [["Uber", 20]], [gasto(20, "Uber"), gasto(35, "Almoço")]],
  ] as [string, string, [string, number][], unknown[]][]) for (const claude of [null, { acoes: lido }]) {
    const r = await manda(t, claude, {}, CONTAS);
    assert.deepEqual([r.gastos, r.pagas], [gastos, []], `${t}: ${r.reply}`);
    assert.equal(r.reply.split(aviso).length, 2, `${t}: ${r.reply}`);
    assert.doesNotMatch(r.reply, /Paga:|saíram do seu bolso/, t);
  }
  // o que ela já pagou, e disse, continua dando baixa
  for (const claude of [null, { acoes: [pagar("Luz", null)] }]) for (const t of ["paguei a luz e manda um pix de 50 pra ana", "paga meu aluguel e paguei a luz"]) assert.deepEqual((await manda(t, claude, {}, CONTAS)).pagas, ["Luz"], t);
  // ele respondeu direito: vale a resposta dele, sem mais nenhuma pergunta
  for (const resposta of ["Pix eu não faço, quem paga é você pelo app do banco.", "Isso eu não consigo fazer. Quer que eu te lembre amanhã?"]) assert.equal((await manda("faz o pix do aluguel 950", { resposta }, {}, CONTAS)).reply, resposta);
});

test("\"peça carro 300\" é a peça do carro; e o que o cérebro leu como gasto entra, sem \"eu não faço\" por cima", async () => {
  for (const [t, gastos] of [["peça carro 300", [["Peça carro", 300]]], ["oficina 200, peça carro 300", [["Oficina", 200], ["Peça carro", 300]]], ["peça carro 300 e gasolina 100", [["Gasolina", 100], ["Peça carro", 300]]], ["peça moto 150", [["Peça moto", 150]]], ["transferência joão 200", [["Transferência joão", 200]]], ["fecha a conta do bar 90", [["Fecha a conta do bar", 90]]]] as [string, [string, number][]][])
    for (const claude of [null, { acoes: gastos.map(([nome, v]) => gasto(v, nome)) }]) {
      const r = await manda(t, claude);
      assert.deepEqual(r.gastos, gastos, `${t}: ${r.reply}`);
      assert.doesNotMatch(r.reply, /eu não/, t);
    }
  for (const [t, nome, v] of [["compra roupa pra mim 120", "Roupa", 120], ["compra bitcoin 100", "Bitcoin", 100], ["fecha a conta em 90", "Conta", 90], ["paga essa fatura 300", "Fatura", 300]] as [string, string, number][]) {
    const r = await manda(t, { acoes: [gasto(v, nome)] }, {}, CONTAS);
    assert.deepEqual([r.gastos, r.pagas], [[[nome, v]], []], `${t}: ${r.reply}`);
    assert.doesNotMatch(r.reply, /eu não/, t);
  }
  assert.equal((await manda("compra um tênis pra mim", { resposta: "Quanto custa? Eu vejo se cabe." })).reply, "Quanto custa? Eu vejo se cabe.");
  // o pedido de verdade continua sendo pedido: sem ele, quando ele disse que não faz, e no Pix
  const PEDIR = "Pedir por você eu não consigo.";
  for (const t of ["peça um carro pra mim", "peça uma pizza pra mim", "compra um tênis pra mim", "chama um uber pra mim"]) for (const c of [null, {}]) assert.ok((await manda(t, c)).reply.startsWith(PEDIR), t);
  assert.deepEqual((await manda("faz um pix de 50 pra ana e compra roupa pra mim 120", { acoes: [gasto(50, "Ana"), gasto(120, "Roupa")] })).gastos, [["Roupa", 120]]);
});

test("a chave Pix de quem recebeu nunca vira valor: \"paguei 30 pro pedreiro pix 11988880000\" são 30", async () => {
  const { semSenha } = await import("../src/lib/segredos");
  for (const chave of ["11988880000", "11 98888-0000", "(11) 98888-0000", "11 9 8888 0000", "+55 11 98888-0000", "98888-0000", "529.982.247-25", "52998224725", "11222333000181", "11.222.333/0001-81"]) {
    for (const t of [`paguei 30 pro pedreiro pix ${chave}`, `paguei 30 pro pedreiro, chave ${chave}`, `pix ${chave} paguei 30 pro pedreiro`]) assert.deepEqual((await manda(t, null)).gastos, [["Pedreiro", 30]], t);
    assert.deepEqual((await manda(`paguei 30 pro pedreiro pix ${chave}`, { acoes: [gasto(30, "Pedreiro")] })).gastos, [["Pedreiro", 30]], chave);
    assert.deepEqual((await manda(`gastei 20 no uber e paguei 30 pro pedreiro pix ${chave}`, null)).gastos, [["Pedreiro", 30], ["Uber", 20]], chave);
    // só a chave, sem dizer quanto: pergunta, e não anota
    for (const t of [chave, `paguei o pedreiro pix ${chave}`]) assert.deepEqual((await manda(t, null)).gastos, [], t);
  }
  assert.deepEqual((await manda("paguei 30 pro pedreiro cpf 52998224725", null)).gastos, [["Pedreiro", 30]], "o nome sai inteiro");
  // o que é valor, o lembrete, a chave dela e o boleto ficam como estavam
  for (const t of ["comprei um carro por 95000", "gastei 1.200,50 no mercado", "recebi 10 1200 3400", "recebi (extra) 45 1200 3400", "gastei 1500-2000 no carro", "me lembra de ligar pra 11988880000 amanhã", "minha chave pix é 11988880000", "34191.79001 01043.510047 91020.150008 1 96610000014500"]) assert.equal(semSenha(t), t);
});

test("sem o cérebro, \"faz o pix do aluguel 950\" pergunta se ela já pagou, e só o sim dá baixa", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store"), { runText } = await import("../src/lib/commands");
  const { criarUsuario } = await import("../src/lib/usuarios"), { mutate } = await import("../src/lib/store");
  const um = await manda("faz o pix do aluguel 950", null, {}, CONTAS);
  assert.ok(um.reply.endsWith("\n\nVocê já pagou o aluguel?"), um.reply);
  assert.deepEqual([um.pagas, um.botoes], [[], [{ titulo: "Já paguei", texto: "paguei aluguel 950" }]]);
  const duas = await manda("paga minha luz e internet 100", null, {}, CONTAS);
  assert.match(duas.reply, /Você já pagou a luz e a internet\? Se foi só uma, mande o nome: \*paguei luz\*\.$/);
  // sem conta dela no pedido, só o aviso; e a chave Pix não é um documento
  assert.doesNotMatch((await manda("faz um pix de 50 pra ana", null, {}, CONTAS)).reply, /já pagou/);
  assert.doesNotMatch((await manda("paguei 30 pro pedreiro pix 11988880000", null)).reply, /documento/);
  for (const [i, [resposta, pagas]] of ([["sim", [20]], ["não", []], ["ainda não", []], ["paguei aluguel 950", [20]]] as [string, number[]][]).entries()) {
    const id = (await criarUsuario(`Resposta ${i}`, `respostapix${i}`, `senha-da-resposta-${i}`)).usuario!.id;
    await comUsuario(id, async () => {
      await mutate((d: any) => { d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.months = [{ key: "2026-12", guardado: null }]; d.recurring = [{ id: 20, conta: "Aluguel", valor: 950, dia: 20, ativo: true, inicio: "2026-12", fim: null, parcelas: null, tipo: "Fixa", categoria: null, obs: null }]; });
      for (const t of ["faz o pix do aluguel 950", resposta]) await runText(t, { source: "whatsapp", today: "2026-12-14", hora: 12, agora: new Date() });
      const d = (await readDoc()) as any;
      assert.deepEqual([d.recurringPaid.filter((x: any) => x.pago).map((x: any) => x.recurringId), d.bills.length], [pagas, 0], resposta);
    });
  }
});
