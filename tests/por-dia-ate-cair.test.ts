// Até o próximo dinheiro cair, o "por dia" vem do que está na conta (menos as contas que vencem antes), não do livre
// do mês, que conta com o ganho que ainda não caiu. Depois que cai, volta o livre do mês. Dados fictícios.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "por-dia-"));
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
    return { d, c, m };
  });
}

test("com R$ 270 na conta e o dinheiro caindo dia 15: R$ 33,75 por dia até lá", async () => {
  const { apertoDoMes, projecaoSaldo } = await import("../src/lib/projecao");
  const { hojeDoMes, livreDoMes } = await import("../src/lib/diaADia");
  const { d, c, m } = await pessoa("caio", 270);
  // o livre do mês conta com os 5.000 do dia 15: dá muito mais por dia
  const mes = hojeDoMes(m, HOJE);
  assert.ok(mes.porDia > 100, `livre do mês por dia: ${mes.porDia} (livre ${livreDoMes(m).livre})`);
  const ap = apertoDoMes(c, m, d, HOJE);
  assert.ok(ap);
  assert.deepEqual({ porDia: ap!.porDia, ate: ap!.ate, entra: ap!.entra, dias: ap!.dias }, { porDia: 33.75, ate: 14, entra: 15, dias: 8 });
  const h = hojeDoMes(m, HOJE, undefined, ap);
  assert.equal(h.porDia, 33.75);
  assert.equal(h.limite, 33.75);
  assert.equal(h.entra, 15);
  // a previsão gasta esse valor até o dia 14 e não fica negativa antes de o dinheiro cair
  const p = projecaoSaldo(c, m, d, HOJE)!;
  assert.equal(p.negativoEm, null);
  assert.ok(p.dias.find((x) => x.dia === 14)!.saldo >= 0);
  assert.ok(p.dias.find((x) => x.dia === 15)!.saldo > 4000);
});

test("conta que vence antes do dinheiro cair sai do que dá por dia", async () => {
  const { apertoDoMes } = await import("../src/lib/projecao");
  const { d, c, m } = await pessoa("duda", 270, (doc, ops) => ops.addBill(doc, { month: "2026-12", conta: "Luz", dia: 10, valor: 110, pago: false } as never));
  const ap = apertoDoMes(c, m, d, HOJE)!;
  assert.equal(ap.disponivel, 160);
  assert.equal(ap.porDia, 20);
});

test("gasto de hoje: o limite do dia fica fixo e o por dia cai", async () => {
  const { apertoDoMes } = await import("../src/lib/projecao");
  const { hojeDoMes } = await import("../src/lib/diaADia");
  const { d, c, m } = await pessoa("eva", 270, (doc, ops) => ops.addBill(doc, { month: "2026-12", conta: "Padaria", dia: 7, valor: 20, pago: true } as never));
  // a conferência foi depois do gasto (os 270 já estão sem ele): o limite de hoje conta com ele (290 / 8 dias)
  // e o por dia de agora é o que sobrou (270 / 8)
  const h = hojeDoMes(m, HOJE, undefined, apertoDoMes(c, m, d, HOJE));
  assert.equal(h.limite, 36.25);
  assert.equal(h.gasto, 20);
  assert.equal(h.porDia, 33.75);
});

test("com dinheiro de sobra na conta, nada muda", async () => {
  const { apertoDoMes } = await import("../src/lib/projecao");
  const folgado = await pessoa("gil", 6000);
  assert.equal(apertoDoMes(folgado.c, folgado.m, folgado.d, HOJE), null);
});

test("sem conferência com o banco: parte do que já entrou, menos o que saiu e a parte de guardar de cada valor", async () => {
  const { apertoDoMes, projecaoSaldo } = await import("../src/lib/projecao");
  const { hojeDoMes } = await import("../src/lib/diaADia");
  // entrou 2.000, saiu 1.500 de aluguel; a meta de guardar (30%) separa 600 dos 2.000: não sobra para o dia a dia
  const semFolga = await pessoa("fabi", null);
  assert.equal(apertoDoMes(semFolga.c, semFolga.m, semFolga.d, HOJE)!.porDia, 0);
  // com a meta em 10%: 2.000 - 1.500 - 200 = 300 para 8 dias, até o dia 15
  const p = await pessoa("ivo", null, (d) => { d.settings.metaGuardar = 0.1; });
  const ap = apertoDoMes(p.c, p.m, p.d, HOJE)!;
  assert.deepEqual({ porDia: ap.porDia, disponivel: ap.disponivel, entra: ap.entra, dias: ap.dias }, { porDia: 37.5, disponivel: 300, entra: 15, dias: 8 });
  assert.equal(hojeDoMes(p.m, HOJE, undefined, ap).porDia, 37.5);
  // a previsão do saldo dia a dia continua precisando da conferência com o banco
  assert.equal(projecaoSaldo(p.c, p.m, p.d, HOJE), null);
});

test("sem conferência e sem nada marcado como recebido no mês: vale o livre do mês", async () => {
  const { apertoDoMes } = await import("../src/lib/projecao");
  const p = await pessoa("jade", null, (d) => { for (const i of d.incomes) if (i.descricao === "Salário") i.status = "Pendente"; });
  assert.equal(apertoDoMes(p.c, p.m, p.d, HOJE), null);
});

test("as mensagens: hoje, resumo e o aviso da manhã falam até o dinheiro cair", async () => {
  const { apertoDoMes } = await import("../src/lib/projecao");
  const { hojeTexto } = await import("../src/lib/commands");
  const { dadosResumo } = await import("../src/lib/resumoMes");
  const { escolherLembrete } = await import("../src/lib/lembretes");
  const { d, c, m } = await pessoa("hugo", 270);
  const ap = apertoDoMes(c, m, d, HOJE);
  assert.match(hojeTexto(m, HOJE, ap), /Para hoje dá \*R\$ 33,75\*/);
  assert.match(hojeTexto(m, HOJE, ap), /Até o dinheiro cair \(dia 15\), conto só o que está na conta/);
  assert.equal(dadosResumo(m, 0.3, HOJE, ap).porDia, "R$ 33,75 por dia até o dinheiro cair (dia 15)");
  const l = escolherLembrete(c, { ...d, atividade: { ...d.atividade, dias: { "2026-12-06": 1 } } }, HOJE, 8);
  assert.match(l.payload?.body ?? "", /Hoje você pode gastar até R\$ 33,75\..*Até o dinheiro cair \(dia 15\)/);
});
