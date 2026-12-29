// A conta de dezembro que ficou sem pagar, vista em janeiro: não some, não conta em dois meses e não sai duas vezes. Nas quatro
// formas de conta (fixa, avulsa, parcela e fatura), na virada do ano e na de janeiro para fevereiro, com quem já usa o app e com
// quem ainda não terminou o começo. O livre do mês novo e os totais dele não mudam. Pessoas e valores inventados, sem rede.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { after, describe, it } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "virada-aberta-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
const redeDeVerdade = globalThis.fetch;
after(() => { globalThis.fetch = redeDeVerdade; fs.rmSync(dir, { recursive: true, force: true }); });

// o relógio anda com o teste: a conferência do banco guarda a hora em que foi feita
const Real = Date;
let agora = +new Real("2026-12-12T15:00:00Z");
class Parado extends Real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(agora); } static now() { return agora; } }
(globalThis as any).Date = Parado;
const relogio = (dia: string) => { agora = +new Real(`${dia}T15:00:00Z`); };

const pedir = createRequire(__filename);
pedir.extensions[".css"] = () => {};
Object.defineProperty(pedir("next/headers"), "cookies", { value: async () => ({ get: () => undefined, getAll: () => [] }), configurable: true });
Object.defineProperty(pedir("next/cache"), "revalidatePath", { value: () => {}, configurable: true });
const { createElement: h, Fragment } = pedir("react");
require.cache[require.resolve("../src/components/Folha")] = { id: "folha", filename: "folha", loaded: true, exports: { Folha: ({ titulo, gatilho, className, children }: any) => h(Fragment, null, h("button", { className }, gatilho), h("dialog", { "aria-label": titulo }, children)) } } as any;
const { AppRouterContext } = pedir("next/dist/shared/lib/app-router-context.shared-runtime");
const pintar = (el: unknown): Promise<string> => new Promise((ok, ruim) => {
  let t = ""; const p = new PassThrough(); p.on("data", (b) => { t += b; }); p.on("end", () => ok(t.replace(/<!-- -->/g, "")));
  const { pipe } = pedir("react-dom/server").renderToPipeableStream(h(AppRouterContext.Provider, { value: { push() {}, refresh() {}, replace() {}, prefetch() {} } }, el), { onAllReady: () => pipe(p), onError: ruim });
});
const limpo = (html: string) => html.replace(/<span class="v-off"[^>]*>[^<]*<\/span>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
const trecho = (html: string, de: string, ate: string) => { const i = html.indexOf(de); return i < 0 ? "" : html.slice(i, html.indexOf(ate, i + de.length)); };

// quem lê, simulado: devolve o que foi pedido, ou falha (e o app lê sozinho)
type Saida = Record<string, unknown>;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
/** 500: ocupado, e o app pede de novo. No extrato, 400: vai direto para a leitura do próprio app, sem esperar. */
let falha = 500;
const cerebro = (saida: Saida | null) => {
  globalThis.fetch = (async () => saida
    ? new Response(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { headers: cabeca })
    : new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: falha, headers: cabeca })) as typeof fetch;
};
cerebro(null);
const acao = (a: Saida) => ({ tipo: "", descricao: "", valor: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...a });
const pagou = (descricao: string, valor: number | null = null): Saida => ({ acoes: [acao({ tipo: "pagar_conta", descricao, valor })] });

type Doc = import("../src/lib/store").Doc;
type Tipo = "fixa" | "avulsa" | "parcela" | "fatura";
interface Virada { meses: [string, string, string]; novo: string; nome: string; nomeNovo: string; dd: string }
/** De dezembro para janeiro, e de janeiro para fevereiro (28 dias). */
const DEZ: Virada = { meses: ["2026-10", "2026-11", "2026-12"], novo: "2027-01", nome: "dezembro", nomeNovo: "Janeiro 2027", dd: "28/12" };
const JAN: Virada = { meses: ["2026-11", "2026-12", "2027-01"], novo: "2027-02", nome: "janeiro", nomeNovo: "Fevereiro 2027", dd: "28/01" };
const VIRADAS = [DEZ, JAN], TIPOS: Tipo[] = ["fixa", "avulsa", "parcela", "fatura"];
const NOME: Record<Tipo, string> = { fixa: "Aluguel", avulsa: "Dentista", parcela: "Sofá", fatura: "Fatura Nubank" };
const FALA: Record<Tipo, string> = { fixa: "aluguel", avulsa: "dentista", parcela: "sofá", fatura: "fatura nubank" };
const ARTIGO: Record<Tipo, string> = { fixa: "o aluguel", avulsa: "o dentista", parcela: "o sofá", fatura: "a fatura Nubank" };
/** O aluguel e a parcela se repetem no mês novo; o dentista e a fatura de dezembro, não. */
const repete = (t: Tipo) => t === "fixa" || t === "parcela";
const velho = (v: Virada) => v.meses[2];
const ultimo = (v: Virada) => `${velho(v)}-31`;
const no = (v: Virada, dia: number) => `${v.novo}-${String(dia).padStart(2, "0")}`;

type Conta = Doc["recurring"][number];
const conta = (id: number, nome: string, valor: number, dia: number, mais: Partial<Conta> = {}): Conta => ({ id, conta: nome, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: id, ...mais });
const compra = (id: number, month: string, nome: string, valor: number, dia: number) => ({ id, month, conta: nome, tipo: "Variável", dia, valor, pago: false, noCartao: true, origem: "app", obs: null, createdAt: `${month}-${String(dia).padStart(2, "0")}T12:00:00Z` }) as unknown as Doc["bills"][number];
const nubank = (fechamento = 20, vencimento = 28) => ({ fechamento, vencimento, desde: "2026-10-01", nome: "Nubank" }) as unknown as Doc["settings"]["cartao"];

/** Salário de 2.800 no dia 5, 840 guardados, luz 180 e mercado: todo mês fecha no zero, e a conta de 1.300 do dia 28 do último ficou sem pagar. */
const base = (t: Tipo, v: Virada, o: { paga?: boolean; nova?: boolean; /** quanto sobra na conta além do dinheiro da conta em aberto (guardou menos) */ sobra?: number } = {}) => (d: Doc) => {
  if (!o.nova) d.comecoFeito = "2026-10-01T12:00:00Z";
  d.settings.comecoEm = "2026-10-01T12:00:00Z";
  d.settings.metaGuardar = 0.3;
  d.months = v.meses.map((key) => ({ key, guardado: 840 - (key === velho(v) ? o.sobra ?? 0 : 0) }));
  d.dicas = { vistas: [], desligadas: true } as unknown as Doc["dicas"];
  d.incomes = v.meses.map((month, i) => ({ id: i + 1, month, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: i + 1, dia: 5 })) as unknown as Doc["incomes"];
  d.recurring = [conta(11, "Luz", 180, 22)];
  if (repete(t)) d.recurring.push(conta(10, NOME[t], 1300, 28, t === "parcela" ? { parcelas: 10 } : {}));
  d.bills = v.meses.map((month, i) => ({ id: 40 + i, month, conta: "Mercado", tipo: "Variável", dia: 10, valor: repete(t) || month === velho(v) ? 480 : 1780, pago: true, noCartao: false, origem: "app", obs: null, createdAt: `${month}-10T12:00:00Z` })) as unknown as Doc["bills"];
  if (t === "avulsa") d.bills.push({ id: 50, month: velho(v), conta: "Dentista", tipo: "Fixa", dia: 28, valor: 1300, pago: Boolean(o.paga), noCartao: false, origem: "app", obs: null, createdAt: `${velho(v)}-12T12:00:00Z` } as unknown as Doc["bills"][number]);
  if (t === "fatura") { d.settings.cartao = nubank(); d.bills.push(compra(45, velho(v), "Geladeira", 1300, 8)); if (o.paga) d.faturasPagas = { [velho(v)]: true }; }
  d.recurringPaid = v.meses.flatMap((month) => d.recurring.filter((r) => o.paga || !(month === velho(v) && r.id === 10)).map((r) => ({ recurringId: r.id, month, pago: true, paidAt: `${month}-22T12:00:00Z` })));
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};

interface Pessoa {
  dia: (d: string) => Promise<void>;
  diz: (t: string, saida?: Saida | null) => Promise<string>;
  /** o que vai na legenda da imagem do WhatsApp */
  legenda: () => string;
  ler: () => Promise<Doc>;
  muda: (g: (d: Doc) => void) => Promise<unknown>;
  foto: () => Promise<{ livre: number; contas: number; aPagar: number; porDia: number; limite: number; dias: number; previsao: { base: number; fim: number; menor: number } | null; icone: number }>;
  quadro: () => Promise<string>;
  mes: () => Promise<string>;
}
let n = 0;
async function pessoa(ini: (d: Doc) => void, comeca: string, fn: (f: Pessoa) => Promise<void>) {
  relogio(comeca);
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { hojeDoMes, livreDoMes } = await import("../src/lib/diaADia");
  const { apertoDoMes, projecaoSaldo } = await import("../src/lib/projecao");
  const { quadroDaPessoa } = await import("../src/lib/quadro");
  const { contasDoBadge } = await import("../src/lib/badge");
  const u = await criarUsuario(`Pessoa ${++n}`, `virada${n}`, `senha-de-teste-${n}-123`);
  await comUsuario(u.usuario!.id, async () => {
    await mutate((d) => { ini(d); });
    let hoje = comeca, ultima: Awaited<ReturnType<typeof runText>> | null = null;
    await fn({
      dia: async (d) => {
        hoje = d; relogio(d); await getComputed(d);
        // o salário do mês novo cai no dia 5
        if (parseInt(d.slice(8)) >= 5) await mutate((x) => { for (const i of x.incomes) if (i.month === d.slice(0, 7) && i.descricao === "Salário" && (i.dia ?? 5) <= 5) i.status = "Recebido"; });
      },
      diz: async (t, saida = null) => {
        cerebro(saida);
        try { ultima = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() }); } finally { cerebro(null); }
        // cada fala um pouco depois da outra, como numa conversa
        agora += 30_000;
        return ultima.reply.replace(/\u00a0/g, " ").replace(/\*/g, "");
      },
      legenda: () => (ultima?.coordenador?.legenda ?? ultima?.gastar?.legenda ?? ultima?.resumo?.legenda ?? "").replace(/\u00a0/g, " ").replace(/\*/g, ""),
      ler: readDoc,
      muda: (g) => mutate((d) => { g(d); }),
      foto: async () => {
        const { c, ds, doc } = await getComputed(hoje), m = c.overview.atual!, ap = apertoDoMes(c, m, doc, hoje), x = hojeDoMes(m, hoje, undefined, ap), p = projecaoSaldo(c, m, doc, hoje);
        return { livre: livreDoMes(m).livre, contas: m.contas, aPagar: m.aPagar, porDia: x.porDia, limite: x.limite, dias: x.dias, previsao: p && { base: p.base, fim: p.fim.saldo, menor: p.menor.saldo }, icone: contasDoBadge(c, hoje, ds) };
      },
      quadro: async () => { const { c, ds, doc } = await getComputed(hoje); return quadroDaPessoa(doc, ds, c, hoje).replace(/\u00a0/g, " "); },
      mes: async () => pintar(await (await import("../src/components/MesView")).MesView({ mes: hoje.slice(0, 7) })),
    });
  });
}
const cada = async (fn: (t: Tipo, v: Virada, nova: boolean, qual: string) => Promise<void>, tipos = TIPOS) => {
  for (const v of VIRADAS) for (const t of tipos) for (const nova of [false, true]) await fn(t, v, nova, `${t}, ${v.nome}, ${nova ? "pessoa nova" : "pessoa antiga"}`);
};
/** Em que meses a conta de 1.300 está paga, do último mês para cá. */
const pagos = (d: Doc, desde = "2026-12") => [
  ...d.recurringPaid.filter((p) => p.recurringId === 10 && p.pago).map((p) => p.month), ...d.bills.filter((b) => b.id === 50 && b.pago).map((b) => b.month),
  ...Object.keys(d.faturasPagas ?? {}).filter((k) => d.faturasPagas[k]),
].filter((m) => m >= desde).sort();
/** Marcou como paga, e o app não sabe se o saldo que ela mandou já estava sem esse dinheiro. */
const tirou = (t: Tipo, v: Virada, saldo: string, em: string) => `Tirei ${ARTIGO[t]} de ${v.nome} do saldo de R$ ${saldo}, que você me mandou em ${em}. Se ele já estava sem esse dinheiro, me manda o saldo de agora.`;
/** Mandou o saldo de novo, e ele já estava sem o dinheiro. */
const acertado = (t: Tipo) => `Acertado. O dinheiro d${ARTIGO[t]} já tinha saído antes. Se foi outro dinheiro que entrou, me diz quanto.`;
const frase = (t: Tipo, v: Virada) => `Tirei também ${ARTIGO[t]} de ${v.nome} (R$ 1.300,00), que aqui ainda está em aberto. Se já pagou, me diz.`;

/** A mesma fala lida pelo próprio app e por quem lê, que devolve a frase do comando. */
const lidas = (fala: string): [string, Saida | null][] => [[fala, null], [fala, { comando: fala }]];

describe("2. a previsão do saldo e o saldo do banco", () => {
  it("conferiu depois do vencimento e faltou o valor dela: o app pergunta, e a conta continua saindo até ela responder", async () => {
    for (const nova of [false, true]) await pessoa(base("avulsa", DEZ, { nova, sobra: 800 }), ultimo(DEZ), async (f) => {
      for (const dia of [1, 2]) {
        await f.dia(no(DEZ, dia)); const r = await f.diz("saldo 800"); assert.match(r, /esperava R\$ 2\.100,00/); assert.match(r, /É o valor do dentista de dezembro/);
        assert.deepEqual([(await f.foto()).livre, (await f.foto()).porDia], [1780, 0]);
        for (const q of ["quanto posso gastar hoje?", "posso comprar um tênis de 300?"]) assert.ok((await f.diz(q)).includes(frase("avulsa", DEZ)), q);
      }
      await f.diz("saldo 800"); await f.diz("já paguei");
      assert.deepEqual([(await f.foto()).livre, (await f.foto()).porDia], [1780, 59.33]); assert.doesNotMatch(await f.diz("quanto posso gastar hoje?"), /Tirei/);
    });
  });
  it("com qualquer diferença, a conta em aberto sai do valor do dia, e a frase diz", async () => {
    for (const [antes, depois, porDia, diz] of [[800, 800, 0, true], [800, 750, 0, true], [1300, 0, 0, true], [2000, 700, 0, true], [2000, 2000, 57.42, false]] as const) await pessoa(base("avulsa", DEZ), "2026-12-28", async (f) => {
      await f.diz(`saldo ${antes}`); await f.dia(no(DEZ, 1)); await f.diz(`saldo ${depois}`);
      const x = await f.foto(), r = await f.diz("quanto posso gastar hoje?");
      // com 2.000 nos dois dias a conta não saiu, mas sobram 700 para 4 dias: ela não muda o valor do dia, e a frase não aparece
      assert.deepEqual([x.livre, x.porDia, /Tirei também/.test(r)], [1780, porDia, diz], `${antes} e ${depois}: ${r}`);
    });
  });
  it("a régua: até 2% do valor da conta, para mais ou para menos, e nunca menos que R$ 2", async () => {
    // o app esperava 2.100 e a conta é de 1.300 (26 de folga); com ela de 100 a folga é de 2
    for (const [valor, folga] of [[1300, 26], [100, 2]]) for (const [falta, saiu] of [[valor - folga - 1, false], [valor - folga, true], [valor, true], [valor + folga, true], [valor + folga + 1, false]] as const) await pessoa((d) => { base("avulsa", DEZ, { sobra: 800 })(d); d.bills.find((b) => b.id === 50)!.valor = valor; }, ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1));
      const saldo = 2100 - falta, onde = `conta de ${valor}, faltaram ${falta}`;
      const s = await f.diz(`saldo ${saldo}`); assert.match(s, /Diferença: -/, onde); assert.equal(/É o valor do dentista/.test(s), saiu, onde);
      const r = await f.diz("já paguei o dentista de dezembro");
      assert.deepEqual([(await f.foto()).previsao!.base, /do saldo/.test(r)], [saiu ? saldo : saldo - valor, !saiu], `${onde}: ${r}`);
    });
  });
});

describe("5. as listas e a tela do mês", () => {
  const pede = (html: string) => trecho(html, "Pede atenção", "</section>");
  it("\"contas de fevereiro\" e a lista depois da primeira semana não trazem a de dezembro", async () => {
    await pessoa(base("avulsa", DEZ), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); assert.doesNotMatch(await f.diz("contas de fevereiro"), /De dezembro, em aberto/);
      await f.dia(no(DEZ, 8)); assert.doesNotMatch(await f.diz("quais contas vencem?"), /De dezembro, em aberto/);
    });
  });
  it("\"Pede atenção\" traz a conta com o mês escrito, e o \"Paguei\" marca o mês dela", async () => {
    const acoes = await import("../src/app/actions");
    await cada(async (t, v, nova, qual) => pessoa(base(t, v, { nova }), ultimo(v), async (f) => {
      for (const dia of [1, 2, 6]) {
        await f.dia(no(v, dia));
        const html = await f.mes(), at = pede(html), linha = at.split("<form").find((x) => x.toLowerCase().includes(`${NOME[t]} de ${v.nome} como paga`.toLowerCase())) ?? "", onde = `${qual}, dia ${dia}: ${limpo(at)}`;
        assert.match(limpo(at), new RegExp(`${NOME[t]} de ${v.nome}.*venceu ${v.dd}.*R\\$ 1\\.300,00`), onde);
        assert.match(linha, /Paguei/, onde);
        if (t !== "avulsa") assert.match(linha, new RegExp(`name="month" value="${velho(v)}"`), onde);
        // e os totais do mês seguem os do mês
        assert.ok(limpo(html).includes(`R$ ${repete(t) ? "1.480,00" : "180,00"}`), onde);
        // o toque no botão, com o que o formulário manda
        const campos = new FormData();
        for (const [, nome, valor] of linha.matchAll(/name="(\w+)" value="([^"]*)"/g)) campos.set(nome, valor);
        const daVez = { fixa: acoes.toggleRecurringAction, parcela: acoes.toggleRecurringAction, avulsa: acoes.toggleBillAction, fatura: acoes.toggleFaturaAction }[t];
        await daVez(campos);
        assert.deepEqual(pagos(await f.ler(), velho(v)), [velho(v)], onde);
        assert.doesNotMatch(limpo(pede(await f.mes())), new RegExp(`${NOME[t]} de ${v.nome}`), onde);
        campos.set("pago", "0"); await daVez(campos);
      }
      await f.dia(no(v, 8));
      assert.doesNotMatch(limpo(pede(await f.mes())), new RegExp(`de ${v.nome}`), qual);
    }));
  });
  it("com mais de três antigas, mostra três, e o resto está na Agenda, que as tem", async () => {
    await pessoa((d) => { base("fixa", DEZ)(d); ["Água", "Gás", "Internet", "Escola"].forEach((nome, i) => d.bills.push({ ...d.bills[0], id: 51 + i, month: "2026-12", conta: nome, tipo: "Fixa", dia: 28, valor: 50, pago: false })); }, ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1));
      const at = pede(await f.mes());
      assert.match(limpo(at), /Mais 2 contas para pagar estão na Agenda/); assert.match(at, /href="\/agenda" class="at-l at-mais"|class="at-l at-mais" href="\/agenda"/);
      const { default: Agenda } = await import("../src/app/agenda/page") as any, agenda = limpo(await pintar(await (Agenda.default ?? Agenda)({ searchParams: Promise.resolve({}) })));
      for (const nome of ["Aluguel", "Água", "Gás", "Internet", "Escola"]) assert.ok(agenda.includes(nome), `${nome}: ${agenda.slice(0, 600)}`);
    });
  });
  it("em 31/12 a conta aparece uma vez só, sem o mês", async () => {
    for (const t of TIPOS) await pessoa(base(t, DEZ), ultimo(DEZ), async (f) => {
      const at = limpo(pede(await f.mes()));
      assert.equal(at.split(NOME[t]).length, 2, at); assert.match(at, /venceu dia 28/); assert.doesNotMatch(at, /de dezembro/);
    });
  });
});

describe("6. o que quem lê recebe", () => {
  it("cita a de dezembro à parte, não a põe no que vai sair, e não diz que está tudo pago sem ela", async () => {
    await cada(async (t, v, nova, qual) => pessoa((d) => { base(t, v, { nova })(d); d.recurring.find((r) => r.id === 11)!.dia = 2; }, ultimo(v), async (f) => {
      for (const dia of [1, 2, 6]) {
        await f.dia(no(v, dia));
        if (dia === 2) { await f.diz(`paguei a luz de ${v.nomeNovo.split(" ")[0].toLowerCase()}`); if (repete(t)) await f.diz(`paguei ${FALA[t]} de ${v.nomeNovo.split(" ")[0].toLowerCase()}`); }
        const linhas = (await f.quadro()).split("\n"), dela = linhas.filter((l) => l.startsWith(`De ${v.nome}, ainda em aberto aqui: ${NOME[t]} R$ 1.300,00, venceu ${v.dd.replace("/0", "/")}.`));
        assert.equal(dela.length, 1, `${qual}, dia ${dia}: ${linhas.join("\n")}`);
        assert.match(dela[0], /mas já tirada do que a conta aguenta por dia\. Ela pode ter pagado e esquecido de marcar: pergunte/);
        assert.doesNotMatch(linhas.find((l) => l.startsWith("Vai sair:")) ?? "", new RegExp(v.dd.replace("/0", "/")));
        // com as de janeiro pagas, a linha que diz isso vem junto da que fala da antiga
        if (dia !== 1) assert.equal(linhas[linhas.indexOf(dela[0]) - 1], "As contas deste mês já estão todas pagas.", `${qual}, dia ${dia}: ${linhas.join("\n")}`);
      }
      const cmd = (await f.quadro()).match(/"comando": \*(paguei [^*]+ de \w+)\*/)![1];
      await f.diz(`já paguei ${FALA[t]} sim`, { comando: cmd });
      assert.ok(pagos(await f.ler()).includes(velho(v)), `${qual}: ${cmd}`);
      assert.doesNotMatch(await f.quadro(), /ainda em aberto aqui/, qual);
      await f.diz("desfazer"); await f.dia(no(v, 8));
      assert.doesNotMatch(await f.quadro(), /ainda em aberto aqui/, qual);
    }));
  });
});

describe("7. pagou pelo banco, mandou o saldo, e só depois disse que pagou", () => {
  const extrato = async (f: Pessoa, linhas: string) => { falha = 400; try { return await f.diz(linhas); } finally { falha = 500; } };
  const LISTA = "o que falta pagar?", HOJE = "quanto posso gastar hoje?", vezes = (r: string, x: string) => r.split(x).length - 1;
  const FEV: Virada = { meses: ["2026-12", "2027-01", "2027-02"], novo: "2027-03", nome: "fevereiro", nomeNovo: "Março 2027", dd: "28/02" };
  const noDia = (dia: number, ini: (d: Doc) => void) => (d: Doc) => { ini(d); for (const x of [...d.recurring.filter((r) => r.id === 10), ...d.bills.filter((b) => b.id === 50)]) x.dia = dia; if (d.settings.cartao) d.settings.cartao = nubank(20, dia); };
  const semIcone = async (f: Pessoa) => { const { icone: _, ...x } = await f.foto(); return x; };
  /** O dia, a previsão e o saldo de quem marcou a conta no dia em que pagou, com o mesmo dinheiro no banco. */
  const certo = async (t: Tipo, v: Virada, sobra: number, em: string, dias: number[], dia = 28) => {
    const fotos: unknown[] = [];
    await pessoa(noDia(dia, base(t, v, { paga: true, sobra })), em, async (f) => { await f.diz(`saldo ${sobra}`); for (const x of dias) { await f.dia(no(v, x)); fotos.push(await semIcone(f)); } });
    return fotos;
  };
  /** O botão "Paguei" do Mês e da Agenda (e o que desmarca), e o do aviso. */
  const botao = async (t: Tipo, v: Virada, pago = "1") => {
    const acoes = await import("../src/app/actions"), campos = new FormData();
    for (const [k, x] of Object.entries({ id: t === "avulsa" ? "50" : "10", month: velho(v), cartao: "principal", pago })) campos.set(k, x);
    await { fixa: acoes.toggleRecurringAction, parcela: acoes.toggleRecurringAction, avulsa: acoes.toggleBillAction, fatura: acoes.toggleFaturaAction }[t](campos);
  };
  const aviso = async (t: Tipo, v: Virada) => (await import("../src/lib/contaPorRef")).pagarPorRef(t === "avulsa" ? "bill:50" : t === "fatura" ? `fatura:${velho(v)}` : `rec:10:${velho(v)}`, "app");

  it("o saldo já estava sem o dinheiro: dizer que pagou, na conversa ou no botão, não tira de novo", async () => {
    await cada(async (t, v, nova, qual) => {
      const um = no(v, 1), [dia1, dia4] = await certo(t, v, 800, um, [1, 4]);
      await pessoa(base(t, v, { nova, sobra: 800 }), ultimo(v), async (f) => {
        await f.dia(um); await f.diz("saldo 800");
        const aberta = await semIcone(f); assert.equal(aberta.previsao!.menor, -500, qual);
        for (const [antes, fala] of [[LISTA, "já paguei"], [LISTA, `paguei ${FALA[t]} de ${v.nome}`], [HOJE, `já paguei ${FALA[t]} de ${v.nome}`]]) {
          await f.diz(antes);
          const r = await f.diz(fala);
          assert.doesNotMatch(r, /do saldo|antes/, `${qual}, ${fala}`);
          assert.deepEqual([await semIcone(f), pagos(await f.ler(), velho(v))], [dia1, [velho(v)]], `${qual}, ${fala}`);
          assert.doesNotMatch(`${await f.diz(HOJE)} ${await f.quadro()}`, /Tirei|tiradas dele/);
          await f.diz("desfazer");
          assert.deepEqual([await semIcone(f), pagos(await f.ler(), velho(v))], [aberta, []], `${qual}, desfeito`);
        }
        for (const marca of [() => botao(t, v), () => aviso(t, v)]) {
          // outra conferência: o que a conversa deixou anotado na de antes não ajuda o botão
          await f.diz("saldo 800"); await marca();
          assert.deepEqual([await semIcone(f), pagos(await f.ler(), velho(v))], [dia1, [velho(v)]], `${qual}, botão`);
          await botao(t, v, "0");
          assert.deepEqual([await semIcone(f), pagos(await f.ler(), velho(v))], [aberta, []], `${qual}, desmarcada`);
        }
        await botao(t, v); await f.dia(no(v, 4));
        assert.deepEqual(await semIcone(f), dia4, qual);
        // e a conferência seguinte bate
        assert.match(await f.diz("saldo 800"), /Bateu/, qual);
        assert.deepEqual(await semIcone(f), dia4, qual);
      });
    });
  });
  it("conferiu no dia do vencimento, ou antes dele, já sem o dinheiro", async () => {
    // vence 31, pagou 28 e conferiu 29; vence 28 e conferiu no mesmo dia; e fevereiro, em que o dia 31 vence em 28
    for (const [v, dia, em] of [[DEZ, 31, "2026-12-29"], [DEZ, 28, "2026-12-28"], [JAN, 31, "2027-01-31"], [FEV, 31, "2027-02-28"], [FEV, 29, "2027-02-28"]] as const) for (const t of ["fixa", "avulsa"] as Tipo[]) {
      const [dia1, dia5] = await certo(t, v, 800, em, [1, 5], dia);
      // só uma vez, e antes de vencer, ela não era conta vencida: fica para o teste de baixo
      for (const deNovo of em.slice(8) === "29" ? [true] : [false, true]) await pessoa(noDia(dia, base(t, v, { sobra: 800 })), em, async (f) => {
        const onde = `${t}, ${v.nome}, dia ${dia}, conferiu ${deNovo ? "duas vezes" : "uma"}`;
        assert.match(await f.diz("saldo 800"), /Diferença: -R\$ 1\.300,00/, onde);
        await f.dia(no(v, 1));
        // conferir de novo, com o mesmo saldo, não muda nada: até ela responder, a conta sai
        if (deNovo) await f.diz("saldo 800");
        assert.match(await f.diz(HOJE), /Tirei também/, onde);
        await f.diz(`paguei ${FALA[t]} de ${v.nome}`);
        assert.deepEqual(await semIcone(f), dia1, `${onde}, marcada`);
        await f.dia(no(v, 5));
        assert.deepEqual(await semIcone(f), dia5, `${onde}, dia 5`);
        assert.match(await f.diz("saldo 3600"), /Bateu/, onde);
      });
    }
    // pagou e conferiu antes de vencer: na dúvida sai uma vez, a frase diz, e o saldo de agora acerta
    for (const t of ["fixa", "avulsa"] as Tipo[]) await pessoa(noDia(31, base(t, DEZ, { sobra: 800 })), "2026-12-29", async (f) => {
      const [dia1] = await certo(t, DEZ, 800, "2026-12-29", [1], 31);
      await f.dia("2026-12-29"); assert.match(await f.diz("saldo 800"), /Diferença: -R\$ 1\.300,00[\s\S]*lançar diferença/, t);
      await f.dia(no(DEZ, 1)); assert.ok((await f.diz(HOJE)).includes(frase(t, DEZ)), t);
      assert.ok((await f.diz(`paguei ${FALA[t]} de dezembro`)).includes(tirou(t, DEZ, "800,00", "29/12")), t);
      assert.equal(await f.diz("saldo 800"), acertado(t), t); assert.deepEqual(await semIcone(f), dia1, t);
    });
  });
  it("no próprio mês, com a conta já vencida quando ela conferiu, também não sai duas vezes", async () => {
    for (const t of TIPOS) await pessoa(base(t, DEZ, { sobra: 800 }), "2026-12-29", async (f) => {
      await f.diz("saldo 800"); await f.diz(`paguei ${FALA[t]}`);
      assert.equal((await f.foto()).previsao!.base, 800, t);
    });
    // a que ainda ia vencer sai do saldo, como antes
    await pessoa(noDia(31, base("avulsa", DEZ, { sobra: 800 })), "2026-12-10", async (f) => {
      await f.diz("saldo 800"); await f.dia("2026-12-31"); await f.diz("paguei dentista");
      assert.equal((await f.foto()).previsao!.base, -500);
    });
    // e aí não há dúvida nenhuma: o dinheiro a mais, do mesmo valor, entrou de verdade
    await pessoa(noDia(31, base("avulsa", DEZ, { sobra: 800 })), "2026-12-10", async (f) => {
      await f.diz("saldo 2100"); await f.dia("2026-12-31"); await f.diz("paguei dentista");
      assert.match(await f.diz("saldo 2100"), /^O app esperava R\$ 800,00[\s\S]*Diferença: R\$ 1\.300,00/);
    });
    // a que já tinha vencido, com o saldo que bateu: sai, e o próximo saldo acerta
    await pessoa(base("avulsa", DEZ, { sobra: 800 }), "2026-12-29", async (f) => {
      await f.diz("saldo 2100"); await f.diz("paguei dentista");
      assert.equal((await f.foto()).previsao!.base, 800);
      assert.equal(await f.diz("saldo 2100"), acertado("avulsa"));
    });
  });
  it("o saldo bateu com a conta em aberto: \"já paguei\", \"paguei\" e o botão tiram uma vez, e o zero vem explicado", async () => {
    await cada(async (t, v, nova, qual) => pessoa(base(t, v, { nova }), ultimo(v), async (f) => {
      const um = no(v, 1), em = `1/${Number(um.slice(5, 7))}`, [dia1] = await certo(t, v, 1300, um, [1]), nota = tirou(t, v, "1.300,00", em);
      await f.dia(um); await f.diz("saldo 1300");
      for (const como of ["já paguei", `já paguei ${FALA[t]} de ${v.nome}`, `paguei ${FALA[t]} de ${v.nome}`, "botão", "aviso"]) {
        assert.ok((await f.diz(HOJE)).includes(frase(t, v)), qual);
        if (como === "aviso") await aviso(t, v); else if (como === "botão") await botao(t, v); else { const r = await f.diz(como); assert.equal(vezes(r, nota), 1, `${qual}, ${como}: ${r}`); }
        const x = await f.foto();
        assert.deepEqual([x.porDia, x.previsao!.base], [0, 0], `${qual}, ${como}`);
        for (const q of [HOJE, "resumo", "posso comprar um tênis de 300?", "como fica meu saldo até o fim do mês?"]) { const r = await f.diz(q); assert.equal(vezes(`${r}${r.includes(nota) ? "" : f.legenda()}`, nota), 1, `${qual}, ${como}, ${q}: ${r}`); }
        // quem lê também fica sabendo por que o dia deu zero
        assert.ok((await f.quadro()).includes(`De ${v.nome}, marcadas como pagas depois do saldo que ela mandou em ${em}, e tiradas dele: ${NOME[t]}.`), qual);
        if (como === "aviso") break;
        await botao(t, v, "0");
        assert.ok(!(await f.diz(HOJE)).includes("do saldo de"), qual);
      }
      // a saída que a frase dá: o saldo de agora. Só ele se acerta: não sobra diferença para virar ganho
      const antes = await f.foto();
      assert.equal(await f.diz("saldo 1300"), acertado(t), qual);
      const x = await f.foto();
      assert.deepEqual([x.porDia, x.livre, x.previsao!.base], [(dia1 as { porDia: number }).porDia, antes.livre, 1300], qual);
      assert.match(await f.diz("lançar diferença"), /Não tenho diferença para lançar/, qual);
      assert.doesNotMatch(await f.diz(HOJE), /Tirei/, qual);
      assert.match(await f.diz("saldo 1300"), /^Bateu/, qual);
    }));
  });
  it("quem diz o dia: o de antes do saldo só vale se faltou esse dinheiro nele, e \"hoje\" sai do saldo mesmo com a pergunta", async () => {
    const le = (data: string) => ({ acoes: [acao({ tipo: "pagar_conta", descricao: "Dentista", data })] });
    // o saldo é do dia 1 ou do 3, e ela fala no dia 3. Com 1.300 ele bateu (o dinheiro ainda estava lá); com 0 faltou, e o app perguntou
    for (const [fala, saida, dia, saldo, fica, diz] of [
      ["paguei hoje o dentista de dezembro", null, 1, 1300, 0, false], ["paguei hoje o dentista de dezembro", le("2027-01-03"), 1, 1300, 0, false], ["paguei ontem o dentista de dezembro", le("2027-01-02"), 1, 1300, 0, false],
      ["paguei o dentista de dezembro ontem", null, 3, 1300, 0, true], ["paguei dentista dia 29/12", null, 3, 1300, 0, true], ["paguei o dentista de dezembro ontem", null, 3, 0, 0, false], ["paguei dentista dia 29/12", null, 3, 0, 0, false], ["paguei dentista dia 29/12", null, 3, 10, 10, false],
      ["já paguei", null, 3, 0, 0, false], ["já paguei hoje", null, 3, 0, -1300, true], ["paguei o dentista de dezembro agora", null, 3, 0, -1300, true], ["acabei de pagar o dentista de dezembro", null, 3, 0, -1300, true], ["paguei hoje o dentista de dezembro", le("2027-01-03"), 1, 0, -1300, false],
    ] as [string, Saida | null, number, number, number, boolean][]) await pessoa(base("avulsa", DEZ), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, dia)); await f.diz(`saldo ${saldo}`); if (dia < 3) await f.dia(no(DEZ, 3));
      const r = await f.diz(fala, saida);
      assert.deepEqual([pagos(await f.ler()), (await f.foto()).previsao!.base, /do saldo/.test(r)], [["2026-12"], fica, diz], `${fala}, ${saldo}: ${r}`);
    });
    // no primeiro saldo não há com o que comparar: vale o dia que ela disse
    await pessoa((d) => { base("avulsa", DEZ)(d); d.incomes = []; }, ultimo(DEZ), async (f) => { await f.dia(no(DEZ, 1)); assert.match(await f.diz("saldo 700"), /^Anotei o saldo/); await f.diz("paguei dentista dia 29/12"); assert.deepEqual([pagos(await f.ler()), (await f.foto()).previsao!.base], [["2026-12"], 700]); });
  });
  it("conferiu antes de vencer, com o dinheiro ainda lá: \"já paguei\" tira uma vez, e diz de onde", async () => {
    await pessoa(base("avulsa", DEZ, { sobra: 100 }), "2026-12-20", async (f) => {
      await f.diz("saldo 1400"); await f.dia(no(DEZ, 1)); const antes = (await f.foto()).porDia;
      await f.diz(HOJE);
      assert.ok((await f.diz("já paguei")).includes(tirou("avulsa", DEZ, "1.400,00", "20/12")));
      const x = await f.foto();
      assert.deepEqual([x.previsao!.base, x.porDia, antes], [100, 25, 25]);
    });
    // o saldo de antes de dezembro ainda tinha o dinheiro dela, sem dúvida: não pergunta
    await pessoa(base("avulsa", DEZ), "2026-11-30", async (f) => {
      await f.diz("saldo 1300"); await f.dia(no(DEZ, 1));
      assert.doesNotMatch(await f.diz("paguei dentista de dezembro"), /do saldo/);
      assert.deepEqual([(await f.foto()).previsao!.base, /do saldo/.test(await f.diz(HOJE))], [0, false]);
    });
  });
  it("a falta de uma conta não é gasta por outra de outro tamanho, na ordem que for", async () => {
    // a escola de 1.100 foi paga antes do saldo; o dentista de 180, depois dele. No banco: 1.180, e 1.000 com o dentista pago
    const ini = (d: Doc) => { mais(980, ["Escola", 1100, 20])(d); d.bills.find((b) => b.id === 50)!.valor = 180; };
    for (const ordem of [["dentista", "escola"], ["escola", "dentista"]]) for (const marca of ["fala", "botão"]) await pessoa(ini, ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); assert.match(await f.diz("saldo 1180"), /Diferença: -R\$ 1\.100,00/);
      // até ela marcar a escola, os 1.100 continuam saindo
      assert.equal(await sobraDele(f), -100); let faltam = 1100;
      for (const nome of ordem) {
        if (nome === "escola") faltam = 0;
        if (marca === "botão") await noBotao(nome); else assert.equal(/Tirei/.test(await f.diz(`paguei ${nome} de dezembro`)), nome === "dentista");
        assert.equal(await sobraDele(f), 1000 - faltam, `${ordem}, ${marca}, ${nome}`);
      }
      assert.equal((await f.foto()).previsao!.base, 1000);
      assert.match(await f.diz("saldo 1000"), /Bateu/);
    });
  });
  it("faltou o valor de todas as vencidas juntas, ou de algumas: as que o app perguntou não saem de novo", async () => {
    for (const [saldo, fica] of [[50, 50], [100, 50], [300, -1150]]) await pessoa(mais(200, ["Escola", 100, 20], ["Água", 50, 12]), ultimo(DEZ), async (f) => {
      // esperava 1.500: 1.450 das três e 50 de sobra. Com 100 no banco, a água de 50 é que não foi paga; com 300, a falta não é de conta nenhuma
      await f.dia(no(DEZ, 1)); await f.diz(`saldo ${saldo}`);
      assert.equal(await sobraDele(f), saldo - 1450);
      for (const nome of ["escola", "dentista", "água"]) await f.diz(`paguei ${nome} de dezembro`);
      assert.equal(await sobraDele(f), fica);
    });
  });
  /** Contas a mais em dezembro, além do dentista de 1.300 do dia 28. */
  const mais = (sobra: number, ...xs: [string, number, number][]) => (d: Doc) => { base("avulsa", DEZ, { sobra })(d); xs.forEach(([nome, valor, dia], i) => d.bills.push({ ...d.bills.find((b) => b.id === 50)!, id: 51 + i, conta: nome, valor, dia })); };
  const TELA: Record<string, number> = { dentista: 50, escola: 51, "água": 52 };
  const noBotao = async (nome: string) => { const x = new FormData(); x.set("id", String(TELA[nome])); x.set("pago", "1"); await (await import("../src/app/actions")).toggleBillAction(x); };
  /** O que ela tem de verdade, para o app: o que há na conta menos as de dezembro que ele ainda conta como não pagas. */
  const sobraDele = async (f: Pessoa) => { const { getComputed } = await import("../src/lib/repo"), { projecaoSaldo } = await import("../src/lib/projecao"), { todayISO } = await import("../src/lib/dates"), { c, doc } = await getComputed(todayISO()), p = projecaoSaldo(c, c.overview.atual!, doc, todayISO())!; return Math.round((p.base - (p.antigas?.contas ?? []).reduce((a, x) => a + x.valor, 0)) * 100) / 100; };
  it("a falta que serve para duas contas não diz qual foi: as duas saem, a frase diz, e o saldo de agora acerta", async () => {
    // do mesmo valor, e de valor parecido; por último, uma falta que só serve para uma
    for (const [escola, falta, marcada] of [[1300, 1300, false], [1310, 1300, false], [1310, 1305, false], [1400, 1300, true]] as const) for (const ordem of [["dentista", "escola"], ["escola", "dentista"]]) for (const marca of ["fala", "botão"]) await pessoa(mais(escola, ["Escola", escola, 28]), ultimo(DEZ), async (f) => {
      const onde = `${escola}, ${falta}, ${ordem}, ${marca}`, saldo = 1300 + escola - falta; let base = saldo;
      await f.dia(no(DEZ, 1)); await f.diz(`saldo ${saldo}`);
      for (const nome of ordem) {
        const sai = !(marcada && nome === "dentista"); if (sai) base -= nome === "escola" ? escola : 1300;
        if (marca === "botão") await noBotao(nome); else assert.equal(/Tirei/.test(await f.diz(`já paguei ${nome} de dezembro`)), sai, onde);
        assert.equal((await f.foto()).previsao!.base, base, onde);
      }
      if (marcada) return;
      // só uma tinha saído antes; a outra ela pagou agora
      assert.match(await f.diz(`saldo ${saldo - escola}`), /^Acertado\. O dinheiro d[oa] \S+ já tinha saído antes\./, onde);
      assert.equal((await f.foto()).previsao!.base, saldo - escola, onde);
    });
  });
  it("a falta já usada por uma conta não serve para outra do mesmo valor", async () => {
    await pessoa(mais(1300, ["Escola", 1300, 28]), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); await f.diz("saldo 1300"); await f.diz("paguei dentista dia 29/12");
      assert.equal((await f.foto()).previsao!.base, 1300);
      assert.match(await f.diz("paguei escola dia 29/12"), /Tirei a escola/);
      assert.equal((await f.foto()).previsao!.base, 0);
    });
  });
  it("um gasto que ela não anotou não é a conta paga, nem depois de anotado ou de lançar a diferença", async () => {
    // dentista de 180 e 700 na conta além dele. [quanto gastou, o que ela faz depois do saldo]
    const ini = (d: Doc) => { base("avulsa", DEZ, { sobra: 700 })(d); d.bills.find((b) => b.id === 50)!.valor = 180; };
    for (const [gastou, depois] of [[200, ""], [700, ""], [170, ""], [180, "gastei 180 no mercado ontem"], [180, "gastei 180 no mercado"], [180, "lançar diferença"], [185, "gastei 185 no mercado ontem"]] as const) for (const como of ["já paguei o dentista", "paguei dentista", "botão"]) for (const [em, dia] of [["2026-12-29", ultimo(DEZ)], [no(DEZ, 1), no(DEZ, 2)]]) await pessoa(ini, "2026-12-28", async (f) => {
      const saldo = 2000 - gastou, onde = `${gastou}, ${depois}, ${como}, ${em}`;
      await f.dia(em); assert.match(await f.diz(`saldo ${saldo}`), /Diferença: -/, onde);
      if (depois) assert.match(await f.diz(depois), /Fechou com o banco|Lancei a diferença/, onde);
      const antes = (await f.foto()).previsao!.base;
      await f.dia(dia); if (como === "botão") await noBotao("dentista"); else await f.diz(`${como} de dezembro`);
      assert.equal((await f.foto()).previsao!.base, antes - 180, onde);
    });
  });
  it("o saldo novo acerta a conta tirada, e a diferença que já havia continua em aberto", async () => {
    // pagou o dentista e gastou 700 sem anotar: faltaram 2.000
    await pessoa(base("avulsa", DEZ, { sobra: 800 }), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); await f.diz("saldo 100"); await f.diz("paguei dentista de dezembro");
      assert.equal((await f.foto()).previsao!.base, -1200);
      const r = await f.diz("saldo 100");
      assert.ok(r.startsWith(`${acertado("avulsa")}\n\nO app esperava`) && /Diferença: -R\$ 700,00/.test(r), r);
      assert.equal((await f.foto()).previsao!.base, 100);
      // desfazer tira este saldo, e volta o de antes
      await f.diz("desfazer"); assert.equal((await f.foto()).previsao!.base, -1200);
      // e o dinheiro que entrou de verdade continua sendo diferença
      assert.match(await f.diz("saldo 400"), /^O app esperava/);
    });
    // na tela do Mês também não oferece lançar como ganho
    await pessoa(base("avulsa", DEZ), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); await f.diz("saldo 1300"); await botao("avulsa", DEZ);
      const x = new FormData(); x.set("saldo", "1.300,00");
      const { resultado } = await (await import("../src/app/actions")).conferirSaldoAction(undefined, x);
      assert.deepEqual([resultado!.diferenca, (await f.foto()).previsao!.base], [0, 1300]);
    });
  });
  it("pagou outro valor: a falta não é do tamanho da conta, então sai, e o saldo de agora acerta", async () => {
    await pessoa(base("avulsa", DEZ, { sobra: 800 }), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); await f.diz("saldo 700");
      assert.match(await f.diz("paguei 1400 do dentista de dezembro"), /Tirei o dentista de dezembro do saldo de R\$ 700,00/);
      assert.equal((await f.foto()).previsao!.base, -700);
      assert.equal(await f.diz("saldo 700"), acertado("avulsa")); await f.diz("desfazer");
      await f.diz("desfazer");
      const b = (await f.ler()).bills.find((x) => x.id === 50)!;
      assert.deepEqual([b.valor, b.pago], [1300, false]);
    });
  });
  it("lançou a diferença e desfez: o saldo volta junto, e marcar a conta certa acerta", async () => {
    const acoes = await import("../src/app/actions");
    const lancar: Record<string, (f: Pessoa, dif: number) => Promise<unknown>> = { conversa: (f) => f.diz("lançar diferença"), tela: (_, dif) => { const x = new FormData(); x.set("diferenca", String(dif)); return acoes.lancarDiferencaAction(undefined, x); } };
    for (const [onde, lanca] of Object.entries(lancar)) for (const [saldo, dif] of [[800, -1300], [2400, 300]]) await pessoa(base("avulsa", DEZ, { sobra: 800 }), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); await f.diz(`saldo ${saldo}`);
      const antes = await f.foto(), saldos = (await f.ler()).saldos;
      await lanca(f, dif);
      const depois = await f.foto();
      assert.deepEqual([depois.previsao!.base, depois.livre], [saldo, antes.livre + (dif < 0 ? dif : dif * 0.7)], onde);
      await f.diz("desfazer");
      assert.deepEqual([await f.foto(), (await f.ler()).saldos], [antes, saldos], `${onde}, ${dif}`);
      await f.diz("paguei dentista de dezembro");
      assert.equal((await f.foto()).previsao!.base, dif < 0 ? 800 : 1100, `${onde}, ${dif}`);
    });
  });
  it("lançou a diferença, não desfez e marcou a conta: o app não diz que acertou, diz que é o mesmo dinheiro duas vezes", async () => {
    // lançada na hora, ou dias depois; sem dizer o dia, e dizendo
    for (const [dia, quando] of [[1, ""], [4, ""], [1, " dia 30"]] as const) await cada(async (t, v, nova, qual) => pessoa(base(t, v, { nova, sobra: 800 }), ultimo(v), async (f) => {
      await f.dia(no(v, 1)); await f.diz("saldo 800"); const livre = (await f.foto()).livre;
      await f.dia(no(v, dia)); await f.diz("lançar diferença");
      const r = await f.diz(`já paguei ${FALA[t]} de ${v.nome}${quando}`);
      assert.ok(r.includes(tirou(t, v, "800,00", `1/${Number(v.novo.slice(5))}`)), `${qual}: ${r}`);
      assert.deepEqual([(await f.foto()).previsao!.base, (await f.foto()).livre], [-500, Math.round((livre - 1300) * 100) / 100], qual);
      const s = await f.diz("saldo 800");
      assert.equal(s, `O app esperava -R$ 500,00 e o banco mostra R$ 800,00. Diferença: R$ 1.300,00.\n\nEntrou mais do que o anotado. O Gasto não anotado de R$ 1.300,00 e ${ARTIGO[t]} parecem o mesmo dinheiro, contado duas vezes: se for, mande apagar gasto não anotado. Se foi outro dinheiro que entrou, me diz quanto.`, qual);
      // apagado, o livre e o saldo voltam ao certo, e a conferência seguinte bate
      await f.diz("apagar gasto não anotado");
      assert.deepEqual([(await f.foto()).previsao!.base, (await f.foto()).livre], [800, livre], qual);
      assert.match(await f.diz("saldo 800"), /^Bateu/, qual);
    }), quando ? ["fixa", "avulsa"] : TIPOS);
  });
  it("disse o dia de uma conta que não era a falta: ela sai, e a conferência seguinte acerta", async () => {
    await pessoa(base("avulsa", DEZ, { sobra: 800 }), ultimo(DEZ), async (f) => {
      // faltaram 1.300, explicados pelo conserto de ontem; o dentista ela diz que pagou dia 29
      await f.dia(no(DEZ, 1)); await f.diz("saldo 800"); await f.diz("gastei 1300 no conserto do carro ontem"); await f.diz("paguei dentista dia 29/12");
      assert.equal((await f.foto()).previsao!.base, -500); assert.equal(await f.diz("saldo 800"), acertado("avulsa"));
    });
  });
  it("o extrato diz o dia: o aluguel pago antes do saldo não sai dele de novo", async () => {
    await pessoa(base("fixa", DEZ), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); await f.diz("saldo 1300");
      const mes = (m: string) => [`05/${m}/2026 SALARIO 2.800,00`, `22/${m}/2026 LUZ -180,00`, `28/${m}/2026 ALUGUEL -1.300,00`].join("\n");
      await extrato(f, ["10", "11", "12"].map(mes).join("\n"));
      assert.deepEqual([pagos(await f.ler()), (await f.foto()).previsao!.base], [["2026-12"], 1300]);
    });
  });
  it("o extrato com o aluguel pago em 2/1 marca o de dezembro, que venceu; o de janeiro só com outro pagamento", async () => {
    const mes = (m: string) => [`05/${m}/2026 SALARIO 2.800,00`, `22/${m}/2026 LUZ -180,00`, ...(m === "12" ? [] : [`28/${m}/2026 ALUGUEL -1.300,00`])].join("\n"), tudo = ["10", "11", "12"].map(mes).join("\n"), EM2 = "02/01/2027 ALUGUEL -1.300,00";
    await pessoa(base("fixa", DEZ), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1)); await f.diz("saldo 1300"); await f.dia(no(DEZ, 3));
      const livre = (await f.foto()).livre, r = await extrato(f, `${tudo}\n${EM2}`);
      assert.match(r, /Marquei como pagas: Aluguel de dezembro\./, r);
      assert.deepEqual([pagos(await f.ler()), (await f.foto()).previsao!.base, (await f.foto()).livre], [["2026-12"], 0, livre], r);
      // o mesmo extrato de novo, no mesmo dia ou depois, não usa o mesmo pagamento para janeiro
      for (const dia of [3, 4, 12]) { await f.dia(no(DEZ, dia)); await extrato(f, `${tudo}\n${EM2}`); assert.deepEqual(pagos(await f.ler()), ["2026-12"], `dia ${dia}`); }
      await f.dia(no(DEZ, 29)); await extrato(f, `${tudo}\n${EM2}\n28/01/2027 ALUGUEL -1.300,00`);
      assert.deepEqual(pagos(await f.ler()), ["2026-12", "2027-01"]);
    });
    // o que vence dia 5: antes dele é a de dezembro; depois, a de janeiro
    for (const [pago, fica] of [[4, "2026-12"], [6, "2027-01"]] as const) await pessoa(noDia(5, base("fixa", DEZ)), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 6)); await extrato(f, `${tudo}\n0${pago}/01/2027 ALUGUEL -1.300,00`);
      assert.deepEqual(pagos(await f.ler()), [fica]);
    });
    // [dia, já estava paga em, o que o extrato mostra, o que fica pago]
    for (const [dia, antes, linhas, fica] of [
      [2, [], `28/12/2026 ALUGUEL -1.300,00\n${EM2}`, ["2026-12", "2027-01"]], [6, [], EM2, ["2026-12"]],
      // depois da primeira semana o app já não conta com a de dezembro: é a de janeiro, como sempre foi
      [8, [], EM2, ["2027-01"]], [12, [], `28/12/2026 ALUGUEL -1.300,00\n${EM2}`, ["2027-01"]],
      [3, ["2026-12"], EM2, ["2026-12", "2027-01"]], [3, ["2027-01"], EM2, ["2027-01"]], [29, ["2026-12"], "28/01/2027 ALUGUEL -1.300,00", ["2026-12", "2027-01"]], [29, [], "28/01/2027 ALUGUEL -1.300,00", ["2027-01"]],
    ] as [number, string[], string, string[]][]) await pessoa(base("fixa", DEZ), ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, dia));
      await f.muda((d) => { for (const month of antes) d.recurringPaid.push({ recurringId: 10, month, pago: true, paidAt: `${month}-01T12:00:00Z` }); });
      const r = await extrato(f, `${tudo}\n${linhas}`);
      assert.deepEqual(pagos(await f.ler()), fica, `dia ${dia}, ${antes}, ${linhas}: ${r}`);
    });
  });
});

describe("8. \"já paguei\" marca só as que o app disse, e a ordem é a das datas", () => {
  const outra = (nome: string, mais: object) => (d: Doc) => { base("avulsa", DEZ)(d); d.recurring.push(conta(12, nome, 100, 1, { dia: null, ...mais } as Partial<Conta>)); d.recurringPaid.push(...["2026-10", "2026-11"].map((month) => ({ recurringId: 12, month, pago: true, paidAt: `${month}-10T12:00:00Z` }))); };
  const de12 = (d: Doc) => [pagos(d), d.recurringPaid.filter((p) => p.recurringId === 12 && p.pago && p.month > "2026-11").length, d.bills.filter((b) => b.id === 51 && b.pago).length];
  it("a conta sem dia e a semanal da lista de janeiro não são marcadas em dezembro", async () => {
    for (const ini of [outra("Escola", {}), outra("Faxina", { semana: 5 })]) for (const [fala, saida] of lidas("o que falta pagar?")) await pessoa(ini, ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1));
      const r = await f.diz("o que falta pagar?", saida);
      assert.match(r, /(?:Escola|Faxina): R\$[\s\S]*De dezembro, em aberto\nDentista: R\$ 1\.300,00/, r);
      await f.diz("já paguei");
      assert.deepEqual(de12(await f.ler()), [["2026-12"], 0, 0], fala);
    });
  });
  it("nem a que tem o nome dentro do nome da outra", async () => {
    for (const [curta, longa] of [["Gás", "Gasolina"], ["Carro", "Seguro do carro"], ["Escola", "Escola de inglês"], ["Azul", "Cruz Azul"], ["Pintor", "Eletricista e pintor"]]) for (const fixa of ["", "aberta", "paga"]) for (const pergunta of ["quanto posso gastar hoje?", "o que falta pagar?"]) await pessoa((d) => {
      (fixa ? outra(curta, {}) : base("avulsa", DEZ))(d); const b = d.bills.find((x) => x.id === 50)!; b.conta = longa; if (!fixa) d.bills.push({ ...b, id: 51, conta: curta, valor: 100, dia: null });
      if (fixa === "paga") d.recurringPaid.push({ recurringId: 12, month: "2026-12", pago: true, paidAt: "2026-12-10T12:00:00Z" });
    }, ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1));
      const r = await f.diz(pergunta); await f.diz("já paguei");
      assert.deepEqual(de12(await f.ler()), [["2026-12"], fixa === "paga" ? 1 : 0, 0], `${curta} ${fixa} e ${longa}: ${r}`);
    });
  });
  it("com duas ou três na frase, marca as que ela disse; a frase da parte também", async () => {
    await pessoa((d) => { base("avulsa", DEZ)(d); for (const [id, nome] of [[51, "Escola de inglês"], [52, "Gás"]] as const) d.bills.push({ ...d.bills.find((b) => b.id === 50)!, id, conta: nome, valor: 100 }); }, ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1));
      assert.match(await f.diz("quanto posso gastar hoje?"), /Tirei também o dentista .*, a escola de inglês .* e o gás .*, de dezembro, que/);
      await f.diz("já paguei");
      const marcadas = async () => (await f.ler()).bills.filter((b) => b.id >= 50 && b.pago).length;
      assert.equal(await marcadas(), 3);
      await f.diz("desfazer"); assert.equal(await marcadas(), 0);
      // com o saldo do banco, a resposta diz de onde saiu uma vez só, para as três
      await f.diz("saldo 1300"); await f.diz("quanto posso gastar hoje?");
      for (const fala of ["já paguei", "paguei dentista, escola de inglês e gás de dezembro"]) {
        const r = await f.diz(fala);
        assert.equal(await marcadas(), 3, r);
        assert.equal(r.split("Tirei o dentista, a escola de inglês e o gás, de dezembro, do saldo de R$ 1.300,00, que você me mandou em 1/1. Se ele já estava sem esse dinheiro, me manda o saldo de agora.").length, 2, r);
        if (fala === "já paguei") { await f.diz("desfazer"); await f.diz("quanto posso gastar hoje?"); }
      }
      assert.equal(await f.diz("saldo 1300"), "Acertado. O dinheiro do dentista, da escola de inglês e do gás já tinha saído antes. Se foi outro dinheiro que entrou, me diz quanto.");
    });
  });
  it("da mais antiga para a mais nova, no \"Pede atenção\" e na lista da conversa", async () => {
    await pessoa((d) => { base("avulsa", DEZ)(d); for (const [id, nome, dia] of [[51, "Escola", 15], [52, "Gás", 12], [53, "Internet", 20]] as const) d.bills.push({ ...d.bills.find((b) => b.id === 50)!, id, conta: nome, valor: 100, dia }); d.bills.splice(d.bills.findIndex((b) => b.id === 50), 1); }, ultimo(DEZ), async (f) => {
      await f.dia(no(DEZ, 1));
      const datas = (t: string) => [...t.matchAll(/venceu (\d+\/12)/g)].map((x) => x[1]);
      assert.deepEqual(datas(limpo(trecho(await f.mes(), "Pede atenção", "</section>"))), ["12/12", "15/12", "20/12"]);
      const r = await f.diz("o que falta pagar?");
      assert.deepEqual(datas(r), ["12/12", "15/12", "20/12"]); assert.match(r, /Mande, por exemplo: paguei gás de dezembro/);
    });
  });
});

describe("9. o app não supõe, pergunta: a pergunta fica no saldo, e só vale na hora de marcar", () => {
  type Quem = { meta: number; ganhos: [string, number, number][]; mercado: number; guardado: number; fixas: [number, string, number, number][]; /** as fixas de dezembro em aberto */ abertas: number[]; dentista?: number };
  /** Quatro cadastros de mentira. Em 1º de janeiro o app espera, com as contas em aberto: ana 1.100, lia 1.018,65, k1 1.280 e k3 2.225,20. */
  const GENTE: Record<string, Quem> = {
    ana: { meta: 0.3, ganhos: [["Salário", 3000, 8]], mercado: 850, guardado: 900, fixas: [[10, "Aluguel", 1100, 28], [11, "Luz", 150, 20]], abertas: [10] },
    lia: { meta: 0, ganhos: [["Salário", 1400, 5], ["Vale", 1100, 20]], mercado: 1250, guardado: 0, fixas: [[10, "Aluguel", 900, 28], [11, "Plano", 310.45, 15]], abertas: [10] },
    k1: { meta: 0.2, ganhos: [["Salário", 3200, 8]], mercado: 1250, guardado: 640, fixas: [[10, "Aluguel", 1100, 28], [11, "Luz", 150, 20]], abertas: [10] },
    k3: { meta: 0.2, ganhos: [["Salário", 4500, 7]], mercado: 2000, guardado: 900, fixas: [[10, "Aluguel", 1100, 28], [11, "Luz", 187.4, 22]], abertas: [10, 11], dentista: 260 },
  };
  const gente = (nome: string, muda: Partial<Quem> = {}) => (d: Doc) => {
    const q = { ...GENTE[nome], ...muda }, meses = DEZ.meses;
    d.comecoFeito = d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = q.meta; d.dicas = { vistas: [], desligadas: true } as unknown as Doc["dicas"];
    d.months = meses.map((key) => ({ key, guardado: q.guardado }));
    d.incomes = meses.flatMap((month, i) => q.ganhos.map(([descricao, ganhoManual, dia], j) => ({ id: i * 2 + j + 1, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: i * 2 + j + 1, dia }))) as unknown as Doc["incomes"];
    d.recurring = q.fixas.map(([id, c, valor, dia]) => conta(id, c, valor, dia));
    d.recurringPaid = meses.flatMap((month) => q.fixas.filter(([id]) => month !== "2026-12" || !q.abertas.includes(id)).map(([id]) => ({ recurringId: id, month, pago: true, paidAt: `${month}-28T12:00:00Z` })));
    d.bills = meses.map((month, i) => ({ id: 40 + i, month, conta: "Mercado", tipo: "Variável", dia: 9, valor: q.mercado, pago: true, noCartao: false, origem: "app", obs: null, createdAt: `${month}-09T12:00:00Z` })) as unknown as Doc["bills"];
    if (q.dentista) d.bills.push({ ...d.bills[2], id: 50, conta: "Dentista", tipo: "Fixa", dia: 15, valor: q.dentista, pago: false });
    d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
  };
  const HOJE = "quanto posso gastar hoje?", UM = "2027-01-01", DOIS = "2027-01-02", TRES = "2027-01-03";
  const numeros = async (f: Pessoa) => { const x = await f.foto(); return [x.previsao!.base, x.porDia, x.previsao!.menor]; };
  /** O mesmo caminho, de quem marcou as contas no dia em que pagou. */
  const deQuemMarcou = async (nome: string, dia: string, saldo: string, muda: Partial<Quem> = { abertas: [] }): Promise<number[]> => {
    let n: number[] = []; await pessoa(gente(nome, muda), dia, async (f) => { await f.diz(`saldo ${saldo}`); n = await numeros(f); }); return n;
  };
  /** Uma conta fixa do dia 10, em aberto, e 800 na conta além do dinheiro dela. */
  const noDiaDez = (nome: string, valor: number) => (d: Doc) => { base("fixa", DEZ, { sobra: 800 })(d); Object.assign(d.recurring.find((r) => r.id === 10)!, { conta: nome, valor, dia: 10 }); for (const b of d.bills) b.valor += 1300 - valor; };
  it("a resposta do saldo fala da conta, e \"já paguei\" marca essa, sem mexer no saldo. \"Lançar diferença\" continua funcionando", async () => {
    // do mês, e a de dezembro em janeiro; na conversa e por quem lê
    for (const [em, deDez] of [["2026-12-29", ""], [UM, " de dezembro"]]) for (const t of TIPOS) for (const fala of ["já paguei", "sim, já paguei", "paguei"]) await pessoa(base(t, DEZ, { sobra: 800 }), "2026-12-28", async (f) => {
      await f.dia(em); const r = await f.diz("saldo 800"), onde = `${em}, ${t}, ${fala}`;
      assert.equal(r, `O app esperava R$ 2.100,00 e o banco mostra R$ 800,00. Diferença: -R$ 1.300,00.\n\nÉ o valor d${ARTIGO[t]}${deDez}, que aqui ainda está em aberto. Já pagou? Manda já paguei.`, onde);
      const { previsao, livre } = await f.foto(); assert.equal(previsao!.menor, -500, onde);
      const p = await f.diz(fala), x = await f.foto(); assert.doesNotMatch(p, /Tirei|do saldo/, onde);
      assert.deepEqual([pagos(await f.ler()), x.previsao!.base, x.previsao!.fim, x.livre], [["2026-12"], 800, previsao!.fim + 1300, livre], `${onde}: ${p}`);
      assert.match(await f.diz("saldo 800"), /^Bateu/, onde);
    });
    // as três juntas, com o mês dito uma vez; e com quatro, a quantidade
    const varias = (xs: [string, number][]) => (d: Doc) => { base("avulsa", DEZ, { sobra: 800 })(d); xs.forEach(([nome, valor], i) => d.bills.push({ ...d.bills.find((b) => b.id === 50)!, id: 51 + i, conta: nome, valor, dia: 27 - i })); };
    await pessoa(varias([["Escola", 400], ["Água", 60]]), ultimo(DEZ), async (f) => {
      await f.dia(UM); const falta = 1760, app = 2100;
      assert.ok((await f.diz(`saldo ${app - falta}`)).endsWith("É o valor da água, da escola e do dentista, de dezembro, que aqui ainda estão em aberto. Já pagou? Manda já paguei."));
      await f.diz("já paguei"); assert.deepEqual((await f.ler()).bills.filter((b) => b.id >= 50).map((b) => b.pago), [true, true, true]); assert.equal((await f.foto()).previsao!.base, app - falta);
    });
    await pessoa(varias([["Escola", 400], ["Água", 60], ["Van", 90]]), ultimo(DEZ), async (f) => {
      await f.dia(UM); assert.ok((await f.diz("saldo 250")).endsWith("É o valor de 4 contas, que aqui ainda estão em aberto. Já pagou? Manda já paguei."));
      await f.diz("já paguei"); assert.equal((await f.ler()).bills.filter((b) => b.id >= 50 && b.pago).length, 4); assert.equal((await f.foto()).previsao!.base, 250);
    });
    // sem conta vencida desse tamanho, "já paguei" não acha nada para marcar
    await pessoa(base("avulsa", DEZ, { sobra: 800 }), ultimo(DEZ), async (f) => { await f.dia(UM); await f.diz("saldo 1900"); await f.diz("já paguei"); assert.deepEqual(pagos(await f.ler()), []); });
  });
  it("a pergunta se repete em cada saldo, quantos forem, e um \"já paguei\" resolve todas as contas dela", async () => {
    await pessoa(gente("k1"), "2026-12-31", async (f) => {
      await f.dia(UM); for (let i = 0; i < 26; i++) assert.match(await f.diz("saldo 180"), /É o valor do aluguel de dezembro/, String(i));
      await f.diz("já paguei"); assert.deepEqual(await numeros(f), await deQuemMarcou("k1", UM, "180")); });
    // foi pagando e mandando o saldo, sem responder: na segunda vez são duas, e só o dentista continua em aberto
    for (const fala of ["já paguei", "já paguei o aluguel e a luz de dezembro"]) await pessoa(gente("k3"), "2026-12-31", async (f) => {
      assert.match(await f.diz("saldo 2.225,20"), /^Bateu/); await f.dia(UM); assert.match(await f.diz("saldo 1.125,20"), /É o valor do aluguel de dezembro, que/); await f.dia(TRES);
      assert.ok((await f.diz("saldo 937,80")).endsWith("É o valor da luz e do aluguel, de dezembro, que aqui ainda estão em aberto. Já pagou? Manda já paguei."));
      assert.equal((await f.foto()).porDia, 0); await f.diz(fala); assert.equal((await f.foto()).previsao!.base, 937.8); assert.match(await f.quadro(), /Dentista/); assert.match(await f.diz("saldo 937,80"), /^Bateu/);
    });
  });
  it("\"Tirei o aluguel do saldo\" aparece quando ela marca, e depois só na primeira semana", async () => {
    await pessoa(gente("k1"), "2026-12-31", async (f) => {
      const F = /Tirei o aluguel de dezembro do saldo de R\$ 1\.280,00/;
      await f.dia(UM); await f.diz("saldo 1.280"); await f.dia(DOIS); assert.match(await f.diz("paguei o aluguel de dezembro"), F);
      for (const [dia, tem] of [["2027-01-07", true], ["2027-01-08", false], ["2027-01-20", false]] as const) { await f.dia(dia); const r = `${await f.diz(HOJE)} ${await f.diz("como fica meu saldo até o fim do mês?")}`; assert.equal(F.test(r), tem, `${dia}: ${r}`); }
    });
    // marcada depois da primeira semana, a resposta da marcação diz do mesmo jeito
    await pessoa(gente("k1"), "2026-12-31", async (f) => { await f.dia(UM); await f.diz("saldo 1.280"); await f.dia("2027-01-10"); assert.match(await f.diz("paguei o aluguel de dezembro"), /Tirei o aluguel de dezembro do saldo de R\$ 1\.280,00/); assert.doesNotMatch(await f.diz(HOJE), /Tirei/); });
  });
  it("\"e amanhã?\", o fim de semana e o aviso das 22h também dizem que a conta em aberto entrou na conta", async () => {
    const { escolherLembrete } = await import("../src/lib/lembretes"), { getComputed } = await import("../src/lib/repo");
    const AVISO = (t: Tipo) => `Já contando ${ARTIGO[t]} de dezembro, que ainda está em aberto.`;
    for (const t of TIPOS) for (const deve of [true, false]) await pessoa(base(t, DEZ, { paga: !deve }), ultimo(DEZ), async (f) => {
      await f.dia(UM); await f.diz(`saldo ${deve ? 1300 : 0}`);
      const noite = async () => { const { c, doc } = await getComputed(UM), l = escolherLembrete(c, { ...doc, atividade: { ...doc.atividade, dias: { ...doc.atividade?.dias, [UM]: 1, [ultimo(DEZ)]: 1 } } } as Doc, UM, 22, { canal: "whatsapp" }); return String(l?.payload?.body ?? "").replace(/\u00a0/g, " "); };
      for (const [q, r] of [["amanhã", await f.diz("e amanhã?")], ["fim de semana", await f.diz("e no fim de semana?")], ["22h", await noite()]]) assert.equal(r.split(AVISO(t)).length - 1, deve ? 1 : 0, `${t}, ${deve}, ${q}: ${r}`);
      // paga, a frase sai
      if (deve) { await f.diz("saldo 0"); await f.diz("já paguei"); for (const r of [await f.diz("e amanhã?"), await noite()]) assert.doesNotMatch(r, /Já contando/); }
    });
  });
  it("a diferença que ela explicou anotando depois não vira conta paga, nem esconde a que foi", async () => {
    // entraram 1.100 de um freela, o saldo veio antes de ela anotar, e o seguinte bateu: o aluguel continua em aberto
    await pessoa(gente("k1"), "2026-12-31", async (f) => {
      await f.dia(UM); await f.diz("saldo 2.380"); await f.diz("recebi 1.100 de um freela"); await f.dia(DOIS);
      assert.match(await f.diz("saldo 2.380"), /^Bateu/); assert.equal((await f.ler()).saldos.at(-1)!.pergunta, undefined);
      assert.match(await f.quadro(), /Aluguel/); await f.dia(TRES);
      assert.match(await f.diz("paguei o aluguel de dezembro"), /Tirei o aluguel de dezembro do saldo de R\$ 2\.380,00/);
      assert.equal((await f.foto()).previsao!.base, 1280); await f.dia("2027-01-04"); assert.match(await f.diz("saldo 1.280"), /^Bateu/);
    });
    // o freela foi em 10/12, já explicado; em 1/1 faltaram os 1.100 (e os 900) do aluguel, e é isso que a resposta mostra
    for (const [nome, em, antes, freela, saldo] of [["k1", "2026-12-10", "1.580", 300, "480"], ["lia", "2026-12-10", "1.218,65", 200, "318,65"]] as const) await pessoa(gente(nome), em, async (f) => {
      await f.diz(`saldo ${antes}`); await f.diz(`recebi ${freela} de um freela`); await f.dia(UM);
      const r = await f.diz(`saldo ${saldo}`), n = Number(saldo.replace(",", "."));
      assert.ok(r.endsWith("É o valor do aluguel de dezembro, que aqui ainda está em aberto. Já pagou? Manda já paguei."), r);
      assert.match(await f.diz(HOJE), /Tirei também o aluguel/, nome); assert.equal((await f.foto()).porDia, 0); await f.diz("já paguei o aluguel de dezembro");
      const [base, porDia] = await numeros(f); assert.equal(base, n); assert.ok(porDia > 0, nome);
    });
  });
  it("a pergunta morre quando a diferença ganha outra explicação: aí a conta sai do saldo, e a resposta diz", async () => {
    const conserto = (quando: string) => (f: Pessoa) => f.diz(`gastei 1300 no conserto do carro${quando}`);
    const faz: [string, (f: Pessoa) => Promise<unknown>, boolean][] = [
      ["nada", async () => {}, false], ["outro dia", (f) => f.dia(TRES), false], ["lançar diferença", (f) => f.diz("lançar diferença"), true], ["lançar no dia seguinte", async (f) => { await f.dia(DOIS); await f.diz("lançar diferença"); }, true], ["desfazer aquele saldo", (f) => f.diz("desfazer"), true],
      ["o saldo seguinte", (f) => f.diz("saldo 2100"), true], ["não pagou", (f) => f.diz("não paguei ainda"), true], ["um gasto menor", (f) => f.diz("gastei 60 no mercado ontem"), false],
      ["um gasto desse tamanho, de antes do saldo", conserto(" ontem"), true], ["e de depois", async (f) => { await f.dia(DOIS); await conserto("")(f); }, true], ["dois de antes, e um de hoje", async (f) => { for (const x of ["gastei 700 numa tv ontem", "gastei 600 num sofá ontem", "gastei 60 no uber"]) await f.diz(x); }, true],
      ["a conta mudou de valor", (f) => f.muda((d) => { d.bills.find((b) => b.id === 50)!.valor = 1500; }), true],
    ];
    for (const [qual, fn, cai] of faz) await pessoa(base("avulsa", DEZ, { sobra: 800 }), ultimo(DEZ), async (f) => {
      await f.diz("saldo 2100"); await f.dia(UM); assert.match(await f.diz("saldo 800"), /É o valor do dentista de dezembro/);
      await fn(f); assert.equal(/Tirei o dentista de dezembro do saldo/.test(await f.diz("paguei o dentista de dezembro")), cai, qual);
    });
    // com um gasto pequeno anotado depois, o app não manda lançar o resto
    await pessoa(base("avulsa", DEZ, { sobra: 1500 }), ultimo(DEZ), async (f) => { await f.dia(UM); await f.diz("saldo 1500"); assert.doesNotMatch(await f.diz("gastei 60 no mercado ontem"), /lançar diferença|Ainda faltam/); });
    // apagada, ela não está mais em lugar nenhum
    await pessoa(base("avulsa", DEZ, { sobra: 800 }), ultimo(DEZ), async (f) => { await f.dia(UM); await f.diz("saldo 800"); await f.muda((d) => { d.bills = d.bills.filter((b) => b.id !== 50); }); await f.diz("já paguei"); assert.doesNotMatch(await f.diz("o que falta pagar?"), /[Dd]entista/); });
  });
  it("saldo digitado errado e corrigido: a pergunta morre ali, e o aluguel pago depois sai do saldo", async () => {
    // na conversa e no botão; o hugo é no próprio mês
    for (const [nome, errado, certo, fica] of [["k1", "180", "1.280", 180], ["lia", "118,65", "1.018,65", 118.65], ["ana", "0", "1.100", 0]] as const) for (const como of ["fala", "botão"]) for (const [um, dois] of [[UM, DOIS], ["2026-12-29", "2026-12-30"]]) await pessoa(gente(nome), "2026-12-28", async (f) => {
      const onde = `${nome}, ${como}, ${um}`;
      await f.dia(um); assert.match(await f.diz(`saldo ${errado}`), /É o valor do aluguel/, onde); assert.match(await f.diz(`saldo ${certo}`), /^Bateu: .* Tudo anotado\.$/, onde); await f.dia(dois);
      if (como === "botão") { const x = new FormData(); for (const [k, v] of Object.entries({ id: "10", month: "2026-12", pago: "1" })) x.set(k, v); await (await import("../src/app/actions")).toggleRecurringAction(x); } else await f.diz("paguei o aluguel de dezembro");
      assert.equal((await f.foto()).previsao!.base, fica, onde); assert.match(await f.diz(`saldo ${String(fica).replace(".", ",")}`), /^Bateu/, onde);
    });
    await pessoa((d) => { gente("k1")(d); Object.assign(d.recurring[0], { conta: "Notebook", valor: 350, dia: 26 }); for (const b of d.bills) b.valor += 750; }, "2026-12-28", async (f) => {
      assert.match(await f.diz("saldo 180"), /É o valor do notebook, que/); assert.match(await f.diz("saldo 530"), /^Bateu/); await f.dia("2026-12-29"); await f.diz("paguei o notebook"); assert.equal((await f.foto()).previsao!.base, 180);
    });
  });
  it("disse um dia de antes, mas o saldo tinha batido com o dinheiro lá: sai do saldo, e o de agora bate", async () => {
    for (const [nome, saldo, fica] of [["k1", "1.280", "180"], ["lia", "1.018,65", "118,65"]] as const) await pessoa(gente(nome), "2026-12-31", async (f) => { await f.dia(UM);
      assert.match(await f.diz(`saldo ${saldo}`), /^Bateu/); await f.dia(DOIS); assert.match(await f.diz("paguei o aluguel dia 30"), /Tirei o aluguel/); assert.match(await f.diz(`saldo ${fica}`), /^Bateu/, nome);
    });
  });
  it("depois da pergunta, esqueceu mais um gasto: só ele aparece, e o aluguel não sai duas vezes", async () => {
    // respondeu à primeira e esqueceu mais 50, ou 25: só isso aparece. Sem responder, a falta já não é o valor da conta: ela sai, e o saldo de agora acerta
    for (const [nome, um, depois, dia, resto] of [["k1", "180", "130", TRES, 50], ["lia", "118,65", "93,65", DOIS, 25]] as const) for (const responde of [true, false]) await pessoa(gente(nome), "2026-12-31", async (f) => {
      const igual = await deQuemMarcou(nome, dia, depois), falta = new RegExp(`Diferença: -R\\$ ${resto},00`); relogio("2026-12-31");
      await f.dia(UM); await f.diz(`saldo ${um}`); if (responde) await f.diz("já paguei"); await f.dia(dia); const r = await f.diz(`saldo ${depois}`);
      if (responde) assert.match(r, falta); else { assert.doesNotMatch(r, /É o valor/); assert.match(await f.diz("paguei o aluguel de dezembro"), /Tirei o aluguel/); assert.match(await f.diz(`saldo ${depois}`), /^Acertado/); }
      assert.deepEqual(await numeros(f), igual, `${nome}, ${responde}`);
    });
  });
  it("depois de \"Acertado\", se foi outro dinheiro que entrou, ela diz e a conferência seguinte bate", async () => {
    for (const [nome, valor, ganho] of [["Internet", 95, "recebi 95 do João ontem"], ["Aluguel", 1300, "recebi 1300 de comissão ontem"]] as const) await pessoa(noDiaDez(nome, valor), "2026-12-12", async (f) => {
      assert.match(await f.diz(`saldo ${800 + valor}`), /^Bateu/); await f.dia("2026-12-13"); await f.diz(`paguei ${nome.toLowerCase()}`); await f.dia("2026-12-15");
      const r = await f.diz(`saldo ${800 + valor}`); assert.match(r, /^Acertado\. O dinheiro d[oa] \S+ já tinha saído antes\. Se foi outro dinheiro que entrou, me diz quanto\.$/, r);
      await f.diz(ganho); assert.equal((await f.foto()).previsao!.base, 800 + valor, nome);
      assert.match(await f.diz(`saldo ${800 + valor}`), /^Bateu/, nome);
    });
    // e outro ganho, antes ou depois de contar daquele, soma como sempre
    for (const falas of [["recebi 95 do João ontem", "recebi 200 da minha tia"], ["recebi 200 da minha tia", "recebi 95 do João ontem"]]) await pessoa(noDiaDez("Internet", 95), "2026-12-12", async (f) => {
      await f.diz("saldo 895"); await f.dia("2026-12-13"); await f.diz("paguei internet"); await f.dia("2026-12-15"); assert.match(await f.diz("saldo 895"), /^Acertado/);
      for (const x of falas) await f.diz(x);
      assert.equal((await f.foto()).previsao!.base, 1095); assert.match(await f.diz("saldo 1095"), /^Bateu/);
    });
  });
  it("lançou a diferença e marcou: o livre está contando duas vezes, e o app diz isso em vez de \"Acertado\"", async () => {
    const REPETE = /O Gasto não anotado de R\$ [\d.,]+ e (o aluguel|a água) parecem o mesmo dinheiro, contado duas vezes: se for, mande apagar gasto não anotado\./;
    // aluguel do dia 10 ou água de 60, no próprio mês; na conversa, no botão e dizendo o dia
    for (const [nome, valor] of [["Aluguel", 1300], ["Água", 60]] as const) for (const como of ["", "botão", " dia 10"]) await pessoa(noDiaDez(nome, valor), "2026-12-12", async (f) => {
      const onde = `${nome}, ${como}`, livre = (await f.foto()).livre, app = 800 + valor;
      assert.match(await f.diz(`saldo ${800}`), new RegExp(`Diferença: -R\\$ [\\s\\S]*É o valor d[oa] ${nome.toLowerCase()}, que aqui`), `${onde}, ${app}`);
      await f.diz("lançar diferença"); await f.dia("2026-12-13");
      if (como === "botão") { const x = new FormData(); for (const [k, v] of Object.entries({ id: "10", month: "2026-12", pago: "1" })) x.set(k, v); await (await import("../src/app/actions")).toggleRecurringAction(x); } else await f.diz(`paguei ${nome.toLowerCase()}${como}`);
      await f.dia("2026-12-15"); assert.equal((await f.foto()).livre, livre - valor, onde);
      const r = await f.diz("saldo 800"); assert.match(r, REPETE, `${onde}: ${r}`); assert.doesNotMatch(r, /Acertado/);
      await f.diz("apagar gasto não anotado"); assert.deepEqual([(await f.foto()).livre, (await f.foto()).previsao!.base], [livre, 800], onde);
      assert.match(await f.diz("saldo 800"), /^Bateu/, onde);
    });
    // foi outro dinheiro: contando o ganho, a conferência seguinte também bate
    await pessoa(noDiaDez("Aluguel", 1300), "2026-12-12", async (f) => { await f.diz("saldo 800"); await f.diz("lançar diferença"); await f.diz("paguei o aluguel"); await f.dia("2026-12-15"); await f.diz("saldo 800"); await f.diz("recebi 1300 da minha tia ontem"); assert.equal((await f.foto()).previsao!.base, 800); assert.match(await f.diz("saldo 800"), /^Bateu/); });
    // lançada em dezembro e marcada em janeiro: o livre de janeiro está certo, e o saldo acerta
    await pessoa(base("fixa", DEZ, { sobra: 800 }), "2026-12-30", async (f) => {
      await f.diz("saldo 800"); await f.diz("lançar diferença"); await f.dia(DOIS); await f.diz("paguei o aluguel de dezembro"); await f.dia(TRES);
      assert.equal(await f.diz("saldo 800"), acertado("fixa")); assert.deepEqual([(await f.foto()).livre, (await f.foto()).previsao!.base], [480, 800]);
    });
  });
  it("\"o aluguel do dia 28\" é quando venceu, não quando ela pagou: sai uma vez do saldo que bateu, como quem não diz o dia", async () => {
    const FALAS = ["paguei o aluguel do dia 28", "paguei o aluguel que venceu dia 28", "paguei o aluguel de 28/12", "paguei o aluguel de dezembro que venceu dia 28", "paguei hoje o aluguel do dia 28", "já paguei o aluguel do dia 28", "paguei o aluguel dia 28", "paguei o aluguel vencido dia 28/12", "paguei o aluguel do dia 27", "paguei hoje o aluguel"];
    for (const [nome, saldo, dia, fica] of [["k1", "1.280", DOIS, 180], ["ana", "1.100", DOIS, 0], ["lia", "1.018,65", DOIS, 118.65], ["ana", "1.100", "2026-12-30", 0]] as const) for (const fala of FALAS) {
      // o app lê sozinho; e quem lê devolve o vencimento, hoje ou nada
      for (const data of fala === FALAS[0] ? ["", "2026-12-28", DOIS, null] : [""]) await pessoa(gente(nome), dia === DOIS ? "2026-12-31" : "2026-12-29", async (f) => {
        if (dia === DOIS) await f.dia(UM);
        assert.match(await f.diz(`saldo ${saldo}`), /^Bateu/); await f.dia(dia);
        const r = await f.diz(fala, data === "" ? null : { acoes: [acao({ tipo: "pagar_conta", descricao: "Aluguel", data })] }), onde = `${nome}, ${dia}, ${fala}, ${data}: ${r}`;
        assert.deepEqual([(await f.foto()).previsao!.base, (await f.ler()).recurringPaid.some((p) => p.recurringId === 10 && p.month === "2026-12" && p.pago)], [fica, true], onde);
        assert.match(await f.diz(`saldo ${String(fica).replace(".", ",")}`), /^Bateu/, onde);
      });
    }
    // a conta que não é fixa, do dia 15
    await pessoa(gente("k3"), "2026-12-31", async (f) => { await f.dia(UM); await f.diz("saldo 2.225,20"); await f.dia(DOIS); await f.diz("paguei o dentista do dia 15"); assert.equal((await f.foto()).previsao!.base, 1965.2); assert.match(await f.diz("saldo 1.965,20"), /^Bateu/); });
    // outro dia, dito como pagamento, continua valendo: foi antes do saldo
    for (const fala of ["paguei o aluguel dia 30", "paguei o aluguel do dia 28 dia 30/12", "paguei o aluguel anteontem"]) await pessoa(gente("k1"), "2026-12-31", async (f) => { await f.dia(UM); await f.diz("saldo 180"); await f.dia(DOIS); const r = await f.diz(fala); assert.equal((await f.foto()).previsao!.base, 180, `${fala}: ${r}`); });
  });
  it("quem já usava, com o saldo gravado antes desta mudança: abre, responde e tira uma vez", async () => {
    await pessoa((d) => { base("fixa", DEZ, { sobra: 800 })(d); }, ultimo(DEZ), async (f) => {
      await f.dia(UM); await f.diz("saldo 800"); await f.muda((d) => { for (const s of d.saldos) { delete s.pergunta; delete s.aMais; } }); await f.dia(DOIS);
      assert.ok((await f.diz(HOJE)).includes(frase("fixa", DEZ))); assert.ok((await f.diz("paguei o aluguel de dezembro")).includes(tirou("fixa", DEZ, "800,00", "1/1")));
      assert.equal(await f.diz("saldo 800"), acertado("fixa")); assert.equal((await f.foto()).previsao!.base, 800); assert.match(await f.mes(), /Janeiro/);
    });
  });
  it("no começo guiado também: fala da conta, e não pergunta se desconta do livre", async () => {
    for (const [em, deDez] of [["2026-12-30", ""], [DOIS, " de dezembro"]]) await pessoa((d) => { base("fixa", DEZ, { sobra: 800 })(d); delete d.comecoFeito; d.settings.comecoEm = "2026-12-29T12:00:00Z"; }, em, async (f) => {
      const r = await f.diz("saldo 800");
      assert.ok(r.startsWith(`Anotei: você tem R$ 800,00 hoje. Faltam R$ 1.300,00 para bater com o que está anotado. É o valor do aluguel${deDez}, que aqui ainda está em aberto. Já pagou? Manda já paguei.`), r);
      assert.equal((await f.ler()).perguntaSobra, undefined); const { livre } = await f.foto();
      await f.diz("já paguei"); assert.deepEqual([pagos(await f.ler()), (await f.foto()).livre, (await f.foto()).previsao!.base], [["2026-12"], livre, 800]);
    });
    await pessoa((d) => { base("fixa", DEZ, { sobra: 800 })(d); delete d.comecoFeito; d.settings.comecoEm = "2026-12-29T12:00:00Z"; }, DOIS, async (f) => { assert.match(await f.diz("saldo 1900"), /^Anotei: você tem R\$ 1\.900,00 hoje\.\n/); assert.equal((await f.ler()).perguntaSobra?.valor, -200); });
  });
  it("quem não tem conta vencida em aberto recebe as mesmas respostas de antes, letra por letra", async () => {
    const roteiro: [string, string][] = [
      ["saldo 680", "O app esperava R$ 1.280,00 e o banco mostra R$ 680,00. Diferença: -R$ 600,00.\n\nSaiu mais do que o anotado: algum gasto (ou um Pix para alguém) ficou de fora, ou um ganho entrou a mais. Mande o que faltou, ou lançar diferença para eu lançar como gasto em Outros."],
      ["2026-12-14", ""],
      ["saldo 620", "O app esperava R$ 1.280,00 e o banco mostra R$ 620,00. Diferença: -R$ 660,00.\n\nSaiu mais do que o anotado: algum gasto ficou de fora, ou um ganho entrou a mais. Mande o que faltou, ou lançar diferença para eu lançar como gasto em Outros."],
      ["e amanhã?", "Amanhã não tem folga: o que está na conta já tem destino até o dinheiro cair, dia 8."],
      ["como fica meu saldo até o fim do mês?", "Saldo na conta até o fim de dezembro\nHoje: R$ 620,00 (pelo que foi anotado desde a última conferência).\n28/12: Aluguel −R$ 1.100,00 → -R$ 480,00\n\nAtenção: mesmo sem gastar mais nada, fica negativo no dia 28/12, quando vencem contas antes de o dinheiro entrar. O mais apertado é 28/12: -R$ 480,00."],
      ["lançar diferença", "Lancei a diferença: R$ 660,00 como gasto em Outros.\n\nLivre no mês: -R$ 600,00\n\nErrou? Mande desfazer."],
      ["paguei o aluguel", "Paga: Aluguel · R$ 1.100,00\n\nLivre no mês: -R$ 600,00\n\nErrou? Mande desfazer."],
      ["saldo -480", "Bateu: o app esperava -R$ 480,00 e o banco mostra -R$ 480,00. Tudo anotado."],
    ];
    await pessoa(gente("k1"), "2026-12-12", async (f) => {
      for (const [fala, certo] of roteiro) if (/^\d{4}-/.test(fala)) await f.dia(fala); else assert.equal(await f.diz(fala), certo, fala);
      assert.ok((await f.ler()).saldos.every((x) => !("pergunta" in x) && !("jaSem" in x)));
    });
  });
  const naTela = async (diferenca: number) => { const x = new FormData(); x.set("diferenca", String(diferenca)); return (await (await import("../src/app/actions")).lancarDiferencaAction(undefined, x))?.feito; };
  it("marcou a conta que explicava a diferença: \"lançar diferença\" não cria gasto, na conversa e na tela, e o livre fica certo", async () => {
    // livre de 400, com 800 na conta além do aluguel
    const ini = (d: Doc) => { noDiaDez("Aluguel", 1300)(d); d.bills.find((b) => b.id === 42)!.valor -= 400; d.months.find((m) => m.key === "2026-12")!.guardado! += 400; };
    const JA = "Essa diferença já é o dinheiro do aluguel, que você marcou. Não precisa lançar.";
    for (const [marca, onde] of [["já paguei", "conversa"], ["paguei o aluguel", "conversa"], ["paguei o aluguel dia 10", "tela"], ["já paguei", "tela"]]) await pessoa(ini, "2026-12-12", async (f) => {
      await f.diz("saldo 800"); assert.equal((await f.foto()).livre, 400); await f.dia("2026-12-13"); await f.diz(marca);
      const gastos = (await f.ler()).bills.length;
      assert.equal(onde === "tela" ? await naTela(-1300) : await f.diz("lançar diferença"), JA, marca);
      assert.deepEqual([(await f.foto()).livre, (await f.foto()).previsao!.base, (await f.ler()).bills.length], [400, 800, gastos], marca);
      await f.dia("2026-12-15"); assert.match(await f.diz("saldo 800"), /^Bateu: .* Tudo anotado\.$/, marca); assert.equal((await f.foto()).livre, 400);
    });
    // sem conta marcada desse tamanho, lança como sempre: nada marcado, marcada e desmarcada, ou outra falta junto
    for (const onde of ["conversa", "tela"]) for (const [saldo, falas, lanca] of [[800, [], 1300], [800, ["já paguei", "desfazer"], 1300], [600, ["paguei o aluguel"], 1500], [600, ["paguei o aluguel dia 11"], 1500], [750, ["paguei o aluguel", "saldo 750"], 50]] as [number, string[], number][]) await pessoa(ini, "2026-12-12", async (f) => {
      await f.diz(`saldo ${lanca === 50 ? 800 : saldo}`); for (const x of falas) await f.diz(x);
      const r = onde === "tela" ? await naTela(-lanca) : await f.diz("lançar diferença");
      assert.equal(r?.split("\n")[0], onde === "tela" ? "Lancei como gasto em Outros." : `Lancei a diferença: R$ ${lanca === 50 ? "50" : lanca === 1300 ? "1.300" : "1.500"},00 como gasto em Outros.`, `${onde}, ${saldo}, ${falas}`);
      assert.equal((await f.foto()).livre, 400 - lanca);
    });
    // três marcadas de uma vez
    await pessoa(gente("k3"), "2026-12-31", async (f) => { await f.dia(UM); await f.diz("saldo 677,80"); await f.diz("já paguei"); assert.equal(await f.diz("lançar diferença"), "Essa diferença já é o dinheiro do dentista, da luz e do aluguel, que você marcou. Não precisa lançar."); });
  });
  it("lançou, marcou e mandou o saldo: \"lançar diferença\" de novo repete o conselho, e não cria nada", async () => {
    for (const [nome, saldo, valor] of [["k1", "180", "1.100"], ["lia", "118,65", "900"]] as const) for (const onde of ["conversa", "tela"]) await pessoa(gente(nome), "2026-12-31", async (f) => {
      await f.dia(UM); await f.diz(`saldo ${saldo}`); await f.diz("lançar diferença"); await f.dia(DOIS); await f.diz("paguei o aluguel de dezembro"); await f.dia(TRES); await f.diz(`saldo ${saldo}`); const { livre, previsao } = await f.foto();
      assert.equal(onde === "tela" ? (await naTela(Number(valor.replace(".", ""))))?.replace(/\u00a0/g, " ") : await f.diz("lançar diferença"), `O Gasto não anotado de R$ ${valor},00 e o aluguel parecem o mesmo dinheiro, contado duas vezes: se for, mande apagar gasto não anotado. Se foi outro dinheiro que entrou, me diz quanto.`, onde);
      assert.deepEqual([(await f.foto()).livre, (await f.foto()).previsao!.base, (await f.ler()).incomes.some((i) => /Entrada não anotada/.test(i.descricao))], [livre, previsao!.base, false]); assert.equal(previsao!.base, Number(saldo.replace(",", ".")));
      // apagado, o livre e o saldo ficam certos
      await f.diz("apagar gasto não anotado"); assert.deepEqual([(await f.foto()).livre, (await f.foto()).previsao!.base], [Math.round((livre + Number(valor.replace(".", ""))) * 100) / 100, previsao!.base]);
    });
  });
});
