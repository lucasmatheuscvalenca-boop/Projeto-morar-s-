// O "Separado" nas telas (opção 2, escolhida em 27/12): a linha no Mês, a conta do livre que fecha, o cartão do Plano e o
// "Liberar". Quem não tem nada separado vê a tela de sempre. As telas saem do servidor de verdade. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tela-separado-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;
after(() => fs.rmSync(dir, { recursive: true, force: true }));

// o relógio parado em 12/12/2026, meio-dia no Recife
const real = Date, AGORA = +new real("2026-12-12T15:00:00Z");
class Parado extends real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(AGORA); } static now() { return AGORA; } }
(globalThis as any).Date = Parado;

const pedir = createRequire(__filename);
pedir.extensions[".css"] = () => {};
Object.defineProperty(pedir("next/headers"), "cookies", { value: async () => ({ get: () => undefined, getAll: () => [] }), configurable: true });
Object.defineProperty(pedir("next/cache"), "revalidatePath", { value: () => {}, configurable: true });
// a folha só monta o conteúdo no primeiro toque; aqui ela já vem aberta, para dar para ler a conta
const { createElement: h, Fragment } = pedir("react");
require.cache[require.resolve("../src/components/Folha")] = { id: "folha", filename: "folha", loaded: true, exports: { Folha: ({ titulo, gatilho, className, children }: any) => h(Fragment, null, h("button", { className }, gatilho), h("dialog", { "aria-label": titulo }, children)) } } as any;

const HOJE = "2026-12-12", MES = "2026-12";
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const ganho = (id: number, descricao: string, valor: number, dia: number, dono?: Record<string, unknown>, mais = {}) => ({ id, month: MES, descricao, tipo: "Outro", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: id, dia, ...(dono ? { dono } : {}), ...mais });
const gasto = (id: number, nome: string, valor: number, dia: number, mais = {}) => ({ id, month: MES, conta: nome, valor, categoria: null, tipo: "Variável", dia, pago: true, obs: null, origem: "app", noCartao: false, createdAt: `2026-12-${String(dia).padStart(2, "0")}T12:00:00Z`, ...mais });
const VIAGEM = { para: "viagem", separa: true };
/** Salário de 2.800, comissão de 500, contas de 1.715, guardar 840: com a comissão separada, o livre é 245. */
const base = (d: any, dono?: Record<string, unknown>) => {
  d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3; d.settings.guardarEscolha = true;
  d.months = ["2026-11", MES].map((key) => ({ key, guardado: null }));
  d.incomes = [ganho(1, "Salário", 2800, 5, undefined, { tipo: "Fixo" }), ganho(2, "Comissão", 500, 11, dono)];
  d.recurring = [conta(10, "Aluguel", 950, 15), conta(11, "Luz", 265, 18)];
  d.bills = [gasto(20, "Mercado", 500, 8)];
  d.metas = [{ id: 1, nome: "Curso de inglês", alvo: 2400, atual: 900, criadaEm: "2026-10-01", prazo: "2027-06", meses: 6 }];
  d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50, action: 50, meta: 5 };
};
let n = 0;
async function pessoa(ini: (d: any) => void, fn: (uid: string) => Promise<void>): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const u = await criarUsuario(`Pessoa ${++n}`, `telasep${n}`, `senha-tela-sep-${n}-123`);
  assert.ok(u.usuario, u.erro);
  await comUsuario(u.usuario!.id, async () => { await mutate((d: any) => ini(d)); await fn(u.usuario!.id); });
}
const { AppRouterContext } = pedir("next/dist/shared/lib/app-router-context.shared-runtime");
const pintar = (el: unknown): Promise<string> => new Promise((ok, ruim) => {
  let t = ""; const p = new PassThrough(); p.on("data", (b) => { t += b; }); p.on("end", () => ok(t.replace(/<!-- -->/g, "")));
  const { pipe } = pedir("react-dom/server").renderToPipeableStream(h(AppRouterContext.Provider, { value: { push() {}, refresh() {}, replace() {}, prefetch() {} } }, el), { onAllReady: () => pipe(p), onError: ruim });
});
const mes = async (key = MES): Promise<string> => pintar(await (await import("../src/components/MesView")).MesView({ mes: key }));
const plano = async (): Promise<string> => { const m: any = await import("../src/app/plano/page"); return pintar(await (m.default.default ?? m.default)()); };
/** Só as palavras. */
const limpo = (html: string) => html.replace(/<span class="v-off"[^>]*>[^<]*<\/span>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
/** O pedaço de `antes` até `ate`, já dentro dele. */
const trecho = (html: string, antes: string, ate: string) => { const i = html.indexOf(antes); return i < 0 ? "" : html.slice(i, html.indexOf(ate, i)); };
const secao = (html: string) => trecho(html, 'data-sec="mes:separado"', "</details>");
const folha = (html: string, titulo: string) => trecho(html, `<dialog aria-label="${titulo}"`, "</dialog>");
/** A soma das linhas da folha: tem de dar a última. */
const linhasDaConta = (html: string) => [...folha(html, "Livre no mês").matchAll(/<div><(?:span class="muted"|b)>(.*?)<\/(?:span|b)>(.*?)<\/div>/g)].map(([, nome, v]) => {
  const t = limpo(v), x = Number(t.replace(/[^\d,]/g, "").replace(",", "."));
  return { nome: limpo(nome), valor: /^[−-]/.test(t) ? -x : x };
});
const fecha = (html: string) => { const l = linhasDaConta(html), fim = l.pop()!; assert.equal(fim.nome, "Livre no mês"); assert.equal(Math.round(l.reduce((a, x) => a + x.valor, 0) * 100) / 100, fim.valor, JSON.stringify(l)); return l; };
const libera = async (para: string, valor: number) => { const f = new FormData(); f.set("para", para); f.set("valor", String(valor)); await (await import("../src/app/separado-actions")).liberarSeparadoAction(f); };
const ler = async () => (await import("../src/lib/store")).readDoc() as Promise<any>;

/** Diz onde está a primeira diferença, em vez de despejar as duas telas. */
const mesmaTela = (a: string, b: string) => { let i = 0; while (i < b.length && a[i] === b[i]) i++; assert.equal(a.slice(Math.max(0, i - 80), i + 120), b.slice(Math.max(0, i - 80), i + 120)); assert.equal(a.length, b.length); };

test("quem não tem nada separado vê a tela de sempre, letra por letra", async () => {
  const telas: string[][] = [];
  // (a primeira pessoa criada ganha a meta a dois: estas são as seguintes)
  await pessoa(base, async () => {});
  // sem dono nenhum; e com o destino dito, mas nada separado: foi para uma conta que já está no mês
  for (const dono of [undefined, { para: "aluguel", contas: 500 }]) await pessoa((d) => base(d, dono), async () => { telas.push([await mes(), await mes("2026-11"), await mes("2027-01"), await plano()]); });
  telas[0].forEach((t, i) => mesmaTela(telas[1][i], t));
  for (const t of telas[0]) assert.doesNotMatch(t, /separado|sp-|do que está/i);
  assert.equal(telas[0][0].match(/class="cv-col"/g)?.length, 3);
  assert.deepEqual([...telas[0][0].matchAll(/data-sec="([^"]+)"/g)].map((m) => m[1]).filter((x) => x !== "mes:saldo"), ["mes:contas", "mes:categorias", "mes:ganhos", "mes:guardado"]);
});

test("Mês: a linha com o valor, os nomes e o Liberar; o livre fecha com uma linha para cada um", async () => {
  await pessoa((d) => base(d, VIAGEM), async () => {
    const html = await mes(), s = secao(html);
    assert.match(limpo(s), /Separado viagem R\$ 500,00 Viagem R\$ 500,00 Liberar Já tem dono, fora do livre\. Liberar devolve ao livre deste mês\./);
    assert.match(s, /aria-label="Liberar o dinheiro de viagem"/);
    assert.deepEqual(fecha(html).slice(3), [{ nome: "Separado: viagem", valor: -500 }]);
    assert.match(limpo(folha(html, "Livre no mês")), /depois das contas, do que é para guardar e do que está separado\./);
    assert.match(limpo(html), /Comissão separado: viagem/);
    // o topo do computador: a quarta coluna, com a mesma lista
    assert.match(limpo(trecho(html, '<span>Separado</span><b class="num">', "<dialog")), /^Separado R\$ 500,00 viagem$/);
  });
  await pessoa((d) => { base(d, VIAGEM); d.incomes.push(ganho(3, "Pensão", 300, 10, { para: "filha", separa: true }), ganho(4, "Freela", 200, 11, { para: "presente", separa: true })); }, async () => {
    const html = await mes();
    assert.match(limpo(secao(html)), /^[^>]*> Separado viagem, filha e presente R\$ 1\.000,00|Separado viagem, filha e presente R\$ 1\.000,00/);
    assert.deepEqual(fecha(html).slice(3).map((l) => l.nome), ["Separado: viagem", "Separado: filha", "Separado: presente"]);
  });
});

test("Hoje: o que saiu do separado não é previsto nem gasto de hoje", async () => {
  await pessoa((d) => { base(d, VIAGEM); d.bills.push(gasto(23, "Passagem", 120, 12, { doDono: { para: "viagem", valor: 120 }, previsto: true, previstoValor: 120 }), gasto(24, "Farmácia", 40, 12, { previsto: true, previstoValor: 40 })); }, async () => {
    const html = await mes(), hoje = limpo(trecho(html, "sec hoje3", "data-sec="));
    assert.match(hoje, /R\$ 0,00 de/);
    assert.match(hoje, /\+ R\$ 120,00 do separado: viagem \+ R\$ 40,00 que já estava previsto/);
    assert.match(limpo(secao(html)), /R\$ 380,00/);
    assert.match(limpo(html), /Passagem do separado · dia 12/);
    fecha(html);
  });
});

test("outros meses: o que passou mostra o que havia no fim dele, sem Liberar; o que vem, só o que já está previsto", async () => {
  const antiga = (d: any) => { base(d); d.incomes = [d.incomes[0], ganho(5, "Comissão", 500, 20, { ...VIAGEM, liberou: { [MES]: 100 } }, { month: "2026-11" })]; d.bills.push(gasto(23, "Passagem", 150, 10, { doDono: { para: "viagem", valor: 150 } })); };
  await pessoa(antiga, async () => {
    const novembro = await mes("2026-11"), passado = secao(novembro);
    // no topo do computador, a quarta coluna do mês que passou: sem ela a sobra não fechava com o que entrou
    assert.match(limpo(novembro), /Separou R\$ 500,00 viagem/);
    // e no celular, a frase embaixo da sobra
    assert.match(limpo(novembro), /guardou R\$ 0,00 · separou R\$ 500,00/);
    assert.match(limpo(passado), /Separado viagem R\$ 500,00 Viagem R\$ 500,00$/);
    assert.doesNotMatch(passado, /Liberar|<form/);
    // agora: 500 de novembro, menos os 100 que ela liberou e os 150 que gastou. O livre de dezembro só recebe esses 250 de volta
    const agora = await mes();
    assert.match(limpo(secao(agora)), /Separado viagem R\$ 250,00/);
    assert.deepEqual(fecha(agora).slice(3), [{ nome: "Do que estava separado: viagem", valor: 250 }]);
    assert.equal(secao(await mes("2027-01")), "");
  });
  await pessoa((d) => { base(d); d.months.push({ key: "2027-01", guardado: null }); d.incomes.push(ganho(6, "Bônus", 700, 20, VIAGEM, { month: "2027-01", status: "Pendente" })); }, async () => {
    const vem = secao(await mes("2027-01"));
    assert.match(limpo(vem), /Separado viagem R\$ 700,00/);
    assert.doesNotMatch(vem, /Liberar|<form/);
    assert.equal(secao(await mes()), "");
  });
});

test("a conta fecha sempre: ainda vai cair, foi para a reserva, no cartão, e o que sobrou de outro mês", async () => {
  await pessoa((d) => { base(d, VIAGEM); d.incomes[1].status = "Pendente"; d.incomes[1].dia = 20; }, async () => {
    const html = await mes();
    assert.equal(secao(html), "");
    assert.deepEqual(fecha(html).slice(3), [{ nome: "Separado: viagem", valor: -500 }]);
    assert.match(limpo(html), /Separado R\$ 500,00 quando cair/);
  });
  await pessoa((d) => {
    base(d, { para: "reserva", separa: true, guardado: 500 });
    d.incomes.push(ganho(3, "Freela", 400, 9, VIAGEM), ganho(4, "Décimo terceiro", 900, 20, VIAGEM, { month: "2026-11" }));
    d.settings.cartoes = [{ id: "principal", nome: "Cartão", fecha: 25, vence: 5 }];
    d.bills.push(gasto(23, "Hotel", 300, 9, { noCartao: true, doDono: { para: "viagem", valor: 300 }, previsto: true, previstoValor: 300 }), gasto(24, "Passeio", 100, 10, { doDono: { para: "viagem", valor: 100 }, previsto: true, previstoValor: 100 }));
  }, async () => {
    const html = await mes(), linhas = fecha(html).slice(3);
    assert.ok(linhas.some((l) => l.nome === "Guardado por fora dos 30%: reserva" && l.valor === -500), JSON.stringify(linhas));
    // a reserva não entra na lista: tem o jeito dela de sair
    assert.doesNotMatch(limpo(secao(html)), /reserva/i);
    assert.match(limpo(secao(html)), /viagem R\$ 900,00/);
  });
});

test("Plano: um cartão próprio, com o Liberar na folha", async () => {
  await pessoa((d) => base(d, VIAGEM), async () => {
    const card = trecho(await plano(), '<section class="pn-card" aria-label="Separado"', "</section>");
    assert.match(limpo(card), /Separado R\$ 500,00 fora do livre Viagem R\$ 500,00 Viagem R\$ 500,00 Liberar Já tem dono, então não conta no livre/);
  });
});

test("nome comprido: a palavra não fica sozinha embaixo, o botão desce quando não cabe, e nada é encurtado", async () => {
  const { juntos, nomesNaLista, nomesNoTopo, preso } = await import("../src/components/Separado");
  assert.equal(preso("reforma do apartamento"), "reforma do\u00a0apartamento");
  assert.equal(preso("escola das crianças"), "escola das\u00a0crianças");
  assert.equal(juntos(["viagem", "conserto do carro"]), "viagem e\u00a0conserto do\u00a0carro");
  const xs = (...nomes: string[]) => nomes.map((para) => ({ para, valor: 300 })) as any;
  assert.equal(nomesNaLista(xs("reforma do apartamento", "escola das crianças")), "ver os\u00a02");
  assert.equal(nomesNaLista(xs("otorrinolaringologista")), "otorrinolaringologista");
  assert.equal(nomesNoTopo(xs("reforma do apartamento")), "fora do livre");
  assert.equal(limpo(nomesNoTopo(xs("viagem", "conserto do carro", "filha"))), "viagem e mais 2");
  await pessoa((d) => { base(d, { para: "otorrinolaringologista", separa: true }); d.incomes.push(ganho(3, "Pensão", 300, 10, { para: "reforma do apartamento", separa: true })); }, async () => {
    const html = await mes(), linhas = [...secao(html).matchAll(/<div class="(at-l sp-l[^"]*)".*?<b>(.*?)<\/b>/g)].map((m) => [m[1], limpo(m[2])]);
    assert.deepEqual(linhas, [["at-l sp-l at-longo", "Otorrinolaringologista"], ["at-l sp-l", "Reforma do apartamento"]]);
    assert.deepEqual(fecha(html).slice(3).map((l) => l.nome), ["Separado: otorrinolaringologista", "Separado: reforma do apartamento"]);
  });
});

test("o olho esconde: nenhum valor do separado fora da peça que se esconde", async () => {
  await pessoa((d) => { base(d, VIAGEM); d.bills.push(gasto(23, "Passagem", 120, 12, { doDono: { para: "viagem", valor: 120 }, previsto: true, previstoValor: 120 })); }, async () => {
    for (const html of [await mes(), trecho(await plano(), 'aria-label="Separado"', "</section>")]) assert.doesNotMatch(html.replace(/<span class="v-on">[^<]*<\/span>/g, ""), /R\$(?: |\u00a0|&nbsp;)?\d/);
  });
});

test("Liberar: volta ao livre uma vez só, com desfazer, e só o que tem aquele nome e aquele valor", async () => {
  const { livreDoMes } = await import("../src/lib/diaADia"), { getComputed, undoLast } = await import("../src/lib/repo");
  const livre = async () => livreDoMes((await getComputed(HOJE)).c.months.find((m) => m.key === MES)!).livre;
  await pessoa((d) => { base(d, VIAGEM); d.incomes.push(ganho(3, "Freela", 200, 11, { para: "viagem da filha", separa: true })); }, async () => {
    const antes = await livre(), acoes = (await ler()).actions.length;
    assert.equal(antes, 245);
    // uma tela aberta há tempo, com outro valor, e um nome que não existe
    await libera("viagem", 480);
    await libera("carro", 500);
    await libera("", 500);
    await libera("viagem", 0);
    assert.equal(await livre(), antes);
    assert.equal((await ler()).actions.length, acoes);
    // dois toques juntos e mais um depois: o parecido ("viagem da filha") não vai no lugar
    await Promise.all([libera("viagem", 500), libera("viagem", 500)]);
    await libera("viagem", 200);
    const d = await ler();
    assert.equal(d.actions.length, acoes + 1);
    assert.match(limpo(secao(await mes())), /Separado viagem da filha R\$ 200,00/);
    // os 500 voltam inteiros: o ganho continua fora dos 30% (é a mesma conta da conversa)
    assert.equal(await livre(), antes + 500);
    await undoLast();
    assert.equal(await livre(), antes);
    assert.match(limpo(secao(await mes())), /Separado viagem e viagem da filha R\$ 700,00/);
  });
});

test("Liberar: sem entrar não libera, e o de outra pessoa não muda", async () => {
  const { comUsuario, BLOQUEADO, readDocDe } = await import("../src/lib/store");
  await pessoa((d) => base(d, VIAGEM), async (uid) => {
    const antes = JSON.stringify(await readDocDe(uid));
    await comUsuario(BLOQUEADO, () => assert.rejects(libera("viagem", 500), /Entre de novo/));
    await pessoa((d) => base(d), () => libera("viagem", 500));
    assert.equal(JSON.stringify(await readDocDe(uid)), antes);
  });
});
