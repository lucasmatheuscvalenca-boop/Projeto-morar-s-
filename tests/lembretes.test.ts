import { test } from "node:test";
import assert from "node:assert/strict";
import { categorizar } from "../src/lib/categorias";
import { computeAll } from "../src/lib/finance";
import { diasSemAtualizar, escolherLembrete, janelaDaHora, janelasDoDia } from "../src/lib/lembretes";
import { parseMessage } from "../src/lib/parser";
import { fixture } from "./fixture";

test("Lembretes: diminuem conforme você atualiza e param com 'nada hoje'", () => {
  assert.deepEqual(janelasDoDia("2h", 0, false), [6, 8, 10, 12, 14, 16, 18, 20, 22]);
  assert.deepEqual(janelasDoDia("2h", 1, false), [12, 18, 22]);
  assert.deepEqual(janelasDoDia("2h", 2, false), [22]);
  assert.deepEqual(janelasDoDia("2h", 3, false), []);
  assert.deepEqual(janelasDoDia("2h", 0, true), []);
  assert.deepEqual(janelasDoDia("3x", 0, false), [12, 18, 22]);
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
