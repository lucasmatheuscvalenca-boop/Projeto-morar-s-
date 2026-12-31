// Os cinco erros achados em 27/12 à tarde: o dinheiro que cai já com destino, a conta que volta depois de paga e apagada, a
// compra de quem não pode esperar, o que o app não faz e virava gasto, e o código do SMS que saía do app. E as contas que não
// fechavam nesse conserto: o ganho que cai em partes, a conta que volta de outro jeito, a reserva depois da compra e a parcela justa.
// Cada um com quem lê de verdade (simulado) e sem ele. Pessoas e valores inventados, sem rede.
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pedaco-2712-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
(Module as unknown as { _extensions: Record<string, () => void> })._extensions[".css"] = () => {};
const redeDeVerdade = globalThis.fetch;
after(() => { globalThis.fetch = redeDeVerdade; fs.rmSync(dir, { recursive: true, force: true }); });

const HOJE = "2026-12-12", MES = "2026-12", JAN = "2027-01";
type Saida = Record<string, unknown>;
const nada = { acoes: [], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
/** O que saiu do app para quem lê. */
let saiu: string[] = [];
const cerebro = (saida: Saida | null) => {
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    saiu.push(String(init?.body ?? ""));
    return saida
      ? new Response(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { headers: cabeca })
      : new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: 500, headers: cabeca });
  }) as typeof fetch;
};
cerebro(null);
const acao = (a: Saida) => ({ tipo: "", descricao: "", valor: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...a });
const fazer = (...acoes: Saida[]): Saida => ({ acoes: acoes.map(acao) });
const caiu = (valor: number, descricao: string) => ({ tipo: "recebimento", descricao, valor, data: HOJE });
const vai = (nome: string, para: string): Saida => ({ separa: { dividiu: false, grupos: [], ganhos: [{ nome, para }] } });
const gasto = (descricao: string, valor: number) => fazer({ tipo: "gasto", descricao, valor, data: HOJE });

type Doc = import("../src/lib/store").Doc;
interface Conversa {
  diz: (t: string, saida?: Saida | null, hoje?: string) => Promise<string>;
  ler: () => Promise<Doc>;
  mes: (key: string, hoje?: string) => Promise<import("../src/lib/finance").MonthView>;
  livre: (hoje?: string) => Promise<number>;
  separado: () => Promise<[string, number][]>;
}
let n = 0;
/** Salário de 2.800 já recebido, aluguel de 1.300 e luz de 180: R$ 480,00 livres, com 30% para guardar. */
async function pessoa(fn: (f: Conversa) => Promise<void>, ini?: (d: Doc) => void) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { separados } = await import("../src/lib/dinheiroComDono");
  const u = await criarUsuario(`Pessoa ${++n}`, `pedaco${n}`, `senha-de-teste-${n}-123`);
  await comUsuario(u.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-10-01T12:00:00Z";
      d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.settings.metaGuardar = 0.3;
      d.months = ["2026-10", "2026-11", MES].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [conta(10, "Aluguel", 1300, 15), conta(11, "Luz", 180, 20)];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50, action: 50 };
      ini?.(d);
    });
    const verMes = async (key: string, hoje = HOJE) => (await getComputed(hoje)).c.months.find((m) => m.key === key)!;
    await fn({
      diz: async (t, saida = null, hoje = HOJE) => {
        cerebro(saida); saiu = [];
        try { return (await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() })).reply.replace(/\u00a0/g, " ").replace(/\*/g, ""); } finally { cerebro(null); }
      },
      ler: readDoc,
      mes: verMes,
      livre: async (hoje = HOJE) => livreDoMes((await getComputed(hoje)).c.overview.atual!).livre,
      separado: async () => separados((await getComputed(HOJE)).c).map((x) => [x.para, x.valor]),
    });
  });
}
type Conta = Doc["recurring"][number];
const conta = (id: number, nome: string, valor: number, dia: number, mais: Partial<Conta> = {}): Conta => ({ id, conta: nome, valor, inicio: `${MES}-01`, parcelas: null, tipo: "Fixa", dia, ordem: id, ...mais });
const guardadoNoMes = (d: Doc) => d.months.find((m) => m.key === MES)?.guardado ?? 0;

describe("1. o dinheiro que cai já com destino", () => {
  const comissao = caiu(700, "Comissão"), guardar = { tipo: "guardar", descricao: "viagem", valor: 700, data: HOJE };
  // o que quem lê pode devolver para a mesma frase
  const leituras: [string, string, Saida | null][] = [
    ["caiu 700 de comissão, é pra viagem", "ganho e destino", { ...fazer(comissao), ...vai("Comissão", "viagem") }],
    ["caiu 700 de comissão, é pra viagem", "só o ganho", fazer(comissao)],
    ["caiu 700 de comissão, é pra viagem", "sem ninguém", null],
    ["recebi 700 de comissão e quero guardar pra viagem", "ganho e destino", { ...fazer(comissao), ...vai("Comissão", "viagem") }],
    ["recebi 700 de comissão e quero guardar pra viagem", "ganho e guardar", fazer(comissao, guardar)],
    ["recebi 700 de comissão e quero guardar pra viagem", "ganho, guardar e destino", { ...fazer(comissao, guardar), ...vai("Comissão", "viagem") }],
    ["recebi 700 de comissão e quero guardar pra viagem", "sem ninguém", null],
  ];
  for (const [frase, como, saida] of leituras) {
    it(`"${frase}" (${como}): fica separado, e o livre não muda`, () => pessoa(async ({ diz, ler, livre }) => {
      const r = await diz(frase, saida), d = await ler(), ganhos = d.incomes.filter((i) => i.id !== 1);
      assert.equal(ganhos.length, 1, r);
      assert.equal(ganhos[0].ganhoManual, 700);
      assert.equal(ganhos[0].dono?.para, "viagem", r);
      assert.equal(guardadoNoMes(d), 0, "não conta de novo nos 30%");
      assert.equal(await livre(), 480);
      assert.match(r, /Separei para a viagem/);
      await diz("desfazer");
      assert.equal(await livre(), 480);
      assert.equal((await ler()).incomes.length, 1, "o desfazer tira o ganho");
    }));
    it(`"${frase}" (${como}), com a meta Viagem: entra na meta, uma vez só`, () => pessoa(async ({ diz, ler, livre }) => {
      const r = await diz(frase, saida), d = await ler();
      assert.equal(d.metas[0].atual, 800, r);
      assert.equal(guardadoNoMes(d), 0);
      assert.equal(await livre(), 480);
      assert.match(r, /na meta Viagem/);
    }, (d) => { d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 100, prazo: null }] as unknown as Doc["metas"]; }));
  }
  for (const [como, saida] of [
    ["ganho e destino", { ...fazer(caiu(700, "")), ...vai("Dinheiro", "reforma") }],
    ["ganho e guardar", fazer(caiu(700, ""), { ...guardar, descricao: "reforma" })],
  ] as [string, Saida][])
    it(`"caiu 700, é da reforma", e quem lê diz que é para a reforma (${como}): separa este dinheiro, e só este`, () => pessoa(async ({ diz, ler, livre }) => {
      const r = await diz("caiu 700, é da reforma", saida), d = await ler();
      assert.equal(d.incomes.find((i) => i.id !== 1)?.dono?.para, "reforma", r);
      assert.equal(await livre(), 480);
      assert.equal(guardadoNoMes(d), 0);
      // o próximo dinheiro sem nome não é da reforma
      await diz("recebi 200", fazer(caiu(200, "")));
      assert.equal((await ler()).incomes.at(-1)?.dono, undefined);
      assert.equal(await livre(), 620, "os 200, menos os 30% de guardar");
    }));
  it("uma parte para a viagem: só ela é guardada, e o resto fica no livre", () => pessoa(async ({ diz, ler, livre }) => {
    await diz("recebi 1000 de comissão, 300 é pra viagem", { ...fazer(caiu(1000, "Comissão"), { ...guardar, valor: 300 }), ...vai("Comissão", "viagem") });
    const d = await ler();
    assert.equal(guardadoNoMes(d), 300);
    assert.equal(d.incomes.at(-1)?.dono, undefined);
    assert.ok((await livre()) > 480);
  }));
  it("quem já disse que guardou, e de quem veio, seguem como eram", async () => {
    await pessoa(async ({ diz, ler }) => {
      await diz("recebi 700 e guardei 700 pra viagem", fazer(caiu(700, ""), guardar));
      assert.equal(guardadoNoMes(await ler()), 700);
    });
    for (const [frase, de] of [["caiu 700, é da Ana", "Ana"], ["caiu 700, é do aluguel da casa", "Aluguel da casa"]]) await pessoa(async ({ diz, ler, livre }) => {
      await diz(frase, fazer(caiu(700, de)));
      assert.equal((await ler()).incomes.at(-1)?.dono, undefined, frase);
      assert.ok((await livre()) > 480, frase);
    });
  });
  it("\"separo em casa, carro e filha\" continua arrumando o que já está anotado", () => pessoa(async ({ diz, ler, mes }) => {
    await diz("separo em casa, carro e filha. gastei 50 de gasolina", { ...gasto("Gasolina", 50), separa: { dividiu: true, grupos: [{ nome: "Casa", itens: ["aluguel", "luz"] }, { nome: "Carro", itens: ["gasolina"] }, { nome: "Filha", itens: [] }], ganhos: [] } });
    const d = await ler();
    assert.equal((await mes(MES)).avulsas.at(-1)?.cat, "Carro");
    assert.deepEqual(d.separa?.grupos, ["Casa", "Carro", "Filha"]);
  }));
});

describe("2. a conta fixa que volta depois de paga e apagada", () => {
  const paga = (d: Doc) => { d.recurring.push(conta(12, "Internet", 95, 20)); };
  const volta = (valor: number, dia: number) => fazer({ tipo: "conta_fixa", descricao: "Internet", valor, dia });
  const fixa = async (f: Conversa, key: string) => (await f.mes(key, `${key}-12`)).recorrentes.filter((r) => r.recurring.conta === "Internet");
  for (const [como, frase, saida] of [["quem lê", "voltei com a internet, 95 todo dia 20", volta(95, 20)], ["sem ninguém", "internet 95 todo dia 20", null]] as const)
    it(`${como}: volta a valer nos meses que vêm, e dezembro continua pago`, () => pessoa(async (f) => {
      await f.diz("paguei a internet");
      await f.diz("apaga a internet");
      assert.equal((await fixa(f, JAN)).length, 0, "apagada, janeiro não tem");
      const livre = await f.livre(), r = await f.diz(frase, saida), jan = await fixa(f, JAN), dez = await fixa(f, MES);
      assert.equal(jan.length, 1, r);
      assert.equal(jan[0].valor, 95);
      assert.equal(jan[0].pago, false);
      assert.equal(dez.length, 1, "dezembro não cobra de novo");
      assert.equal(dez[0].pago, true);
      assert.equal(await f.livre(), livre);
      assert.doesNotMatch(r, /já pagou/i);
      // e o desfazer devolve o que era
      await f.diz("desfazer");
      assert.equal((await fixa(f, JAN)).length, 0);
    }, paga));
  it("com outro valor e outro dia: dezembro fica com o que foi pago, e o novo vale de janeiro em diante", () => pessoa(async (f) => {
    await f.diz("paguei a internet");
    await f.diz("apaga a internet");
    const livre = await f.livre(), r = await f.diz("voltei com a internet, 120 todo dia 10", volta(120, 10));
    assert.equal((await fixa(f, MES))[0].valor, 95);
    assert.equal((await fixa(f, MES))[0].pago, true);
    assert.equal(await f.livre(), livre);
    const jan = (await fixa(f, JAN))[0];
    assert.equal(jan?.valor, 120);
    assert.equal(jan.recurring.dia, 10);
    assert.doesNotMatch(r, /já pagou/i, "dezembro já está pago: não pergunta");
  }, paga));
  it("a de toda semana também volta", () => pessoa(async (f) => {
    const faxina = async (key: string) => (await f.mes(key, `${key}-12`)).recorrentes.filter((r) => r.recurring.conta === "Faxina");
    assert.equal((await faxina(JAN)).length, 0);
    await f.diz("voltei com a faxina, 100 toda sexta", fazer({ tipo: "conta_fixa", descricao: "Faxina", valor: 100, dia_semana: 5 }));
    assert.equal((await faxina(JAN)).length, 1);
  }, (d) => { d.recurring.push(conta(12, "Faxina", 100, 0, { dia: null, semana: 5, fim: MES })); d.recurringPaid.push({ recurringId: 12, month: MES, pago: true } as Doc["recurringPaid"][number]); }));
  it("a de todo ano também volta", () => pessoa(async (f) => {
    await f.diz("seguro do carro 1.200 todo ano em março dia 10");
    const { valorNoMes } = await import("../src/lib/finance"), { contaNoMes } = await import("../src/lib/finance");
    const d = await f.ler(), seguros = d.recurring.filter((r) => r.conta === "Seguro do carro" && contaNoMes(r, "2027-03"));
    assert.deepEqual(seguros.map((r) => valorNoMes(r, "2027-03")), [1200]);
    assert.ok(contaNoMes(seguros[0], "2026-03") && valorNoMes(seguros[0], "2026-03") === 1100, "a de 2026 fica como foi paga");
  }, (d) => { d.recurring.push(conta(12, "Seguro do carro", 1100, 10, { inicio: "2026-03-01", anual: true, fim: "2026-03" })); d.recurringPaid.push({ recurringId: 12, month: "2026-03", pago: true } as Doc["recurringPaid"][number]); }));
  it("a conta nova, e a mudança de valor de uma conta que não saiu, seguem como eram", () => pessoa(async (f) => {
    await f.diz("agora a internet é 120 todo dia 20", volta(120, 20));
    const dez = await fixa(f, MES);
    assert.equal(dez.length, 1);
    assert.equal(dez[0].valor, 120, "sem pagar nem apagar, o valor novo vale já neste mês");
  }, paga));
});

describe("3. a compra de quem não pode esperar", () => {
  const FRASE = "Minha geladeira quebrou, posso comprar uma de 3.500?";
  const quer = (descricao: string, valor: number) => fazer({ tipo: "posso_gastar", descricao, valor });
  const salario = (v: number, guardar = 0.3) => (d: Doc) => { d.incomes[0].ganhoManual = v; d.settings.metaGuardar = guardar; };
  const vezes = (r: string) => Number(r.match(/\b(?:em|de) (\d{1,2})x\b/i)?.[1] ?? 0);
  const ESPERAR = /O melhor é em|Espere até|Agora aperta|espere o dinheiro|melhor é esperar/i;
  for (const [como, saida] of [["quem lê", quer("Geladeira", 3500)], ["sem ninguém", null]] as [string, Saida | null][]) {
    it(`${como}: diz em quantas vezes comprar já, quanto fica por mês e o que aperta`, () => pessoa(async ({ diz }) => {
      const r = await diz(FRASE, saida), primeira = r.split("\n").filter(Boolean)[0], v = vezes(primeira);
      assert.doesNotMatch(r, ESPERAR);
      assert.ok(v >= 2 && v <= 12, primeira);
      const parcela = (3500 / v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      assert.ok(r.includes(`R$ ${parcela}`), r);
      assert.match(r, /guardar/, "o que aperta: o que ela guardaria");
      assert.match(r.trim(), /Se der para esperar, à vista em março\./);
    }));
    it(`${como}: o número de vezes é o da pessoa, e não um fixo`, async () => {
      const achados: number[] = [];
      for (const s of [2300, 2800, 4500]) await pessoa(async ({ diz }) => { achados.push(vezes((await diz(FRASE, saida)).split("\n")[0])); }, salario(s));
      assert.ok(new Set(achados).size > 1, achados.join(", "));
      assert.ok(achados.every((v) => v >= 2 && v <= 12), achados.join(", "));
    });
    it(`${como}: se nem parcelado cabe, diz isso e quanto falta`, () => pessoa(async ({ diz }) => {
      const r = await diz(FRASE, saida);
      assert.match(r, /não cabe, nem em 12x/);
      // 1.600 menos 1.480 de contas: sobram 120, e a parcela é de 291,67
      assert.match(r, /falta[m]? R\$ 171,67/i, r);
      assert.doesNotMatch(r, ESPERAR);
    }, salario(1600, 0)));
  }
  it("vale para qualquer coisa que a pessoa diga que quebrou, foi roubada ou é urgente", async () => {
    for (const [frase, nome, valor] of [
      ["meu celular foi roubado, posso comprar um de 2.800?", "Celular", 2800],
      ["a máquina de lavar pifou, dá pra comprar uma de 2.900?", "Máquina de lavar", 2900],
      ["posso comprar um notebook de 3.000? preciso agora, é urgente", "Notebook", 3000],
      ["não dá para esperar: posso comprar um sofá de 3.200?", "Sofá", 3200],
      ["minha tv estragou, posso comprar outra de 3.000?", "TV", 3000],
    ] as const) for (const saida of [quer(nome, valor), null]) await pessoa(async ({ diz }) => {
      const r = await diz(frase, saida);
      assert.doesNotMatch(r, ESPERAR, `${frase}\n${r}`);
      assert.match(r, /\d{1,2}x/, `${frase}\n${r}`);
    });
  });
  it("quem guarda 0%: o dia a dia conta, e não sai o menor número de vezes que come o dinheiro do mercado", async () => {
    // 1.800 de salário, 820 de contas e 900 de mercado por mês: em 4x sobrariam 105 para o mês inteiro
    const vive = (gasta: number, ganha: number, aluguel: number) => (d: Doc) => {
      salario(ganha, 0)(d);
      d.recurring[0].valor = aluguel;
      d.incomes.push(...["2026-10", "2026-11"].map((month, k) => ({ ...d.incomes[0], id: 20 + k, month })));
      d.bills.push(...["2026-10", "2026-11"].map((month, k) => ({ id: 30 + k, month, conta: "Mercado", tipo: "Variável" as const, dia: 12, valor: gasta, pago: true, noCartao: false, origem: "app" as const, createdAt: `${month}-12T12:00:00Z` })));
    };
    for (const [gasta, ganha, aluguel] of [[900, 1800, 640], [1350, 2400, 870]] as const) for (const saida of [quer("Geladeira", 3500), null]) await pessoa(async ({ diz }) => {
      const r = await diz(FRASE, saida);
      assert.equal(vezes(r.split("\n").filter(Boolean)[0]), 12, r);
    }, vive(gasta, ganha, aluguel));
  });
  it("quem pode esperar continua ouvindo a data melhor", async () => {
    for (const frase of ["posso comprar uma geladeira de 3.500?", "minha geladeira não quebrou, mas posso comprar uma de 3.500?", "posso comprar uma geladeira de 3.500? não é urgente"]) await pessoa(async ({ diz }) => {
      assert.match(await diz(frase, quer("Geladeira", 3500)), /O melhor é em março, à vista/, frase);
    });
  });
  it("com dívida cara no cartão, quem não pode esperar também ouve como comprar", () => pessoa(async ({ diz }) => {
    const r = await diz(FRASE, quer("Geladeira", 3500));
    assert.doesNotMatch(r, /^Primeiro/);
    assert.ok(vezes(r) >= 2, r);
  }, (d) => { d.dividas = [{ id: 1, nome: "Cartão", saldo: 2000, juros: 0.14, parcela: null, criadaEm: "2026-11-01" }] as unknown as Doc["dividas"]; }));
  it("todo número da resposta passa na conferência: quem lê pode repetir, e um inventado não sai", () => pessoa(async ({ diz }) => {
    const r = await diz(FRASE, quer("Geladeira", 3500)), v = vezes(r), reais = [...r.matchAll(/R\$ [\d.]+,\d{2}/g)].map((x) => x[0]);
    assert.ok(reais.length >= 2, r);
    for (const n of new Set(reais)) {
      const fala = `Olhei as suas contas: em ${v}x, o número que pesa é ${n}.`;
      assert.ok((await diz("me explica melhor essa conta?", { resposta: fala })).includes(fala), n);
    }
    assert.doesNotMatch(await diz("me explica melhor essa conta?", { resposta: "Em 9x ficam R$ 413,27 por mês." }), /413,27/);
  }));
  it("quem lê sabe que, sem poder esperar, não é para mandar esperar", async () => {
    const { promptDaConversa } = await import("../src/lib/ai");
    const linha = promptDaConversa({ today: HOJE, contasEmAberto: [], ganhos: [] } as unknown as Parameters<typeof promptDaConversa>[0]).map((x) => x.text).join("\n").split("\n").find((l) => l.startsWith("- Compra com valor")) ?? "";
    assert.match(linha, /Quebrou, foi roubado ou é urgente[^\n]*nunca a mande esperar/);
  });
});

describe("4. o que o app não faz nunca vira gasto", () => {
  const nadaMudou = (d: Doc) => { assert.equal(d.bills.length, 0); assert.equal(d.incomes.length, 1); assert.equal(d.recurring.length, 2); assert.equal((d.emprestimos ?? []).length, 0); };
  for (const [frase, nome, valor] of [
    ["gera um boleto de 80 pra cliente", "Boleto", 80],
    ["gera um pix de 80 pra cliente", "Pix", 80],
    ["tem como gerar um boleto de 80?", "Boleto", 80],
    ["emite uma nota de 200", "Nota", 200],
    ["me gera um boleto de 80", "Boleto", 80],
    ["quero gerar um boleto de 80 pra minha cliente", "Boleto cliente", 80],
    ["preciso emitir uma nota fiscal de 200", "Nota fiscal", 200],
    ["faz um boleto de 80 pra cliente", "Boleto", 80],
    ["cria um boleto de 80", "Boleto", 80],
    ["emite um recibo de 100", "Recibo", 100],
    ["gerar boleto de 80", "Boleto", 80],
  ] as const)
    for (const [como, saida] of [["quem lê viu um gasto", gasto(nome, valor)], ["sem ninguém", null]] as [string, Saida | null][])
      it(`"${frase}" (${como})`, () => pessoa(async ({ diz, ler }) => {
        const r = await diz(frase, saida);
        assert.match(r, /^Não consigo te ajudar com isso\. Eu consigo te ajudar a cobrar /);
        assert.doesNotMatch(r, /Anotado/);
        nadaMudou(await ler());
      }));
  it("nem conta a pagar: quem gera o boleto recebe, e não paga", () => pessoa(async ({ diz, ler }) => {
    assert.match(await diz("gera um boleto de 80 pra cliente", fazer({ tipo: "conta_avulsa", descricao: "Boleto", valor: 80, data: HOJE })), /^Não consigo te ajudar com isso\./);
    nadaMudou(await ler());
  }));
  it("o gasto dito na mesma mensagem fica, uma vez só", () => pessoa(async ({ diz, ler }) => {
    await diz("gastei 50 no mercado e gera um boleto de 80 pra cliente");
    assert.deepEqual((await ler()).bills.map((b) => b.valor), [50]);
  }));
  it("o exemplo que ele dá funciona", () => pessoa(async ({ diz, ler }) => {
    const { NAO_FAZ } = await import("../src/lib/naoFaz");
    const x = NAO_FAZ.find((y) => /boleto, nota/.test(y.pede))!;
    assert.match(await diz(x.exemplo!), /Cobrança pronta: R\$ 50,00 para João/);
    nadaMudou(await ler());
  }));
  for (const frase of ["faz um pix de 50 pro João", "me manda um pix de 20"])
    for (const saida of [gasto("Pix", 50), gasto("Pix", 20), null])
      it(`"${frase}" segue sem virar gasto (${saida ? "quem lê viu um gasto" : "sem ninguém"})`, () => pessoa(async ({ diz, ler }) => {
        await diz(frase, saida);
        nadaMudou(await ler());
      }));
  for (const [frase, nome, valor] of [["paguei um boleto de 80", "Boleto", 80], ["fiz um pix de 50 pro João", "João", 50], ["paguei 200 pra emitir a nota", "Nota", 200], ["comprei 200 de nota fiscal paulista", "Nota", 200]] as const)
    it(`"${frase}" continua sendo gasto`, async () => {
      await pessoa(async ({ diz, ler }) => { await diz(frase, gasto(nome, valor)); assert.deepEqual((await ler()).bills.map((b) => b.valor), [valor]); });
      if (/^(?:paguei um|fiz)/.test(frase)) await pessoa(async ({ diz, ler }) => { await diz(frase); assert.deepEqual((await ler()).bills.map((b) => b.valor), [valor]); });
    });
  it("cobrar, o boleto que ela recebeu e a nota do mercado não são recusados", async () => {
    const { pedidoNaMensagem } = await import("../src/lib/naoFaz");
    for (const t of ["cobra o João 50", "faz a cobrança do João", "chegou um boleto de 80", "o boleto de 80 vence dia 20", "manda a foto do boleto?", "a nota do mercado deu 200", "tirei nota 8 na prova", "gera o relatório do mês", "guarda a nota de 200", "criar uma meta de 200"]) assert.equal(pedidoNaMensagem(t), null, t);
  });
});

describe("5. o código que chega por SMS não sai do app", () => {
  const esconde: [string, RegExp][] = [
    ["chegou aqui o código 483920", /483920/],
    ["meu código é 483 920", /483 ?920/],
    ["o token do banco deu 5521", /5521/],
    ["código 483920", /483920/],
    ["chegou um código 483920 do banco", /483920/],
    ["recebi o código 483920", /483920/],
    ["chegou um sms com o código 483920", /483920/],
    ["483920 é o código", /483920/],
    ["seu código Itaú: 483920", /483920/],
    ["G-483920 é seu código do Google", /483920/],
    ["o token deu 552 188", /552 ?188/],
    ["o código deu 483920", /483920/],
    ["me mandaram o código 483920", /483920/],
    ["chegou aqui o código 4 8 3 9 2 0", /4 8 3/],
    ["veio um código aqui 483920", /483920/],
    ["o código que chegou no celular foi 483920", /483920/],
    ["chegou aqui o codigo do nubank 483920", /483920/],
    ["código sms 483920", /483920/],
    ["o código chegou: 483920", /483920/],
    ["Seu código é 483920. Não compartilhe com ninguém.", /483920/],
    ["chegou o código 483920 e gastei 50 no mercado", /483920/],
  ];
  it("some antes de sair, e também na leitura do próprio app", async () => {
    const { semSegredos, semSenha } = await import("../src/lib/segredos");
    for (const [t, numero] of esconde) {
      assert.doesNotMatch(semSegredos(t), numero, t);
      assert.doesNotMatch(semSenha(t), numero, t);
    }
    assert.match(semSegredos("chegou o código 483920 e gastei 50 no mercado"), /gastei 50 no mercado/);
  });
  it("valor, código do boleto e outros códigos ficam como estão", async () => {
    const { semSegredos, semSenha } = await import("../src/lib/segredos");
    for (const t of ["o conserto do código do portão deu 480", "o conserto do código do portão deu 4800", "paguei o código do boleto, deu 480", "o boleto do código deu 480", "código promocional me deu 50 de desconto",
      "usei o código e ganhei 1000", "comprei um código de jogo por 2000", "gastei 1200 no curso de código", "o código da viagem deu 3500", "paguei 4800 pelo código do portão", "token do ônibus deu 120", "troquei o código do portão, 4800 reais",
      "código 4800 reais", "chegou aqui o código do boleto, 4800 reais", "chegou a conta, 4830", "o portão deu 4800", "recebi 1200 de comissão"])
      for (const f of [semSegredos, semSenha]) assert.equal(f(t), t, t);
    const linha = "código do boleto 34191790010104351004791020150008291070026000";
    assert.equal(semSenha(linha), linha, "o app lê a linha digitável");
    assert.match(semSegredos("código 34191 79001 01043 51004 79102 01500 08291 07002 6000"), /^código \(código de boleto escondido\)$/);
  });
  for (const t of ["chegou aqui o código 483920", "meu código é 483 920", "o token do banco deu 5521"])
    it(`"${t}": o número não vai para quem lê, não vira gasto e não fica na conversa`, () => pessoa(async ({ diz, ler }) => {
      await diz(t, { resposta: "Certo." });
      assert.doesNotMatch(saiu.join("\n"), /483 ?920|5521/);
      const d = await ler();
      assert.equal(d.bills.length, 0);
      assert.doesNotMatch(JSON.stringify(d.conversa), /483 ?920|5521/);
      await diz(t);
      assert.equal((await ler()).bills.length, 0, "sem ninguém para ler, também não é gasto");
    }));
});

type Ganho = Doc["incomes"][number];
const previsto = (id: number, descricao: string, valor: number, mais: Partial<Ganho> = {}): Ganho => ({ id, month: MES, descricao, tipo: "Comissão", valorSistema: null, ganhoManual: valor, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, dia: 20, ...mais });

describe("6. o ganho previsto que cai em partes, com destino só numa delas", () => {
  const comissao = (d: Doc) => { d.incomes.push(previsto(2, "Comissão", 1000)); };
  const viagem = (d: Doc) => { d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 100, prazo: null }] as unknown as Doc["metas"]; };
  const caiuDe = (valor: number, nome: string, saida: boolean) => (saida ? fazer(caiu(valor, nome)) : null);
  for (const com of [true, false]) {
    const como = com ? "quem lê" : "sem ninguém";
    it(`${como}: só os 400 da viagem saem do livre, e continuam separados quando cai o resto`, () => pessoa(async (f) => {
      assert.equal(await f.livre(), 1180, "2.800 e os 1.000 previstos");
      const r = await f.diz("caiu 400 de comissão, é pra viagem", caiuDe(400, "Comissão", com));
      // (2.800 + 600) x 0,7 - 1.480
      assert.equal(await f.livre(), 900, r);
      assert.deepEqual(await f.separado(), [["viagem", 400]]);
      const r2 = await f.diz("caiu 600 de comissão", caiuDe(600, "Comissão", com));
      assert.equal(await f.livre(), 900, r2);
      assert.deepEqual(await f.separado(), [["viagem", 400]], "os 600 são livres, os 400 não");
      await f.diz("desfazer");
      await f.diz("desfazer");
      assert.equal(await f.livre(), 1180);
    }, comissao));
    it(`${como}: com a meta Viagem, os 400 contam uma vez só`, () => pessoa(async (f) => {
      const r = await f.diz("caiu 400 de comissão, é pra viagem", caiuDe(400, "Comissão", com));
      assert.equal(await f.livre(), 900, r);
      assert.equal((await f.ler()).metas[0].atual, 500);
      await f.diz("caiu 600 de comissão", caiuDe(600, "Comissão", com));
      assert.equal(await f.livre(), 900);
      assert.equal((await f.ler()).metas[0].atual, 500);
      assert.equal(guardadoNoMes(await f.ler()), 0);
    }, (d) => { comissao(d); viagem(d); }));
    it(`${como}: o salário em duas partes`, () => pessoa(async (f) => {
      await f.diz("caiu 800 de salário, é pra viagem", caiuDe(800, "Salário", com));
      // 2.000 x 0,7 - 1.480
      assert.equal(await f.livre(), -80);
      await f.diz("caiu 2000 de salário", caiuDe(2000, "Salário", com));
      assert.equal(await f.livre(), -80);
    }, (d) => { d.incomes[0].status = "Pendente"; }));
  }
  it("a regra que ela deu (\"a comissão é para a viagem\") continua valendo para o ganho inteiro", () => pessoa(async (f) => {
    await f.diz("a comissão é para a viagem");
    await f.diz("caiu 400 de comissão");
    assert.equal(await f.livre(), 480);
    await f.diz("caiu 600 de comissão");
    assert.equal(await f.livre(), 480);
    assert.deepEqual((await f.separado()).map((x) => x[1]), [1000]);
  }, comissao));
  it("cada parte para um lugar: as duas ficam separadas", () => pessoa(async (f) => {
    await f.diz("caiu 400 de comissão, é pra viagem");
    const r = await f.diz("caiu 600 de comissão, é pra reforma");
    assert.equal(await f.livre(), 480, r);
    assert.equal((await f.separado()).reduce((a, x) => a + x[1], 0), 1000);
  }, comissao));
});

describe("7. a conta que volta de outro jeito: o que já foi pago fica como foi", () => {
  const linha = async (f: Conversa, key: string, nome = "Faxina", hoje = HOJE) => (await f.mes(key, hoje)).recorrentes.filter((r) => r.recurring.conta === nome).map((r) => [r.valor, r.pago]);
  const mensal = (d: Doc) => { d.recurring.push(conta(12, "Faxina", 300, 10)); };
  const semanal = (d: Doc) => { d.recurring.push(conta(12, "Faxina", 100, 0, { dia: null, semana: 5 })); };
  const toda = (valor: number) => fazer({ tipo: "conta_fixa", descricao: "Faxina", valor, dia_semana: 5 }), todoDia = (valor: number, nome = "Faxina") => fazer({ tipo: "conta_fixa", descricao: nome, valor, dia: 10 });
  const JANEIRO = "2027-01-12";
  for (const com of [true, false]) {
    const como = com ? "quem lê" : "sem ninguém";
    for (const apaga of [true, false]) it(`${como}: 300 por mês, paga${apaga ? " e apagada" : ""}, vira 100 por semana só de janeiro em diante`, () => pessoa(async (f) => {
      await f.diz("paguei a faxina");
      if (apaga) await f.diz("apaga a faxina");
      const antes = await f.ler(), r = await f.diz("faxina 100 toda sexta", com ? toda(100) : null);
      // dezembro: 2.800 x 0,7 - 1.300 - 180 - 300. Era 1.200 pago e livre de -720
      assert.deepEqual(await linha(f, MES), [[300, true]], r);
      assert.equal(await f.livre(), 180);
      assert.deepEqual(await linha(f, JAN, "Faxina", JANEIRO), [[500, false]], "janeiro de 2027 tem 5 sextas");
      assert.match(r, /5x em janeiro \(R\$ 500,00\)/, "e a resposta fala do mês em que começa");
      await f.diz("desfazer");
      assert.deepEqual((await f.ler()).recurring, antes.recurring);
    }, mensal));
    it(`${como}: no dia 2 de janeiro também`, () => pessoa(async (f) => {
      const h = "2027-01-02";
      await f.diz("paguei a faxina", null, h);
      await f.diz("apaga a faxina", null, h);
      await f.diz("faxina 100 toda sexta", com ? toda(100) : null, h);
      assert.deepEqual(await linha(f, JAN, "Faxina", h), [[300, true]]);
      assert.deepEqual(await linha(f, "2027-02", "Faxina", "2027-02-10"), [[400, false]]);
    }, (d) => { d.recurring.push(conta(12, "Faxina", 300, 10, { inicio: "2027-01-01" })); }));
    it(`${como}: 100 por semana, paga e apagada, vira 300 por mês`, () => pessoa(async (f) => {
      await f.diz("paguei a faxina do mês");
      await f.diz("apaga a faxina");
      await f.diz("faxina 300 todo dia 10", com ? todoDia(300) : null);
      assert.deepEqual(await linha(f, MES), [[400, true]], "as 4 sextas de dezembro, pagas");
      assert.deepEqual(await linha(f, JAN, "Faxina", JANEIRO), [[300, false]], "uma vez por mês, e não por semana");
    }, semanal));
    it(`${como}: a do ano que vira mensal cai todo mês`, () => pessoa(async (f) => {
      await f.diz("paguei o seguro");
      await f.diz("apaga o seguro");
      await f.diz("seguro 100 todo dia 10", com ? todoDia(100, "Seguro") : null);
      assert.deepEqual(await linha(f, MES, "Seguro"), [[1200, true]]);
      for (const m of [JAN, "2027-02", "2027-12"]) assert.deepEqual(await linha(f, m, "Seguro", `${m}-05`), [[100, false]], m);
    }, (d) => { d.recurring.push(conta(12, "Seguro", 1200, 10, { anual: true })); }));
  }
  for (const [como, saida] of [["quem lê", (v: number) => todoDia(v)], ["sem ninguém", () => null]] as [string, (v: number) => Saida | null][])
    it(`${como}: "faxina 400 todo dia 10", que era 100 por semana e já foi paga: janeiro é 400, e não 2.000`, () => pessoa(async (f) => {
      await f.diz("paguei a faxina do mês");
      await f.diz("faxina 400 todo dia 10", saida(400));
      assert.deepEqual(await linha(f, MES), [[400, true]]);
      assert.deepEqual(await linha(f, JAN, "Faxina", JANEIRO), [[400, false]]);
      assert.equal(await f.livre(), 80);
    }, semanal));
  it("paga, e só o dia da semana ou o valor muda: o mês pago fica com o que foi pago, e o desfazer volta tudo", async () => {
    await pessoa(async (f) => {
      await f.diz("paguei a faxina do mês");
      const antes = await f.ler();
      await f.diz("faxina 100 toda quinta");
      // dezembro de 2026 tem 4 sextas e 5 quintas
      assert.deepEqual(await linha(f, MES), [[400, true]]);
      await f.diz("desfazer");
      assert.deepEqual((await f.ler()).recurring, antes.recurring);
    }, semanal);
    await pessoa(async (f) => {
      await f.diz("paguei a faxina");
      await f.diz("faxina 350 todo dia 10");
      assert.deepEqual(await linha(f, MES), [[300, true]]);
      assert.deepEqual(await linha(f, JAN, "Faxina", JANEIRO), [[350, false]]);
      assert.equal(await f.livre(), 180);
    }, mensal);
  });
  it("sem pagar nem apagar, o jeito novo vale já neste mês, e o mês passado fica como foi", () => pessoa(async (f) => {
    await f.diz("faxina 300 todo dia 10");
    assert.deepEqual(await linha(f, MES), [[300, false]]);
    assert.deepEqual(await linha(f, "2026-11"), [[400, true]], "novembro teve 4 sextas de 100, pagas");
  }, (d) => { semanal(d); d.recurring.at(-1)!.inicio = "2026-11-01"; d.recurringPaid.push({ recurringId: 12, month: "2026-11", pago: true } as Doc["recurringPaid"][number]); }));
  it("mudando duas vezes seguidas, dezembro continua com o que foi pago", () => pessoa(async (f) => {
    await f.diz("paguei a faxina");
    await f.diz("faxina 100 toda sexta");
    assert.match(await f.diz("faxina 80 toda sexta"), /5x em janeiro \(R\$ 400,00\)/);
    assert.deepEqual(await linha(f, MES), [[300, true]]);
    assert.deepEqual(await linha(f, JAN, "Faxina", JANEIRO), [[400, false]]);
    await f.diz("faxina 250 todo dia 10");
    assert.deepEqual(await linha(f, MES), [[300, true]]);
    assert.deepEqual(await linha(f, JAN, "Faxina", JANEIRO), [[250, false]]);
  }, mensal));
  it("dezembro volta a ficar em aberto, e ela repete a frase: dezembro também passa a ser por semana", () => pessoa(async (f) => {
    await f.diz("paguei a faxina");
    await f.diz("faxina 100 toda sexta");
    assert.deepEqual(await linha(f, MES), [[300, true]]);
    await f.diz("não paguei a faxina");
    assert.deepEqual(await linha(f, MES), [[300, false]]);
    await f.diz("faxina 100 toda sexta");
    assert.deepEqual(await linha(f, MES), [[400, false]], "as 4 sextas de dezembro");
    assert.deepEqual(await linha(f, JAN, "Faxina", JANEIRO), [[500, false]]);
  }, mensal));
  it("o valor marcado só para janeiro era do jeito de antes, e sai; o de dezembro, já pago, fica", () => pessoa(async (f) => {
    await f.diz("paguei a faxina");
    assert.deepEqual([await linha(f, MES), await linha(f, JAN, "Faxina", JANEIRO)], [[[320, true]], [[350, false]]]);
    await f.diz("faxina 100 toda sexta");
    assert.deepEqual([await linha(f, MES), await linha(f, JAN, "Faxina", JANEIRO)], [[[320, true]], [[500, false]]]);
  }, (d) => { d.recurring.push(conta(12, "Faxina", 300, 10, { valoresMes: { [MES]: 320, [JAN]: 350 } })); }));
  it("janeiro pago adiantado: apagar e voltar não põe janeiro em aberto", () => pessoa(async (f) => {
    await f.diz("paguei a internet");
    await f.diz("paguei a internet de janeiro");
    const r = await f.diz("apaga a internet");
    assert.match(r, /de fevereiro em diante/);
    assert.deepEqual(await linha(f, JAN, "Internet", JANEIRO), [[95, true]], "apagada, janeiro continua pago");
    await f.diz("internet 120 todo dia 20");
    assert.deepEqual(await linha(f, MES, "Internet"), [[95, true]]);
    assert.deepEqual(await linha(f, JAN, "Internet", JANEIRO), [[95, true]]);
    assert.deepEqual(await linha(f, "2027-02", "Internet", "2027-02-10"), [[120, false]]);
  }, (d) => { d.recurring.push(conta(12, "Internet", 95, 20)); }));
});

describe("8. a reserva depois da compra, e a parcela que cabe por pouco", () => {
  const FRASE = "Minha geladeira quebrou, posso comprar uma de 3.500?";
  const quer = fazer({ tipo: "posso_gastar", descricao: "Geladeira", valor: 3500 });
  const tem = (salario: number, guardar: number, guardado = 0, dezembro: number | null = null) => (d: Doc) => {
    d.incomes[0].ganhoManual = salario; d.settings.metaGuardar = guardar;
    d.months[1].guardado = guardado || null; d.months[2].guardado = dezembro;
  };
  for (const [como, saida] of [["quem lê", quer], ["sem ninguém", null]] as [string, Saida | null][]) {
    // 1.600 de salário e 1.480 de contas: as contas cabem. 5.000 - 3.500 = 1.500. Guardando 480 em dezembro, faltam 360 para as
    // contas, e eles saem do guardado: 5.480 - 360 - 3.500 = 1.620
    for (const [quem, fica, ini] of [["30% para guardar, sem guardar dezembro", "1.500", tem(1600, 0.3, 5000)], ["30%, com dezembro já guardado", "1.620", tem(1600, 0.3, 5000, 480)], ["0% para guardar", "1.500", tem(1600, 0, 5000)]] as const)
      it(`${como}, ${quem}: a reserva fica com R$ ${fica},00, mais de um mês de contas`, () => pessoa(async ({ diz }) => {
        const r = await diz(FRASE, saida);
        assert.match(r, /Compre à vista, com o guardado/, r);
        assert.ok(r.includes(`Reserva depois: R$ ${fica},00`), r);
        assert.doesNotMatch(r, /menos de um mês/);
      }, ini));
    for (const guardar of [0.3, 0]) it(`${como}, ${guardar * 100}% e 3.600 guardados: dá para pagar, e sobram R$ 100,00`, () => pessoa(async ({ diz }) => {
      const r = await diz(FRASE, saida);
      assert.match(r, /O que cobre agora é o guardado/, r);
      assert.match(r, /a reserva fica com R\$ 100,00: menos de um mês de contas/);
    }, tem(1600, guardar, 3600)));
    for (const [salario, sobra] of [[1800, "28,33"], [1780, "8,33"], [1850, "78,33"]] as const)
      it(`${como}, salário de ${salario}: em 12x aperta, e diz que sobram só R$ ${sobra}`, async () => {
        for (const guardar of [0.3, 0]) await pessoa(async ({ diz }) => {
          const r = await diz(FRASE, saida);
          assert.match(r, /^Compre em 12x, mas aperta\./, r);
          assert.ok(r.includes(`com só R$ ${sobra}`), r);
        }, tem(salario, guardar));
      });
    it(`${como}: o mês apertado no meio também avisa`, () => pessoa(async ({ diz }) => {
      const r = await diz(FRASE, saida);
      // março: 2.800 - 1.480 - 900 do seguro - 291,67
      assert.match(r, /^Compre em 12x, mas aperta\./, r);
      assert.match(r, /março fica com só R\$ 128,33/);
    }, (d) => { d.recurring.push(conta(12, "Seguro do carro", 900, 10, { anual: true, inicio: "2026-03-01" })); d.recurringPaid.push({ recurringId: 12, month: "2026-03", pago: true } as Doc["recurringPaid"][number]); }));
    it(`${como}: com folga, continua "cabe, se você guardar menos"`, () => pessoa(async ({ diz }) => {
      assert.match(await diz(FRASE, saida), /^Compre em \d{1,2}x: cabe, se você guardar menos\./);
    }));
  }
  it("quem gastou mais do que entrou continua com a falta saindo da reserva", () => pessoa(async ({ diz }) => {
    // 1.600 - 1.480 - 400 gastos: faltam 280. 5.000 - 280 - 3.500 = 1.220
    assert.match(await diz(FRASE, quer), /R\$ 1\.220,00/);
  }, (d) => { tem(1600, 0.3, 5000)(d); d.bills.push({ id: 40, month: MES, conta: "Mercado", valor: 400, pago: true, vence: null, ordem: 1, dia: 8 } as unknown as Doc["bills"][number]); }));
});

describe("9. o destino não se perde no caminho", () => {
  const comissao = (d: Doc) => { d.incomes.push(previsto(2, "Comissão", 1000)); };
  for (const [como, saida] of [["quem lê", fazer(caiu(1000, ""))], ["sem ninguém", null]] as [string, Saida | null][]) {
    it(`${como}: "é pra viagem", o app pergunta qual é, e ela responde "outro dinheiro"`, () => pessoa(async (f) => {
      const p = await f.diz("caiu 1000, é pra viagem", saida);
      assert.match(p, /\?/, "pergunta se é a comissão");
      const r = await f.diz("outro dinheiro");
      // os 1.000 da viagem não entram no livre: continua o salário e a comissão que ainda vem
      assert.equal(await f.livre(), 1180, r);
      assert.deepEqual(await f.separado(), [["viagem", 1000]]);
    }, comissao));
    it(`${como}: idem, com a meta Viagem`, () => pessoa(async (f) => {
      await f.diz("caiu 1000, é pra viagem", saida);
      const r = await f.diz("outro dinheiro");
      assert.equal(await f.livre(), 1180, r);
      assert.equal((await f.ler()).metas[0].atual, 1100);
    }, (d) => { comissao(d); d.metas = [{ id: 1, nome: "Viagem", alvo: 3000, atual: 100, prazo: null }] as unknown as Doc["metas"]; }));
  }
  for (const [frase, nome] of [["caiu 500 de comissão da Loja Azul, é pra viagem", "Comissão da Loja Azul"], ["recebi 500 de freela do João, vai pra viagem", "Freela do João"]] as const)
    for (const [como, saida] of [["quem lê", fazer(caiu(500, nome))], ["sem ninguém", null]] as [string, Saida | null][])
      it(`"${frase}" (${como}): separa`, () => pessoa(async (f) => {
        const r = await f.diz(frase, saida);
        assert.equal(await f.livre(), 480, r);
        assert.deepEqual(await f.separado(), [["viagem", 500]]);
      }));
});

describe("10. destino só quando é destino", () => {
  const leituras = (valor: number, nome: string, para: string): [string, Saida | null][] => [
    ["só o ganho", fazer(caiu(valor, nome))],
    ["ganho e regra", { ...fazer(caiu(valor, nome)), ...vai(nome, para) }],
    ["ganho e guardar", fazer(caiu(valor, nome), { tipo: "guardar", descricao: para, valor, data: HOJE })],
    ["sem ninguém", null],
  ];
  const pendente = (d: Doc) => { d.incomes[0].status = "Pendente"; };
  // o banco, o cartão, o mês e o dia a dia não são destino, venha de quem vier
  for (const [como, para] of [["é pra", "esse mês"], ["vai pro", "banco"], ["é pro", "Nubank"], ["é pra", "despesas"], ["é pra", "comer"], ["é pro", "cartão"], ["é pra", "fatura"], ["vai pro", "bolso"], ["é pra", "janeiro"], ["vai pra", "minha conta"], ["é pro", "dia a dia"], ["é pra", "gastar"]])
    it(`"recebi 2800 de salário, ${como} ${para}": o salário continua no livre`, async () => {
      for (const [quem, saida] of leituras(2800, "Salário", para)) await pessoa(async (f) => {
        const r = await f.diz(`recebi 2800 de salário, ${como} ${para}`, saida);
        assert.equal(await f.livre(), 480, `${quem}: ${r}`);
        assert.deepEqual(await f.separado(), [], quem);
        assert.equal(guardadoNoMes(await f.ler()), 0, quem);
        assert.equal((await f.ler()).separa?.ganhos?.length ?? 0, 0, `${quem}: nem vira regra`);
      }, pendente);
    });
  // fora da lista curta, o app não tira do livre por conta própria
  for (const para of ["família", "casa", "dívida", "mercado", "aluguel"]) it(`"recebi 2800 de salário, é pra ${para}": o salário inteiro não sai do livre`, async () => {
    for (const [quem, saida] of leituras(2800, "Salário", para).filter((x) => x[0] !== "ganho e guardar")) await pessoa(async (f) => {
      const r = await f.diz(`recebi 2800 de salário, é pra ${para}`, saida);
      assert.equal(await f.livre(), 480, `${quem}: ${r}`);
      assert.deepEqual(await f.separado(), [], quem);
    }, pendente);
  });
  // e o que se junta sai, por qualquer leitura
  for (const para of ["viagem", "férias", "natal", "ano novo", "reforma da casa", "faculdade da Bia", "carro novo", "IPVA", "material escolar", "casamento", "festa do Pedro"]) it(`"caiu 700 de comissão, é pra ${para}": separa`, async () => {
    for (const [quem, saida] of leituras(700, "Comissão", para)) await pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de comissão, é pra ${para}`, saida);
      assert.equal(await f.livre(), 480, `${quem}: ${r}`);
      assert.deepEqual((await f.separado()).map((x) => x[1]), [700], quem);
    });
  });
  it("fora da lista, só com uma meta desse nome. O que ela disse de outro ganho não vale para este", async () => {
    const regra = { grupos: [], ganhos: [{ nome: "Freela", para: "violão" }], em: "2026-12-01T12:00:00Z" } as unknown as Doc["separa"], caiuOFreela = { ...previsto(2, "Freela", 200), status: "Recebido" as const, dono: { para: "violão", separa: true as const } };
    for (const saida of [fazer(caiu(700, "Comissão")), null]) {
      await pessoa(async (f) => {
        await f.diz("caiu 700 de comissão, é pra violão", saida);
        assert.deepEqual([await f.livre(), (await f.ler()).metas[0].atual], [480, 800]);
      }, (d) => { d.metas = [{ id: 1, nome: "Violão", alvo: 3000, atual: 100, prazo: null }] as unknown as Doc["metas"]; });
      for (const ini of [() => {}, (d: Doc) => { d.separa = regra; }, (d: Doc) => { d.separa = regra; d.incomes.push(caiuOFreela); }]) await pessoa(async (f) => {
        const antes = await f.separado(), r = await f.diz("caiu 700 de comissão, é pra violão", saida);
        assert.equal(await f.livre(), 970, r);
        assert.deepEqual(await f.separado(), antes);
      }, ini);
      // a dela mesma, sim
      await pessoa(async (f) => { await f.diz("caiu 700 de freela, é pra violão", saida && fazer(caiu(700, "Freela"))); assert.deepEqual([await f.livre(), await f.separado()], [480, [["violão", 700]]]); }, (d) => { d.separa = regra; });
    }
  });
  it("\"é da reforma\", \"é das férias\", \"é da obra\": é de onde veio", async () => {
    for (const [frase, nome] of [["caiu 700, é da reforma", "Reforma"], ["caiu 700, é das férias", "Férias"], ["caiu 700, é da obra", "Obra"]]) for (const saida of [fazer(caiu(700, nome)), null]) await pessoa(async (f) => {
      const r = await f.diz(frase, saida);
      assert.equal(await f.livre(), 970, r);
      assert.deepEqual(await f.separado(), []);
      assert.match((await f.ler()).incomes.at(-1)!.descricao, new RegExp(nome, "i"));
    });
  });
  it("\"é da reforma\", de quem tem a meta Reforma: é para ela", async () => {
    for (const saida of [fazer(caiu(700, "Reforma")), null]) await pessoa(async (f) => {
      await f.diz("caiu 700, é da reforma", saida);
      assert.equal(await f.livre(), 480);
      assert.equal((await f.ler()).metas[0].atual, 800);
    }, (d) => { d.metas = [{ id: 1, nome: "Reforma", alvo: 3000, atual: 100, prazo: null }] as unknown as Doc["metas"]; });
  });
  it("\"é da reforma\", de quem já recebe da reforma: é de onde veio, mesmo com a meta", async () => {
    for (const saida of [fazer(caiu(700, "Reforma")), null]) await pessoa(async (f) => {
      const r = await f.diz("caiu 700, é da reforma", saida);
      assert.equal(await f.livre(), 970, r);
      assert.equal((await f.ler()).metas[0].atual, 100);
    }, (d) => {
      d.metas = [{ id: 1, nome: "Reforma", alvo: 3000, atual: 100, prazo: null }] as unknown as Doc["metas"];
      d.incomes.push({ ...previsto(2, "Reforma", 500), month: "2026-11", status: "Recebido", dia: 14 });
    });
  });
  it("o dia em que caiu não se perde nem entra no nome", async () => {
    for (const [frase, dia, nome] of [["recebi 700 de comissão ontem, é pra viagem", 11, "comissão"], ["caiu 700 de comissão dia 10, é pra viagem", 10, "comissão"], ["recebi 700 da Ana ontem, é pra reforma", 11, "Ana"]] as const) await pessoa(async (f) => {
      const r = await f.diz(frase), i = (await f.ler()).incomes.at(-1)!;
      assert.equal(i.dia, dia, r);
      assert.equal(i.descricao.toLowerCase(), nome.toLowerCase());
      assert.equal(await f.livre(), 480);
    });
  });
  it("o destino vai junto quando o app pergunta de onde veio, e ela escolhe um dos ganhos", async () => {
    for (const saida of [fazer(caiu(700, "")), null]) await pessoa(async (f) => {
      const p = await f.diz("caiu 700, é pra viagem", saida);
      assert.match(p, /\?/, p);
      const r = await f.diz("a comissão");
      assert.deepEqual(await f.separado(), [["viagem", 700]], r);
      // o salário, menos os 30% e as contas, e a faxina que ainda vem
      assert.equal(await f.livre(), 970);
    }, (d) => { d.incomes.push(previsto(2, "Comissão", 700), { ...previsto(3, "Faxina da Bia", 700), dia: 13 }); });
  });
  it("e quando ela escolhe qual das duas datas do salário", async () => {
    for (const saida of [fazer(caiu(1400, "")), null]) await pessoa(async (f) => {
      const p = await f.diz("caiu 1400, é pra viagem", saida);
      assert.match(p, /\?/, p);
      const r = await f.diz("o do dia 20");
      assert.deepEqual(await f.separado(), [["viagem", 1400]], r);
      // a parte do dia 5, menos os 30% e as contas: 1.400 x 0,7 - 1.480
      assert.equal(await f.livre(), -500);
    }, (d) => { d.incomes = [{ ...d.incomes[0], descricao: "Salário (dia 5)", ganhoManual: 1400 }, { ...d.incomes[0], id: 2, descricao: "Salário (dia 20)", ganhoManual: 1400, dia: 20, status: "Pendente", ordem: 2 }]; });
  });
});

describe("11. a recusa não engole o ganho, nem a conta dela", () => {
  const RECUSA = /Não consigo te ajudar com isso\. Eu consigo te ajudar a cobrar pelo Pix: .* Mande assim: cobrar o João 50 do serviço\./;
  for (const [frase, valor, de, livre] of [
    ["emite uma nota de 1500, recebi hoje da Ana", 1500, "Ana", 1530], ["emite uma nota de 1500, a Ana me pagou hoje", 1500, "Ana", 1530],
    ["gera um recibo de 900, o inquilino me pagou o aluguel", 900, "Inquilino", 1110], ["emite uma nota de 200 que recebi da Ana", 200, "Ana", 620],
    ["recebi 1500 da Ana e preciso emitir uma nota de 1500", 1500, "Ana", 1530],
  ] as const) for (const [como, saida] of [["quem lê viu o ganho", fazer(caiu(valor, de))], ["quem lê viu um gasto também", fazer({ tipo: "gasto", descricao: "Nota", valor, data: HOJE }, caiu(valor, de))], ["sem ninguém", null]] as [string, Saida | null][])
    it(`"${frase}" (${como}): recusa a nota e anota o ganho`, () => pessoa(async (f) => {
      const r = await f.diz(frase, saida), d = await f.ler();
      assert.match(r.replace(/\n/g, " "), RECUSA);
      assert.equal(await f.livre(), livre, r);
      assert.deepEqual(d.incomes.slice(1).map((i) => [i.ganhoManual, i.descricao]), [[valor, de]]);
      assert.equal(d.bills.length, 0, "a nota não vira gasto");
    }));
  it("se não dá para saber quanto entrou, ou quem lê não trouxe o ganho, avisa que não anotou", async () => {
    const AVISA = /O que você recebeu eu não anotei\. Me manda só isso, assim: recebi 200 da Ana\./;
    for (const [frase, saida] of [["emite uma nota de 1500, recebi metade", null], ["emite a nota da Ana, ela já pagou", null], ["emite uma nota de 1500, recebi hoje da Ana", gasto("Nota", 1500)], ["emite uma nota de 1500, recebi hoje da Ana", { resposta: "Nota eu não emito." }]] as [string, Saida | null][]) await pessoa(async (f) => {
      const r = await f.diz(frase, saida);
      assert.match(r, AVISA, frase);
      assert.equal(await f.livre(), 480);
    });
  });
  it("o aviso não engole a pergunta que veio junto, nem repete a recusa", () => pessoa(async (f) => {
    const r = await f.diz("emite uma nota de 1500, recebi hoje da Ana, e quanto posso gastar?", { ...fazer({ tipo: "resumo" }), resposta: "Nota eu não emito." });
    assert.match(r, /O que você recebeu eu não anotei/);
    assert.match(r, /R\$ 480,00/, r);
    assert.equal(r.match(/Não consigo te ajudar com isso|Nota eu não emito/g)?.length, 1, r);
  }));
  it("sem ninguém para ler, o resto da mensagem é anotado à parte, e o valor dele nunca vira ganho", async () => {
    for (const [frase, ganhos, gastos] of [
      ["gastei 50 no mercado e emite uma nota de 1500, recebi hoje da Ana", [[1500, "Ana"]], [50]], ["emite uma nota de 1500, recebi hoje da Ana e gastei 50 no mercado", [[1500, "Ana"]], [50]],
      ["gastei 50 no mercado e gera um recibo pra Ana, ela pagou", [], [50]], ["emite a nota da Ana que ela pagou, e gastei 30 no uber", [], [30]],
      ["emite uma nota de 1500, recebi 800 da Ana hoje", [[800, "Ana"]], []], ["emite uma nota de 300 pra Ana, ela pagou 250", [[250, "Recebimento"]], []],
      ["gera um boleto de 80 pra cliente, meu marido pagou a luz", [], []], ["emite uma nota de 1.500,50. Recebi ontem da Ana Paula", [[1500.5, "Ana Paula"]], []],
    ] as [string, [number, string][], number[]][]) await pessoa(async (f) => {
      const r = await f.diz(frase), d = await f.ler();
      assert.match(r.replace(/\n/g, " "), RECUSA, frase);
      assert.deepEqual(d.incomes.slice(1).map((i) => [i.ganhoManual, i.descricao]), ganhos, `${frase}\n${r}`);
      assert.deepEqual(d.bills.map((b) => b.valor), gastos, `${frase}\n${r}`);
    });
  });
  it("quem não disse que recebeu só ouve a recusa", async () => {
    for (const frase of ["emite uma nota de 1500, ainda não recebi", "gera um boleto de 80 pra cliente, ela ainda não pagou", "gera um boleto de 80 pra cliente"]) await pessoa(async (f) => {
      assert.doesNotMatch(await f.diz(frase), /não anotei/, frase);
      assert.equal((await f.ler()).incomes.length, 1);
    });
  });
  it("o exemplo que o aviso dá funciona", () => pessoa(async (f) => {
    await f.diz("recebi 200 da Ana");
    assert.equal(await f.livre(), 620);
  }));
  for (const [frase, nome, valor] of [["cria um boleto de 80 pra eu pagar dia 20", "Boleto", 80], ["faz um boleto da faculdade de 400, vence dia 20", "Faculdade", 400], ["faz um boleto de 400 da faculdade pra mim, vence dia 20", "Faculdade", 400]] as const)
    for (const [como, saida] of [["quem lê", fazer({ tipo: "conta_avulsa", descricao: nome, valor, vencimento: "2026-12-20", dia: 20 })], ["sem ninguém", null]] as [string, Saida | null][])
      it(`"${frase}" (${como}): é conta dela, a pagar no dia 20`, () => pessoa(async (f) => {
        const r = await f.diz(frase, saida), b = (await f.ler()).bills;
        assert.deepEqual(b.map((x) => [x.conta, x.valor, x.pago, x.month, x.dia]), [[nome, valor, false, MES, 20]], r);
        assert.equal(await f.livre(), 480 - valor);
      }));
  for (const [frase, nome] of [["boleto de 80 pra eu pagar dia 20", "Boleto"], ["um boleto de 80 pra pagar dia 20", "Boleto"], ["chegou um boleto de 80 pra pagar dia 20", "Boleto"], ["boleto da faculdade de 80 pra eu pagar dia 20", "Faculdade"]] as const)
    it(`"${frase}", sem ninguém: conta a pagar em 20/12, e não gasto de novembro`, () => pessoa(async (f) => {
      const r = await f.diz(frase), d = await f.ler();
      assert.deepEqual(d.bills.map((b) => [b.valor, b.month, b.dia, b.pago]), [[80, MES, 20, false]], r);
      assert.match(d.bills[0].conta, new RegExp(nome, "i"));
      assert.equal(await f.livre(), 400);
    }));
  it("\"boletos de 80 e 90 pra pagar dia 20\": dois valores nunca viram uma conta de 80,90", async () => {
    for (const frase of ["boletos de 80 e 90 pra pagar dia 20", "boleto de 80 e de 90 pra eu pagar dia 20", "chegou um boleto de 80 e outro de 90 pra pagar dia 20"]) await pessoa(async (f) => {
      const r = await f.diz(frase), d = await f.ler();
      assert.deepEqual(d.bills.map((b) => b.valor), [80, 90], r);
    });
    await pessoa(async (f) => { await f.diz("boleto de 1.300,50 pra pagar dia 20"); assert.deepEqual((await f.ler()).bills.map((b) => [b.valor, b.pago]), [[1300.5, false]]); });
  });
  it("o boleto do aluguel para o inquilino, e o da cliente com vencimento, continuam sendo cobrança", async () => {
    for (const frase of ["gera um boleto do aluguel de 900 pro inquilino", "gera um boleto de 80 pra cliente, vence dia 20"]) for (const saida of [fazer({ tipo: "conta_avulsa", descricao: "Boleto", valor: 80, vencimento: "2026-12-20", dia: 20 }), null]) await pessoa(async (f) => {
      assert.match((await f.diz(frase, saida)).replace(/\n/g, " "), RECUSA);
      assert.equal((await f.ler()).bills.length, 0);
    });
  });
  it("prometer boleto, nota ou recibo não sai; dizer que não faz já é o aviso", async () => {
    const { jaAvisou, prometeOQueNaoFaz } = await import("../src/lib/naoFaz");
    for (const x of ["Vou gerar o boleto para você.", "Quer que eu emita a nota?", "Já estou gerando o recibo.", "Posso gerar um boleto de R$ 80,00."]) assert.equal(prometeOQueNaoFaz(x), true, x);
    for (const x of ["Não consigo gerar o boleto.", "Boleto eu não gero.", "Você pode gerar o boleto no app do seu banco."]) assert.equal(prometeOQueNaoFaz(x), false, x);
    for (const x of ["Boleto eu não gero.", "Eu não emito nota.", "Não consigo gerar o recibo."]) assert.equal(jaAvisou(x), true, x);
    assert.equal(jaAvisou("Anotei o boleto."), false);
    await pessoa(async (f) => { assert.doesNotMatch(await f.diz("tem como gerar um boleto de 80?", { resposta: "Claro, vou gerar o boleto de R$ 80,00 agora." }), /vou gerar/i); });
  });
});

describe("12. não dizer que cabe quando não cabe", () => {
  const quer = (descricao: string, valor: number, vezes?: number) => fazer({ tipo: "posso_gastar", descricao, valor, ...(vezes ? { parcelas: vezes } : {}) });
  // 2.800 - 1.480 de contas = 1.320 por mês, e 840 é o que ela guarda
  for (const [frase, saida, resto] of [
    ["minha geladeira quebrou, posso comprar uma de 13.000?", quer("Geladeira", 13000), "236,67"],
    ["minha geladeira quebrou, posso comprar uma de 3.500 em 3x?", quer("Geladeira", 3500, 3), "153,33"],
  ] as const) for (const [como, s] of [["quem lê", saida], ["sem ninguém", null]] as [string, Saida | null][])
    it(`"${frase}" (${como}): a parcela é maior que o que ela guarda, e diz quanto sobra`, () => pessoa(async ({ diz }) => {
      const r = await diz(frase, s);
      assert.match(r, /^Compre em \d{1,2}x: cabe, se você deixar de guardar\./, r);
      assert.ok(r.includes(`você deixaria de guardar, e ainda sobrariam só R$ ${resto} por mês`), r);
      assert.doesNotMatch(r, /guardaria isso a menos/);
    }));
  it("abaixo da folga, aperta; se não fecha, não cabe e diz quanto falta", () => pessoa(async ({ diz }) => {
    const aperta = await diz("minha geladeira quebrou, posso comprar uma de 15.000?", quer("Geladeira", 15000));
    assert.match(aperta, /^Compre em 12x, mas aperta\./);
    assert.match(aperta, /janeiro fica com só R\$ 70,00/);
    const nao = await diz("minha geladeira quebrou, posso comprar uma de 16.500?", quer("Geladeira", 16500));
    assert.match(nao, /^Agora não cabe, nem em 12x\./);
    assert.match(nao, /em janeiro, faltam R\$ 55,00/);
  }));
  it("quem pode esperar ouve a mesma verdade sobre a parcela", () => pessoa(async ({ diz }) => {
    const r = await diz("posso comprar uma geladeira de 13.000?", quer("Geladeira", 13000));
    assert.doesNotMatch(r, /guardaria R\$ 1\.083,33 a menos/, r);
    assert.match(r, /você deixaria de guardar, e ainda sobrariam só R\$ 236,67 por mês/);
  }));
  it("a pressa é do que quebrou, e só dele", async () => {
    const ESPERA = /O melhor é em|Espere até/;
    for (const [frase, nome, valor] of [
      ["meu carro quebrou, posso comprar um tênis de 3.500?", "Tênis", 3500], ["a geladeira quebrou ano passado, posso comprar uma de 3.500?", "Geladeira", 3500],
      ["a geladeira quebrou mas já foi consertada, posso comprar uma de 3.500?", "Geladeira", 3500], ["meu cachorro morreu, posso comprar uma tv de 3.500?", "TV", 3500],
    ] as const) for (const saida of [quer(nome, valor), null]) await pessoa(async ({ diz }) => { assert.match(await diz(frase, saida), ESPERA, frase); });
    for (const [frase, nome] of [["a geladeira quebrou, posso comprar uma nova de 3.500?", "Geladeira"], ["meu celular foi roubado, dá pra comprar um iphone de 3.500?", "iPhone"], ["posso comprar um tênis de 3.500? preciso agora", "Tênis"]] as const)
      for (const saida of [quer(nome, 3500), null]) await pessoa(async ({ diz }) => { assert.match(await diz(frase, saida), /^Compre em/, frase); });
  });
  it("o motivo dito na mensagem de antes vale, se for da mesma coisa", async () => {
    for (const saida of [quer("Geladeira", 3500), null]) {
      await pessoa(async ({ diz }) => {
        await diz("minha geladeira quebrou", { resposta: "Que chato. Quanto custa a nova?" });
        assert.match(await diz("posso comprar uma geladeira de 3.500?", saida), /^Compre em/);
      });
      await pessoa(async ({ diz }) => {
        await diz("meu carro quebrou", { resposta: "Que chato." });
        assert.match(await diz("posso comprar uma geladeira de 3.500?", saida), /O melhor é em março, à vista/);
      });
    }
  });
});

describe("13. \"é pra reserva\": o que o app diz que vai guardar, ele guarda", () => {
  const comissao = caiu(700, "Comissão"), guardar = (descricao: string) => ({ tipo: "guardar", descricao, valor: 700, data: HOJE });
  const porFora = async (f: Conversa) => (await f.mes(MES)).guardouPorFora ?? 0;
  const metaReserva = (d: Doc) => { d.metas = [{ id: 1, nome: "Reserva", alvo: 6000, atual: 1000, prazo: null, reserva: true }] as unknown as Doc["metas"]; };
  for (const [onde, lugar] of [
    ["reserva", "na reserva"], ["minha reserva", "na reserva"], ["reserva de emergência", "na reserva"], ["emergência", "na reserva"], ["poupança", "na poupança"], ["minha poupança", "na poupança"],
    ["cofrinho", "no cofrinho"], ["caixinha", "na caixinha"], ["caixinha do Nubank", "na caixinha"],
  ]) for (const [como, saida] of [
    ["só o ganho", fazer(comissao)], ["ganho e destino", { ...fazer(comissao), ...vai("Comissão", onde) }], ["ganho e guardar", fazer(comissao, guardar(onde))],
    ["ganho, guardar e destino", { ...fazer(comissao, guardar(onde)), ...vai("Comissão", onde) }], ["ganho e guardar sem dizer onde", fazer(comissao, guardar(""))],
    ["ganho, guardar sem dizer onde e destino", { ...fazer(comissao, guardar("")), ...vai("Comissão", onde) }], ["sem ninguém", null],
  ] as [string, Saida | null][])
    it(`"é pra ${onde}" (${como}): guardado uma vez só, e o livre não muda`, () => pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de comissão, é pra ${onde}`, saida);
      assert.equal(await f.livre(), 480, r);
      assert.equal(await porFora(f), 700, r);
      assert.equal(guardadoNoMes(await f.ler()), 0, "não conta de novo nos 30%");
      assert.deepEqual(await f.separado(), []);
      assert.ok(r.includes(`Guardei ${lugar}, como você me disse`), r);
      assert.deepEqual((await f.ler()).incomes.slice(1).map((i) => [i.descricao.toLowerCase(), i.ganhoManual]), [["comissão", 700]]);
      await f.diz("desfazer");
      assert.deepEqual([await f.livre(), await porFora(f), (await f.ler()).incomes.length], [480, 0, 1]);
    }));
  for (const onde of ["reserva", "minha reserva"]) for (const [como, saida] of [["quem lê", { ...fazer(comissao), ...vai("Comissão", onde) }], ["sem ninguém", null]] as [string, Saida | null][])
    it(`com a meta Reserva, "é pra ${onde}" (${como}) vai para ela`, () => pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de comissão, é pra ${onde}`, saida);
      assert.match(r, /Guardei na meta Reserva, como você me disse: agora R\$ 1\.700,00 de R\$ 6\.000,00/, r);
      assert.deepEqual([(await f.ler()).metas[0].atual, await porFora(f), await f.livre()], [1700, 700, 480]);
      await f.diz("desfazer");
      assert.deepEqual([(await f.ler()).metas[0].atual, await porFora(f), await f.livre()], [1000, 0, 480]);
    }, metaReserva));
  it("cada um na sua meta, e \"libera\" devolve de lá", async () => {
    for (const [onde, metas] of [["reserva", [1000, 1700]], ["minha reserva", [1000, 1700]], ["emergência", [1000, 1700]], ["reserva do carro", [1700, 1000]], ["poupança", [1000, 1000]]] as const) await pessoa(async (f) => {
      const tem = async () => (await f.ler()).metas.map((m) => m.atual), r = await f.diz(`caiu 700 de comissão, é pra ${onde}`);
      assert.deepEqual([await tem(), await porFora(f), await f.livre()], [metas, 700, 480], r);
      const volta = await f.diz(`libera o da ${onde}`);
      assert.deepEqual([await tem(), await porFora(f), await f.livre()], [[1000, 1000], 0, 1180], volta);
    }, (d) => { d.metas = ["Reserva do carro", "Reserva"].map((nome, k) => ({ id: k + 1, nome, alvo: 6000, atual: 1000, prazo: null })) as unknown as Doc["metas"]; });
  });
  it("quem lê deu um nome ao guardar e outro ao destino: é o mesmo dinheiro, guardado uma vez só", async () => {
    for (const [nome, para] of [["reserva de emergência", "reserva"], ["", "reserva"], ["poupança", "minha reserva"]]) await pessoa(async (f) => {
      const r = await f.diz("caiu 700 de comissão, é pra reserva", { ...fazer(comissao, guardar(nome)), ...vai("Comissão", para) });
      assert.deepEqual([guardadoNoMes(await f.ler()), await porFora(f), await f.livre()], [0, 700, 480], r);
      assert.doesNotMatch(r, /já estão no guardado/, "ela falou uma vez só: não há repetido para explicar");
    });
  });
  it("só com a meta \"Reserva do carro\", a reserva fica guardada, mas não nessa meta", async () => {
    for (const onde of ["reserva", "minha reserva", "emergência"]) for (const saida of [fazer(comissao), null]) await pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de comissão, é pra ${onde}`, saida);
      assert.deepEqual([(await f.ler()).metas[0].atual, await porFora(f), await f.livre()], [1000, 700, 480], r);
    }, (d) => { d.metas = [{ id: 1, nome: "Reserva do carro", alvo: 6000, atual: 1000, prazo: null }] as unknown as Doc["metas"]; });
  });
  it("caixinha de som e reserva do hotel não são guardar", async () => {
    for (const onde of ["caixinha de som", "reserva do hotel", "emergência do cachorro"]) for (const saida of [fazer(comissao), { ...fazer(comissao), ...vai("Comissão", onde) }, null]) await pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de comissão, é pra ${onde}`, saida);
      assert.deepEqual([await porFora(f), await f.livre()], [0, 970], r);
    });
  });
  it("\"guardei 700 na reserva\" e \"quero guardar na reserva\" continuam nos 30%", async () => {
    for (const frase of ["caiu 700 de comissão e guardei na reserva", "caiu 700 de comissão, quero guardar na reserva"]) await pessoa(async (f) => {
      const r = await f.diz(frase, fazer(comissao, guardar("reserva")));
      assert.deepEqual([guardadoNoMes(await f.ler()), await porFora(f)], [700, 0], r);
    });
  });
  it("a próxima comissão, sem destino, é livre", () => pessoa(async (f) => {
    await f.diz("caiu 700 de comissão, é pra reserva", fazer(comissao));
    await f.diz("caiu 300 de comissão", fazer(caiu(300, "Comissão")));
    // 480 + 70% de 300
    assert.deepEqual([await f.livre(), await porFora(f)], [690, 700]);
  }));
});

describe("14. só a parte com dono sai do valor do dia", () => {
  const porDia = async (f: Conversa) => (await f.diz("quanto posso gastar por dia?")).match(/(R\$ [\d.,]*\d) por dia/)?.[1];
  for (const com of [true, false]) {
    const cai = (valor: number, nome: string) => (com ? fazer(caiu(valor, nome)) : null), como = com ? "quem lê" : "sem ninguém";
    it(`${como}: dos 1.000 previstos caem 400 pra viagem, e os 600 do dia 20 contam: R$ 45,00 por dia`, () => pessoa(async (f) => {
      const r = await f.diz("caiu 400 de comissão, é pra viagem", cai(400, "Comissão"));
      assert.equal(await f.livre(), 900, r);
      assert.equal(await porDia(f), "R$ 45,00");
    }, (d) => { d.incomes.push(previsto(2, "Comissão", 1000)); }));
    it(`${como}: o mesmo de quem recebe os 400 e os 600 de dois lugares`, () => pessoa(async (f) => {
      await f.diz("caiu 400 de freela, é pra viagem", cai(400, "Freela"));
      assert.equal(await porDia(f), "R$ 45,00");
    }, (d) => { d.incomes.push(previsto(2, "Comissão", 600)); }));
  }
  it("a agenda do dinheiro mostra os 600 como livres", () => pessoa(async (f) => {
    await f.diz("caiu 400 de comissão, é pra viagem", fazer(caiu(400, "Comissão")));
    const { getComputed } = await import("../src/lib/repo"), { proximosMovimentos } = await import("../src/lib/agendaDinheiro");
    const { c, doc, ds } = await getComputed(HOJE);
    assert.deepEqual(proximosMovimentos(doc, ds, c, HOJE, 1).filter((m) => m.nome === "Comissão").map((m) => [m.data, m.valor, m.comDono ?? false]), [["2026-12-20", 600, false]]);
  }, (d) => { d.incomes.push(previsto(2, "Comissão", 1000)); }));
  it("com a regra dela, o que falta cair também tem dono", () => pessoa(async (f) => {
    await f.diz("caiu 400 de comissão", fazer(caiu(400, "Comissão")));
    assert.equal(await f.livre(), 480);
    assert.equal(await porDia(f), "R$ 20,00");
  }, (d) => { d.incomes.push(previsto(2, "Comissão", 1000)); d.separa = { grupos: [], ganhos: [{ nome: "Comissão", para: "viagem" }], em: "2026-12-01" } as unknown as Doc["separa"]; }));
});

describe("15. o destino de um dinheiro só não vale para os meses que vêm", () => {
  const cabe = fazer({ tipo: "posso_gastar", descricao: "Geladeira", valor: 3000 }), COMPRA = "posso comprar uma geladeira de 3.000?";
  const salario = (dia: number) => (d: Doc) => { Object.assign(d.incomes[0], { status: "Pendente", dia }); };
  for (const [frase, valor, dia] of [["caiu 800 de salário, é pra viagem", 800, 20], ["recebi 2800 de salário, é pra viagem", 2800, 12], ["recebi 2800 de salário, quero guardar pra emergência", 2800, 12]] as const) for (const com of [true, false])
    it(`"${frase}" (${com ? "quem lê" : "sem ninguém"}): o salário de janeiro continua para as contas`, () => pessoa(async (f) => {
      const r = await f.diz(frase, com ? fazer(caiu(valor, "Salário")) : null);
      assert.match(r, /como você me disse/, r);
      const { getComputed } = await import("../src/lib/repo"), { computePlano } = await import("../src/lib/plano"), { proximosMovimentos } = await import("../src/lib/agendaDinheiro");
      const { c, doc, ds } = await getComputed(HOJE), p = computePlano(ds, c, doc.metas);
      assert.deepEqual([p.fixo, p.meses[0].entraFixo], [2800, 2800]);
      assert.deepEqual(proximosMovimentos(doc, ds, c, HOJE, 2).filter((m) => m.data.startsWith(JAN) && m.valor > 0).map((m) => [m.nome, m.valor, m.comDono ?? false]), [["Salário", 2800, false]]);
      const quanto = await f.diz(COMPRA, com ? cabe : null);
      assert.doesNotMatch(quanto, /Ainda não consigo dizer/, quanto);
      assert.match(quanto, /O melhor é em (?:março|maio), à vista/);
    }, salario(dia)));
  it("com a regra dela, o salário de janeiro continua separado", () => pessoa(async (f) => {
    await f.diz("recebi 2800 de salário", fazer(caiu(2800, "Salário")));
    const { getComputed } = await import("../src/lib/repo"), { computePlano } = await import("../src/lib/plano"), { proximosMovimentos } = await import("../src/lib/agendaDinheiro");
    const { c, doc, ds } = await getComputed(HOJE);
    assert.equal(computePlano(ds, c, doc.metas).meses[0].entraFixo, 0);
    assert.deepEqual(proximosMovimentos(doc, ds, c, HOJE, 2).filter((m) => m.data.startsWith(JAN) && m.valor > 0).map((m) => [m.nome, m.valor, m.comDono ?? false]), [["Salário", 2800, true]]);
  }, (d) => { salario(12)(d); d.separa = { grupos: [], ganhos: [{ nome: "Salário", para: "viagem" }], em: "2026-12-01" } as unknown as Doc["separa"]; }));
  for (const perfil of ["clt", "comissao"] as const) it(`na virada do mês (${perfil}), os 600 que não caíram continuam esperando em dezembro, à vista, e não viram dinheiro de janeiro (regra de 30/12)`, () => pessoa(async (f) => {
    await f.diz("caiu 400 de comissão, é pra viagem", fazer(caiu(400, "Comissão")));
    const jan = await f.mes(JAN, "2027-01-20");
    assert.equal(jan.incomes.find((i) => i.auto)?.ganho, 0);
    const { ganhosDeAntes } = await import("../src/lib/ganhosDeAntes"), { getComputed } = await import("../src/lib/repo");
    assert.deepEqual(ganhosDeAntes((await getComputed("2027-01-20")).c, "2027-01-20").map((i) => [i.descricao, i.month, i.falta]), [["Comissão", "2026-12", 600]]);
  }, (d) => { d.settings.perfil = perfil; d.incomes.push(previsto(2, "Comissão", 1000)); }));
});

describe("16. \"por mês\" só quando vale para todos", () => {
  const quer = fazer({ tipo: "posso_gastar", descricao: "Geladeira", valor: 3500 });
  const seguro = (salario: number) => (d: Doc) => {
    d.incomes[0].ganhoManual = salario; d.settings.metaGuardar = 0.1;
    d.recurring.push(conta(12, "Seguro do carro", 900, 10, { anual: true, inicio: "2026-03-01" })); d.recurringPaid.push({ recurringId: 12, month: "2026-03", pago: true } as Doc["recurringPaid"][number]);
  };
  for (const [salario, resto] of [[2850, "178,33"], [3300, "570,00"]] as const) for (const [como, saida] of [["quem lê", quer], ["sem ninguém", null]] as [string, Saida | null][])
    it(`salário de ${salario}, com o seguro em março (${como}): só março fica com R$ ${resto}`, () => pessoa(async ({ diz }) => {
      const r = await diz("Minha geladeira quebrou, posso comprar uma de 3.500?", saida);
      assert.ok(r.includes(`você deixaria de guardar, e março fica com só R$ ${resto}.`), r);
      assert.doesNotMatch(r, /sobrariam só/);
    }, seguro(salario)));
  it("quem pode esperar também ouve o mês", () => pessoa(async ({ diz }) => {
    const r = await diz("posso comprar uma geladeira de 3.500?", quer);
    assert.match(r, /Em 12x também dá, mas até dezembro de 2027 você deixaria de guardar, e março fica com só R\$ 178,33\./, r);
    assert.doesNotMatch(r, /sobrariam só/);
  }, seguro(2850)));
});

describe("17. a meta só recebe o que é dela", () => {
  const meta = (...nomes: string[]) => (d: Doc) => { d.metas = nomes.map((nome, k) => ({ id: k + 1, nome, alvo: 50000, atual: 100, prazo: null })) as unknown as Doc["metas"]; };
  const metas = async (f: Conversa) => Object.fromEntries((await f.ler()).metas.filter((m) => m.atual !== 100).map((m) => [m.nome, m.atual]));
  const porFora = async (f: Conversa) => (await f.mes(MES)).guardouPorFora ?? 0;
  /** Quem tem metas e regras com as palavras do dia a dia. */
  const cheia = (d: Doc) => {
    meta("Casa própria", "Viagem em família", "Carro novo", "Viagem da Bia", "Reserva")(d);
    d.separa = { grupos: [], ganhos: [{ nome: "Comissão", para: "casa" }, { nome: "Pensão", para: "filha" }], em: "2026-12-01T12:00:00Z" } as unknown as Doc["separa"];
  };
  const pendente = (d: Doc) => { cheia(d); d.incomes[0].status = "Pendente"; };
  for (const destino of ["vai pra minha conta", "vai pra conta do banco", "vai pro banco", "é pro Nubank", "é pra despesas", "é pro dia a dia", "é pra comer", "é pra família", "é pra dívida", "é pro cartão", "é pra fatura", "é pra casa", "é pra gastos",
    "é pra janeiro", "é pra esse mês", "é pro próximo mês", "é pra este mês todo", "é pra nós", "é para sobreviver", "vai pro bolso", "é para o aluguel", "é pra filha", "é pro filho", "é pro carro", "é pro mercado", "é pras contas", "é pra casa e filha"])
    it(`"recebi 2800 de salário, ${destino}", com metas e regras parecidas: fica no livre`, async () => {
      const para = destino.replace(/^(?:é|vai) p(?:ra|ro|ras|ara o|ara) /, "");
      for (const saida of [fazer(caiu(2800, "Salário")), { ...fazer(caiu(2800, "Salário")), ...vai("Salário", para) }, null]) await pessoa(async (f) => {
        const r = await f.diz(`recebi 2800 de salário, ${destino}`, saida);
        assert.deepEqual([await f.livre(), await metas(f), await f.separado(), await porFora(f)], [480, {}, [], 0], r);
      }, pendente);
    });
  // as respostas dela, os ganhos iguais e o "é da obra": com as metas e as regras, o livre é o mesmo de quem não tem nenhuma
  const duasDatas = (d: Doc) => { d.incomes = [{ ...previsto(1, "Salário (dia 5)", 1400), status: "Recebido", dia: 5 }, { ...previsto(2, "Salário (dia 20)", 1400), dia: 20 }] as unknown as Doc["incomes"]; };
  const iguais = (d: Doc) => { d.incomes.push(previsto(3, "Comissão", 700), previsto(4, "Faxina da Bia", 700)); };
  for (const [frases, saida, ini] of [
    [["caiu 2800, é pra viagem", "recebi 2.800 de outro dinheiro"], caiu(2800, "")], [["caiu 2800, é pra viagem", "sim"], caiu(2800, "")], [["caiu 1400, é pra viagem", "o do dia 20"], null, duasDatas], [["caiu 1400", "o do dia 20"], null, duasDatas],
    [["recebi 1400 de salário, é pra viagem"], caiu(1400, "Salário"), duasDatas], [["caiu 700, é pra viagem", "a comissão"], caiu(700, ""), iguais], [["caiu 700", "a comissão"], caiu(700, ""), iguais], [["caiu 700 de comissão, é pra viagem"], caiu(700, "Comissão"), iguais],
    [["recebi 500"], caiu(500, "")], [["recebi 300 da Ana"], caiu(300, "Ana")], [["recebi 200 da obra"], caiu(200, "Obra")], [["caiu 150, é da reforma da Bia"], caiu(150, "Reforma da Bia")], [["caiu 700, é da obra"], caiu(700, "Obra")], [["caiu 1500, é das férias"], caiu(1500, "Férias")],
  ] as [string[], Parameters<typeof fazer>[0] | null, ((d: Doc) => void)?][]) it(`"${frases.join('", "')}", com metas e regras parecidas: o mesmo livre, e nada nas metas`, async () => {
    const livre: number[][] = [];
    for (const com of [false, true]) await pessoa(async (f) => {
      const l: number[] = [];
      for (const [k, x] of frases.entries()) { await f.diz(x, saida && k === 0 ? fazer(saida) : null); l.push(await f.livre()); }
      assert.deepEqual([await metas(f), await porFora(f)], [{}, 0]);
      livre.push(l);
    }, (d) => { ini?.(d); if (com) cheia(d); });
    assert.deepEqual(livre[1], livre[0]);
  });
  // [as metas dela, o que ela disse, a meta que recebe, o separado]
  for (const [nomes, para, qual, separado] of [
    [["Casa própria", "Viagem da Bia"], "casa própria", "Casa própria", []], [["Viagem em família"], "minha viagem em família", "Viagem em família", []], [["Carro novo"], "carro novo", "Carro novo", []],
    [["Viagem da Bia", "Viagem do Pedro"], "viagem do Pedro", "Viagem do Pedro", []], [["Meta da reforma"], "reforma", "Meta da reforma", []], [["Morar só"], "morar só", "Morar só", []], [["Violão"], "meta do violão", "Violão", []],
    // só a palavra principal: a única meta que começa com ela
    [["Viagem da Bia", "Casa própria"], "viagem", "Viagem da Bia", []], [["Férias em Natal"], "férias", "Férias em Natal", []], [["Viagem", "Viagem da Bia"], "viagem", "Viagem", []],
    [["Viagem da Bia", "Viagem em família"], "viagem", null, [["viagem", 700]]], [["Presente da viagem"], "viagem", null, [["viagem", 700]]],
    // o complemento é de outra coisa
    [["Viagem da Bia"], "viagem do Pedro", null, [["viagem do pedro", 700]]], [["Festa da Bia"], "festa da Ana", null, [["festa da ana", 700]]], [["Curso de inglês"], "curso da Ana", null, [["curso da ana", 700]]],
  ] as [string[], string, string | null, [string, number][]][]) it(`metas ${nomes.join(" e ")}, "é pra ${para}": ${qual ? `vai para ${qual}` : "fica separado"}`, async () => {
    for (const saida of [fazer(caiu(700, "Comissão")), { ...fazer(caiu(700, "Comissão")), ...vai("Comissão", para) }, null]) await pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de comissão, é pra ${para}`, saida);
      assert.deepEqual([await metas(f), (await f.separado()).map(([x, v]) => [x.toLowerCase(), v]), await f.livre()], [qual ? { [qual]: 800 } : {}, separado, 480], r);
      await f.diz("desfazer");
      assert.deepEqual([await metas(f), await f.separado()], [{}, []]);
    }, meta(...nomes));
  });
  it("uma palavra do nome, fora da lista, não basta: fica no livre", async () => {
    for (const [nome, para] of [["Celular novo", "celular"], ["Festa da Bia", "Bia"], ["Viagem em família", "família"], ["Reforma da casa", "casa"]]) for (const saida of [fazer(caiu(700, "Comissão")), null]) await pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de comissão, é pra ${para}`, saida);
      assert.deepEqual([await f.livre(), await metas(f), await f.separado()], [970, {}, []], r);
    }, meta(nome));
  });
  it("a regra dela também: \"a comissão é pra viagem do Pedro\" não enche a meta Viagem da Bia", () => pessoa(async (f) => {
    await f.diz("a comissão é pra viagem do Pedro", vai("Comissão", "viagem do Pedro"));
    await f.diz("caiu 700 de comissão", fazer(caiu(700, "Comissão")));
    assert.deepEqual([await metas(f), (await f.separado()).map(([x, v]) => [x.toLowerCase(), v]), await f.livre()], [{}, [["viagem do pedro", 700]], 480]);
  }, meta("Viagem da Bia")));
  it("o que já estava guardado na meta continua nela: cai o resto, e o \"libera\" devolve de lá", () => pessoa(async (f) => {
    assert.equal(await f.livre(), 480);
    await f.diz("caiu 600 de comissão", fazer(caiu(600, "Comissão")));
    assert.deepEqual([await metas(f), await f.separado(), await porFora(f), await f.livre()], [{ "Casa própria": 1100 }, [], 1000, 480]);
    const r = await f.diz("libera o da casa");
    assert.deepEqual([await metas(f), await porFora(f), await f.livre()], [{}, 0, 1480], r);
  }, (d) => {
    // como o app gravava antes: a regra "casa" ia para a meta "Casa própria"
    meta("Casa própria")(d); d.metas[0].atual = 500;
    d.separa = { grupos: [], ganhos: [{ nome: "Comissão", para: "casa" }], em: "2026-12-01T12:00:00Z" } as unknown as Doc["separa"];
    d.incomes.push(previsto(2, "Comissão", 1000, { status: "Parcial", valorRecebido: 400, dono: { para: "casa", separa: true, guardado: 400, meta: 1 } }));
  }));
  it("e continua nela também se ela já apagou a regra: o resto do mesmo ganho não se divide em dois lugares", () => pessoa(async (f) => {
    const r = await f.diz("caiu 600 de comissão, é pra viagem do Pedro", fazer(caiu(600, "Comissão")));
    assert.deepEqual([await metas(f), await f.separado(), await porFora(f), await f.livre()], [{ "Viagem da Bia": 1100 }, [], 1000, 480], r);
  }, (d) => {
    meta("Viagem da Bia")(d); d.metas[0].atual = 500;
    d.incomes.push(previsto(2, "Comissão", 1000, { status: "Parcial", valorRecebido: 400, dono: { para: "viagem do Pedro", separa: true, guardado: 400, meta: 1 } }));
  }));
});

describe("18. à vista, com o guardado, só se a mão cobre as contas até o dinheiro cair", () => {
  const pede = (preco: number): [string, Saida | null][] => [["quem lê", fazer({ tipo: "posso_gastar", descricao: "Geladeira", valor: preco })], ["sem ninguém", null]];
  const quebrou = (preco: number) => `Minha geladeira quebrou, posso comprar uma de ${preco}?`;
  const AVISTA = /^Compre à vista, com o guardado\./;
  /** O guardado de antes, e o salário que ainda vai cair (ou não). */
  const com = (guardado: number, salario: number, falta: number | null = null, mais?: (d: Doc) => void) => (d: Doc) => {
    d.months[1].guardado = guardado; d.incomes[0].ganhoManual = salario;
    if (falta != null) Object.assign(d.incomes[0], { status: "Pendente", dia: falta });
    mais?.(d);
  };
  it("5.000 guardados, salário já recebido, de 2.080 a 2.300: à vista, e a reserva não pula quando o livre passa do zero", async () => {
    // a subtração que ela faz: 5.000 - 3.500. O que sobra do salário não é reserva
    for (const salario of [2080, 2100, 2120, 2300]) for (const [, saida] of pede(3500)) await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(3500), saida);
      assert.match(r, AVISTA, r);
      assert.ok(r.includes("Reserva depois: R$ 1.500,00"), `${salario}: ${r}`);
      assert.ok(r.includes("À vista agora: R$ 3.500,00 (sai do guardado)"), r);
      assert.doesNotMatch(r, /só cai/);
    }, com(5000, salario));
  });
  // na mão, pago o aluguel do dia 15: guardado - 2.700 - 1.300
  for (const [guardado, salario, falta] of [[3000, 2800, 1000], [3600, 2100, 400], [3700, 2800, 300], [3999, 2800, 1]]) for (const [como, saida] of pede(2700))
    it(`${guardado} guardados e salário de ${salario} só no dia 20 (${como}): faltariam ${falta} no aluguel, não é à vista`, () => pessoa(async ({ diz }) => {
      const r = await diz(quebrou(2700), saida);
      assert.doesNotMatch(r, /à vista agora|com o guardado\./i, r);
      assert.match(r, /^Compre em \d+x/, r);
      if (guardado > 3000) assert.ok(r.includes("Com o guardado, hoje não dá: no dia 15 vence o aluguel e o salário só cai dia 20."), r);
    }, com(guardado, salario, 20)));
  it("4.000 cobrem o aluguel até o último real: à vista. Com a luz também antes do salário, não", async () => {
    await pessoa(async ({ diz }) => assert.match(await diz(quebrou(2700)), AVISTA), com(4000, 2800, 20));
    await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(2700));
      assert.doesNotMatch(r, AVISTA);
      assert.match(r, /no dia 18 vence a luz e o salário só cai dia 20\./, r);
    }, com(4000, 2800, 20, (d) => { d.recurring[1].dia = 18; }));
  });
  it("a conta e o salário no mesmo dia: o salário paga", () => pessoa(async ({ diz }) => {
    assert.match(await diz(quebrou(2700)), AVISTA);
  }, com(3700, 2800, 15)));
  it("a conta vencida e não paga entra", () => pessoa(async ({ diz }) => {
    const r = await diz(quebrou(2700));
    assert.doesNotMatch(r, AVISTA);
    assert.match(r, /Com o guardado, hoje não dá: o aluguel venceu no dia 8 e o salário só cai dia 20\./, r);
  }, com(3700, 2800, 20, (d) => { d.recurring[0].dia = 8; })));
  it("o salário que era para ter caído e ela não marcou não está na mão", () => pessoa(async ({ diz }) => {
    const r = await diz(quebrou(2700));
    assert.doesNotMatch(r, AVISTA);
    assert.match(r, /no dia 15 vence o aluguel e o salário ainda não caiu\./, r);
  }, com(3700, 2800, 5)));
  it("o dinheiro separado com dono não conta como disponível", async () => {
    const comissao = (dono: object) => com(3700, 2800, 20, (d) => { d.incomes.push(previsto(2, "Comissão", 700, { status: "Recebido", dia: 10, ...dono })); });
    await pessoa(async ({ diz }) => assert.match(await diz(quebrou(2700)), AVISTA), comissao({}));
    await pessoa(async ({ diz }) => assert.doesNotMatch(await diz(quebrou(2700)), AVISTA), comissao({ dono: { para: "viagem", separa: true } }));
  });
  it("o que o salário já trouxe e ela ainda não gastou está na mão: as contas de dezembro cabem", () => pessoa(async ({ diz }) => {
    // 3.300 + 2.800 - 2.700 = 3.400, e as contas são 1.480
    assert.match(await diz(quebrou(2700)), AVISTA);
  }, com(3300, 2800)));
  it("a reserva é só o guardado menos a compra: o livre e os 30% do mês nunca contam", async () => {
    for (const [guardado, preco, fica] of [[6300, 3500, "2.800"], [5000, 3500, "1.500"], [5000, 5000, null], [5000, 4900, null], [3400, 3500, null], [2900, 2700, null]] as const) for (const [como, saida] of pede(preco)) for (const frase of [quebrou(preco), `posso comprar uma geladeira de ${preco}?`]) await pessoa(async ({ diz }) => {
      const r = await diz(frase, saida);
      if (fica) assert.ok(r.includes(`Reserva depois: R$ ${fica},00`), `${como}, ${frase}: ${r}`);
      else assert.doesNotMatch(r, /com o guardado|Reserva depois|cobre agora/, `${como}, ${frase}: ${r}`);
      assert.doesNotMatch(r, /com o livre e o guardado/);
    }, com(guardado, 2800));
  });
  it("quem não tem nada guardado, ou tem menos que o preço, não ouve \"Com o guardado, hoje não dá\"", async () => {
    // o salário de 2.300 já caiu, e o melhor é esperar mais de um mês
    for (const guardado of [0, 500]) await pessoa(async ({ diz }) => {
      const r = await diz("posso comprar um celular de 900?", fazer({ tipo: "posso_gastar", descricao: "Celular", valor: 900 }));
      assert.match(r, /^Espere até 5 de fevereiro/, r);
      assert.doesNotMatch(r, /Com o guardado/, `${guardado}: ${r}`);
    }, com(guardado, 2300));
  });
  it("31/12 e 1/1, com o salário só no dia 5: o aluguel do dia 3 conta", async () => {
    const janeiro = (guardado: number, gastou = 1320) => com(guardado, 2800, null, (d) => { d.incomes.push(previsto(2, "Rescisão", guardado, { month: "2026-11", tipo: "Outro", status: "Recebido" })); d.recurring[0].dia = 3; for (const id of [10, 11]) d.recurringPaid.push({ recurringId: id, month: MES, pago: true } as Doc["recurringPaid"][number]); if (gastou) d.bills.push({ id: 9, month: MES, conta: "Compras", tipo: "Variável", dia: 30, valor: gastou, pago: true } as unknown as Doc["bills"][number]); });
    for (const dia of ["2026-12-31", "2027-01-01"]) {
      // o salário de dezembro acabou: 2.800 - 1.480 - 1.320. Na mão em 3/1: guardado - 2.700 - 1.300
      await pessoa(async ({ diz }) => {
        const r = await diz(quebrou(2700), null, dia);
        assert.doesNotMatch(r, AVISTA, `${dia}: ${r}`);
        assert.ok(r.includes(dia === "2026-12-31" ? "hoje não dá: no dia 3 de janeiro vence o aluguel e o salário só cai dia 5." : "hoje não dá: no dia 3 vence o aluguel e o salário só cai dia 5."), r);
      }, janeiro(3900));
      await pessoa(async ({ diz }) => { const r = await diz(quebrou(2700), null, dia); assert.match(r, AVISTA, `${dia}: ${r}`); }, janeiro(4300));
      // se os 1.320 não foram gastos, estão na conta, também no dia 1
      await pessoa(async ({ diz }) => { const r = await diz(quebrou(2700), null, dia); assert.match(r, AVISTA, `${dia}: ${r}`); }, janeiro(3500, 0));
    }
  });
  it("um dinheiro menor que cai antes não é o salário: o aluguel do dia 15 ainda conta", () => pessoa(async ({ diz }) => {
    // 3.700 - 2.700 + 50 no dia 14 - 1.300 no dia 15
    const r = await diz(quebrou(2700));
    assert.doesNotMatch(r, AVISTA);
    assert.match(r, /no dia 15 vence o aluguel e o salário só cai dia 20\./, r);
  }, com(3700, 2800, 20, (d) => { d.settings.mesesReserva = 1; d.incomes.push(previsto(2, "Mesada", 50, { tipo: "Fixo", dia: 14 })); })));
  it("ganho que não se repete, sem agenda para olhar: também não gasta o que é das contas", async () => {
    for (const [guardado, salario, preco] of [[3700, 2100, 2700], [1900, 1700, 900]]) for (const [como, saida] of pede(preco)) await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(preco), saida);
      assert.doesNotMatch(r, /com o guardado\.|cobre agora é o guardado/, `${como}: ${r}`);
    }, com(guardado, salario, 20, (d) => { d.incomes[0].tipo = "Outro"; }));
    await pessoa(async ({ diz }) => { const r = await diz(quebrou(2700)); assert.match(r, AVISTA, r); }, com(4300, 2100, 20, (d) => { d.incomes[0].tipo = "Outro"; }));
    // com o livre acima do zero, o app sabe o que há na conta até o dia 20: 3.700 - 2.700 - 1.300
    await pessoa(async ({ diz }) => { const r = await diz(quebrou(2700)); assert.doesNotMatch(r, AVISTA, r); }, com(3700, 2800, 20, (d) => { d.incomes[0].tipo = "Outro"; d.incomes.push(previsto(2, "Rescisão", 3700, { month: "2026-11", tipo: "Outro", status: "Recebido" })); }));
  });
  it("quando parcelado não cabe, o guardado que não paga o aluguel também não é a saída", async () => {
    for (const [como, saida] of pede(1400)) await pessoa(async ({ diz }) => {
      // 1.600 - 1.400 = 200, e o aluguel do dia 15 é 1.300
      const r = await diz(quebrou(1400), saida);
      assert.doesNotMatch(r, /cobre agora é o guardado|com o guardado\./, `${como}: ${r}`);
      assert.match(r, /no dia 15 vence o aluguel e o salário só cai dia 20\./, r);
    }, com(1600, 1500, 20));
  });
  it("quando o melhor é esperar o salário, diz por que o guardado não serve hoje", () => pessoa(async ({ diz }) => {
    const r = await diz("posso comprar uma TV de 2700?", null, "2026-12-28");
    assert.match(r, /^Espere até 5 de janeiro/, r);
    assert.match(r, /Com o guardado, hoje não dá: o salário ainda não caiu\./, r);
  }, com(3000, 2800, 5, (d) => {
    d.settings.metaGuardar = 0; d.settings.mesesReserva = 1; Object.assign(d.recurring[0], { valor: 700, dia: 5 }); d.incomes.push(previsto(2, "Rescisão", 3880, { month: "2026-11", tipo: "Outro", status: "Recebido" }));
    for (const id of [10, 11]) d.recurringPaid.push({ recurringId: id, month: MES, pago: true } as Doc["recurringPaid"][number]);
  })));
  it("quem não tem guardado, ou tem menos que o preço, não ouve \"com o guardado\": o que ia guardar neste mês não é guardado", async () => {
    // livre de 480 a 1.780 e mais o que o plano quer guardar no mês; as contas são poucas, e a reserva parecia completa
    for (const [guardado, aluguel, preco, salario] of [[0, 300, 1500, 2800], [500, 300, 2100, 2800], [100, 300, 1900, 2800], [0, 1300, 900, 2800], [1200, 1300, 1800, 2800], [1390, 1300, 1400, 1500]]) for (const frase of [`posso comprar um sofá de ${preco}?`, `Minha geladeira quebrou, posso comprar uma de ${preco}?`]) for (const mr of [1, 6]) await pessoa(async ({ diz, livre }) => {
      assert.ok(await livre() + guardado < preco);
      const r = await diz(frase);
      assert.doesNotMatch(r, /com o guardado|é o guardado|sai do guardado|e o guardado/, `${guardado}, ${preco}: ${r}`);
    }, com(guardado, salario, null, (d) => { d.recurring[0].valor = aluguel; d.settings.mesesReserva = mr; }));
  });
  it("nenhuma outra parte da resposta oferece o guardado que não cobre", async () => {
    for (const frase of ["posso comprar uma geladeira de 2.700?", "minha geladeira quebrou, posso comprar uma de 2.700 em 10x?", "posso comprar uma geladeira de 2.700 à vista?"]) await pessoa(async ({ diz }) => {
      const r = await diz(frase);
      assert.doesNotMatch(r, /com o guardado\.|Hoje, com o guardado|À vista agora/, r);
    }, com(3700, 2800, 20));
  });
  /** 1/1, salário no dia 5: os três meses foram gastos inteiros, e as contas deles pagas (menos as de dezembro que faltam). */
  const virou = (guardado: number, falta: number[] = []) => com(guardado, 2800, null, (d) => {
    ["2026-10", "2026-11"].forEach((month, k) => d.incomes.push(previsto(3 + k, "Salário", 2800, { month, tipo: "Fixo", status: "Recebido", dia: 5 })));
    if (guardado) d.incomes.push(previsto(2, "Venda da moto", guardado, { month: "2026-11", tipo: "Outro", status: "Recebido" }));
    for (const r of d.recurring) r.inicio = "2026-10-01";
    d.recurring[0].dia = falta.length ? 28 : 15;
    for (const month of ["2026-10", "2026-11", MES]) {
      for (const id of [10, 11]) if (month !== MES || !falta.includes(id)) d.recurringPaid.push({ recurringId: id, month, pago: true } as Doc["recurringPaid"][number]);
      d.bills.push({ id: d.seq.bill++, month, conta: "Compras", tipo: "Variável", dia: 25, valor: 1320 + (month === MES && falta.length ? 1300 : 0), pago: true, noCartao: false, origem: "app" } as unknown as Doc["bills"][number]);
    }
  });
  it("urgente, sem parcela que caiba, mas cabe no mês e o salário cai em 4 dias: espera o salário, e não \"não cabe\"", async () => {
    // livre de janeiro: 2.800 - 1.480 - 840 de guardar = 480
    for (const [como, saida] of pede(400)) await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(400), saida, "2027-01-01");
      assert.match(r, /^Cabe no mês, mas não na conta agora\./, `${como}: ${r}`);
      assert.match(r, /até o dinheiro cair, dia 5/, r);
      assert.doesNotMatch(r, /não cabe|fevereiro/, r);
    }, virou(0));
    await pessoa(async ({ diz }) => assert.match(await diz("é urgente, posso pagar um canal de 400?", null, "2027-01-01"), /^Cabe no mês, mas não na conta agora\./), virou(0));
    // a parcela que cabe continua valendo: quem não pode esperar compra já
    await pessoa(async ({ diz }) => assert.match(await diz(quebrou(400), null, "2027-01-01"), /^Compre em \d+x: cabe/), (d) => { virou(0)(d); d.bills[0].tipo = "Fixa"; });
    // o que não cabe no mês continua não cabendo, e o guardado que paga já continua pagando já
    for (const [preco, guardado, diz1] of [[500, 0, /^Agora não cabe, nem em \d+x\./], [400, 600, /^Parcelado não cabe\. O que cobre agora é o guardado\./]] as const) await pessoa(async ({ diz }) => {
      assert.match(await diz(quebrou(preco), null, "2027-01-01"), diz1);
    }, virou(guardado));
  });
  it("o aluguel de dezembro ainda sem pagar: não manda pagar com o guardado que é dele", async () => {
    // 3.600 - 3.500 = 100, e o aluguel do dia 28/12 é 1.300
    for (const [como, saida] of pede(3500)) await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(3500), saida, "2027-01-01");
      assert.doesNotMatch(r, /cobre agora é o guardado|com o guardado\.|À vista agora|a reserva fica/, `${como}: ${r}`);
      assert.match(r, /^Agora não cabe, nem em 12x\./, r);
    }, virou(3600, [10]));
    // pago, ou com guardado para os dois, continua: 3.600 - 3.500 e 4.900 - 1.300 - 3.500
    for (const [guardado, falta] of [[3600, []], [4900, [10]]] as [number, number[]][]) await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(3500), null, "2027-01-01");
      assert.match(r, /cobre agora é o guardado/, `${guardado}: ${r}`);
      assert.match(r, /a reserva fica com R\$ 100,00/, r);
    }, virou(guardado, falta));
  });
  it("a conta do mês passado só sai do guardado pelo que o dinheiro daquele mês não cobriu, e quando o app sabe", async () => {
    const muda = (guardado: number, falta: number[], mais: (d: Doc) => void) => (d: Doc) => { virou(guardado, falta)(d); mais(d); }, gastou = (valor: number) => (d: Doc) => { d.bills.at(-1)!.valor = valor; };
    for (const [porque, ini] of [
      ["o dinheiro de dezembro cobria o aluguel: ainda está na conta, ou ela pagou e não marcou", muda(3600, [10], gastou(1320))],
      ["gastou mais do que entrou, e pagou tudo", muda(3600, [], gastou(1820))],
      ["guardou 840 em dezembro, e eles são do aluguel: 4.900 - 1.300 - 3.500", muda(4060, [10], (d) => { gastou(1780)(d); d.months[2].guardado = 840; })],
      ["o app não sabe o que entrou em dezembro", muda(3600, [10], (d) => { d.incomes[0].status = "Pendente"; d.recurringPaid.pop(); })],
    ] as [string, (d: Doc) => void][]) await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(3500), null, "2027-01-01");
      assert.match(r, /cobre agora é o guardado/, `${porque}: ${r}`);
      assert.match(r, /a reserva fica com R\$ 100,00/, `${porque}: ${r}`);
    }, ini);
    // começou no dia 20 de dezembro: o que era de antes, o app não sabe se já estava pago. 7.700 - 3.500
    await pessoa(async ({ diz }) => { const r = await diz(quebrou(3500), null, "2027-01-01"); assert.match(r, AVISTA, r); assert.match(r, /Reserva depois: R\$ 4\.200,00/); },
      muda(0, [10], (d) => { d.settings.comecoEm = "2026-12-20"; d.sobre = ["tem R$ 7.700,00 guardados"]; }));
    // 5.300 - 1.300 - 3.500 = 500, e o condomínio de 600 vence no dia 3, antes do salário
    await pessoa(async ({ diz }) => {
      const r = await diz(quebrou(3500), null, "2027-01-01");
      assert.doesNotMatch(r, /cobre agora é o guardado|com o guardado\./, r);
      assert.match(r, /Com o guardado, hoje não dá: no dia 3 vence o condomínio e o salário só cai dia 5\./, r);
    }, muda(5300, [10], (d) => { d.recurring.push(conta(12, "Condomínio", 600, 3, { inicio: "2027-01-01" })); }));
  });
});

describe("19. o salário inteiro não vai embora por uma palavra que também é do dia a dia", () => {
  const meta = (...nomes: string[]) => (d: Doc) => { d.metas = nomes.map((nome, k) => ({ id: k + 1, nome, alvo: 50000, atual: 100, prazo: null })) as unknown as Doc["metas"]; };
  const estado = async (f: Conversa) => { const m = await f.mes(MES), d = await f.ler(); return { livre: await f.livre(), porFora: m.guardouPorFora ?? 0, guardado: guardadoNoMes(d), metas: d.metas.filter((x) => x.atual !== 100).map((x) => x.nome), separado: await f.separado(), regras: d.separa?.ganhos?.length ?? 0 }; };
  const LIVRE = { livre: 480, porFora: 0, guardado: 0, metas: [], separado: [], regras: 0 };
  /** Tudo o que quem lê pode devolver para "recebi 2800 de X, é pra Y". */
  const leituras = (nome: string, valor: number, para: string): [string, Saida | null][] => {
    const g = caiu(valor, nome), guardar = { tipo: "guardar", descricao: para, valor, data: HOJE };
    return [["só o ganho", fazer(g)], ["ganho e regra", { ...fazer(g), ...vai(nome, para) }], ["ganho e guardar", fazer(g, guardar)], ["tudo", { ...fazer(g, guardar), ...vai(nome, para) }], ["sem ninguém", null]];
  };
  const pendente = (mais?: (d: Doc) => void) => (d: Doc) => { d.incomes[0].status = "Pendente"; mais?.(d); };
  for (const para of ["poupança", "minha poupança", "reserva", "cofrinho", "caixinha", "emergência", "casa", "carro", "família", "mercado", "contas"])
    it(`"recebi 2800 de salário, é pra ${para}", com e sem uma meta com esse nome: livre 480`, async () => {
      for (const metas of [[], ["Casa", "Carro", "Família", "Mercado", "Contas", "Reserva", "Poupança"]]) for (const [como, saida] of leituras("Salário", 2800, para)) await pessoa(async (f) => {
        const r = await f.diz(`recebi 2800 de salário, é pra ${para}`, saida);
        assert.deepEqual(await estado(f), LIVRE, `${como}: ${r}`);
      }, pendente(meta(...metas)));
    });
  it("o ganho fixo principal, com outro nome ou sem nome, também", async () => {
    const outro = (d: Doc) => { d.incomes[0].descricao = "Aposentadoria"; };
    for (const [como, saida] of leituras("Aposentadoria", 2800, "poupança")) await pessoa(async (f) => {
      const r = await f.diz("recebi 2800 de aposentadoria, vai pra poupança", saida);
      assert.deepEqual(await estado(f), LIVRE, `${como}: ${r}`);
    }, pendente(outro));
    for (const saida of [fazer(caiu(2800, "")), null]) await pessoa(async (f) => {
      const r = await f.diz("caiu 2800, é pra poupança", saida);
      assert.deepEqual(await estado(f), LIVRE, r);
    }, pendente());
  });
  it("o salário, mesmo quando outro fixo é maior", async () => {
    for (const [como, saida] of leituras("Salário", 2800, "poupança")) await pessoa(async (f) => {
      const r = await f.diz("recebi 2800 de salário, é pra poupança", saida), e = await estado(f);
      assert.deepEqual([e.livre, e.porFora, e.guardado], [2930, 0, 0], `${como}: ${r}`);
    }, pendente((d) => { d.incomes.push(previsto(2, "Aluguel da loja", 3500, { tipo: "Fixo" })); }));
  });
  // a trava é para "é pra…" e "vai pra…": quem já fez guardou, seja qual for o ganho
  for (const [nome, valor] of [["Salário", 2800], ["Aluguel", 900], ["Pensão", 900], ["Comissão", 900]] as const)
    it(`"recebi ${valor} de ${nome.toLowerCase()} e investi tudo": já guardou, e os ${valor} contam nos 30%`, async () => {
      for (const [fez, onde] of [["investi tudo", "Investimento"], ["apliquei tudo", "Investimento"], ["já tá investido", "Investimento"], ["investi tudo no nubank", "Nubank"], ["mandei pra poupança", "Poupança"], ["guardei tudo", ""], ["é pra poupança, já transferi", "Poupança"], ...["mandei pra", "botei na", "coloquei na", "deixei na", "pus na", "transferi pra", "passei pra", "guardei pra", "investi na", "apliquei na", "depositei na", "separei pra", "juntei pra", "poupei pra"].map((x) => [`${x} reforma`, "Reforma"])])
        await pessoa(async (f) => {
          const r = await f.diz(`recebi ${valor} de ${nome.toLowerCase()} e ${fez}`, fazer(caiu(valor, nome), { tipo: "guardar", descricao: onde, valor, data: HOJE })), e = await estado(f);
          assert.deepEqual([e.guardado, e.porFora, e.separado, e.regras], [valor, 0, [], 0], `${fez}: ${r}`);
        }, pendente((d) => { if (nome !== "Salário") d.incomes[0].status = "Recebido"; }));
      await pessoa(async (f) => {
        const r = await f.diz(`recebi ${valor} de ${nome.toLowerCase()}, tudo pra poupança`, fazer(caiu(valor, nome), { tipo: "guardar", descricao: "Poupança", valor, data: HOJE }));
        assert.equal((await estado(f)).guardado, valor, r);
      }, pendente((d) => { if (nome !== "Salário") d.incomes[0].status = "Recebido"; }));
    });
  it("\"é pra investimento\" também não some: guarda, e o salário fica no livre", async () => {
    for (const [como, saida] of leituras("Aluguel", 900, "investimento")) await pessoa(async (f) => {
      const r = await f.diz("recebi 900 de aluguel, é pra investimento", saida), e = await estado(f);
      assert.deepEqual([e.livre, e.porFora, e.guardado], [480, 900, 0], `${como}: ${r}`);
    });
    for (const frase of ["é pra investimento", "vai pra poupança", "caiu na poupança"]) for (const [como, saida] of leituras("Salário", 2800, "poupança")) await pessoa(async (f) => {
      const r = await f.diz(`recebi 2800 de salário, ${frase}`, saida);
      assert.deepEqual(await estado(f), LIVRE, `${frase}, ${como}: ${r}`);
    }, pendente());
  });
  it("comissão, freela, 13º, férias e o fixo menor seguem guardando", async () => {
    for (const nome of ["Comissão", "Freela", "13º salário", "Férias"]) for (const [como, saida] of leituras(nome, 700, "poupança")) await pessoa(async (f) => {
      const r = await f.diz(`caiu 700 de ${nome.toLowerCase()}, é pra poupança`, saida), e = await estado(f);
      assert.deepEqual([e.livre, e.porFora, e.guardado], [480, 700, 0], `${nome}, ${como}: ${r}`);
    });
    for (const [como, saida] of leituras("Pensão", 700, "poupança")) await pessoa(async (f) => {
      const r = await f.diz("recebi 700 de pensão, é pra poupança", saida), e = await estado(f);
      assert.deepEqual([e.livre, e.porFora], [480, 700], `${como}: ${r}`);
    }, (d) => { d.incomes.push(previsto(2, "Pensão", 700, { tipo: "Fixo" })); });
  });
  it("salário para uma meta clara continua indo", async () => {
    for (const [nome, para] of [["Viagem", "viagem"], ["Reforma", "reforma"], ["Festa da Bia", "festa"], ["Casa própria", "casa própria"], ["Morar só", "morar só"]]) for (const saida of [fazer(caiu(2800, "Salário")), null]) await pessoa(async (f) => {
      const r = await f.diz(`recebi 2800 de salário, é pra ${para}`, saida);
      assert.deepEqual((await estado(f)).metas, [nome], r);
    }, pendente(meta(nome)));
  });
  it("quem diz que quer guardar, guarda: aí não é onde o salário caiu", async () => {
    for (const [como, saida] of leituras("Salário", 2800, "emergência")) await pessoa(async (f) => {
      const r = await f.diz("recebi 2800 de salário e quero guardar pra emergência", saida), e = await estado(f);
      assert.equal(e.porFora + e.guardado, 2800, `${como}: ${r}`);
    }, pendente());
  });
  it("e o que ela disse vale também quando o app pergunta de onde veio", async () => {
    for (const [frase, foi] of [["caiu 2800, quero guardar pra emergência", 2800], ["caiu 2800, é pra poupança", 0]] as [string, number][]) await pessoa(async (f) => {
      assert.match(await f.diz(frase, null), /De onde veio/);
      const r = await f.diz("salário", null), e = await estado(f);
      assert.equal(e.porFora + e.guardado, foi, `${frase}: ${r}`);
    }, (d) => { d.incomes[0].status = "Pendente"; d.incomes.push(previsto(2, "Aluguel da sala", 2800)); });
  });
  it("e quem ensina \"todo mês\" ensinou: a regra fica", () => pessoa(async (f) => {
    await f.diz("o salário vai sempre pra poupança", vai("Salário", "poupança"));
    assert.deepEqual((await f.ler()).separa?.ganhos?.map((g) => g.para), ["poupança"]);
    // junto do ganho também, sem tirar o salário de hoje do livre
    await f.diz("desfazer");
    const r = await f.diz("recebi 2800 de salário, todo mês vai pra poupança", { ...fazer(caiu(2800, "Salário")), ...vai("Salário", "poupança") });
    assert.deepEqual(await estado(f), { ...LIVRE, regras: 1 }, r);
  }, pendente()));
});

describe("21. conta poupança é guardar, e não as contas do mês", () => {
  for (const nome of ["Comissão", "Aluguel", "Pensão"]) for (const frase of ["vai pra conta poupança", "é pra minha conta poupança", "caiu na conta poupança", "vai pra conta poupança da caixa", "vai pra conta de investimento"])
    it(`"${nome.toLowerCase()}, ${frase}"`, async () => {
      for (const onde of ["Conta poupança", "Poupança", ""]) await pessoa(async (f) => {
        const r = await f.diz(`recebi 700 de ${nome.toLowerCase()}, ${frase}`, fazer(caiu(700, nome), { tipo: "guardar", descricao: onde, valor: 700, data: HOJE }));
        const d = await f.ler(), guardou = (d.incomes.at(-1)!.dono?.guardado ?? 0) + (d.months.find((m) => m.key === MES)?.guardado ?? 0);
        assert.equal(guardou, 700, r);
        assert.doesNotMatch(r, /para as contas|Falta/, r);
      });
    });
  it("e \"é pra pagar as contas\" continua sendo as contas", () => pessoa(async (f) => {
    const r = await f.diz("caiu 700 de comissão, é pras contas", fazer(caiu(700, "Comissão")));
    assert.equal((await f.ler()).incomes.at(-1)!.dono?.guardado, undefined, r);
  }));
  it("o salário que vai pra conta poupança fica no livre, como em \"vai pra poupança\"", () => pessoa(async (f) => {
    const r = await f.diz("recebi 2800 de salário, vai pra conta poupança", fazer(caiu(2800, "Salário")));
    assert.equal(await f.livre(), 480, r);
  }));
  it("a regra ensinada também guarda, e \"contas\" continua indo para as contas", async () => {
    for (const [para, guarda] of [["conta poupança", 700], ["contas de casa", undefined]] as const) await pessoa(async (f) => {
      await f.diz(`a comissão vai sempre pra ${para}`, vai("Comissão", para));
      const r = await f.diz("caiu 700 de comissão", fazer(caiu(700, "Comissão")));
      assert.equal((await f.ler()).incomes.at(-1)!.dono?.guardado, guarda, r);
      if (!guarda) assert.match(r, /para as contas/, r);
    });
  });
});

describe("20. a regra que já punha dinheiro na meta continua pondo", () => {
  const casa = (nome = "Comissão", para = "casa") => (d: Doc) => {
    d.metas = [{ id: 1, nome: "Casa própria", alvo: 50000, atual: 500, prazo: null }, { id: 2, nome: "Viagem da Bia", alvo: 5000, atual: 100, prazo: null }] as unknown as Doc["metas"];
    d.separa = { grupos: [], ganhos: [{ nome, para }], em: "2026-11-01T12:00:00Z" } as unknown as Doc["separa"];
  };
  /** Em novembro, do jeito de antes, 400 da comissão entraram na meta. */
  const jaCaiu = (d: Doc, meta = 1, para = "casa") => { d.incomes.push(previsto(2, "Comissão", 400, { month: "2026-11", status: "Recebido", dono: { para, separa: true, guardado: 400, meta } })); };
  const atual = async (f: Conversa) => (await f.ler()).metas.map((m) => m.atual);
  for (const [frase, saida] of [["caiu 700 de comissão", fazer(caiu(700, "Comissão"))], ["caiu 700 de comissão", null], ["caiu 700 de comissão, é pra casa", fazer(caiu(700, "Comissão"))]] as [string, Saida | null][])
    it(`"${frase}" (${saida ? "quem lê" : "sem ninguém"}): vai para a Casa própria, como em novembro`, () => pessoa(async (f) => {
      const r = await f.diz(frase, saida);
      assert.deepEqual([await atual(f), await f.livre(), await f.separado()], [[1200, 100], 480, []], r);
      await f.diz("desfazer");
      assert.deepEqual(await atual(f), [500, 100]);
    }, (d) => { casa()(d); jaCaiu(d); }));
  it("a comissão prevista já nasce indo para lá, e a \"viagem do Pedro\" que enchia a da Bia também continua", async () => {
    await pessoa(async (f) => {
      const r = await f.diz("vou receber 600 de comissão dia 20", fazer({ tipo: "ganho_previsto", descricao: "Comissão", valor: 600, data: "2026-12-20" }));
      const novo = (await f.ler()).incomes.find((i) => i.ganhoManual === 600);
      assert.equal(novo?.dono?.meta, 1, r);
    }, (d) => { casa()(d); jaCaiu(d); });
    await pessoa(async (f) => {
      await f.diz("caiu 700 de comissão", fazer(caiu(700, "Comissão")));
      assert.deepEqual(await atual(f), [500, 800]);
    }, (d) => { casa("Comissão", "viagem do Pedro")(d); jaCaiu(d, 2, "viagem do Pedro"); });
  });
  it("sem nunca ter caído na meta, vale a regra nova; e a meta apagada não volta", async () => {
    for (const ini of [casa(), (d: Doc) => { casa()(d); jaCaiu(d); d.metas.shift(); }]) await pessoa(async (f) => {
      const antes = await atual(f);
      await f.diz("caiu 700 de comissão", fazer(caiu(700, "Comissão")));
      assert.deepEqual([await atual(f), (await f.ler()).incomes.at(-1)!.dono?.guardado], [antes, undefined]);
    }, ini);
  });
  it("trocou a palavra da regra: a de antes não puxa a nova para a meta", () => pessoa(async (f) => {
    await f.diz("caiu 700 de comissão", fazer(caiu(700, "Comissão")));
    assert.deepEqual(await atual(f), [500, 100]);
  }, (d) => { casa("Comissão", "família")(d); jaCaiu(d); }));
  it("se a palavra virou uma conta do mês, o dinheiro é dela, como sempre foi", () => pessoa(async (f) => {
    const r = await f.diz("caiu 700 de comissão", fazer(caiu(700, "Comissão")));
    assert.deepEqual(await atual(f), [500, 100], r);
  }, (d) => { casa("Comissão", "luz")(d); jaCaiu(d, 1, "luz"); }));
  it("dito de novo, dá no mesmo; e o app conta com isso antes de o dinheiro cair", async () => {
    const { foraDoDiaADia } = await import("../src/lib/destinoDoDono");
    for (const saida of [fazer(caiu(700, "Comissão")), null]) await pessoa(async (f) => {
      const r = await f.diz("caiu 700 de comissão, é pra viagem do Pedro", saida);
      assert.deepEqual(await atual(f), [500, 800], r);
    }, (d) => { casa("Comissão", "viagem do Pedro")(d); jaCaiu(d, 2, "viagem do Pedro"); });
    for (const ja of [true, false]) await pessoa(async (f) => {
      assert.equal(foraDoDiaADia(await f.ler(), await f.mes(MES), "Comissão", 600)?.guarda, ja || undefined);
    }, (d) => { casa()(d); if (ja) jaCaiu(d); });
  });
  it("vale só para o ganho que ela citou: nunca para o salário, nem para outro ganho", async () => {
    for (const saida of [fazer(caiu(2800, "Salário")), null]) await pessoa(async (f) => {
      const r = await f.diz("recebi 2800 de salário, é pra casa", saida);
      assert.deepEqual([await atual(f), await f.livre()], [[500, 100], 480], r);
    }, (d) => { casa()(d); jaCaiu(d); d.incomes[0].status = "Pendente"; });
    // mesmo com outra regra dela para a mesma palavra
    await pessoa(async (f) => {
      await f.diz("caiu 700 de freela", fazer(caiu(700, "Freela")));
      assert.deepEqual(await atual(f), [500, 100]);
    }, (d) => { casa()(d); jaCaiu(d); d.separa!.ganhos!.push({ nome: "Freela", para: "casa" }); });
  });
});
