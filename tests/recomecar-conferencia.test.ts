// Recomeçar a conferência do saldo: quando as anotações estão certas e a diferença vem de conferências
// antigas (um ponto de partida que ficou errado), as conferências saem e a próxima compara com tudo o que
// está anotado desde o começo. E o estorno lido pelo Claude como gasto volta a ser entrada. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recomecar-"));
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
  const r = await criarUsuario(`Pessoa ${n}`, `recomecar${n}`, `senha-recomecar-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = `${mes}-01`;
      d.settings.comecoEm = `${mes}-01`;
      d.months = [{ key: mes, guardado: null }, { key: addMonths(mes, 1), guardado: null }];
      d.incomes = [
        { id: 1, month: mes, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1 },
      ] as never;
    });
    return fn();
  });
}

test("o leitor entende recomeçar a conferência (e não confunde com outras coisas)", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const T = "2026-12-04";
  for (const msg of ["recomeçar conferência", "Recomeçar a conferência do saldo", "zerar conferência", "reiniciar a conferencia", "começar a conferência do zero", "apagar as conferências"]) {
    assert.deepEqual(parseMessage(msg, T), [{ kind: "recomecarConferencia" }], msg);
  }
  assert.notEqual(parseMessage("lançar diferença", T)[0].kind, "recomecarConferencia");
  assert.notEqual(parseMessage("apagar o uber de 25", T)[0].kind, "recomecarConferencia");
});

test("conferência com ponto de partida errado: recomeçar compara com tudo o que está anotado", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc, mutate } = await import("../src/lib/store");
  const { todayISO } = await import("../src/lib/dates");
  const hoje = todayISO();
  await comPessoa(hoje, async () => {
    await runText("mercado 200", { source: "whatsapp", today: hoje });
    // banco: 3000 − 200 = 2800. Uma conferência antiga ficou com o ponto de partida 100 abaixo
    await mutate((d) => {
      d.saldos = [{ em: new Date(Date.now() - 60_000).toISOString(), saldo: 2700, recebido: 3000, pago: 200, guardado: 0, diferenca: null }];
    });
    const antes = await runText("saldo 2800", { source: "whatsapp", today: hoje });
    assert.match(antes.reply, /Diferença: \*R\$ 100,00\*/, antes.reply);

    const r = await runText("recomeçar conferência", { source: "whatsapp", today: hoje });
    assert.match(r.reply, /Recomecei a conferência/, r.reply);
    assert.match(r.reply, /desde dezembro|desde [a-zç]+/, r.reply);
    assert.equal((await readDoc()).saldos.length, 0);
    // nenhum ganho ou gasto mudou
    const d = await readDoc();
    assert.equal(d.bills.filter((b) => b.conta === "Mercado").length, 1);
    assert.equal(d.incomes.length, 1);

    const depois = await runText("saldo 2800", { source: "whatsapp", today: hoje });
    assert.match(depois.reply, /Bateu/, depois.reply);

    // desfazer volta as conferências antigas
    await runText("recomeçar conferência", { source: "whatsapp", today: hoje });
    await runText("desfazer", { source: "whatsapp", today: hoje });
    assert.equal((await readDoc()).saldos.length, 1);
  });
});

test("recomeçar sem nenhuma conferência explica o que fazer", async () => {
  const { runText } = await import("../src/lib/commands");
  const { todayISO } = await import("../src/lib/dates");
  const hoje = todayISO();
  await comPessoa(hoje, async () => {
    const r = await runText("recomeçar conferência", { source: "whatsapp", today: hoje });
    assert.match(r.reply, /Ainda não tem conferência/, r.reply);
  });
});

test("estorno que o Claude leu como gasto volta a ser entrada", async () => {
  const { estornoComoEntrada } = await import("../src/lib/commands");
  const { parseMessage } = await import("../src/lib/parser");
  const T = "2026-12-04";
  const pre = parseMessage("estorno uber 4,98\nuber 0,60 dia 01/12", T);
  const doClaude = [
    { kind: "gasto", valor: 4.98, descricao: "Estorno Uber", data: T, noCartao: false },
    { kind: "gasto", valor: 0.6, descricao: "Uber", data: "2026-12-01", noCartao: false },
  ] as const;
  const r = estornoComoEntrada([...doClaude] as never, pre);
  assert.deepEqual(r.map((i) => i.kind), ["recebimento", "gasto"]);
  assert.deepEqual(r[0], { kind: "recebimento", de: "Estorno (Uber)", valor: 4.98 });
  assert.equal((r[1] as { data: string }).data, "2026-12-01");

  // o Claude acertou: nada muda
  const certo = [{ kind: "recebimento", de: "Estorno Uber", valor: 4.98 }, doClaude[1]] as never;
  assert.deepEqual(estornoComoEntrada(certo, pre), certo);

  // a corrida e o estorno do mesmo valor: só o que sobrou vira entrada
  const pre2 = parseMessage("uber 4,98\nestorno uber 4,98", T);
  assert.deepEqual(pre2.map((i) => i.kind), ["gasto", "recebimento"]);
  const r2 = estornoComoEntrada([{ kind: "gasto", valor: 4.98, descricao: "Uber", data: T, noCartao: false }, { kind: "gasto", valor: 4.98, descricao: "Uber", data: T, noCartao: false }] as never, pre2);
  assert.deepEqual(r2.map((i) => i.kind).sort(), ["gasto", "recebimento"]);

  // sem estorno na mensagem: não mexe
  const semEstorno = [{ kind: "gasto", valor: 4.98, descricao: "Uber", data: T, noCartao: false }] as never;
  assert.deepEqual(estornoComoEntrada(semEstorno, parseMessage("uber 4,98", T)), semEstorno);
});

test("apagar um de dois gastos idênticos: vai o mais recente, sem perguntar qual", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { todayISO } = await import("../src/lib/dates");
  const hoje = todayISO();
  await comPessoa(hoje, async () => {
    // o mesmo gasto anotado duas vezes (por mensagens diferentes, em momentos diferentes)
    const { mutate } = await import("../src/lib/store");
    const { ops } = await import("../src/lib/repo");
    const { monthKeyOf } = await import("../src/lib/dates");
    await mutate((d) => {
      for (const valor of [4.98, 4.98, 12]) ops.addBill(d, { month: monthKeyOf(hoje), conta: "Uber", valor, dia: 1, pago: true, origem: "whatsapp", categoria: "Transporte" });
    });
    const ubers = () => readDoc().then((d) => d.bills.filter((b) => b.conta === "Uber"));
    const antes = await ubers();
    assert.equal(antes.filter((b) => b.valor === 4.98).length, 2);
    const r = await runText("apaga o uber de 4,98", { source: "whatsapp", today: hoje });
    assert.match(r.reply, /Apaguei o gasto \*Uber\* \(R\$ 4,98/, r.reply);
    assert.match(r.reply, /Eram 2 iguais: ficou 1/, r.reply);
    const depois = await ubers();
    assert.equal(depois.filter((b) => b.valor === 4.98).length, 1);
    assert.equal(depois.find((b) => b.valor === 4.98)!.id, Math.min(...antes.filter((b) => b.valor === 4.98).map((b) => b.id)));
    // diferentes continuam perguntando
    await mutate((d) => {
      for (const dia of [2, 3]) ops.addBill(d, { month: monthKeyOf(hoje), conta: "Uber", valor: 7, dia, pago: true, origem: "whatsapp", categoria: "Transporte" });
    });
    assert.match((await runText("apaga o uber de 7", { source: "whatsapp", today: hoje })).reply, /Achei mais de um/);
    // "apaga" nunca vira gasto (nem sem o Claude)
    assert.ok(!(await readDoc()).bills.some((b) => /apaga/i.test(b.conta)));
  });
});

test("duas corridas iguais: o toque duplo não anota em dobro, mas \"outro uber\" anota", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { todayISO } = await import("../src/lib/dates");
  const { parseMessage } = await import("../src/lib/parser");
  const hoje = todayISO();
  assert.equal((parseMessage("outro uber 4,98", hoje)[0] as { descricao: string }).descricao, "Uber");
  assert.equal((parseMessage("mais um uber 4,98", hoje)[0] as { descricao: string }).descricao, "Uber");
  assert.equal((parseMessage("uber 4,98 de novo", hoje)[0] as { descricao: string }).descricao, "Uber");
  assert.deepEqual(parseMessage("apaga o uber de 4,98", hoje), [{ kind: "apagar", alvo: null, descricao: "Uber", valor: 4.98, mes: null, dia: null }]);
  assert.deepEqual(parseMessage("exclui o ganho da Dock dia 5", hoje), [{ kind: "apagar", alvo: "ganho", descricao: "Dock", valor: null, mes: null, dia: 5 }]);
  assert.equal(parseMessage("apaga o último", hoje)[0].kind, "desfazer");
  await comPessoa(hoje, async () => {
    await runText("uber 4,98", { source: "whatsapp", today: hoje });
    const dobro = await runText("uber 4,98", { source: "whatsapp", today: hoje });
    assert.match(dobro.reply, /Já anotei esse agora há pouco/, dobro.reply);
    assert.match(dobro.reply, /\*outro uber 4,98\*/, dobro.reply);
    const outro = await runText("outro uber 4,98", { source: "whatsapp", today: hoje });
    assert.match(outro.reply, /Anotado/, outro.reply);
    const ubers = (await readDoc()).bills.filter((b) => b.conta === "Uber" && b.valor === 4.98);
    assert.equal(ubers.length, 2);
  });
});
