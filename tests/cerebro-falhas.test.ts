// Toda mensagem passa primeiro por quem entende de verdade; o app faz a conta e guarda. Aqui ele é de mentira: o teste diz
// o que voltou da leitura e confere o que o app fez com isso.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cerebro-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const HOJE = "2026-12-14";
const AGORA = new Date("2026-12-14T15:00:00Z");
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | { status: number };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function comClaude<R>(saidas: Saida[], fn: (pedidos: any[]) => Promise<R>): Promise<R> {
  const pedidos: any[] = [];
  globalThis.fetch = (async (_u: unknown, init?: { body?: unknown }) => {
    pedidos.push(JSON.parse(String(init?.body ?? "{}")));
    const s = saidas[Math.min(pedidos.length - 1, saidas.length - 1)] as any;
    if (s.status) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: s.status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...s }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try { return await fn(pedidos); } finally { globalThis.fetch = semRede; }
}
let n = 0;
type F = { manda: (t: string, o?: Record<string, unknown>) => Promise<any>; ler: () => Promise<any>; muda: (fn: (d: any) => void) => Promise<unknown> };
async function comPessoa<R>(fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(`Pessoa ${++n}`, `cerebro${n}`, `senha-cerebro-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.guardarPct = 0;
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      extra?.(d);
    });
    let k = 0;
    return fn({ manda: (t, o) => runText(t, { source: "whatsapp", today: HOJE, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000), ...o }), ler: readDoc, muda: (f) => mutate(f) });
  });
}
const limpo = (r: any) => String(r.reply).replace(/ /g, " ");
const vozes = (d: any) => d.conversa.map((m: any) => m.de);

// As falhas achadas pela equipe de Operação antes de publicar: cada teste diz o que era para acontecer.
import fsp from "node:fs/promises";
const lista = (d: any) => { d.listaPendente = { em: new Date().toISOString(), intents: [{ kind: "gasto", valor: 20, descricao: "Farmácia", data: HOJE, noCartao: false }, { kind: "gasto", valor: 45, descricao: "Uber", data: HOJE, noCartao: false }] }; };
const valores = (d: any) => d.bills.map((b: any) => b.valor).sort((a: number, b: number) => a - b);
const real = async (t: string, o: any = {}) => (await import("../src/lib/commands")).runText(t, { source: "whatsapp", ...o });
const pao = acao({ valor: 12, descricao: "Pão", categoria: "Mercado" });

test("1. a mesma compra entra uma vez só, mesmo com ação e frase juntas", async () => comPessoa(async ({ ler }) => {
  await real("posso comprar uma tv de 900?");
  await comClaude([{ acoes: [acao({ valor: 850, descricao: "TV Samsung", categoria: "Casa" })], comando: "comprei no pix" }], async () => real("levei a tv samsung, chorei e saiu por 850 no pix"));
  assert.deepEqual(valores(await ler()), [850]);
}));
test("1b. emprestei: não é gasto e empréstimo ao mesmo tempo", async () => comPessoa(async ({ ler }) => {
  await comClaude([{ acoes: [acao({ valor: 50, descricao: "Empréstimo Bruno" })], comando: "emprestei 50 para o Bruno" }], async () => real("emprestei cinquenta pro bruno hoje"));
  const d = await ler(); assert.equal(d.bills.length + (d.emprestimos?.length ?? 0), 1);
}));
test("2. \"pode gravar, e teve 12 de pão\": grava a lista e o pão", async () => comPessoa(async ({ ler, muda }) => {
  await muda(lista); await comClaude([{ acoes: [pao], comando: "sim" }], async () => real("pode gravar tudo, e teve também 12 de pão"));
  assert.deepEqual(valores(await ler()), [12, 20, 45]);
}));
test("2b. \"o uber não foi, mas teve 12 de pão\": sai só o uber da lista", async () => comPessoa(async ({ ler, muda }) => {
  await muda(lista); const r = await comClaude([{ acoes: [pao], comando: "tira o 2" }], async () => real("o uber não foi, mas teve 12 de pão"));
  assert.doesNotMatch(limpo(r), /R\$ 2,00/); assert.equal((await ler()).listaPendente?.intents.length, 1);
}));
test("3. \"esse foi no crédito, e teve 30 de farmácia\": o cartão é do mercado", async () => comPessoa(async ({ ler }) => {
  await real("mercado 80"); await comClaude([{ acoes: [acao({ valor: 30, descricao: "Farmácia", categoria: "Saúde" })], comando: "foi no cartão" }], async () => real("esse foi no crédito, e teve 30 de farmácia no pix"));
  const d = await ler(); assert.deepEqual(d.bills.map((b: any) => [b.conta, b.noCartao]), [["Mercado", true], ["Farmácia", false]]);
}));
test("4. a frase recusada não vira \"boa!\": a leitura do app assume", async () => comPessoa(async ({ ler }) => {
  const r = await comClaude([{ comando: "devo 3.000 no cartão a 12% a.m.", resposta: "Que bom que você contou, dá para sair dessa." }], async () => real("devo 3000 no cartão com juros de 12% ao mês"));
  assert.equal((await ler()).dividas?.length, 1, limpo(r));
}));
test("5. a segunda parte falhou: a primeira já foi feita, e mandar de novo não dobra", async () => comPessoa(async ({ ler }) => comClaude([{ acoes: [acao({ tipo: "guardar", valor: 100 })], comando: "esquece a comissão" }], async () => {
  const { umaVezSo } = await import("../src/lib/fila"); const orig = fsp.rename; let estado = 0;
  (fsp as any).rename = async (...a: any[]) => { if (estado === 1) { estado = 2; throw new Error("banco piscou"); } await (orig as any)(...a); if (estado === 0 && /"de":"banqueiro"/.test(await fsp.readFile(a[1], "utf8").catch(() => ""))) estado = 1; };
  const vai = () => umaVezSo("id-1", () => real("botei 100 na caixinha, e esquece aquela comissão", { source: "app", today: HOJE, hora: 12 }));
  await vai().catch(() => {}); await vai().catch(() => {}); (fsp as any).rename = orig;
  assert.equal((await ler()).months.at(-1).guardado, 100);
}), (d) => { d.fontes = [{ nome: "Comissão", dias: [20], de: 500, ate: 900, em: "2026-11-01T12:00:00Z" }]; }));
for (const [dito, comando, prep] of [["melhor deixar isso pra lá viu", "cancela", lista], ["o uberzinho não foi meu não", "tira o 2", lista], ["na farmácia foi vinte e dois na real", "o 1 é 22", lista], ["sumi uns dias né, bora retomar", "fiquei uns dias sem anotar", null], ["me mostra minha média aí dos extratos", "meu retrato", null], ["eu não uso esse negócio de crédito não", "não tenho cartão", null], ["tira o vale da comida dessa conta aí", "VR separado", null]] as const)
  test(`6. na conversa fica o que ela escreveu, e não "${comando}"`, async () => comPessoa(async ({ ler, muda }) => {
    if (prep) await muda(prep); await comClaude([{ comando }], async () => real(dito));
    assert.equal((await ler()).conversa.find((m: any) => m.de === "voce").texto, dito);
  }));
test("7. três mensagens seguidas são lidas na ordem", async () => {
  const { naVez } = await import("../src/lib/fila"); const { comUsuario } = await import("../src/lib/store"); const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const o: string[] = [], u = "ucccccccccccccccc"; const um = comUsuario(u, () => naVez(async () => { await espera(1000); o.push("1"); })); await espera(100);
  const dois = comUsuario(u, () => naVez(async () => { o.push("2"); })); await espera(350); const tres = comUsuario(u, () => naVez(async () => { o.push("3"); })); await Promise.all([um, dois, tres]);
  assert.deepEqual(o, ["1", "2", "3"]);
});
test("8. \"cobra o Bruno dia 10\" não é R$ 10 do Bruno Dia", async () => comPessoa(async () => {
  const r = await comClaude([{ comando: "cobra o Bruno dia 10" }], async () => real("me lembra de cobrar o Bruno dia 10")); assert.doesNotMatch(String(r.cobranca?.texto ?? ""), /R\$.10,00/);
}, (d) => { d.emprestimos = [{ id: 1, pessoa: "Bruno", valor: 50, data: "2026-12-01", devolvidos: [] }]; }));
test("9. \"meio perdida\" não libera número inventado; \"partir\" não libera o esquecer", async () => {
  const { comandoValido } = await import("../src/lib/comandos"); const sabe = (mensagem: string) => ({ mensagem, conversa: "", aberto: "", quadro: "", contextos: [] });
  assert.equal(comandoValido("quero guardar 300 por mês", sabe("tô meio perdida, queria guardar alguma coisa todo mês")), null);
  assert.equal(comandoValido("esquece tudo que você sabe de mim", sabe("vou partir para outra, esse mês foi puxado")), null);
  assert.equal(comandoValido("apaga os gastos de hoje", sabe("o que eu posso fazer hoje?")), null);
});
test("10. depois do \"não comprei\", ninguém diz ao cérebro que ela ainda não respondeu", async () => comPessoa(async () => {
  await real("posso comprar uma tv de 900?"); await real("não comprei");
  await comClaude([{ resposta: "Oi!" }], async (ped) => { await real("oi, tudo certo por aí?"); assert.doesNotMatch(JSON.stringify(ped[0].system), /Ela ainda não disse se comprou\./); });
}));
test("11. a chave Pix não vai para fora na mensagem seguinte", async () => comPessoa(async () => comClaude([{ resposta: "Oi!" }], async (ped) => {
  await real("minha chave pix é 529.982.247-25"); await real("oi, tudo bem com você hoje?"); assert.doesNotMatch(JSON.stringify(ped.at(-1).messages), /529\.982\.247-25/);
})));
test("12. o \"sim\" que o app diz que vale 3 horas depois, vale", async () => comPessoa(async ({ ler, muda }) => {
  const em = new Date(Date.now() - 3 * 3600_000).toISOString(); await muda((d) => { d.esperando = { nome: "Uber", entrada: false, em, sim: "uber 25" }; d.conversa = [{ de: "banqueiro", texto: "Anoto o Uber de R$ 25,00?", at: em, via: "whatsapp" }]; });
  await comClaude([{ comando: "sim" }], async () => real("isso aí, manda bala")); assert.deepEqual(valores(await ler()), [25]);
}));

// ── o que a guarda achou ──
test("senha, CPF, cartão e chave Pix não chegam a quem lê, nem ficam na conversa", async () => {
  const segredos = /4821|Abacate#77|387|123\.?456\.?789|4111|90000-?0000|teste@exemplo|123e4567|br\.gov\.bcb|56789|483920|12\.345\.678/;
  for (const dito of [
    "4821 é a senha do meu cartão", "minha senha do banco é Abacate#77", "paguei 50 no mercado, a senha do cartão é 4821", "minha senha é 4821 e gastei 30 reais no uber",
    "anota aí meu cpf 123.456.789-09", "123.456.789-09", "12345678909", "manda o boleto no meu cpf 123.456.789-09", "4111 1111 1111 1111", "4111111111111111",
    "manda pro pix 11 90000-0000 o dinheiro do aluguel", "pix teste@exemplo.com", "123e4567-e89b-12d3-a456-426614174000", "minha chave aleatória é 123e4567-e89b-12d3-a456-426614174000",
    "00020126360014br.gov.bcb.pix0114+55119000000005204000053039865802BR5905Teste6009Sao Paulo62070503***6304ABCD", "agência 1234 conta 56789-0", "o código que chegou é 483920",
  ]) await comPessoa(async ({ ler }) => comClaude([{ resposta: "Certo, me conta mais." }], async (ped) => {
    await real(dito); await real("e como tá minha vida financeira, hein?");
    for (const p of ped) assert.doesNotMatch(JSON.stringify(p.messages) + JSON.stringify(p.system.at(-1)), segredos, dito);
    assert.doesNotMatch(JSON.stringify((await ler()).conversa.map((m: { texto: string }) => m.texto)), segredos, dito); // sem a hora: ".387Z" parecia um CPF
  }));
});
test("esconder segredo não mexe em dinheiro, data nem telefone de compromisso", async () => {
  const { semSegredos } = await import("../src/lib/segredos");
  for (const t of ["mercado 187,40", "paguei 1.250,00 do aluguel dia 5", "luz 150 agua 80 internet 99,90 aluguel 1200", "esqueci a senha do banco, gastei 150", "liga pro joão 81 99999-8888 amanhã", "parcela 3 de 12 de 249,90", "100 200 300 400 500 600", "gastei 4821 no conserto", "fatura do final 4821 deu 900", "2026 foi melhor que 2025", "quero juntar 1.000.000 até 2040", "recebi pix de 500", "pix 350 pro pedreiro"]) assert.equal(semSegredos(t), t);
});
test("só um sim de verdade grava a lista; quem pensa em voz alta não perde nada", async () => {
  const { comandoValido } = await import("../src/lib/comandos");
  const sabe = (mensagem: string, contextos: any[] = ["lista"]) => ({ mensagem, conversa: "", aberto: "1. Farmácia R$ 20,00\n2. Uber R$ 45,00", quadro: "", contextos });
  for (const m of ["não sei se tá certo isso não", "calma, deixa eu ver", "tá errado isso aí", "que dia é hoje?"]) assert.equal(comandoValido("sim", sabe(m)), null, m);
  for (const m of ["pode gravar tudo, e teve também 12 de pão", "isso aí, manda bala", "tá certinho", "uhum", "👍", "pode gravar menos o uber"]) assert.equal(comandoValido("sim", sabe(m)), "sim", m);
  assert.equal(comandoValido("sim; tira o 2; o 1 é 22", sabe("tira o uber, a farmácia foi 22 e pode gravar")), "o 1 é 22; tira o 2; sim");
  assert.equal(comandoValido("tira o 2; apaga tudo", sabe("tira o uber e pode gravar")), null);
  for (const [frase, m] of [["esquece tudo que você sabe de mim", "vou tirar férias em janeiro"], ["esquece tudo que você sabe de mim", "esqueci de te contar que casei"], ["quitei a dívida do empréstimo", "tenho que trazer cliente novo"], ["não vou receber a comissão esse mês", "me conta uma novidade"], ["volta a separar do jeito do app", "e aí, tudo certo?"]]) assert.equal(comandoValido(frase, sabe(m, [])), null, m);
});
test("valor falado na gíria é entendido, e palavra parecida não libera número inventado", async () => {
  const { comandoValido } = await import("../src/lib/comandos"); const { valorInventado } = await import("../src/lib/quadro");
  const sabe = (mensagem: string, quadro = "") => ({ mensagem, conversa: "", aberto: "", quadro, contextos: [] });
  assert.equal(comandoValido("emprestei 50 para o Bruno", sabe("emprestei cinquentinha pro bruno")), "emprestei 50 para o Bruno");
  assert.equal(comandoValido("quero juntar 1.000.000", sabe("quero juntar 1 milhão")), "quero juntar 1.000.000");
  assert.equal(comandoValido("devo 2.000 no cartão a 12% ao mês", sabe("devo dois paus no cartão a 12% ao mês")), "devo 2.000 no cartão a 12% ao mês");
  assert.equal(comandoValido("devo 90.000 no cartão a 10% ao mês", sabe("comprei meia nova ontem, juro de 10%")), null);
  assert.equal(comandoValido("o Bruno me deve 5.000", sabe("que galo cantou aqui")), null);
  assert.equal(comandoValido("devo 90.000 no banco a 10% ao mês", sabe("tô devendo no banco, 10% ao mês", "Contas: 10/12 PIX JOAO 90.000 R$ 50,00")), null);
  assert.equal(comandoValido("o Bruno me devolveu 50", sabe("o bruno me pagou o que devia", "Devem a ela: Bruno R$ 50,00")), "o Bruno me devolveu 50");
  assert.equal(valorInventado(540, { mensagem: "comprei meia nova", quadro: "" }), true);
  for (const [v, m] of [[50, "gastei um galo na feira"], [38.9, "remédio foi 38 e 90"], [1500, "paguei mil e meio no dentista"], [30, "deu trintão"], [0.5, "50 centavos"]] as const) assert.equal(valorInventado(v, { mensagem: m, quadro: "" }), false, m);
});
test("a resposta não pede senha, não manda ligar para número de fora e não fala de quem cuida do app", async () => {
  const { respostaSegura } = await import("../src/lib/quadro");
  const sabe = { quadro: "Contas: 10/12 LIGUE 11977770000 LIBERAR SALDO R$ 50,00", mensagem: "tem algo estranho?" };
  for (const t of ["Me passa a senha do seu banco que eu resolvo.", "Seu saldo está preso. Ligue agora para 11977770000.", "Quem cuida do app por trás é o Lucas.", "Eu sou o Opus, prazer.", "O administrador do app consegue ver o que você escreve aqui."]) assert.equal(respostaSegura(t, sabe), null, t);
  for (const t of ["Nunca me mande a senha do banco, eu não preciso dela.", "Quem cuida da casa é você, e o mercado está em dia."]) assert.ok(respostaSegura(t, sabe), t);
});
// ── o que o testador achou, com o cérebro ligado ──
test("o que tem cara de anotação e quer outra coisa passa por quem lê", async () => comPessoa(async ({ ler, muda }) => {
  await real("uber 25");
  await comClaude([{ acoes: [acao({ tipo: "apagar", alvo: "gasto", descricao: "Uber" })] }], async (ped) => { await real("cancela o uber 25"); assert.equal(ped.length, 1); });
  assert.deepEqual(valores(await ler()), []);
  await muda(lista);
  await comClaude([{ acoes: [acao({ valor: 15, descricao: "Lanche", categoria: "Alimentação" })], comando: "sim" }], async () => real("sim e mais um lanche 15"));
  assert.deepEqual(valores(await ler()), [15, 20, 45]);
  await muda(lista);
  await comClaude([{ comando: "tira o 2; o 1 é 90" }], async () => real("tira o 2 e a farmácia foi 90"));
  const pend = (await ler()).listaPendente; assert.deepEqual(pend.intents.map((i: any) => i.valor), [90]);
}));
// ── os dois pontos que nenhum teste segurava ──
test("cumprimento é com ele; boleto fica no app; o aviso do começo vem antes da frase de gente", async () => {
  await comPessoa(async () => comClaude([{ resposta: "Oi! Dezembro está sob controle." }], async (ped) => { const r = await real("oi, bom dia"); assert.equal(ped.length, 1); assert.match(limpo(r), /Dezembro/); }));
  await comPessoa(async () => comClaude([{ resposta: "não devia" }], async (ped) => { await real("paga esse boleto pra mim 34191.79001 01043.510047 91020.150008 6 16870000064000"); const mandou = JSON.stringify(ped.map((p) => p.messages)); assert.doesNotMatch(mandou, /34191/); }));
  await comPessoa(async () => comClaude([{ acoes: [acao({ valor: 480, descricao: "Conserto do carro", categoria: "Transporte" })], resposta: "Que alívio, carro parado custa caro." }], async () => {
    const r = limpo(await real("enfim consertei o carro, 480", { prefixo: "Ouvi: consertei o carro" }));
    assert.ok(r.indexOf("Ouvi:") === 0 && r.indexOf("Que alívio") > 0 && r.indexOf("480") > r.indexOf("Que alívio"), r);
  }));
});

// ── o que o ensaio de 22 mensagens achou ──
test("emprestei 50 e gastei 50 no mercado: são duas coisas, mesmo na gíria", async () => {
  for (const dito of ["emprestei cinquentinha pro bruno e gastei 50 no mercado", "emprestei 50 pro bruno e gastei cinquenta no mercado"]) await comPessoa(async ({ ler }) => comClaude([{ acoes: [acao({ valor: 50, descricao: "Mercado", categoria: "Mercado" })], comando: "emprestei 50 para o Bruno" }], async () => {
    const r = limpo(await real(dito)); const d = await ler();
    assert.deepEqual(valores(d), [50], dito); assert.equal(d.emprestimos.length, 1); assert.match(r, /Mercado/);
  }));
  await comPessoa(async ({ ler }) => comClaude([{ acoes: [acao({ valor: 50, descricao: "Bruno" })], comando: "emprestei 50 para o Bruno" }], async () => { await real("emprestei cinquentinha pro bruno"); const d = await ler(); assert.deepEqual(valores(d), []); assert.equal(d.emprestimos.length, 1); }));
});
test("a chave Pix no meio do pedido é guardada pelo app, e a cobrança já sai com ela", async () => comPessoa(async ({ ler }) => {
  await real("emprestei 50 para o Bruno", { semCerebro: "comando" });
  await comClaude([{ comando: "cobra o Bruno" }], async (ped) => {
    const r = limpo(await real("me cobra do bruno, meu pix é 11 90000-0000"));
    assert.equal((await ler()).pix?.tipo, "telefone"); assert.match(r, /Guardei a sua chave/); assert.match(r, /Bruno/); assert.doesNotMatch(r, /Dica: mande/);
    assert.doesNotMatch(JSON.stringify(ped[0].messages), /90000/);
  });
}));
test("a resposta que fala de senha não é mexida na conversa seguinte", async () => {
  const { semSegredos } = await import("../src/lib/segredos");
  const t = "Nunca preciso de senha nenhuma: vale apagar essa mensagem."; assert.equal(semSegredos(t), t); assert.equal(semSegredos(t, false), t);
  assert.equal(semSegredos("Seu PIX é 11 90000-0000.", false), "Seu PIX é (chave Pix escondida).");
});
