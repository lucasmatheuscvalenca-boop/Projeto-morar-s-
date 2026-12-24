// As travas de 24/12: freio de pedidos, senha fácil, senha do agendamento e a planilha sem fórmula escondida.
import { test } from "node:test";
import assert from "node:assert/strict";
import { passouDoFreio } from "../src/lib/freio";
import { senhaFraca } from "../src/lib/senhaFraca";
import { ehOAgendamento } from "../src/lib/agendamento";

test("Freio: conta por endereço, solta depois de um minuto e não cresce sem fim", () => {
  const t = 1_000_000;
  for (let i = 0; i < 5; i++) assert.equal(passouDoFreio("a", 5, 60_000, t + i), false);
  assert.equal(passouDoFreio("a", 5, 60_000, t + 10), true);
  assert.equal(passouDoFreio("b", 5, 60_000, t + 10), false, "outro endereço não paga pelo primeiro");
  assert.equal(passouDoFreio("a", 5, 60_000, t + 60_001), false, "um minuto depois, volta");
  for (let i = 0; i < 12_000; i++) passouDoFreio(`x${i}`, 5, 60_000, t + 60_002);
  assert.equal(passouDoFreio("x11999", 1, 60_000, t + 60_003), true, "os recentes continuam contando");
});

test("Senha fácil: as mais usadas, sequências, o próprio número e o próprio nome não passam", () => {
  for (const s of ["12345678", "87654321", "aaaaaaaa", "Senha123", "abcdefgh", "Flamengo", "1Q2W3E4R", "23456789"]) assert.equal(senhaFraca(s), true, s);
  assert.equal(senhaFraca("81999990000", "Ana", "5581999990000"), true);
  assert.equal(senhaFraca("99999-0000", "Ana", "5581999990000"), true);
  assert.equal(senhaFraca("anasilva", "Ana Silva"), true);
  assert.equal(senhaFraca("Joaquina123", "Joaquina Teste"), true);
  for (const s of ["senha-teste-123", "cavalo azul 42", "Tq8!mare", "minhacasa77verde", "ana gosta de cafe"]) assert.equal(senhaFraca(s, "Ana Silva", "5581999990000"), false, s);
});

test("Agendamento: só com a senha certa, e nunca sem senha configurada", () => {
  const antes = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "senha-do-agendamento";
  assert.equal(ehOAgendamento("Bearer senha-do-agendamento"), true);
  for (const x of [null, "", "Bearer ", "Bearer senha-do-agendament", "Bearer senha-do-agendamentO", "senha-do-agendamento"]) assert.equal(ehOAgendamento(x), false, String(x));
  delete process.env.CRON_SECRET;
  for (const x of [null, "", "Bearer ", "Bearer undefined"]) assert.equal(ehOAgendamento(x), false, `sem senha: ${x}`);
  if (antes) process.env.CRON_SECRET = antes;
});
