// Voltar depois de parar: achar para onde foi o dinheiro primeiro, e o saldo do banco só no fim. Tudo inventado.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voltar-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

import { costumaTer, querVoltar } from "../src/lib/voltar";
import { addDays, todayISO } from "../src/lib/dates";

describe("voltar depois de parar", () => {
  test("os jeitos de dizer que voltou, e o que não é isso", () => {
    for (const t of ["voltei", "Voltei!", "oi, voltei", "parei de anotar", "esqueci de anotar esses dias", "fiquei 5 dias sem anotar", "fiquei uns dias sem anotar", "to sem anotar faz uns dias", "quero voltar a anotar", "como eu recomeço?", "por onde recomeço?"])
      assert.equal(querVoltar(t), true, t);
    for (const t of ["esqueci de anotar 30 do uber", "voltei de uber 25", "recomeçar a conferência", "quero voltar para casa", "gastei 40 no mercado", "não esqueci de anotar", "voltei\ngastei 30"])
      assert.equal(querVoltar(t), false, t);
  });

  test("o que a pessoa costuma ter e não apareceu nos dias parados", () => {
    const b = (conta: string, dia: number) => ({ month: "2026-12", conta, dia, valor: 20 }) as never;
    const bills = [b("iFood", 1), b("iFood", 2), b("iFood", 3), b("Uber", 1), b("Uber", 2), b("Uber", 3), b("Uber", 4), b("Mercado", 1), b("Mercado", 2), b("Uber", 9)];
    assert.deepEqual(costumaTer(bills, "2026-12-08", "2026-12-11"), ["iFood"], "o Uber apareceu no dia 9 e o mercado só tem duas vezes");
  });

  test("de ponta a ponta: a conversa ajuda a achar, confere com o banco e diz quanto ainda falta explicar", async () => {
    const { criarUsuario } = await import("../src/lib/usuarios");
    const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
    const { runText } = await import("../src/lib/commands");
    const { ops } = await import("../src/lib/repo");
    const T = todayISO();
    const r = await criarUsuario("Vera Teste", "verateste", "senha-de-teste-123");
    assert.ok(r.usuario, r.erro);
    await comUsuario(r.usuario!.id, async () => {
      await mutate((d) => {
        d.comecoFeito = addDays(T, -40);
        d.dicas = { vistas: [], desligadas: true };
        d.atividade.dias = { [addDays(T, -8)]: 2, [addDays(T, -6)]: 1 };
        ops.ensureMonth(d, T.slice(0, 7));
        ops.addIncome(d, { month: T.slice(0, 7), descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: 3000, obs: null } as never);
      });
      const volta = await runText("voltei", { source: "whatsapp", today: T });
      assert.match(volta.reply, /Ficaram \*5 dias\* sem anotar/);
      assert.ok(volta.reply.indexOf("extrato") < volta.reply.indexOf("saldo 1090"), "o saldo vem por último");
      assert.equal(volta.changed, false);

      const primeiro = await runText("gastei 25 no almoço", { source: "app", today: T });
      assert.match(primeiro.reply, /Ficaram 5 dias sem anotar\. Quer achar para onde foi/);
      const outro = await runText("gastei 12 na padaria", { source: "app", today: T });
      assert.doesNotMatch(outro.reply, /sem anotar/, "só na primeira do dia");

      await runText("saldo 2963", { source: "app", today: T });
      const conf = await runText("saldo 2763", { source: "app", today: T });
      assert.match(conf.reply, /Diferença: \*-?−?R\$ ?-?200,00/);
      const um = await runText("gastei 150 no mercado", { source: "app", today: T });
      assert.match(um.reply, /Ainda faltam \*R\$ 50,00\* para explicar/);
      const dois = await runText("gastei 50 na farmácia", { source: "app", today: T });
      assert.match(dois.reply, /está tudo explicado/);
      const tres = await runText("gastei 10 no café", { source: "app", today: T });
      assert.doesNotMatch(tres.reply, /explicar|explicado/, "a conta já fechou: não fala mais nisso");
      assert.ok((await readDoc()).saldos.length >= 2);
    });
  });
});
