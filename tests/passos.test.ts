// Os passos de cada pessoa na Gestão e quem entra em "falta ligar o WhatsApp". Tudo com nomes e números inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../src/lib/dates";
import { faltaLigarZap, fraseDosPassos, passosDaPessoa } from "../src/lib/passos";
import type { Doc, Usuario } from "../src/lib/store";

const HOJE = "2026-12-19";
const pessoa = (extra: Partial<Usuario> = {}): Usuario => ({
  id: "u1", nome: "Nina Nova", login: "nina", senha: { salt: "s", hash: "h" }, criadoEm: "2026-12-17T15:00:00.000Z", ativo: true, versao: 1, ...extra,
});
const teste = (ate = "2027-01-16"): Usuario["acesso"] => ({ status: "teste", ate, desde: "2026-12-17T15:00:00.000Z", origem: "cupom" });
const ativ = (dias: Record<string, number>): Doc["atividade"] => ({ dias, ultima: "2026-12-19T12:00:00.000Z" });
const estados = (u: Usuario, a?: Doc["atividade"]) => passosDaPessoa(u, a, HOJE).lista.map((p) => (p.feito ? "✓" : "·")).join("");

describe("passos da pessoa", () => {
  test("acabou de criar e falta contar como recebe", () => {
    const u = pessoa({ perguntarRenda: true, zapPedido: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, undefined, HOJE);
    assert.equal(estados(u), "✓····");
    assert.equal(p.falta, "renda");
    assert.equal(p.diasDeConta, 2);
    assert.deepEqual(fraseDosPassos(p, u), { texto: "Falta contar como recebe · há 2 dias", tom: "falta" });
  });

  test("contou a renda e falta ligar o WhatsApp", () => {
    const u = pessoa({ rendaEm: "2026-12-17", zapPedido: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, { dias: {} }, HOJE);
    assert.equal(estados(u), "✓✓···");
    assert.equal(p.lista[1].em, "2026-12-17");
    assert.equal(fraseDosPassos(p, u).texto, "Falta ligar o WhatsApp · há 2 dias");
  });

  test("ligou e ainda não anotou nada; no dia em que criou diz 'desde hoje'", () => {
    const u = pessoa({ criadoEm: "2026-12-19T13:00:00.000Z", whatsapp: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, { dias: {} }, HOJE);
    assert.equal(p.falta, "anotou");
    assert.equal(fraseDosPassos(p, u).texto, "Ainda não anotou nada · desde hoje");
  });

  test("no grátis e usando: conta as anotações dos últimos 7 dias e não chama pagar de atraso", () => {
    const u = pessoa({ whatsapp: "5511900000001", acesso: teste() });
    const a = ativ({ "2026-12-11": 9, "2026-12-13": 2, "2026-12-18": 3, "2026-12-19": 1 });
    const p = passosDaPessoa(u, a, HOJE);
    assert.equal(estados(u, a), "✓✓✓✓·");
    assert.equal(p.semana, 6);
    assert.equal(p.lista[3].em, "2026-12-11");
    assert.deepEqual(fraseDosPassos(p, u), { texto: "Usando: anotou 6 vezes nesta semana · grátis até 16/01", tom: "bom" });
  });

  test("no grátis sem anotar nesta semana fica calmo", () => {
    const u = pessoa({ whatsapp: "5511900000001", acesso: teste() });
    const p = passosDaPessoa(u, ativ({ "2026-12-01": 2 }), HOJE);
    assert.deepEqual(fraseDosPassos(p, u), { texto: "grátis até 16/01", tom: "calmo" });
  });

  test("tudo feito: pagando ou sem custo", () => {
    const paga = pessoa({ whatsapp: "5511900000001", acesso: { status: "ativa", ate: "2027-01-10", desde: "2026-11-01T12:00:00.000Z", origem: "site", pagoEm: "2026-12-10" } });
    const p = passosDaPessoa(paga, ativ({ "2026-12-19": 1 }), HOJE);
    assert.equal(p.falta, undefined);
    assert.equal(p.lista[4].nome, "Pagou");
    assert.equal(p.lista[4].em, "2026-12-10");
    assert.deepEqual(fraseDosPassos(p, paga), { texto: "Usando: anotou 1 vez nesta semana", tom: "bom" });
    const casa = pessoa({ whatsapp: "5511900000001" });
    const q = passosDaPessoa(casa, ativ({ "2026-11-01": 3 }), HOJE);
    assert.equal(q.lista[4].nome, "Sem custo");
    assert.equal(fraseDosPassos(q, casa).texto, "Tudo feito · nada anotado nesta semana");
  });

  test("com 60 dias guardados não dá para saber o primeiro dia em que anotou", () => {
    const dias: Record<string, number> = {};
    for (let i = 0; i < 60; i++) dias[addDays(HOJE, -i)] = 1;
    const p = passosDaPessoa(pessoa(), { dias }, HOJE);
    assert.equal(p.lista[3].feito, true);
    assert.equal(p.lista[3].em, undefined);
  });

  test("com o acesso fechado, o que espera é pagar ou liberar (não os outros passos)", () => {
    const semPagar = pessoa({ perguntarRenda: true, acesso: { status: "pagar", desde: "2026-12-17T15:00:00.000Z", origem: "site" } });
    const p = passosDaPessoa(semPagar, undefined, HOJE);
    assert.equal(p.bloqueado, true);
    assert.equal(p.falta, "pagou");
    assert.equal(fraseDosPassos(p, semPagar).texto, "Falta pagar · há 2 dias");
    const pagouSite = pessoa({ acesso: { status: "pagar", desde: "2026-12-17T15:00:00.000Z", origem: "site", pagou: { em: "2026-12-18T10:00:00.000Z", meses: 1 } } });
    const q = passosDaPessoa(pagouSite, undefined, HOJE);
    assert.equal(q.falta, undefined);
    assert.equal(q.lista[4].em, "2026-12-18");
    assert.equal(fraseDosPassos(q, pagouSite).texto, "Pagou, falta você conferir");
    const espera = pessoa({ acesso: { status: "aguardando", desde: "2026-12-17T15:00:00.000Z", origem: "site" } });
    assert.equal(fraseDosPassos(passosDaPessoa(espera, undefined, HOJE), espera).texto, "Esperando você liberar");
    const acabou = pessoa({ whatsapp: "5511900000001", acesso: teste("2026-12-15") });
    assert.equal(fraseDosPassos(passosDaPessoa(acabou, undefined, HOJE), acabou).texto, "O grátis acabou em 15/12");
  });
});

describe("falta ligar o WhatsApp", () => {
  const base = { zapPedido: "5511900000001", acesso: teste() };
  test("entrou há mais de 1 dia, liberada e sem WhatsApp: entra", () => {
    assert.equal(faltaLigarZap(pessoa(base), HOJE), true);
  });
  test("entrou ontem ou hoje: ainda não", () => {
    assert.equal(faltaLigarZap(pessoa({ ...base, criadoEm: "2026-12-18T23:30:00.000Z" }), HOJE), false);
    assert.equal(faltaLigarZap(pessoa({ ...base, criadoEm: "2026-12-19T10:00:00.000Z" }), HOJE), false);
  });
  test("o dia de entrada é o do fuso do app (madrugada em UTC ainda é o dia anterior)", () => {
    // 18/12 às 01h em UTC = 17/12 às 22h no fuso do app: já faz 2 dias
    assert.equal(faltaLigarZap(pessoa({ ...base, criadoEm: "2026-12-18T01:00:00.000Z" }), HOJE), true);
  });
  test("ligou, desativada, sem número ou sem acesso: não entra", () => {
    assert.equal(faltaLigarZap(pessoa({ ...base, whatsapp: "5511900000001" }), HOJE), false);
    assert.equal(faltaLigarZap(pessoa({ ...base, ativo: false }), HOJE), false);
    assert.equal(faltaLigarZap(pessoa({ acesso: teste() }), HOJE), false);
    assert.equal(faltaLigarZap(pessoa({ ...base, acesso: { status: "pagar", desde: "2026-12-17T15:00:00.000Z", origem: "site" } }), HOJE), false);
  });
  test("depois do Lembrar some por 3 dias e volta no 4º", () => {
    assert.equal(faltaLigarZap(pessoa({ ...base, lembradoZapEm: "2026-12-19" }), HOJE), false);
    assert.equal(faltaLigarZap(pessoa({ ...base, lembradoZapEm: "2026-12-17" }), HOJE), false);
    assert.equal(faltaLigarZap(pessoa({ ...base, lembradoZapEm: "2026-12-16" }), HOJE), true);
  });
});
