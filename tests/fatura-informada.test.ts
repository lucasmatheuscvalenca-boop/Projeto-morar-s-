// A pessoa diz o valor da fatura do banco ("fatura de dezembro 1500") e depois apaga ou corrige compras que estavam
// nela. A fatura de verdade continua a mesma: o total fica o informado, a diferença vai para "Outras compras no
// cartão" e o livre de dezembro não muda. Antes, apagar as compras baixava a fatura e subia o livre. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fatura-informada-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const HOJE = "2026-12-10";
const compra = (id: number, data: string, conta: string, valor: number) => ({
  id, month: data.slice(0, 7), conta, tipo: "Variável" as const, dia: Number(data.slice(8, 10)), valor, pago: true, noCartao: true, forma: "credito", origem: "app", createdAt: `${data}T12:00:00.000Z`,
});
const espera = () => new Promise((r) => setTimeout(r, 5));

/** Cartão que fecha dia 5: as compras de novembro depois do dia 5 são pagas na fatura de dezembro. */
async function montar(nome: string, login: string, informar = true) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario(nome, login, "senha-fatura-informada-123");
  assert.ok(r.usuario, r.erro);
  const id = r.usuario!.id;
  const { comUsuario } = await import("../src/lib/store");
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.settings.cartao = { fechamento: 5, vencimento: 12, limite: null, desde: "2026-10-01" };
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [1, 2].map((i) => ({ id: i, month: i === 1 ? "2026-11" : "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: i, dia: 5 }));
      d.bills = [compra(1, "2026-11-12", "Farmácia Errada", 180.4), compra(2, "2026-11-20", "Padaria Errada", 95.25), compra(3, "2026-11-25", "Mercado", 300)];
      d.seq.income = 2;
      d.seq.bill = 3;
    });
    if (informar) {
      await espera();
      const a = await runText("fatura de dezembro 1500", { source: "app", today: HOJE });
      assert.match(a.reply, /1\.500,00/);
      await espera();
    }
  });
  return id;
}

async function numeros() {
  const { readDoc } = await import("../src/lib/store");
  const { computeAll, faturasDoCartao } = await import("../src/lib/finance");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const doc = await readDoc();
  const c = computeAll(doc as any, HOJE);
  const fatura = (faturasDoCartao(doc.bills as any, doc.settings.cartao as any).get("2026-12") ?? []).reduce((s, i) => s + i.valor, 0);
  return {
    livre: livreDoMes(c.months.find((m) => m.key === "2026-12")!).livre,
    fatura: Math.round(fatura * 100) / 100,
    outras: doc.bills.find((b: any) => b.conta === "Outras compras no cartão")?.valor ?? null,
    doc,
  };
}

test("apagar compras de uma fatura informada: a fatura continua 1.500 e o livre não muda; desfazer volta tudo", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { mudarCompra } = await import("../src/lib/compraNaFatura");
  const { ops } = await import("../src/lib/repo");
  const id = await montar("Pessoa Fatura", "pessoafatura");
  await comUsuario(id, async () => {
    const antes = await numeros();
    assert.equal(antes.fatura, 1500);
    assert.equal(antes.outras, 924.35);
    // como o botão Excluir do app: uma de cada vez, cada uma com o seu desfazer
    for (const bid of [1, 2]) await mutate((d: any) => ops.log(d, "app", "Conta apagada", mudarCompra(d, bid, null).undo));
    const depois = await numeros();
    assert.equal(depois.fatura, 1500, "a fatura continua a que a pessoa informou");
    assert.equal(depois.livre, antes.livre, "o livre de dezembro não mudou");
    assert.equal(depois.outras, 1200, "a diferença passou para Outras compras no cartão");
    assert.ok(!depois.doc.bills.some((b: any) => /Errada/.test(b.conta)), "as compras erradas saíram");

    await mutate((d: any) => ops.undoLast(d));
    const desfeito = await numeros();
    assert.ok(desfeito.doc.bills.some((b: any) => b.conta === "Padaria Errada"), "o desfazer devolve a compra");
    assert.equal(desfeito.outras, 1104.75, "e tira a diferença de Outras compras");
    assert.equal(desfeito.fatura, 1500);
  });
});

test("pelo WhatsApp, apagar avisa que a fatura informada continua; corrigir o valor no app também a mantém", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { mudarCompra } = await import("../src/lib/compraNaFatura");
  const id = await montar("Pessoa Zap Fatura", "pessoazapfatura");
  await comUsuario(id, async () => {
    const antes = await numeros();
    // sem o Claude, o leitor próprio procura no mês de hoje: a conversa é de novembro
    const a = await runText("apaga padaria errada", { source: "whatsapp", today: "2026-11-28" });
    assert.match(a.reply, /Apaguei/);
    assert.match(a.reply, /fatura de dezembro continua R\$\s?1\.500,00, o valor que você informou/);
    assert.match(a.reply, /O livre não mudou/);
    // o Mercado era 320, não 300 (como o Salvar da folha da compra)
    const r = await mutate((d: any) => mudarCompra(d, 3, { valor: 320 }));
    assert.deepEqual(r.mantidas, [{ mes: "2026-12", total: 1500 }]);
    const depois = await numeros();
    assert.equal(depois.fatura, 1500);
    assert.equal(depois.livre, antes.livre);
    assert.equal(depois.outras, Math.round((924.35 + 95.25 - 20) * 100) / 100);
  });
});

test("compra anotada depois de informar a fatura: apagar só desfaz a soma", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { mudarCompra } = await import("../src/lib/compraNaFatura");
  const { ops } = await import("../src/lib/repo");
  const id = await montar("Pessoa Depois", "pessoadepois");
  await comUsuario(id, async () => {
    const inicio = await numeros();
    let nova = 0;
    await mutate((d: any) => {
      ops.addBill(d, { month: "2026-12", conta: "Sapato", valor: 120, dia: 3, pago: true, noCartao: true, forma: "credito", origem: "app" });
      nova = d.seq.bill;
    });
    const somou = await numeros();
    assert.equal(somou.fatura, 1620, "a compra nova entrou somando na fatura de dezembro");
    await mutate((d: any) => mudarCompra(d, nova, null));
    const fim = await numeros();
    assert.equal(fim.fatura, 1500, "apagar volta a fatura ao valor informado, sem inflar Outras compras");
    assert.equal(fim.outras, inicio.outras);
    assert.equal(fim.livre, inicio.livre);
  });
});

test("sem fatura informada: apagar a compra muda a fatura e o livre, como antes", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { mudarCompra } = await import("../src/lib/compraNaFatura");
  const id = await montar("Pessoa Sem Informar", "pessoasem", false);
  await comUsuario(id, async () => {
    const antes = await numeros();
    assert.equal(antes.fatura, 575.65);
    const r = await mutate((d: any) => mudarCompra(d, 1, null));
    assert.deepEqual(r.mantidas, []);
    const depois = await numeros();
    assert.equal(depois.fatura, 395.25);
    assert.equal(Math.round((depois.livre - antes.livre) * 100) / 100, 180.4);
  });
});

test("fatura informada igual às compras (sem Outras compras): apagar uma continua com o valor informado", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { mudarCompra } = await import("../src/lib/compraNaFatura");
  const { ops } = await import("../src/lib/repo");
  const id = await montar("Pessoa Bate", "pessoabate", false);
  await comUsuario(id, async () => {
    await espera();
    const a = await runText("fatura de dezembro 575,65", { source: "app", today: HOJE });
    assert.match(a.reply, /Bate com as compras/);
    await espera();
    const antes = await numeros();
    assert.equal(antes.fatura, 575.65);
    assert.equal(antes.outras, null, "bateu: não há Outras compras");
    const r = await mutate((d: any) => mudarCompra(d, 2, null));
    assert.deepEqual(r.mantidas, [{ mes: "2026-12", total: 575.65 }]);
    const depois = await numeros();
    assert.equal(depois.fatura, 575.65, "a fatura continua a informada");
    assert.equal(depois.livre, antes.livre, "e o livre de dezembro não mudou");
    assert.equal(depois.outras, 95.25);
    // desfazer volta como estava: a compra de volta e sem Outras compras
    await mutate((d: any) => ops.log(d, "app", "Conta apagada", r.undo));
    await mutate((d: any) => ops.undoLast(d));
    const desfeito = await numeros();
    assert.equal(desfeito.outras, null);
    assert.equal(desfeito.fatura, 575.65);
  });
});

test("Outras compras chega a zero numa correção: a fatura informada continua segura depois", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { mudarCompra } = await import("../src/lib/compraNaFatura");
  const id = await montar("Pessoa Zero", "pessoazero");
  await comUsuario(id, async () => {
    const antes = await numeros();
    assert.equal(antes.outras, 924.35);
    // o Mercado era 1.224,35: as compras anotadas fecham os 1.500 e Outras compras some
    await mutate((d: any) => mudarCompra(d, 3, { valor: 1224.35 }));
    const meio = await numeros();
    assert.equal(meio.fatura, 1500);
    assert.equal(meio.outras, null);
    // apagar a padaria depois: a fatura continua 1.500 (antes caía para 1.404,75)
    await mutate((d: any) => mudarCompra(d, 2, null));
    const fim = await numeros();
    assert.equal(fim.fatura, 1500);
    assert.equal(fim.livre, antes.livre);
    assert.equal(fim.outras, 95.25);
  });
});

test("fatura informada antes de 20/12 (só a linha Outras compras): continua segura e ganha a marca", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { mudarCompra } = await import("../src/lib/compraNaFatura");
  const id = await montar("Pessoa Antiga", "pessoaantiga");
  await comUsuario(id, async () => {
    // como ficavam os dados antes: sem a marca guardada à parte
    await mutate((d: any) => {
      d.faturasInformadas = {};
    });
    const antes = await numeros();
    assert.equal(antes.fatura, 1500);
    await mutate((d: any) => mudarCompra(d, 1, null));
    const depois = await numeros();
    assert.equal(depois.fatura, 1500);
    assert.equal(depois.livre, antes.livre);
    assert.deepEqual(Object.values((depois.doc as any).faturasInformadas ?? {}).map((m: any) => m.valor), [1500]);
  });
});
