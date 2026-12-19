// A escada de quem chega: as seis bolinhas do Início e os avisos dos dias 1, 2, 4 e 7. Tudo com dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { avisoDoPasso, chegadaAtiva, cobrancaDoDia, diaDaChegada, passosDaChegada, type Chegada } from "../src/lib/comeco";
import { emptyDoc } from "../src/lib/store";

const CRIADA = "2026-12-12T15:00:00.000Z";
const nova = (extra: Partial<Chegada> = {}): Chegada => ({ criadoEm: CRIADA, ...extra });
const doc = () => emptyDoc();
const ok = (eu: Chegada, d = doc()) => passosDaChegada(d, eu).map((p) => (p.ok ? "✓" : "·")).join("");

describe("as seis bolinhas", () => {
  test("na ordem: tela, WhatsApp, extratos, o que se repete, cartão e bancos", () => {
    const ps = passosDaChegada(doc(), nova());
    assert.deepEqual(ps.map((p) => p.chave), ["tela", "whatsapp", "extratos", "repetidos", "cartao", "saldo"]);
    assert.deepEqual(ps.map((p) => p.n), [1, 2, 3, 4, 5, 6]);
    assert.equal(ok(nova()), "······");
  });

  test("a tela e o WhatsApp vêm da conta da pessoa; o resto, dos dados", () => {
    assert.equal(ok(nova({ naTelaEm: "2026-12-12" })), "✓·····");
    assert.equal(ok(nova({ naTelaEm: "2026-12-12", whatsapp: "5511900000009" })), "✓✓····");
    const d = doc();
    d.semCartao = true;
    assert.equal(ok(nova(), d), "····✓·");
  });

  test("aparece para quem chegou há pouco e some quando tudo fica feito ou com 'Já sei usar'", () => {
    const hoje = "2026-12-19";
    assert.equal(chegadaAtiva(doc(), nova(), hoje), true);
    const feito = doc();
    feito.comecoFeito = "2026-12-18";
    assert.equal(chegadaAtiva(feito, nova(), hoje), false);
    // conta antiga (mais de 60 dias), sem começo ativo: não aparece
    const antiga = doc();
    antiga.recurring.push({ id: 1, conta: "Aluguel", valor: 900, dia: 10, inicio: "2026-01-01", parcelas: null, tipo: "Fixa" } as never);
    assert.equal(chegadaAtiva(antiga, nova({ criadoEm: "2026-01-02T12:00:00.000Z" }), hoje), false);
  });
});

describe("os avisos do começo", () => {
  test("o dia conta no fuso de cada dia (o cadastro é o dia 0)", () => {
    assert.equal(diaDaChegada(CRIADA, "2026-12-12"), 0);
    assert.equal(diaDaChegada(CRIADA, "2026-12-13"), 1);
    assert.equal(diaDaChegada(CRIADA, "2026-12-19"), 7);
    // cadastro às 22h de Recife (01h do dia seguinte em UTC): ainda é o dia do cadastro
    assert.equal(diaDaChegada("2026-12-21T01:00:00.000Z", "2026-12-20"), 0);
    assert.equal(diaDaChegada("2026-12-21T01:00:00.000Z", "2026-12-21"), 1);
  });

  test("só nos dias 1 (10h), 2 (18h), 4 (10h) e 7 (18h)", () => {
    const quando: string[] = [];
    for (let dia = 0; dia <= 10; dia++) {
      const hoje = `2026-12-${String(12 + dia).padStart(2, "0")}`;
      for (const janela of [6, 8, 10, 12, 14, 16, 18, 20, 22]) if (cobrancaDoDia(doc(), nova(), hoje, janela)) quando.push(`${dia}@${janela}`);
    }
    assert.deepEqual(quando, ["1@10", "2@18", "4@10", "7@18"]);
    assert.equal(cobrancaDoDia(doc(), nova(), "2026-12-13", null), null, "de madrugada (sem janela) nada");
  });

  test("cobra o primeiro passo que falta, e o toque abre direto nele", () => {
    const recente = (extra: Partial<Chegada> = {}) => nova({ criadoEm: "2026-12-21T15:00:00.000Z", ...extra });
    const c1 = cobrancaDoDia(doc(), recente(), "2026-12-22", 10)!;
    assert.equal(c1.chave, "tela");
    assert.equal(c1.aviso.url, "/bem-vindo");
    const c2 = cobrancaDoDia(doc(), recente({ naTelaEm: "2026-12-21" }), "2026-12-23", 18)!;
    assert.equal(c2.chave, "whatsapp");
    assert.equal(c2.aviso.url, "/bem-vindo?passo=3");
    const c4 = cobrancaDoDia(doc(), recente({ naTelaEm: "2026-12-21", whatsapp: "5511900000009" }), "2026-12-25", 10)!;
    assert.equal(c4.chave, "extratos");
    assert.equal(c4.aviso.url, "/?comecar=passo");
  });

  test("conta de antes da escada (sem como ter marcado o 'Na tela') não recebe o aviso de pôr na tela", () => {
    // criada em 12/12: o aviso do dia 1 pula para o WhatsApp, em vez de pedir de novo o que talvez já esteja feito
    const c1 = cobrancaDoDia(doc(), nova(), "2026-12-13", 10)!;
    assert.equal(c1.chave, "whatsapp");
    // mas a bolinha continua lá no Início (ela se acerta sozinha quando a pessoa abre pelo ícone)
    assert.equal(passosDaChegada(doc(), nova())[0].ok, false);
  });

  test("com tudo feito ou 'Já sei usar', não cobra", () => {
    const d = doc();
    d.comecoFeito = "2026-12-13";
    assert.equal(cobrancaDoDia(d, nova(), "2026-12-13", 10), null);
  });

  test("os textos são curtos e todos levam a um lugar do app", () => {
    for (const chave of ["tela", "whatsapp", "extratos", "repetidos", "cartao", "saldo"] as const) {
      const a = avisoDoPasso(chave);
      assert.ok(a.title.length <= 30, a.title);
      assert.ok(a.body.length <= 110, a.body);
      assert.match(a.url, /^\//);
    }
  });
});

test("diaLocal: horário em UTC vira o dia de São Paulo; texto estranho não quebra", async () => {
  const { diaLocal } = await import("../src/lib/dates");
  assert.equal(diaLocal("2026-12-01T01:30:00.000Z"), "2026-11-30");
  assert.equal(diaLocal("2026-12-01T12:00:00.000Z"), "2026-12-01");
  assert.equal(diaLocal("2026-12-01"), "2026-12-01");
  assert.equal(diaLocal("não é data nenhuma"), "não é data");
});
