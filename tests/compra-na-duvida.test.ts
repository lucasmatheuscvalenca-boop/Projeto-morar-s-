// A pergunta da marca com o preço junto: "sofá de 2.890, dá?" é pergunta, não gasto. Dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "duvida-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

const T = "2026-12-12";
const MES = "2026-12";
let n = 0;

/** Pessoa de mentira com salário, contas fixas e dois cartões (Nubank fecha 26 e vence 3; Inter fecha 5 e vence 12). */
async function pessoa(fn: (h: { manda: (t: string, today?: string) => Promise<string>; faz: (it: unknown, today?: string) => Promise<string>; ler: () => Promise<any> }) => Promise<void>, prep?: (d: any) => void, cartoes = 2) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { ops } = await import("../src/lib/repo");
  const { runText, executarParaTeste } = await import("../src/lib/commands");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `duv${n}x`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01";
      d.settings.comecoEm = "2026-10-01";
      for (const k of ["2026-10", "2026-11", MES]) {
        ops.ensureMonth(d, k);
        // (o mês novo já copia o salário do anterior)
        d.incomes = d.incomes.filter((i: any) => i.month !== k);
        ops.addIncome(d, { month: k, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, dia: 5 } as never);
      }
      d.recurring.push({ id: 101, conta: "Aluguel", valor: 1300, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 1 }, { id: 102, conta: "Internet", valor: 100, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 15, ordem: 2 });
      for (const m of ["2026-10", "2026-11"]) for (const id of [101, 102]) d.recurringPaid.push({ recurringId: id, month: m, pago: true });
      if (cartoes >= 1) d.settings.cartao = { fechamento: 26, vencimento: 3, desde: "2026-10-01", nome: "Nubank" };
      if (cartoes >= 2) d.settings.cartoes = [{ id: "c2", nome: "Inter", fechamento: 5, vencimento: 12, desde: "2026-10-01" }];
      prep?.(d);
    });
    await fn({
      manda: async (t, today = T) => (await runText(t, { source: "app", today, hora: 12 } as never)).reply,
      faz: async (it, today = T) => {
        const x = (await executarParaTeste(it as never, today)) as string | { line: string };
        return typeof x === "string" ? x : x.line;
      },
      ler: readDoc as never,
    });
  });
}

const limpo = (t: string) => t.replace(/\n+/g, " / ");


describe("compra na dúvida", () => {
  test("com preço e pergunta: responde e não anota nada", async () => {
    for (const t of ["sofá de 2.890, dá?", "Meu banqueiro, sofá de 2.890, dá?", "pneu novo, 180. dá?", "geladeira nova, 3.500?", "tênis, 12x de 24,90?", "tênis de 240, posso?", "churrasco 380 cabe esse mês?", "sofá 2.890, dá", "quando dá pra comprar um sofá de 2.890?", "padaria 14?", "jantar 90, dá, banqueiro?"]) {
      await pessoa(async ({ manda, ler }) => {
        const r = await manda(t);
        const d = await ler();
        assert.equal(d.bills.length, 0, `${t}: ${limpo(r)}`);
        assert.equal(d.recurring.length, 2, `${t}: não cadastra conta`);
        assert.match(r, /cabe|dá à vista|aperta|em \d+x|^\*Dá[.,]|^\*Hoje não cabe:/i, `${t}: ${limpo(r)}`);
      }, undefined, 0);
    }
  });

  test("o que já foi gasto continua sendo anotado", async () => {
    for (const [t, v, nome] of [["padaria 14", 14, "Padaria"], ["gastei 30 no mercado?", 30, "Mercado"], ["pneu novo, 180.", 180, "Pneu novo"], ["meu banqueiro, padaria 14", 14, "Padaria"], ["Banqueiro, uber 18", 18, "Uber"], ["meu banqueiro 29,90", 29.9, "Meu banqueiro"], ["2 pizzas, 80", 80, "2 pizzas"], ["comprei 3 cervejas, 36", 36, "3 cervejas"]] as const) {
      await pessoa(async ({ manda, ler }) => {
        const r = await manda(t);
        const d = await ler();
        assert.deepEqual(d.bills.map((b: any) => [b.conta, b.valor]), [[nome, v]], `${t}: ${limpo(r)}`);
      }, undefined, 0);
    }
  });

  test("perguntado em áudio, com o preço falado, responde e não anota", async () => {
    const { lerCompraNaDuvida, semChamar } = await import("../src/lib/compraNaDuvida");
    for (const [t, preco, nome, vezes] of [
      ["Um tênis de trezentos reais. Dá pra gastar?", 300, "Tênis", null], ["Banqueiro, um tênis de trezentos reais. Dá pra gastar?", 300, "Tênis", null],
      ["Tênis de trezentos, dá?", 300, "Tênis", null], ["Esse tênis tá trezentos reais, dá pra gastar?", 300, "Tênis", null], ["esse tênis está 300, dá?", 300, "Tênis", null],
      ["Um sofá de dois mil e quinhentos reais em dez vezes, posso?", 2500, "Sofá", 10], ["Geladeira por três mil e duzentos reais, cabe esse mês?", 3200, "Geladeira", null],
      ["Uma pizza de sessenta reais, posso?", 60, "Pizza", null], ["O mercado deu cento e oitenta, dá?", 180, "Mercado", null], ["mercado deu 187,40, dá?", 187.4, "Mercado", null],
    ] as const) assert.deepEqual(lerCompraNaDuvida(semChamar(t), T), { tipo: "comprar", preco, descricao: nome, vezes }, t);
    for (const t of ["Gastei cinquenta reais no mercado", "paguei trezentos reais no tênis, pode?", "deu cinquenta reais no mercado", "mercado deu 187", "Comprei dois tênis de trezentos reais, dá?", "luz deu 187, dá?"]) assert.equal(lerCompraNaDuvida(t, T, ["Luz"]), null, t);
    await pessoa(async ({ manda, ler }) => {
      const r = await manda("Um tênis de trezentos reais. Dá pra gastar?");
      assert.match(limpo(r), /1\.100,00/); // 1.400 livres menos os 300
      assert.equal((await ler()).bills.length, 0, r);
      await manda("Gastei cinquenta reais no mercado");
      assert.deepEqual((await ler()).bills.map((b: any) => [b.conta, b.valor]), [["Mercado", 50]]);
    }, undefined, 0);
  });

  test("dois gastos na mesma linha continuam dois", async () => {
    const { parseMessage } = await import("../src/lib/parser");
    for (const t of ["mercado 180, uber 23", "uber 20, 30 na padaria", "20 no uber, 14 na padaria", "gastei 50 no mercado e 20 na farmácia", "15 uber, 30 ifood"]) assert.equal(parseMessage(t, T).length, 2, t);
  });

  test("conta do mês com interrogação não vira compra; pergunta com valor dentro não vira gasto", async () => {
    const { lerCompraNaDuvida, semChamar } = await import("../src/lib/compraNaDuvida");
    assert.equal(lerCompraNaDuvida("aluguel 1300?", T, ["Aluguel"]), null);
    assert.equal(lerCompraNaDuvida("a luz veio 210?", T), null);
    assert.equal(lerCompraNaDuvida("quem gastou 312 no mercado?", T), null);
    assert.equal(lerCompraNaDuvida("mercado 80\nuber 20?", T), null);
    assert.equal(semChamar("meu banqueiro"), "meu banqueiro");
    assert.equal(semChamar("Meu banqueiro, dá pra gastar?"), "dá pra gastar?");
    await pessoa(async ({ manda, ler }) => {
      await manda("quem gastou 312 no mercado?");
      assert.equal((await ler()).bills.length, 0);
    }, undefined, 0);
  });

  test("\"quero, posso?\" responde com o que dá hoje; a conversa guarda como a pessoa escreveu", async () => {
    await pessoa(async ({ manda, ler }) => {
      for (const t of ["quero, posso?", "trabalhei, mereço?"]) assert.match(await manda(t), /R\$/, t);
      await manda("Meu banqueiro, padaria 14");
      const c = (await ler()).conversa.filter((m: any) => m.de === "voce");
      assert.equal(c[c.length - 1].texto, "Meu banqueiro, padaria 14");
    }, undefined, 0);
  });
});
