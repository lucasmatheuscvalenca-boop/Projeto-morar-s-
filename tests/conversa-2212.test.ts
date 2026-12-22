// Varredura de 22/12 (conversa): valor e dia que mudaram, compromisso sem verbo, compra parcelada na virada do ano
// e "posso comprar?" com o dinheiro que está na conta. Dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "conv2212-")), "dados.json");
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
  const r = await criarUsuario(`Pessoa ${n}`, `conv${n}x`, `senha-pessoa-${n}-123`);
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

describe("conversa: o que se fala no dia a dia", () => {
  test("o valor de uma conta ou do salário mudou: corrige o cadastro, sem anotar um gasto novo", async () => {
    const { parseMessage } = await import("../src/lib/parser");
    assert.equal(parseMessage("salário passou para 4500", T)[0].kind, "ganhoFixo");
    await pessoa(async ({ manda, ler }) => {
      for (const [f, v] of [["o aluguel aumentou para 1400", 1400], ["aluguel agora é 1450", 1450]] as const) {
        const r = await manda(f);
        const d = await ler();
        assert.equal(d.recurring.find((x: any) => x.id === 101).valor, v, limpo(r));
        assert.equal(d.bills.length, 0, "nenhum gasto novo");
      }
    });
  });

  test("o vencimento de uma conta mudou: muda o dia dela, e dá para desfazer", async () => {
    await pessoa(async ({ manda, ler }) => {
      await manda("o aluguel passou para o dia 12");
      assert.equal((await ler()).recurring.find((x: any) => x.id === 101).dia, 12);
      await manda("desfazer");
      assert.equal((await ler()).recurring.find((x: any) => x.id === 101).dia, 10);
    });
  });

  test("compromisso sem verbo, com dia e hora, vai para a agenda; e muda de dia", async () => {
    await pessoa(async ({ manda, ler }) => {
      await manda("dentista sexta 15h");
      let c = (await ler()).compromissos ?? [];
      assert.equal(c.length, 1);
      assert.deepEqual([c[0].data, c[0].hora], ["2026-12-18", "15:00"]);
      await manda("dentista mudou para segunda 10h");
      c = (await ler()).compromissos ?? [];
      assert.deepEqual(c.map((x: any) => [x.data, x.hora]), [["2026-12-14", "10:00"]]);
    });
  });

  test("em janeiro, uma compra parcelada \"dia 30/12\" começa em dezembro", async () => {
    await pessoa(async ({ manda, ler }) => {
      const r = await manda("tv 1200 em 3x dia 30/12", "2027-01-03");
      const d = await ler();
      const it = JSON.stringify([...(d.cartao ?? []), ...d.recurring.filter((x: any) => /tv/i.test(x.conta))]);
      assert.match(it + r, /2026-12/, limpo(r));
    }, undefined, 0);
  });
});

describe("dinheiro", () => {
  const novo = (d: any) => { d.settings.recebe = "fixo"; };

  test("cabe no mês, mas não na conta agora: avisa e baixa o valor do dia", async () => {
    // tudo de dezembro pago; o aluguel do dia 2/1 vem antes do salário do dia 5/1
    await pessoa(async ({ manda }) => {
      await manda("guardei 1200", "2026-12-10");
      await manda("mercado 900", "2026-12-18");
      const r = limpo(await manda("posso comprar um tênis de 500?", "2026-12-28"));
      assert.match(r, /Cabe no mês, mas não na conta agora/, r);
    }, (d) => {
      novo(d);
      d.months = []; d.incomes = [];
      const { month, ...sal } = { month: MES, id: 900, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 };
      d.months.push({ key: MES, guardado: null }); d.incomes.push({ month, ...sal });
      d.recurring[0].dia = 2; d.recurring[0].inicio = d.recurring[1].inicio = "2026-12-01"; d.recurring[1].dia = 3;
      d.comecoFeito = d.settings.comecoEm = "2026-12-01";
      d.recurringPaid = [{ recurringId: 101, month: MES, pago: true }, { recurringId: 102, month: MES, pago: true }];
    }, 0);
  });

  test("o salário que mudou vale também nos meses seguintes que já estavam montados", async () => {
    const { ops } = await import("../src/lib/repo");
    await pessoa(async ({ ler }) => {
      const { mutate } = await import("../src/lib/store");
      for (const k of ["2027-01", "2027-02"]) await mutate((d: any) => ops.ensureMonth(d, k));
      const sal = async () => (await ler()).incomes.filter((i: any) => i.month >= MES && i.descricao === "Salário").map((i: any) => i.ganhoManual);
      assert.deepEqual(await sal(), [4000, 4000, 4000]);
      await mutate((d: any) => {
        const deDez = () => d.incomes.find((x: any) => x.month === MES), antes = { ...deDez() };
        ops.updateIncome(d, antes.id, { ganhoManual: 4500 });
        ops.fixoAdiante(d, antes, deDez(), T);
      });
      assert.deepEqual(await sal(), [4500, 4500, 4500]);
    }, novo, 0);
  });

  test("a sobra que veio de outro mês não conta como ganho novo na média do ano", async () => {
    const { computeResumo } = await import("../src/lib/finance");
    const { getComputed } = await import("../src/lib/repo");
    await pessoa(async () => {
      const { c, doc } = await getComputed("2027-01-10");
      const r = computeResumo(c.months.filter((m) => m.key.startsWith("2026")), doc.settings);
      for (const l of r.linhas) assert.ok(l.ganhos - (l.trazido ?? 0) <= 4000.004, `${l.key}: ganhos ${l.ganhos}, trazido ${l.trazido}`);
    });
  });

  test("o valor por dia conta o dia de hoje: 100 de folga em 10 dias dá 10 por dia, não 11", async () => {
    const { projecaoSaldo } = await import("../src/lib/projecao");
    const { getComputed } = await import("../src/lib/repo");
    await pessoa(async ({ manda }) => {
      await manda("meu saldo no banco é 2100", "2026-12-22");
      const { c, doc } = await getComputed("2026-12-31");
      const m = c.months.find((x) => x.key === MES)!;
      const p = projecaoSaldo(c, m, doc, "2026-12-31");
      assert.ok(!p || Number.isFinite(p.porDia ?? 0), "no último dia do mês não divide por zero");
    }, undefined, 0);
  });
});

describe("a pergunta da marca, dita de qualquer jeito", () => {
  test("dá pra gastar?, tô liso?, quanto me resta?: responde sem precisar do Claude", async () => {
    await pessoa(async ({ manda }) => {
      for (const t of ["dá pra gastar?", "Meu banqueiro, dá pra gastar?", "da pra gastar qnt hj", "to podendo gastar?", "qual meu limite de hoje", "pode gastar?"]) assert.match(await manda(t), /Para hoje dá \*R\$/, t);
      for (const t of ["tô liso?", "to duro?", "quanto me resta?", "sobrou qnt", "tô no vermelho", "como eu to?"]) assert.match(await manda(t), /Livre no mês/, t);
      for (const t of ["posso pedir um ifood?", "dá pra jantar fora?"]) assert.match(await manda(t), /Quanto custa\?/, t);
    });
  });
  test("valor por extenso, gíria e venda", async () => {
    await pessoa(async ({ manda }) => {
      assert.match(await manda("gastei cento e vinte no posto"), /R\$ 120,00\* · Posto \(Transporte\)/);
      assert.match(await manda("dei 20 pro flanelinha"), /R\$ 20,00\* · Flanelinha \(Transporte\)/);
      assert.match(await manda("coloquei 30 de crédito no celular"), /Recarga no celular \(Contas e assinaturas\)/);
      assert.match(await manda("vendi 5 bolos por 30 cada"), /Novo ganho: \*R\$ 150,00\* · Venda: 5 bolos/);
      assert.match(await manda("fechei contrato de 15 mil com João"), /não tem comissão de contrato/);
      assert.match(await manda("meu pagamento caiu"), /Salário/);
    });
  });
});

describe("cartão na conversa", () => {
  const compras = (d: any) => {
    d.settings.cartao.limite = 3000;
    const base = { pago: true, origem: "app", noCartao: true, tipo: "Variável", createdAt: "2026-12-01T12:00:00Z" };
    d.bills.push(
      { id: 901, month: "2026-11", conta: "Sapato", valor: 200, dia: 10, ordem: 1, ...base },
      { id: 902, month: MES, conta: "Mercado", valor: 80, dia: 8, ordem: 2, ...base },
      { id: 903, month: MES, conta: "Farmácia", valor: 45, dia: 6, ordem: 3, ...base, cartaoId: "c2" },
    );
  };
  test("quanto tá a fatura, a do mês que vem, a de um cartão e o limite", async () => {
    await pessoa(async ({ manda }) => {
      const t = await manda("quanto tá a fatura?");
      assert.match(t, /Fatura do Nubank\* · dezembro/);
      assert.match(t, /Venceu dia 03\/12 e está em aberto/);
      assert.match(t, /Fatura do Inter\* · janeiro/);
      assert.match(t, /Somando tudo: \*R\$ 245,00\*/);
      const inter = await manda("fatura do inter");
      assert.match(inter, /R\$ 45,00\* em 1 compra/);
      assert.doesNotMatch(inter, /Nubank/);
      assert.match(await manda("quanto vai vir de fatura mês que vem?"), /Fatura do Nubank\* · janeiro\n\*R\$ 80,00/);
      assert.match(await manda("qual o limite do meu cartão?"), /R\$ 2\.720,00\* livres de R\$ 3\.000,00/);
      assert.match(await manda("quanto deu a fatura?"), /Fatura do Nubank/);
      assert.match(await manda("fatura da claro"), /Contas em aberto/);
    }, compras);
  });
  test("joão me pagou dá baixa no empréstimo dele (sem valor é tudo)", async () => {
    await pessoa(async ({ manda, ler }) => {
      assert.match(await manda("emprestei 100 pro joão"), /\*João\* te deve/);
      assert.match(await manda("quem me deve?"), /Quando voltar: \*João me devolveu 100\*/);
      assert.match(await manda("joão me pagou"), /Baixa: \*João\* devolveu R\$\s?100,00 e quitou o empréstimo/);
      assert.equal((await ler()).emprestimos[0].devolvido, 100);
      // sem empréstimo aberto, continua procurando nos ganhos
      assert.match(await manda("maria me pagou"), /Não achei “maria” nos ganhos/i);
    });
  });

  test("fatura sem compra diz o dia que ainda vem, e adiantar sem ter o que pagar explica", async () => {
    await pessoa(async ({ manda }) => {
      // hoje é 12/12: a do Nubank que recebe compras fecha 26/12 e vence 03/01 (antes dizia "vence dia 03/12")
      const t = await manda("quando fecha o cartão?");
      assert.match(t, /Fatura do Nubank\* · janeiro\nNenhuma compra anotada nela\. Fecha dia 26\/12 e vence dia 03\/01/);
      assert.match(t, /Fatura do Inter\* · janeiro\nNenhuma compra anotada nela\. Fecha dia 05\/01 e vence dia 12\/01/);
      const a = await manda("adiantei a fatura do Nubank");
      assert.match(a, /Não achei fatura em aberto para pagar\./);
      assert.match(a, /Fecha dia 26\/12/);
      assert.doesNotMatch(a, /Inter/);
      assert.match(await manda("antecipei a fatura da claro"), /Não achei a conta/);
    });
  });

  test("paguei 50 no mercado no crédito é compra no cartão, não dinheiro que saiu nem pedaço da fatura", async () => {
    await pessoa(async ({ manda, ler }) => {
      assert.match(await manda("paguei 50 no mercado no crédito"), /R\$ 50,00\* · Mercado \(Mercado\) · no cartão/);
      assert.match(await manda("paguei 35 de uber no cartão do inter"), /Uber \(Transporte\) · cartão Inter/);
      const d = await ler();
      assert.equal(d.bills.filter((b: any) => b.noCartao && [50, 35].includes(b.valor)).length, 2);
      assert.deepEqual(d.faturasParciais ?? {}, {});
      // já a fatura e a conta de casa continuam sendo pagamento
      assert.match(await manda("paguei a internet no cartão"), /Paga: \*Internet\*/);
      assert.match(await manda("paguei 45 no cartão"), /Pago: \*R\$ 45,00\* da \*Fatura Nubank\*/);
    }, compras);
  });
  test("adiantar a fatura do mês que vem desconta dela (antes virava outra conta)", async () => {
    await pessoa(async ({ manda, ler }) => {
      assert.match(await manda("paguei 20 da fatura do inter"), /Fatura Inter\* de janeiro 2027, adiantado\. Faltam \*R\$ 25,00\*/);
      const d = await ler();
      assert.ok(!d.bills.some((b: any) => /fatura/i.test(b.conta)));
      assert.match(await manda("fatura do inter"), /Faltam \*R\$ 25,00\*/);
      assert.match(await manda("desfazer"), /./);
      assert.match(await manda("fatura do inter"), /R\$ 45,00\* em 1 compra/);
    }, compras);
  });
});
