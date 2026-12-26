// O app do jeito de cada pessoa, pedido na conversa (WhatsApp ou app): o foco, o que aparece primeiro, o que esconder,
// os avisos, a aparência e o tamanho das respostas. Tudo com dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "jeito-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

import { docFromBackup, docToBackup } from "../src/lib/backup";
import { runText } from "../src/lib/commands";
import { todayISO } from "../src/lib/dates";
import { numerosDoFoco } from "../src/lib/focoNumeros";
import { aplicarJeito, fraseDoFoco, lerMeuJeito, linhaDoFoco, pedidoDoCerebro, type EstadoDoJeito, type NumerosDoFoco } from "../src/lib/meuJeito";
import { money } from "../src/lib/money";
import { ensureMonth, getComputed, ops } from "../src/lib/repo";
import { mutate, readDoc } from "../src/lib/store";

const HOJE = todayISO(), MES = HOJE.slice(0, 7);
const manda = async (t: string) => (await runText(t, { source: "whatsapp" })).reply.replace(/\u00a0/g, " ");

describe("entender o pedido", () => {
  const casos: [string, unknown][] = [
    ["meu foco é sair das dívidas", { tipo: "foco", foco: "dividas" }],
    ["Quero focar em juntar dinheiro", { tipo: "foco", foco: "juntar" }],
    ["minha prioridade agora é gastar menos", { tipo: "foco", foco: "gastar" }],
    ["quero focar nas contas em dia", { tipo: "foco", foco: "contas" }],
    ["tira o foco", { tipo: "foco", foco: null }],
    ["quero ver os ganhos primeiro", { tipo: "primeiro", bloco: "ganhos" }],
    ["coloca o que eu vou receber lá em cima", { tipo: "primeiro", bloco: "ganhos" }],
    ["não quero mais ver o guardado", { tipo: "esconder", bloco: "guardado" }],
    ["mostra o guardado de novo", { tipo: "mostrar", bloco: "guardado" }],
    ["me avisa menos", { tipo: "avisos", modo: "3x" }],
    ["tá me mandando muito aviso", { tipo: "avisos", modo: "3x" }],
    ["desliga as notificações", { tipo: "avisos", modo: "off" }],
    ["liga os avisos", { tipo: "avisos", modo: "2h" }],
    ["deixa o app escuro", { tipo: "tema", tema: "escuro" }],
    ["responde mais curto", { tipo: "respostas", curto: true }],
    ["como está o meu app?", { tipo: "ver" }],
    ["dá pra mudar a cor do app?", { tipo: "ver", sobre: "cor" }],
    ["esconde os valores", { tipo: "ver", sobre: "valores" }],
    ["volta como era", { tipo: "voltar" }],
  ];
  for (const [frase, pedido] of casos) test(frase, () => assert.deepEqual(lerMeuJeito(frase), pedido));
  test("o que é dinheiro, pergunta ou outro assunto não vira mudança no app", () => {
    for (const t of ["guardei 90", "juntar dinheiro", "quero economizar", "quanto eu gastei esse mês", "quais as contas", "gastei 30 no mercado", "me avisa dia 10 do aluguel", "meu foco é o trabalho",
      "quero ver meus gastos", "tira o mercado", "paguei a conta de luz", "comprei um tema escuro", "quero juntar 500 por mês", "mostra a fatura", "apaga os ganhos", "não recebi o salário"])
      assert.equal(lerMeuJeito(t), null, t);
  });
  test("o que vem de quem lê a mensagem usa as mesmas palavras; o que não existe não vira nada", () => {
    assert.deepEqual(pedidoDoCerebro("foco dividas"), { tipo: "foco", foco: "dividas" });
    assert.deepEqual(pedidoDoCerebro("foco nenhum"), { tipo: "foco", foco: null });
    assert.deepEqual(pedidoDoCerebro("primeiro ganhos"), { tipo: "primeiro", bloco: "ganhos" });
    assert.deepEqual(pedidoDoCerebro("esconder categorias"), { tipo: "esconder", bloco: "categorias" });
    assert.deepEqual(pedidoDoCerebro("avisos nenhum"), { tipo: "avisos", modo: "off" });
    assert.deepEqual(pedidoDoCerebro("tema auto"), { tipo: "tema", tema: "auto" });
    for (const t of ["", "cor rosa", "primeiro", "esconder netflix", "avisos"]) assert.equal(pedidoDoCerebro(t), null, t);
  });
});

describe("aplicar", () => {
  const novo: EstadoDoJeito = { modo: "2h", tema: "auto" };
  const faz = (e: EstadoDoJeito, ...frases: string[]) => frases.reduce((x, f) => aplicarJeito(x, lerMeuJeito(f)!, "2026-12-12T12:00:00Z").novo, e);
  test("as contas nunca somem da tela", () => {
    const r = aplicarJeito(novo, { tipo: "esconder", bloco: "contas" }, "x");
    assert.equal(r.nada, true);
    assert.match(r.texto, /para nenhuma vencer sem você ver/);
  });
  test("o que ela põe primeiro não pode ficar escondido", () => {
    const e = faz(novo, "esconde os ganhos", "quero ver os ganhos primeiro");
    assert.equal(e.jeito?.primeiro, "ganhos");
    assert.ok(!e.jeito?.esconde?.includes("ganhos"));
  });
  test("“volta como era” desfaz só o que foi pedido na conversa: os avisos e a aparência voltam ao que a pessoa tinha", () => {
    const antes: EstadoDoJeito = { modo: "3x", tema: "claro" };
    const e = faz(antes, "desliga os avisos", "deixa o app escuro", "meu foco é gastar menos", "esconde quem me deve");
    assert.deepEqual([e.modo, e.tema, e.jeito?.foco?.tipo], ["off", "escuro", "gastar"]);
    const v = faz(e, "volta como era");
    assert.deepEqual([v.modo, v.tema, v.jeito?.foco, v.jeito?.esconde], ["3x", "claro", undefined, undefined]);
    assert.equal(aplicarJeito(novo, { tipo: "voltar" }, "x").nada, true);
  });
  test("desligar os avisos não promete silêncio nas contas", () => {
    assert.match(aplicarJeito(novo, { tipo: "avisos", modo: "off" }, "x").texto, /Só chamo quando uma conta vencer/);
  });
});

describe("a linha do foco e a frase do resumo da manhã", () => {
  const n = (o: Partial<NumerosDoFoco> = {}): NumerosDoFoco => ({ dividas: null, guardado: { mes: 0, metaMes: 0, total: 0 }, meta: null, diaADia: { gasto: 0, costuma: 0 }, contas: { pagas: 0, total: 0, proxima: null, vencidas: 0 }, ...o });
  const lim = (s: string | null | undefined) => s?.replace(/\u00a0/g, " ");
  test("dívidas: quanto falta e quanto já saiu", () => {
    const l = linhaDoFoco("dividas", n({ dividas: { falta: 1500, comeco: 2000, quantas: 2 } }), money);
    assert.deepEqual([l.valor, l.barra, lim(l.sub), l.rotulo], [1500, 0.25, "você já pagou R$ 500,00", "faltam"]);
    assert.equal(linhaDoFoco("dividas", n({ dividas: { falta: 0, comeco: 900, quantas: 0 } }), money).sub, "tudo quitado");
    assert.equal(fraseDoFoco("dividas", n(), money), null);
  });
  test("juntar: a meta com nome vem antes; sem meta, o guardado do mês", () => {
    assert.equal(lim(fraseDoFoco("juntar", n({ meta: { nome: "Viagem", atual: 600, alvo: 3000 } }), money)), "Viagem: R$ 600,00 de R$ 3.000,00");
    assert.equal(lim(fraseDoFoco("juntar", n({ guardado: { mes: 200, metaMes: 500, total: 900 } }), money)), "R$ 200,00 guardados neste mês, de R$ 500,00");
  });
  test("gastar menos: passou do costume aparece como alerta", () => {
    const l = linhaDoFoco("gastar", n({ diaADia: { gasto: 900, costuma: 800 } }), money);
    assert.equal(l.mal, true);
    assert.equal(lim(l.sub), "passou R$ 100,00 do seu costume");
  });
  test("contas em dia: quantas já foram e a próxima", () => {
    const l = linhaDoFoco("contas", n({ contas: { pagas: 3, total: 6, proxima: { nome: "Internet", quando: "amanhã" }, vencidas: 0 } }), money);
    assert.deepEqual([l.conta, l.sub, l.barra], ["3 de 6", "próxima: Internet, amanhã", 0.5]);
  });
});

describe("na conversa, de ponta a ponta", () => {
  beforeEach(async () => {
    await mutate((d: any) => {
      Object.assign(d, { bills: [], recurring: [], cards: [], incomes: [], months: [], actions: [], conversa: [], metas: [], dividas: [{ id: "dv1", nome: "Loja", saldo: 800, juros: 0, parcela: 100, comeco: 1000, em: HOJE }], sent: [] });
      d.settings = { ...d.settings, comecoEm: `${MES}-01T12:00:00Z` };
      d.lembretes = { ...d.lembretes, modo: "2h" };
      d.theme = "auto";
      delete d.jeito; delete d.esperando; delete d.apelido;
      d.months = [{ key: MES, guardado: null }];
      d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.seq = { ...d.seq, income: 1 };
      d.comecoFeito = "2026-01-01T12:00:00Z";
    });
    await ensureMonth(MES);
  });
  test("guarda o pedido, mostra em “o que você sabe de mim?” e desfaz", async () => {
    assert.match(await manda("meu foco é sair das dívidas"), /seu foco agora é \*sair das dívidas\*/);
    await manda("quero ver os ganhos primeiro");
    await manda("me avisa menos");
    await manda("deixa o app escuro");
    let d = await readDoc();
    assert.deepEqual([d.jeito?.foco?.tipo, d.jeito?.primeiro, d.lembretes.modo, d.theme], ["dividas", "ganhos", "3x", "escuro"]);
    assert.equal(d.bills.length + (d.incomes.length - 1), 0, "nada de gasto nem ganho novo");
    assert.match(await manda("o que você sabe de mim?"), /O app do seu jeito[\s\S]*Primeiro na tela: \*Ganhos\*/);
    assert.match(await manda("desfazer"), /Desfeito/);
    d = await readDoc();
    assert.equal(d.theme, "auto");
    assert.ok(d.jeito?.tema && d.jeito.tema.id === "auto", "os aparelhos voltam sozinhos também");
    await manda("volta como era");
    d = await readDoc();
    assert.deepEqual([d.jeito?.foco, d.jeito?.primeiro, d.lembretes.modo], [undefined, undefined, "2h"]);
  });
  test("“volta como era” volta o app, e nunca apaga o gasto de quem mudou o app", async () => {
    await manda("meu foco é gastar menos");
    await manda("mercado 30");
    assert.match(await manda("volta como era"), /voltou a ser como era/);
    let d = await readDoc();
    assert.equal(d.bills.length, 1);
    assert.equal(d.jeito?.foco, undefined);
    assert.match(await manda("volta como era"), /já está como era/);
    d = await readDoc();
    assert.equal(d.bills.length, 1);
    // sem nada mudado no app, logo depois de anotar, é o desfazer do gasto
    await manda("padaria 12");
    assert.match(await manda("volta como era"), /Desfeito/);
    assert.equal((await readDoc()).bills.length, 1);
  });
  test("os números do foco saem dos dados da pessoa", async () => {
    const d = await readDoc(), { c } = await getComputed();
    assert.deepEqual(numerosDoFoco(d, c, HOJE)?.dividas, { falta: 800, comeco: 1000, quantas: 1 });
  });
  test("o jeito vai na cópia dos dados e volta dela; começar do zero limpa", async () => {
    await manda("meu foco é juntar dinheiro");
    await manda("quero ver os ganhos primeiro");
    await manda("deixa o app escuro");
    const d = await readDoc(), copia = JSON.parse(JSON.stringify(docToBackup(d)));
    assert.deepEqual([copia.jeito.foco.tipo, copia.jeito.primeiro, copia.jeito.tema], ["juntar", "ganhos", undefined]);
    const novo = docFromBackup(copia, { ...d, jeito: undefined });
    assert.deepEqual([novo.jeito?.foco?.tipo, novo.jeito?.primeiro], ["juntar", "ganhos"]);
    assert.throws(() => docFromBackup({ ...copia, jeito: { primeiro: "nada" } }, { ...d }), /backup inválido/);
    await mutate((x) => { ops.recomecar(x, HOJE); });
    const z = (await readDoc()).jeito;
    assert.deepEqual([z?.foco, z?.primeiro, z?.tema?.id], [undefined, undefined, "escuro"]);
  });
});
