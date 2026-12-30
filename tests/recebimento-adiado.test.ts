// "Todos os recebimentos que eu tenho pendente eu só vou receber em janeiro, até o dia 10": o app só mostrava a lista, ou criava os
// três de novo em janeiro e deixava os de dezembro (contava duas vezes), ou prometia e nada mudava. Pessoa inventada, com o cérebro
// de mentira e sem ele. As contas estão feitas à mão.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "adiado-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const nada = { acoes: [] as unknown[], fontes: [], sobre: [], comando: "", separa: { dividiu: false, grupos: [], ganhos: [] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Saida = Partial<typeof nada> | null;
const cabeca = { "content-type": "application/json", "x-should-retry": "false" };
/** o cérebro de mentira devolve `saida`; sem ela, está fora do ar e quem lê é o app */
const cerebro = (saida: Saida) => {
  globalThis.fetch = (async () => saida
    ? new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...saida }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: cabeca })
    : new Response("{}", { status: 400, headers: cabeca })) as typeof fetch;
};
cerebro(null);
const leu = (tipo: string, descricao: string, valor: number | null, mais = {}): Saida => ({ acoes: [{ tipo, valor, descricao, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null, categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...mais }] });
const conta = (id: number, nome: string, valor: number, dia: number) => ({ id, conta: nome, valor, inicio: "2026-09-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const ganho = (id: number, month: string, descricao: string, valor: number, dia: number, status = "Recebido") => ({ id, month, descricao, tipo: descricao === "Salário" ? "Fixo" : "Outro", valorSistema: null, ganhoManual: valor, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia });

interface Fala { diz: (t: string, s?: Saida) => Promise<string>; ler: () => Promise<any>; livre: (mes?: string) => Promise<number>; pagas: () => Promise<string[]> }
let n = 0;
async function pessoa(hoje: string, ini: (d: any) => void, fn: (f: Fala) => Promise<void>): Promise<void> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const { mesCalculado } = await import("../src/lib/perguntas");
  const id = (await criarUsuario(`Pessoa ${++n}`, `adiado${n}`, `senha-adiado-${n}-123`)).usuario!.id, mes = hoje.slice(0, 7);
  await comUsuario(id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-09-01T12:00:00Z"; d.settings.comecoEm = "2026-09-01T12:00:00Z"; d.settings.metaGuardar = 0; d.settings.semDicas = true;
      d.months = ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"].filter((k) => k <= mes).map((key) => ({ key, guardado: null }));
      d.incomes = []; d.recurring = [];
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      ini(d);
    });
    await fn({
      // (se a leitura imitada estiver com o formato errado, o app assume calado: o aviso dele derruba o teste)
      diz: async (t, s = null) => { cerebro(s); const avisa = console.error, erros: string[] = []; if (s) console.error = (...x: unknown[]) => { erros.push(x.map(String).join(" ").slice(0, 200)); }; try { const r = await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() }); assert.deepEqual(erros, [], t); return String(r.reply).replace(/\u00a0/g, " ").replace(/\*/g, ""); } finally { console.error = avisa; cerebro(null); } },
      ler: readDoc,
      livre: async (k = mes) => livreDoMes(mesCalculado((await getComputed(hoje)).c, (await getComputed(hoje)).ds, k, hoje)!).livre,
      pagas: async () => { const d: any = await readDoc(); return d.recurringPaid.filter((p: any) => p.pago && p.month === mes).map((p: any) => d.recurring.find((r: any) => r.id === p.recurringId).conta).sort(); },
    });
  });
}


/**
 * 29/12. Dezembro: salário 2.800 já caiu, faltam 800 + 500 + 300 = 1.600; contas 1.300 + 100 = 1.400. Livre 4.400 - 1.400 = 3.000,
 * e sem os 1.600 fica 1.400. Janeiro: 2.800 - 1.400 = 1.400, e com os 1.600 fica 3.000.
 */
const base = (d: any) => {
  d.incomes = [ganho(1, "2026-12", "Salário", 2800, 5), ganho(2, "2026-12", "Comissão", 800, 20, "Pendente"), ganho(3, "2026-12", "Freela do Bruno", 500, 28, "Pendente"), ganho(4, "2026-12", "Aula particular", 300, 30, "Pendente")];
  d.recurring = [conta(10, "Aluguel", 1300, 30), conta(11, "Internet", 100, 15)];
  d.recurringPaid = [{ recurringId: 11, month: "2026-12", pago: true }];
};
const com = (mais: (d: any) => void) => (d: any) => { base(d); mais(d); };
const HOJE = "2026-12-29";
/** o que está em cada mês, sem a linha automática: "Comissão 800 dia 10 Pendente" */
const doMes = async (f: Fala, mes: string): Promise<string[]> => (await f.ler()).incomes.filter((i: any) => i.month === mes && !i.auto).map((i: any) => `${i.descricao} ${i.ganhoManual} dia ${i.dia ?? "?"} ${i.status}`).sort();
const DEZ = ["Aula particular 300 dia 30 Pendente", "Comissão 800 dia 20 Pendente", "Freela do Bruno 500 dia 28 Pendente", "Salário 2800 dia 5 Recebido"];
const SO_SALARIO = ["Salário 2800 dia 5 Recebido"];
const JAN = ["Aula particular 300 dia 10 Pendente", "Comissão 800 dia 10 Pendente", "Freela do Bruno 500 dia 10 Pendente", "Salário 2800 dia 5 Pendente"];
const nadaMudou = async (f: Fala, porque: string) => {
  assert.deepEqual(await doMes(f, "2026-12"), DEZ, porque);
  assert.deepEqual((await doMes(f, "2027-01")).filter((x) => x !== "Salário 2800 dia 5 Pendente"), [], porque);
  assert.equal(await f.livre(), 3000, porque);
};
const DELE = "todos os recebimentos que eu tenho pendente eu só vou receber em janeiro. coloca que eu vou receber até o dia 10 de janeiro";
const CANONICA = "o que falta receber passa para 10 de janeiro";
const fixo = (descricao: string, valor: number | null, m = {}) => (leu("ganho_fixo", descricao, valor, { dia: 10, parcelas: 1, data: "2027-01-01", ...m }) as any).acoes[0];
const corrige = (descricao: string, valor: number | null, m = {}) => (leu("corrigir", descricao, valor, { alvo: "ganho", data: "2027-01-10", ...m }) as any).acoes[0];

test("tudo que falta receber passa para o dia 10 de janeiro, dito de todo jeito", async () => {
  for (const t of [DELE, "Todos os recebimentos que eu tenho pendente, eu só vou receber em janeiro. Coloque que eu vou receber até o dia 10 de janeiro.", "tudo que tenho pra receber só cai em janeiro até dia 10", "tudo que eu tenho pra receber só cai em janeiro, até dia 10", "meus recebimentos pendentes ficaram pro dia 10", "todo dinheiro que falta entrar só vem dia dez de janeiro", "tudo que falta receber passa pro dia 10/01", CANONICA])
    await pessoa(HOJE, base, async (f) => {
      const r = await f.diz(t);
      assert.deepEqual(await doMes(f, "2026-12"), SO_SALARIO, `${t}: ${r}`);
      assert.deepEqual(await doMes(f, "2027-01"), JAN, t);
      assert.equal(await f.livre(), 1400, t); assert.equal(await f.livre("2027-01"), 3000, t);
    });
});
test("a resposta diz o que mudou, para quando, o total e como ficaram os dois meses; e o desfazer volta tudo de uma vez", async () => {
  await pessoa(HOJE, base, async (f) => {
    assert.equal(await f.diz(DELE), `Passei para 10 de janeiro o que faltava receber:
• Comissão: R$ 800,00
• Freela do Bruno: R$ 500,00
• Aula particular: R$ 300,00
Total: R$ 1.600,00.

Livre em dezembro: R$ 1.400,00 (era R$ 3.000,00).
Previsto para janeiro: R$ 3.000,00 (era R$ 1.400,00).

Errou? Mande desfazer.`);
    await f.diz("desfazer");
    await nadaMudou(f, "desfazer");
    assert.equal(await f.livre("2027-01"), 1400);
  });
});
test("sem o dia: vai para janeiro sem dia, e o dia sozinho completa", async () => {
  for (const t of ["o que falta receber só vem mês que vem", "tudo que falta entrar ficou pra janeiro"]) await pessoa(HOJE, base, async (f) => {
    const r = await f.diz(t);
    assert.match(r, /^Passei para janeiro o que faltava receber:/, t);
    assert.match(r, /Ficou sem dia\. Se souber, mande só o dia: dia 10\./, t);
    assert.deepEqual(await doMes(f, "2027-01"), JAN.map((x) => (x.startsWith("Salário") ? x : x.replace("dia 10", "dia ?"))), t);
    await f.diz("dia 10");
    assert.deepEqual(await doMes(f, "2027-01"), JAN, t); assert.equal(await f.livre(), 1400, t);
  });
  // o dia já dito, e agora outro: os mesmos mudam de dia, sem criar nada
  await pessoa(HOJE, base, async (f) => { await f.diz(DELE); await f.diz("o que falta receber passa para 15 de janeiro"); assert.deepEqual(await doMes(f, "2027-01"), JAN.map((x) => (x.startsWith("Salário") ? x : x.replace("dia 10", "dia 15")))); });
  await pessoa(HOJE, base, async (f) => { await f.diz(DELE); assert.match(await f.diz(DELE), /já está para 10 de janeiro/); assert.deepEqual(await doMes(f, "2027-01"), JAN); });
});
test("pelo nome, leva só aquele (ou aqueles)", async () => {
  // 3.000 - 800 = 2.200; 3.000 - 800 - 500 = 1.700
  for (const [t, livre, vao] of [["a comissão só vai cair dia 10 de janeiro", 2200, ["Comissão"]], ["a comissão só cai dia 10 de janeiro", 2200, ["Comissão"]], ["a comissão ficou para 10 de janeiro", 2200, ["Comissão"]], ["o freela só cai dia 10 de janeiro", 2500, ["Freela do Bruno"]], ["a comissão e o freela passam para 10 de janeiro", 1700, ["Comissão", "Freela do Bruno"]]] as [string, number, string[]][])
    // (dois de uma vez, só quem escolhe é o cérebro)
    await pessoa(HOJE, base, async (f) => {
      const r = vao.length > 1 ? await f.diz("a comissão e o freela só vêm dia 10 de janeiro", { comando: t }) : await f.diz(t);
      assert.deepEqual(await doMes(f, "2027-01"), JAN.filter((x) => x.startsWith("Salário") || vao.some((v) => x.startsWith(v))), `${t}: ${r}`);
      assert.deepEqual(await doMes(f, "2026-12"), DEZ.filter((x) => !vao.some((v) => x.startsWith(v))), t);
      assert.equal(await f.livre(), livre, t);
    });
  // no mesmo mês, só o dia muda
  await pessoa(HOJE, base, async (f) => { await f.diz("a comissão só cai dia 31"); assert.deepEqual(await doMes(f, "2026-12"), DEZ.map((x) => x.replace("800 dia 20", "800 dia 31"))); assert.equal(await f.livre(), 3000); });
});

// ── nunca duas vezes ──
test("com outra comissão em janeiro, as duas ficam, dá para saber qual é qual, e o recebi marca a certa", async () => {
  const duas = com((d) => { d.months.push({ key: "2027-01", guardado: null }); d.incomes.push(ganho(5, "2027-01", "Salário", 2800, 5, "Pendente"), ganho(6, "2027-01", "Comissão", 900, 20, "Pendente")); });
  const jan = async (f: Fala) => (await doMes(f, "2027-01")).filter((x) => x.startsWith("Comissão"));
  await pessoa(HOJE, duas, async (f) => {
    const r = await f.diz(DELE);
    assert.deepEqual(await jan(f), ["Comissão 900 dia 20 Pendente", "Comissão de dezembro 800 dia 10 Pendente"], r);
    assert.match(r, /Comissão de dezembro: R\$ 800,00/);
    // janeiro: 2.800 + 900 - 1.400 = 2.300, mais os 1.600 = 3.900
    assert.equal(await f.livre("2027-01"), 3900);
  });
  const DA_DEZ = ["Comissão 900 dia 20 Pendente", "Comissão de dezembro 800 dia 10 Recebido"], DE_JAN = ["Comissão 900 dia 20 Recebido", "Comissão de dezembro 800 dia 10 Pendente"];
  const adiadas = (d: any) => { duas(d); d.incomes = d.incomes.map((i: any) => (i.id === 2 ? { ...i, month: "2027-01", dia: 10, descricao: "Comissão de dezembro", movidoDe: "2026-12" } : i)); };
  for (const [hoje, t, fica] of [["2027-01-10", "recebi a comissão", DA_DEZ], ["2027-01-10", "recebi 800 de comissão", DA_DEZ], ["2027-01-20", "recebi 900 de comissão", DE_JAN], ["2027-01-10", "recebi a comissão de dezembro", DA_DEZ], ["2027-01-20", "recebi a comissão de janeiro", DE_JAN], ["2027-01-20", "recebi a comissão", DE_JAN]] as [string, string, string[]][])
    await pessoa(hoje, adiadas, async (f) => { const r = await f.diz(t); assert.deepEqual(await jan(f), fica, `${hoje} ${t}: ${r}`); });
  // em dezembro caiu uma e a outra ficou para janeiro: "a de dezembro" é a que falta
  await pessoa("2027-01-10", (d) => { adiadas(d); d.incomes.push(ganho(7, "2026-12", "Comissão", 400, 8)); }, async (f) => { const r = await f.diz("recebi a comissão de dezembro"); assert.deepEqual(await jan(f), DA_DEZ, r); });
});
test("o que foi para janeiro e caiu ainda em dezembro volta, sem contar duas vezes", async () => {
  await pessoa(HOJE, base, async (f) => {
    await f.diz(DELE);
    const r = await f.diz("recebi 800 de comissão");
    assert.deepEqual((await doMes(f, "2026-12")).filter((x) => x.startsWith("Comissão")).map((x) => x.replace(/ dia \S+/, "")), ["Comissão 800 Recebido"], r);
    assert.deepEqual((await doMes(f, "2027-01")).filter((x) => x.startsWith("Comissão")), []);
    // 1.400 + 800
    assert.equal(await f.livre(), 2200);
  });
});
test("o recebido, o de todo mês e os outros meses ficam como estão; e o atrasado de novembro vai junto", async () => {
  await pessoa(HOJE, com((d) => { d.incomes.push(ganho(8, "2026-11", "Salário", 2800, 5), ganho(9, "2026-11", "Freela da Ana", 200, 12, "Pendente")); d.incomes.push({ ...ganho(20, "2026-12", "Saldo do mês anterior", 0, 0, "Pendente"), tipo: "Saldo anterior", ganhoManual: null, auto: true, dia: null }); }), async (f) => {
    assert.equal(await f.livre(), 3200, "3.000 e os 200 de novembro");
    const r = await f.diz(DELE);
    assert.deepEqual(await doMes(f, "2026-11"), ["Salário 2800 dia 5 Recebido"], r);
    assert.deepEqual(await doMes(f, "2027-01"), [...JAN, "Freela da Ana 200 dia 10 Pendente"].sort());
    assert.match(r, /Total: R\$ 1\.800,00\./);
    assert.equal(await f.livre(), 1400); assert.equal(await f.livre("2027-01"), 3200);
    await f.diz("desfazer");
    assert.equal(await f.livre(), 3200); assert.deepEqual(await doMes(f, "2026-11"), ["Freela da Ana 200 dia 12 Pendente", "Salário 2800 dia 5 Recebido"]);
  });
  // recebeu 300 dos 800: a parte que caiu fica em dezembro, e só os 500 vão
  await pessoa(HOJE, com((d) => { Object.assign(d.incomes[1], { status: "Parcial", valorRecebido: 300 }); }), async (f) => {
    const r = await f.diz("a comissão só vai cair dia 10 de janeiro");
    assert.match(r, /R\$ 500,00/, r);
    assert.equal(await f.livre(), 2500); assert.equal(await f.livre("2027-01"), 1900, "1.400 + 500");
    assert.ok((await doMes(f, "2027-01")).some((x) => /^Comissão.* 500 dia 10 Pendente$/.test(x)), r);
  });
  // o salário de dezembro também não caiu: vai como "de dezembro", e o de janeiro continua no dia 5
  await pessoa(HOJE, com((d) => { d.incomes[0].status = "Pendente"; }), async (f) => {
    const r = await f.diz(DELE);
    assert.deepEqual((await doMes(f, "2027-01")).filter((x) => x.startsWith("Salário")), ["Salário 2800 dia 5 Pendente", "Salário de dezembro 2800 dia 10 Pendente"], r);
    // 4.400 - 4.400 - 1.400 = -1.400
    assert.equal(await f.livre(), -1400);
    assert.match(r, /faltam R\$ 1\.400,00 para pagar tudo em dezembro/);
    assert.doesNotMatch(r, /vermelho|Livre em dezembro: -/);
  });
});
test("a comissão que varia deixa de ser esperada em dezembro, sem inventar valor", async () => {
  const { quedasDoMes } = await import("../src/lib/fontes");
  const varia = (previsto?: object) => com((d) => { d.incomes = d.incomes.filter((i: any) => i.id !== 2); d.fontes = [{ id: "f1", nome: "Comissão", dias: [30], de: 500, ate: 900, em: "2026-10-01T12:00:00Z", ...(previsto ? { previsto } : {}) }]; });
  const espera = async (f: Fala, mes: string) => { const d = await f.ler(); return quedasDoMes(d.fontes, d, mes, HOJE).map((q: any) => `${q.fonte.nome} ${q.data.slice(8)} ${q.previsto ? q.valor : "?"}`); };
  for (const t of [DELE, "a comissão só vai cair dia 10 de janeiro"]) await pessoa(HOJE, varia(), async (f) => {
    assert.deepEqual(await espera(f, "2026-12"), ["Comissão 30 ?"]);
    const r = await f.diz(t);
    assert.deepEqual(await espera(f, "2026-12"), [], r);
    assert.deepEqual(await espera(f, "2027-01"), ["Comissão 30 ?"]);
    assert.match(r, /comissão/i); assert.doesNotMatch(r, /R\$ (?:500|900|700),00.*[Cc]omissão|[Cc]omissão[^\n]*R\$ (?:700|900)/, r);
    await f.diz("desfazer");
    assert.deepEqual(await espera(f, "2026-12"), ["Comissão 30 ?"]);
  });
  // com o palpite dela (uns 700 em dezembro), o palpite muda de data com o mesmo valor
  await pessoa(HOJE, varia({ mes: "2026-12", valor: 700, dia: 30 }), async (f) => { await f.diz(DELE); assert.deepEqual([await espera(f, "2026-12"), await espera(f, "2027-01")], [[], ["Comissão 10 700"]]); });
  await pessoa(HOJE, varia({ mes: "2026-12", valor: 700, dia: 30 }), async (f) => assert.match(await f.diz("a comissão só vai cair dia 10 de janeiro"), /^Comissão eu não espero mais em dezembro, e sim para 10 de janeiro: uns R\$ 700,00, que só contam quando cair\./));
});

// ── quem lê é o cérebro ──
test("com o cérebro: a frase da lista leva os três para janeiro, e o que contaria duas vezes também, sem deixar nada em dezembro", async () => {
  const tres = (f: typeof fixo, comValor: boolean, m = {}) => [f("Comissão", comValor ? 800 : null, m), f("Freela do Bruno", comValor ? 500 : null, m), f("Aula particular", comValor ? 300 : null, m)];
  for (const [nome, s] of [["a frase da lista", { comando: CANONICA }], ["a frase e uma fala", { comando: CANONICA, resposta: "Tudo bem, janeiro começa melhor." }], ["ganho_fixo", { acoes: tres(fixo, true) }], ["ganho_fixo e a frase", { acoes: tres(fixo, true), comando: CANONICA }], ["ganho_fixo sem valor", { acoes: tres(fixo, false) }], ["corrigir", { acoes: tres(corrige, true) }]] as [string, Saida][])
    await pessoa(HOJE, base, async (f) => {
      const r = await f.diz(DELE, s);
      assert.deepEqual([await doMes(f, "2026-12"), await doMes(f, "2027-01")], [SO_SALARIO, JAN], `${nome}: ${r}`);
      assert.match(r, /Total: R\$ 1\.600,00/, nome); assert.equal((r.match(/Passei para 10 de janeiro/g) ?? []).length, 1, nome);
      assert.equal(await f.livre(), 1400, nome);
      await f.diz("desfazer"); await nadaMudou(f, nome);
    });
  // do jeito que só ele entende: vale a frase que ele escolheu, e o que veio repetido nela entra uma vez só
  for (const s of [{ comando: "a comissão passa para 10 de janeiro" }, { comando: "a comissão passa para 10 de janeiro", acoes: [fixo("Comissão", 800)] }] as Saida[]) await pessoa(HOJE, base, async (f) => { const r = await f.diz("pessoal da firma avisou q a comissão ficou pra depois do recesso, lá pelo dia 10", s); assert.deepEqual([(await doMes(f, "2026-12")).length, (await doMes(f, "2027-01")).filter((x) => x.startsWith("Comissão"))], [3, ["Comissão 800 dia 10 Pendente"]], r); });
  // e sem fala de adiar, é um ganho novo
  await pessoa(HOJE, base, async (f) => { await f.diz("em janeiro vou receber mais 800 de comissão dia 10", { acoes: [fixo("Comissão", 800)] }); assert.deepEqual(await doMes(f, "2026-12"), DEZ); assert.equal((await doMes(f, "2027-01")).filter((x) => x.startsWith("Comissão")).length, 1); });
  // o gasto dito junto entra também
  await pessoa(HOJE, base, async (f) => { await f.diz("gastei 20 no uber e a comissão só cai dia 10 de janeiro", { ...leu("gasto", "Uber", 20, { data: "2026-12-29" }), comando: "a comissão passa para 10 de janeiro" }); assert.deepEqual((await f.ler()).bills.map((b: any) => [b.conta, b.valor]), [["Uber", 20]]); assert.equal((await doMes(f, "2027-01")).filter((x) => x.startsWith("Comissão")).length, 1); });
});

test("o cérebro só conversou, e a frase dela não pode ser outra coisa: muda de verdade, e a resposta é a do app", async () => {
  for (const resposta of ["Certo.", "Certo, conto em janeiro.", "Certo. Então conto com a comissão, o freela e a aula só em janeiro, até o dia 10."]) await pessoa(HOJE, base, async (f) => {
    const r = await f.diz(DELE, { resposta });
    assert.deepEqual([await doMes(f, "2026-12"), await doMes(f, "2027-01")], [SO_SALARIO, JAN], r);
    assert.match(r, /^Passei para 10 de janeiro o que faltava receber:[^]*Total: R\$ 1\.600,00\.[^]*Livre em dezembro: R\$ 1\.400,00 \(era R\$ 3\.000,00\)\.\nPrevisto para janeiro: R\$ 3\.000,00 \(era R\$ 1\.400,00\)\./);
    assert.doesNotMatch(r, /Certo/);
    await f.diz("desfazer"); await nadaMudou(f, resposta); assert.equal(await f.livre("2027-01"), 1400);
  });
  await pessoa(HOJE, base, async (f) => { await f.diz("a comissão só cai dia 10 de janeiro", { resposta: "Certo, conto em janeiro." }); assert.equal(await f.livre(), 2200); });
  // ele perguntou, ou fez outra coisa: vale o que ele decidiu
  for (const s of [{ resposta: "Tudo mesmo, ou a comissão ainda cai em dezembro?" }, { resposta: "Quer que eu mude os três? Me confirma." }] as Saida[]) await pessoa(HOJE, base, async (f) => { assert.equal(await f.diz(DELE, s), (s as any).resposta); await nadaMudou(f, "perguntou"); });
  await pessoa(HOJE, base, async (f) => { await f.diz(DELE, { ...leu("gasto", "Uber", 20, { data: "2026-12-29" }), resposta: "Anotei o uber." }); assert.deepEqual(await doMes(f, "2026-12"), DEZ); });
  // não dá para mudar: diz isso, no lugar do "certo"
  const duas = com((d) => { d.incomes.push(ganho(5, "2026-12", "Comissão", 400, 22, "Pendente")); });
  await pessoa(HOJE, duas, async (f) => { assert.match(await f.diz("a comissão só cai dia 10 de janeiro", { resposta: "Certo." }), /^Qual muda de data\? Ainda não mudei nada\./); assert.equal(await f.livre(), 3400); });
});

// ── o que não mexe ──
test("nada pendente: ele diz isso e não mexe em nada", async () => {
  for (const s of [null, { comando: CANONICA }, { resposta: "Certo, tudo em janeiro." }] as Saida[]) await pessoa(HOJE, com((d) => { for (const i of d.incomes) i.status = "Recebido"; }), async (f) => {
    const r = await f.diz(DELE, s);
    assert.match(r, /Não tem nada para receber em dezembro, então não mudei nada\./, r);
    assert.equal((await doMes(f, "2026-12")).length, 4); assert.equal(await f.livre(), 3000);
  });
});
test("o que é de outra pessoa, de outra coisa ou só uma pergunta não muda nada", async () => {
  for (const t of ["minha mãe só recebe dia 10", "minha mãe só recebe dia 10 de janeiro", "só vou pagar a luz dia 10 de janeiro", "só vou pagar tudo em janeiro", "e se eu só receber em janeiro?", "e se tudo que falta receber só cair em janeiro", "quando eu vou receber a comissão, só em janeiro?", "a comissão cai dia 10 de janeiro?", "recebi a comissão dia 10 de novembro", "o que falta receber em janeiro?", "meu marido só recebe a comissão dele dia 10 de janeiro", "as contas que faltam só vencem dia 10 de janeiro"])
    await pessoa(HOJE, base, async (f) => { const r = await f.diz(t); assert.deepEqual(await doMes(f, "2026-12").then((x) => x.filter((y) => !y.startsWith("Comissão") || !t.startsWith("recebi"))), DEZ.filter((y) => !y.startsWith("Comissão") || !t.startsWith("recebi")), `${t}: ${r}`); assert.deepEqual((await doMes(f, "2027-01")).filter((x) => !x.startsWith("Salário")), [], `${t}: ${r}`); });
  // o Bruno deve 50: é o empréstimo, que tem o lugar dele
  await pessoa(HOJE, com((d) => { d.emprestimos = [{ id: 1, pessoa: "Bruno", valor: 50, data: "2026-12-01", devolvido: 0 }]; }), async (f) => { const r = await f.diz("o Bruno só me paga em janeiro"); await nadaMudou(f, r); assert.doesNotMatch(r, /Quer que eu passe/, r); });
});
test("o costume não é o que falta receber: sem o mês e sem dizer que está para chegar, não mexe", async () => {
  for (const t of ["o dinheiro só entra dia 5", "os ganhos só caem dia 20", "os recebimentos só caem dia 5", "meus ganhos só entram dia 10"]) for (const s of [null, { resposta: "Certo, no dia certo." }] as Saida[]) await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, s); assert.deepEqual(await doMes(f, "2026-12"), DEZ, `${t}: ${r}`); assert.equal(await f.livre(), 3000); });
  for (const t of ["os ganhos só caem dia 20 de janeiro", "o dinheiro que falta entrar só cai dia 20"]) for (const s of [null, { resposta: "Certo." }] as Saida[]) await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, s); assert.equal(await f.livre(), 1400, `${t}: ${r}`); });
});
test("o nome é o de uma conta ou o da agenda: sem o cérebro não mexe no ganho; com ele, pergunta se é o que recebe ou o que paga", async () => {
  const daCasa = com((d) => { d.incomes.push(ganho(9, "2026-12", "Aluguel da casa", 900, 30, "Pendente")); }), ficou = async (f: Fala) => (await doMes(f, "2026-12")).includes("Aluguel da casa 900 dia 30 Pendente");
  for (const s of [null, { resposta: "Certo." }] as Saida[]) {
    await pessoa(HOJE, daCasa, async (f) => { const r = await f.diz("o aluguel só cai dia 10 de janeiro", s); assert.ok(await ficou(f), r); });
    await pessoa(HOJE, daCasa, async (f) => { const r = await f.diz("o aluguel da casa só cai dia 10 de janeiro", s); assert.ok(!(await ficou(f)), r); });
    await pessoa(HOJE, base, async (f) => { await f.diz("me lembra da aula particular dia 30"); const r = await f.diz("a aula particular ficou pro dia 10 de janeiro", s); assert.deepEqual(await doMes(f, "2026-12"), DEZ, r); });
    // o lembrete tem o nome no meio, e ela falou do dinheiro
    await pessoa(HOJE, base, async (f) => { await f.diz("me lembra de cobrar a comissão dia 30"); const r = await f.diz("a comissão só cai dia 10 de janeiro", s); assert.equal(await f.livre(), 2200, r); });
  }
  for (const comando of ["o aluguel passa para 10 de janeiro", "o aluguel da casa passa para 10 de janeiro"]) await pessoa(HOJE, daCasa, async (f) => {
    assert.equal(await f.diz("o aluguel só cai dia 10 de janeiro", { comando }), "É o Aluguel da casa que você recebe (R$ 900,00) ou a conta Aluguel? Ainda não mudei nada.");
    assert.ok(await ficou(f)); await f.diz("Aluguel da casa de 900 passa para 10 de janeiro"); assert.ok(!(await ficou(f)));
  });
  for (const t of ["o aluguel da casa só cai dia 10 de janeiro", "o aluguel que eu recebo só cai dia 10 de janeiro"]) await pessoa(HOJE, daCasa, async (f) => { const r = await f.diz(t, { comando: "o aluguel da casa passa para 10 de janeiro" }); assert.ok(!(await ficou(f)), r); });
});
test("mais uma no mesmo valor é outra: não some calada", async () => {
  const aulas = async (f: Fala) => [...(await doMes(f, "2026-12")), ...(await doMes(f, "2027-01"))].filter((x) => x.startsWith("Aula")), nova = { comando: "a aula particular passa para 10 de janeiro", acoes: [fixo("Aula particular", 300)] };
  for (const t of ["a aula só cai dia 10 de janeiro, e nesse dia recebo mais uma aula de 300", "a aula só cai dia 10 de janeiro, e no mesmo dia entra outra de 300", "a aula só cai dia 10 de janeiro, com mais 300 de outra aula"]) await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, nova); assert.equal((await aulas(f)).length, 2, `${t}: ${r}`); });
  // sem dizer que é outra, é a mesma lida duas vezes; e sem o cérebro, duas coisas na frase não mudam nada
  for (const t of ["a aula só cai dia 10 de janeiro", "mais uma coisa: a aula só cai dia 10 de janeiro"]) await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, nova); assert.deepEqual(await aulas(f), ["Aula particular 300 dia 10 Pendente"], `${t}: ${r}`); });
  await pessoa(HOJE, base, async (f) => { const r = await f.diz("a aula só cai dia 10 de janeiro, e nesse dia recebo mais uma aula de 300"); assert.deepEqual(await doMes(f, "2026-12"), DEZ, r); });
});
test("um fica de fora e o cérebro escolheu tudo: não muda nada, e pede os nomes", async () => {
  const { deixaUmDeFora } = await import("../src/lib/adiado"), tudo = { comando: CANONICA, resposta: "Certo, passei tudo menos a comissão." };
  for (const t of ["tudo que falta receber só vem dia 10 de janeiro, menos a comissão", "tudo fora a comissão só cai dia 10 de janeiro", "com exceção da comissão, tudo só vem dia 10 de janeiro", "tudo só cai dia 10 de janeiro, a não ser a comissão", "tudo que falta receber só vem dia 10 de janeiro, só a comissão que não"]) {
    await pessoa(HOJE, base, async (f) => {
      assert.equal(await f.diz(t, tudo), "Não mudei nada. Quais passam para 10 de janeiro? Manda os nomes: freela do Bruno e aula particular passam para 10 de janeiro.", t);
      await nadaMudou(f, t); await f.diz("freela do Bruno e aula particular passam para 10 de janeiro"); assert.equal(await f.livre(), 2200, t);
    });
    await pessoa(HOJE, base, async (f) => { const r = await f.diz(t); assert.deepEqual(await doMes(f, "2026-12"), DEZ, `${t}: ${r}`); });
  }
  // não tiram ninguém
  for (const t of ["tudo que falta receber só vem mais ou menos dia 10 de janeiro", "pelo menos tudo que falta receber vem até 10 de janeiro", "o que falta receber, e o que faço por fora, só vem dia 10 de janeiro", "tudo que tenho pra receber lá fora só vem dia 10 de janeiro"]) await pessoa(HOJE, base, async (f) => { const r = await f.diz(t, { comando: CANONICA }); assert.equal(await f.livre(), 1400, `${t}: ${r}`); });
  assert.equal(deixaUmDeFora("só sei que não vou receber nada em dezembro, tudo só em janeiro"), false);
});
test("na dúvida, não mexe; com mais de um possível, pergunta qual, e o toque leva só aquele", async () => {
  for (const t of ["o Bruno só me paga dia 10 de janeiro", "acho que a comissão só cai dia 10 de janeiro", "só vou receber dia 10 de janeiro"]) await pessoa(HOJE, base, async (f) => { const r = await f.diz(t); assert.deepEqual(await doMes(f, "2026-12"), DEZ, `${t}: ${r}`); assert.equal(await f.livre(), 3000, t); });
  const duas = com((d) => { d.incomes.push(ganho(5, "2026-12", "Comissão", 400, 22, "Pendente")); });
  for (const s of [null, { comando: "a comissão passa para 10 de janeiro" }] as Saida[]) await pessoa(HOJE, duas, async (f) => {
    const r = await f.diz("a comissão só cai dia 10 de janeiro", s);
    assert.match(r, /^Qual muda de data\? Ainda não mudei nada\.\n• Comissão: R\$ 800,00\n• Comissão: R\$ 400,00/); assert.equal(await f.livre(), 3400);
    await f.diz("Comissão de 400 passa para 10 de janeiro");
    assert.deepEqual((await doMes(f, "2027-01")).filter((x) => x.startsWith("Comissão")), ["Comissão 400 dia 10 Pendente"]); assert.equal(await f.livre(), 3000);
  });
  // "tudo", sem dizer se é o que recebe ou o que paga
  await pessoa(HOJE, base, async (f) => { assert.equal(await f.diz("passa tudo pra janeiro"), "O que você tem a receber ou as contas? Ainda não mudei nada."); await nadaMudou(f, "tudo"); await f.diz("o que falta receber passa para janeiro"); assert.equal(await f.livre(), 1400); });
});
test("a data: o ano dito vale até onze meses à frente, e o que passa disso (ou já passou) é recusado com aviso", async () => {
  await pessoa(HOJE, base, async (f) => { await f.diz("a comissão só vem dia 10 de janeiro de 2027"); assert.equal(await f.livre(), 2200); });
  for (const t of ["a comissão só vem dia 10 de janeiro de 2028", "a comissão passa para 10 de dezembro", "o que falta receber passa para janeiro de 2026"]) await pessoa(HOJE, base, async (f) => { assert.equal(await f.diz(t), "Essa data já passou ou está longe demais. Até novembro de 2027 eu mudo.", t); await nadaMudou(f, t); });
});
test("caiu em dezembro só uma parte do que foi para janeiro: o resto continua em janeiro, no dia 10", async () => {
  await pessoa(HOJE, base, async (f) => {
    await f.diz(DELE); const r = await f.diz("recebi 300 de comissão");
    // dezembro 1.400 + 300; janeiro 3.000 - 300
    assert.deepEqual([await f.livre(), await f.livre("2027-01")], [1700, 2700], r); assert.ok((await doMes(f, "2027-01")).includes("Comissão (restante) 500 dia 10 Pendente"), r);
    await f.diz("desfazer"); assert.deepEqual([await doMes(f, "2026-12"), await doMes(f, "2027-01")], [SO_SALARIO, JAN]);
  });
});
test("casos de borda: nome com parente, \"tá?\" no fim (com o cérebro), dito de novo, um segundo de verdade, e a frase que não acha o ganho", async () => {
  const daMesada = com((d) => { d.incomes[1].descricao = "Mesada do pai"; });
  const daqui = async (f: Fala, nome: string) => (await doMes(f, "2027-01")).filter((x) => x.startsWith(nome));
  await pessoa(HOJE, daMesada, async (f) => { const r = await f.diz("a mesada do pai só cai dia 10 de janeiro"); assert.deepEqual(await daqui(f, "Mesada"), ["Mesada do pai 800 dia 10 Pendente"], r); });
  await pessoa(HOJE, base, async (f) => { await f.diz("a comissão só cai dia 10 de janeiro, tá?", { comando: "a comissão passa para 10 de janeiro" }); assert.equal(await f.livre(), 2200); });
  // a mesma coisa dita de novo, e lida de novo como três ganhos: não cria outros
  await pessoa(HOJE, base, async (f) => { const s = { acoes: [fixo("Comissão", 800), fixo("Freela do Bruno", 500), fixo("Aula particular", 300)] }; await f.diz(DELE, s); await f.diz(DELE, s); assert.deepEqual(await doMes(f, "2027-01"), JAN); });
  // "mais 800" é outro dinheiro
  await pessoa(HOJE, base, async (f) => { await f.diz("coloca mais 800 de comissão pra dia 10 de janeiro", { acoes: [fixo("Comissão", 800)] }); assert.deepEqual(await doMes(f, "2026-12"), DEZ); assert.equal((await daqui(f, "Comissão")).length, 1); });
  // a frase escolhida não acha o ganho: diz, e não muda nada. E a consulta do dentista não é dinheiro
  await pessoa(HOJE, base, async (f) => { assert.match(await f.diz("a faxina só vem dia 10 de janeiro", { comando: "a faxina passa para 10 de janeiro" }), /Não achei esse dinheiro no que falta receber, então não mudei nada\./); await nadaMudou(f, "faxina"); });
  await pessoa(HOJE, base, async (f) => { assert.doesNotMatch(await f.diz("a consulta passa para 10 de janeiro"), /receber/); await nadaMudou(f, "consulta"); });
});
test("dito já em janeiro: o que ficou de dezembro entra no mês, e o salário só muda de dia neste mês", async () => {
  await pessoa("2027-01-02", com((d) => { d.incomes.push(ganho(5, "2027-01", "Salário", 2800, 5, "Pendente"), { ...ganho(20, "2027-01", "Saldo do mês anterior", 0, 0, "Pendente"), tipo: "Saldo anterior", ganhoManual: null, auto: true, dia: null }); }), async (f) => {
    // 2.800 - 1.400 = 1.400, e com os 1.600 fica 3.000
    assert.equal(await f.livre(), 1400);
    const r = await f.diz("tudo que falta receber só cai dia 10");
    assert.deepEqual([await doMes(f, "2026-12"), await doMes(f, "2027-01")], [SO_SALARIO, JAN.map((x) => x.replace("Salário 2800 dia 5", "Salário 2800 dia 10"))], r);
    assert.equal(await f.livre(), 3000); assert.match(r, /Livre em janeiro: R\$ 3\.000,00 \(era R\$ 1\.400,00\)\./, r);
    assert.deepEqual(await doMes(f, "2027-02"), ["Salário 2800 dia 5 Pendente"]);
  });
});
