import { test } from "node:test";
import assert from "node:assert/strict";
import { paraOnde } from "../src/lib/paraOnde";

const nov = { key: "2026-11", cats: { Casa: 1000, Mercado: 800, Transporte: 300, Lazer: 200, "Saúde": 100, Outros: 100 } };
const dezFechado = { key: "2026-12", cats: { Casa: 1000, Mercado: 600, Transporte: 330, Lazer: 200, "Saúde": 50, Outros: 70 } };
const dezAberto = { key: "2026-12", aberto: true, cats: { Casa: 1000, Mercado: 300, Transporte: 350 } };

test("sem nenhum gasto não mostra o bloco", () => {
  assert.equal(paraOnde([]), null);
  assert.equal(paraOnde([{ key: "2026-12", aberto: true, cats: {} }]), null);
});

test("mês fechado: 4 maiores, o resto, e quanto subiu ou baixou do mês anterior", () => {
  const r = paraOnde([nov, { ...dezFechado, key: "2026-12" }, { key: "2027-01", aberto: true, cats: {} }])!;
  const dez = r.visoes.find((v) => v.chave === "2026-12")!;
  assert.deepEqual(dez.linhas.map((l) => l.nome), ["Casa", "Mercado", "Transporte", "Lazer", "O resto"]);
  assert.equal(dez.total, 2250);
  assert.deepEqual(dez.linhas[0].variacao, { tipo: "igual" });
  assert.deepEqual(dez.linhas[1].variacao, { tipo: "baixou", pct: 25 });
  assert.deepEqual(dez.linhas[2].variacao, { tipo: "subiu", pct: 10 });
  assert.equal(dez.linhas[4].variacao, undefined); // "O resto" não se compara
  assert.equal(dez.linhas[4].sub, undefined);
  assert.deepEqual(dez.frase, { tipo: "menos", pct: 10, dif: 250, outro: "novembro" });
  // a média é dos dois meses fechados
  assert.equal(dez.linhas[1].sub?.valor, 700);
  const media = r.visoes.find((v) => v.chave === "media")!;
  assert.equal(media.total, 2375);
  assert.equal(media.frase?.outro, "nov e dez");
  assert.equal(r.inicial, "2026-12"); // janeiro ainda sem gasto: abre no último mês com gasto
});

test("mês de hoje, pela metade: nunca diz que baixou; só avisa quando já passou do anterior", () => {
  const r = paraOnde([nov, dezAberto])!;
  assert.equal(r.inicial, "2026-12");
  const dez = r.visoes.find((v) => v.chave === "2026-12")!;
  assert.deepEqual(dez.linhas.find((l) => l.nome === "Mercado")!.variacao, { tipo: "parcial", pct: 38 });
  assert.deepEqual(dez.linhas.find((l) => l.nome === "Transporte")!.variacao, { tipo: "subiu", pct: 17 });
  assert.equal(dez.frase?.tipo, "ateHoje");
  assert.equal(dez.frase?.totalOutro, 2500);
  // com um mês fechado só não há "Média": a linha mostra o mês anterior
  assert.deepEqual(r.visoes.map((v) => v.chave), ["2026-11", "2026-12"]);
  assert.deepEqual(dez.linhas.find((l) => l.nome === "Mercado")!.sub, { rotulo: "em novembro", valor: 800 });
  assert.ok(r.visoes[0].linhas.every((l) => !l.sub && !l.variacao));
});

test("primeiro mês: sem comparação e sem média", () => {
  const r = paraOnde([dezAberto])!;
  assert.equal(r.visoes.length, 1);
  assert.equal(r.visoes[0].frase, undefined);
  assert.ok(r.visoes[0].linhas.every((l) => !l.variacao && !l.sub));
});

test("mostra só os 3 últimos meses, mas a média conta todos os fechados", () => {
  const m = (key: string, v: number) => ({ key, cats: { Casa: v } });
  const r = paraOnde([m("2026-08", 100), m("2026-09", 200), m("2026-10", 300), m("2026-11", 400), { key: "2026-12", aberto: true, cats: { Casa: 50 } }])!;
  assert.deepEqual(r.visoes.map((v) => v.chave), ["2026-10", "2026-11", "2026-12", "media"]);
  assert.equal(r.visoes[3].total, 250);
  assert.equal(r.visoes[3].frase?.outro, "4 meses, de ago a nov");
});
