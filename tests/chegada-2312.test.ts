// Auditoria de 23/12, segunda parte: quem acabou de chegar e ainda não disse quanto ganha. Nada de "livre" negativo nem
// "mês no vermelho"; os avisos não se repetem no mesmo dia; e o pedido de ajuda é entendido do jeito que se escreve.
// Dados inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chegada2312-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;
const DateReal = Date;
function relogio(iso: string) {
  const t = DateReal.parse(iso);
  globalThis.Date = class extends DateReal {
    constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(t); }
    static now() { return t; }
  } as DateConstructor;
}
after(() => { globalThis.Date = DateReal; fs.rmSync(dir, { recursive: true, force: true }); });

async function pessoa(nome: string, zap: string) {
  const { cadastrar } = await import("../src/lib/usuarios");
  const { ADMIN, comUsuario, mutate, mutateDe } = await import("../src/lib/store");
  const id = (await cadastrar({ nome, whatsapp: zap, senha: "senha-de-teste-1" } as never)).usuario!.id;
  await mutateDe(ADMIN, (d) => { d.usuarios!.find((x) => x.id === id)!.acesso = { status: "teste", desde: "2026-12-20", ate: "2027-01-31" } as never; });
  await comUsuario(id, () => mutate((d) => { d.settings.recebe = "variavel" as never; }));
  return <T>(fn: () => Promise<T>) => comUsuario(id, fn);
}

test("sem nenhum ganho anotado, nenhuma resposta mostra dinheiro negativo nem 'sem folga': pede quanto a pessoa ganha", async () => {
  relogio("2026-12-29T15:00:00Z");
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const como = await pessoa("Lia Teste", "81900000031");
  const fala = (t: string) => como(() => runText(t, { source: "whatsapp" }));
  await fala("padaria 14,50");
  await fala("uber 36");
  for (const t of ["quanto posso gastar hoje?", "quanto posso gastar?", "resumo", "posso gastar 100?", "como foi minha semana?", "vou gastar 80 com presente amanhã"]) {
    const r = await fala(t);
    const tudo = [r.reply, r.whatsapp, r.resumo?.legenda, r.gastar?.legenda, r.semana?.legenda].filter(Boolean).join("\n");
    assert.doesNotMatch(tudo, /-\s?R\$|sem folga|vermelho|passou d/i, `${t} → ${tudo}`);
  }
  for (const t of ["quanto posso gastar hoje?", "quanto posso gastar?", "resumo", "posso gastar 100?"]) {
    const r = await fala(t);
    assert.match([r.whatsapp ?? r.reply, r.gastar?.legenda].join("\n"), /quanto você ganha/, t);
  }
  // comprar, meta, dívida, dinheiro extra e reserva: nada de "não cabe em 12 meses" nem "no vermelho" por falta de saber
  for (const t of ["posso comprar uma tv de 1.500?", "celular de 2.000 à vista ou em 10x?", "quero juntar 3.000 até julho", "posso gastar 80 no mercado?"]) {
    const r = await fala(t);
    assert.match(r.reply, /^Ainda não consigo dizer[\s\S]*quanto você ganha/, `${t} → ${r.reply}`);
  }
  for (const t of ["devo 2.000 no cartão a 14% ao mês", "vou receber 500. quito a fatura ou guardo?", "como está minha reserva?"]) {
    const r = await fala(t);
    assert.doesNotMatch(r.reply, /-\s?R\$|vermelho/i, `${t} → ${r.reply}`);
    if (process.env.VER) console.log(t, "→", r.reply, "\n");
  }
  assert.equal((await como(async () => (await readDoc()).incomes.filter((i) => !i.auto).length)), 0, "a pergunta do dinheiro extra não vira um ganho");
  // os cartões em imagem também não acusam
  const hoje = await fala("quanto posso gastar hoje?");
  assert.equal(hoje.gastar?.cartao.semFolga, false);
  assert.equal(hoje.gastar?.cartao.livre.rotulo, "Contas e gastos");
  assert.equal(hoje.gastar?.cartao.livre.valor, 130.5, "o que saiu e o que já está marcado para amanhã");
  const mes = await fala("quanto posso gastar?");
  assert.ok((mes.gastar?.cartao.livre.valor ?? mes.resumo?.dados.valor ?? 0) >= 0);
  const semana = await fala("como foi minha semana?");
  assert.equal(semana.semana?.dados.faltaGanho, true);
  // contou o ganho: volta a dizer quanto dá
  await fala("recebi 900 de um serviço");
  const agora = await fala("quanto posso gastar?");
  assert.match(agora.whatsapp ?? agora.reply, /Livre no mês/);
  assert.doesNotMatch(agora.whatsapp ?? agora.reply, /quanto você ganha/);
  assert.match((await fala("posso gastar 100?")).reply, /^\*Dá\. Ainda sobram R\$\s[\d,]+ para hoje\./);
});

test("mês novo sem ganho anotado: nada de 'Mês no vermelho' nem 'Livre no mês: -R$' nos avisos", async () => {
  relogio("2026-12-28T15:00:00Z");
  const { runText } = await import("../src/lib/commands");
  const { previewDaily } = await import("../src/lib/notify");
  const { escolherLembrete } = await import("../src/lib/lembretes");
  const { getComputed, readDoc } = { ...(await import("../src/lib/repo")), ...(await import("../src/lib/store")) };
  const como = await pessoa("Nino Teste", "81900000032");
  await como(() => runText("recebi 2000 de um serviço", { source: "app" }));
  await como(() => runText("aluguel 900 todo dia 5", { source: "app" }));
  for (const dia of ["2027-01-01", "2027-01-04", "2027-01-07"]) {
    relogio(`${dia}T15:00:00Z`);
    await como(async () => {
      const avisos = await previewDaily(dia);
      assert.ok(!avisos.some((a) => /vermelho|limite/i.test(a.title)), JSON.stringify(avisos.map((a) => a.title)));
      const { c, doc, ds } = await getComputed(dia).then(async (g) => ({ ...g, doc: await readDoc() }));
      for (const h of [6, 8, 10, 12, 14, 16, 18, 20, 22])
        assert.doesNotMatch(JSON.stringify(escolherLembrete(c, doc, dia, h, { ds } as never).payload), /-R\$/, `${dia} ${h}h`);
    });
  }
});

test("a conta de que o lembrete das 6h já falou não volta no aviso das 8h", async () => {
  relogio("2026-12-20T15:00:00Z");
  const { runText } = await import("../src/lib/commands");
  const { previewDaily } = await import("../src/lib/notify");
  const { mutate, readDoc } = await import("../src/lib/store");
  const como = await pessoa("Bia Teste", "81900000033");
  await como(() => runText("recebo 3000 dia 1", { source: "app" }));
  await como(() => runText("internet 99 todo dia 22", { source: "app" }));
  await como(async () => {
    relogio("2026-12-22T11:00:00Z");
    const antes = (await previewDaily("2026-12-22")).find((a) => /Internet vence hoje/.test(a.title));
    assert.ok(antes, "sem lembrete, o aviso das 8h fala");
    await mutate((d) => { d.sent.push(`lembconta:2026-12-22:${antes!.ref}`); });
    assert.ok(!(await previewDaily("2026-12-22")).some((a) => /Internet/.test(a.title)));
    // e só naquele dia
    assert.ok((await previewDaily("2026-12-23")).some((a) => /Internet/.test(`${a.title} ${a.body}`)));
    assert.ok((await readDoc()).sent.length > 0);
  });
});

test("'apaga o último' depois de corrigir tira o gasto; 'desfazer' volta só a correção", async () => {
  relogio("2026-12-28T15:00:00Z");
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const como = await pessoa("Caio Teste", "81900000034");
  const fala = (t: string) => como(() => runText(t, { source: "whatsapp" }));
  const gastos = () => como(async () => (await readDoc()).bills.map((b) => `${b.conta} ${b.valor}`));
  await fala("padaria 10");
  await fala("mercado 230");
  await fala("não, era 203");
  assert.deepEqual(await gastos(), ["Padaria 10", "Mercado 203"]);
  assert.match((await fala("desfazer")).reply, /Desfeito/);
  assert.deepEqual(await gastos(), ["Padaria 10", "Mercado 230"]);
  await fala("não, era 203");
  assert.match((await fala("apaga o último")).reply, /Mercado R\$ 203,00 saiu/);
  assert.deepEqual(await gastos(), ["Padaria 10"]);
  // sem correção no meio, é o desfazer de sempre: sai só o último
  await fala("uber 20");
  await fala("apaga o último");
  assert.deepEqual(await gastos(), ["Padaria 10"]);
  // pagar uma conta não é corrigir: a conta continua, volta a ficar em aberto
  await fala("vou pagar internet 99 dia 30");
  await fala("paguei internet");
  await fala("apaga o último");
  assert.ok((await gastos()).length >= 1);
});

test("o pedido de ajuda de quem chega, do jeito que se escreve", async () => {
  const { tipoDeConversa } = await import("../src/lib/zapUi");
  const { parseMessage } = await import("../src/lib/parser");
  for (const t of ["oq vc faz?", "o que você faz", "como faço pra usar?", "como eu uso isso?", "como usa", "como começo?", "me ajuda", "preciso de ajuda", "o que eu mando?", "o que posso pedir?", "o que devo escrever aqui?", "oi, como funciona?", "não entendi como funciona", "não sei usar", "pra que serve?", "como anoto um gasto?"]) {
    assert.equal(tipoDeConversa(t), "ajuda", t);
    assert.equal(parseMessage(t, "2026-12-23")[0].kind, /pedir/.test(t) ? "explicar" : "ajuda", t);
  }
  // no WhatsApp, quem pergunta quem fala ouve quem é, e não um menu (27/12); no app continua a ajuda
  assert.equal(tipoDeConversa("quem é você?"), "quem"); assert.equal(parseMessage("quem é você?", "2026-12-23")[0].kind, "ajuda");
  for (const t of ["como funciona o cartão?", "ajuda gastos", "uber 32", "o que é o livre?", "como foi dezembro", "como anoto parcela?", "comecei a academia 90", "ajudei minha mãe com 50", "o que eu gastei hoje?"])
    assert.equal(tipoDeConversa(t), null, t);
});

test("rascunho: volta se a mensagem não chegou, não volta se já chegou nem depois de 15 minutos", async () => {
  const guarda = new Map<string, string>();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = new Proxy({ getItem: (k: string) => guarda.get(k) ?? null, setItem: (k: string, v: string) => void guarda.set(k, v), removeItem: (k: string) => void guarda.delete(k) }, { ownKeys: () => [...guarda.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  const { apagarRascunhos, guardarRascunho, jaChegou, lerRascunho } = await import("../src/lib/rascunho");
  const t0 = DateReal.parse("2026-12-23T20:00:00Z");
  guardarRascunho("conversa", "mercado 50", t0);
  assert.equal(lerRascunho<string>("conversa", t0 + 60_000)?.dados, "mercado 50");
  assert.equal(lerRascunho("conversa", t0 + 16 * 60_000), null);
  const msg = (texto: string, em: number, de = "voce") => ({ de, texto, at: new DateReal(em).toISOString() });
  assert.equal(jaChegou("mercado 50", t0, [msg("mercado 50", t0 + 1000)]), true);
  assert.equal(jaChegou("mercado 50", t0, [msg("mercado 50", t0 - 86_400_000)]), false, "a de ontem não conta");
  assert.equal(jaChegou("mercado 50", t0, [msg("mercado 50", t0, "banqueiro")]), false);
  guarda.set("outra-coisa", "1");
  apagarRascunhos();
  assert.deepEqual([...guarda.keys()], ["outra-coisa"]);
});

test("o ponto separa dois lançamentos (é assim que o áudio vira texto), sem juntar nomes nem perder valor", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const le = (t: string) => (parseMessage(t, "2026-12-23") as unknown as Record<string, unknown>[]).map((x) => [x.kind, String(x.descricao ?? x.de ?? ""), x.valor]);
  assert.deepEqual(le("Gastei 10 na padaria. Gastei 20 no Uber."), [["gasto", "Padaria", 10], ["gasto", "Uber", 20]]);
  assert.deepEqual(le("padaria 10. mercado 20. uber 15,50."), [["gasto", "Padaria", 10], ["gasto", "Mercado", 20], ["gasto", "Uber", 15.5]]);
  assert.deepEqual(le("recebi 1.500. paguei a luz 90"), [["recebimento", "", 1500], ["pagar", "Luz", 90]]);
  assert.deepEqual(le("recebi 300. guardei 100").map((x) => [x[0], x[2]]), [["recebimento", 300], ["guardar", 100]]);
  assert.deepEqual(le("Hoje eu gastei 45 reais no almoço. Depois paguei 12 no estacionamento."), [["gasto", "Almoço", 45], ["pagar", "Estacionamento", 12]]);
  assert.deepEqual(le("mercado 50. obrigado!"), [["gasto", "Mercado", 50]]);
  // continua um só: a segunda frase fala do mesmo gasto, ou o ponto é de abreviação
  for (const t of ["mercado 50. foi ontem", "mercado 50. era 40", "paguei 200 pro dr. paulo 30", "consulta dr. paulo 200", "tv 1.500. 10 parcelas de 150", "notebook 2.400. parcela 240", "mercado 80. troco 20", "gastei 1.200. mercado", "gastei 50 no mercado. o total do mes foi 900"])
    assert.equal(parseMessage(t, "2026-12-23").length, 1, t);
});

test("conta que já passou do dia: não é \"para pagar hoje\", e o paguei sugerido leva todas", async () => {
  const { computeAll } = await import("../src/lib/finance");
  const { emptyDoc } = await import("../src/lib/store");
  const { datasetOf, ops } = await import("../src/lib/repo");
  const { escolherLembrete } = await import("../src/lib/lembretes");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-12");
  ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3200, status: "Recebido", valorRecebido: null, obs: null });
  for (const [conta, valor, dia] of [["Aluguel", 900, 5], ["Internet", 100, 10], ["Academia", 90, 24]] as const) ops.addRecurring(d, { conta, tipo: "Fixa", valor, dia, inicio: "2026-12-01", parcelas: null, parcelaAtual: null } as never);
  const hoje = "2026-12-24";
  const l = escolherLembrete(computeAll(datasetOf(d), hoje), { atividade: { dias: { "2026-12-23": 2 }, ultima: null }, sent: [] } as never, hoje, 8, { canal: "app", clt: true });
  assert.equal(l.tipo, "abertura");
  assert.match(l.payload.body, /Para pagar hoje: Academia \(R\$\s90,00\)\./);
  assert.match(l.payload.body, /Ainda em aberto: Aluguel \(R\$\s900,00\), Internet \(R\$\s100,00\)\. Já pagou\? Mande "paguei aluguel"\./);
});

test("a casca do app só redireciona no pedido da página inteira; com a tela aberta, quem leva é o IrPara", () => {
  // redirect() na casca depois do login (ou com o acesso vencido e o app aberto) deixava a tela em branco, num laço sem fim
  const casca = fs.readFileSync(path.join(process.cwd(), "src/app/layout.tsx"), "utf8");
  assert.deepEqual(casca.match(/\bredirect\([^)]*\)/g), ["redirect(irPara)"]);
  assert.match(casca, /if \(irPara && paginaInteira\) redirect\(irPara\);/);
  assert.match(casca, /if \(irPara\) return .*<IrPara para=\{irPara\} \/>/);
});
