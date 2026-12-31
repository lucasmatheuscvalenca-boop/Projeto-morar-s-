// Auditoria de 21/12 (conversa): pagar a fatura do cartão certo, conta fixa com outro valor, tirar do guardado,
// desfazer, frases curtas de risco e lembretes. Dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aud2112-")), "dados.json");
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
  const r = await criarUsuario(`Pessoa ${n}`, `aud${n}x`, `senha-pessoa-${n}-123`);
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01";
      d.settings.comecoEm = "2026-10-01";
      for (const k of ["2026-10", "2026-11", MES]) {
        ops.ensureMonth(d, k);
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
const compra = (cartao: string, valor: number) => ({ kind: "gasto", valor, descricao: "Loja", data: "2026-11-10", noCartao: true, cartao });
const pagar = (descricao: string, valor: number | null = null) => ({ kind: "pagar", descricao, valor, data: T });
const pagas = (d: any) => d.recurringPaid.filter((x: any) => x.month === MES && x.pago).map((x: any) => x.recurringId);

describe("pagar a fatura", () => {
  test("com dois cartões, só paga a do cartão dito", async () => {
    await pessoa(async ({ faz, ler }) => {
      await faz(compra("Nubank", 300));
      // o Inter não tem fatura: antes, a do Nubank era marcada como paga
      await faz(pagar("Fatura do Inter", 250));
      let d = await ler();
      assert.deepEqual(d.faturasPagas ?? {}, {});
      assert.deepEqual(d.bills.filter((b: any) => !b.noCartao).map((b: any) => [b.conta, b.valor]), [["Fatura do Inter", 250]]);
      await faz(compra("Inter", 400));
      assert.match(await faz(pagar("fatura do inter")), /Paga: \*Fatura Inter\*/);
      d = await ler();
      assert.deepEqual(d.faturasPagas, { "2026-12:c2": true });
    });
  });

  test("“paguei a fatura” com duas em aberto: pergunta qual; com o valor de uma delas, sabe qual é", async () => {
    await pessoa(async ({ faz, ler }) => {
      await faz(compra("Nubank", 300));
      await faz(compra("Inter", 400));
      assert.match(await faz(pagar("fatura do cartão")), /Há 2 faturas em aberto.*Qual você pagou\?/s);
      assert.deepEqual((await ler()).faturasPagas ?? {}, {});
      assert.match(await faz(pagar("fatura do cartão", 400)), /Paga: \*Fatura Inter\*/);
    });
  });

  test("fatura de empresa que não é cartão (Claro) ou de cartão não cadastrado (Itaú) não mexe na fatura do cartão", async () => {
    await pessoa(async ({ faz, ler }) => {
      await faz(compra("Nubank", 300));
      await faz(pagar("Fatura da Claro", 60));
      await faz(pagar("Fatura do Itaú", 250));
      const d = await ler();
      assert.deepEqual(d.faturasPagas ?? {}, {});
      assert.deepEqual(d.faturasParciais ?? {}, {});
    });
  });
});

describe("pagar conta fixa", () => {
  test("nome parecido não marca a conta errada: Luzia não é Luz, casamento não é Casa", async () => {
    await pessoa(async ({ faz, ler }) => {
      await faz(pagar("Luzia", 80));
      await faz(pagar("Casamento", 500));
      const d = await ler();
      assert.deepEqual(pagas(d), []);
      assert.deepEqual(d.bills.map((b: any) => b.conta), ["Luzia", "Casamento"]);
    }, (d) => d.recurring.push({ id: 104, conta: "Luz", valor: 160, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 12, ordem: 4 }, { id: 105, conta: "Casa", valor: 900, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia: 12, ordem: 5 }));
  });

  test("paguei 118 na internet de 100: vale 118 só neste mês, e o desfazer volta", async () => {
    await pessoa(async ({ manda, ler }) => {
      const { valorNoMes } = await import("../src/lib/finance");
      await manda("paguei a internet 118");
      let r = (await ler()).recurring.find((x: any) => x.id === 102);
      assert.equal(valorNoMes(r, MES), 118);
      assert.equal(r.valor, 100, "o valor cadastrado não muda");
      assert.deepEqual(pagas(await ler()), [102]);
      await manda("desfazer");
      r = (await ler()).recurring.find((x: any) => x.id === 102);
      assert.equal(valorNoMes(r, MES), 100);
      assert.deepEqual(pagas(await ler()), []);
    });
  });

  // até 30/12 ele marcava a conta inteira como paga e mandava desfazer se fosse só uma parte. Agora pergunta antes: quem
  // pagava 500 de um aluguel de 1.200 e não lia o aviso ficava com o aluguel como pago, e sem lembrete do resto
  test("valor muito diferente: não inventa, pergunta se foi uma parte, e nada fica como pago", async () => {
    await pessoa(async ({ faz, ler }) => {
      assert.match(await faz(pagar("Internet", 15)), /Foi só uma parte, ou a internet ficou em \*R\$\s15,00\*\? Ainda não mudei nada\./);
      assert.deepEqual(pagas(await ler()), []);
      assert.equal((await ler()).recurring.find((x: any) => x.id === 102).valoresMes?.[MES], undefined);
    });
  });
});

describe("guardar, saldo e desfazer", () => {
  test("“tirei 50 da poupança” diminui o guardado (antes virava gasto ou somava)", async () => {
    await pessoa(async ({ manda, ler }) => {
      await manda("guardei 200");
      await manda("tirei 50 da poupança");
      const d = await ler();
      assert.equal(d.months.find((m: any) => m.key === MES).guardado, 150);
      assert.equal(d.bills.length, 0);
      await manda("desfazer");
      assert.equal((await ler()).months.find((m: any) => m.key === MES).guardado, 200);
    });
  });

  test("corrigir o saldo e mudar a meta de guardar também se desfazem", async () => {
    await pessoa(async ({ manda, ler }) => {
      const antes = (await ler()).settings.metaGuardar;
      await manda("quero guardar 20% por mês");
      assert.equal((await ler()).settings.metaGuardar, 0.2);
      await manda("desfazer");
      assert.equal((await ler()).settings.metaGuardar, antes);
      const s0 = JSON.stringify((await ler()).saldos);
      await manda("meu saldo é 1500");
      assert.notEqual(JSON.stringify((await ler()).saldos), s0);
      await manda("desfazer");
      assert.equal(JSON.stringify((await ler()).saldos), s0);
    });
  });
});

describe("compra parcelada", () => {
  test("“em 3x” sem dizer cartão vai para a fatura, uma parcela por mês", async () => {
    await pessoa(async ({ manda, ler }) => {
      await manda("comprei tênis 300 em 3x");
      const [b] = (await ler()).bills;
      assert.equal(b.noCartao, true);
      assert.equal(b.parcelas, 3);
    }, undefined, 1);
  });

  test("“10x de 300” é uma compra de 3.000; sem cartão cadastrado, cada parcela no seu mês", async () => {
    await pessoa(async ({ manda, ler }) => {
      await manda("comprei uma tv em 10x de 300 no cartão");
      const [b] = (await ler()).bills;
      assert.deepEqual([b.conta, b.valor, b.parcelas], ["Tv", 3000, 10]);
    }, undefined, 1);
    await pessoa(async ({ faz, ler }) => {
      // do jeito que o Claude devolve: compra parcelada, sem cartão
      await faz({ kind: "gasto", valor: 300, descricao: "Tênis", data: T, noCartao: false, parcelas: 3 });
      const d = await ler();
      assert.equal(d.bills.length, 0);
      assert.deepEqual(d.recurring.filter((r: any) => r.id !== 101 && r.id !== 102).map((r: any) => [r.conta, r.valor, r.parcelas]), [["Tênis", 100, 3]]);
    }, undefined, 0);
  });

  test("no Pix, continua um gasto normal", async () => {
    await pessoa(async ({ manda, ler }) => {
      await manda("comprei tênis 300 no pix");
      const [b] = (await ler()).bills;
      assert.equal(b.noCartao, false);
      assert.equal(b.parcelas ?? null, null);
    });
  });
});

test("frases curtas que não são gasto de hoje: o leitor local não inventa um gasto", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  for (const f of ["aluguel de janeiro 1500", "ipva janeiro 1200", "limite mercado 500", "teto de uber 200", "devo 200 ao joao", "preciso de 200", "sobra 200"]) assert.equal(parseMessage(f, T)[0].kind, "desconhecido", f);
  for (const f of ["mercado 80", "uber 23,50", "gastei 40 no bar", "presente 100"]) assert.equal(parseMessage(f, T)[0].kind, "gasto", f);
});

describe("lembretes", () => {
  test("“toda segunda”, “todo dia às 8h”: marca a próxima vez, não vira gasto e repete", async () => {
    const { parseMessage } = await import("../src/lib/parser");
    const um = (t: string, hoje = "2026-12-22") => parseMessage(t, hoje)[0] as any;
    assert.deepEqual([um("me lembra toda segunda de tomar remédio às 8h").data, um("me lembra toda segunda de tomar remédio às 8h").titulo], ["2026-12-28", "Tomar remédio"]);
    assert.equal(um("marca terapia toda terça às 15h").titulo, "Terapia");
    assert.equal(um("me lembra daqui 3 dias de ligar pro banco").data, "2026-12-25");
    // fevereiro não tem dia 30: vai para o próximo mês que tem
    assert.equal(um("marca dentista dia 30 às 8h", "2027-01-31").data, "2027-03-30");
    await pessoa(async ({ manda, ler }) => {
      assert.match(await manda("me lembra toda segunda de tomar remédio às 8h"), /toda segunda às 8h/);
      assert.equal((await ler()).bills.length, 0);
    });
  });
});

describe("fatura em arquivo (CSV do banco)", () => {
  test("devolução inteira some com a compra; parcela de compra já anotada não soma de novo", async () => {
    const { importarFaturaArquivo, lerFaturaCsv } = await import("../src/lib/faturaArquivo");
    const { faturaDoMesPorCartao } = await import("../src/lib/finance");
    const f = lerFaturaCsv("date,title,amount\n2026-12-01,Loja Azul,150.00\n2026-12-03,Mercado Sol,80.00\n2026-12-04,Loja Azul,-150.00\n")!;
    assert.deepEqual(f.compras.map((c) => c.descricao), ["Mercado Sol"]);
    await pessoa(async ({ manda, ler }) => {
      await manda("comprei uma tv de 1200 em 10x no cartão dia 5/11");
      const csv = "date,title,amount\n2026-12-01,Loja Azul - TV - Parcela 2/10,120.00\n2026-12-03,Mercado Sol,80.00\n2026-12-05,Padaria Lua,20.00\n";
      await importarFaturaArquivo(csv, { source: "app", rotulo: "x" } as never);
      assert.equal(faturaDoMesPorCartao(await ler(), "2027-01").get("principal"), 220);
      await importarFaturaArquivo(csv, { source: "app", rotulo: "x" } as never);
      assert.equal(faturaDoMesPorCartao(await ler(), "2027-01").get("principal"), 220, "mandar de novo não soma");
    }, undefined, 1);
  });
});
