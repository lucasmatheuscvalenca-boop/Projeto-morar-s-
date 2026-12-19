// Compra no cartão feita depois de a fatura fechar é paga no mês seguinte: apagar uma compra de novembro mexe
// na fatura (e no livre) de dezembro, não no de novembro. O app e a conversa agora dizem isso. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { computeAll, DEFAULT_SETTINGS, faturaDaCompra, listaCartoes, textoDaFatura, type Bill, type Dataset } from "../src/lib/finance";
import { livreDoMes } from "../src/lib/diaADia";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fatura-outro-mes-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
// nada sai para a rede
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

// cartão que fecha dia 5 e vence dia 12: compra até o dia 4 cai na fatura do mesmo mês; do dia 5 em diante, na do mês seguinte
const CARTAO = { fechamento: 5, vencimento: 12, limite: null, desde: "2026-10-01" };

const inc = (id: number, month: string, descricao: string, valor: number) => ({
  id, month, descricao, tipo: "Fixo" as const, valorSistema: null, ganhoManual: valor, status: "Pendente" as const, valorRecebido: null, obs: null, auto: false, ordem: id, dia: 5,
});
const noCartao = (id: number, data: string, conta: string, valor: number, extra: Partial<Bill> = {}): Bill => ({
  id, month: data.slice(0, 7), conta, tipo: "Variável", dia: Number(data.slice(8, 10)), valor, pago: true, noCartao: true, forma: "credito", origem: "app", createdAt: `${data}T12:00:00.000Z`, ...extra,
});

const compras = () => [
  noCartao(1, "2026-11-02", "Padaria", 30), // antes de fechar: fatura de novembro
  noCartao(2, "2026-11-10", "Farmácia", 92.96), // depois de fechar: fatura de dezembro
  noCartao(3, "2026-12-03", "Mercado", 200), // fatura de dezembro
];

test("faturaDaCompra: diz em qual fatura cada compra é paga", () => {
  const cartoes = listaCartoes({ cartao: CARTAO });
  const [padaria, farmacia] = compras();
  assert.deepEqual(faturaDaCompra(padaria, cartoes), { primeira: "2026-11", ultima: "2026-11" });
  assert.deepEqual(faturaDaCompra(farmacia, cartoes), { primeira: "2026-12", ultima: "2026-12" });
  // parcelada em 3: dezembro, janeiro e fevereiro
  const tenis = noCartao(9, "2026-11-10", "Tênis", 300, { parcelas: 3 });
  assert.deepEqual(faturaDaCompra(tenis, cartoes), { primeira: "2026-12", ultima: "2027-02" });
  assert.equal(textoDaFatura(faturaDaCompra(farmacia, cartoes)!), "fatura de dezembro");
  assert.equal(textoDaFatura(faturaDaCompra(tenis, cartoes)!), "faturas de dezembro a fevereiro");
  // fora do cartão, sem cartão cadastrado ou antes de o cartão estar no app: nenhuma
  assert.equal(faturaDaCompra({ ...farmacia, noCartao: false }, cartoes), null);
  assert.equal(faturaDaCompra(farmacia, []), null);
  assert.equal(faturaDaCompra(noCartao(8, "2026-09-20", "Antiga", 50), cartoes), null);
});

test("apagar uma compra de novembro que é paga em dezembro: muda o livre de dezembro e não o de novembro", () => {
  const ds = (bills: Bill[]): Dataset =>
    ({
      months: ["2026-11", "2026-12"].map((key) => ({ key, guardado: null })),
      incomes: [inc(1, "2026-11", "Salário", 3000), inc(2, "2026-12", "Salário", 3000)],
      recurring: [], recurringPaid: [], bills, holidays: [],
      settings: { ...DEFAULT_SETTINGS, cartao: CARTAO },
      faturasPagas: {}, faturasParciais: {},
    }) as Dataset;
  const T = "2026-12-12";
  const antes = computeAll(ds(compras()), T);
  const depois = computeAll(ds(compras().filter((b) => b.id !== 2)), T);
  const livre = (c: typeof antes, k: string) => livreDoMes(c.months.find((m) => m.key === k)!).livre;
  assert.equal(livre(depois, "2026-11"), livre(antes, "2026-11"), "novembro não muda: a farmácia não estava na fatura de novembro");
  assert.equal(Math.round((livre(depois, "2026-12") - livre(antes, "2026-12")) * 100) / 100, 92.96, "dezembro sobe o valor da farmácia");
});

test("conversa: apagar a compra diz que ela estava na fatura de dezembro e mostra dezembro", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Pessoa Fatura", "pessoafatura", "senha-pessoa-fatura-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.settings.cartao = CARTAO;
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [inc(1, "2026-11", "Salário", 3000), inc(2, "2026-12", "Salário", 3000)];
      d.bills = compras();
      d.seq.income = 2;
      d.seq.bill = 3;
    });
    const T = "2026-11-20";
    const res = await runText("apaga a farmácia de 92,96", { source: "app", today: T });
    assert.match(res.reply, /Apaguei o gasto \*Farmácia\*/, res.reply);
    assert.match(res.reply, /estava na fatura de dezembro/, res.reply);
    assert.match(res.reply, /livre de dezembro/, res.reply);
    // o cartão de baixo mostra dezembro, o mês que mudou (não novembro, que ficou igual)
    assert.match(res.reply, /Previsto para dezembro: \*R\$\s1\.900,00\*/, res.reply);
    assert.ok(!(await readDoc()).bills.some((b) => b.id === 2), "a compra saiu");

    // a padaria (fatura do próprio mês) continua com a resposta de sempre
    const res2 = await runText("apaga a padaria de 30", { source: "app", today: T });
    assert.match(res2.reply, /Apaguei o gasto \*Padaria\*/, res2.reply);
    assert.doesNotMatch(res2.reply, /fatura de/, res2.reply);
  });
});
