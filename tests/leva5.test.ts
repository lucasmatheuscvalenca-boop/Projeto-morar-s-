// Leva 5: calendário assinado (Apple e Google), conta de uma vez só, contas de toda semana, resumo na hora escolhida.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leva5-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-04";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-12T15:00:00Z") }); // o calendário começa no mês do relógio: as datas daqui são de dezembro

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

test("Conta de toda semana: soma as vezes do mês e aparece em cada dia", async () => {
  const { vezesNoMes, datasNoMes, recurringForMonth } = await import("../src/lib/finance");
  // dezembro de 2026: segundas 7, 14, 21, 28
  assert.equal(vezesNoMes(1, "2026-12", "2026-11-01"), 4);
  assert.deepEqual(datasNoMes(1, "2026-12", "2026-12-10"), ["2026-12-14", "2026-12-21", "2026-12-28"]);
  const ds = { recurring: [{ id: 1, conta: "Academia", valor: 89.9, inicio: "2026-11-01", parcelas: null, tipo: "Fixa" as const, dia: null, ordem: 1, semana: 1 }], recurringPaid: [] };
  assert.equal(recurringForMonth(ds, "2026-12", T)[0].valor, 359.6);
  assert.equal(recurringForMonth(ds, "2026-12", T)[0].vezes, 4);
});

test("Pela conversa: semana, conta avulsa, resumo e apelido", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  await comUsuario(await pessoa("Jade"), async () => {
    await mutate((d) => { d.comecoFeito = T; });
    const a = await runText("toda segunda tem 89,90 da academia", { source: "app", today: T });
    assert.match(a.reply, /Academia · R\$\s?89,90 toda segunda · 4x em dezembro/);
    const b = await runText("me lembra de pagar o IPVA dia 20, 1.340", { source: "app", today: T });
    assert.match(b.reply, /IPVA\* · R\$\s?1\.340,00 · vence/);
    const d1 = await readDoc();
    const ipva = d1.bills.find((x) => x.conta === "IPVA");
    assert.deepEqual([ipva?.month, ipva?.dia, ipva?.pago], ["2026-12", 20, false]);
    await runText("manda o resumo às 6h30", { source: "app", today: T });
    await runText("me chama de Rê", { source: "app", today: T });
    const d2 = await readDoc();
    assert.deepEqual(d2.lembretes.abertura, { h: 6, m: 30 });
    assert.equal(d2.apelido, "Rê");
    await runText("para de mandar o resumo", { source: "app", today: T });
    assert.equal((await readDoc()).lembretes.semResumo, true);
  });
});

test("Resumo da manhã na hora escolhida: a janela muda e a pausa tira a abertura", async () => {
  const { janelaDaAbertura, janelasDoDia } = await import("../src/lib/lembretes");
  assert.equal(janelaDaAbertura({ abertura: { h: 6, m: 30 } }), 6);
  assert.equal(janelaDaAbertura({}), 8);
  assert.equal(janelaDaAbertura({ semResumo: true }), null);
  assert.ok(janelasDoDia("3x", 2, false, 6).includes(6));
  assert.ok(!janelasDoDia("3x", 2, false, null).includes(8));
});

test("Calendário: o link pessoal abre o .ics com as contas; link errado não abre", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { novoTokenCalendario } = await import("../src/lib/calendario");
  const { ops } = await import("../src/lib/repo");
  const uid = await pessoa("Kika");
  const token = novoTokenCalendario(uid);
  await comUsuario(uid, () => mutate((d) => {
    d.calendario = { token, criadoEm: T };
    ops.ensureMonth(d, "2026-12");
    ops.addRecurring(d, { conta: "Aluguel, casa", valor: 1200, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 5, categoria: null });
    ops.addRecurring(d, { conta: "Academia", valor: 89.9, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: null, semana: 1, categoria: null });
    ops.addBill(d, { month: "2026-12", conta: "IPVA", valor: 1340, dia: 20, pago: false });
  }));
  const { GET } = await import("../src/app/api/calendario/[token]/route");
  const { NextRequest } = await import("next/server");
  const r = await GET(new NextRequest(`http://local/api/calendario/${token}.ics`), { params: Promise.resolve({ token: `${token}.ics` }) });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /text\/calendar/);
  const ics = await r.text();
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /SUMMARY:Aluguel\\, casa · R\$\s?1\.200\,00|SUMMARY:Aluguel\\, casa · R\$\s?1\.200\\,00/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261205/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261214/, "academia em cada segunda");
  assert.match(ics, /SUMMARY:IPVA/);
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75), "linhas dobradas em 75 bytes");
  const errado = await GET(new NextRequest("http://local/api/calendario/cal_x_y.ics"), { params: Promise.resolve({ token: `cal_${uid}_${"a".repeat(32)}.ics` }) });
  assert.equal(errado.status, 404);
});
