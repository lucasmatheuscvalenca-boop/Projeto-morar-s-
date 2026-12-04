// Estorno, reembolso e cashback são dinheiro que voltou para a conta: viram recebimento, nunca gasto.
// Antes, "estorno uber 4,98" virava um gasto de 4,98: o app passava a esperar 9,96 a menos do que o banco
// mostrava (saiu o gasto e o dinheiro que voltou não entrou). Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "estorno-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;
delete process.env.ANTHROPIC_API_KEY;

let n = 0;

async function comPessoa<R>(hoje: string, fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { addMonths, monthKeyOf } = await import("../src/lib/dates");
  const mes = monthKeyOf(hoje);
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `estorno${n}`, `senha-estorno-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = `${addMonths(mes, -1)}-01`;
      d.settings.comecoEm = `${addMonths(mes, -1)}-01`;
      d.months = [{ key: addMonths(mes, -1), guardado: null }, { key: mes, guardado: null }, { key: addMonths(mes, 1), guardado: null }];
      d.incomes = [
        { id: 1, month: mes, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 },
      ] as never;
    });
    return fn();
  });
}

test("o leitor entende estorno, reembolso e cashback como dinheiro que entrou", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const T = "2026-12-04";
  const casos: [string, string, number][] = [
    ["estorno uber 4,98", "Estorno (Uber)", 4.98],
    ["estorno do uber 1,93", "Estorno (Uber)", 1.93],
    ["o uber estornou 1,93", "Estorno (Uber)", 1.93],
    ["estornaram 1,93 do uber", "Estorno (Uber)", 1.93],
    ["reembolso 59,90", "Reembolso", 59.9],
    ["reembolso da passagem 59,90", "Reembolso (Passagem)", 59.9],
    ["cashback 3,50", "Cashback", 3.5],
    ["recebi o estorno do uber de 1,93", "Estorno (Uber)", 1.93],
  ];
  for (const [msg, de, valor] of casos) {
    const r = parseMessage(msg, T);
    assert.equal(r.length, 1, msg);
    assert.deepEqual(r[0], { kind: "recebimento", de, valor }, msg);
  }
  // ele mandando o dinheiro (ou o que ainda não caiu) não é estorno recebido
  assert.notEqual(parseMessage("reembolsei a Ana 50", T)[0].kind, "recebimento");
  assert.notEqual(parseMessage("paguei 50 de reembolso pra Ana", T)[0].kind, "recebimento");
  assert.notEqual(parseMessage("pedi reembolso de 59,90", T)[0].kind, "recebimento");
  // numa lista, a linha sem verbo depois do estorno continua sendo gasto
  const lista = parseMessage("estorno uber 4,98\nuber 0,60 dia 01/12", T);
  assert.deepEqual(lista.map((i) => i.kind), ["recebimento", "gasto"]);
  assert.deepEqual(parseMessage("recebi 100 do Raphael\nestorno uber 1,93\nrecebi 6 da Rayelle", T).map((i) => i.kind), ["recebimento", "recebimento", "recebimento"]);
  // o resto continua igual
  assert.equal(parseMessage("uber 4,98", T)[0].kind, "gasto");
  assert.deepEqual(parseMessage("recebi 100 do Raphael", T)[0], { kind: "recebimento", de: "Raphael", valor: 100 });
});

test("estorno anotado bate com o banco: o gasto e o dinheiro que voltou se anulam", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { todayISO } = await import("../src/lib/dates");
  const hoje = todayISO();
  await comPessoa(hoje, async () => {
    // ponto de partida: o banco mostra 1000
    await runText("saldo 1000", { source: "whatsapp", today: hoje });
    await runText("lançar diferença", { source: "whatsapp", today: hoje });
    assert.match((await runText("saldo 1000", { source: "whatsapp", today: hoje })).reply, /Bateu/);

    // corrida de 4,98 estornada pelo Uber, e um Pix que um amigo mandou
    await runText("uber 4,98", { source: "whatsapp", today: hoje });
    const e = await runText("estorno uber 4,98", { source: "whatsapp", today: hoje });
    assert.match(e.reply, /Estorno \(Uber\)/, e.reply);
    await runText("recebi 100 do Raphael", { source: "whatsapp", today: hoje });

    // banco: 1000 − 4,98 + 4,98 + 100 = 1100
    const r = await runText("saldo 1100", { source: "whatsapp", today: hoje });
    assert.match(r.reply, /Bateu/, r.reply);

    // o estorno entrou como ganho do mês, não como gasto
    const d = await readDoc();
    assert.ok(d.incomes.some((i) => i.descricao === "Estorno (Uber)" && i.ganhoManual === 4.98));
    assert.ok(!d.bills.some((b) => /estorno/i.test(b.conta)));
  });
});

test("conferência com dinheiro a mais no banco aponta Pix recebido, estorno ou reembolso", async () => {
  const { runText } = await import("../src/lib/commands");
  const { todayISO } = await import("../src/lib/dates");
  const hoje = todayISO();
  await comPessoa(hoje, async () => {
    await runText("saldo 1000", { source: "whatsapp", today: hoje });
    await runText("lançar diferença", { source: "whatsapp", today: hoje });
    const r = await runText("saldo 1106", { source: "whatsapp", today: hoje });
    assert.match(r.reply, /Diferença: \*R\$ 106,00\*/, r.reply);
    assert.match(r.reply, /Pix que alguém te mandou, um estorno ou reembolso/, r.reply);
  });
});
