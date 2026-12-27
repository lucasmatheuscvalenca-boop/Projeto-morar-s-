// As formas de dizer como está a conta do ano, cada uma com o resultado certo escrito à mão: o app só diz "já está paga" (ou paga
// em parte) quando conhece a frase inteira. Na dúvida, deixa em aberto e pergunta. Dados inventados.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ano-frases-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
const semRede = (async () => { throw new Error("rede bloqueada no teste"); }) as never;
globalThis.fetch = semRede;

type Doc = import("../src/lib/store").Doc;
let n = 0;
/** Manda a mensagem, sozinha, para uma pessoa nova: como ficou cada conta do ano, quanto saiu do livre e do saldo, e a resposta. */
async function manda(texto: string, hoje = "2027-01-10", antes: string[] = []): Promise<{ contas: Record<string, string>; livre: number; saldo: number; reply: string; d: Doc }> {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { datasetOf } = await import("../src/lib/repo");
  const { computeAll } = await import("../src/lib/finance");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { saldoPeloAnotado } = await import("../src/lib/saldo");
  const id = (await criarUsuario(`Pessoa ${++n}`, `anofrase${n}`, "senha-teste-123")).usuario!.id, mes = hoje.slice(0, 7), agora = new Date(`${hoje}T15:00:00Z`);
  return comUsuario(id, async () => {
    await mutate((d) => {
      d.comecoFeito = d.settings.comecoEm = "2026-10-01T12:00:00Z";
      d.months = [{ key: mes, guardado: null }];
      d.incomes = [{ id: 1, month: mes, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }] as Doc["incomes"];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
    });
    const conta = async () => { const d = await readDoc(), c = computeAll(datasetOf(d), hoje); return [livreDoMes(c.months.find((x) => x.key === mes)!).livre, saldoPeloAnotado(d, c, "2026-10") as number]; };
    mock.timers.reset();
    mock.timers.enable({ apis: ["Date"], now: agora });
    for (const x of antes) await runText(x, { source: "whatsapp", today: hoje, hora: 12, agora } as never);
    const [l, s] = await conta();
    const { reply } = await runText(texto, { source: "whatsapp", today: hoje, hora: 12, agora } as never) as { reply: string }, [l2, s2] = await conta(), d = await readDoc();
    const paga = (r: Doc["recurring"][number]) => d.recurringPaid.some((p) => p.recurringId === r.id && p.month === "2027-01" && p.pago);
    const contas = Object.fromEntries(d.recurring.map((r) => [r.conta, !r.anual ? "TODO MÊS" : paga(r) ? `paga ${r.valoresMes?.["2027-01"] ?? r.valor}` : r.valoresMes?.["2027-01"] != null ? `falta ${r.valoresMes["2027-01"]}` : r.inicio.slice(0, 7) === "2027-01" ? "aberta" : `só em ${r.inicio.slice(0, 7)}`]));
    return { contas, livre: Math.round((l - l2) * 100) / 100, saldo: Math.round((s - s2) * 100) / 100, reply: reply.replace(/\u00a0/g, " "), d };
  });
}
const B = "IPVA 1.200 todo ano em janeiro", ABERTA = /A deste ano está em aberto\. Entra só/, PERGUNTA = /A deste ano está em aberto\. Se já pagou tudo, mande \*paguei o IPVA 1200\*\. Se foi uma parte, mande \*IPVA 1200 todo ano em janeiro, já paguei 600\*\./;

test("dita em 10/01: paga só com a frase conhecida; não pagou, em aberto; na dúvida, em aberto e pergunta", async () => {
  // o fim da frase, como fica a deste ano, quanto sai do livre e quanto sai do saldo
  const PAGA: [string, number, number] = ["paga 1200", 1200, 1200], PARTE: [string, number, number] = ["falta 600", 1200, 600], NAO: [string, number, number] = ["aberta", 1200, 0];
  const casos: [RegExp | null, [string, number, number], string[]][] = [
    [/A deste ano já está paga/, PAGA, [
      ", já paguei", " já paguei", ", já paguei a deste ano", ", eu já paguei a deste ano sim", ", já paguei tudo", ", já paguei o IPVA", ", já paguei a de janeiro", ", já paguei a de 2027", ", a deste ano já paguei", ", já quitei", ", já tá paga", ", já foi paga",
      ", paguei hoje", ", paguei ontem no pix", ", paguei dia 10/01", ", paguei em 05/01", ", já paguei em dezembro", ", já paguei à vista", ", já paguei 1.200", ", já paguei a deste ano, 1.200 no boleto",
    ]],
    [/Você já pagou R\$ 600,00.*faltam \*R\$ 600,00\*/, PARTE, [
      ", já paguei 600", ", já paguei R$ 600,00", ", só paguei 600", ", 600 já paguei", ", já paguei seiscentos reais", ", já paguei uma parte de 600", ", já paguei a primeira parcela de 600", ", já paguei 2 parcelas de 300", ", já paguei 300 e mais 300", ", já paguei 600 e faltam 600", ", já paguei 600, vou pagar o resto", ", faltam 600",
    ]],
    [ABERTA, NAO, [", ainda não paguei", " ainda não paguei", ", não paguei a deste ano ainda", ", a deste ano ainda não foi paga", ", nem paguei ainda", ", não paguei nada ainda", ", falta pagar", ", tá em aberto"]],
    [PERGUNTA, NAO, [
      // não sabe, ou não pagou de um jeito que o app não conhece
      ", nunca paguei", ", não sei se já paguei", ", não lembro se já paguei", ", será que já paguei?", ", já paguei?", ", acho que já paguei", ", não, já paguei", ", minha mãe já pagou", ", ainda não paguei tudo", ", ainda devo",
      // o número não é o que ela pagou
      ", já paguei com 36 de desconto", ", já paguei com multa de 50", ", já paguei com 50 de juros", ", já paguei, protocolo 123456", ", já paguei no cartão final 4321", ", em 2025 paguei 1.100", ", já paguei 600 e faltam 500",
      // pagou, mas não dá para saber quanto, ou é a de outro ano
      ", já paguei metade", ", já paguei uma parte", ", não paguei tudo, só 600", ", já paguei 1/3", ", já paguei 1 parcela", ", já paguei quase tudo", ", ano passado paguei 1.100", ", já paguei a de 2026", ", só paguei a de dezembro", ", já paguei em agosto",
    ]],
  ];
  assert.ok(casos.reduce((a, c) => a + c[2].length, 0) >= 60);
  for (const [diz, [conta, livre, saldo], fins] of casos) for (const fim of fins) {
    const r = await manda(B + fim);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: conta }, livre, saldo], `${fim}\n${r.reply}`);
    assert.match(r.reply, diz!, fim);
    if (conta === "aberta") assert.doesNotMatch(r.reply, /já está paga|Você já pagou/, fim);
  }
  // quase o valor: pergunta se foi a conta inteira, e não cadastra
  const r = await manda(`${B}, já paguei 1.164`);
  assert.deepEqual([r.contas, r.livre, r.saldo], [{}, 0, 0]);
  assert.match(r.reply, /Os \*R\$ 1\.164,00\* foram a conta inteira de janeiro\?/);
});

test("o pagamento dito antes do nome não marca nada: cadastra em aberto, com o nome limpo, e pergunta", async () => {
  const T = "todo ano em janeiro";
  // só esta forma, assim, com mais nada
  for (const frase of [`já paguei o IPVA de 1.200, ${T}`, `já paguei o IPVA 1.200, ${T}`, `paguei o IPVA de 1.200, é ${T}`]) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: "paga 1200" }, 1200, 1200], `${frase}\n${r.reply}`);
  }
  const casos: [string, string, number][] = [
    // uma parte
    [`já paguei a primeira parcela do IPVA de 1.200, ${T}`, "IPVA", 1200], [`já paguei a primeira parcela de 400 do IPVA de 1.200, ${T}`, "IPVA", 1200], [`já paguei a segunda parcela do IPVA de 1.200, ${T}`, "IPVA", 1200],
    [`já paguei a metade do IPVA de 1.200, ${T}`, "IPVA", 1200], [`já paguei metade do IPVA de 1.200, ${T}`, "IPVA", 1200], [`já paguei 1/3 do IPVA de 1.200, ${T}`, "IPVA", 1200], [`já paguei 600 do IPVA de 1.200, é ${T}`, "IPVA", 1200],
    [`já paguei a entrada do seguro de 2.400, ${T}`, "Seguro", 2400], [`já paguei a entrada do seguro do carro de 2.400, ${T}`, "Seguro do carro", 2400], [`já paguei a primeira parcela do IPVA de 1.200 ${T}, falta o resto`, "IPVA", 1200],
    // de outro ano, ou de outra conta
    [`já paguei o IPVA do ano passado, 1.200 ${T}`, "IPVA", 1200], [`já paguei o IPVA de 2026, 1.200 ${T}`, "IPVA", 1200], [`já paguei a luz, o IPVA é 1.200 ${T}`, "IPVA", 1200], [`já paguei a luz de 90 e o IPVA é 1.200 ${T}`, "IPVA", 1200],
    [`já paguei o IPTU, falta o IPVA, 1.200 ${T}`, "IPVA", 1200], [`já paguei a luz, IPVA 1.200 ${T}, já paguei`, "IPVA", 1200],
    // pergunta, dúvida, ou com uma palavra a mais
    [`já paguei o IPVA de 1.200, ${T}?`, "IPVA", 1200], [`não sei se já paguei o IPVA, 1.200 ${T}`, "IPVA", 1200], [`nunca paguei o IPVA de 1.200, ${T}`, "IPVA", 1200],
    [`já paguei o IPVA de 1.200, ${T}, só a primeira parcela`, "IPVA", 1200], [`já paguei com 36 de desconto o IPVA de 1.200, ${T}`, "IPVA", 1200], [`já paguei o seguro do carro de 2.400, ${T}`, "Seguro do carro", 2400],
    // o nome antes, ou no fim
    [`o IPVA eu já paguei, 1.200 ${T}`, "IPVA", 1200], [`paguei 1.200 de IPVA, é ${T}`, "IPVA", 1200], [`${T} já paguei o IPVA de 1.200`, "IPVA", 1200],
  ];
  for (const [frase, nome, valor] of casos) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ [nome]: "aberta" }, valor, 0], `${frase}\n${r.reply}`);
    assert.match(r.reply, /A deste ano está em aberto\. Se já pagou tudo, mande/, frase);
  }
  // disse que não pagou, ou só que tem a conta: em aberto, sem perguntar
  for (const frase of [`ainda não paguei o IPVA, 1.200 ${T}`, `falta pagar o IPVA de 1.200, ${T}`, `vou pagar o IPVA de 1.200 ${T}`, `tenho que pagar o IPVA de 1.200 ${T}`, `${T} pago 1.200 de IPVA`]) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: "aberta" }, 1200, 0], `${frase}\n${r.reply}`);
    assert.doesNotMatch(r.reply, /Se já pagou/, frase);
  }
  // outra pessoa pagou: a pergunta de sempre, e nada marcado
  const pai = await manda(`meu pai pagou o IPVA de 1.200, ${T}`);
  assert.deepEqual([pai.contas, pai.livre, pai.saldo], [{}, 0, 0]);
  assert.match(pai.reply, /saíram do seu bolso ou foi seu pai quem pagou\?/);
  // o de março passado não paga o de março que vem
  const r = await manda("paguei 200 do spotify anual em março");
  assert.deepEqual([r.contas, r.saldo], [{ Spotify: "só em 2027-03" }, 0]);
  // faltando mais de um mês, "paguei o Spotify 200" seria outro gasto: não sugere essa frase
  assert.match(r.reply, /Se já pagou, me diga quanto: \*Spotify 200 todo ano em março, já paguei 100\*/);
  // o valor depois do nome, do jeito de sempre
  const v = await manda("IPVA todo ano em janeiro, já paguei 1.200"), x = await manda("IPVA todo ano em janeiro, não sei se já paguei 1.200");
  assert.deepEqual([v.contas, v.livre, v.saldo, x.contas, x.livre, x.saldo], [{ IPVA: "paga 1200" }, 1200, 1200, { IPVA: "aberta" }, 1200, 0]);
});

test("\"paguei\" com o mês ou o dia que ainda não chegou é o de outro ano: não marca o que vem", async () => {
  const J = "todo ano em janeiro", F = "todo ano em fevereiro", ESTE = "A deste ano", JAN = "A de janeiro";
  for (const [hoje, frase, livre, qual] of [
    ["2026-12-30", `IPVA ${J}, paguei 1.200 em janeiro`, 0, JAN], ["2026-12-30", `IPVA 1.200 ${J}, paguei 1.200 dia 10/01`, 0, JAN], ["2026-12-30", `IPVA 1.200 ${J}, já paguei 600 em janeiro`, 0, JAN], ["2026-12-30", `IPVA 1.200 ${J}, paguei dia 31`, 0, JAN],
    ["2026-11-28", `IPVA ${J}, paguei 1.200 em janeiro`, 0, JAN], ["2026-11-28", `IPVA ${J}, paguei 1.200 em dezembro`, 0, JAN],
    ["2027-01-02", `IPVA 1.200 ${J}, paguei dia 10/01`, 1200, ESTE], ["2027-01-02", `IPVA 1.200 ${J}, paguei 600 dia 10`, 1200, ESTE], ["2027-01-10", `IPVA 1.200 ${J}, paguei dia 11/01`, 1200, ESTE],
    ["2027-01-02", `IPTU ${F}, paguei 900 em fevereiro`, 0, ESTE], ["2027-01-10", `IPTU ${F}, paguei 900 em fevereiro`, 0, ESTE], ["2027-01-10", `IPTU 900 ${F}, já paguei 300 dia 05/02`, 0, ESTE],
  ] as const) {
    const r = await manda(frase, hoje);
    assert.deepEqual([r.d.recurring.length, r.d.recurringPaid.length, r.d.bills.length, r.livre, r.saldo], [1, 0, 0, livre, 0], `${hoje} ${frase}\n${r.reply}`);
    assert.match(r.reply, new RegExp(`${qual} está em aberto\\. Se já pagou${hoje === "2026-11-28" ? ", me diga quanto" : " tudo, mande"}`), `${hoje} ${frase}`);
  }
  // o que já chegou continua valendo: hoje, um dia deste mês e o mês de antes
  for (const [hoje, frase] of [["2027-01-02", `IPVA 1.200 ${J}, paguei dia 02/01`], ["2027-01-02", `IPVA 1.200 ${J}, paguei dia 28/12`], ["2027-01-10", `IPVA 1.200 ${J}, paguei em janeiro`], ["2027-01-10", `IPVA ${J}, paguei 1.200 em dezembro`]] as const) {
    const r = await manda(frase, hoje);
    assert.deepEqual([r.contas, r.livre], [{ IPVA: "paga 1200" }, 1200], `${hoje} ${frase}\n${r.reply}`);
  }
});

test("o ano não é o valor: \"já paguei 2027\" pergunta, e \"em 2026 foi 1.100\" não muda o valor nem o nome da conta", async () => {
  const T = "todo ano em janeiro";
  for (const [frase, conta, livre, saldo] of [
    // no lugar do valor pago, o ano passado, este ou o que vem: dúvida
    [`IPVA 1200 ${T}, já paguei 2027`, "aberta", 1200, 0], [`IPVA 1200 ${T}, paguei 2026`, "aberta", 1200, 0], [`IPVA 1200 ${T}, já paguei 2028`, "aberta", 1200, 0], [`IPVA 1200 ${T}, já paguei 2027 no pix`, "aberta", 1200, 0],
    [`IPVA 1200 ${T}, 2027 já paguei`, "aberta", 1200, 0], [`IPVA 3000 ${T}, já paguei 2027`, "aberta", 3000, 0], [`IPVA 1200 ${T}, já paguei o de 2026`, "aberta", 1200, 0],
    // "o de 2027" é a deste ano, e ela pagou: pelo valor da conta
    [`IPVA 1200 ${T}, já paguei o de 2027`, "paga 1200", 1200, 1200],
    // escrito como dinheiro, ou igual ao valor da conta, é o valor
    [`IPVA 2027 ${T}, já paguei 2027`, "paga 2027", 2027, 2027], [`IPVA 3000 ${T}, já paguei R$ 2027`, "falta 973", 3000, 2027], [`IPVA 3000 ${T}, já paguei 2.027`, "falta 973", 3000, 2027], [`IPVA 3000 ${T}, já paguei 2027,00`, "falta 973", 3000, 2027],
    // quanto foi no ano passado: a conta fica com o valor dito antes
    [`IPVA 1.200 ${T}, em 2026 foi 1.100`, "aberta", 1200, 0], [`IPVA 1.200 ${T}, em 2026 foi 1.300`, "aberta", 1200, 0], [`IPVA 1.200 ${T}, a de 2026 foi 1.300`, "aberta", 1200, 0], [`IPVA 1.200 ${T}, foi 1.300 em 2026`, "aberta", 1200, 0],
  ] as const) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: conta }, livre, saldo], `${frase}\n${r.reply}`);
    if (conta === "aberta") assert.match(r.reply, /A deste ano está em aberto\. Se já pagou tudo, mande/, frase);
  }
  // em 30/12, quando mais se escreve assim
  for (const fim of ["já paguei 2027", "já paguei o de 2027", "paguei 2026", "em 2026 foi 1.300"]) {
    const r = await manda(`IPVA 1200 ${T}, ${fim}`, "2026-12-30");
    assert.deepEqual([r.contas, r.livre, r.saldo, r.d.bills.length], [{ IPVA: "aberta" }, 0, 0, 0], `${fim}\n${r.reply}`);
    assert.match(r.reply, /A de janeiro está em aberto\. Se já pagou tudo, mande/, fim);
  }
  // o valor de verdade que parece um ano: a frase que o próprio app sugere tem de ser entendida por ele
  const q = await manda(`IPVA 2.400 ${T}, já paguei 2.027`), botoes = JSON.stringify(q.d.esperando);
  assert.match(q.reply, /Os \*R\$ 2\.027,00\* foram a conta inteira de janeiro\?/);
  for (const [k, conta, livre] of [["sim", "paga 2027", 2027], ["nao", "falta 373", 2400]] as const) {
    const r = await manda((q.d.esperando as unknown as Record<string, string>)[k]);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: conta }, livre, 2027], `${botoes}\n${r.reply}`);
  }
  const g = (await manda(`IPVA 4.054 ${T}, já paguei metade`)).reply.match(/uma parte, mande \*([^*]+)\*/)![1], r = await manda(g);
  assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: "falta 2027" }, 4054, 2027], g);
});

test("o ano como único número da conta: \"IPVA 2027 todo ano, já paguei\" só marca se ela disser esse mesmo valor", async () => {
  const T = "todo ano em janeiro";
  for (const [hoje, livre, qual] of [["2026-12-30", 0, "A de janeiro"], ["2027-01-02", 1, "A deste ano"], ["2027-01-10", 1, "A deste ano"]] as const) {
    for (const [frase, valor] of [
      [`IPVA 2027 ${T}, já paguei`, 2027], [`IPVA 2026 ${T}, já paguei`, 2026], [`já paguei o IPVA 2027, é ${T}`, 2027], [`já paguei o IPVA de 2027, ${T}`, 2027], [`já paguei o IPVA de 2026, ${T}`, 2026],
      [`IPVA 2027 ${T}, já paguei a de 2027`, 2027], [`IPVA 2027 ${T}, já paguei 1.200`, 2027],
    ] as const) {
      const r = await manda(frase, hoje);
      assert.deepEqual([r.contas, r.livre, r.saldo, r.d.recurringPaid.length, r.d.bills.length], [{ IPVA: "aberta" }, livre * valor, 0, 0, 0], `${hoje} ${frase}\n${r.reply}`);
      assert.match(r.reply, new RegExp(`${qual} está em aberto\\. Se já pagou tudo, mande \\*paguei o IPVA 2\\.0${valor % 100}\\*\\. Se foi uma parte, mande \\*IPVA 2\\.0${valor % 100} todo ano`), `${hoje} ${frase}`);
    }
    // disse o mesmo valor: pagou
    const r = await manda(`IPVA 2027 ${T}, já paguei 2027`, hoje);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: "paga 2027" }, livre * 2027, 2027], `${hoje}\n${r.reply}`);
  }
  // escrito como dinheiro, é o valor; sem falar do pagamento, ou dizendo que não pagou, não pergunta
  for (const [frase, conta, saldo] of [
    [`IPVA 2.027 ${T}, já paguei`, "paga 2027", 2027], [`IPVA R$ 2027 ${T}, já paguei`, "paga 2027", 2027], [`IPVA 2027,00 ${T}, já paguei`, "paga 2027", 2027], [`já paguei o IPVA de 2.027, ${T}`, "paga 2027", 2027],
    [`IPVA 2027 ${T}`, "aberta", 0], [`IPVA 2027 ${T}, ainda não paguei`, "aberta", 0],
  ] as const) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: conta }, 2027, saldo], `${frase}\n${r.reply}`);
    assert.doesNotMatch(r.reply, /Se já pagou/, frase);
  }
});

/** Mais de uma coisa na mensagem: cada conta com o que foi dito dela, e o que sai do livre e do saldo. */
const JUNTAS: [string, Record<string, string>, number, number][] = [
  [`${B}\nIPTU 900 todo ano em janeiro, já paguei a deste ano`, { IPVA: "aberta", IPTU: "paga 900" }, 2100, 900],
  [`${B}\nIPTU 900 todo ano em janeiro, paguei hoje`, { IPVA: "aberta", IPTU: "paga 900" }, 2100, 900],
  [`${B}\nIPTU 900 todo ano em janeiro, já paguei 300`, { IPVA: "aberta", IPTU: "falta 600" }, 2100, 300],
  [`${B}, já paguei\nIPTU 900 todo ano em janeiro, já paguei`, { IPVA: "paga 1200", IPTU: "paga 900" }, 2100, 2100],
  [`${B}, ainda não paguei\nIPTU 900 todo ano em janeiro, já paguei`, { IPVA: "aberta", IPTU: "paga 900" }, 2100, 900],
  [`${B}, já paguei\nIPTU 900 todo ano em janeiro`, { IPVA: "paga 1200", IPTU: "aberta" }, 2100, 1200],
  [`${B}, não sei se já paguei\nIPTU 900 todo ano em janeiro, já paguei`, { IPVA: "aberta", IPTU: "paga 900" }, 2100, 900],
  [`${B}\njá paguei 600`, { IPVA: "falta 600" }, 1200, 600],
  [`${B}\nnão sei se já paguei`, { IPVA: "aberta" }, 1200, 0],
  [`${B}, já paguei 600 e gastei 45 no mercado`, { IPVA: "falta 600" }, 1245, 645],
  [`${B}, já paguei e ainda gastei 45 no mercado`, { IPVA: "paga 1200" }, 1245, 1245],
  [`${B}, ainda não paguei, mas gastei 45 no mercado`, { IPVA: "aberta" }, 1245, 45],
  [`${B}, ainda não paguei, mas paguei 90 da luz`, { IPVA: "aberta" }, 1290, 90],
  [`${B}, não sei se já paguei\nmercado 45`, { IPVA: "aberta" }, 1245, 45],
];
test("duas contas, ou outro gasto junto: o \"já paguei\" vale só para a conta da mesma linha, e nada some", async () => {
  for (const [frase, contas, livre, saldo] of JUNTAS) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [contas, livre, saldo], `${frase}\n${r.reply}`);
  }
});

test("em 30/12 e em 05/02, na dúvida a de janeiro também fica em aberto e pergunta", async () => {
  for (const fim of [", nunca paguei", ", não sei se já paguei", ", já paguei com 36 de desconto", ", já paguei metade"]) {
    const dez = await manda(B + fim, "2026-12-30"), fev = await manda(B + fim, "2027-02-05");
    assert.deepEqual([dez.contas, dez.livre, dez.saldo], [{ IPVA: "aberta" }, 0, 0], fim);
    assert.match(dez.reply, /A de janeiro está em aberto\. Se já pagou tudo, mande/, fim);
    assert.deepEqual([fev.contas, fev.livre, fev.saldo], [{ IPVA: "só em 2028-01" }, 1200, 0], fim);
    assert.match(fev.reply, /A deste ano está em aberto, nas contas de fevereiro\. Se já pagou tudo, mande/, fim);
  }
  // dita em 30/12 sem o valor, com nada anotado: também pergunta, em vez de não dizer nada
  assert.match((await manda(`${B}, já paguei a de janeiro`, "2026-12-30")).reply, /A de janeiro está em aberto\. Se já pagou tudo, mande/);
});

const J = "todo ano em janeiro", SEGURO = "Seguro do carro";
// quanto sai do livre: as duas contas, paga ou não; do saldo, só o que já foi pago
const NA_LINHA: [string, Record<string, string>, number, number][] = [
  [`IPTU 900 ${J}, seguro do carro 2400 ${J}, já paguei o seguro`, { IPTU: "aberta", [SEGURO]: "paga 2400" }, 3300, 2400],
  [`IPTU 900 ${J}, seguro do carro 2400 ${J}, já paguei`, { IPTU: "aberta", [SEGURO]: "paga 2400" }, 3300, 2400],
  [`IPTU 900 ${J} e seguro do carro 2400 ${J}, já paguei o seguro`, { IPTU: "aberta", [SEGURO]: "paga 2400" }, 3300, 2400],
  [`IPTU 900 ${J}, já paguei, e seguro do carro 2400 ${J}`, { IPTU: "paga 900", [SEGURO]: "aberta" }, 3300, 900],
  [`IPTU 900 ${J}, já paguei. Seguro do carro 2400 ${J}, ainda não paguei`, { IPTU: "paga 900", [SEGURO]: "aberta" }, 3300, 900],
  [`${J} tenho IPTU de 900 e seguro do carro de 2400, já paguei o seguro`, { IPTU: "aberta", [SEGURO]: "paga 2400" }, 3300, 2400],
  [`IPTU 900 e seguro do carro 2400, ${J}, já paguei os dois`, { IPTU: "paga 900", [SEGURO]: "paga 2400" }, 3300, 3300],
  [`IPTU 900 ${J}, seguro do carro 2400 ${J}`, { IPTU: "aberta", [SEGURO]: "aberta" }, 3300, 0],
  [`IPTU 900 ${J}, já paguei. IPVA 1200 ${J}`, { IPTU: "paga 900", IPVA: "aberta" }, 2100, 900],
  // o pagamento de uma parte, outro mês e outro gasto na mesma linha
  [`IPTU 900 ${J}, seguro do carro 2400 ${J}, já paguei 600 do seguro`, { IPTU: "aberta", [SEGURO]: "falta 1800" }, 3300, 600],
  [`IPTU 900 ${J} e seguro do carro 2400 todo ano em março, já paguei o IPTU`, { IPTU: "paga 900", [SEGURO]: "só em 2027-03" }, 900, 900],
  [`IPTU 900 ${J}, seguro do carro 2400 ${J}, já paguei o seguro e gastei 45 no mercado`, { IPTU: "aberta", [SEGURO]: "paga 2400" }, 3345, 2445],
];
// não dá para saber de qual é o mês ou o pagamento: não grava nenhuma, e pede uma de cada vez
const UMA_POR_VEZ = [`IPTU 900 e seguro do carro 2400, ${J}, já paguei`, `IPTU 900 e seguro do carro 2400 ${J}`, `IPTU 900 ${J} seguro do carro 2400 ${J}`, `aluguel 1300, internet 100 e IPVA 1200 ${J}`, `IPVA 1200 ${J} e IPTU 900 em fevereiro`, `seguro do carro 2400 ${J}, seguro de vida 600 ${J}, já paguei o seguro`, `IPVA 1200 ${J}, já paguei, luz 90 dia 15`, `IPTU 900 ${J} e 2400 do seguro do carro ${J}`, "matrícula 800 e material 300 todo ano em fevereiro"];
test("duas contas de todo ano na mesma linha: entram as duas, cada uma com o seu pagamento; sem certeza, não grava e pede uma de cada vez", async () => {
  for (const [frase, contas, livre, saldo] of NA_LINHA) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [contas, livre, saldo], `${frase}\n${r.reply}`);
  }
  for (const frase of UMA_POR_VEZ) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo, r.d.bills.length, r.d.actions.length], [{}, 0, 0, 0, 0], `${frase}\n${r.reply}`);
    assert.match(r.reply, /mais de uma conta .* \*não gravei nada\*\. Mande uma de cada vez/, frase);
    // o exemplo que ele dá funciona
    assert.deepEqual((await manda(r.reply.match(/por exemplo: \*([^*]+)\*/)![1])).contas, { IPTU: "aberta" }, frase);
  }
  // uma conta só continua como era, mesmo com "e" ou número no nome
  for (const [frase, contas] of [["água e luz 200 por ano em março", { "Água e luz": "só em 2027-03" }], ["seguro do Peugeot 208 2.400 todo ano em março", { "Seguro do Peugeot 208": "só em 2027-03" }]] as const) assert.deepEqual((await manda(frase)).contas, contas, frase);
});

/** Depois da pergunta "Se já pagou tudo, mande…": a frase que o app sugeriu e as respostas curtas. */
const CURTAS: [string, string, number][] = [["paguei o IPVA 1200", "tudo", 1200], ["já paguei o IPVA", "tudo", 1200], ["já paguei", "tudo", 1200], ["paguei tudo", "tudo", 1200], ["já paguei 1200", "tudo", 1200], ["já paguei 1.200,00", "tudo", 1200], ["1200", "tudo", 1200], ["já paguei 600", "parte", 600], ["600", "parte", 600]];
async function confereCurtas() {
  for (const [resposta, quanto, saldo] of CURTAS) for (const hoje of ["2026-12-30", "2027-01-10", "2027-02-05"]) {
    const r = await manda(resposta, hoje, [`${B}, não sei se já paguei`]), onde = `${hoje} ${resposta}: ${r.reply}`, pago = r.d.bills.filter((b) => b.pago).reduce((a, b) => a + b.valor, 0) + r.d.recurringPaid.reduce((a, p) => a + (p.pago ? r.d.recurring[0].valoresMes?.[p.month] ?? 1200 : 0), 0);
    assert.equal(r.d.recurring.length, 1, onde);
    assert.deepEqual([r.saldo, pago], [saldo, saldo], onde);
    // a de janeiro, dita em fevereiro, está nas contas de fevereiro
    if (hoje !== "2027-02-05") assert.deepEqual(r.contas, { IPVA: quanto === "tudo" ? "paga 1200" : "falta 600" }, onde);
    else assert.deepEqual([r.contas, r.d.bills.filter((b) => !b.pago).reduce((a, b) => a + b.valor, 0)], [{ IPVA: "só em 2028-01" }, 1200 - saldo], onde);
    // em janeiro e em fevereiro ela já estava no livre: pagar não tira de novo
    if (hoje !== "2026-12-30") assert.equal(r.livre, 0, onde);
  }
}
test("\"Se já pagou tudo, mande…\": a frase sugerida e a resposta curta marcam essa conta, e não viram outro gasto", async () => {
  await confereCurtas();
  // com o artigo e o nome da conta dela
  for (const [conta, frase, fica] of [["matrícula 800", "paguei a matrícula 800", { "Matrícula": "paga 800" }], ["seguro do carro 2400", "paguei o seguro do carro 2400", { [SEGURO]: "paga 2400" }]] as const) {
    const q = await manda(`${conta} ${J}, não sei se já paguei`), f = q.reply.match(/pagou tudo, mande \*([^*]+)\*/)![1];
    assert.equal(f, frase);
    assert.deepEqual((await manda(f, "2027-01-10", [`${conta} ${J}, não sei se já paguei`])).contas, fica, frase);
  }
  // outra coisa no meio não é a resposta; e com duas perguntas na mesma mensagem não dá para saber de qual é
  assert.deepEqual((await manda("mercado 45", "2027-01-10", [`${B}, não sei se já paguei`])).contas, { IPVA: "aberta" });
  for (const mais of ["", `, IPVA 1200 ${J}, acho que já paguei`]) {
    const r = await manda("já paguei", "2027-01-10", [`IPTU 900 ${J}, acho que já paguei, seguro do carro 2400 ${J}, acho que já paguei${mais}`]);
    assert.deepEqual([new Set(Object.values(r.contas)), r.saldo], [new Set(["aberta"]), 0], r.reply);
  }
});

test("no mês dela, separa para a do ano que vem; e em 10/02 \"já paguei\" diz quando é a próxima", async () => {
  assert.match((await manda(B)).reply, /Ela entra nas contas deste mês\. Para a do ano que vem, separe \*R\$ 100,00\* por mês\./);
  const fev = await manda(`${B}, já paguei`, "2027-02-10");
  assert.match(fev.reply, /A deste ano já está paga\. A próxima é em janeiro de 2028\./);
  assert.deepEqual([fev.contas, fev.livre, fev.saldo], [{ IPVA: "só em 2028-01" }, 0, 0]);
  assert.match((await manda("IPVA 1200 todo ano em dezembro, já paguei")).reply, /A de dezembro já está paga\. A próxima é em dezembro de 2027\./);
});

test("com o cérebro ligado, a conta do ano passa pela mesma conferência: não vira de todo mês nem sai paga na dúvida", async () => {
  const acao = (tipo: string, descricao: string, valor: number) => ({ tipo, valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "" });
  let acoes: unknown[] = [], leu = 0;
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  globalThis.fetch = (async () => {
    leu++;
    const text = JSON.stringify({ acoes, fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" });
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as never;
  try {
    for (const [frase, contas, livre, saldo] of [...JUNTAS, ...NA_LINHA]) {
      // ele só sabe dizer "conta de todo mês" e, no pior caso, dá tudo como pago
      acoes = [["IPVA", 1200], ["IPTU", 900], ["seguro do carro", 2400]].filter(([x]) => new RegExp(String(x), "i").test(frase)).flatMap(([x, v]) => [acao("conta_fixa", String(x), Number(v)), acao("pagar_conta", String(x), Number(v))]);
      if (/mercado/.test(frase)) acoes.push(acao("gasto", "Mercado", 45));
      if (/luz/.test(frase)) acoes.push(acao("gasto", "Luz", 90));
      const r = await manda(frase);
      assert.deepEqual([r.contas, r.livre, r.saldo], [contas, livre, saldo], `${frase}\n${r.reply}`);
    }
    assert.ok(leu > 0, "o cérebro leu");
    // sem certeza, o cérebro nem é chamado: ele cadastraria as duas como de todo mês
    leu = 0; acoes = [acao("conta_fixa", "IPTU", 900), acao("conta_fixa", "Seguro do carro", 2400)];
    for (const frase of UMA_POR_VEZ) assert.deepEqual((await manda(frase)).contas, {}, frase);
    assert.equal(leu, 0);
    // a resposta curta: mesmo que ele fosse ler como outro gasto, ou como conta de todo mês
    for (const tipo of ["gasto", "conta_fixa"]) { acoes = [acao(tipo, "IPVA", 1200)]; await confereCurtas(); }
    // ele leu a conta em aberto como gasto que ainda vai acontecer, ou como boleto a pagar: não conta duas vezes
    for (const dele of [{ ...acao("gasto", "IPVA", 1200), data: "2027-01-31" }, { ...acao("gasto_previsto", "IPVA", 1200), data: "2027-01-31" }, { ...acao("gasto", "Pagamento do IPVA", 1200), data: "2027-01-31" }, { ...acao("conta_avulsa", "IPVA", 1200), data: "2027-01-31", vencimento: "2027-01-31" }]) {
      acoes = [dele, acao("gasto", "Mercado", 45)];
      const r = await manda(`${B}, ainda não paguei\nmercado 45`);
      assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: "aberta" }, 1245, 45], `${JSON.stringify(dele)}\n${r.reply}`);
    }
    // outra conta de todo mês, com o mesmo valor, continua sendo dela
    acoes = [acao("conta_fixa", "Aluguel", 1200), acao("conta_fixa", "IPVA", 1200)];
    assert.deepEqual((await manda(`aluguel 1.200 todo mês dia 5\n${B}`)).contas, { IPVA: "aberta", Aluguel: "TODO MÊS" });
  } finally { delete process.env.ANTHROPIC_API_KEY; globalThis.fetch = semRede; }
});

test("duas contas do mesmo tipo, cada uma de uma coisa: pagar o seguro de vida não paga o do carro, nem o IPTU do apartamento o da casa", async () => {
  const CARRO = "seguro do carro 2400 todo ano em janeiro", CASA = "IPTU da casa 900 todo ano em janeiro", AP = "IPTU do apartamento 800 todo ano em janeiro";
  for (const hoje of ["2026-12-30", "2027-01-10"]) for (const [antes, frase, contas, valor] of [
    [[CARRO], "paguei 2000 do seguro de vida", { "Seguro do carro": "aberta" }, 2000], [[CARRO], "paguei o seguro de vida, 2000", { "Seguro do carro": "aberta" }, 2000], [[CARRO], "gastei 2000 no seguro de vida", { "Seguro do carro": "aberta" }, 2000],
    [[CASA], "paguei 800 do IPTU do apartamento", { "IPTU da casa": "aberta" }, 800],
    // com as duas cadastradas, marca a que ela disse, e o dinheiro não sai duas vezes do livre
    [[CASA, AP], "paguei 800 do IPTU do apartamento", { "IPTU da casa": "aberta", "IPTU do apartamento": "paga 800" }, null],
  ] as [string[], string, Record<string, string>, number | null][]) {
    if (hoje === "2027-01-10" && antes.length === 1 && antes[0] === CASA) continue; // no próprio mês, quem marca é a lista de contas do mês: caso anotado em docs/pendencias.md
    const r = await manda(frase, hoje, antes), onde = `${frase}, ${hoje}: ${r.reply}`;
    assert.deepEqual(r.contas, contas, onde);
    // ou anota à parte, ou pergunta se é a dela antes de mexer em qualquer coisa
    if (valor != null) assert.deepEqual([r.livre, r.saldo], /ou é outra\? Ainda não mudei nada/.test(r.reply) ? [0, 0] : [valor, valor], onde); else assert.equal(r.d.bills.length, 0, onde);
  }
  // no cadastro também: o que ela já pagou de outra coisa continua anotado, e a conta nova entra em aberto
  for (const [antes, frase, nome, outra] of [["paguei 1200 do seguro de vida", "seguro do carro 1200 todo ano em janeiro", "Seguro do carro", 1200], ["paguei 900 do IPTU do apartamento", CASA, "IPTU da casa", 900]] as [string, string, string, number][]) {
    const r = await manda(frase, "2027-01-10", [antes]);
    assert.deepEqual([r.contas, r.livre, r.saldo, r.d.bills.map((b) => b.valor)], [{ [nome]: "aberta" }, outra, 0, [outra]], `${antes} e ${frase}: ${r.reply}`);
  }
  // o mesmo nome, com menos ou mais palavras, continua sendo a mesma conta
  for (const frase of ["paguei 2400 do seguro do carro", "paguei o seguro do carro"]) assert.deepEqual((await manda(frase, "2027-01-10", [CARRO])).contas, { "Seguro do carro": "paga 2400" }, frase);
});

test("compra do dia com a palavra anual, ao lado de outro gasto, continua anotada: não é conta de todo ano a separar", async () => {
  // o que foi gasto em cada mensagem, somado à mão
  for (const [frase, gastos] of [
    ["comprei o plano anual da academia por 900 e um tênis de 300", [900, 300]], ["gastei 900 no plano anual da academia e 45 no mercado", [900, 45]], ["mercado 45, uber 25, assinatura anual do canva 290", [45, 25, 290]],
    ["paguei a luz 90 e o seguro anual do celular 200", [90, 200]], ["assinei o plano anual do Duolingo 290 e gastei 45 no mercado", [290, 45]], ["assinatura anual do canva 290, mercado 45", [290, 45]],
    ["mercado 45\nassinatura anual do canva 290, uber 25", [45, 290, 25]], ["gastei 290 na assinatura anual do canva", [290]], ["paguei 400 na revisão anual do carro e 60 de gasolina", [400, 60]], ["fiz o check-up anual, 350, e farmácia 80", [350, 80]],
  ] as [string, number[]][]) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.d.bills.map((b) => b.valor).sort((a, b) => a - b), r.livre], [{}, [...gastos].sort((a, b) => a - b), gastos.reduce((s, v) => s + v, 0)], `${frase}\n${r.reply}`);
  }
  assert.doesNotMatch((await manda("pago 45 de netflix e 20 de spotify, quanto dá por ano?")).reply, /mais de uma conta/);
});
