// O saldo não bateu, e ela explicou a diferença com um pouco de cada: a correção de um gasto antigo, um gasto de um dia antes, o ganho que já estava
// no banco (#350). "Lançar diferença" não inventa dinheiro, o saldo seguinte bate, e o salário de dezembro que não caiu não segura o de janeiro.
// Pessoa e valores inventados; contas feitas à mão.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

const DEZ = "2026-12", form = (o: Record<string, unknown>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, String(v)); return f; };
const tela = async (acao: string, o: Record<string, unknown>) => { await ((await import("../src/app/actions")) as unknown as Record<string, (f: FormData) => Promise<unknown>>)[acao](form(o)); };
const livre = async (f: Pessoa) => (await f.foto()).livre, saldo = async (f: Pessoa) => (await f.foto()).saldo;
/** mercado de 212 (id 42) no dia 10; a pensão de 400, do dia 15, sem cair. Dia 16. `tinha`: o que o app espera no banco. */
const comPensao = (fn: (f: Pessoa, tinha: number) => Promise<void>) => pessoa(base({ mercado: 212, semComissao: true, mexe: (d: Doc) => { d.incomes.push(ganho(30, DEZ, "Pensão", 400, 15, "Pendente", { tipo: "Outro" })); } }), "2026-12-16", async (f) => fn(f, (await saldo(f))!));
const mercado = (valor: number) => tela("saveBillAction", { id: 42, conta: "Mercado", dia: 10, tipo: "Variável", pago: "on", valor });
const naTela = async (diferenca: number) => (await (await import("../src/app/actions")).lancarDiferencaAction(undefined, form({ diferenca }) as never) as { feito?: string }).feito ?? "";

describe("a diferença toda explicada", () => {
  for (const onde of ["conversa", "tela"]) it(`o mercado foi 220 a mais e a pensão já estava lá: pela ${onde}, não lança 180 de ganho`, () => comPensao(async (f, tinha) => {
    const banco = tinha + 180; await f.diz(`saldo ${banco}`); await mercado(432); await f.diz("a pensão caiu"); const era = await livre(f);
    const r = onde === "tela" ? await naTela(180) : await f.diz("lançar diferença"); assert.match(r, /Não precisa lançar/, r); assert.equal(await livre(f), era);
    assert.match(await f.diz(`saldo ${banco}`), /^Bateu/); assert.equal(await livre(f), era);
  }));
  it("faltou 100, e ela conta um gasto de 100 de ontem: não lança outro", () => comPensao(async (f, tinha) => {
    await f.diz(`saldo ${tinha - 100}`); assert.match(await f.diz("gastei 100 ontem na loja"), /Fechou com o banco/); const era = await livre(f);
    const r = await f.diz("lançar diferença"); assert.match(r, /Não precisa lançar/, r); assert.equal(await livre(f), era); assert.match(await f.diz(`saldo ${tinha - 100}`), /^Bateu/);
  }));
  it("explicou só uma parte: a diferença ainda se lança", () => comPensao(async (f, tinha) => {
    await f.diz(`saldo ${tinha - 300}`); await mercado(312); assert.match(await f.diz("lançar diferença"), /^Lancei a diferença: \*?R\$ 200,00/); assert.match(await f.diz(`saldo ${tinha - 300}`), /^Bateu/);
  }));
});
describe("o saldo seguinte", () => {
  it("um gasto de antes, uma correção e o ganho que já estava lá fecham a conta: bateu", () => comPensao(async (f, tinha) => {
    const banco = tinha + 400 - 220 - 37; await f.diz(`saldo ${banco}`); await f.diz("gastei 37 ontem na loja"); await mercado(432); await f.diz("a pensão caiu"); assert.equal(await saldo(f), banco);
    await f.dia("2026-12-17"); const r = await f.diz(`saldo ${banco}`); assert.match(r, /^Bateu/, r);
  }));
  it("o mesmo com a conta zerada: 0 bate com 0", () => comPensao(async (f, tinha) => {
    const banco = tinha + 400 - 220 - 37; await f.diz(`saldo ${banco}`); await f.diz("gastei 37 ontem na loja"); await mercado(432); await f.diz("a pensão caiu"); await f.diz(`gastei ${banco} na geladeira`); assert.equal(await saldo(f), 0);
    await f.dia("2026-12-17"); const r = await f.diz("saldo 0"); assert.match(r, /^Bateu/, r);
  }));
  it("e o que some de verdade continua aparecendo", () => comPensao(async (f, tinha) => {
    const banco = tinha + 400 - 220 - 37; await f.diz(`saldo ${banco}`); await f.diz("gastei 37 ontem na loja"); await mercado(432); await f.diz("a pensão caiu");
    await f.dia("2026-12-17"); assert.doesNotMatch(await f.diz(`saldo ${banco - 65}`), /^Bateu/);
  }));
});
describe("o salário de dezembro que ela desmarcou", () => {
  it("o saldo não tinha batido, e a correção explicou: o de janeiro entra", () => comPensao(async (f, tinha) => {
    await f.diz(`saldo ${tinha - 140}`); await mercado(352);
    const i = (await f.ler()).incomes.find((x) => x.month === DEZ && x.descricao === "Salário")!;
    await tela("saveIncomeAction", { id: i.id, month: DEZ, descricao: "Salário", tipo: "Fixo", status: "Pendente", dia: i.dia, ganhoManual: i.ganhoManual }); assert.equal(await saldo(f), tinha - 140);
    await f.dia("2027-01-05"); const r = await f.diz("recebi o salário de janeiro"); assert.equal(await saldo(f), tinha - 140 + i.ganhoManual!, r); assert.doesNotMatch(r, /Não somei/, r);
  }));
});
