import { test } from "node:test";
import assert from "node:assert/strict";
import { categorizar } from "../src/lib/categorias";
import { computeAll } from "../src/lib/finance";
import { money } from "../src/lib/money";
import { diasSemAtualizar, escolherLembrete, janelaDaHora, janelasDoDia } from "../src/lib/lembretes";
import { parseMessage } from "../src/lib/parser";
import { fixture } from "./fixture";

test("Lembretes: diminuem conforme você atualiza e param com 'nada hoje'", () => {
  assert.deepEqual(janelasDoDia("2h", 0, false), [6, 8, 10, 12, 14, 16, 18, 20, 22]);
  // a abertura (8h) e o fechamento (22h) chegam todo dia, mesmo atualizando
  assert.deepEqual(janelasDoDia("2h", 1, false), [8, 12, 18, 22]);
  assert.deepEqual(janelasDoDia("2h", 2, false), [8, 22]);
  assert.deepEqual(janelasDoDia("2h", 3, false), [8, 22]);
  assert.deepEqual(janelasDoDia("2h", 0, true), [8, 22]);
  assert.deepEqual(janelasDoDia("3x", 0, false), [8, 12, 18, 22]);
  assert.deepEqual(janelasDoDia("off", 0, false), []);
  assert.equal(janelaDaHora(0), null, "meia-noite: silêncio");
  assert.equal(janelaDaHora(5), null, "5h: silêncio");
  assert.equal(janelaDaHora(6), 6);
  assert.equal(janelaDaHora(9), 8);
  assert.equal(janelaDaHora(22), 22);
  assert.equal(janelaDaHora(23), 22, "23h ainda avisa");
});

test("Lembretes: conta os dias seguidos sem atualizar", () => {
  const dias = { "2026-11-20": 2, "2026-11-25": 1 };
  assert.equal(diasSemAtualizar(dias, "2026-11-28"), 2); // 26 e 27
  assert.equal(diasSemAtualizar(dias, "2026-11-26"), 0);
  assert.equal(diasSemAtualizar({}, "2026-11-28"), 0);
});

test("Lembretes: no fim do mês cobra o guardado antes de tudo", () => {
  const ds = fixture();
  const c = computeAll(ds, "2026-11-28");
  const l = escolherLembrete(c, { atividade: { dias: {} }, sent: [] }, "2026-11-28", 15);
  assert.equal(l.tipo, "guardar");
  assert.match(l.payload.title, /Faltam 2 dias/);
  // no meio do mês, sem nada lançado hoje, cobra o dia
  const c2 = computeAll(ds, "2026-11-10");
  const l2 = escolherLembrete(c2, { atividade: { dias: { "2026-11-08": 1 } }, sent: [] }, "2026-11-10", 13);
  assert.equal(l2.tipo, "dia");
  assert.match(l2.payload.title, /2º dia sem atualizar/);
});

test("Categorias automáticas e o comando 'nada hoje'", () => {
  assert.equal(categorizar("Mercado"), "Mercado");
  assert.equal(categorizar("almoço no shopping"), "Alimentação");
  assert.equal(categorizar("mercado livre"), "Compras");
  assert.equal(categorizar("Passagem SP"), "Viagem");
  assert.equal(categorizar("Cartão de crédito"), "Fatura do cartão");
  assert.equal(categorizar("Dr. Silva"), "Outros");
  assert.deepEqual(parseMessage("nada hoje", "2026-11-28"), [{ kind: "nada" }]);
  assert.deepEqual(parseMessage("Hoje não gastei nada!", "2026-11-28"), [{ kind: "nada" }]);
  assert.equal(parseMessage("gastei 20 no mercado", "2026-11-28")[0].kind, "gasto");
});

test("Lembretes: conta nova recebe 'vamos começar' a cada janela, e quem não tem WhatsApp não lê WhatsApp", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { datasetOf } = await import("../src/lib/repo");
  const { contaNova } = await import("../src/lib/lembretes");
  const d = emptyDoc();
  const c = computeAll(datasetOf(d), "2026-11-30");
  assert.equal(contaNova(d), true);
  // quem recebe sem valor fixo e só anota ("recebi 800" vira um ganho "Outro") deixa de ser conta nova
  assert.equal(contaNova({ ...d, incomes: [{ id: 1, data: "2026-11-20", descricao: "Serviço", tipo: "Outro", valor: 800 } as any] }), false);
  // um ganho automático sozinho (o VR que o app cria) não conta
  assert.equal(contaNova({ ...d, incomes: [{ id: 1, data: "2026-11-20", descricao: "VR", tipo: "Outro", valor: 700, auto: true } as any] }), true);
  for (const janela of [6, 8, 10, 12, 14, 16, 18, 20, 22]) {
    const l = escolherLembrete(c, d, "2026-11-30", janela, { canal: "app", novo: true });
    assert.equal(l.tipo, "comecar");
    assert.equal(l.payload.url, "/?comecar=1");
    assert.match(l.payload.body, /contas fixas e o salário/);
  }
  // depois de cadastrar, volta a cobrar o dia, sem falar de WhatsApp para quem não tem
  const f = fixture();
  const cf = computeAll(f, "2026-11-12");
  for (const janela of [6, 8, 10, 12, 14, 16, 18, 20, 22]) {
    const l = escolherLembrete(cf, { atividade: { dias: {}, ultima: null } as any, sent: [] }, "2026-11-12", janela, { canal: "app" });
    assert.doesNotMatch(`${l.payload.title} ${l.payload.body}`, /WhatsApp/, `janela ${janela}`);
  }
  const admin = escolherLembrete(cf, { atividade: { dias: {}, ultima: null } as any, sent: [] }, "2026-11-12", 10, { canal: "whatsapp" });
  if (admin.tipo === "dia") assert.match(admin.payload.body, /WhatsApp ou aqui no app/);
});

test("Abertura do dia (8h): quanto dá para gastar hoje; sem os gastos de ontem, dá o número pelo que está anotado e convida", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-12");
  ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3200, status: "Recebido", valorRecebido: null, obs: null });
  ops.addRecurring(d, { conta: "Aluguel", tipo: "Fixa", valor: 900, dia: 10, inicio: "2026-12-01", parcelas: null, parcelaAtual: null } as any);
  const hoje = "2026-12-10";
  const c = computeAll(datasetOf(d), hoje);
  const m = c.overview.atual!;
  const livre = m.restantePrevisto - m.guardadoPrevisto;
  const doc = { atividade: { dias: { "2026-12-09": 2 }, ultima: null }, sent: [] } as any;
  const a = escolherLembrete(c, doc, hoje, 8, { canal: "app", clt: true });
  assert.equal(a.tipo, "abertura");
  assert.equal(a.payload.title, "Abertura do dia");
  assert.match(a.payload.body, new RegExp(`Hoje você pode gastar até ${money(livre / 22).replace(/[.$]/g, "\\$&")}`));
  assert.match(a.payload.body, /até 31\/12/);
  assert.match(a.payload.body, /Para pagar hoje: Aluguel/);

  // ontem sem anotar: o app sabe o número, então diz (pedido de 26/12: antes, cobrava sem dizer)
  const sumiu = escolherLembrete(c, { atividade: { dias: { "2026-12-08": 1 }, ultima: null }, sent: [] } as any, hoje, 8, { canal: "app", clt: true });
  assert.equal(sumiu.tipo, "abertura");
  assert.equal(sumiu.payload.title, "Abertura do dia");
  assert.match(sumiu.payload.body, new RegExp(`^Hoje você pode gastar até ${money(livre / 22).replace(/[.$]/g, "\\$&")}, pelo que está anotado\\.`));
  assert.match(sumiu.payload.body, /Se lembrar de algum gasto de ontem, mande na conversa do app\.$/);

  // sem salário cadastrado: pede o salário
  const vazio = emptyDoc();
  ops.ensureMonth(vazio, "2026-12");
  ops.addRecurring(vazio, { conta: "Internet", tipo: "Fixa", valor: 100, dia: 20, inicio: "2026-12-01", parcelas: null, parcelaAtual: null } as any);
  const cv = computeAll(datasetOf(vazio), hoje);
  const semSalario = escolherLembrete(cv, doc, hoje, 8, { canal: "app", clt: true });
  assert.match(semSalario.payload.body, /falta o salário/);
});

test("Fechamento do dia (22h): gastos de hoje e quanto sobra; sem nada anotado, cobra", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-12");
  ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3200, status: "Recebido", valorRecebido: null, obs: null });
  ops.addRecurring(d, { conta: "Internet", tipo: "Fixa", valor: 100, dia: 11, inicio: "2026-12-01", parcelas: null, parcelaAtual: null } as any);
  const hoje = "2026-12-10";
  const semNada = escolherLembrete(computeAll(datasetOf(d), hoje), { atividade: { dias: { "2026-12-09": 1 }, ultima: null }, sent: [] } as any, hoje, 22, { canal: "app" });
  assert.equal(semNada.tipo, "fechamento");
  assert.match(semNada.payload.body, /Não consigo fechar o seu dia/);

  d.bills.push({ id: 900, month: "2026-12", conta: "Mercado", tipo: "Variável", dia: 10, valor: 80, pago: true, noCartao: false, origem: "app", createdAt: "2026-12-10T15:00:00Z" } as any);
  const c = computeAll(datasetOf(d), hoje);
  const m = c.overview.atual!;
  const livre = m.restantePrevisto - m.guardadoPrevisto;
  const f = escolherLembrete(c, { atividade: { dias: { "2026-12-10": 1 }, ultima: null }, sent: [] } as any, hoje, 22, { canal: "app" });
  assert.equal(f.tipo, "fechamento");
  assert.match(f.payload.body, /^Hoje: R\$\s?80,00 em gastos \(de R\$\s?[\d.,]+ do dia\)\./);
  assert.ok(f.payload.body.includes(`Amanhã você pode gastar até ${money(livre / 21)}: ficam livres ${money(livre)} até 31/12`), f.payload.body);
  assert.match(f.payload.body, /Amanhã vence: Internet/);

  // "nada hoje": o fechamento ainda chega, sem cobrar
  const nada = escolherLembrete(c, { atividade: { dias: { "2026-12-10": 1 }, nadaEm: hoje, ultima: null }, sent: [] } as any, hoje, 22, { canal: "app" });
  assert.equal(nada.tipo, "fechamento");
  assert.doesNotMatch(nada.payload.body, /Não consigo/);
});
