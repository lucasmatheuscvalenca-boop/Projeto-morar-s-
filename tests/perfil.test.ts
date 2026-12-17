import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "perfil-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-20";

test("o administrador recebe comissão; as outras pessoas são CLT, a não ser que mudem em Ajustes", async () => {
  const { perfilDe } = await import("../src/lib/perfil");
  assert.equal(perfilDe({}, true), "comissao");
  assert.equal(perfilDe({}, false), "clt");
  assert.equal(perfilDe({ perfil: "comissao" }, false), "comissao");
  assert.equal(perfilDe({ perfil: "clt" }, true), "clt");
});

test("na conta CLT a conversa fala de salário: sem contrato, sem comissão, sem 'preciso ganhar'", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Bia", "bia", "senha-da-bia");
  assert.ok(r.usuario, r.erro);

  await comUsuario(r.usuario!.id, async () => {
    const cad = await runText("salário 3500, cai dia 5\naluguel 1200 todo dia 10", { source: "app", today: T });
    assert.ok(cad.changed);

    const ajuda = await runText("ajuda", { source: "app", today: T });
    assert.doesNotMatch(ajuda.reply, /contrato|comiss|Dr\. Silva/i);
    assert.match(ajuda.reply, /recebi o salário/);

    const antes = JSON.stringify((await readDoc()).incomes);
    const contrato = await runText("fechei contrato de 15 mil com Dr. Fulano", { source: "app", today: T });
    assert.equal(contrato.changed, false, "não lança comissão para quem é CLT");
    assert.match(contrato.reply, /não tem comissão/);
    assert.equal(JSON.stringify((await readDoc()).incomes), antes);

    const resumo = await runText("resumo", { source: "app", today: T });
    assert.doesNotMatch(resumo.reply, /preciso|dias? úte/i);
    assert.match(resumo.reply, /\*Entra:\* R\$ 3\.500,00/);
    assert.match(resumo.reply, /faltam 11 dias/);

    const recebi = await runText("recebi o salário", { source: "app", today: T });
    assert.ok(recebi.changed);
    assert.match(recebi.reply, /Salário/);
  });
});

test("o administrador continua com contrato e comissão", async () => {
  const { runText } = await import("../src/lib/commands");
  const r = await runText("fechei contrato de 15 mil com Dr. Fulano", { source: "app", today: T });
  assert.ok(r.changed);
  assert.match(r.reply, /Comissão prevista/);
  const ajuda = await runText("ajuda", { source: "app", today: T });
  assert.match(ajuda.reply, /fechei contrato/);
});

test("lembrete de receber: CLT fala do salário; comissão fala do cliente", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { escolherLembrete } = await import("../src/lib/lembretes");
  const d = emptyDoc();
  ops.ensureMonth(d, "2026-11");
  ops.addIncome(d, { month: "2026-11", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3500, status: "Pendente", valorRecebido: null, obs: null });
  const c = computeAll(datasetOf(d), T);
  const clt = escolherLembrete(c, d, T, 14, { canal: "app", clt: true });
  assert.equal(clt.tipo, "receber");
  assert.match(clt.payload.body, /recebi salário/);
  assert.doesNotMatch(clt.payload.body, /900 do/);
  const com = escolherLembrete(c, d, T, 14, { canal: "app" });
  assert.match(com.payload.body, /recebi 900 do Salário/);
});

test("pessoa que recebe fixo e comissão com outra porcentagem: o contrato rende a porcentagem dela, não a de quem cuida do app", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Fabio Teste", "fabioteste", "senha-do-fabio");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.settings = { ...d.settings, perfil: "comissao", taxaComissao: 0.07 };
    });
    const ajuda = await runText("ajuda", { source: "app", today: T });
    assert.match(ajuda.reply, /contrato/i, "a conversa dela fala de contrato e comissão");
    const c = await runText("fechei contrato de 10 mil com Dr. Teste", { source: "app", today: T });
    assert.ok(c.changed, c.reply);
    assert.match(c.reply, /700/, c.reply);
    const doc = await readDoc();
    const i = doc.incomes[doc.incomes.length - 1];
    assert.equal(i.tipo, "Comissão");
    assert.equal(i.valorSistema, 10000);
    assert.equal(i.month, "2026-12", "a comissão de novembro cai em dezembro");
    // comissão de valor diferente num contrato só: ela diz o valor que recebeu
    const m = await runText("recebi 450 do Dr. Outro", { source: "app", today: T });
    assert.ok(m.changed, m.reply);
  });
  // a porcentagem de quem cuida do app continua a dele
  assert.equal((await readDoc()).settings.taxaComissao, 0.1);
});

test("comissão que muda a cada venda: o contrato fica anotado sem chutar valor, e a pessoa diz quanto caiu", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Gabi Teste", "gabiteste", "senha-da-gabi");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.settings = { ...d.settings, perfil: "comissao", recebe: "comissao", taxaComissao: 0 };
    });
    const c = await runText("fechei contrato de 8 mil com Dr. Variado", { source: "app", today: T });
    assert.ok(c.changed, c.reply);
    assert.match(c.reply, /muda a cada venda/);
    assert.doesNotMatch(c.reply, /prevista R\$ 0/);
    assert.equal((await readDoc()).incomes.at(-1)?.valorSistema, 8000);
  });
});
