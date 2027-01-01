// Restaurar um arquivo acertado à mão (conferido com o extrato) com o saldo do banco daquele momento:
// a conferência recomeça desse saldo, com os dados do arquivo. Dados fictícios.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "backup-saldo-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.AUTH_SECRET = "teste";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.BLOB_READ_WRITE_TOKEN;

const T = "2026-11-28";
const EM = "2026-11-28T09:00:00-03:00";

test("arquivo acertado com o saldo do banco: a conferência recomeça dele, sem diferença falsa", async () => {
  const { fixture } = await import("./fixture");
  const { importBackup, exportBackup, getComputed, mesDoComeco } = await import("../src/lib/repo");
  const { mutate } = await import("../src/lib/store");
  const { conferirSaldo, saldoDeHoje } = await import("../src/lib/saldo");
  const { runText } = await import("../src/lib/commands");
  await importBackup({ app: "controle-financeiro", versao: 1, ...fixture() });

  // uma conferência antiga que não bate com os dados (um "saldo 0" mandado por engano)
  let { doc, c } = await getComputed(T);
  const engano = conferirSaldo(doc, c, 0, mesDoComeco(doc)).registro;
  await mutate((d) => {
    d.saldos = [engano];
  });

  // o arquivo acertado, com o que o banco mostrava
  const arquivo = { ...(await exportBackup()), saldoDoBanco: { valor: 1234.56, em: EM } };
  await importBackup(arquivo);
  ({ doc, c } = await getComputed(T));
  const ult = doc.saldos.at(-1)!;
  assert.equal(doc.saldos.length, 2, "a conferência antiga fica no histórico");
  assert.equal(ult.saldo, 1234.56);
  assert.equal(ult.diferenca, null);
  assert.equal(ult.em, new Date(EM).toISOString());
  assert.equal(saldoDeHoje(doc, c, mesDoComeco(doc)), 1234.56, "o saldo de hoje parte do banco, não da conferência antiga");
  assert.equal(conferirSaldo(doc, c, 1234.56, mesDoComeco(doc)).resultado.diferenca, 0, "o mesmo saldo no banco: sem diferença");

  // o que for anotado depois conta normalmente
  await runText("gastei 34,56 no mercado", { source: "whatsapp", today: T });
  ({ doc, c } = await getComputed(T));
  assert.equal(conferirSaldo(doc, c, 1200, mesDoComeco(doc)).resultado.diferenca, 0);

  // restaurar um arquivo comum (sem o saldo do banco) não mexe nas conferências
  const antes = JSON.stringify(doc.saldos);
  await importBackup(await exportBackup());
  ({ doc } = await getComputed(T));
  assert.equal(JSON.stringify(doc.saldos), antes);
});

test("no arquivo com o saldo do banco, o gasto com um dia depois daquela hora também já está nele (#350)", async () => {
  const { importBackup, exportBackup, getComputed, mesDoComeco, ops } = await import("../src/lib/repo");
  const { mutate } = await import("../src/lib/store");
  const { saldoDeHoje } = await import("../src/lib/saldo");
  await mutate((d) => { ops.addBill(d, { month: "2026-11", conta: "Feira", tipo: "Variável", dia: 30, valor: 70, pago: true, noCartao: false, origem: "app" }); });
  await importBackup({ ...(await exportBackup()), saldoDoBanco: { valor: 1234.56, em: EM } });
  const { doc, c } = await getComputed(T);
  assert.equal(saldoDeHoje(doc, c, mesDoComeco(doc)), 1234.56);
});

test("saldo do banco com data que não abre: o arquivo é recusado antes de mudar qualquer coisa", async () => {
  const { validarBackup } = await import("../src/lib/backup");
  const { fixture } = await import("./fixture");
  const base = { app: "controle-financeiro", versao: 1, ...fixture() };
  assert.throws(() => validarBackup({ ...base, saldoDoBanco: { valor: 10, em: "ontem" } }), /inválido \(saldoDoBanco\.em\)/);
  assert.throws(() => validarBackup({ ...base, saldoDoBanco: { valor: "10", em: EM } }), /inválido \(saldoDoBanco\.valor\)/);
  assert.doesNotThrow(() => validarBackup({ ...base, saldoDoBanco: { valor: -5.5, em: EM } }));
});
