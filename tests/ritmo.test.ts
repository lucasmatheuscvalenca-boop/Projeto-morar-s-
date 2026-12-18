// Avisos de ritmo: o puxão de orelha quando o gasto de hoje passa do valor do dia e o elogio quando fica dentro.
// Dados fictícios: entrou 2.000, saiu 1.500 de aluguel, 5.000 caem dia 15; meta de guardar 10%.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ritmo-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("sem rede nos testes"); }) as typeof fetch;

const HOJE = "2026-12-07";

/** Uma pessoa com 2.000 recebidos, 5.000 para cair dia 15 e o banco mostrando `saldo` hoje. */
async function pessoa(login: string, saldo: number | null, extra?: (d: any, ops: any) => void) {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops, datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const r = await criarUsuario(login, login, "senha-de-teste-123");
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2000, status: "Recebido", valorRecebido: null, obs: null } as never);
      ops.addIncome(d, { month: "2026-12", descricao: "Cliente A", tipo: "Fixo", dia: 15, valorSistema: null, ganhoManual: 5000, status: "Pendente", valorRecebido: null, obs: null } as never);
      ops.addBill(d, { month: "2026-12", conta: "Aluguel", dia: 3, valor: 1500, pago: true } as never);
      ops.addBill(d, { month: "2026-12", conta: "Parcela", dia: 15, valor: 200, pago: false } as never);
      extra?.(d, ops);
      if (saldo != null) {
        const c = computeAll(datasetOf(d), HOJE);
        const { totaisDoApp } = require("../src/lib/saldo");
        d.saldos = [{ em: new Date().toISOString(), saldo, ...totaisDoApp(c), diferenca: null }];
      }
    });
    const d = await readDoc();
    const c = computeAll(datasetOf(d), HOJE);
    const m = c.months.find((v) => v.key === "2026-12")!;
    return { d, c, m, id: r.usuario!.id };
  });
}


const meta10 = (d: any) => { d.settings.metaGuardar = 0.1; };
const gasto = (valor: number) => (d: any, ops: any) => { meta10(d); ops.addBill(d, { month: "2026-12", conta: "Mercado", dia: 7, valor, pago: true } as never); };

test("gastou 100 com 37,50 por dia: avisa quando o dinheiro acaba e quanto dá segurando", async () => {
  const { ritmoDoDia } = await import("../src/lib/ritmo");
  const { apertoDoMes } = await import("../src/lib/projecao");
  const { c, m, d } = await pessoa("ana", null, gasto(100));
  const r = ritmoDoDia(m, HOJE, apertoDoMes(c, m, d, HOJE))!;
  assert.equal(r.tipo, "acima");
  assert.equal(r.texto, "Hoje já saíram R$ 100,00: R$ 62,50 acima do valor do dia (R$ 37,50). Se continuar nesse ritmo, você fica sem ter o que gastar a partir do dia 10/12, 5 dias antes de o próximo dinheiro cair (dia 15). Segurando, ainda dá R$ 28,57 por dia a partir de amanhã.");
  // o card do WhatsApp: o que passou em destaque, os dias de hoje até o dinheiro cair e o por dia na faixa
  const k = r.cartao;
  assert.equal(k.valor, "R$ 62,50");
  assert.deepEqual(k.dias.map((x) => `${x!.dia}${x!.estado}`), ["7ok", "8ok", "9ok", "10sem", "11sem", "12sem", "13sem", "14sem", "15cai"]);
  assert.equal(k.texto, "Se continuar nesse ritmo, você fica sem ter o que gastar a partir do dia 10/12, 5 dias antes de o próximo dinheiro cair (dia 15).");
  assert.deepEqual(k.faixa, { rotulo: "Segurando, por dia a partir de amanhã", valor: "R$ 28,57" });
  const { ritmoPng, avisoPng } = await import("../src/lib/cartaoZap");
  assert.equal((await ritmoPng(k)).subarray(1, 4).toString(), "PNG");
  assert.equal((await avisoPng({ tag: "LEMBRETE", titulo: "Dentista amanhã, 14h", corpo: "Você pediu para avisar na véspera." })).subarray(1, 4).toString(), "PNG");
});

test("gastou tudo o que tinha até o dinheiro cair: diz que não sobra nada", async () => {
  const { ritmoDoDia } = await import("../src/lib/ritmo");
  const { apertoDoMes } = await import("../src/lib/projecao");
  const { c, m, d } = await pessoa("bia", null, gasto(300));
  const r = ritmoDoDia(m, HOJE, apertoDoMes(c, m, d, HOJE))!;
  assert.match(r.texto, /Com isso não sobra nada para gastar até o próximo dinheiro cair \(dia 15\): são 7 dias\./);
});

test("gastou 20: elogio com os dias que faltam e para quanto sobe o valor do dia", async () => {
  const { ritmoDoDia } = await import("../src/lib/ritmo");
  const { apertoDoMes } = await import("../src/lib/projecao");
  const { c, m, d } = await pessoa("caio", null, gasto(20));
  const r = ritmoDoDia(m, HOJE, apertoDoMes(c, m, d, HOJE))!;
  assert.equal(r.tipo, "dentro");
  assert.equal(r.texto, "Hoje saíram R$ 20,00 de R$ 37,50 do dia. Você está dentro do esperado. Faltam 8 dias para o próximo dinheiro cair (dia 15), e aí o seu valor por dia sobe para R$ 252,94. Mantenha o ritmo.");
  assert.equal(r.cartao.texto, "Você está dentro do esperado. Faltam 8 dias para o próximo dinheiro cair (dia 15). Mantenha o ritmo.");
  assert.deepEqual(r.cartao.faixa, { rotulo: "Depois do dia 15, por dia", valor: "R$ 252,94" });
  assert.ok(r.cartao.dias.every((x) => x && x.estado !== "sem") && r.cartao.dias.length === 9);
  // sem nada anotado hoje não há elogio (o fechamento cobra a anotação)
  const vazio = await pessoa("dani", null, meta10);
  assert.equal(ritmoDoDia(vazio.m, HOJE, apertoDoMes(vazio.c, vazio.m, vazio.d, HOJE), false), null);
});

test("quem recebe uma vez só e está folgado: o ritmo olha o mês inteiro", async () => {
  const { ritmoDoDia } = await import("../src/lib/ritmo");
  const { c, m, d } = await pessoa("edu", null, (doc, ops) => {
    meta10(doc);
    for (const i of doc.incomes) if (i.descricao === "Cliente A") i.status = "Recebido";
    ops.addBill(doc, { month: "2026-12", conta: "Mercado", dia: 7, valor: 50, pago: true } as never);
  });
  const { apertoDoMes } = await import("../src/lib/projecao");
  const r = ritmoDoDia(m, HOJE, apertoDoMes(c, m, d, HOJE))!;
  assert.equal(r.tipo, "dentro");
  assert.match(r.texto, /Faltam 24 dias para o mês fechar e ainda dá R\$ [\d.,]+ por dia\. Mantenha o ritmo\./);
});

test("na conversa: o puxão entra na resposta uma vez por dia; o elogio sai no fechamento", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { elogioDoDia } = await import("../src/lib/ritmo");
  const p = await pessoa("felix", null, meta10);
  const id = p.id;
  await comUsuario(id, async () => {
    const a = await runText("gastei 100 no mercado", { source: "app", today: HOJE });
    assert.match(a.reply, /Atenção: Hoje já saíram R\$ 100,00: R\$ 62,50 acima do valor do dia/);
    const b = await runText("gastei 10 na padaria", { source: "app", today: HOJE });
    assert.doesNotMatch(b.reply, /Atenção: Hoje já saíram/);
    assert.ok((await readDoc()).sent.includes(`ritmo:acima:${HOJE}`));
    // levou o puxão hoje: sem elogio no fechamento
    assert.equal(await elogioDoDia(HOJE, true), null);
  });
  const q = await pessoa("guido", null, meta10);
  await comUsuario(q.id, async () => {
    const a = await runText("gastei 20 no mercado", { source: "app", today: HOJE });
    assert.doesNotMatch(a.reply, /Atenção: Hoje/);
    assert.match((await elogioDoDia(HOJE, true)) ?? "", /^Você está dentro do esperado\. Faltam 8 dias para o próximo dinheiro cair \(dia 15\)/);
    const { rodarLembretes } = await import("../src/lib/lembretes");
    await (await import("../src/lib/store")).mutate((d) => { d.atividade.dias[HOJE] = 1; });
    const f = await rodarLembretes({ hoje: HOJE, hora: 22, simular: true });
    assert.match(f.enviado ?? "", /Fechamento do dia — Hoje: R\$ 20,00 em gastos.*Você está dentro do esperado\..*Mantenha o ritmo\.$/);
  });
});
