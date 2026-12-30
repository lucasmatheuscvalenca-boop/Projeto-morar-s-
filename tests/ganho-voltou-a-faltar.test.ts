// "Se ainda não caiu, mude para Pendente em Ganhos" é o que o app manda fazer. No formulário, trocar um ganho de Recebido para Pendente
// (ou dizer que só uma parte caiu) depois do dia dele fazia o valor por dia SUBIR: sem ter dito "não caiu", o app contava com o dinheiro
// como o que cai hoje. A pessoa acabou de dizer que não caiu, e vale o mesmo que na conversa. Pessoa e valores inventados.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

type Status = "Recebido" | "Parcial" | "Pendente";
/** Começou em dezembro: o salário de 3.000 (dia 5), já marcado, a luz do dia 27 e um mercado de 700. Nada mais diz se ela costuma marcar. */
const ini = (mexe?: (d: Doc) => void) => (d: Doc) => {
  base({ semComissao: true, tudo: true })(d); d.settings.comecoEm = "2026-12-01T12:00:00Z";
  d.incomes = d.incomes.filter((i) => i.month === "2026-12"); d.recurring = [conta(11, "Luz", 200, 27)]; d.recurringPaid = []; d.bills = [gasto(70, "2026-12", "Mercado", 700, 8)]; mexe?.(d);
};
const comissao = (dia: number | null) => ini((d) => { d.bills = []; d.incomes = [ganho(3, "2026-12", "Salário", 3000, 28, "Pendente", { tipo: "Fixo" }), ganho(9, "2026-12", "Comissão", 800, dia, "Recebido")]; });
/** A folha do ganho, como a tela manda (IncomeEdit, em forms.tsx): em Mês e em Lançamentos é a mesma. */
const salvar = async (f: Pessoa, id: number, status: Status, mais: Record<string, string> = {}) => {
  const i = (await f.ler()).incomes.find((x) => x.id === id)!, t = new FormData();
  for (const [k, v] of Object.entries({ id: String(id), month: i.month, descricao: i.descricao, tipo: i.tipo, valorSistema: "", ganhoManual: String(i.ganhoManual), status, valorRecebido: status === "Parcial" ? "100" : "", caiEm: i.month, obs: "", ...mais })) t.set(k, v);
  await (await import("../src/app/actions")).saveIncomeAction(t);
};
const porDia = async (f: Pessoa) => (await f.foto()).porDia, marca = async (f: Pessoa) => (await f.ler()).aindaDevo;
const desfaz = async () => (await import("../src/lib/repo")).undoLast();
const em = (dia: string, fn: (f: Pessoa) => Promise<void>, quem = ini()) => pessoa(quem, "2026-12-08", async (f) => { await f.dia(dia); await fn(f); });

describe("no formulário do ganho, de Recebido para Pendente", () => {
  it("o que já passou do dia não conta até cair, e a conversa diz; antes, o valor por dia subia", async () => {
    for (const status of ["Pendente", "Parcial"] as const) for (const [quem, id, dia, era] of [[ini(), 3, "2026-12-12", 87.5], [comissao(10), 9, "2026-12-12", 37.5], [ini(), 3, "2026-12-05", undefined]] as const) await em(dia, async (f) => {
      const antes = await porDia(f); if (era != null) assert.equal(antes, era);
      await salvar(f, id, status); assert.ok(await porDia(f) <= antes, `${status}, ${dia}: ${antes} → ${await porDia(f)}`); assert.equal(await porDia(f), 0); assert.deepEqual(await marca(f), { [`inc:${id}`]: "" });
      assert.match(await f.diz("quanto posso gastar hoje?"), id === 3 ? /Não contei o salário \(R\$ (?:3\.000|2\.900),00\), que era para o dia 5\. Já caiu\? Mande recebi o salário\./ : /Não contei a comissão \(R\$ (?:800|700),00\), que era para o dia 10\./);
    }, quem);
  });
  it("igual a dizer na conversa que não caiu", async () => {
    const quem = ini((d) => { d.incomes[0].status = "Pendente"; }); let dito = -1;
    await em("2026-12-12", async (f) => { await f.diz("o salário ainda não caiu"); dito = await porDia(f); assert.deepEqual(await marca(f), { "inc:3": "" }); }, quem);
    await em("2026-12-12", async (f) => { await salvar(f, 3, "Pendente"); assert.equal(await porDia(f), dito); });
  });
  it("voltar para Recebido tira a marca, e o desfazer volta tudo como era", async () => {
    await em("2026-12-12", async (f) => {
      const antes = await f.foto(), { incomes } = await f.ler();
      await salvar(f, 3, "Pendente"); await desfaz(); assert.deepEqual(await f.foto(), antes); assert.equal(await marca(f), undefined); assert.deepEqual((await f.ler()).incomes, incomes);
      await salvar(f, 3, "Pendente"); await salvar(f, 3, "Recebido"); assert.deepEqual(await f.foto(), antes); assert.equal(await marca(f), undefined);
      await desfaz(); assert.deepEqual(await marca(f), { "inc:3": "" }); assert.equal(await porDia(f), 0); // desfez só o "Recebido"
      await desfaz(); assert.deepEqual(await f.foto(), antes); assert.equal(await marca(f), undefined);
    });
  });
  it("desfazer não leva junto o que ela já tinha dito de outra coisa", async () => {
    await em("2026-12-12", async (f) => { await f.muda((d) => { d.aindaDevo = { "rec:11:2026-11": "" }; }); await salvar(f, 3, "Pendente"); assert.deepEqual(await marca(f), { "rec:11:2026-11": "", "inc:3": "" }); await desfaz(); assert.deepEqual(await marca(f), { "rec:11:2026-11": "" }); });
  });
  it("só se o dia já chegou: o que ainda vem, o sem dia, e o que ganhou um dia novo não levam a marca", async () => {
    await em("2026-12-12", async (f) => { await salvar(f, 3, "Pendente"); assert.equal(await marca(f), undefined); }, ini((d) => { d.incomes[0].dia = 20; }));
    await em("2026-12-12", async (f) => { await salvar(f, 9, "Pendente"); assert.equal(await marca(f), undefined); }, comissao(null));
    await em("2026-12-12", async (f) => { await salvar(f, 3, "Pendente", { dia: "20" }); assert.equal(await marca(f), undefined); });
    await em("2026-12-12", async (f) => { await salvar(f, 3, "Pendente", { caiEm: "2027-01" }); assert.equal(await marca(f), undefined); });
    // marcado, e depois ela dá o dia novo: a marca acaba, como na conversa
    await em("2026-12-12", async (f) => { await salvar(f, 3, "Pendente"); await salvar(f, 3, "Pendente", { dia: "20" }); assert.equal(await marca(f), undefined); });
  });
  it("o de um mês que passou também fica guardado; mudar o nome ou o valor, ou marcar que caiu, não guarda nada", async () => {
    await em("2027-01-03", async (f) => { const antes = await porDia(f); await salvar(f, 3, "Pendente"); assert.deepEqual(await marca(f), { "inc:3": "" }); assert.ok(await porDia(f) <= antes); });
    await em("2026-12-12", async (f) => {
      const antes = await porDia(f); await salvar(f, 3, "Recebido", { descricao: "Salário novo" }); assert.equal(await marca(f), undefined); assert.equal(await porDia(f), antes);
    });
    await em("2026-12-12", async (f) => { await salvar(f, 3, "Pendente", { ganhoManual: "3100" }); assert.equal(await marca(f), undefined); await salvar(f, 3, "Recebido"); assert.equal(await marca(f), undefined); }, ini((d) => { d.incomes[0].status = "Pendente"; }));
  });
});
