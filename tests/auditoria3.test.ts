// Leva 1 da auditoria 3: nada se perde, backup confiável, portas fechadas, extrato com compras iguais.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud3-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-20";

test("Importar: arquivo estragado não entra e diz onde está o problema", async () => {
  const { validarBackup } = await import("../src/lib/backup");
  const bom = { app: "controle-financeiro", versao: 1, months: [{ key: "2026-11", guardado: null }], incomes: [], recurring: [], recurringPaid: [], bills: [], holidays: [], settings: {} };
  assert.equal(validarBackup(bom).months.length, 1);
  assert.throws(() => validarBackup({ v: 1, months: [] }), /não é um backup do app/);
  assert.throws(() => validarBackup(null), /não é um backup do app/);
  const ruim = { ...bom, bills: [{ id: 1, month: "2026-11", conta: "Mercado", valor: "230,55", pago: true }] };
  assert.throws(() => validarBackup(ruim), /bills\.0\.valor.*Nada foi alterado/);
  assert.throws(() => validarBackup({ ...bom, months: [{ key: "novembro" }] }), /months\.0\.key/);
});

test("Importar: limpa o que estava pela metade e o desfazer antigo", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { docFromBackup } = await import("../src/lib/backup");
  const d = emptyDoc();
  d.revisaoExtrato = { em: T, itens: [] };
  d.cartaoPendente = { fatura: 100, em: T };
  d.actions.push({ id: 1, source: "app", summary: "x", undo: [{ op: "del", kind: "bill", id: 9 }] as any, undone: false, createdAt: T });
  docFromBackup({ app: "controle-financeiro", versao: 1, months: [{ key: "2026-11", guardado: 0 }], incomes: [], recurring: [], recurringPaid: [], bills: [], holidays: [], settings: {} as any }, d);
  assert.equal(d.revisaoExtrato, undefined);
  assert.equal(d.cartaoPendente, undefined);
  assert.equal(d.actions[0].undo, null);
});

test("Sem internet: a mesma anotação mandada duas vezes entra uma vez só; se falhar, pode tentar de novo", async () => {
  const { umaVezSo } = await import("../src/lib/fila");
  const { readDoc } = await import("../src/lib/store");
  let n = 0;
  assert.equal(await umaVezSo("a1", async () => void n++), true);
  assert.equal(await umaVezSo("a1", async () => void n++), false);
  assert.equal(n, 1);
  // duas abas ao mesmo tempo
  const [x, y] = await Promise.all([umaVezSo("b2", async () => void n++), umaVezSo("b2", async () => void n++)]);
  assert.equal(Number(x) + Number(y), 1);
  assert.equal(n, 2);
  await assert.rejects(umaVezSo("c3", async () => { throw new Error("caiu"); }));
  assert.ok(!(await readDoc()).processados?.includes("c3"), "falhou: o número fica livre");
  assert.equal(await umaVezSo("c3", async () => void n++), true);
  assert.equal(n, 3);
});

test("Extrato: duas compras iguais no mesmo dia entram as duas; a já anotada cobre só uma", async () => {
  const { compararComAnotados } = await import("../src/lib/extrato");
  const cafe = { data: "2026-11-10", descricao: "Café Central", valor: 5, entrada: false, tipo: "compra" };
  const novos = (ja: { dia: number; valor: number; conta: string }[]) => compararComAnotados([cafe, { ...cafe }], T, ja.map((x) => ({ ...x, mes: "2026-11" })), []).novos.length;
  // nada anotado: as duas linhas iguais do extrato são duas compras
  assert.equal(novos([]), 2);
  // um café anotado: entra o outro
  assert.equal(novos([{ dia: 10, valor: 5, conta: "café" }]), 1);
  // mandou o mesmo extrato de novo (os dois já entraram): nada entra
  assert.equal(novos([{ dia: 10, valor: 5, conta: "Café Central" }, { dia: 10, valor: 5, conta: "Café Central" }]), 0);
});

test("Lembretes: sem a senha do agendamento, não roda", async () => {
  process.env.CRON_SECRET = "segredo-do-cron";
  const { GET } = await import("../src/app/api/cron/lembretes/route");
  const { NextRequest } = await import("next/server");
  const sem = await GET(new NextRequest("http://local/api/cron/lembretes?simular=1"));
  assert.equal(sem.status, 401);
  const errada = await GET(new NextRequest("http://local/api/cron/lembretes?simular=1", { headers: { authorization: "Bearer outro" } }));
  assert.equal(errada.status, 401);
  delete process.env.CRON_SECRET;
});

test("Sair dos outros aparelhos: a sessão antiga do administrador deixa de valer", async () => {
  const { makeSession } = await import("../src/lib/auth");
  const { ADMIN, BLOQUEADO, mutateDe, usuarioDaSessao, versaoDoAdmin } = await import("../src/lib/store");
  const antiga = await makeSession(ADMIN, await versaoDoAdmin(true));
  assert.equal(await usuarioDaSessao(antiga), ADMIN);
  const v = await mutateDe(ADMIN, (d) => (d.adminVersao = (d.adminVersao ?? 0) + 1));
  await versaoDoAdmin(true);
  assert.equal(await usuarioDaSessao(antiga), BLOQUEADO);
  assert.equal(await usuarioDaSessao(await makeSession(ADMIN, v)), ADMIN);
  assert.equal(await usuarioDaSessao(undefined), BLOQUEADO, "sem sessão, ninguém");
});

test("Erros: o mesmo erro seguido vira um só, com a contagem", async () => {
  const { registrarErro } = await import("../src/lib/erros");
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const log = console.error;
  console.error = () => {};
  await registrarErro("whatsapp: enviar", "(#130497) restrito");
  await registrarErro("whatsapp: enviar", "(#130497) restrito");
  await registrarErro("claude: mensagem", new Error("sobrecarga"));
  console.error = log;
  const erros = (await readDocDe(ADMIN)).saude?.erros ?? [];
  assert.equal(erros.length, 2);
  assert.equal(erros[0].n, 2);
  assert.equal(erros[1].msg, "sobrecarga");
});
