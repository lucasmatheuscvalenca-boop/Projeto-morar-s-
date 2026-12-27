// A conversa inteira, sem o Claude: a conta do ano que já estava paga conta uma vez só, em qualquer ordem, e "corrige
// comissão" com mais de uma pergunta qual. Dados inventados.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ano-conversa-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as never;

type Doc = import("../src/lib/store").Doc;
type Resposta = { reply: string; botoes?: { titulo: string; texto: string }[] };
type Ajudas = { diz: (t: string) => Promise<Resposta>; /** toca no botão da última resposta */ toca: (titulo: string) => Promise<Resposta>; em: (dia: string) => void; doc: () => Promise<Doc>; livre: (mes?: string) => Promise<number>; saldo: () => Promise<number> };
let n = 0;
async function pessoa(hoje: string, fn: (h: Ajudas) => Promise<void>, prepara?: (d: Doc) => void): Promise<void> {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { saldoPeloAnotado } = await import("../src/lib/saldo");
  const id = (await criarUsuario(`Pessoa ${++n}`, `anoconv${n}`, "senha-teste-123")).usuario!.id, mes = hoje.slice(0, 7);
  let k = 0, ultima: Resposta = { reply: "" };
  await comUsuario(id, async () => {
    await mutate((d) => {
      d.comecoFeito = d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.months = [{ key: mes, guardado: null }];
      d.incomes = [{ id: 1, month: mes, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as Doc["incomes"];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      prepara?.(d);
    });
    await fn({
      doc: readDoc,
      livre: async (m = mes) => livreDoMes(computeAll(datasetOf(await readDoc()), hoje).months.find((x) => x.key === m)!).livre,
      saldo: async () => { const d = await readDoc(); return saldoPeloAnotado(d, computeAll(datasetOf(d), hoje), "2026-10") as number; },
      em: (dia) => { hoje = dia; },
      toca: async function (this: Ajudas, titulo) { return this.diz(ultima.botoes!.find((b) => b.titulo === titulo)!.texto); },
      diz: async (t) => {
        const agora = new Date(Date.parse(`${hoje}T15:00:00Z`) + ++k * 60_000);
        mock.timers.reset();
        mock.timers.enable({ apis: ["Date"], now: agora });
        return (ultima = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora } as never) as never);
      },
    });
  });
}

test("paguei o IPVA e depois cadastrei o de todo ano: o livre não muda, e o Desfazer volta tudo", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 1.200 de IPVA");
    const antes = await h.livre(), era = await h.doc();
    const r = await h.diz("IPVA 1.200 todo ano em janeiro");
    assert.match(r.reply, /A deste ano já está paga, com os R\$\s1\.200,00 que você anotou em 10\/01: não contei de novo/);
    assert.equal(await h.livre(), antes);
    assert.equal((await h.doc()).bills.length, 0);
    await h.diz("IPVA 1.200 todo ano em janeiro");
    assert.equal(await h.livre(), antes);
    assert.equal((await h.doc()).recurring.length, 1);
    await h.diz("desfazer");
    await h.diz("desfazer");
    const d = await h.doc();
    assert.deepEqual([d.bills, d.recurring], [era.bills, era.recurring]);
    assert.equal(await h.livre(), antes);
  });
});

test("na ordem contrária continua certo", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("IPVA 1.200 todo ano em janeiro");
    const antes = await h.livre();
    await h.diz("paguei 1.200 de IPVA");
    assert.equal(await h.livre(), antes);
    assert.equal((await h.doc()).bills.length, 0);
  });
});

test("valor um pouco diferente: pergunta, e o sim faz o que perguntou", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 1.200 de IPVA");
    const antes = await h.livre(), r = await h.diz("IPVA 1.250 todo ano em janeiro");
    assert.match(r.reply, /É a mesma conta\?/);
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["É o mesmo", "Foi uma parte", "É outro gasto"]);
    assert.equal((await h.doc()).recurring.length, 0);
    await h.diz("sim");
    assert.equal(await h.livre(), antes);
    assert.deepEqual((await h.doc()).recurring.map((x) => [x.conta, x.valor, x.valoresMes]), [["IPVA", 1250, { "2027-01": 1200 }]]);
  });
});

test("em 30/12, com a conta de janeiro já cadastrada: paga a de janeiro, e não um gasto a mais em dezembro", async () => {
  await pessoa("2026-12-30", async (h) => {
    await h.diz("IPVA 1.200 todo ano em janeiro");
    const r = await h.diz("paguei 1.200 de IPVA"), d = await h.doc();
    assert.match(r.reply, /^Paga: \*IPVA\* de janeiro/);
    assert.equal(d.bills.length, 0);
    assert.ok(d.recurringPaid.some((p) => p.month === "2027-01" && p.pago));
  });
});

/** As contas do ano: nome, valor, primeiro mês, dia, o valor só de um mês e os meses pagos. */
const doAno = (d: Doc) => d.recurring.filter((r) => r.anual).map((r) => [r.conta, r.valor, r.inicio.slice(0, 7), r.dia, r.valoresMes ?? null, d.recurringPaid.filter((p) => p.recurringId === r.id && p.pago).map((p) => p.month)]);
const soltos = (d: Doc) => d.bills.map((b) => [b.month, b.conta, b.valor, b.pago]);

test("\"ainda não paguei a deste ano\": fica em aberto, com o nome certo, e não sai do saldo", async () => {
  const frases: [string, number | null][] = [
    ["IPVA 1.200 todo ano em janeiro, ainda não paguei a deste ano", null],
    ["IPVA 1.200 todo ano em janeiro, não paguei a deste ano ainda", null],
    ["meu IPVA é 1.200 todo ano em janeiro e eu não paguei a de janeiro", null],
    ["IPVA 1.200 todo ano em janeiro ainda não paguei", null],
    ["IPVA 1.200 todo ano em janeiro, a deste ano eu não paguei ainda", null],
    ["IPVA 1.200 todo ano em janeiro, não paguei ainda", null],
    ["IPVA 1.200 todo ano em janeiro, falta pagar", null],
    ["IPVA 1.200 todo ano em janeiro, falta pagar a deste ano", null],
    ["IPVA 1.200 todo ano em janeiro, a deste ano ainda não foi paga", null],
    ["IPVA 1.200 todo ano em janeiro, vou pagar dia 10", 10],
    ["IPVA 1.200 todo ano em janeiro, ainda não paguei, vou pagar dia 20", 20],
    ["ainda não paguei o IPVA, 1.200 todo ano em janeiro", null],
    // o dia dela já passou, e mesmo assim é a deste ano que está em aberto
    ["IPVA 1.200 todo ano em janeiro dia 5, ainda não paguei a deste ano", 5],
  ];
  for (const [frase, dia] of frases) await pessoa("2027-01-10", async (h) => {
    const livre = await h.livre(), saldo = await h.saldo(), r = await h.diz(frase);
    assert.deepEqual(doAno(await h.doc()), [["IPVA", 1200, "2027-01", dia, null, []]], frase);
    assert.match(r.reply, /A deste ano está em aberto/, frase);
    assert.equal(await h.livre(), livre - 1200, frase);
    assert.equal(await h.saldo(), saldo, frase);
    await h.diz("paguei 1.200 de IPVA");
    assert.equal(await h.livre(), livre - 1200, frase);
    assert.equal(await h.saldo(), saldo - 1200, frase);
  });
});

test("\"não paguei\", com um IPVA já anotado: pergunta em vez de juntar sozinho; e corrige a que ficou como paga", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 1.200 de IPVA");
    const r = await h.diz("IPVA 1.200 todo ano em janeiro, ainda não paguei a deste ano");
    assert.match(r.reply, /É a mesma conta\?/);
    assert.deepEqual(doAno(await h.doc()), []);
  });
  await pessoa("2027-01-10", async (h) => {
    const livre = await h.livre(), saldo = await h.saldo();
    await h.diz("IPVA 1.200 todo ano em janeiro, já paguei a deste ano");
    assert.equal(await h.saldo(), saldo - 1200);
    await h.diz("IPVA 1.200 todo ano em janeiro, ainda não paguei a deste ano");
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo]);
    await h.diz("desfazer");
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo - 1200]);
  });
});

test("dito em fevereiro, da conta de janeiro: o que falta deste ano entra nas contas de agora, e a próxima é em 2028", async () => {
  await pessoa("2027-02-05", async (h) => {
    const livre = await h.livre(), saldo = await h.saldo();
    const r = await h.diz("IPVA 1.200 todo ano em janeiro, já paguei 600");
    assert.match(r.reply, /faltam \*R\$\s600,00\* neste ano, nas contas de fevereiro/);
    assert.deepEqual(doAno(await h.doc()), [["IPVA", 1200, "2028-01", null, null, []]]);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo - 600]);
    // de novo, não dobra; e pagar o resto fecha
    await h.diz("IPVA 1.200 todo ano em janeiro, já paguei 600");
    assert.equal(await h.livre(), livre - 1200);
    await h.diz("paguei 600 de IPVA");
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo - 1200]);
  });
  await pessoa("2027-02-05", async (h) => {
    const livre = await h.livre(), saldo = await h.saldo();
    await h.diz("IPVA 1.200 todo ano em janeiro, ainda não paguei a deste ano");
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo]);
    assert.deepEqual(soltos(await h.doc()), [["2027-02", "IPVA", 1200, false]]);
  });
});

test("\"já paguei 600\": é uma parte, falta o resto, e o que já estava anotado não some nem dobra", async () => {
  const frases = [
    "IPVA 1.200 todo ano em janeiro, já paguei 600",
    "IPVA 1.200 todo ano em janeiro e já paguei R$ 600,00",
    "IPVA 1.200 todo ano em janeiro, paguei 600 ontem no pix",
    "IPVA 1.200 todo ano em janeiro, já paguei 600 de 1.200",
    "IPVA 1.200 todo ano em janeiro, 600 já paguei",
    "IPVA 1.200 todo ano em janeiro, já paguei metade",
    "IPVA 1.200 todo ano em janeiro, já paguei uma parte de 600",
    "IPVA 1.200 todo ano em janeiro, já paguei 2 parcelas de 300",
    "IPVA 1.200 todo ano em janeiro, já paguei 300 e mais 300",
    "IPVA 1.200 todo ano em janeiro, já paguei 600 e falta 600",
    "IPVA 1.200 todo ano em janeiro, faltam 600",
    "IPVA 1.200 todo ano em janeiro, não paguei tudo, só 600",
    "IPVA 1.200 todo ano em janeiro, já paguei seiscentos",
    "já paguei 600 do IPVA de 1.200, é todo ano em janeiro",
    "IPVA todo ano em janeiro, já paguei 600 e faltam 600",
  ];
  for (const antes of [false, true]) for (const frase of frases) await pessoa("2027-01-10", async (h) => {
    const livre = await h.livre(), saldo = await h.saldo();
    if (antes) await h.diz("paguei 600 de IPVA");
    const r = await h.diz(frase), d = await h.doc();
    assert.deepEqual(doAno(d), [["IPVA", 1200, "2027-01", null, { "2027-01": 600 }, []]], `${antes} ${frase}`);
    assert.deepEqual(soltos(d), [["2027-01", "IPVA", 600, true]], `${antes} ${frase}`);
    assert.match(r.reply, /Você já pagou R\$\s600,00.*: faltam \*R\$\s600,00\* neste ano, nas contas de janeiro/, frase);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo - 600], frase);
    await h.diz(frase);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo - 600], frase);
    // o resto fecha a conta
    await h.diz("paguei 600 de IPVA");
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo - 1200], frase);
  });
});

test("\"já paguei a primeira parcela de 400\", com 200 já anotados; e o Desfazer volta tudo", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 200 de IPVA");
    const era = await h.doc(), livre = await h.livre(), saldo = await h.saldo();
    const r = await h.diz("IPVA 1.200 todo ano em janeiro, já paguei a primeira parcela de 400");
    assert.match(r.reply, /faltam \*R\$\s800,00\*/);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1000, saldo - 200]);
    await h.diz("desfazer");
    const d = await h.doc();
    assert.deepEqual([d.bills, d.recurring, await h.livre(), await h.saldo()], [era.bills, era.recurring, livre, saldo]);
  });
});

test("\"já paguei 1.164\" de 1.200: pergunta se foi a conta inteira; \"já paguei uma parte\", sem dizer quanto, pede o valor", async () => {
  for (const [botao, falta] of [["Foi a inteira", 0], ["Foi uma parte", 36]] as const) await pessoa("2027-01-10", async (h) => {
    const livre = await h.livre(), saldo = await h.saldo();
    const r = await h.diz("IPVA 1.200 todo ano em janeiro, já paguei 1.164");
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Foi a inteira", "Foi uma parte"]);
    assert.deepEqual([doAno(await h.doc()), await h.livre(), await h.saldo()], [[], livre, saldo]);
    await h.toca(botao);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1164 - falta, saldo - 1164], botao);
    assert.deepEqual(doAno(await h.doc())[0].slice(0, 2), ["IPVA", 1200]);
  });
  await pessoa("2027-01-10", async (h) => {
    const livre = await h.livre(), saldo = await h.saldo(), r = await h.diz("IPVA 1.200 todo ano em janeiro, já paguei uma parte");
    assert.match(r.reply, /\*IPVA 1200 todo ano em janeiro, já paguei 600\*/);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo]);
  });
});

test("o que não é o pagamento deste ano não marca nada", async () => {
  for (const frase of ["IPVA 1.200 todo ano em janeiro, ano passado paguei 1.100", "IPVA 1.200 todo ano em janeiro, só paguei a de dezembro", "IPVA 1.200 todo ano em janeiro, já paguei a de 2026"]) await pessoa("2027-01-10", async (h) => {
    const saldo = await h.saldo();
    await h.diz(frase);
    assert.deepEqual(doAno(await h.doc()), [["IPVA", 1200, "2027-01", null, null, []]], frase);
    assert.equal(await h.saldo(), saldo, frase);
  });
  // outro gasto na mesma mensagem é outro gasto
  await pessoa("2027-01-10", async (h) => {
    await h.diz("IPVA 1.200 todo ano em janeiro\npaguei 45 no mercado");
    const d = await h.doc();
    assert.deepEqual(doAno(d), [["IPVA", 1200, "2027-01", null, null, []]]);
    assert.deepEqual(soltos(d), [["2027-01", "Mercado", 45, true]]);
  });
});

test("corrigir o mês para trás: a de janeiro fica em aberto; e a que já foi paga conta uma vez só", async () => {
  for (const [hoje, mes] of [["2026-12-30", "fevereiro"], ["2027-01-10", "março"], ["2027-01-10", "dezembro"]] as const) await pessoa(hoje, async (h) => {
    const saldo = await h.saldo();
    await h.diz(`IPVA 1.200 todo ano em ${mes}`);
    const r = await h.diz("IPVA 1.200 todo ano em janeiro");
    assert.doesNotMatch(r.reply, /já está paga/, mes);
    assert.deepEqual(doAno(await h.doc()), [["IPVA", 1200, "2027-01", null, null, []]], mes);
    assert.equal(await h.saldo(), saldo);
  });
  // paga antes, e o mês corrigido depois
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 1.200 de IPVA");
    const antes = [await h.livre(), await h.saldo()];
    await h.diz("IPVA 1.200 todo ano em março");
    const r = await h.diz("IPVA 1.200 todo ano em janeiro");
    assert.match(r.reply, /A deste ano já está paga, com os R\$\s1\.200,00/);
    assert.deepEqual([await h.livre(), await h.saldo()], antes);
  });
});

test("com a conta já marcada como paga, trocar o mês não apaga o pagamento", async () => {
  // de março para fevereiro, paga em fevereiro; e de janeiro para março, paga em janeiro
  for (const [hoje, de, para] of [["2027-02-10", "março", "fevereiro"], ["2027-01-10", "janeiro", "março"]] as const) await pessoa(hoje, async (h) => {
    const livre = await h.livre(), saldo = await h.saldo();
    await h.diz(`IPVA 1.200 todo ano em ${de}`);
    await h.diz("paguei 1.200 de IPVA");
    assert.equal(await h.saldo(), saldo - 1200, de);
    const era = await h.doc(), r = await h.diz(`IPVA 1.200 todo ano em ${para}`);
    assert.match(r.reply, /já está paga, com os R\$\s1\.200,00/, para);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo - 1200], para);
    const d = await h.doc();
    assert.deepEqual([doAno(d)[0][2], doAno(d)[0][5]], [para === "março" ? "2028-03" : "2028-02", []]);
    await h.diz("desfazer");
    const v = await h.doc();
    assert.deepEqual([v.bills, v.recurring, doAno(v)], [era.bills, era.recurring, doAno(era)]);
  });
});

test("o resto da parte fecha a conta do mês que vem, em vez de contar de novo", async () => {
  await pessoa("2026-12-30", async (h) => {
    const saldo = await h.saldo();
    await h.diz("paguei 600 de IPVA");
    await h.diz("IPVA 1.200 todo ano em janeiro");
    await h.toca("Foi uma parte");
    h.em("2026-12-31");
    assert.match((await h.diz("paguei 600 de IPVA")).reply, /^Paga: \*IPVA\* de janeiro/);
    const d = await h.doc();
    assert.deepEqual([soltos(d), doAno(d)[0][5], await h.saldo()], [[["2026-12", "IPVA", 600, true]], ["2027-01"], saldo - 1200]);
  });
  // em três vezes: a segunda diminui o que falta, e a terceira fecha
  await pessoa("2027-01-10", async (h) => {
    const saldo = await h.saldo();
    await h.diz("IPVA 1.200 todo ano em fevereiro, já paguei 400");
    const r = await h.diz("paguei 400 de IPVA");
    assert.match(r.reply, /Mais uma parte da conta \*IPVA\* de fevereiro: faltam \*R\$\s400,00\*/);
    assert.deepEqual(doAno(await h.doc())[0][4], { "2027-02": 400 });
    await h.diz("desfazer");
    assert.deepEqual([doAno(await h.doc())[0][4], await h.saldo()], [{ "2027-02": 800 }, saldo - 400]);
    await h.diz("paguei 400 de IPVA");
    assert.match((await h.diz("paguei 400 de IPVA")).reply, /^Paga: \*IPVA\* de fevereiro/);
    assert.equal(await h.saldo(), saldo - 1200);
  });
});

test("\"não\" para \"É a mesma conta?\" cadastra como outra; \"deixa\" não mexe em nada", async () => {
  for (const nao of ["não", "não, é outro gasto", "é outra conta"]) await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 600 de IPVA");
    const livre = await h.livre(), saldo = await h.saldo();
    await h.diz("IPVA 1.200 todo ano em janeiro");
    await h.diz(nao);
    assert.deepEqual([await h.livre(), await h.saldo()], [livre - 1200, saldo], nao);
    assert.deepEqual(doAno(await h.doc()), [["IPVA", 1200, "2027-01", null, null, []]], nao);
  });
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 600 de IPVA");
    await h.diz("IPVA 1.200 todo ano em janeiro");
    await h.diz("deixa");
    assert.deepEqual(doAno(await h.doc()), []);
  });
});

test("\"desfazer\" com a pergunta no ar só desiste dela: o gasto de antes fica", async () => {
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 600 de IPVA");
    const era = await h.doc();
    await h.diz("IPVA 1.200 todo ano em janeiro");
    assert.match((await h.diz("desfazer")).reply, /^Eu ainda não tinha cadastrado essa conta, então não mudei nada/);
    assert.deepEqual((await h.doc()).bills, era.bills);
    await h.diz("desfazer");
    assert.deepEqual((await h.doc()).bills, []);
  });
});

test("a anuidade do cartão e a do CREA, com o mesmo valor, são duas contas", async () => {
  for (const [paga, conta] of [["anuidade do cartão", "anuidade do CREA"], ["anuidade do CREA", "anuidade do cartão"], ["seguro do cartão", "seguro do carro"]]) await pessoa("2027-01-10", async (h) => {
    await h.diz(`paguei 400 de ${paga}`);
    const livre = await h.livre();
    await h.diz(`${conta} 400 todo ano em janeiro`);
    assert.equal(await h.livre(), livre - 400, conta);
    assert.equal((await h.doc()).bills.length, 1, conta);
  });
  // dita sem dizer de quê, é a mesma
  await pessoa("2027-01-10", async (h) => {
    await h.diz("paguei 400 de anuidade do cartão");
    const livre = await h.livre();
    await h.diz("anuidade 400 todo ano em janeiro");
    assert.equal(await h.livre(), livre);
  });
});

test("o que veio na mesma mensagem não some, não vira pagamento da conta, e o Desfazer volta tudo", async () => {
  const B = "IPVA 1.200 todo ano em janeiro";
  // a frase, quanto sai do livre e quanto sai do saldo
  const casos: [string, number, number][] = [
    [`${B}, já paguei 600\npaguei 45 no mercado`, 1245, 645],
    [`mercado 45\n${B}, já paguei 600`, 1245, 645],
    [`${B}, já paguei 600 e gastei 45 no mercado`, 1245, 645],
    [`${B}, já paguei a deste ano\nmercado 45`, 1245, 1245],
    [`${B}, ainda não paguei\nmercado 45`, 1245, 45],
    [`${B}\nseguro 300 todo ano em janeiro`, 1500, 0],
    [`paguei 1.200 de IPVA\n${B}`, 1200, 1200],
  ];
  for (const [frase, livre, saldo] of casos) await pessoa("2027-01-10", async (h) => {
    const l = await h.livre(), s = await h.saldo();
    await h.diz(frase);
    assert.deepEqual([l - await h.livre(), s - await h.saldo()], [livre, saldo], frase);
    assert.ok((await h.doc()).recurring.some((r) => r.conta === "IPVA"), frase);
    await h.diz("desfazer");
    assert.deepEqual([await h.livre(), await h.saldo()], [l, s], `desfazer: ${frase}`);
  });
});

test("a mesma frase de novo não muda nada, e \"já paguei a deste ano\" depois de uma parte paga o resto", async () => {
  const B = "IPVA 1.200 todo ano em janeiro";
  for (const [dia, fim] of [["2027-01-10", ""], ["2027-01-10", ", já paguei 600"], ["2027-02-05", ", já paguei 1.200"], ["2027-02-05", ", já paguei 600"]] as const) await pessoa(dia, async (h) => {
    if (!fim) await h.diz(`${B}, já paguei 600`);
    await h.diz(`${B}${fim}`);
    const l = await h.livre(), s = await h.saldo();
    await h.diz(`${B}${fim}`);
    assert.deepEqual([await h.livre(), await h.saldo()], [l, s], `${dia}${fim}`);
    assert.equal((await h.doc()).recurring.length, 1);
  });
  await pessoa("2027-01-10", async (h) => {
    const l = await h.livre(), s = await h.saldo();
    await h.diz(`${B}, já paguei 600`);
    await h.diz(`${B}, já paguei a deste ano`);
    assert.deepEqual([l - await h.livre(), s - await h.saldo()], [1200, 1200]);
  });
});

test("o que ela já tinha previsto pagar é a mesma conta, e não mais uma", async () => {
  for (const [fim, livre, saldo] of [["", 1200, 0], [", ainda não paguei a deste ano", 1200, 0], [", já paguei 600", 1200, 600], [", já paguei 1.200", 1200, 1200]] as const) await pessoa("2027-01-10", async (h) => {
    const l = await h.livre(), s = await h.saldo();
    await h.diz("me lembra de pagar o IPVA dia 28, 1200");
    await h.diz(`IPVA 1.200 todo ano em janeiro${fim}`);
    assert.deepEqual([l - await h.livre(), s - await h.saldo()], [livre, saldo], fim);
  });
});

test("corrige comissão, com a da Ana e a do Bruno: pergunta qual e não grava nada", async () => {
  await pessoa("2026-12-14", async (h) => {
    const r = await h.diz("corrige comissão para 400");
    assert.match(r.reply, /^Achei mais de um:\n1\. \*Comissão da Ana\*.*\n2\. \*Comissão do Bruno\*/);
    assert.match(r.reply, /\*corrige comissão da ana de 300 para 400\*/);
    assert.deepEqual((await h.doc()).incomes.map((i) => i.ganhoManual), [4000, 300, 500]);
    await h.diz("corrige comissão da ana de 300 para 400");
    assert.deepEqual((await h.doc()).incomes.map((i) => i.ganhoManual), [4000, 400, 500]);
    // a de quem não está anotado não muda a de outra pessoa
    assert.match((await h.diz("corrige comissão da Carla para 900")).reply, /^Não achei “comissão da Carla”/);
    assert.deepEqual((await h.doc()).incomes.map((i) => i.ganhoManual), [4000, 400, 500]);
  }, (d) => {
    for (const [id, descricao, v] of [[2, "Comissão da Ana", 300], [3, "Comissão do Bruno", 500]] as const) d.incomes.push({ id, month: "2026-12", descricao, tipo: "Extra", valorSistema: null, ganhoManual: v, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, dia: 20 } as never);
  });
});
