import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { perguntaAntes } from "../src/lib/conferir";
import { dicaDaVez, pedidoSobreDicas } from "../src/lib/dicas";
import { comBotoes } from "../src/lib/zapUi";
import type { Intent } from "../src/lib/parser";

const HOJE = "2026-12-16";

describe("confere antes de anotar", () => {
  test("fatura sem mês: pergunta se ainda vai pagar ou já pagou, com as duas frases prontas", () => {
    const p = perguntaAntes("fatura 1800", HOJE)!;
    assert.match(p, /ainda vai pagar/);
    assert.match(p, /responda \*próxima fatura 1800\* \(Ainda vou pagar\) ou \*paguei a fatura 1800\* \(Já paguei\)\./);
    assert.match(perguntaAntes("A fatura do Nubank deu 1.500,50", HOJE)!, /\*próxima fatura do nubank 1\.500,50\*/);
  });

  test("quem já disse o mês ou que pagou não é perguntado", () => {
    for (const f of ["fatura de janeiro 1800", "a fatura do mês que vem vai ser 1.800", "próxima fatura 1800", "paguei a fatura 1800", "paguei 300 da fatura", "fatura do nubank de janeiro 900"]) assert.equal(perguntaAntes(f, HOJE), null, f);
  });

  test("gasto com um dia que ainda não chegou: pergunta se foi no mês passado ou vai ser neste", () => {
    const p = perguntaAntes("Farmácia 180 dia 20", HOJE)!;
    assert.match(p, /já aconteceu\* \(em 20\/11\)/);
    assert.match(p, /responda \*Farmácia 180 dia 20\/11\* \(Foi dia 20\/11\) ou \*dia 20\/12 vou gastar 180 em Farmácia\* \(Vai ser dia 20\/12\)\./);
    // janeiro: o mês passado é dezembro
    assert.match(perguntaAntes("mercado 80 dia 28", "2027-01-05")!, /28\/12.*28\/01/s);
  });

  test("dia que já passou, cadastro e lembrete seguem o caminho de sempre", () => {
    for (const f of ["uber 30 dia 2", "mercado 180 dia 16", "aluguel 1200 todo dia 20", "salário 4200 dia 20", "celular 10x de 300 dia 20", "luz 160 vence dia 25", "sexta vou gastar 200 no aniversário", "mercado 180 dia 20/11", "uber 23", "me lembra de pagar o IPVA 1340 dia 20", "linha um 10 dia 20\nlinha dois 20 dia 21"]) assert.equal(perguntaAntes(f, HOJE), null, f);
  });

  test("no WhatsApp as duas respostas viram botões e saem do texto", () => {
    const b = comBotoes(perguntaAntes("fatura 1800", HOJE)!)!;
    assert.deepEqual(b.botoes, [{ id: "cmd:próxima fatura 1800", titulo: "Ainda vou pagar" }, { id: "cmd:paguei a fatura 1800", titulo: "Já paguei" }]);
    assert.doesNotMatch(b.texto, /Para confirmar/);
    for (const x of comBotoes(perguntaAntes("mercado 180 dia 20", HOJE)!)!.botoes) assert.ok(x.titulo.length <= 20, x.titulo);
  });
});

describe("dica na hora", () => {
  const gasto = (extra: object = {}) => ({ kind: "gasto", valor: 30, descricao: "uber", data: HOJE, noCartao: false, ...extra }) as Intent;
  const m = (intents: Intent[], texto = "uber 30") => ({ intents, texto, anexo: false, audio: false });

  test("uma por dia, cada uma uma vez, e a primeira ensina a desligar", () => {
    const a = dicaDaVez(undefined, m([gasto()]), HOJE)!;
    assert.match(a.linha, /^_Dica: /);
    assert.match(a.linha, /sem dicas/);
    assert.equal(dicaDaVez(a.estado, m([gasto()]), HOJE), null);
    const b = dicaDaVez(a.estado, m([gasto()]), "2026-12-17")!;
    assert.doesNotMatch(b.linha, /sem dicas/);
    assert.notEqual(b.estado.vistas[1], a.estado.vistas[0]);
  });

  test("a dica acompanha o que a pessoa fez", () => {
    assert.match(dicaDaVez(undefined, m([gasto({ noCartao: true, descricao: "tênis" })]), HOJE)!.linha, /parcelada/);
    assert.match(dicaDaVez(undefined, m([gasto({ descricao: "Aluguel" })]), HOJE)!.linha, /todo dia 5/);
    assert.match(dicaDaVez(undefined, m([{ kind: "pagar", descricao: "luz", valor: null, data: HOJE }]), HOJE)!.linha, /foto do comprovante/);
  });

  test("desligadas, sem nada anotado ou com todas vistas: nenhuma", () => {
    assert.equal(dicaDaVez({ vistas: [], desligadas: true }, m([gasto()]), HOJE), null);
    assert.equal(dicaDaVez(undefined, m([]), HOJE), null);
    let e = undefined as Parameters<typeof dicaDaVez>[0];
    for (let i = 1; i < 30; i++) e = dicaDaVez(e, m([gasto({ noCartao: i % 2 === 0, descricao: i % 3 ? "uber" : "aluguel" })]), `2027-01-${String(i).padStart(2, "0")}`)?.estado ?? e;
    assert.equal(dicaDaVez(e, m([gasto()]), "2027-02-01"), null);
  });

  test("sem dicas e quero dicas", () => {
    assert.equal(pedidoSobreDicas("Sem dicas."), "desligar");
    assert.equal(pedidoSobreDicas("para com as dicas"), "desligar");
    assert.equal(pedidoSobreDicas("quero dicas"), "ligar");
    assert.equal(pedidoSobreDicas("dicas de economia 30"), null);
  });
});
