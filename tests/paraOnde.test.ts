import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAll, DEFAULT_SETTINGS, type Dataset } from "../src/lib/finance";
import { mediaPorMes, mesParaOnde, paraOnde } from "../src/lib/paraOnde";

const nov = { key: "2026-11", cats: { Casa: 1000, Mercado: 800, Transporte: 300, Lazer: 200, "Saúde": 100, Outros: 100 } };
const dezFechado = { key: "2026-12", cats: { Casa: 1000, Mercado: 600, Transporte: 330, Lazer: 200, "Saúde": 50, Outros: 70 } };
// dezembro no dia 10: o aluguel (Casa) vale o mês inteiro; mercado e transporte são do dia a dia
const dezAberto = { key: "2026-12", aberto: true, cobre: 10 / 31, doDia: { Mercado: 300, Transporte: 350 }, cats: { Casa: 1000, Mercado: 300, Transporte: 350 } };

test("sem nenhum gasto não mostra o bloco", () => {
  assert.equal(paraOnde([]), null);
  assert.equal(paraOnde([{ key: "2026-12", aberto: true, cats: {} }]), null);
});

test("mês fechado: 4 maiores, o resto, e quanto subiu ou baixou do mês anterior", () => {
  const r = paraOnde([nov, dezFechado])!;
  const dez = r.visoes.find((v) => v.chave === "2026-12")!;
  assert.deepEqual(dez.linhas.map((l) => l.nome), ["Casa", "Mercado", "Transporte", "Lazer", "O resto"]);
  assert.equal(dez.total, 2250);
  assert.deepEqual(dez.linhas[0].variacao, { tipo: "igual" });
  assert.deepEqual(dez.linhas[1].variacao, { tipo: "baixou", pct: 25 });
  assert.deepEqual(dez.linhas[2].variacao, { tipo: "subiu", pct: 10 });
  assert.equal(dez.linhas[4].variacao, undefined); // "O resto" não se compara
  assert.equal(dez.linhas[4].sub, undefined);
  assert.deepEqual(dez.frase, { tipo: "menos", pct: 10, dif: 250, outro: "novembro" });
  // com 2 meses, embaixo de cada categoria fica o mês anterior (a média ainda é quase o próprio mês)
  assert.deepEqual(dez.linhas[1].sub, { rotulo: "em novembro", valor: 800 });
  const media = r.visoes.find((v) => v.chave === "media")!;
  assert.equal(media.total, 2375);
  assert.equal(media.frase?.outro, "de novembro a dezembro");
  assert.equal(r.inicial, "media", "abre na média");
  assert.deepEqual(r.visoes.map((v) => v.chave), ["media", "2026-11", "2026-12"], "a Média vem primeiro");
});

test("mês de hoje, pela metade: nunca diz que baixou; só avisa quando já passou do anterior", () => {
  const r = paraOnde([nov, dezAberto])!;
  const dez = r.visoes.find((v) => v.chave === "2026-12")!;
  assert.deepEqual(dez.linhas.find((l) => l.nome === "Mercado")!.variacao, { tipo: "parcial", pct: 38 });
  assert.deepEqual(dez.linhas.find((l) => l.nome === "Transporte")!.variacao, { tipo: "subiu", pct: 17 });
  assert.equal(dez.frase?.tipo, "ateHoje");
  assert.equal(dez.frase?.totalOutro, 2500);
  assert.deepEqual(dez.linhas.find((l) => l.nome === "Mercado")!.sub, { rotulo: "em novembro", valor: 800 });
  assert.ok(r.visoes.find((v) => v.chave === "2026-11")!.linhas.every((l) => !l.sub && !l.variacao));
});

test("com 1 mês fechado e o de hoje começando, já tem média, e ela acompanha os dias", () => {
  const r = paraOnde([nov, dezAberto])!;
  assert.equal(r.inicial, "media");
  const media = r.visoes[0];
  const valor = (n: string) => media.linhas.find((l) => l.nome === n)!.valor;
  // o aluguel não infla: conta o mês inteiro nos dois meses
  assert.equal(valor("Casa"), 1000);
  // mercado: 800 em novembro e 300 em 10 dias de dezembro (peso 10/31 do mês)
  assert.equal(valor("Mercado"), 832);
  assert.equal(valor("Transporte"), 491);
  assert.equal(media.frase?.outro, "de novembro até hoje");
  assert.deepEqual(media.linhas.find((l) => l.nome === "Mercado")!.sub, { rotulo: "dezembro até hoje", valor: 300 });
  // no dia 1, sem nada anotado ainda, a média é praticamente novembro
  const dia1 = paraOnde([nov, { key: "2026-12", aberto: true, cobre: 1 / 31, cats: {} }])!;
  assert.equal(dia1.inicial, "media");
  assert.equal(dia1.visoes[0].linhas.find((l) => l.nome === "Casa")!.valor, 969);
});

test("primeiro mês: sem comparação e sem média (seria o próprio mês)", () => {
  const r = paraOnde([dezAberto])!;
  assert.equal(r.visoes.length, 1);
  assert.equal(r.inicial, "2026-12");
  assert.equal(r.visoes[0].frase, undefined);
  assert.ok(r.visoes[0].linhas.every((l) => !l.variacao && !l.sub));
});

test("todos os meses ficam nas visões (o cartão mostra os 3 últimos e põe o resto em Anteriores); a média vê até 12", () => {
  const m = (key: string, v: number) => ({ key, cats: { Casa: v } });
  const r = paraOnde([m("2026-08", 100), m("2026-09", 200), m("2026-10", 300), m("2026-11", 400), { key: "2026-12", aberto: true, cobre: 0.5, doDia: { Casa: 50 }, cats: { Casa: 50 } }])!;
  assert.deepEqual(r.visoes.map((v) => v.chave), ["media", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  assert.equal(r.visoes[0].total, 233); // (100 + 200 + 300 + 400 + 50) / 4,5 meses
  assert.equal(r.visoes[0].frase?.outro, "de agosto até hoje");
  assert.equal(r.visoes[1].nomeCompleto, "agosto de 2026");
  // com 3 meses ou mais, cada mês mostra a média embaixo
  assert.equal(r.visoes.find((v) => v.chave === "2026-11")!.linhas[0].sub?.rotulo, "média");
  const ano = Array.from({ length: 14 }, (_, i) => m(`${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, 100));
  const r2 = paraOnde(ano)!;
  assert.equal(r2.visoes[0].frase?.outro, "de março de 2025 a fevereiro", "a média olha o último ano");
});

test("um mês do app: o que vale o mês inteiro, o dia a dia, o agendado e o primeiro mês de quem chegou no meio", () => {
  const item = (nome: string, valor: number, fixa: boolean, dia: number | null) => ({ nome, valor, cartao: false, fixa, dia });
  const novApp = { key: "2026-11", porCategoria: [
    { categoria: "Casa", total: 1500, itens: [item("Aluguel", 1500, true, null)] },
    { categoria: "Mercado", total: 300, itens: [item("Mercado", 120, false, 20), item("Feira", 180, false, 27)] },
  ] };
  const dezApp = { key: "2026-12", porCategoria: [
    { categoria: "Casa", total: 1500, itens: [item("Aluguel", 1500, true, null)] },
    { categoria: "Mercado", total: 100, itens: [item("Mercado", 100, false, 5)] },
    { categoria: "Lazer", total: 200, itens: [item("Show", 200, false, 25)] },
  ] };
  // chegou no dia 20 de novembro: novembro conta 11 dos 30 dias
  const n = mesParaOnde(novApp, "2026-12-10", true);
  assert.deepEqual(n, { key: "2026-11", cats: { Casa: 1500, Mercado: 300 }, doDia: { Mercado: 300 }, cobre: 11 / 30 });
  // dezembro no dia 10: o show do dia 25 está agendado (vale o mês); o mercado do dia 5 é dia a dia
  const d = mesParaOnde(dezApp, "2026-12-10");
  assert.deepEqual(d, { key: "2026-12", cats: { Casa: 1500, Mercado: 100, Lazer: 200 }, doDia: { Mercado: 100 }, cobre: 10 / 31, aberto: true });
  const media = mediaPorMes([n, d]);
  assert.equal(Math.round(media.Casa), 1500, "a conta fixa nunca infla");
  assert.equal(Math.round(media.Mercado), 580, "400 em 21 dias anotados ≈ 580 por mês");
  // mês fechado e que não é o primeiro: o mês inteiro, sem peso
  assert.deepEqual(mesParaOnde(novApp, "2026-12-10"), { key: "2026-11", cats: { Casa: 1500, Mercado: 300 }, doDia: { Mercado: 300 } });
});

test("aluguel anotado como gasto pago todo mês (sem estar nas contas fixas): a média fica no valor do aluguel", () => {
  // dados inventados: "paguei o aluguel 1500" todo dia 5 e o mercado da semana, de outubro a dezembro
  let id = 0;
  const gasto = (month: string, dia: number, conta: string, valor: number, categoria?: string) => ({
    id: ++id, month, conta, tipo: "Variável" as const, dia, valor, pago: true, noCartao: false, origem: "app", createdAt: `${month}-0${Math.min(dia, 9)}T12:00:00.000Z`, ...(categoria ? { categoria } : {}),
  });
  const bills = ["2026-10", "2026-11", "2026-12"].flatMap((m) => [gasto(m, 5, "Aluguel", 1500, "Casa"), gasto(m, 5, "Mercado", 80, "Mercado"), gasto(m, 12, "Mercado", 60, "Mercado")]);
  const ds = {
    months: ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null })), incomes: [], recurring: [], recurringPaid: [], holidays: [], bills,
    settings: { ...DEFAULT_SETTINGS, comecoEm: "2026-10-01" },
  } as unknown as Dataset;
  for (const hoje of ["2026-12-05", "2026-12-31"]) {
    const c = computeAll(ds, hoje);
    const meses = c.months.filter((m) => m.key <= hoje.slice(0, 7));
    const media = mediaPorMes(meses.map((m, i) => mesParaOnde(m, hoje, i === 0)));
    assert.equal(Math.round(media.Casa), 1500, `em ${hoje} o aluguel não vira "aluguel de 6 vezes"`);
  }
  // o mercado, que aparece mais de uma vez no mês, continua do dia a dia
  const dez = computeAll(ds, "2026-12-31").months.find((m) => m.key === "2026-12")!;
  assert.ok(dez.porCategoria.find((g) => g.categoria === "Mercado")!.itens.every((i) => !i.fixa));
  assert.ok(dez.porCategoria.find((g) => g.categoria === "Casa")!.itens.every((i) => i.fixa));
});
