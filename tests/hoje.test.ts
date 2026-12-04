// O "quanto posso gastar hoje": fica parado durante o dia, recomeça no dia seguinte com o que sobrou dividido
// pelos dias que faltam, e a compra no cartão que só entra na fatura do mês que vem não mexe nele. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hoje-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;
delete process.env.ANTHROPIC_API_KEY;

const T = "2026-12-03";
const AMANHA = "2026-12-04";
let n = 0;

async function comPessoa<R>(cartao: { fechamento: number; vencimento: number } | null, fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `pessoa${n}`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      d.incomes = [
        { id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 },
      ] as never;
      if (cartao) d.settings.cartao = { ...cartao, limite: null, desde: "2026-01-01" };
    });
    return fn();
  });
}

async function hoje(dia: string) {
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { hojeDoMes, livreDoMes } = await import("../src/lib/diaADia");
  const c = computeAll(datasetOf(await readDoc()), dia);
  const m = c.months.find((x) => x.key === dia.slice(0, 7))!;
  return { ...hojeDoMes(m, dia), livre: livreDoMes(m).livre };
}

const perto = (a: number, b: number, msg?: string) => assert.ok(Math.abs(a - b) < 0.011, `${msg ?? ""} ${a} ≠ ${b}`);

test("o valor de hoje fica parado durante o dia e recomeça amanhã com o que sobrou", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(null, async () => {
    const manha = await hoje(T);
    assert.equal(manha.dias, 29, "3 de dezembro: 29 dias com hoje");
    assert.equal(manha.gasto, 0);
    perto(manha.limite, manha.livre / 29, "de manhã: livre ÷ dias");

    await runText("uber 50", { source: "app", today: T, hora: 14 });
    await runText("almoço 40", { source: "app", today: T, hora: 14 });
    const tarde = await hoje(T);
    assert.equal(tarde.gasto, 90);
    perto(tarde.limite, manha.limite, "o limite de hoje não muda porque gastei");
    perto(tarde.livre, manha.livre - 90, "o livre do mês cai o que gastei");

    // dia seguinte: zera o gasto e divide o que sobrou pelos 28 dias
    const amanha = await hoje(AMANHA);
    assert.equal(amanha.gasto, 0);
    assert.equal(amanha.dias, 28);
    perto(amanha.limite, (manha.livre - 90) / 28, "amanhã: o que sobrou ÷ 28");
    // gastar menos que o limite hoje deixa o de amanhã maior; gastar mais deixa menor
    assert.ok(amanha.limite > manha.limite === 90 < manha.limite);
  });
});

test("gastar mais que o de hoje deixa os próximos dias menores, e o app avisa quanto passou", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(null, async () => {
    const antes = await hoje(T);
    const r = await runText(`mercado ${Math.round(antes.limite + 100)}`, { source: "app", today: T, hora: 14 });
    assert.ok(r.changed, r.reply);
    const depois = await hoje(T);
    perto(depois.limite, antes.limite);
    const amanha = await hoje(AMANHA);
    assert.ok(amanha.limite < antes.limite, "amanhã dá menos");
    const q = await runText("quanto posso gastar hoje?", { source: "whatsapp", today: T });
    assert.match(q.reply, /^\*Hoje\*/, q.reply);
    assert.match(q.reply, /passou R\$\s?[\d.,]+ do de hoje/, q.reply);
    assert.match(q.reply, /Livre no mês: /);
  });
});

test("compra no cartão que vai para a fatura do mês que vem não mexe no valor de hoje", async () => {
  const { mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  // fecha dia 1: o que compro dia 3 só fecha em 1º de janeiro
  await comPessoa({ fechamento: 1, vencimento: 10 }, async () => {
    const antes = await hoje(T);
    await mutate((d) => {
      d.bills.push({ id: 900, month: "2026-12", conta: "Tênis", tipo: "Variável", dia: 3, valor: 300, pago: true, noCartao: true, origem: "app", createdAt: "2026-12-03T15:00:00Z" } as never);
    });
    const depois = await hoje(T);
    assert.equal(depois.itens.length, 1, "aparece na lista de hoje");
    assert.equal(depois.gasto, 0, "não tira do livre de dezembro");
    assert.equal(depois.noCartaoDepois, 300);
    perto(depois.limite, antes.limite);
    perto(depois.livre, antes.livre);
    const q = await runText("quanto gastei hoje?", { source: "whatsapp", today: T });
    assert.match(q.reply, /Tênis: R\$\s?300,00 \(cartão\)/, q.reply);
    assert.match(q.reply, /R\$\s?300,00 no cartão vão para a fatura do mês que vem/, q.reply);
  });
});

test("compra no cartão que cai na fatura deste mês conta no gasto de hoje", async () => {
  const { mutate } = await import("../src/lib/store");
  // fecha dia 20 e vence dia 28: o que compro dia 3 vence ainda em dezembro
  await comPessoa({ fechamento: 20, vencimento: 28 }, async () => {
    const antes = await hoje(T);
    await mutate((d) => {
      d.bills.push({ id: 901, month: "2026-12", conta: "Farmácia", tipo: "Variável", dia: 3, valor: 80, pago: true, noCartao: true, origem: "app", createdAt: "2026-12-03T15:00:00Z" } as never);
    });
    const depois = await hoje(T);
    assert.equal(depois.gasto, 80);
    assert.equal(depois.noCartaoDepois, 0);
    perto(depois.limite, antes.limite, "o limite do dia segue o mesmo");
    perto(depois.livre, antes.livre - 80, "a fatura deste mês sobe 80");
  });
});

test("'quanto posso gastar hoje' responde o valor do dia, mesmo sem nada lançado", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(null, async () => {
    const h = await hoje(T);
    for (const frase of ["quanto posso gastar hoje?", "quanto ainda posso gastar hoje", "quanto tenho pra gastar hoje"]) {
      const r = await runText(frase, { source: "whatsapp", today: T });
      assert.match(r.reply, /Nada lançado hoje ainda\. Para hoje dá \*R\$\s?[\d.,]+\*/, `${frase}: ${r.reply}`);
      assert.equal(r.changed, false);
    }
    const { money } = await import("../src/lib/money");
    const r = await runText("quanto posso gastar hoje?", { source: "whatsapp", today: T });
    assert.ok(r.reply.includes(money(h.limite)), r.reply);
  });
});
