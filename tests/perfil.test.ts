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

test("comissão dita sem verbo é dinheiro que entra, não gasto", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { saveSettings } = await import("../src/lib/repo");
  const r = await criarUsuario("Caio", "caio", "senha-do-caio");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await saveSettings({ recebe: "comissao", perfil: "comissao", taxaComissao: 0.07 });
    for (const frase of ["comissão de 800 do Pedro", "comissão 800 Pedro", "a comissão do Pedro foi 800"]) {
      const x = await runText(frase, { source: "app", today: T });
      assert.equal(x.intents[0]?.kind, "recebimento", frase);
      assert.match(x.reply, /Novo ganho: \*R\$ 800,00\* · Pedro/, frase);
      await runText("desfazer", { source: "app", today: T });
    }
    assert.equal((await readDoc()).bills.length, 0, "nada virou gasto");
    const paga = await runText("paguei 200 de comissão ao corretor", { source: "app", today: T });
    assert.notEqual(paga.intents[0]?.kind, "recebimento", "comissão que a pessoa paga continua saindo");
  });
});

test("comissão que muda a cada venda: o que caiu preenche o contrato, sem sobrar contrato de R$ 0", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { saveSettings } = await import("../src/lib/repo");
  const r = await criarUsuario("Duda", "duda", "senha-da-duda");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await saveSettings({ recebe: "comissao", perfil: "comissao", taxaComissao: 0 });
    await runText("fechei contrato de 10 mil com João", { source: "app", today: T });
    const semValor = await runText("recebi o João", { source: "app", today: T });
    assert.equal(semValor.changed, false);
    assert.match(semValor.reply, /Quanto caiu de \*João\*/);
    const caiu = await runText("recebi 450 do João", { source: "app", today: T });
    assert.match(caiu.reply, /Recebido de \*João\*: R\$ 450,00, a comissão do contrato de R\$ 10\.000,00/);
    const joao = (await readDoc()).incomes.filter((i) => i.descricao === "João");
    assert.equal(joao.length, 1, "um lançamento só");
    assert.deepEqual([joao[0].month, joao[0].ganhoManual, joao[0].status], ["2026-11", 450, "Recebido"]);
    await runText("desfazer", { source: "app", today: T });
    const volta = (await readDoc()).incomes.filter((i) => i.descricao === "João");
    assert.deepEqual([volta[0].month, volta[0].ganhoManual ?? null, volta[0].status], ["2026-12", null, "Pendente"]);
    const ajuda = await runText("ajuda", { source: "app", today: T });
    assert.match(ajuda.reply, /você me diz a comissão quando ela cair/);
    assert.doesNotMatch(ajuda.reply, /Dr\./);
  });
});

test("quem não tem valor fixo: a ajuda e os exemplos não falam de salário", async () => {
  const { comUsuario } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { saveSettings } = await import("../src/lib/repo");
  const { exemploDeReceber } = await import("../src/lib/perfil");
  const r = await criarUsuario("Enzo", "enzo", "senha-do-enzo");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await saveSettings({ recebe: "variavel", perfil: "clt" });
    const ajuda = await runText("ajuda", { source: "app", today: T });
    assert.doesNotMatch(ajuda.reply, /sal[aá]rio|VR|contrato|Dr\./i);
    assert.match(ajuda.reply, /recebi 300 de um serviço/);
    const x = await runText("recebi 300 de um serviço", { source: "app", today: T });
    assert.match(x.reply, /Novo ganho: \*R\$ 300,00\*/);
  });
  assert.equal(exemploDeReceber({ recebe: "variavel" }, true), "recebi 300 de um serviço");
  assert.equal(exemploDeReceber({}, true), "recebi o salário");
  assert.equal(exemploDeReceber({}, false), "recebi 900 do Dr. Silva");
  assert.equal(exemploDeReceber({ recebe: "comissao" }, false), "recebi 900 do João");
});
