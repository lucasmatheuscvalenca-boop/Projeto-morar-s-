// O saldo bateu, ela corrigiu um gasto antigo, e no dia seguinte caiu um ganho que aquele saldo ainda esperava (#350). O ganho entra no saldo: a
// correção não prova que o dinheiro dele já estava no banco. Pessoa e valores inventados; contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

const DEZ = "2026-12", form = (o: Record<string, unknown>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, String(v)); return f; };
const tela = async (acao: string, o: Record<string, unknown>) => { await ((await import("../src/app/actions")) as unknown as Record<string, (f: FormData) => Promise<unknown>>)[acao](form(o)); };
const saldo = async (f: Pessoa) => (await f.foto()).saldo;
/** mercado de 212 (id 42) no dia 10; a pensão de 400, do dia 15, ainda não caiu. O saldo é dito no dia 16, e bate. */
const comPensao = (fn: (f: Pessoa, tinha: number) => Promise<void>) => pessoa(base({ mercado: 212, semComissao: true, mexe: (d: Doc) => { d.incomes.push(ganho(30, DEZ, "Pensão", 400, 15, "Pendente", { tipo: "Outro" })); } }), "2026-12-16", async (f) => {
  const tinha = (await saldo(f))!; assert.match(await f.diz(`saldo ${tinha}`), /^Bateu/); await fn(f, tinha);
});
const mercado = (valor: number) => tela("saveBillAction", { id: 42, conta: "Mercado", dia: 10, tipo: "Variável", pago: "on", valor });

describe("o ganho que cai depois do saldo, com um gasto antigo corrigido no meio", () => {
  it("pela conversa: soma no saldo, e a resposta não diz que o dinheiro já estava nele", () => comPensao(async (f, tinha) => {
    await mercado(432); assert.equal(await saldo(f), tinha); // + 220: mais da metade da pensão
    await f.dia("2026-12-17"); const r = await f.diz("a pensão caiu");
    assert.equal(await saldo(f), tinha + 400, r); assert.doesNotMatch(r, /Não somei/, r);
    // (a pensão está certa. O que fica sem explicação são os 220 a mais do mercado: o saldo tinha batido com 212. Igual a quem corrige antes de dizer o saldo)
    assert.match(await f.diz(`saldo ${tinha + 400}`), /igual ao que eu mostrava.*Diferença: \*?R\$\s220,00/);
  }));
  it("corrigir antes ou depois de dizer o saldo dá na mesma diferença", () => pessoa(base({ mercado: 212, semComissao: true }), "2026-12-16", async (f) => {
    const tinha = (await saldo(f))!; await mercado(432); assert.match(await f.diz(`saldo ${tinha}`), /Diferença: \*?R\$\s220,00/);
  }));
  it("pela tela também", () => comPensao(async (f, tinha) => {
    await mercado(432); await f.dia("2026-12-17"); await tela("receiveIncomeAction", { id: 30 }); assert.equal(await saldo(f), tinha + 400);
  }));
  it("o salário de dezembro que ela desmarcou não segura o de janeiro", () => comPensao(async (f, tinha) => {
    const d = await f.ler(), i = d.incomes.find((x) => x.month === DEZ && x.descricao === "Salário")!;
    await tela("saveIncomeAction", { id: i.id, month: DEZ, descricao: "Salário", tipo: "Fixo", status: "Pendente", dia: i.dia, ganhoManual: i.ganhoManual }); assert.equal(await saldo(f), tinha);
    await f.dia("2027-01-05"); const r = await f.diz("recebi o salário de janeiro"); assert.equal(await saldo(f), tinha + i.ganhoManual!, r); assert.doesNotMatch(r, /Não somei/, r);
  }));
  it("o que veio mesmo a mais naquele saldo continua explicando o ganho: não soma duas vezes", () => pessoa(base({ mercado: 212, semComissao: true, mexe: (d: Doc) => { d.incomes.push(ganho(30, DEZ, "Pensão", 400, 15, "Pendente", { tipo: "Outro" })); } }), "2026-12-16", async (f) => {
    const tinha = (await saldo(f))!; await f.diz(`saldo ${tinha + 400}`); await mercado(222);
    await f.dia("2026-12-17"); const r = await f.diz("a pensão caiu"); assert.equal(await saldo(f), tinha + 400, r); assert.match(r, /Não somei a pensão/, r);
  }));
  it("desmarcado sem querer e marcado de novo: o dinheiro é o mesmo", () => comPensao(async (f, tinha) => {
    await tela("receiveIncomeAction", { id: 30 }); await f.diz(`saldo ${tinha + 400}`);
    await tela("saveIncomeAction", { id: 30, month: DEZ, descricao: "Pensão", tipo: "Outro", status: "Pendente", dia: 15, ganhoManual: 400 }); await tela("receiveIncomeAction", { id: 30 });
    assert.equal(await saldo(f), tinha + 400);
  }));
});
