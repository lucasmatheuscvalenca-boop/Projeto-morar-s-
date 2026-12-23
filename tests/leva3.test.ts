// Leva 3 da auditoria 3: começo guiado, cada banco na conferência, dinheiro de passagem e lista grande conferida.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leva3-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-30";

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

test("Saldo por banco: soma, guarda cada um e mostra quanto cada banco mexeu", async () => {
  const { saldoPorBanco } = await import("../src/lib/bancos");
  assert.deepEqual(saldoPorBanco("saldo Itaú 0, Nubank 0, Inter 120"), [{ nome: "Itaú", valor: 0 }, { nome: "Nubank", valor: 0 }, { nome: "Inter", valor: 120 }]);
  assert.deepEqual(saldoPorBanco("saldo itau 1.090,50, nubank 0"), [{ nome: "Itaú", valor: 1090.5 }, { nome: "Nubank", valor: 0 }]);
  assert.deepEqual(saldoPorBanco("tenho 0 no itaú e 120 no inter"), [{ nome: "Itaú", valor: 0 }, { nome: "Inter", valor: 120 }]);
  assert.equal(saldoPorBanco("saldo 120"), null);

  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  await comUsuario(await pessoa("Cris"), async () => {
    const um = await runText("saldo Itaú 0, Nubank 0, Inter 120", { source: "app", today: T });
    assert.match(um.reply, /Itaú R\$\s?0,00 \+ Nubank R\$\s?0,00 \+ Inter R\$\s?120,00 = \*R\$\s?120,00\*/);
    assert.deepEqual((await readDoc()).saldos.at(-1)?.bancos?.map((b) => b.nome), ["Itaú", "Nubank", "Inter"]);
    const dois = await runText("saldo Itaú 50, Nubank 0, Inter 100", { source: "app", today: T });
    assert.match(dois.reply, /Desde a última conferência: Itaú \+R\$\s?50,00, Inter −R\$\s?20,00/);
  });
});

test("Dinheiro de passagem: a entrada e a saída deixam de contar (ganho, 30% e gasto)", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { ops, getComputed } = await import("../src/lib/repo");
  await comUsuario(await pessoa("Duda"), async () => {
    await mutate((d) => {
      ops.ensureMonth(d, "2026-11");
      ops.addIncome(d, { month: "2026-11", descricao: "Bolsa", tipo: "Fixo", valorSistema: null, ganhoManual: 2000, status: "Recebido", valorRecebido: null, obs: null });
      ops.addIncome(d, { month: "2026-11", descricao: "Ingressos (Lucas)", tipo: "Outro", valorSistema: null, ganhoManual: 368, status: "Recebido", valorRecebido: null, obs: null });
      ops.addBill(d, { month: "2026-11", conta: "Pix para o pai", valor: 368, dia: 20, pago: true });
    });
    const antes = (await getComputed(T)).c.months.find((m) => m.key === "2026-11")!;
    assert.equal(antes.ganhos, 2368);
    const r = await runText("os 368 do Lucas são para o meu pai", { source: "app", today: T });
    assert.match(r.reply, /de passagem para seu pai/);
    const m = (await getComputed(T)).c.months.find((x) => x.key === "2026-11")!;
    assert.equal(m.ganhos, 2000, "não conta como ganho");
    assert.equal(m.guardadoPrevisto, 600, "nem nos 30%");
    assert.ok(!m.avulsas.some((b) => b.conta === "Pix para o pai"), "nem como gasto");
  });
});

test("Dinheiro de passagem sem a saída anotada: anota a saída já fora das contas, e o extrato não lança de novo", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { ops } = await import("../src/lib/repo");
  await comUsuario(await pessoa("Eli"), async () => {
    await mutate((d) => {
      ops.addIncome(d, { month: "2026-11", descricao: "Ana", tipo: "Outro", valorSistema: null, ganhoManual: 200, status: "Recebido", valorRecebido: null, obs: null });
    });
    await runText("o pix de 200 da Ana era pra minha mãe", { source: "app", today: T });
    const d = await readDoc();
    assert.ok(d.incomes.find((i) => i.descricao === "Ana")?.repasse);
    const saida = d.bills.find((b) => b.repasse);
    assert.equal(saida?.conta, "Repasse para minha mãe");
    assert.equal(saida?.valor, 200);
  });
});

test("Lista grande: mostra numerada antes de gravar; 'tira o 2' tira e 'sim' grava", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  await comUsuario(await pessoa("Fabi"), async () => {
    const lista = "mercado 230,55\nuber 25\nfarmácia 40\npadaria 12\nifood 58,90";
    const r = await runText(lista, { source: "app", today: T });
    assert.match(r.reply, /Antes de gravar, confere: são 5 lançamentos/);
    assert.match(r.reply, /2\. Uber · R\$\s?25,00/);
    assert.equal((await readDoc()).bills.length, 0, "nada gravado ainda");
    const t = await runText("tira o 2", { source: "app", today: T });
    assert.match(t.reply, /são 4 lançamentos/);
    await runText("sim", { source: "app", today: T });
    const contas = (await readDoc()).bills.map((b) => b.conta).sort();
    assert.deepEqual(contas, ["Farmácia", "Ifood", "Mercado", "Padaria"]);
    assert.equal((await readDoc()).listaPendente, undefined);
  });
});

test("Começo guiado: a conversa puxa o próximo passo e fecha no saldo", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { ops } = await import("../src/lib/repo");
  const { comecoAtivo, proximoPasso } = await import("../src/lib/comeco");
  await comUsuario(await pessoa("Gil"), async () => {
    assert.equal(proximoPasso(await readDoc())?.chave, "extratos");
    // já tem as contas de todo mês (passos 1 e 2): falta o cartão e o saldo
    await mutate((d) => {
      d.settings.comecoEm = "2026-11-25";
      ops.addRecurring(d, { conta: "Aluguel", valor: 900, dia: 10, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", categoria: null });
    });
    assert.ok(comecoAtivo(await readDoc(), T));
    assert.equal(proximoPasso(await readDoc())?.chave, "cartao");
    const sem = await runText("não tenho cartão", { source: "app", today: T });
    assert.match(sem.reply, /\*Passo 4 de 4\*\nQuanto você tem hoje em cada banco\?/);
    const fim = await runText("saldo Itaú 0, Inter 120", { source: "app", today: T });
    assert.match(fim.reply, /o seu mês está montado/);
    const d = await readDoc();
    assert.equal(d.comecoFeito, T);
    assert.ok(!comecoAtivo(d, T));
    assert.match(d.conversa.at(-1)!.texto, /o seu mês está montado/, "a conversa guarda a mensagem completa");
  });
});

test("Extrato: o banco de onde veio", async () => {
  const { bancoDoTexto } = await import("../src/lib/bancos");
  assert.equal(bancoDoTexto("NU PAGAMENTOS S.A.\nExtrato da conta\n10/11 Mercado -230,55"), "Nubank");
  assert.equal(bancoDoTexto("10/11 Mercado -230,55"), null);
});
