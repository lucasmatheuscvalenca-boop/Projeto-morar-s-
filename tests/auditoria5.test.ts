// Auditoria de 7/12 (fechamento da semana na virada, dia da semana, fatura paga em partes, estorno, extrato,
// perguntas curtas): cada erro encontrado vira um teste. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auditoria5-"));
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
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      prep(d);
    });
    return fn();
  });
}
const inc = (id: number, month: string, descricao: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: 1, ...extra,
});
const rec = (id: number, conta: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, conta, valor, inicio: "2026-01-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: id, ...extra,
});
const bill = (id: number, month: string, conta: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month, conta, tipo: "Variável", dia: null, valor, pago: true, noCartao: false, origem: "app", createdAt: `${month}-01T12:00:00.000Z`, ...extra,
});
const salario = (d: any, mes = "2026-12") => {
  d.incomes = [inc(1, mes, "Salário", 4000, { status: "Recebido" })];
  d.seq.income = 1;
};

test("fechamento da sexta 29/01: lista as contas dos próximos dias mesmo quando caem no mês seguinte", async () => {
  const { getComputed } = await import("../src/lib/repo");
  const { dadosSemana } = await import("../src/lib/semana");
  await comPessoa(
    (d) => {
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { dia: 5 })];
      d.recurring = [rec(1, "Aluguel", 1500, { dia: 1 }), rec(2, "Internet", 99.9, { dia: 30 })];
      d.seq.income = 1;
      d.seq.recurring = 2;
    },
    async () => {
      const { c, ds } = await getComputed("2027-01-29");
      const s = dadosSemana(c, "2027-01-29", ds)!;
      assert.ok(s.contas.some((a) => a.nome === "Internet" && a.data === "2027-01-30"));
      assert.ok(s.contas.some((a) => a.nome === "Aluguel" && a.data === "2027-02-01"), "o aluguel de 1/02 sumiu do fechamento");
    },
  );
});

test("fechamento da sexta 01/01: a semana de 26/12 a 01/01 junta os dois anos", async () => {
  const { getComputed } = await import("../src/lib/repo");
  const { dadosSemana } = await import("../src/lib/semana");
  await comPessoa(
    (d) => {
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { dia: 5, status: "Recebido" })];
      d.recurring = [rec(1, "Aluguel", 1500, { dia: 2 })];
      d.settings.cartao = { fechamento: 25, vencimento: 5, limite: 3000, desde: "2026-11-01" };
      d.bills = [
        bill(1, "2026-12", "Padaria", 10, { dia: 26 }),
        bill(2, "2026-12", "Ceia", 300, { dia: 31, noCartao: true, forma: "credito" }),
        bill(3, "2026-12", "Uber", 20, { dia: 25 }),
        bill(4, "2026-12", "Farmácia", 40, { dia: 19 }),
        bill(5, "2026-12", "Mercado", 60, { dia: 18 }),
      ];
      d.seq.income = 1;
      d.seq.recurring = 1;
      d.seq.bill = 5;
    },
    async () => {
      const { c, ds } = await getComputed("2027-01-01");
      const s = dadosSemana(c, "2027-01-01", ds)!;
      assert.equal(s.ini, "2026-12-26");
      assert.equal(s.total, 310);
      assert.equal(s.antes, 60);
      assert.ok(s.contas.some((a) => a.nome === "Aluguel" && a.data === "2027-01-02"));
    },
  );
});

test("'gastei 50 na sexta no mercado' numa segunda fica na sexta, com o nome certo", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(salario, async () => {
    await runText("gastei 50 na sexta no mercado", { source: "whatsapp", today: "2026-12-07", hora: 14 });
    const b = (await readDoc()).bills.at(-1)!;
    assert.equal(b.conta, "Mercado");
    assert.equal(b.dia, 4);
  });
});

test("'sabado padaria 12' numa segunda fica no sábado, sem 'Sabado' no nome", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(salario, async () => {
    await runText("sabado padaria 12", { source: "whatsapp", today: "2026-12-07", hora: 14 });
    const b = (await readDoc()).bills.at(-1)!;
    assert.equal(b.dia, 5);
    assert.doesNotMatch(b.conta, /s[áa]bado/i);
  });
});

test("'gastei 30 reais e 90 centavos' é um gasto só de R$ 30,90", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(salario, async () => {
    await runText("gastei 30 reais e 90 centavos no mercado", { source: "app", today: "2026-12-07", hora: 14 });
    const bills = (await readDoc()).bills;
    assert.equal(bills.length, 1);
    assert.equal(bills[0].valor, 30.9);
  });
});

const comFatura = (d: any) => {
  salario(d);
  d.settings.cartao = { fechamento: 1, vencimento: 10, limite: 3000, desde: "2026-11-01" };
  d.bills = [bill(1, "2026-11", "Mercado", 650, { dia: 15, noCartao: true, forma: "credito" })];
  d.seq.bill = 1;
};

for (const msg of ["paguei 300 da fatura", "adiantei 34 da fatura"]) {
  test(`'${msg}' numa fatura de R$ 650: paga só a parte, o resto continua em aberto`, async () => {
    const { runText } = await import("../src/lib/commands");
    const { getComputed } = await import("../src/lib/repo");
    const T = "2026-12-07";
    await comPessoa(comFatura, async () => {
      const r = await runText(msg, { source: "app", today: T, hora: 14 });
      assert.match(r.reply, /Faltam/);
      const dez = (await getComputed(T)).c.months.find((m) => m.key === "2026-12")!;
      assert.equal(dez.fatura?.pago, false);
      const parte = Number(msg.match(/\d+/)![0]);
      assert.equal(dez.fatura?.pagoParcial, parte);
      assert.ok(dez.aPagar > 0);
    });
  });
}

test("fatura paga em duas vezes: a segunda parte fecha a fatura", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const T = "2026-12-07";
  await comPessoa(comFatura, async () => {
    await runText("paguei 300 da fatura", { source: "app", today: T, hora: 14 });
    await runText("paguei 350 da fatura", { source: "app", today: T, hora: 15 });
    const dez = (await getComputed(T)).c.months.find((m) => m.key === "2026-12")!;
    assert.equal(dez.fatura?.pago, true);
  });
});

test("'paguei a luz' em 02/01 com a de dezembro vencida: paga a de dezembro, não a de janeiro", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const T = "2027-01-02";
  await comPessoa(
    (d) => {
      salario(d);
      d.recurring = [rec(1, "Luz", 180, { dia: 28 })];
      d.seq.recurring = 1;
    },
    async () => {
      const r = await runText("paguei a luz", { source: "app", today: T, hora: 14 });
      assert.match(r.reply, /vencida/);
      const { c } = await getComputed(T);
      const luz = (k: string) => c.months.find((m) => m.key === k)!.recorrentes.find((x) => x.recurring.conta === "Luz")!;
      assert.equal(luz("2026-12").pago, true);
      assert.equal(luz("2027-01").pago, false);
    },
  );
});

const semana = (d: any) => {
  salario(d);
  d.bills = [
    bill(1, "2026-12", "Uber", 25, { dia: 9 }),
    bill(2, "2026-12", "Uber", 18, { dia: 10 }),
    bill(3, "2026-12", "Mercado", 300, { dia: 8 }),
    bill(4, "2026-12", "Farmácia", 60, { dia: 2 }),
    bill(5, "2026-12", "Gasolina", 100, { dia: 10 }),
  ];
  d.seq.bill = 5;
};

test("'quanto gastei com uber essa semana' fala só do Uber", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(semana, async () => {
    const r = await runText("quanto gastei com uber essa semana", { source: "app", today: "2026-12-11", hora: 14 });
    assert.match(r.reply, /Uber/i);
    assert.match(r.reply, /43,00/);
  });
});

test("'quanto gastei na semana passada' responde a semana, não procura um gasto com esse nome", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(semana, async () => {
    const r = await runText("quanto gastei na semana passada", { source: "app", today: "2026-12-11", hora: 14 });
    assert.doesNotMatch(r.reply, /Não achei gastos com/);
  });
});

test("sem cartão cadastrado: a semana não conta as compras no cartão e a fatura que as paga", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { dadosSemana } = await import("../src/lib/semana");
  await comPessoa(salario, async () => {
    await runText("farmacia 40 no cartao", { source: "app", today: "2026-12-08", hora: 14 });
    await runText("mercado 200 no cartao", { source: "app", today: "2026-12-09", hora: 14 });
    await runText("paguei 650 da fatura", { source: "app", today: "2026-12-10", hora: 14 });
    const { c, ds } = await getComputed("2026-12-11");
    const s = dadosSemana(c, "2026-12-11", ds)!;
    assert.ok(s.total <= 650, `a semana somou ${s.total}`);
  });
});

test("estorno de R$ 100 devolve os R$ 100 inteiros ao livre (não entra na meta de guardar)", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const T = "2026-12-07";
  await comPessoa(salario, async () => {
    const livre = async () => livreDoMes((await getComputed(T)).c.months.find((m) => m.key === "2026-12")!).livre;
    const antes = await livre();
    await runText("loja 100", { source: "app", today: T, hora: 14 });
    const r = await runText("estorno loja 100", { source: "app", today: T, hora: 15 });
    assert.match(r.reply, /Voltou/);
    assert.equal(await livre(), antes);
  });
});

test("extrato colado: transferência entre as próprias contas não vira ganho fixo", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const texto = [
    "05/10/2026 SALARIO EMPRESA FICTICIA +3.000,00",
    "10/10/2026 TED RECEBIDA MESMA TITULARIDADE +500,00",
    "12/10/2026 TRANSFERENCIA ENTRE CONTAS +800,00",
    "15/10/2026 PIX ENVIADO MERCADO BOM -120,00",
    "05/11/2026 SALARIO EMPRESA FICTICIA +3.000,00",
    "10/11/2026 TED RECEBIDA MESMA TITULARIDADE +500,00",
    "12/11/2026 TRANSFERENCIA ENTRE CONTAS +800,00",
    "15/11/2026 PIX ENVIADO MERCADO BOM -130,00",
  ].join("\n");
  await comPessoa(
    (d) => {
      d.incomes = [inc(1, "2026-12", "Salário", 3000, { dia: 5 })];
      d.seq.income = 1;
    },
    async () => {
      await runText(texto, { source: "app", today: "2026-12-07", hora: 14 });
      const ganhos = (await readDoc()).incomes.filter((i: any) => !i.auto).map((i: any) => i.descricao);
      assert.ok(!ganhos.some((g: string) => /titularidade|entre contas/i.test(g)), `virou ganho: ${ganhos.join(", ")}`);
    },
  );
});

const meses = (d: any) => {
  d.incomes = [inc(1, "2026-11", "Salário", 4000, { status: "Recebido" }), inc(2, "2026-12", "Salário", 4000, { status: "Recebido" })];
  d.bills = [
    bill(1, "2026-11", "Mercado", 410, { dia: 12 }),
    bill(2, "2026-11", "Uber", 35, { dia: 20 }),
    bill(3, "2026-12", "Padaria", 18, { dia: 6 }),
    bill(4, "2026-12", "Mercado", 250, { dia: 2 }),
  ];
  d.seq.income = 2;
  d.seq.bill = 4;
};

test("'quanto gastei ontem?' responde ontem, não o mês", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(meses, async () => {
    const r = await runText("quanto gastei ontem?", { source: "app", today: "2026-12-07", hora: 14 });
    assert.doesNotMatch(r.reply, /268,00/);
    assert.match(r.reply, /18,00/);
  });
});

test("'quanto gastei em novembro' responde novembro", async () => {
  const { runText } = await import("../src/lib/commands");
  await comPessoa(meses, async () => {
    const r = await runText("quanto gastei em novembro", { source: "app", today: "2026-12-07", hora: 14 });
    assert.match(r.reply, /445,00/);
  });
});

test("'nos últimos 7 dias' é pergunta, não um gasto de R$ 7", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comPessoa(meses, async () => {
    await runText("quanto gastei nos ultimos 7 dias", { source: "app", today: "2026-12-07", hora: 14 });
    assert.equal((await readDoc()).bills.length, 4);
  });
});

test("resumo da manhã às 7h30: a rodada das 6h passou cedo demais, então ele vai na das 8h (e não se perde)", async () => {
  const { rodarLembretes } = await import("../src/lib/lembretes");
  const { mutate } = await import("../src/lib/store");
  await comPessoa(
    (d) => {
      salario(d);
      d.lembretes.abertura = { h: 7, m: 30 };
    },
    async () => {
      const r = await rodarLembretes({ hoje: "2026-12-07", hora: 8, simular: true });
      assert.equal(r.janela, 6, "a rodada das 8h deveria mandar o resumo da manhã que ficou para trás");
      // já mandado: as 8h voltam a ser a janela das 8h
      await mutate((d) => {
        d.sent = [...d.sent, "lembrete:2026-12-07:6"];
      });
      const r2 = await rodarLembretes({ hoje: "2026-12-07", hora: 8, simular: true });
      assert.equal(r2.janela, 8);
      // depois do meio-dia não manda mais o "bom dia"
      const r3 = await rodarLembretes({ hoje: "2026-12-08", hora: 14, simular: true });
      assert.equal(r3.janela, 14);
    },
  );
});
