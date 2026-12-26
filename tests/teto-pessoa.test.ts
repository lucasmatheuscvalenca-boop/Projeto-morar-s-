import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "teto-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

test("teto do Claude por pessoa: conta por pessoa e por mês, sem mexer com o administrador", async () => {
  const { ADMIN, comUsuario, mutateDe, readDocDe } = await import("../src/lib/store");
  const { recordUsage } = await import("../src/lib/ai");
  const { aiState, usoDaPessoa, tetoPorPessoa, TETO_PESSOA_PADRAO } = await import("../src/lib/config");
  const hoje = "2026-12-15";
  const ana = "uaaaaaaaaaaaaaaaa";
  const bia = "ubbbbbbbbbbbbbbbb";

  await recordUsage(0.5, hoje); // o administrador usa: não entra na conta de ninguém
  await comUsuario(ana, () => recordUsage(3, hoje));
  let d = await readDocDe(ADMIN);
  assert.equal(tetoPorPessoa(d), TETO_PESSOA_PADRAO);
  assert.equal(usoDaPessoa(d, ana, hoje), 3);
  assert.equal(usoDaPessoa(d, bia, hoje), 0);
  assert.equal(d.aiUsage.totalUsd, 3.5, "o total de todos continua somando");
  assert.equal(aiState(d, hoje, { id: ana }).ligado, true);

  await comUsuario(ana, () => recordUsage(2.5, hoje));
  d = await readDocDe(ADMIN);
  // passou do teto (5,50 de 5): quem responde as mensagens é o modelo leve; foto e extrato seguem na conta deles
  assert.equal(aiState(d, hoje, { id: ana }).ligado, true);
  assert.equal(aiState(d, hoje, { id: ana }).leve, true);
  assert.match(aiState(d, hoje, { id: ana }).model, /haiku/);
  assert.notEqual(aiState(d, hoje, { id: ana, anexo: true }).leve, true);
  assert.equal(aiState(d, hoje, { id: ana, anexo: true }).ligado, true);
  // as outras pessoas e o administrador seguem normais
  assert.equal(aiState(d, hoje, { id: bia }).ligado, true);
  assert.equal(aiState(d, hoje).ligado, true);

  // e o leve também tem fim: um quarto acima do teto, para tudo
  await comUsuario(ana, () => recordUsage(1, hoje));
  assert.equal(aiState(await readDocDe(ADMIN), hoje, { id: ana }).motivo, "teto da pessoa");

  // conversar muito não impede de mandar um extrato; os documentos têm a conta deles (US$ 4 com o teto padrão, 10 para quem chega)
  assert.equal(aiState(await readDocDe(ADMIN), hoje, { id: ana, anexo: true }).ligado, true);
  await comUsuario(ana, () => recordUsage(4.2, hoje, true));
  d = await readDocDe(ADMIN);
  assert.equal(aiState(d, hoje, { id: ana, anexo: true }).motivo, "teto da pessoa");
  assert.equal(aiState(d, hoje, { id: ana, anexo: true, chegouEm: "2026-12-01" }).ligado, true);
  // os extratos e as faturas do começo não gastam as mensagens do mês: contam à parte
  await comUsuario(bia, () => recordUsage(2.5, hoje, true));
  d = await readDocDe(ADMIN);
  assert.equal(usoDaPessoa(d, bia, hoje), 2.5);
  assert.equal(aiState(d, hoje, { id: bia }).ligado, true);
  assert.equal(aiState(d, hoje, { id: bia, anexo: true }).ligado, true);
  // mês novo: a conta dela zera
  assert.equal(aiState(d, "2027-01-01", { id: ana }).ligado, true);

  // teto 0 = sem teto; teto escolhido vale
  await mutateDe(ADMIN, (x) => { x.ai.tetoPessoaUsd = 0; });
  assert.equal(aiState(await readDocDe(ADMIN), hoje, { id: ana }).ligado, true);
  await mutateDe(ADMIN, (x) => { x.ai.tetoPessoaUsd = 8; });
  assert.equal(aiState(await readDocDe(ADMIN), hoje, { id: ana, anexo: true }).ligado, true);

  // guarda só os 3 últimos meses
  for (const m of ["2027-01-10", "2027-02-10", "2027-03-10"]) await comUsuario(ana, () => recordUsage(0.01, m));
  assert.deepEqual(Object.keys((await readDocDe(ADMIN)).aiUsage.porPessoa ?? {}).sort(), ["2027-01", "2027-02", "2027-03"]);
});

test("quem passou do teto continua sendo atendido, sem aviso", async () => {
  const { ADMIN, comUsuario, mutateDe } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const cai = "ucccccccccccccccc";
  const hoje = new Date().toISOString().slice(0, 7);
  await mutateDe(ADMIN, (x) => { x.ai.tetoPessoaUsd = 1; x.ai.limitUsd = 999; x.aiUsage.porPessoa = { [hoje]: { [cai]: 3 } }; });
  // uma frase que normalmente iria para o Claude: com o teto batido, o leitor próprio responde e nada fala de limite
  const r = await comUsuario(cai, () => runText("ontem eu acabei gastando uns 37 reais lá na padaria do bairro"));
  assert.equal(r.claude, false);
  assert.doesNotMatch(r.reply, /limite|teto|claude/i);
});
