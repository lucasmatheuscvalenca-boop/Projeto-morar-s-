// As contas pequenas das animações: ler o número da tela, escrever de volta e para que lado a tela anda.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { chaveDia, direcaoTroca, formatar, lerValor, mesDaRota, passoDaTroca, podeContar, rumo, saida, trocarValor } from "../src/lib/movimento";
import { money } from "../src/lib/money";

describe("ler e escrever o número", () => {
  test("lê o que o app escreve", () => {
    assert.equal(lerValor(money(1234.56)), 1234.56);
    assert.equal(lerValor(money(-557.4)), -557.4);
    assert.equal(lerValor(money(0)), 0);
    assert.equal(lerValor(money(1000000)), 1000000);
    assert.equal(lerValor("R$ 87,30 por dia até o fim"), 87.3);
    assert.equal(lerValor("−R$ 12,00"), -12);
    assert.equal(lerValor("1.234"), 1234);
    assert.equal(lerValor("Tudo acertado"), null);
    assert.equal(lerValor(""), null);
  });
  test("escreve do mesmo jeito que o app", () => {
    for (const v of [0, 7, 12.5, 999.99, 1234.56, 98765.4, 1000000]) {
      const t = money(v);
      assert.equal(trocarValor(t, v), t);
      assert.equal(formatar(v), t.replace(/^R\$\s/, ""));
    }
    assert.equal(trocarValor(money(-80), 75.5), "-R$ 75,50");
    assert.equal(trocarValor("R$ 10,00 por dia", 2500), "R$ 2.500,00 por dia");
  });
});

describe("quando o número conta e de que cor", () => {
  test("conta sem trocar de sinal no meio", () => {
    assert.equal(podeContar(100, 80), true);
    assert.equal(podeContar(-100, -80), true);
    assert.equal(podeContar(0, 500), true);
    assert.equal(podeContar(50, -30), false);
    assert.equal(podeContar(50, 50), false);
    assert.equal(podeContar(null, 50), false);
  });
  test("gasto desce (vermelho), ganho sobe (verde)", () => {
    assert.equal(rumo(1000, 950), "desce");
    assert.equal(rumo(950, 1000), "sobe");
    assert.equal(rumo(10, 10), null);
  });
  test("a curva começa e termina no lugar", () => {
    assert.equal(saida(0), 0);
    assert.equal(saida(1), 1);
    assert.equal(saida(2), 1);
    assert.ok(saida(0.5) > 0.5);
  });
});

describe("para que lado a tela anda", () => {
  const hoje = new Date(2026, 11, 12);
  const menu = ["/", "/agenda", "/plano", "/resumo"];
  const ordem = (p: string) => menu.indexOf(p);
  test("o mês de cada rota", () => {
    assert.equal(mesDaRota("/", hoje), 2026 * 12 + 12);
    assert.equal(mesDaRota("/mes/2026-11", hoje), 2026 * 12 + 11);
    assert.equal(mesDaRota("/mes/2027-01", hoje), 2027 * 12 + 1);
    assert.equal(mesDaRota("/agenda", hoje), null);
  });
  test("virada de ano: dezembro para janeiro anda para a frente", () => {
    assert.deepEqual(direcaoTroca("/", "/mes/2027-01", ordem, hoje), { tipo: "mes", dir: 1 });
    assert.deepEqual(direcaoTroca("/mes/2027-01", "/", ordem, hoje), { tipo: "mes", dir: -1 });
    assert.deepEqual(direcaoTroca("/", "/mes/2026-11", ordem, hoje), { tipo: "mes", dir: -1 });
  });
  test("abas, entrar e voltar", () => {
    assert.deepEqual(direcaoTroca("/", "/plano", ordem, hoje), { tipo: "aba", dir: 1 });
    assert.deepEqual(direcaoTroca("/resumo", "/agenda", ordem, hoje), { tipo: "aba", dir: -1 });
    assert.deepEqual(direcaoTroca("/plano", "/contas", ordem, hoje), { tipo: "entra", dir: 1 });
    assert.deepEqual(direcaoTroca("/contas", "/plano", ordem, hoje), { tipo: "volta", dir: -1 });
    assert.deepEqual(direcaoTroca("/contas", "/ajustes", ordem, hoje), { tipo: "entra", dir: 1 });
  });
  test("celular anda mais (C); computador e mês andam menos (B)", () => {
    assert.deepEqual(passoDaTroca({ tipo: "aba", dir: 1 }, false), { dx: 34, ms: 340, cascata: true });
    assert.deepEqual(passoDaTroca({ tipo: "aba", dir: -1 }, true), { dx: -26, ms: 280, cascata: false });
    assert.deepEqual(passoDaTroca({ tipo: "mes", dir: 1 }, false), { dx: 26, ms: 280, cascata: false });
    assert.deepEqual(passoDaTroca({ tipo: "volta", dir: -1 }, false), { dx: -61, ms: 340, cascata: true });
  });
  test("a chave do dia muda à meia-noite", () => {
    assert.equal(chaveDia(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
    assert.equal(chaveDia(new Date(2027, 0, 1, 0, 0)), "2027-1-1");
  });
});
