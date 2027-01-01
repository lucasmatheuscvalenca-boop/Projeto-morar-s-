// O outro lado de ganho-depois-da-correcao.test.ts (#350): o saldo não bateu, ela corrigiu um gasto antigo, e o que sobrou sem explicação é bem o
// ganho que ela conta depois. Ele já estava lá, e não entra duas vezes. E o resto de um ganho que caiu em partes segue a regra do ganho inteiro.
// Pessoa e valores inventados; contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

const DEZ = "2026-12", form = (o: Record<string, unknown>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, String(v)); return f; };
const tela = async (acao: string, o: Record<string, unknown>) => { await ((await import("../src/app/actions")) as unknown as Record<string, (f: FormData) => Promise<unknown>>)[acao](form(o)); };
const saldo = async (f: Pessoa) => (await f.foto()).saldo;
/** mercado de 212 (id 42) no dia 10; a pensão de 400, sem cair. Dia 16. */
const comPensao = (dia: number | null, fn: (f: Pessoa, tinha: number) => Promise<void>) => pessoa(base({ mercado: 212, semComissao: true, mexe: (d: Doc) => { d.incomes.push(ganho(30, DEZ, "Pensão", 400, dia, "Pendente", { tipo: "Outro" })); } }), "2026-12-16", async (f) => fn(f, (await saldo(f))!));
const mercado = (valor: number) => tela("saveBillAction", { id: 42, conta: "Mercado", dia: 10, tipo: "Variável", pago: "on", valor });

describe("o saldo não bateu, e o que ela acertou mostra que o resto era o ganho", () => {
  for (const [dia, foi] of [[15, 432], [null, 300], [22, 432], [15, 500], [15, 700]] as const) it(`pensão ${dia ? `do dia ${dia}` : "sem dia"}, mercado de 212 para ${foi}: não soma duas vezes`, () => comPensao(dia, async (f, tinha) => {
    const banco = tinha + 400 - (foi - 212); assert.doesNotMatch(await f.diz(`saldo ${banco}`), /^Bateu/);
    await mercado(foi); assert.equal(await saldo(f), banco);
    await f.dia("2026-12-17"); const r = await f.diz("a pensão caiu"); assert.equal(await saldo(f), banco, r); assert.match(r, /Não somei a pensão/, r);
    assert.match(await f.diz(`saldo ${banco}`), /^Bateu/);
  }));
  for (const foi of [432, 1112]) it(`a pensão contada antes, o mercado de 212 para ${foi} depois: no saldo seguinte a conta fecha`, () => comPensao(null, async (f, tinha) => {
    const banco = tinha + 400 - (foi - 212); await f.diz(`saldo ${banco}`); await f.diz("a pensão caiu"); await mercado(foi);
    await f.dia("2026-12-17"); const r = await f.diz(`saldo ${banco}`); assert.match(r, /^Bateu/, r); assert.equal(await saldo(f), banco);
  }));
  it("pela tela também", () => comPensao(15, async (f, tinha) => {
    await f.diz(`saldo ${tinha + 180}`); await mercado(432); await f.dia("2026-12-17"); await tela("receiveIncomeAction", { id: 30 }); assert.equal(await saldo(f), tinha + 180);
  }));
  it("o resto do ganho que caiu em partes entra, e a resposta não diz que já estava no saldo", () => comPensao(15, async (f, tinha) => {
    await f.diz("recebi 150 da pensão"); assert.match(await f.diz(`saldo ${tinha + 150}`), /^Bateu/); await mercado(432); assert.equal(await saldo(f), tinha + 150);
    await f.dia("2026-12-19"); const r = await f.diz("caiu o resto da pensão"); assert.equal(await saldo(f), tinha + 400, r); assert.doesNotMatch(r, /Não somei/, r);
    await f.diz("desfazer"); assert.equal(await saldo(f), tinha + 150);
  }));
});
