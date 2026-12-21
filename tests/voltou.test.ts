// Quanto já voltou para você: só o que a pessoa confirmou, e só quando paga ao menos uma mensalidade.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Computed } from "../src/lib/finance";
import { fraseDasMensalidades, pertoDeRenovar, voltouParaVoce } from "../src/lib/voltou";

const mes = (key: string, compras: string[] = []) => ({ key, comprasCartao: compras.map((conta) => ({ conta, valor: 39.9 })), avulsas: [] });
const c = (...ms: ReturnType<typeof mes>[]) => ({ months: ms }) as unknown as Computed;
const cancelei = { status: "cancelei" as const, em: "2026-09-10T12:00:00.000Z", valor: 39.9 };
const HOJE = "2026-12-12";

test("assinatura cancelada: soma os meses depois do cancelei, e para no mês em que a cobrança veio mesmo assim", () => {
  const limpo = voltouParaVoce(c(mes("2026-10"), mes("2026-11"), mes("2026-12")), { assinaturas: { "a:netflix": cancelei } }, HOJE, 29.9)!;
  assert.equal(limpo.total, 119.7);
  assert.equal(limpo.mensalidades, 4);
  assert.equal(fraseDasMensalidades(limpo, 29.9).replace(/\u00a0/g, " "), "Isso paga 4 mensalidades do plano (R$ 29,90 cada).");
  const cobrou = voltouParaVoce(c(mes("2026-10", ["Netflix"]), mes("2026-11"), mes("2026-12")), { assinaturas: { "a:netflix": cancelei } }, HOJE, 29.9)!;
  assert.equal(cobrou.total, 79.8);
});

test("\"ainda uso\", cancelada neste mês ou valor menor que uma mensalidade: não mostra nada", () => {
  assert.equal(voltouParaVoce(c(), { assinaturas: { "a:netflix": { ...cancelei, status: "uso" } } }, HOJE, 29.9), null);
  assert.equal(voltouParaVoce(c(), { assinaturas: { "a:netflix": { ...cancelei, em: "2026-12-03T12:00:00.000Z" } } }, HOJE, 29.9), null);
  assert.equal(voltouParaVoce(c(), { assinaturas: { "a:x": { ...cancelei, em: "2026-11-03T12:00:00.000Z", valor: 9.9 } } }, HOJE, 29.9), null);
  assert.equal(voltouParaVoce(c(), {}, HOJE, 29.9), null);
});

test("o dinheiro que deviam entra só na parte que voltou", () => {
  const v = voltouParaVoce(c(), { emprestimos: [{ id: 1, pessoa: "Amigo", valor: 100, data: "2026-11-01", devolvido: 60 }, { id: 2, pessoa: "Amiga", valor: 50, data: "2026-11-01", devolvido: 0 }] }, HOJE, 29.9)!;
  assert.equal(v.total, 60);
  assert.equal(v.linhas.length, 1);
});

test("aparece de 7 dias antes de renovar em diante; cortesia e quem não paga nunca veem", () => {
  const u = (status: string, ate?: string) => ({ acesso: { status, ate, desde: "2026-01-01", origem: "site" } }) as Parameters<typeof pertoDeRenovar>[0];
  assert.equal(pertoDeRenovar(u("ativa", "2026-12-19"), HOJE), true);
  assert.equal(pertoDeRenovar(u("ativa", "2026-12-20"), HOJE), false);
  assert.equal(pertoDeRenovar(u("teste", "2026-12-12"), HOJE), true);
  assert.equal(pertoDeRenovar(u("cortesia"), HOJE), false);
  assert.equal(pertoDeRenovar(undefined, HOJE), false);
});
