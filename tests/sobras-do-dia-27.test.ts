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
async function manda(texto: string, claude: Record<string, unknown> | null, opts: Record<string, unknown> = {}) {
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
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
    });
    leu = claude; saiu = ""; if (claude) process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
    try {
      const r = await runText(texto, { source: "whatsapp", today: "2026-12-14", hora: 12, agora: new Date("2026-12-14T15:00:00Z"), ...opts });
      const d = (await readDoc()) as any;
      return { reply: String(r.reply).replace(/\u00a0/g, " "), gastos: d.bills.map((b: any) => [b.conta, b.valor]).sort(), doc: JSON.stringify(d), saiu };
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
