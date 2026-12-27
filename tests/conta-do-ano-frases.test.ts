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
async function manda(texto: string, hoje = "2027-01-10"): Promise<{ contas: Record<string, string>; livre: number; saldo: number; reply: string; d: Doc }> {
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
    const [l, s] = await conta();
    mock.timers.reset();
    mock.timers.enable({ apis: ["Date"], now: agora });
    const { reply } = await runText(texto, { source: "whatsapp", today: hoje, hora: 12, agora } as never) as { reply: string }, [l2, s2] = await conta(), d = await readDoc();
    const paga = (r: Doc["recurring"][number]) => d.recurringPaid.some((p) => p.recurringId === r.id && p.month === "2027-01" && p.pago);
    const contas = Object.fromEntries(d.recurring.map((r) => [r.conta, !r.anual ? "TODO MÊS" : paga(r) ? `paga ${r.valoresMes?.["2027-01"] ?? r.valor}` : r.valoresMes?.["2027-01"] != null ? `falta ${r.valoresMes["2027-01"]}` : r.inicio.slice(0, 7) === "2027-01" ? "aberta" : `só em ${r.inicio.slice(0, 7)}`]));
    return { contas, livre: Math.round((l - l2) * 100) / 100, saldo: Math.round((s - s2) * 100) / 100, reply: reply.replace(/\u00a0/g, " "), d };
  });
}
const B = "IPVA 1.200 todo ano em janeiro", ABERTA = /A deste ano está em aberto\. Entra só/, PERGUNTA = /A deste ano está em aberto\. Se já pagou, me diga quanto: \*IPVA 1200 todo ano em janeiro, já paguei 600\*\./;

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

test("o pagamento vem antes, ou o valor vem depois: a mesma regra", async () => {
  for (const [frase, conta, livre, saldo] of [
    ["já paguei o IPVA de 1.200, é todo ano em janeiro", "paga 1200", 1200, 1200], ["paguei 1.200 de IPVA, é todo ano em janeiro", "paga 1200", 1200, 1200], ["IPVA todo ano em janeiro, já paguei 1.200", "paga 1200", 1200, 1200],
    ["já paguei 600 do IPVA de 1.200, é todo ano em janeiro", "falta 600", 1200, 600], ["ainda não paguei o IPVA, 1.200 todo ano em janeiro", "aberta", 1200, 0], ["já paguei 600 do IPVA de 1.200 todo ano em janeiro", "falta 600", 1200, 600], ["vou pagar o IPVA de 1.200 todo ano em janeiro", "aberta", 1200, 0],
    ["não sei se já paguei o IPVA, 1.200 todo ano em janeiro", "aberta", 1200, 0], ["IPVA todo ano em janeiro, não sei se já paguei 1.200", "aberta", 1200, 0], ["todo ano em janeiro pago 1.200 de IPVA", "aberta", 1200, 0], ["tenho que pagar o IPVA de 1.200 todo ano em janeiro", "aberta", 1200, 0],
  ] as const) {
    const r = await manda(frase);
    assert.deepEqual([r.contas, r.livre, r.saldo], [{ IPVA: conta }, livre, saldo], `${frase}\n${r.reply}`);
  }
  // o de março passado não paga o de março que vem
  const r = await manda("paguei 200 do spotify anual em março");
  assert.deepEqual([r.contas, r.saldo], [{ Spotify: "só em 2027-03" }, 0]);
  assert.match(r.reply, /Se já pagou, me diga quanto/);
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
    assert.match(dez.reply, /A de janeiro está em aberto\. Se já pagou, me diga quanto/, fim);
    assert.deepEqual([fev.contas, fev.livre, fev.saldo], [{ IPVA: "só em 2028-01" }, 1200, 0], fim);
    assert.match(fev.reply, /A deste ano está em aberto, nas contas de fevereiro\. Se já pagou, me diga quanto/, fim);
  }
  // dita em 30/12 sem o valor, com nada anotado: também pergunta, em vez de não dizer nada
  assert.match((await manda(`${B}, já paguei a de janeiro`, "2026-12-30")).reply, /A de janeiro está em aberto\. Se já pagou, me diga quanto/);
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
    for (const [frase, contas, livre, saldo] of JUNTAS) {
      // ele só sabe dizer "conta de todo mês" e, no pior caso, dá tudo como pago
      acoes = [["IPVA", 1200], ["IPTU", 900]].filter(([x]) => frase.includes(String(x))).flatMap(([x, v]) => [acao("conta_fixa", String(x), Number(v)), acao("pagar_conta", String(x), Number(v))]);
      if (/mercado/.test(frase)) acoes.push(acao("gasto", "Mercado", 45));
      if (/luz/.test(frase)) acoes.push(acao("gasto", "Luz", 90));
      const r = await manda(frase);
      assert.deepEqual([r.contas, r.livre, r.saldo], [contas, livre, saldo], `${frase}\n${r.reply}`);
    }
    assert.ok(leu > 0, "o cérebro leu");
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
