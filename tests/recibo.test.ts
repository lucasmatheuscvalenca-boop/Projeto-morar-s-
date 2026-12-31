// O cartãozinho da resposta: gasto, conta paga, recebido e guardado; no app desenhado, no WhatsApp em texto.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recibo-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-03";

test("o cartão em texto para o WhatsApp e as linhas que ele cobre", async () => {
  const { recibosWhatsApp, semLinhasDoRecibo } = await import("../src/lib/reciboTexto");
  const zap = recibosWhatsApp([{ tipo: "gasto", conta: "Uber", valor: 23.9, cat: "Transporte", como: "cartão Nubank", data: "2026-12-02" }]);
  assert.equal(zap, "✅ *Gasto anotado*\n> *Uber* · R$ 23,90\n> Transporte · cartão Nubank · 02/12");
  assert.match(recibosWhatsApp([{ tipo: "recebido", conta: "Salário", valor: 3000, cat: "Ganho", data: "2026-12-05", como: "agora recebido" }]), /\*Salário\* · \+R\$ 3\.000,00\n> agora recebido · 05\/12/);
  assert.match(recibosWhatsApp([{ conta: "A", valor: 1, cat: "Outros", data: T }, { conta: "B", valor: 2, cat: "Outros", data: T }]), /^✅ \*2 gastos anotados\*/);
  // lista confirmada (mais de 3): uma linha por lançamento, e o título não junta os tipos
  const lista = recibosWhatsApp([
    { conta: "Uber", valor: 4.98, cat: "Transporte", data: T },
    { tipo: "recebido", conta: "Rafael", valor: 100, cat: "Ganho", data: T },
    { conta: "Lanche", valor: 16, cat: "Alimentação", data: T },
    { conta: "Tapioca", valor: 16, cat: "Alimentação", data: T },
  ]);
  assert.equal(lista, "✅ *4 lançamentos anotados*\n> Uber · R$ 4,98\n> Rafael · +R$ 100,00\n> Lanche · R$ 16,00\n> Tapioca · R$ 16,00");
  assert.match(recibosWhatsApp([{ tipo: "paga", conta: "Luz", valor: 1, cat: "Contas", data: T }, { tipo: "recebido", conta: "B", valor: 2, cat: "Ganho", data: T }]), /^✅ \*2 lançamentos anotados\*/);
  const texto = "Anotado: *R$ 23,90* · Uber (Transporte) · no cartão\nNo cartão: entra na fatura, não soma duas vezes.\n\nPaga: *Luz* · R$ 186,40\nO valor cadastrado é R$ 180,00\n\nLivre no mês: *R$ 500,00*";
  assert.equal(semLinhasDoRecibo(texto), "O valor cadastrado é R$ 180,00\n\nLivre no mês: *R$ 500,00*");
});

test("na conversa: conta paga, recebido e guardado também saem com o cartão; no WhatsApp, em texto", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Rui", "rui", "senha-do-rui-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Previsto", valorRecebido: null, obs: null } as never);
      d.recurring.push({ id: 1, conta: "Luz", valor: 186.4, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 1 } as never);
    });
    const paga = await runText("paguei a luz", { source: "app", today: T });
    assert.match(paga.reply, /Paga: \*Luz\*/);
    let d = await readDoc();
    assert.deepEqual(d.conversa[d.conversa.length - 1].recibos?.map((x) => [x.tipo, x.conta, x.valor]), [["paga", "Luz", 186.4]]);
    const rec = await runText("recebi o salário", { source: "whatsapp", today: T });
    assert.match(rec.whatsapp ?? "", /^✅ \*Recebido\*\n> \*Salário\* · \+R\$ 3\.000,00/);
    assert.doesNotMatch(rec.whatsapp ?? "", /Recebido de \*Salário\*/, "a linha que o cartão cobre sai do texto");
    assert.match(rec.whatsapp ?? "", /Livre no mês/);
    assert.match(rec.reply, /Recebido de \*Salário\*/, "a resposta guardada na conversa continua inteira");
    const guard = await runText("guardei 300", { source: "app", today: T });
    assert.match(guard.reply, /Guardado: \*R\$ 300,00\*/);
    d = await readDoc();
    assert.deepEqual(d.conversa[d.conversa.length - 1].recibos?.map((x) => [x.tipo, x.valor]), [["guardado", 300]]);
  });
});

test("pagou só uma parte: o cartão não diz que a conta está paga", async () => {
  const { tituloRecibos } = await import("../src/lib/reciboTexto");
  const r = { tipo: "paga" as const, conta: "Condomínio", valor: 500, cat: "Casa", data: "2026-12-12" };
  assert.equal(tituloRecibos([{ ...r, como: "parte · faltam R$ 700,00" }]), "Parte da conta paga");
  // a faxina paga uma semana de cada vez, com o valor diferente do que está aqui
  assert.equal(tituloRecibos([{ ...r, como: "aqui era R$ 100,00 · faltam R$ 300,00" }]), "Parte da conta paga");
  assert.equal(tituloRecibos([{ ...r, como: "aqui era R$ 100,00" }]), "Conta paga");
  assert.equal(tituloRecibos([r]), "Conta paga");
  assert.equal(tituloRecibos([{ ...r, como: "aqui era R$ 600,00" }]), "Conta paga");
});
