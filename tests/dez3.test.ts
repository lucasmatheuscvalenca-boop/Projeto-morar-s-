// Correções de 3/12: a previsão do saldo não explode no começo do mês, o "por dia" e o resumo organizado
// (no WhatsApp, em cartão de imagem).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dez3-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-03";

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

test("Saldo até o fim do mês: uma viagem no dia 2 não vira um ritmo de centenas de reais por dia", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { projecaoSaldo } = await import("../src/lib/projecao");
  const { livreDoMes } = await import("../src/lib/diaADia");
  await comUsuario(await pessoa("Teo"), async () => {
    await mutate((d) => {
      d.comecoFeito = T;
      d.settings.comecoEm = "2026-12-01";
      d.months = [{ key: "2026-12", guardado: null }];
      d.incomes.push({ id: 900, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 6000, status: "Pendente", valorRecebido: null, obs: null, dia: 5 } as never);
      // um ganho sem dia marcado: entra na conta do livre, então entra na previsão (no fim do mês)
      d.incomes.push({ id: 901, month: "2026-12", descricao: "Freela", tipo: "Variável", valorSistema: null, ganhoManual: 800, status: "Pendente", valorRecebido: null, obs: null, dia: null } as never);
      d.recurring.push({ id: 902, conta: "Aluguel", valor: 1500, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 1 });
      d.bills.push({ id: 1, month: "2026-12", conta: "Passagem", valor: 1200, dia: 2, tipo: "Variável", pago: true, noCartao: false, origem: "app", createdAt: "2026-12-02T12:00:00Z", categoria: "Viagem" } as never);
      d.bills.push({ id: 2, month: "2026-12", conta: "Uber", valor: 30, dia: 3, tipo: "Variável", pago: true, noCartao: false, origem: "app", createdAt: "2026-12-03T12:00:00Z" } as never);
    });
    await runText("saldo 500", { source: "app", today: T });
    const d = await readDoc();
    const c = computeAll(datasetOf(d), T);
    const m = c.months.find((x) => x.key === "2026-12")!;
    const p = projecaoSaldo(c, m, d, T)!;
    const { livre } = livreDoMes(m);
    // livre = 6800 − 1500 − 1230 − 30% de 6800 (2040) = 2030; 28 dias depois de hoje
    assert.equal(livre, 2030);
    // o valor por dia é o mesmo do resto do app: conta com hoje (2030 em 29 dias)
    assert.equal(p.porDia, 70);
    // termina com o saldo de hoje + o que entra − o que vence − o livre gasto: 500 + 6800 − 1500 − 2030
    assert.equal(p.fim.saldo, 3770);
    assert.equal(p.negativoEm, null);
    assert.ok(p.dias.at(-1)!.eventos.some((e) => e.nome === "Freela (sem data)" && e.valor === 800));
    const r = await runText("como fica meu saldo até o fim do mês?", { source: "app", today: T });
    assert.match(r.reply, /Gastando só o livre \(R\$\s?70,00 por dia\), termina o mês com \*R\$\s?3\.770,00\*/);
  });
});

test("Saldo até o fim do mês: com o livre negativo, a previsão não inventa gasto por dia", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  const { projecaoSaldo } = await import("../src/lib/projecao");
  await comUsuario(await pessoa("Rui"), async () => {
    await mutate((d) => {
      d.comecoFeito = T;
      d.settings.comecoEm = "2026-12-01";
      d.months = [{ key: "2026-12", guardado: null }];
      d.incomes.push({ id: 900, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 1000, status: "Recebido", valorRecebido: 1000, obs: null, dia: 1 } as never);
      d.bills.push({ id: 1, month: "2026-12", conta: "Notebook", valor: 1400, dia: 2, tipo: "Variável", pago: true, noCartao: false, origem: "app", createdAt: "2026-12-02T12:00:00Z" } as never);
    });
    await runText("saldo 100", { source: "app", today: T });
    const d = await readDoc();
    const c = computeAll(datasetOf(d), T);
    const p = projecaoSaldo(c, c.months.find((x) => x.key === "2026-12")!, d, T)!;
    assert.equal(p.porDia, 0);
    assert.equal(p.fim.saldo, 100, "sem livre, o saldo fica como está");
  });
});

test("Resumo organizado: o livre, o por dia e três linhas; sem a meta de ganho confusa", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  await comUsuario(await pessoa("Ivo"), async () => {
    await mutate((d) => {
      d.comecoFeito = T;
      d.settings.comecoEm = "2026-12-01";
      d.months = [{ key: "2026-12", guardado: null }];
      d.incomes.push({ id: 900, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Pendente", valorRecebido: null, obs: null, dia: 5 } as never);
      d.recurring.push({ id: 902, conta: "Aluguel", valor: 1000, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 1 });
      d.bills.push({ id: 2, month: "2026-12", conta: "Mercado", valor: 200, dia: 3, tipo: "Variável", pago: true, noCartao: false, origem: "app", createdAt: "2026-12-03T12:00:00Z" } as never);
    });
    const app = await runText("resumo", { source: "app", today: T });
    // livre = 3000 − 1000 − 200 − 900 = 900; 29 dias contando hoje
    assert.match(app.reply, /^\*Dezembro 2026\* · faltam 29 dias\n\nLivre no mês: \*R\$\s?900,00\*\nR\$\s?31,03 por dia até o fim/);
    assert.match(app.reply, /\*Entra:\* R\$\s?3\.000,00\na receber R\$\s?3\.000,00/);
    assert.match(app.reply, /\*Contas e gastos:\* R\$\s?1\.200,00\na pagar R\$\s?1\.000,00/);
    assert.match(app.reply, /\*Guardar 30%:\* R\$\s?900,00\nguardado R\$\s?0,00 \(0%\)/);
    assert.doesNotMatch(app.reply, /preciso|dias úteis/);
    assert.equal(app.resumo, undefined, "no app não vai imagem");
    const zap = await runText("resumo", { source: "whatsapp", today: T });
    assert.equal(zap.resumo?.dados.valor, 900);
    assert.equal(zap.resumo?.legenda, "Livre no mês: *R$ 900,00* · R$ 31,03 por dia até o fim".replace(/ /g, " "));
    assert.match(zap.whatsapp!, /> \*Entra:\* R\$\s?3\.000,00\n> a receber/);
  });
});

test("Resumo no WhatsApp: vai o cartão em imagem com a legenda curta; se a imagem falhar, o texto organizado", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { mandarResposta } = await import("../src/lib/zapResposta");
  const { resumoPng } = await import("../src/lib/cartaoZap");
  const cfg = { token: "t", appSecret: null, phoneNumberId: "PN", wabaId: null, appId: null, allowedNumber: null, verifyToken: null, pin: null, apiVersion: "v21.0" };
  const enviados: any[] = [];
  let falhaUpload = false;
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/PN/media")) return falhaUpload ? new Response("{}", { status: 500 }) : new Response(JSON.stringify({ id: "MID" }), { status: 200 });
    if (u.endsWith("/PN/messages")) {
      enviados.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ messages: [{ id: "w" }] }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  try {
    await comUsuario(await pessoa("Ana"), async () => {
      await mutate((d) => {
        d.comecoFeito = T;
        d.months = [{ key: "2026-12", guardado: null }];
        d.incomes.push({ id: 900, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Pendente", valorRecebido: null, obs: null, dia: 5 } as never);
      });
      const r = await runText("resumo", { source: "whatsapp", today: T });
      await mandarResposta(cfg as never, "5500000000000", r);
      // o cartão em cima e os 3 botões embaixo, numa mensagem só
      assert.equal(enviados.length, 1);
      assert.equal(enviados[0].type, "interactive");
      assert.deepEqual(enviados[0].interactive.header, { type: "image", image: { id: "MID" } });
      assert.match(enviados[0].interactive.body.text, /^Livre no mês: \*R\$\s?2\.100,00\* · R\$\s?72,41 por dia até o fim$/);
      assert.deepEqual(enviados[0].interactive.action.buttons.map((b: any) => b.reply.title), ["Parcelo ou à vista?", "Quanto dá hoje?", "Ver tudo que eu faço"]);
      assert.equal(enviados[0].interactive.action.buttons.at(-1).reply.id, "cmd:ver tudo que você faz");
      // "quanto dá para gastar": o cartão do valor do dia, a frase do fim do mês e os botões
      const g = await runText("quanto dá para gastar hoje?", { source: "whatsapp", today: T });
      assert.equal(g.gastar?.cartao.porDia != null, true);
      assert.deepEqual(g.gastar?.cartao.hoje, { gasto: 0, passou: 0 });
      assert.equal(g.gastar?.legenda, "Faltam 29 dias para o mês acabar.");
      // "quanto posso gastar?": o valor por dia do mês (o mesmo número do resumo)
      const p = await runText("quanto posso gastar?", { source: "whatsapp", today: T });
      assert.equal(p.gastar?.cartao.hoje, undefined);
      assert.equal(p.gastar?.legenda, "Faltam 29 dias para o mês acabar.");
      assert.deepEqual(g.botoes?.map((b) => b.titulo), ["Parcelo ou à vista?", "Contas que faltam", "Ver tudo que eu faço"]);
      await mandarResposta(cfg as never, "5500000000000", g);
      assert.equal(enviados[1].type, "interactive");
      assert.equal(enviados[1].interactive.body.text, "Faltam 29 dias para o mês acabar.");
      enviados.length = 0;
      falhaUpload = true;
      await mandarResposta(cfg as never, "5500000000000", r);
      assert.equal(enviados[0].type, "interactive", "sem a imagem, o texto organizado com os botões");
      assert.match(enviados[0].interactive.body.text, /> \*Contas e gastos:\*/);
    });
  } finally {
    globalThis.fetch = original;
  }
  const png = await resumoPng({ mes: "Dezembro 2026", quando: "faltam 29 dias", rotulo: "Livre no mês", valor: 900, porDia: "R$ 31,03 por dia até o fim", barra: 0.8, linhas: [{ rotulo: "Entra", valor: 3000, sub: "a receber R$ 3.000,00" }, { rotulo: "Contas e gastos", valor: 1200, sub: "a pagar R$ 1.000,00" }, { rotulo: "Guardar 30%", valor: 900, sub: "guardado R$ 0,00 (0%)" }] });
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [640, 68 + 152 + 28 + 16 + 3 * 106 + 20]);
});
