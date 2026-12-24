import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pessoas-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

test("sessão leva a pessoa e a versão; a do formato antigo é do administrador", async () => {
  const { makeSession, lerSessao, ADMIN } = await import("../src/lib/auth");
  const a = await makeSession();
  assert.deepEqual(await lerSessao(a), { uid: ADMIN, versao: 0 });
  const b = await makeSession("uabc123456", 3);
  assert.deepEqual(await lerSessao(b), { uid: "uabc123456", versao: 3 });
  // trocar a pessoa no cookie invalida a assinatura
  const partes = b.split(".");
  assert.equal(await lerSessao([partes[0], "uoutra12345", partes[2], partes[3]].join(".")), null);
  assert.equal(await lerSessao([partes[0], partes[1], "9", partes[3]].join(".")), null);
});

test("cada pessoa tem os próprios dados; o administrador não vê os dela e vice-versa", async () => {
  const { ADMIN, comUsuario, mutate, mutateDe, readDoc, readDocDe, usuarioAtual } = await import("../src/lib/store");
  const { criarUsuario, entrarComSenha } = await import("../src/lib/usuarios");
  assert.equal(await usuarioAtual(), ADMIN, "sem sessão (cron, testes) é o administrador");
  await mutateDe(ADMIN, (d) => {
    d.bills.push({ id: 1, month: "2026-11", conta: "Do administrador", tipo: "Variável", dia: 1, valor: 10, pago: true, noCartao: false, origem: "app", createdAt: "2026-11-01T00:00:00Z" });
  });
  const r = await criarUsuario("Ana", "Ana", "senha-da-ana");
  assert.ok(r.usuario, r.erro);
  const ana = r.usuario!;
  assert.equal(ana.login, "ana");
  assert.match(ana.id, /^u[a-f0-9]{16}$/);
  assert.equal((await criarUsuario("Outra", "ana", "senha-da-outra")).erro, "Já existe alguém com esse usuário.");

  await comUsuario(ana.id, async () => {
    assert.equal(await usuarioAtual(), ana.id);
    const doc = await readDoc();
    assert.equal(doc.bills.length, 0, "ela começa sem nada do administrador");
    await mutate((d) => {
      d.bills.push({ id: 1, month: "2026-11", conta: "Da Ana", tipo: "Variável", dia: 2, valor: 20, pago: true, noCartao: false, origem: "app", createdAt: "2026-11-02T00:00:00Z" });
    });
  });
  assert.deepEqual((await readDocDe(ADMIN)).bills.map((b) => b.conta), ["Do administrador"]);
  assert.deepEqual((await readDocDe(ana.id)).bills.map((b) => b.conta), ["Da Ana"]);
  assert.ok(fs.existsSync(path.join(dir, "usuarios", `${ana.id}.json`)), "arquivo só dela");

  assert.ok(await entrarComSenha("ANA", "senha-da-ana"), "usuário sem diferença de maiúscula");
  assert.equal(await entrarComSenha("ana", "errada"), null);
  assert.equal(await entrarComSenha("ninguem", "senha-da-ana"), null);
});

test("trocar a senha ou desativar derruba as sessões antigas; apagar some com os dados", async () => {
  const { ADMIN, readDocDe } = await import("../src/lib/store");
  const { apagarUsuario, definirAtivo, definirSenha, entrarComSenha } = await import("../src/lib/usuarios");
  const ana = (await readDocDe(ADMIN)).usuarios!.find((u) => u.login === "ana")!;
  const v = await definirSenha(ana.id, "outra-senha-boa");
  assert.equal(v, ana.versao + 1);
  assert.equal(await definirSenha(ana.id, "curta"), null);
  assert.ok(await entrarComSenha("ana", "outra-senha-boa"));
  await definirAtivo(ana.id, false);
  assert.equal(await entrarComSenha("ana", "outra-senha-boa"), null, "desativada não entra");
  await apagarUsuario(ana.id);
  assert.equal((await readDocDe(ADMIN)).usuarios!.length, 0);
  assert.ok(!fs.existsSync(path.join(dir, "usuarios", `${ana.id}.json`)));
});

test("os dados iniciais (DADOS_INICIAIS) nunca vão para outra pessoa", async () => {
  const { readDocDe } = await import("../src/lib/store");
  process.env.DADOS_INICIAIS = JSON.stringify({ app: "controle-financeiro", versao: 1, months: [{ key: "2026-11", guardado: 1 }], incomes: [], recurring: [], recurringPaid: [], bills: [{ id: 5, month: "2026-11", conta: "Segredo", tipo: "Variável", dia: 1, valor: 1, pago: true, noCartao: false, origem: "planilha", createdAt: "2026-11-01T00:00:00Z" }], holidays: [], settings: {} });
  try {
    const nova = await readDocDe("uffffffffffffffff");
    assert.equal(nova.bills.length, 0);
  } finally {
    delete process.env.DADOS_INICIAIS;
  }
  await assert.rejects(() => readDocDe("../dados"), /pessoa inválida/);
});

test("num pedido sem sessão ninguém é o administrador: não lê e não grava nada", async () => {
  const { ADMIN, BLOQUEADO, usuarioDaSessao, readDocDe, comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { makeSession } = await import("../src/lib/auth");
  assert.equal(await usuarioDaSessao(undefined), BLOQUEADO, "sem cookie");
  assert.equal(await usuarioDaSessao("lixo.qualquer"), BLOQUEADO, "cookie inválido");
  assert.equal(await usuarioDaSessao(await makeSession()), ADMIN, "com a sessão do administrador");
  // bloqueado não enxerga os dados do administrador e não consegue gravar
  const doAdmin = await readDocDe(ADMIN);
  await comUsuario(BLOQUEADO, async () => {
    const d = await readDoc();
    assert.equal(d.bills.length, 0);
    assert.ok(doAdmin.bills.length > 0, "o administrador tem lançamentos");
    await assert.rejects(() => mutate((x) => { x.bills = []; }), /Sessão encerrada/);
  });
});
