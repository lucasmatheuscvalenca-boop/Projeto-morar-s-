// Fechar o mês: "gastei todo o dinheiro de novembro, fiquei zerado" fecha novembro (não é o saldo do banco).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fechar-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const DEZ1 = "2026-12-01";
const MSG = "Gastei todo o dinheiro de novembro já que tinha livre e fiquei zerado, não sobrou nada do dinheiro livre para dezembro, e já podemos focar somente em dezembro que é amanhã";

/** Novembro com R$ 1.100 de livre: ganhou 3.000, gastou 1.000 e guardou os 30% (900). */
async function novembroComLivre(d: import("../src/lib/store").Doc) {
  const { ops } = await import("../src/lib/repo");
  ops.ensureMonth(d, "2026-11");
  ops.addIncome(d, { month: "2026-11", descricao: "Salário", tipo: "Outro", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null });
  ops.addBill(d, { month: "2026-11", conta: "Aluguel", valor: 1000, dia: 5, pago: true });
  ops.setGuardado(d, "2026-11", 900);
}

test("A mensagem de fechar o mês não vira saldo do banco", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  assert.deepEqual(parseMessage(MSG, "2026-11-30"), [{ kind: "fecharMes", mes: "2026-11" }]);
  assert.deepEqual(parseMessage("fecha o mês", DEZ1), [{ kind: "fecharMes", mes: null }]);
  assert.equal(parseMessage("a fatura fecha dia 5", DEZ1)[0].kind, "cartao");
  assert.equal(parseMessage("saldo 0", DEZ1)[0].kind, "saldo");
  const { mesParaFechar } = await import("../src/lib/fechar");
  assert.equal(mesParaFechar(DEZ1), "2026-11", "na primeira semana, fecha o mês que acabou");
  assert.equal(mesParaFechar("2026-11-30"), "2026-11");
});

test("Pela conversa: o livre que sobrou vira gasto não anotado e o mês fica zerado", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { livreQueSobrou } = await import("../src/lib/fechar");
  const r = await criarUsuario("Ivo", "ivo", "senha-do-ivo-1");
  await comUsuario(r.usuario!.id, async () => {
    await mutate(async (d) => {
      d.comecoFeito = DEZ1;
      // começou em novembro (sem isso, o dia de começo vem do relógio e novembro ficaria de fora)
      d.settings.comecoEm = "2026-11-01";
      await novembroComLivre(d);
    });
    const res = await runText(MSG, { source: "app", today: DEZ1 });
    assert.match(res.reply, /Fechei novembro: os \*R\$\s?1\.100,00\* que sobravam/);
    const d = await readDoc();
    assert.equal(d.saldos.length, 0, "não anotou saldo do banco");
    assert.equal(d.bills.find((b) => b.conta === "Gastos não anotados de novembro")?.valor, 1100);
    assert.equal(livreQueSobrou(d, "2026-11", DEZ1), 0);
  });
});

test("Pergunta no mês novo: gastei sem anotar, passou para o mês seguinte, ou está certo", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { fecharMes, marcarFechado, perguntarFechamento } = await import("../src/lib/fechar");
  const { ops } = await import("../src/lib/repo");
  const a = emptyDoc();
  await novembroComLivre(a);
  ops.ensureMonth(a, "2026-12");
  assert.deepEqual(perguntarFechamento(a, DEZ1), { mes: "2026-11", valor: 1100 });
  assert.equal(perguntarFechamento(a, "2026-12-15"), null, "só nos primeiros dias");
  // passou para dezembro: entra como ganho lá e o mês para de perguntar
  fecharMes(a, "2026-11", DEZ1, "sobra");
  assert.equal(a.incomes.find((i) => i.descricao === "Sobra de novembro")?.month, "2026-12");
  assert.equal(perguntarFechamento(a, DEZ1), null);
  // está certo assim: só para de perguntar
  const b = emptyDoc();
  await novembroComLivre(b);
  marcarFechado(b, "2026-11");
  assert.equal(perguntarFechamento(b, DEZ1), null);
  assert.equal(b.bills.length, 1);
});

test("Correção pontual: tira o saldo R$ 0 lido por engano e fecha novembro, uma vez só", async () => {
  const { emptyDoc } = await import("../src/lib/store");
  const { aplicarMigracoes, temMigracaoPendente } = await import("../src/lib/migracoes");
  const d = emptyDoc();
  await novembroComLivre(d);
  d.migracoes = ["2026-11-a-receber-para-dezembro"];
  d.saldos = [{ em: "2026-12-01T01:53:10.000Z", saldo: 0, recebido: 3000, pago: 1000, guardado: 900, diferenca: null }];
  assert.ok(temMigracaoPendente(d, DEZ1));
  aplicarMigracoes(d, DEZ1);
  assert.equal(d.saldos.length, 0);
  assert.equal(d.bills.find((b) => b.conta === "Gastos não anotados de novembro")?.valor, 1100);
  assert.match(d.conversa.at(-1)!.texto, /não era o saldo do banco/);
  assert.ok(d.actions.at(-1)?.undo?.length, "dá para desfazer");
  assert.ok(!temMigracaoPendente(d, DEZ1), "não roda de novo");
  // uma conferência de verdade, de outro dia, fica
  const e = emptyDoc();
  e.migracoes = ["2026-11-a-receber-para-dezembro"];
  e.saldos = [{ em: "2026-11-20T15:00:00.000Z", saldo: 0, recebido: 0, pago: 0, guardado: 0, diferenca: null }];
  aplicarMigracoes(e, DEZ1);
  assert.equal(e.saldos.length, 1);
});
