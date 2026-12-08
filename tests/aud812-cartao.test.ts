// Auditoria de 8/12 (cartão, previsão da fatura, fatura paga em partes, fechamento da semana, período longo, apelido
// e o cartão que fecha dia 30 em fevereiro): cada erro encontrado vira um teste. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { computeAll, DEFAULT_SETTINGS, type Dataset } from "../src/lib/finance";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud812-cartao-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
// nada sai para a rede
globalThis.fetch = (async () => {
  throw new Error("rede bloqueada no teste");
}) as typeof fetch;

let n = 0;
async function comPessoa<R>(prep: (d: any) => void, fn: () => Promise<R>): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  n++;
  const r = await criarUsuario(`Pessoa ${n}`, `pessoa${n}`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      prep(d);
    });
    return fn();
  });
}

const inc = (id: number, month: string, descricao: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month, descricao, tipo: "Fixo" as const, valorSistema: null, ganhoManual: valor, status: "Pendente" as const, valorRecebido: null, obs: null, auto: false, ordem: id, ...extra,
});
const rec = (id: number, conta: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, conta, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa" as const, dia: 10, ordem: id, ...extra,
});
const bill = (id: number, data: string, conta: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month: data.slice(0, 7), conta, tipo: "Variável" as const, dia: Number(data.slice(8, 10)), valor, pago: true, noCartao: false, origem: "app", createdAt: `${data}T12:00:00.000Z`, ...extra,
});
const noCartao = (id: number, data: string, conta: string, valor: number, extra: Record<string, unknown> = {}) => bill(id, data, conta, valor, { noCartao: true, forma: "credito", ...extra });

function dataset(extra: Partial<Dataset>): Dataset {
  return {
    months: ["2026-11", "2026-12", "2027-01", "2027-02"].map((key) => ({ key, guardado: null })),
    incomes: [],
    recurring: [],
    recurringPaid: [],
    bills: [],
    holidays: [],
    settings: { ...DEFAULT_SETTINGS },
    faturasPagas: {},
    faturasParciais: {},
    ...extra,
  } as Dataset;
}
const mesDe = (ds: Dataset, key: string, hoje: string) => computeAll(ds, hoje).months.find((m) => m.key === key)!;

// ───────── 1. "paguei a fatura" com a previsão "Cartão de crédito" na lista ─────────

const comPrevisao = (d: any) => {
  d.incomes = [inc(1, "2027-01", "Salário", 3000, { dia: 5, status: "Recebido" })];
  d.recurring = [rec(1, "Cartão de crédito", 650, { dia: 2 }), rec(2, "Aluguel", 900, { dia: 10 })];
  d.bills = [noCartao(11, "2026-12-12", "Hospedagem", 120)];
  d.seq.income = 1;
  d.seq.recurring = 2;
  d.seq.bill = 11;
  // o cartão vale desde 10/12: a fatura de janeiro é a primeira que o app conhece (a previsão ainda conta o resto)
  d.settings.cartao = { fechamento: 26, vencimento: 2, limite: null, desde: "2026-12-10" };
};

test("#1 'paguei a fatura' com a previsão na lista: paga a fatura de verdade, e o mês não conta as duas", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { readDoc } = await import("../src/lib/store");
  const T = "2027-01-02";
  await comPessoa(comPrevisao, async () => {
    const antes = (await getComputed(T)).c.months.find((m) => m.key === "2027-01")!;
    assert.equal(antes.recorrentes.find((r) => r.recurring.conta === "Cartão de crédito")?.valor, 530, "a previsão conta o resto (650 − 120)");
    const r = await runText("paguei a fatura", { source: "app", today: T });
    assert.match(r.reply, /Paga: \*Fatura do cartão\* · R\$\s120,00/, r.reply);
    const d = await readDoc();
    assert.equal(d.faturasPagas["2027-01"], true);
    assert.equal(d.recurringPaid.length, 0, "a previsão não fica marcada como paga");
    const jan = (await getComputed(T)).c.months.find((m) => m.key === "2027-01")!;
    assert.equal(jan.contas, 1020, "120 da fatura + 900 do aluguel");
    assert.equal(jan.pago, 120);
  });
});

test("#1 marcar a previsão como paga na tela: paga a fatura de verdade daquele mês", async () => {
  const { getComputed, ops } = await import("../src/lib/repo");
  const { mutate, readDoc } = await import("../src/lib/store");
  const T = "2027-01-02";
  await comPessoa(comPrevisao, async () => {
    await mutate((d) => {
      ops.pagarFixa(d, 1, "2027-01", true);
    });
    const d = await readDoc();
    assert.equal(d.faturasPagas["2027-01"], true);
    assert.equal(d.recurringPaid.length, 0);
    assert.equal((await getComputed(T)).c.months.find((m) => m.key === "2027-01")!.contas, 1020);
    // uma conta fixa comum continua sendo marcada como sempre
    await mutate((dd) => {
      ops.pagarFixa(dd, 2, "2027-01", true);
    });
    assert.deepEqual((await readDoc()).recurringPaid.map((p) => [p.recurringId, p.month, p.pago]), [[2, "2027-01", true]]);
  });
});

test("#1 sem fatura de verdade no mês, a previsão é marcada como paga (como antes)", async () => {
  const { ops } = await import("../src/lib/repo");
  const { mutate, readDoc } = await import("../src/lib/store");
  await comPessoa(comPrevisao, async () => {
    // fevereiro não tem compra no cartão: só a previsão
    await mutate((d) => {
      ops.pagarFixa(d, 1, "2027-02", true);
    });
    const d = await readDoc();
    assert.equal(d.faturasPagas["2027-02"], undefined);
    assert.deepEqual(d.recurringPaid.map((p) => [p.recurringId, p.month, p.pago]), [[1, "2027-02", true]]);
  });
});

// ───────── 2. fatura paga em parte: o saldo dia a dia não tira a parte paga de novo ─────────

test("#2 saldo dia a dia: a parte da fatura já paga não sai de novo no dia em que ela vence", async () => {
  const { projecaoSaldo } = await import("../src/lib/projecao");
  const HOJE = "2026-12-07";
  const base = (parcial: number) => {
    const ds = dataset({
      incomes: [inc(1, "2026-12", "Salário", 3000, { dia: 20 })],
      bills: [noCartao(1, "2026-11-10", "Notebook", 1000)],
      settings: { ...DEFAULT_SETTINGS, cartao: { fechamento: 3, vencimento: 10, limite: null, desde: "2026-11-01" } },
      faturasParciais: parcial ? { "2026-12": parcial } : {},
    });
    const c = computeAll(ds, HOJE);
    const m = c.months.find((x) => x.key === "2026-12")!;
    const doc = { saldos: [{ em: "2026-12-07T09:00:00.000Z", saldo: 1200, recebido: 0, pago: 0, guardado: 0, diferenca: null }], settings: ds.settings, emprestimos: [] };
    return projecaoSaldo(c, m, doc as never, HOJE)!;
  };
  const semParte = base(0);
  const comParte = base(300);
  // pagou 300 antes: a conta tem 900 e, no dia 10, saem os 700 que faltam (não os 1.000 de novo)
  assert.equal(comParte.base, 900);
  const dia10 = (p: typeof comParte) => p.dias.find((x) => x.dia === 10)!;
  assert.deepEqual(dia10(comParte).eventos.map((e) => e.valor), [-700]);
  assert.equal(dia10(comParte).saldo, dia10(semParte).saldo, "pagar uma parte antes não muda o saldo depois do vencimento");
  assert.equal(comParte.aperto?.porDia, semParte.aperto?.porDia);
});

test("#2 'quais contas faltam pagar' mostra só o que falta da fatura paga em parte", async () => {
  const { runText } = await import("../src/lib/commands");
  const T = "2026-12-07";
  await comPessoa(
    (d) => {
      d.incomes = [inc(1, "2026-12", "Salário", 3000, { dia: 20 })];
      d.recurring = [rec(1, "Internet", 100, { dia: 20 })];
      d.bills = [noCartao(1, "2026-11-10", "Notebook", 1000)];
      d.seq.income = 1;
      d.seq.recurring = 1;
      d.seq.bill = 1;
      d.settings.cartao = { fechamento: 3, vencimento: 10, limite: null, desde: "2026-11-01" };
      d.faturasParciais = { "2026-12": 300 };
    },
    async () => {
      const r = await runText("quais contas faltam pagar?", { source: "app", today: T });
      assert.match(r.reply, /Fatura do cartão: R\$\s700,00/, r.reply);
      assert.match(r.reply, /Total \*R\$\s800,00\*/, r.reply);
    },
  );
});

// ───────── 3. "paguei a fatura de 650" com a deste mês já paga ─────────

const comFaturaPaga = (d: any) => {
  d.incomes = [inc(1, "2026-12", "Salário", 3000, { status: "Recebido" })];
  d.recurring = [rec(1, "Aluguel", 900, { dia: 10 })];
  d.bills = [noCartao(10, "2026-11-10", "Farmácia", 650), noCartao(11, "2026-12-05", "Mercado", 300)];
  d.faturasPagas = { "2026-12": true };
  d.seq.income = 1;
  d.seq.recurring = 1;
  d.seq.bill = 11;
  d.settings.cartao = { fechamento: 26, vencimento: 2, limite: null, desde: "2026-11-01" };
};

test("#3 'paguei a fatura de 650' com a de dezembro já paga: não paga a de janeiro, que ainda está aberta", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(comFaturaPaga, async () => {
    const r = await runText("paguei a fatura de 650", { source: "app", today: "2026-12-10" });
    assert.match(r.reply, /já estava paga/, r.reply);
    assert.equal(r.changed, false);
    assert.equal((await readDoc()).faturasPagas["2027-01"], undefined);
    // um valor menor que a de janeiro continua sendo adiantamento dela
    const a = await runText("adiantei 100 da fatura", { source: "app", today: "2026-12-10" });
    assert.match(a.reply, /Faltam \*R\$\s200,00\*/, a.reply);
    assert.equal((await readDoc()).faturasParciais?.["2027-01"], 100);
  });
});

test("#3 com a de janeiro já fechada, 'paguei a fatura' paga a de janeiro (e diz o mês)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(comFaturaPaga, async () => {
    // fecha dia 26: em 28/12 a fatura que vence 2/1 já fechou
    const r = await runText("paguei a fatura", { source: "app", today: "2026-12-28" });
    assert.match(r.reply, /Paga: \*Fatura do cartão\* de janeiro 2027 · R\$\s300,00/, r.reply);
    assert.equal((await readDoc()).faturasPagas["2027-01"], true);
  });
});

// ───────── 4. o que conta como previsão da fatura ─────────

const CARTAO = { fechamento: 26, vencimento: 2, limite: null, desde: "2026-11-01" };

test("#4 'Fatura da Claro' (o celular) não é previsão do cartão: continua contando", () => {
  const ds = dataset({
    recurring: [rec(1, "Fatura da Claro", 120, { dia: 15 }), rec(2, "Aluguel", 900, { dia: 10 })],
    bills: [noCartao(1, "2026-12-07", "Passagem", 700)],
    settings: { ...DEFAULT_SETTINGS, cartao: CARTAO },
  });
  const jan = mesDe(ds, "2027-01", "2026-12-07");
  assert.equal(jan.recorrentes.find((r) => r.recurring.conta === "Fatura da Claro")?.valor, 120);
  assert.equal(jan.contas, 700 + 900 + 120);
});

test("#4 dois cartões: cada previsão é abatida só pelas compras do próprio cartão", () => {
  const ds = dataset({
    recurring: [rec(1, "Fatura Nubank", 650, { dia: 2 }), rec(2, "Fatura Inter", 300, { dia: 2 })],
    bills: [noCartao(1, "2026-12-07", "Passagem", 900)],
    settings: { ...DEFAULT_SETTINGS, cartao: { ...CARTAO, nome: "Nubank" }, cartoes: [{ ...CARTAO, id: "inter", nome: "Inter" }] },
  });
  const jan = mesDe(ds, "2027-01", "2026-12-07");
  const prev = (nome: string) => jan.recorrentes.find((r) => r.recurring.conta === nome);
  assert.equal(prev("Fatura Nubank"), undefined, "a do Nubank (900) já passou da previsão de 650");
  assert.equal(prev("Fatura Inter")?.valor, 300, "a do Inter não tem compra: a previsão fica inteira");
  assert.equal(prev("Fatura Inter")?.previsaoFatura, 300);
  assert.equal(jan.contas, 1200);
});

test("#4 um cartão só, sem nome: 'Cartão de crédito', 'Fatura do cartão' e 'Fatura Nubank' continuam sendo previsão", () => {
  for (const nome of ["Cartão de crédito", "Fatura do cartão", "Fatura Nubank", "Cartão"]) {
    const ds = dataset({
      recurring: [rec(1, nome, 650, { dia: 2 })],
      bills: [noCartao(1, "2026-12-07", "Hospedagem", 120)],
      settings: { ...DEFAULT_SETTINGS, cartao: CARTAO },
    });
    const jan = mesDe(ds, "2027-01", "2026-12-07");
    assert.equal(jan.recorrentes[0]?.valor, 530, nome);
    assert.equal(jan.contas, 650, nome);
  }
});

test("#4 com o cartão cadastrado, 'conta fixa fatura da claro' entra; 'conta fixa fatura 800' não", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(
    (d) => {
      d.settings.cartao = { ...CARTAO };
    },
    async () => {
      const a = await runText("conta fixa fatura da claro 120 dia 15", { source: "app", today: "2026-12-07" });
      assert.doesNotMatch(a.reply, /cartão já está cadastrado/, a.reply);
      assert.equal((await readDoc()).recurring.length, 1);
      const b = await runText("conta fixa fatura 800 dia 10", { source: "app", today: "2026-12-07" });
      assert.match(b.reply, /cartão já está cadastrado/, b.reply);
      assert.equal((await readDoc()).recurring.length, 1);
    },
  );
});

// ───────── 8. a fatura paga em partes até o fim tira a previsão, como a paga de uma vez ─────────

test("#8 fatura paga em partes até cobrir tudo: a previsão sai, igual à paga de uma vez", () => {
  const base = (extra: Partial<Dataset>) =>
    dataset({
      recurring: [rec(1, "Cartão de crédito", 650, { dia: 2 }), rec(2, "Aluguel", 900, { dia: 10 })],
      bills: [noCartao(1, "2026-12-12", "Hospedagem", 120)],
      settings: { ...DEFAULT_SETTINGS, cartao: { ...CARTAO, desde: "2026-12-10" } },
      ...extra,
    });
  const T = "2027-01-02";
  assert.equal(mesDe(base({ faturasPagas: { "2027-01": true } }), "2027-01", T).contas, 1020);
  assert.equal(mesDe(base({ faturasParciais: { "2027-01": 120 } }), "2027-01", T).contas, 1020);
  // só uma parte paga: a previsão ainda conta o resto
  assert.equal(mesDe(base({ faturasParciais: { "2027-01": 50 } }), "2027-01", T).contas, 1550);
});

// ───────── 5. o fechamento da semana usa o mesmo "por dia" da conversa ─────────

const comAperto = (d: any) => {
  d.incomes = [inc(1, "2026-12", "Salário", 3000, { dia: 20 })];
  d.recurring = [rec(1, "Aluguel", 900, { dia: 25 })];
  d.bills = [bill(1, "2026-12-09", "Mercado", 50)];
  d.seq.income = 1;
  d.seq.recurring = 1;
  d.seq.bill = 1;
  d.saldos = [{ em: "2026-12-10T12:00:00.000Z", saldo: 270, recebido: 0, pago: 50, guardado: 0, diferenca: null }];
};

test("#5 fechamento da semana (prévia e o da sexta): 'por dia até o dinheiro cair', como na conversa", async () => {
  const { runText } = await import("../src/lib/commands");
  const { previaFechamento, rodarResumoZap } = await import("../src/lib/resumoZap");
  const SEXTA = "2026-12-11";
  await comPessoa(comAperto, async () => {
    const resumo = await runText("resumo", { source: "app", today: SEXTA });
    assert.match(resumo.reply, /R\$\s30,00 por dia até o dinheiro cair \(dia 20\)/, resumo.reply);
    const p = await previaFechamento(SEXTA);
    assert.match(p!.texto, /R\$\s30,00 por dia até o dinheiro cair \(dia 20\)/, p!.texto);
    const r = await rodarResumoZap({ hoje: SEXTA, hora: 22, minuto: 40, simular: true });
    assert.match(r.texto ?? "", /R\$\s30,00 por dia até o dinheiro cair \(dia 20\)/, r.texto);
  });
});

test("#5 o cartão da semana em imagem diz o dia em que o dinheiro cai", async () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "lib", "cartaoZap.tsx"), "utf8");
  assert.match(src, /até o dinheiro cair \(dia \$\{s\.entra\}\)/);
  const rota = fs.readFileSync(path.join(__dirname, "..", "src", "app", "api", "cartao-semana", "route.ts"), "utf8");
  assert.match(rota, /semanaDeHoje/, "a prévia do cartão em Ajustes usa a mesma semana (com o aperto)");
});

// ───────── 6. "quanto gastei nos últimos 40 dias" pega todos os meses do meio ─────────

test("#6 período de mais de um mês: os gastos do mês do meio entram", async () => {
  const { gastosEntre } = await import("../src/lib/semana");
  const ds = dataset({
    months: ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null })),
    bills: [bill(1, "2026-10-30", "Farmácia", 100), bill(2, "2026-11-15", "Mercado", 400), bill(3, "2026-12-05", "Padaria", 50)],
  });
  const c = computeAll(ds, "2026-12-08");
  const gastos = gastosEntre(c, "2026-10-30", "2026-12-08");
  assert.deepEqual(gastos.map((b) => b.valor).sort((a, b) => a - b), [50, 100, 400]);
});

// ───────── 9. apelido com emoji no limite não fica com metade do emoji ─────────

test("#9 apelido cortado no meio de um emoji: não guarda metade dele", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { cortar } = await import("../src/lib/text");
  await comPessoa(
    () => {},
    async () => {
      await runText("me chama de x", { source: "app", today: "2026-12-07", intents: [{ kind: "apelido", nome: `${"a".repeat(29)}😀` }] });
      const apelido = (await readDoc()).apelido!;
      assert.equal(apelido, "a".repeat(29));
      assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(apelido), "sem metade de emoji");
    },
  );
  assert.equal(cortar(`${"b".repeat(28)}😀z`, 30), `${"b".repeat(28)}😀`);
  assert.equal(cortar("curto", 30), "curto");
});

// ───────── 11. cartão que fecha dia 30, cadastrado no fim de fevereiro ─────────

test("#11 'fecha dia 30 e vence dia 7' em 28/02: a fatura que fechou hoje vence em março (não em abril)", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(
    (d) => {
      d.months = [{ key: "2027-01", guardado: null }, { key: "2027-02", guardado: null }];
      d.comecoFeito = "2027-01-01";
      d.settings.comecoEm = "2027-01-01";
    },
    async () => {
      const r = await runText("meu cartão fecha dia 30 e vence dia 7, a fatura está 500", { source: "app", today: "2027-02-28" });
      assert.match(r.reply, /entra nas contas de março/, r.reply);
    },
  );
});
