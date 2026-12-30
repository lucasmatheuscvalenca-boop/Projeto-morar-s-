// O salário entra uma vez só: o de janeiro que caiu antes, o repetido, o botão tocado duas vezes e o "Do trabalho". E a tela da
// Agenda mostra as mesmas contas que a conversa, antes de o mês abrir. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { livreDoMes } from "../src/lib/diaADia";
import { computeAll } from "../src/lib/finance";
import { datasetOf } from "../src/lib/repo";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "umavez-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const HOJE = "2026-12-14";
const AGORA = new Date("2026-12-14T15:00:00Z");
// o relógio do app anda com o dia de cada mensagem: o saldo mandado em 14/12 é de 14/12, e não do dia em que o teste roda
const Real = Date;
let relogio: number | null = null;
class Relogio extends Real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(relogio ?? Real.now()); } static now() { return relogio ?? Real.now(); } }
(globalThis as any).Date = Relogio;
const acao = (o: Record<string, unknown>) => ({
  tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, parcelas: null, dia: null, parcela_atual: null, vencimento: null,
  categoria: null, alvo: null, valor_novo: null, descricao_nova: null, dia_semana: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...o,
});
const nada = { acoes: [] as unknown[], fontes: [] as unknown[], sobre: [] as string[], comando: "", separa: { dividiu: false, grupos: [] as unknown[], ganhos: [] as unknown[] }, retorno: { data: "", pergunta: "" }, resposta: "" };
type Volta = Partial<typeof nada> | { status: number };
const semRede = (async () => new Response("{}", { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } })) as typeof fetch;
globalThis.fetch = semRede;
async function com<R>(volta: Volta, fn: () => Promise<R>): Promise<R> {
  globalThis.fetch = (async () => ("status" in volta
    ? new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "falhou" } }), { status: volta.status, headers: { "content-type": "application/json", "x-should-retry": "false" } })
    : new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: JSON.stringify({ ...nada, ...volta }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }), { status: 200, headers: { "content-type": "application/json" } }))) as typeof fetch;
  try { return await fn(); } finally { globalThis.fetch = semRede; }
}
const FORA: Volta = { status: 500 };
/** quem lê entende o ganho; e o mesmo com quem lê fora do ar */
const dosDois = (valor: number | null, descricao: string | null = null): Volta[] => [{ acoes: [acao({ tipo: "recebimento", valor, descricao })] }, FORA];
const limpo = (t: unknown) => String(t).replace(/\u00a0/g, " ");
let n = 0;
type F = { diz: (t: string, hoje?: string, volta?: Volta) => Promise<string>; ler: () => Promise<any> };
/** Salário de 2.800 já caído em dezembro, 30% separados e R$ 1.715 de contas: R$ 245 livres. `dia` é o do salário. */
async function comPessoa<R>(dia: number, fn: (f: F) => Promise<R>, extra?: (d: any) => void): Promise<R> {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const u = (await criarUsuario(`Pessoa ${++n}`, `umavez${n}`, `senha-umavez-${n}-123`)).usuario!;
  return comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z"; d.settings.metaGuardar = 0.3; d.settings.guardarEscolha = "2026-10-01"; d.dicas = { vistas: [], desligadas: true };
      d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 2800, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia }];
      d.recurring = ([["Aluguel", 1300, 1], ["Internet", 100, 15], ["Academia", 90, 18], ["Luz", 180, 20], ["Netflix", 45, 22]] as [string, number, number][]).map(([conta, valor, dd], i) => ({ id: 10 + i, conta, tipo: "Fixa", dia: dd, valor, inicio: "2026-10-01", parcelas: null, fim: null, ordem: i }));
      d.seq = { ...d.seq, income: 50, bill: 50, recurring: 50 };
      extra?.(d);
    });
    let k = 0;
    return fn({ ler: readDoc, diz: (t, hoje = HOJE, volta = FORA) => com(volta, async () => { relogio = Real.parse(`${hoje}T15:00:00Z`) + ++k * 60_000; try { return limpo((await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date() })).reply); } finally { relogio = null; } }) });
  });
}
const livre = (d: any) => livreDoMes(computeAll(datasetOf(d), "2026-12-14").months.find((m) => m.key === "2026-12")!).livre;
const ganhos = (d: any) => d.incomes.filter((i: any) => !i.auto).map((i: any) => [i.month.slice(5), i.descricao, i.status === "Parcial" ? i.valorRecebido : i.ganhoManual, i.status]);
const botoes = (d: any) => d.conversa.at(-1).cartoes?.botoes?.map((b: any) => [b.titulo, b.texto]);
const DEZ = ["12", "Salário", 2800, "Recebido"], JAN = ["01", "Salário", 2800, "Recebido"];
const aReceber = (d: any) => { d.incomes[0].status = "Pendente"; };
const DO_MES = /Esse é o salário de janeiro, que caiu antes\?/;

test("1. o de janeiro que caiu em 30 ou 31 de dezembro: pergunta, e nenhuma resposta conta duas vezes", async () => {
  // quem recebe no dia 1 e no dia 5, dito com e sem o nome, com e sem quem lê
  for (const [dia, hoje] of [[1, "2026-12-31"], [5, "2026-12-30"]] as [number, string][]) for (const [t, volta] of [...dosDois(2800).map((v) => ["recebi 2800", v]), ...dosDois(2800, "Salário").map((v) => ["recebi 2800 de salário", v]), ["recebi o salário", FORA], ["recebi 2.800 do trabalho", FORA]] as [string, Volta][])
    await comPessoa(dia, async ({ diz, ler }) => {
      const r = await diz(t, hoje, volta), onde = `${t}, ${hoje}, dia ${dia}: ${r}`;
      assert.match(r, DO_MES, onde);
      assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245], onde);
      await diz("sim", hoje);
      assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ, JAN], 245], onde);
      // dois dias depois, já em janeiro, o mesmo dinheiro não entra de novo
      assert.match(await diz("recebi 2800", "2027-01-02", volta), /já está como recebido em janeiro/, onde);
      assert.equal(ganhos(await ler()).length, 2, onde);
    });
  // cada resposta, escrita ou no botão
  for (const [r, fica] of [["É", [DEZ, JAN]], ["é o de janeiro", [DEZ, JAN]], ["do trabalho", [DEZ, JAN]], ["salário", [DEZ, JAN]], ["não", [DEZ, ["12", "Recebimento", 2800, "Recebido"]]], ["não, é outro dinheiro", [DEZ, ["12", "Recebimento", 2800, "Recebido"]]], ["da Ana", [DEZ, ["12", "Ana", 2800, "Recebido"]]], ["não, veio da Ana", [DEZ, ["12", "Ana", 2800, "Recebido"]]], ["os dois", [DEZ]], ["2800", [DEZ]]] as [string, unknown[]][])
    await comPessoa(1, async ({ diz, ler }) => {
      await diz("recebi 2800", "2026-12-31");
      const x = await diz(r, "2026-12-31");
      assert.deepEqual([ganhos(await ler()), (await ler()).bills.length], [fica, 0], `${r}: ${x}`);
    });
  await comPessoa(1, async ({ diz, ler }) => {
    await diz("recebi 2800", "2026-12-31");
    for (const [titulo, texto] of botoes(await ler())) { assert.ok(titulo.length <= 20); if (titulo === "É o de janeiro") await diz(texto, "2026-12-31"); }
    assert.deepEqual(ganhos(await ler()), [DEZ, JAN]);
    await diz("desfazer", "2026-12-31");
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ, ["01", "Salário", 2800, "Pendente"]], 245]);
  });
  // sem o valor, o "não" deixa como está; e não é só o salário que cai antes
  await comPessoa(1, async ({ diz, ler }) => { await diz("caiu o salário", "2026-12-31"); assert.equal(await diz("não", "2026-12-31"), "Certo, fica como está."); assert.deepEqual(ganhos(await ler()), [DEZ]); });
  await comPessoa(1, async ({ diz, ler }) => {
    assert.match(await diz("recebi 2800", "2026-12-31"), /Essa é a pensão de janeiro, que caiu antes\?/);
    await diz("é a pensão", "2026-12-31");
    assert.deepEqual(ganhos(await ler()).map((g: any) => g.slice(0, 2)), [["12", "Pensão"], ["01", "Pensão"]]);
  }, (d) => { d.incomes[0].descricao = "Pensão"; });
  // quem chegou em dezembro e só tem o de janeiro cadastrado
  await comPessoa(1, async ({ diz, ler }) => { await diz("recebi 2800", "2026-12-31"); await diz("sim", "2026-12-31"); assert.deepEqual(ganhos(await ler()), [JAN]); }, (d) => { Object.assign(d.incomes[0], { month: "2027-01", status: "Pendente" }); d.months.push({ key: "2027-01", guardado: null }); });
  // o dinheiro que tem dono, ou que não parece o salário, entra na hora
  for (const [t, nome, v] of [["recebi 2800 da Ana", "Ana", 2800], ["recebi 1500 de freela", "freela", 1500], ["recebi 500", "Recebimento", 500]] as [string, string, number][]) await comPessoa(1, async ({ diz, ler }) => { await diz(t, "2026-12-31"); assert.deepEqual(ganhos(await ler()), [DEZ, ["12", nome, v, "Recebido"]]); });
  // e em 1/1, com o de janeiro por cair, é ele, sem perguntar
  for (const dia of [1, 5]) for (const v of dosDois(2800)) await comPessoa(dia, async ({ diz, ler }) => {
    await diz("recebi 2800", "2027-01-01", v);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ, JAN], 245]);
  });
});

test("2. o salário já recebido, dito de novo, pergunta; o botão tocado duas vezes não vira 5.000", async () => {
  for (const v of [...dosDois(2800), ...dosDois(2800, "Salário")]) await comPessoa(5, async ({ diz, ler }) => {
    assert.match(await diz("recebi 2800", "2026-12-06", v), /^\*Salário\* de R\$ 2\.800,00 já está como recebido em dezembro\. Chegaram mais \*R\$ 2\.800,00\*, além desse\? Ainda não anotei\.$/);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245]);
    await diz("não, é o mesmo", "2026-12-06");
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245]);
  });
  await comPessoa(5, async ({ diz, ler }) => { await diz("recebi 2800"); await diz("sim"); assert.deepEqual(ganhos(await ler()), [DEZ, ["12", "Recebimento", 2800, "Recebido"]]); });
  for (const v of dosDois(2500, "Salário")) await comPessoa(20, async ({ diz, ler }) => {
    const antes = ["12", "Salário", 2500, "Parcial"];
    await diz("recebi 2500", "2026-12-20"); await diz("recebi 2.500 de Salário", "2026-12-20");
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[antes], 245]);
    assert.match(await diz("recebi 2.500 de Salário", "2026-12-20", v), /já anotei R\$ 2\.500,00 em dezembro, e faltam R\$ 300,00/);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[antes], 245]);
    assert.match(await diz("recebi 2500", "2026-12-20", v), /já anotei R\$ 2\.500,00/);
    // o que faltava é dinheiro de verdade
    await diz("recebi 300 de salário", "2026-12-21");
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245]);
  }, aReceber);
});

test("3. \"De onde veio?\": \"do trabalho\", \"da empresa\" e \"o primeiro\" são o salário, e não um ganho novo", async () => {
  for (const [t, fica] of [...["Do trabalho", "da empresa", "é do meu trabalho", "o primeiro", "1"].map((x) => [x, [["12", "Salário", 2500, "Parcial"]]]), ["os dois", [["12", "Salário", 2800, "Pendente"]]], ["2", [["12", "Salário", 2800, "Pendente"], ["12", "Recebimento", 2500, "Recebido"]]], ["da Ana", [["12", "Salário", 2800, "Pendente"], ["12", "Ana", 2500, "Recebido"]]]] as [string, unknown[]][])
    for (const v of dosDois(2500)) await comPessoa(20, async ({ diz, ler }) => {
      assert.match(await diz("recebi 2500", "2026-12-20", v), /De onde veio: \*Salário\*/);
      const r = await diz(t, "2026-12-20");
      assert.deepEqual([ganhos(await ler()), (await ler()).bills.length], [fica, 0], `${t}: ${r}`);
      if (/trabalho|empresa|prim|1/.test(t)) assert.equal(livre(await ler()), 245, t);
    }, aReceber);
  // dito de uma vez, no dia dele
  for (const [t, valor] of [["recebi 2800 da empresa", 2800], ["recebi 2.800,00 no itaú", 2800], ["recebi 2500 do trabalho", 2500]] as [string, number][]) await comPessoa(20, async ({ diz, ler }) => {
    await diz(t, "2026-12-20");
    assert.deepEqual([ganhos(await ler()).map((g: any) => g.slice(1, 3)), livre(await ler())], [[["Salário", valor]], 245], t);
  }, aReceber);
});

test("4. quem recebe em duas partes: a segunda é dinheiro de verdade, e entra", async () => {
  const partes = (a: number, b: number) => (d: any) => { d.incomes[0] = { ...d.incomes[0], ganhoManual: a, dia: 5, status: "Pendente" }; d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Salário (dia 20)", ganhoManual: b, dia: 20 }); };
  const soma = (d: any) => ganhos(d).filter((g: any) => g[0] === "12" && g[3] !== "Pendente").reduce((s: number, g: any) => s + g[2], 0);
  // iguais e diferentes, com nome e sem nome
  for (const [a, b] of [[1400, 1400], [1680, 1120]]) for (const de of ["", " de salário"]) for (const claude of [true, false]) await comPessoa(5, async ({ diz, ler }) => {
    const v = (x: number) => (claude ? dosDois(x, de ? "Salário" : null)[0] : FORA);
    await diz(`recebi ${a}${de}`, "2026-12-05", v(a));
    assert.equal(soma(await ler()), a);
    await diz(`recebi ${b}${de}`, "2026-12-20", v(b));
    assert.deepEqual([soma(await ler()), ganhos(await ler()).length, livre(await ler())], [2800, 2, 245], `${a} e ${b}${de}`);
    // de novo no dia seguinte: pergunta, e não conta duas vezes
    assert.match(await diz(`recebi ${b}`, "2026-12-21", v(b)), /já está como recebido em dezembro/);
    assert.equal(soma(await ler()), 2800);
  }, partes(a, b));
  // as duas caíram juntas
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2800", "2026-12-05");
    assert.deepEqual([soma(await ler()), ganhos(await ler()).length, livre(await ler())], [2800, 2, 245]);
  }, partes(1680, 1120));
  // um salário só, cadastrado inteiro, que veio em duas vezes
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 1400 de salário", "2026-12-05"); await diz("recebi 1400 de salário", "2026-12-20");
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245]);
  }, aReceber);
  // só a primeira parte está cadastrada: a segunda não é recusada, pergunta e entra
  await comPessoa(5, async ({ diz, ler }) => {
    assert.match(await diz("recebi 1400 de salário", "2026-12-20"), /Chegaram mais \*R\$ 1\.400,00\*/);
    await diz("sim", "2026-12-20");
    assert.equal(soma(await ler()), 2800);
  }, (d) => { d.incomes[0].ganhoManual = 1400; });
});

test("5. \"desfazer\" depois da pergunta só desiste dela: o gasto de antes fica", async () => {
  for (const [hoje, dia, extra] of [["2026-12-31", 1, undefined], ["2026-12-06", 5, undefined], ["2026-12-20", 20, aReceber]] as [string, number, ((d: any) => void) | undefined][]) await comPessoa(dia, async ({ diz, ler }) => {
    await diz("uber 25", hoje);
    await diz(hoje === "2026-12-20" ? "recebi 2500" : "recebi 2800", hoje);
    assert.match(await diz("desfazer", hoje), /^Eu ainda não tinha anotado esse dinheiro/);
    assert.deepEqual([(await ler()).bills.map((b: any) => b.valor), ganhos(await ler()).length], [[25], 1]);
    // e a resposta de antes não vale mais; outro "desfazer" tira o gasto
    await diz("desfazer", hoje);
    assert.deepEqual((await ler()).bills, []);
  }, extra);
  // o que veio na mesma mensagem foi anotado, e volta
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("gastei 25 no uber e recebi 2800", "2026-12-06", { acoes: [acao({ valor: 25, descricao: "Uber", categoria: "Transporte" }), acao({ tipo: "recebimento", valor: 2800 })] });
    assert.deepEqual([(await ler()).bills.length, ganhos(await ler()).length], [1, 1]);
    await diz("desfazer", "2026-12-06");
    assert.deepEqual((await ler()).bills, []);
  });
});

test("6. a tela da Agenda, em 28/12, já mostra as contas de janeiro que a conversa mostra, sem abrir o mês", async () => {
  const React = await import("react"); (globalThis as any).React = React;
  const Real = Date, desvio = Real.parse("2026-12-28T15:00:00Z") - Real.now();
  class Falso extends Real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(Real.now() + desvio); } static now() { return Real.now() + desvio; } }
  await comPessoa(5, async ({ diz, ler }) => {
    (globalThis as any).Date = Falso;
    try {
      const Agenda = (await import("../src/app/agenda/page")).default;
      const { contasPelaFrente } = await import("../src/lib/agendaDoMes");
      const tela = async (mes?: string) => {
        let props: any = null;
        const anda = (x: any): void => { if (Array.isArray(x)) return x.forEach(anda); if (!x || typeof x !== "object") return; if (x.props?.marcas) props = x.props; anda(x.props?.children); };
        anda(await Agenda({ searchParams: Promise.resolve(mes ? { mes } : {}) }));
        return props;
      };
      const p = await tela("2027-01"), d = await ler();
      const daTela = Object.entries(p.marcas as Record<string, { t: string; rot: string }[]>).flatMap(([dia, l]) => l.filter((x) => x.t === "sai").map((x) => `${dia} ${x.rot}`)).sort();
      const daConversa = contasPelaFrente(computeAll(datasetOf(d), "2026-12-28"), datasetOf(d), "2026-12-28", "2027-01-01").filter((x) => x.data.startsWith("2027-01")).map((x) => `${x.data} ${x.nome}`).sort();
      assert.deepEqual([daTela.length, daTela], [5, daConversa]);
      assert.deepEqual(p.marcas["2027-01-05"].map((x: any) => [x.t, x.rot]), [["entra", "Salário"]]);
      assert.deepEqual(d.months.map((m: any) => m.key), ["2026-10", "2026-11", "2026-12"]);
      assert.match(await diz("o que tenho dia 1?", "2026-12-28", { acoes: [acao({ tipo: "ver_agenda", data: "2027-01-01" })] }), /Aluguel, R\$ 1\.300,00/);
      // marcar o salário de janeiro na tela abre o mês e recebe o dele; o de dezembro fica
      const { ops } = await import("../src/lib/repo"), copia = structuredClone(d);
      ops.receberAdiante(copia, "2027-01", "Salário", "2026-12-28");
      assert.deepEqual([ganhos(copia), livre(copia)], [[DEZ, JAN], 245]);
      assert.deepEqual([ops.receberAdiante(copia, "2026-12", "Salário", "2026-12-28"), ops.receberAdiante(copia, "2030-01", "Salário", "2026-12-28")], [[], []]);
      // e o mês de agora não muda
      assert.equal(Object.keys((await tela()).marcas).some((x) => x.startsWith("2027")), false);
    } finally { (globalThis as any).Date = Real; }
  });
});

const duasPartes = (status: string) => (d: any) => { d.incomes[0] = { ...d.incomes[0], ganhoManual: 1680, dia: 5, status }; d.incomes.push({ ...d.incomes[0], id: 2, ganhoManual: 1120, dia: 20 }); };
const caidos = (d: any) => ganhos(d).filter((g: any) => g[3] !== "Pendente").map((g: any) => g.slice(0, 3));
const OUTRO = ["12", "Recebimento", 2800, "Recebido"];

test("7. duas partes com o mesmo nome: repetir a do dia 5 não fecha a do dia 20, e cada uma fecha a sua", async () => {
  for (const claude of [true, false]) await comPessoa(5, async ({ diz, ler }) => {
    const v = (x: number, nome: string | null = null) => (claude ? dosDois(x, nome)[0] : FORA);
    await diz("recebi 1680", "2026-12-05", v(1680));
    for (const [t, nome] of [["recebi 1680 de salário", "Salário"], ["recebi 1680", null], ["caiu o salário, 1680", "Salário"]] as [string, string | null][]) {
      assert.match(await diz(t, "2026-12-05", v(1680, nome)), /R\$ 1\.680,00 já está como recebido em dezembro\. Chegaram mais/, t);
      assert.deepEqual([caidos(await ler()), livre(await ler())], [[["12", "Salário", 1680]], 245], t);
    }
    await diz("recebi 1120", "2026-12-20", v(1120));
    assert.deepEqual([caidos(await ler()), ganhos(await ler()).length, livre(await ler())], [[["12", "Salário", 1680], ["12", "Salário", 1120]], 2, 245]);
  }, duasPartes("Pendente"));
  // sem o valor, é a parte do dia; e a do dia 20 que veio com outro valor é ela, quando a pessoa diz
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi o salário", "2026-12-20"); assert.deepEqual(caidos(await ler()), [["12", "Salário", 1120]]);
    await diz("recebi o salário", "2026-12-21"); assert.deepEqual([caidos(await ler()).length, livre(await ler())], [2, 245]);
  }, duasPartes("Pendente"));
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 1680", "2026-12-05");
    await diz("recebi 1300", "2026-12-20");
    await diz("salário", "2026-12-20");
    assert.deepEqual(caidos(await ler()), [["12", "Salário", 1680], ["12", "Salário", 1300]]);
  }, duasPartes("Pendente"));
});

test("8. \"Outro dinheiro\" e \"Chegaram mais\" tocados duas vezes entram uma vez só", async () => {
  for (const [hoje, titulo] of [["2026-12-30", "Outro dinheiro"], ["2026-12-14", "Chegaram mais"]]) for (const jeito of ["botao", "escrito"]) await comPessoa(1, async ({ diz, ler }) => {
    await diz("recebi 2800", hoje);
    const texto = botoes(await ler()).find((b: any) => b[0] === titulo)[1];
    await diz(jeito === "botao" ? texto : titulo.toLowerCase(), hoje);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ, OUTRO], 2205], `${titulo}, ${jeito}`);
    for (let i = 0; i < 2; i++) assert.match(await diz(texto, hoje), /^Os \*R\$ 2\.800,00\* de outro dinheiro já estão anotados\./);
    await diz("uber 25", hoje);
    await diz(texto, hoje);
    assert.deepEqual(ganhos(await ler()), [DEZ, OUTRO], `${titulo}, ${jeito}`);
    // dito de novo de verdade, o app pergunta, e aí o "outro dinheiro" vale
    await diz("recebi 2800", hoje); await diz(texto, hoje);
    assert.equal(ganhos(await ler()).length, 3);
  });
});

test("9. \"De onde veio?\" e \"sim\": repete a pergunta com as opções; o assunto novo é atendido, e o app lembra uma vez", async () => {
  const CURTA = "Ainda não anotei os *R$ 2.500,00*. É *Salário* ou *outro dinheiro*?", PEND = ["12", "Salário", 2800, "Pendente"];
  for (const t of ["sim", "não", "isso", "Sim."]) for (const v of [FORA, { resposta: "Certo! Quer anotar alguma coisa?" }] as Volta[]) await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2500", "2026-12-05");
    assert.equal(await diz(t, "2026-12-05", v), CURTA, t);
    assert.deepEqual([ganhos(await ler()), botoes(await ler()).map((b: any) => b[0])], [[PEND], ["Salário", "Outro dinheiro"]]);
    await diz("o primeiro", "2026-12-05");
    assert.deepEqual(ganhos(await ler()), [["12", "Salário", 2500, "Parcial"]]);
  }, aReceber);
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2500", "2026-12-05");
    const r = await diz("uber 25", "2026-12-05");
    assert.ok(r.startsWith("Anotado: *R$ 25,00*") && r.endsWith(CURTA), r);
    assert.equal((await ler()).conversa.at(-1).texto.replace(/\u00a0/g, " "), r);
    assert.doesNotMatch(await diz("padaria 14", "2026-12-05"), /Ainda não anotei/);
    assert.deepEqual([(await ler()).bills.length, ganhos(await ler())], [2, [PEND]]);
  }, aReceber);
  for (const t of ["não sei", "os dois"]) await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2500", "2026-12-05");
    assert.equal(await diz(t, "2026-12-05"), t === "os dois" ? CURTA : "Certo. Ainda não anotei os *R$ 2.500,00*. Quando souber, mande de quem: *recebi 2.500 da Ana*.");
    assert.deepEqual(ganhos(await ler()), [PEND]);
  }, aReceber);
  // a resposta depois do lembrete ainda vale, e "desfazer" é do gasto
  for (const [t, gastos, ficam] of [["outro dinheiro", 1, [PEND, ["12", "Recebimento", 2500, "Recebido"]]], ["desfazer", 0, [PEND]]] as [string, number, unknown[]][]) await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2500", "2026-12-05"); await diz("uber 25", "2026-12-05"); await diz(t, "2026-12-05");
    assert.deepEqual([(await ler()).bills.length, ganhos(await ler())], [gastos, ficam], t);
  }, aReceber);
  // outra pergunta do app no fim: o aviso vem antes dela, e a resposta é dela
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2500", "2026-12-05");
    assert.match(await diz("gastei no açougue", "2026-12-05"), /^Ainda não anotei os \*R\$ 2\.500,00\*\.\n\n[\s\S]*\?/);
    await diz("32", "2026-12-05");
    assert.deepEqual([(await ler()).bills.map((b: any) => b.valor), ganhos(await ler())], [[32], [PEND]]);
  }, aReceber);
  // e quem respondeu não ouve o lembrete
  for (const t of ["salário", "recebi 2.500 de Salário", "da Ana", "recebi 2500 da Ana", "desfazer"]) await comPessoa(5, async ({ diz }) => { await diz("recebi 2500", "2026-12-05"); const r = await diz(t, "2026-12-05"); assert.doesNotMatch(r, /Ainda não anotei/, `${t}: ${r}`); assert.doesNotMatch(await diz("uber 25", "2026-12-05"), /Ainda não anotei/, t); }, aReceber);
});

test("10. \"recebi 2750\", quase o salário, longe do dia dele: pergunta; \"recebi 1500\" entra na hora", async () => {
  // já recebido em dezembro (dia 5, de 14 a 30/12; dia 20, até 6/1) ou ainda por cair (dia 1, em 6/1)
  for (const [dia, hoje, extra] of [[5, "2026-12-14"], [5, "2026-12-27"], [5, "2026-12-30"], [20, "2026-12-27"], [20, "2027-01-02"], [20, "2027-01-06"], [1, "2027-01-06"], [5, "2026-12-14", aReceber]] as [number, string, ((d: any) => void) | undefined][])
    for (const v of dosDois(2750)) await comPessoa(dia, async ({ diz, ler }) => {
      const r = await diz("recebi 2750", hoje, v);
      assert.match(r, /\? Ainda não anotei\.$/, `dia ${dia}, ${hoje}: ${r}`);
      assert.equal(caidos(await ler()).filter((g: any) => g[2] === 2750).length, 0);
    }, extra);
  for (const t of ["recebi 1500", "recebi 500"]) await comPessoa(5, async ({ diz, ler }) => { await diz(t, "2026-12-14"); assert.equal(ganhos(await ler()).length, 2, t); });
});

test("11. de 1 a 6/1, com o salário do dia 20 ou 31 já recebido em dezembro: é o de dezembro ou o de janeiro?", async () => {
  const QUAL = /Esse é o salário de dezembro, que já está marcado, ou o de janeiro, que caiu antes\? Ainda não anotei\.$/, janeiro = (d: any) => ganhos(d).filter((g: any) => g[0] === "01").map((g: any) => g[3]);
  for (const [dia, hoje] of [[20, "2027-01-01"], [31, "2027-01-06"]] as [number, string][]) for (const [t, v] of [["recebi o salário", FORA], ["recebi o salário", dosDois(null, "salário")[0]], ["caiu o salário", FORA], ["recebi 2800 de salário", FORA], ["recebi 2800", FORA]] as [string, Volta][])
    for (const [resposta, fica] of [["é o de dezembro", "Pendente"], ["o de janeiro", "Recebido"], ...(t === "recebi 2800" ? [["caiu antes", "Recebido"], ["já está marcado", "Pendente"]] : [])]) await comPessoa(dia, async ({ diz, ler }) => {
      const r = await diz(t, hoje, v);
      assert.match(r, QUAL, `${t}, ${hoje}, dia ${dia}: ${r}`);
      assert.deepEqual(janeiro(await ler()), ["Pendente"]);
      if (resposta === "o de janeiro") assert.match(await diz("sim", hoje), /É o salário de dezembro, que já está marcado, ou o de janeiro/);
      const x = await diz(resposta, hoje);
      assert.deepEqual([janeiro(await ler()), livre(await ler())], [[fica], 245], `${t}: ${resposta}: ${x}`);
    });
  // no dia dele, ou com o de dezembro ainda por cair, segue sem perguntar isto
  await comPessoa(20, async ({ diz, ler }) => { await diz("recebi o salário", "2027-01-19"); assert.deepEqual(janeiro(await ler()), ["Recebido"]); });
  // (e, se o app acabou de dizer "se era o deste mês, mande de novo", mandar de novo é o de janeiro)
  await comPessoa(20, async ({ diz, ler }) => {
    assert.match(await diz("recebi o salário", "2027-01-02"), /Se era o deste mês, mande de novo/); assert.deepEqual(ganhos(await ler()).map((g: any) => g[3]), ["Recebido", "Pendente"]);
    await diz("recebi o salário", "2027-01-02"); assert.deepEqual([ganhos(await ler()).map((g: any) => g[3]), livre(await ler())], [["Recebido", "Recebido"], 245]);
  }, aReceber);
});

test("12. \"recebi o salário ontem\", dito em 1/1: é o de janeiro, que caiu em 31/12", async () => {
  for (const [t, v] of [["recebi o salário ontem", FORA], ["o salário caiu ontem", FORA], ["recebi 2800 ontem", FORA], ["recebi 2800 de salário ontem", FORA], ["recebi o salário ontem", { acoes: [acao({ tipo: "recebimento", descricao: "salário", data: "2026-12-31" })] }]] as [string, Volta][]) await comPessoa(1, async ({ diz, ler }) => {
    const r = await diz(t, "2027-01-01", v);
    assert.match(r, /^Recebido de \*Salário\*: R\$ 2\.800,00, agora \*recebido\* \(caiu em 31\/12\)/, `${t}: ${r}`);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ, JAN], 245], t);
    await diz("desfazer", "2027-01-01");
    assert.deepEqual(ganhos(await ler()), [DEZ, ["01", "Salário", 2800, "Pendente"]]);
  });
  // o do dia 5, com o de dezembro por marcar, dito em 1/1, é o de dezembro
  await comPessoa(1, async ({ diz, ler }) => { await diz("recebi o salário ontem", "2027-01-01"); assert.deepEqual(ganhos(await ler()).map((g: any) => g[3]), ["Recebido", "Pendente"]); }, aReceber);
});

test("13. na Agenda, tocar no salário do dia 20 marca o do dia 20, e não o primeiro com esse nome", async () => {
  const { ops } = await import("../src/lib/repo");
  await comPessoa(5, async ({ ler }) => {
    const d = await ler(), marcados = (c: any) => c.incomes.filter((i: any) => i.month === "2027-01" && i.status === "Recebido").map((i: any) => [i.dia, i.ganhoManual]);
    for (const [dia, valor] of [[5, 1680], [20, 1120]]) { const c = structuredClone(d); ops.receberAdiante(c, "2027-01", "Salário", "2026-12-28", dia, valor); assert.deepEqual([marcados(c), livre(c)], [[[dia, valor]], 245]); }
    // o que a tela manda diferencia um do outro
    const React = await import("react"); (globalThis as any).React = React;
    const Agenda = (await import("../src/app/agenda/page")).default, campos: Record<string, string>[] = [];
    const { todayISO, addMonths, monthKeyOf } = await import("../src/lib/dates");
    const anda = (x: any, form?: Record<string, string>): void => {
      if (Array.isArray(x)) return x.forEach((y) => anda(y, form));
      if (!x || typeof x !== "object") return;
      if (x.type === "form") { const f = {}; campos.push(f); return anda(x.props.children, f); }
      if (x.type === "input" && form && x.props.type === "hidden") form[x.props.name] = String(x.props.value);
      for (const k of ["children", "linhas"]) if (x.props?.[k]) anda(k === "linhas" ? Object.values(x.props[k]) : x.props[k], form);
    };
    anda(await Agenda({ searchParams: Promise.resolve({ mes: addMonths(monthKeyOf(todayISO()), 1) }) }));
    assert.deepEqual([...new Set(campos.filter((f) => f.nome === "Salário").map((f) => `${f.dia}: ${f.valor}`))].sort(), ["20: 1120", "5: 1680"]);
  }, duasPartes("Recebido"));
});

const SAIR = "2026-12-28", DIA_A_DIA = ["06/12 MERCADO BOA VISTA -80,00", "08/12 UBER TRIP -20,00", "10/12 PADARIA PAO QUENTE -15,00", "11/12 FARMACIA CENTRAL -12,00", "13/12 POSTO MODELO -60,00"];
const extrato = (...entradas: string[]) => [...entradas.map((x) => x.replace(" ", " PIX RECEBIDO EMPRESA EXEMPLO ") + " C"), ...DIA_A_DIA].join("\n");
/** o extrato é lido aqui mesmo, sem esperar quem está fora do ar */
const semChave = async (fn: () => Promise<void>) => { const k = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY; try { await fn(); } finally { process.env.ANTHROPIC_API_KEY = k; } };
/** o botão "Marcar como recebido" da tela do Mês e da Agenda (receiveIncomeAction) */
const tocaNoApp = async (id: number) => { const { mutate } = await import("../src/lib/store"), { ops } = await import("../src/lib/repo"); await mutate((d) => { ops.log(d, "app", "Ganho recebido", ops.updateIncome(d, id, { status: "Recebido", valorRecebido: null })); }); };

test("14. \"recebi 2800\", dia a dia da virada: na conversa e no botão, tocado duas vezes e com Desfazer, o salário conta uma vez", async () => {
  // de 27 a 31/12, com o de dezembro marcado e o de janeiro por cair (dia 1, 5 ou, longe, 20)
  for (const hoje of ["2026-12-27", "2026-12-28", "2026-12-30", "2026-12-31"]) for (const dia of [1, 5, 20]) await comPessoa(dia, async ({ diz, ler }) => {
    const onde = `dia ${dia}, ${hoje}`;
    assert.match(await diz("recebi 2800", hoje), /Ainda não anotei\.$/, onde);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245], onde);
    const [sim] = botoes(await ler()), ele = dia === 20 ? OUTRO : JAN;
    for (let i = 0; i < 2; i++) { await diz(sim[1], hoje); assert.deepEqual(ganhos(await ler()), [DEZ, ele], `${onde}, toque ${i + 1}`); }
    // o segundo toque pode ter deixado uma pergunta no ar: o primeiro "desfazer" é dela
    for (let i = 0; i < 2 && caidos(await ler()).length > 1; i++) await diz("desfazer", hoje);
    assert.deepEqual([caidos(await ler()), livre(await ler())], [[["12", "Salário", 2800]], 245], onde);
  });
  // em 1 e 2/1, o de janeiro é marcado na hora; dito de novo, pergunta; Desfazer tira só ele
  for (const hoje of ["2027-01-01", "2027-01-02"]) for (const dia of [1, 5]) await comPessoa(dia, async ({ diz, ler }) => {
    assert.match(await diz("recebi 2800", hoje), /^Recebido de \*Salário\*: R\$ 2\.800,00/);
    assert.match(await diz("recebi 2800", hoje), /já está como recebido em janeiro\. Chegaram mais/);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ, JAN], 245], `dia ${dia}, ${hoje}`);
    await diz("desfazer", hoje); await diz("desfazer", hoje);
    assert.deepEqual(ganhos(await ler()), [DEZ, ["01", "Salário", 2800, "Pendente"]], `dia ${dia}, ${hoje}`);
  });
});

test("15. pelo botão do app: marcado lá e dito na conversa, ou o contrário, é um salário só; o de mesmo valor de outra pessoa entra", async () => {
  await comPessoa(5, async ({ diz, ler }) => {
    await tocaNoApp(1); await tocaNoApp(1);
    assert.match(await diz("recebi 2800", "2026-12-05"), /já está como recebido em dezembro\. Chegaram mais/);
    await diz("é o mesmo", "2026-12-05");
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245]);
  }, aReceber);
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2800", "2026-12-05"); await tocaNoApp(1);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245]);
    for (const t of ["recebi 2800 da Ana", "recebi 2800 de freela"]) {
      await diz(t, "2026-12-05");
      assert.deepEqual([ganhos(await ler()).length, livre(await ler())], [2, 2205], t);
      await diz("desfazer", "2026-12-05");
      assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245], t);
    }
  }, aReceber);
  // duas partes, cada uma no botão dela
  await comPessoa(5, async ({ diz, ler }) => {
    await tocaNoApp(1); await tocaNoApp(2);
    for (const t of ["recebi 1680", "recebi 1120"]) assert.match(await diz(t, "2026-12-20"), /Ainda não anotei\.$/, t);
    assert.deepEqual([caidos(await ler()), livre(await ler())], [[["12", "Salário", 1680], ["12", "Salário", 1120]], 245]);
  }, duasPartes("Pendente"));
});

test("16. pelo extrato, de quem já usa: em duas partes, com o de janeiro em 31/12 e com o nome da empresa, o salário conta uma vez", () => semChave(async () => {
  const SEM_GASTOS = 245 - 187;
  const caso = (dia: number, hoje: string, texto: string, certo: unknown[], extra?: (d: any) => void, depois?: string) => comPessoa(dia, async ({ diz, ler }) => {
    for (const vez of [1, 2]) { const r = await diz(texto, hoje); assert.deepEqual([caidos(await ler()), livre(await ler())], [certo, SEM_GASTOS], `${texto.split("\n")[0]}, vez ${vez}: ${r}`); }
    if (depois) { assert.match(await diz(depois, hoje), /Ainda não anotei\.$/); assert.deepEqual([caidos(await ler()), livre(await ler())], [certo, SEM_GASTOS]); }
  }, extra);
  const UM = [["12", "Salário", 2800]], DOIS = [["12", "Salário", 1680], ["12", "Salário", 1120]];
  await caso(5, SAIR, extrato("05/12 SALARIO 2.800,00"), UM, aReceber, "recebi 2800");
  // dia 1: dezembro por marcar, e os dois no extrato (dezembro virava 5.600)
  await caso(1, "2026-12-31", extrato("01/12 SALARIO 2.800,00", "31/12 SALARIO 2.800,00"), UM, aReceber, "recebi 2800");
  await caso(5, SAIR, extrato("05/12 SALARIO 1.680,00", "20/12 SALARIO 1.120,00"), DOIS, duasPartes("Pendente"), "recebi 1120");
  await caso(5, SAIR, extrato("05/12 SALARIO 1.680,00", "20/12 SALARIO 1.120,00"), DOIS, (d) => { duasPartes("Pendente")(d); d.incomes[0].status = "Recebido"; });
  // três meses, só com o nome da empresa: não vira um segundo ganho de todo mês
  const tres = ["05/10 LTDA 2.800,00", "05/11 LTDA 2.800,00", "05/12 LTDA 2.800,00"];
  await comPessoa(5, async ({ diz, ler }) => { await diz(extrato(...tres), SAIR); assert.deepEqual(ganhos(await ler()), [DEZ]); });
}));

test("17. pelo extrato, de quem está chegando: a entrada com o nome da empresa é o salário que ela já contou, e a de outra pessoa conta", () => semChave(async () => {
  const novato = (status: string) => (d: any) => { delete d.comecoFeito; d.settings.comecoEm = "2026-12-20T12:00:00Z"; d.months = [{ key: "2026-12", guardado: null }]; d.incomes[0].status = status; };
  for (const [status, valor] of [["Recebido", "2.800,00"], ["Pendente", "2.800,00"], ["Pendente", "2.812,40"]]) await comPessoa(5, async ({ diz, ler }) => {
    await diz(extrato(`05/12 LTDA ${valor}`), SAIR); await diz("só tenho esse", SAIR);
    assert.deepEqual(ganhos(await ler()), [["12", "Salário", valor === "2.800,00" ? 2800 : 2812.4, "Recebido"]], `${status}, ${valor}`);
  }, novato(status));
  // o de janeiro, marcado na conversa, também está no extrato
  await comPessoa(1, async ({ diz, ler }) => {
    await diz("recebi 2800", "2026-12-31"); await diz("sim", "2026-12-31");
    await diz(extrato("31/12 LTDA 2.800,00"), "2026-12-31"); await diz("só tenho esse", "2026-12-31");
    assert.deepEqual(ganhos(await ler()), [DEZ, JAN]);
  }, novato("Recebido"));
  // o mesmo valor, longe do dia do salário, é outro dinheiro: entra
  await comPessoa(5, async ({ diz, ler }) => {
    await diz(extrato("05/12 SALARIO 2.800,00", "12/12 MARIA 2.800,00"), SAIR); await diz("só tenho esse", SAIR);
    assert.deepEqual(caidos(await ler()).map((g: any) => g[2]), [2800, 2800]);
  }, novato("Recebido"));
}));

/** As seis perguntas que "recebi 2800" pode fazer: o dia do salário, a data, e o que já foi dito antes da resposta. */
const P_DEZ = ["12", "Salário", 2800, "Pendente"], P_JAN = ["01", "Salário", 2800, "Pendente"];
const PERGUNTAS: Record<string, { dia: number; hoje: string; antes?: string[]; extra?: (d: any) => void }> = {
  "de onde veio, 6/1": { dia: 1, hoje: "2027-01-06" },
  "de onde veio, 31/12, dezembro sem marcar": { dia: 5, hoje: "2026-12-31", extra: aReceber },
  "chegaram mais, dezembro": { dia: 20, hoje: "2026-12-28" },
  "caiu antes, 28/12": { dia: 5, hoje: "2026-12-28" },
  "chegaram mais, janeiro": { dia: 5, hoje: "2027-01-02", antes: ["recebi 2800"] },
  "qual mês, 2/1": { dia: 20, hoje: "2027-01-02" },
};
/** Pergunta, responde e devolve só o salário de cada mês; qualquer outro ganho aparece no fim. */
const responde = async (qual: string, resposta: string, volta: Volta = FORA) => {
  const q = PERGUNTAS[qual]; let r = "", fim: unknown[] = [], sobra = 0;
  await comPessoa(q.dia, async ({ diz, ler }) => {
    for (const t of q.antes ?? []) await diz(t, q.hoje);
    assert.match(await diz("recebi 2800", q.hoje), /Ainda não anotei\.$/, qual);
    r = await diz(resposta, q.hoje, volta); const d = await ler();
    fim = [...["12", "01"].map((m) => ganhos(d).filter((g: any) => g[0] === m && g[1] === "Salário").map((g: any) => g[3])).map((x) => x.join("+") || "Pendente"), ...ganhos(d).filter((g: any) => g[1] !== "Salário").map((g: any) => `${g[1]} ${g[2]}`)];
    sobra = livre(d);
  }, q.extra);
  return { r, fim, sobra };
};
const R = "Recebido", P = "Pendente", CADA = Object.keys(PERGUNTAS);

test("18. ela responde que é o salário, dizendo o mês: marca o daquele mês, ou fica como está, e nunca vira um ganho chamado Janeiro", async () => {
  //                         6/1     31/12   mais dez  antes   mais jan  qual mês
  const JANEIRO = [[R, R], [P, R], [R, R], [R, R], [R, R], [R, R]], DEZEMBRO = [[R, P], [R, P], [R, P], [R, P], [R, R], [R, P]], DESTE = [[R, R], [R, P], [R, P], [R, P], [R, R], [R, R]];
  for (const [respostas, certo] of [
    [["é o de janeiro", "isso, janeiro", "é o salário de janeiro", "de janeiro mesmo"], JANEIRO],
    [["é o de dezembro", "o de dezembro", "dezembro"], DEZEMBRO],
    [["é o deste mês", "é o salário desse mês"], DESTE],
  ] as [string[], string[][]][]) for (const t of respostas) for (const [i, qual] of CADA.entries()) {
    const { r, fim, sobra } = await responde(qual, t);
    assert.deepEqual([fim, sobra], [certo[i], 245], `${qual}: "${t}" -> ${r}`);
  }
});

test("19. o mesmo com quem lê devolvendo \"Janeiro\" como nome, e \"recebi 2800 de janeiro\" dito sem pergunta", async () => {
  const JANEIRO = [[R, R], [P, R], [R, R], [R, R], [R, R], [R, R]], DEZEMBRO = [[R, P], [R, P], [R, P], [R, P], [R, R], [R, P]];
  for (const [t, nomes, certo] of [
    ["ah, isso aí é referente a janeiro, a firma depositou logo", ["Janeiro", "Salário de janeiro", "de janeiro"], JANEIRO],
    ["ah, isso aí é referente a dezembro que ficou pra trás", ["Dezembro", "Salário de dezembro"], DEZEMBRO],
  ] as [string, string[], string[][]][]) for (const nome of nomes) for (const [i, qual] of CADA.entries()) {
    const { r, fim, sobra } = await responde(qual, t, dosDois(2800, nome)[0]);
    assert.deepEqual([fim, sobra], [certo[i], 245], `${qual}: "${nome}" -> ${r}`);
  }
  for (const v of dosDois(2800, "Janeiro")) await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 2800 de janeiro", "2026-12-28", v);
    assert.deepEqual([caidos(await ler()), livre(await ler())], [[["12", "Salário", 2800]], 245]);
  });
});

test("20. respostas de gente: \"é esse mesmo\", \"caiu adiantado\", \"é o meu salário mesmo\", \"não, foi um bico\"", async () => {
  const [onde6, onde31, mais, antes, maisJan, qualMes] = CADA;
  const SALARIO: [string, string, string[]][] = [
    ["é esse mesmo", onde6, [R, P]], ["é esse mesmo", onde31, [P, P]], ["é esse mesmo", mais, [R, P]], ["é esse mesmo", antes, [R, R]], ["é esse mesmo", maisJan, [R, R]], ["é esse mesmo", qualMes, [R, P]],
    ["sim, é ele", antes, [R, R]], ["sim, é ele", mais, [R, P]], ["é ele", mais, [R, P]], ["é ele", maisJan, [R, R]], ["sim, é ele", onde6, [R, P]],
    ["caiu adiantado", antes, [R, R]], ["caiu adiantado", onde31, [P, R]], ["caiu adiantado", qualMes, [R, R]], ["caiu adiantado", mais, [R, R]], ["caiu adiantado", maisJan, [R, R]], ["adiantaram", antes, [R, R]], ["pagaram antes", qualMes, [R, R]],
    ["é o meu salário mesmo", onde6, [R, R]], ["é o meu salário mesmo", onde31, [R, P]], ["é o meu salário mesmo", mais, [R, P]], ["é o meu salário mesmo", antes, [R, R]], ["é o meu salário mesmo", maisJan, [R, R]], ["é o meu salário mesmo", qualMes, [R, P]],
    ["foi a firma", onde31, [R, P]], ["foi a firma", mais, [R, P]], ["é o do mês que vem", antes, [R, R]], ["é o do mês passado", qualMes, [R, P]], ["é de janeiro, adiantaram", mais, [R, R]], ["não, é o de dezembro", antes, [R, P]],
    ["é o mesmo salário", mais, [R, P]], ["é de novembro", mais, [R, P]], ["é o de março", onde6, [R, P]], ["não é o de dezembro", mais, [R, P]],
    ["o patrão adiantou", antes, [R, R]], ["a firma pagou antes", onde31, [P, R]], ["é o de sempre", onde31, [R, P]], ["é o de sempre", mais, [R, P]], ["o próprio", antes, [R, R]], ["é sim o meu salário", antes, [R, R]], ["esse é o salário", onde31, [R, P]], ["esse é o salário", mais, [R, P]],
    ["foi a empresa que mandou", onde31, [R, P]], ["janeiro né", mais, [R, R]], ["é referente a janeiro", onde31, [P, R]], ["é o salário de dezembro atrasado", onde31, [R, P]], ["o patrão pagou atrasado", mais, [R, P]], ["é do meu trampo", mais, [R, P]], ["é o adiantamento", onde31, [P, P]], ["é o vale", mais, [R, P]],
    ["nao sei", onde6, [R, P]], ["nao sei", mais, [R, P]], ["sei lá", antes, [R, P]], ["não lembro", qualMes, [R, P]],
  ];
  for (const [t, qual, certo] of SALARIO) { const { r, fim, sobra } = await responde(qual, t); assert.deepEqual([fim, sobra], [certo, 245], `${qual}: "${t}" -> ${r}`); }
  // quem não soube ou não disse qual ouve a pergunta de novo, ou que nada foi anotado
  for (const [t, qual] of [["é esse mesmo", onde6], ["sim, é ele", mais], ["é o de março", onde6], ["não é o de dezembro", mais], ["nao sei", onde6]]) assert.match((await responde(qual, t)).r, /Ainda não anotei os \*R\$ 2\.800,00\*/, `${qual}: "${t}"`);
  // outro dinheiro continua entrando, com o nome que ela deu
  for (const [t, nome] of [["não, foi um bico", "bico"], ["foi um freela", "freela"], ["é o 13º", "décimo terceiro"], ["foi minha mãe", "minha mãe"], ["não, veio da Ana", "Ana"], ["férias", "ferias"], ["não, é outro", "Recebimento"]]) for (const qual of [onde31, mais, antes]) {
    const { r, fim } = await responde(qual, t);
    assert.deepEqual([fim.length, String(fim[2]).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")], [3, `${nome} 2800`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")], `${qual}: "${t}" -> ${r}`);
  }
});

test("21. a lista colada com a pergunta no ar: \"sim\" grava a lista, e a pergunta do salário volta", async () => {
  const LISTA = "mercado 40\nuber 12\npadaria 9\nfarmácia 30\ncinema 25\nlanche 18", CURTA = "Ainda não anotei os *R$ 2.800,00*. É o salário de janeiro, que caiu antes?", V = "2026-12-31";
  for (const v of [FORA, { acoes: ([["Mercado", 40], ["Uber", 12], ["Padaria", 9], ["Farmácia", 30], ["Cinema", 25], ["Lanche", 18]] as [string, number][]).map(([descricao, valor]) => acao({ descricao, valor })) }] as Volta[]) await comPessoa(1, async ({ diz, ler }) => {
    await diz("recebi 2800", V);
    const r = await diz(LISTA, V, v);
    assert.ok(r.startsWith("Ainda não anotei os *R$ 2.800,00*.\n\n") && /Responda \*sim\*/.test(r), r);
    const x = await diz("sim", V);
    assert.ok(x.endsWith(CURTA), x);
    assert.deepEqual([(await ler()).bills.length, ganhos(await ler()), livre(await ler())], [6, [DEZ], 111]);
    await diz("sim", V);
    assert.deepEqual([(await ler()).bills.length, ganhos(await ler()), livre(await ler())], [6, [DEZ, JAN], 111]);
  });
  // tirar uma linha não traz a pergunta de volta antes da hora; cancelar a lista traz
  await comPessoa(1, async ({ diz, ler }) => {
    await diz("recebi 2800", V); await diz(LISTA, V);
    assert.doesNotMatch(await diz("tira o 2", V), /Ainda não anotei/);
    assert.ok((await diz("cancela", V)).endsWith(CURTA));
    await diz("é o de janeiro", V);
    assert.deepEqual([(await ler()).bills.length, ganhos(await ler())], [0, [DEZ, JAN]]);
  });
  // responder o salário primeiro não joga a lista fora: o "sim" seguinte é dela
  for (const [t, fim] of [["é o de janeiro", [DEZ, JAN]], ["é o meu salário mesmo", [DEZ, JAN]], ["é o de dezembro", [DEZ]]] as [string, unknown[]][]) await comPessoa(1, async ({ diz, ler }) => {
    await diz("recebi 2800", V); await diz(LISTA, V);
    assert.match(await diz(t, V), /A lista de antes \(6 lançamentos\) continua esperando: responda \*sim\*/, t);
    await diz("sim", V);
    assert.deepEqual([(await ler()).bills.length, ganhos(await ler()), livre(await ler())], [6, fim, 111], t);
  });
});

test("22. a comissão que ela contou, no dia e na faixa dela, entra na hora; no valor certo do salário, pergunta", async () => {
  const fonte = (dia: number, de: number, ate: number) => (d: any) => { d.fontes = [{ id: "f1", nome: "Comissão", dias: [dia], fixo: false, de, ate, em: "2026-12-01T12:00:00Z" }]; };
  for (const [hoje, valor, extra] of [["2026-12-28", 2700, fonte(28, 2500, 3000)], ["2026-12-31", 1500, fonte(31, 1000, 2000)]] as [string, number, (d: any) => void][]) for (const v of dosDois(valor)) await comPessoa(1, async ({ diz, ler }) => {
    const r = await diz(`recebi ${valor}`, hoje, v);
    assert.deepEqual(ganhos(await ler()), [DEZ, ["12", "Comissão", valor, "Recebido"]], r);
  }, extra);
  await comPessoa(1, async ({ diz, ler }) => { assert.match(await diz("recebi 2800", "2026-12-28"), DO_MES); assert.deepEqual(ganhos(await ler()), [DEZ]); }, fonte(28, 2500, 3000));
});

test("23. \"recebi 500 da Ana (dia 30)\", dito em 2/1, vai para 30/12; \"Salário (dia 20)\" continua sendo a parte", async () => {
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("recebi 500 da Ana (dia 30)", "2027-01-02");
    const i = (await ler()).incomes.find((x: any) => x.ganhoManual === 500);
    assert.deepEqual([i.month, i.descricao, i.dia], ["2026-12", "Ana", 30]);
  });
  await comPessoa(5, async ({ diz, ler }) => { await diz("recebi 1.300 de Salário (dia 20)", "2026-12-21"); assert.deepEqual(caidos(await ler()), [["12", "Salário", 1300]]); assert.equal(ganhos(await ler()).length, 2); }, duasPartes("Pendente"));
});

/** o que apareceu além do salário, sem acento e em minúscula: [nome, …] */
const semAcento = (x: unknown) => String(x).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

test("24. resposta com \"não\": nunca marca o que ela negou; é o outro dinheiro, ou a pergunta volta", async () => {
  const [onde6, onde31, mais, antes, maisJan, qualMes] = CADA, SEM = "recebimento 2800";
  const comeca: Record<string, string[]> = { [onde6]: [R, P], [onde31]: [P, P], [mais]: [R, P], [antes]: [R, P], [maisJan]: [R, R], [qualMes]: [R, P] };
  const nega = async (t: string, qual: string, nome: string | null) => {
    const { r, fim } = await responde(qual, t), certo = [...comeca[qual], ...(nome ? [nome] : [])];
    assert.deepEqual(fim.map((x, i) => (i > 1 ? semAcento(x) : x)), certo, `${qual}: "${t}" -> ${r}`);
    if (!nome) assert.match(r, /Ainda não anotei os \*R\$ 2\.800,00\*|^Certo, fica como está\.$/, `${qual}: "${t}"`);
  };
  // nega o salário: é o outro dinheiro. Em "Chegaram mais, além desse?" não dá para saber, e a pergunta volta
  for (const t of ["não é salário", "não é do trabalho", "não é meu salário", "não foi salário", "não é do patrão", "isso não é salário", "nada a ver com salário", "salário não", "não salário", "n é salario", "não, não é salário não"])
    for (const qual of [onde31, antes, qualMes, mais]) await nega(t, qual, qual === mais ? null : SEM);
  // nega outra coisa, ou não dá certeza: nada é anotado
  for (const t of ["não adiantou", "não caiu adiantado", "não é o de dezembro", "não é o mesmo", "não é comissão", "não veio da Ana", "ainda não", "não caiu ainda", "acho que não", "acho que não é salário", "não é salário?", "sim, não é salário", "não, é esse mesmo", "não sei, acho que é salário", "não anota"])
    for (const qual of [onde6, antes, mais]) await nega(t, qual, null);
  for (const qual of [onde6, onde31, mais, maisJan, qualMes]) await nega("não é de janeiro", qual, null);
  // "não" inteiro responde a pergunta que só tem sim ou não
  for (const t of ["não", "não é não", "de jeito nenhum", "não é de janeiro", "não é o salário de janeiro"]) await nega(t, antes, SEM);
  for (const t of ["não", "não é não", "de jeito nenhum"]) { await nega(t, mais, null); await nega(t, onde31, null); }
});

test("25. \"não é salário, é da Ana\": vale o que ela afirma, uma vez só, e o gasto dito junto não se perde", async () => {
  const [, onde31, mais, antes, , qualMes] = CADA;
  for (const [t, nome] of [["não é salário, é da Ana", "ana"], ["não é salário, foi um bico", "bico"], ["nao, foi a venda do sofá", "venda do sofa"], ["não, é da minha mãe", "minha mae"], ["não é da Ana, é do João", "joao"], ["é da Ana, não é salário", "ana"], ["não foi o patrão, foi a Ana", "ana"], ["não, recebi 2800 da Ana", "ana"], ["não é salário, recebi 2800 da Ana", "ana"]])
    for (const qual of [onde31, mais, antes]) {
      const { r, fim } = await responde(qual, t);
      assert.deepEqual([fim.length, semAcento(fim[2])], [3, `${nome} 2800`], `${qual}: "${t}" -> ${r}`);
    }
  for (const [t, qual, certo] of [["não é o de dezembro, é o de janeiro", antes, [R, R]], ["não é o de dezembro, é o de janeiro", onde31, [P, R]], ["é salário, não é bico", onde31, [R, P]], ["não é de janeiro, é o de dezembro", qualMes, [R, P]], ["não adiantou, é o meu salário", antes, [R, P]]] as [string, string, string[]][]) {
    const { r, fim } = await responde(qual, t); assert.deepEqual(fim, certo, `${qual}: "${t}" -> ${r}`);
  }
  // o gasto entra em todas; a pergunta que ficou sem resposta volta, e o "sim" ainda vale
  for (const t of ["não é salário, gastei 40 no mercado", "não é de janeiro, gastei 40 no mercado", "não, gastei 40 no mercado"]) for (const qual of [onde31, mais, antes]) await comPessoa(PERGUNTAS[qual].dia, async ({ diz, ler }) => {
    const { hoje } = PERGUNTAS[qual]; await diz("recebi 2800", hoje);
    const x = await diz(t, hoje), d = await ler();
    assert.deepEqual(d.bills.map((b: any) => b.valorManual ?? b.valor), [40], `${qual}: "${t}" -> ${x}`);
    assert.ok(ganhos(d).some((g: any) => g[1] === "Recebimento") || /Ainda não anotei os \*R\$ 2\.800,00\*/.test(x), `${qual}: "${t}" -> ${x}`);
  }, PERGUNTAS[qual].extra);
  // a pergunta é da pensão ("Pensão ou outro dinheiro?"): negar o salário não responde, e dizer qual é responde
  for (const [t, certo] of [["não é salário", []], ["não é salário, é a pensão", ["Pensão"]], ["não é pensão, é salário", ["Salário"]]] as [string, string[]][]) await comPessoa(5, async ({ diz, ler }) => {
    assert.match(await diz("recebi 2500", "2026-12-28"), /De onde veio: \*Pensão\*/); const r = await diz(t, "2026-12-28");
    assert.deepEqual(caidos(await ler()).map((g: any) => g[1]), certo, `"${t}" -> ${r}`);
  }, (d: any) => { d.incomes[0] = { ...d.incomes[0], status: "Pendente" }; d.incomes.push({ ...d.incomes[0], id: 2, descricao: "Pensão", dia: 8, ganhoManual: 2700 }); });
  // outro assunto com "não" segue o caminho dele, e não vira resposta
  await comPessoa(5, async ({ diz, ler }) => { await diz("recebi 2800", "2026-12-28"); assert.match(await diz("não paguei o aluguel", "2026-12-28"), /Aluguel/); assert.deepEqual(ganhos(await ler()), [DEZ]); });
});

test("26. a parte guardada como \"Salário (dia 20)\", com o dia trocado na tela para 18: o nome é dela, e não a data 20/11", async () => {
  const troca = (d: any) => { duasPartes("Pendente")(d); d.incomes[0] = { ...d.incomes[0], descricao: "Salário (dia 5)", status: "Recebido" }; d.incomes[1] = { ...d.incomes[1], descricao: "Salário (dia 20)", dia: 18 }; };
  for (const [t, v] of [["recebi 1120 de salário (dia 20)", FORA], ["caiu 1120 da segunda parte do salário", dosDois(1120, "Salário (dia 20)")[0]]] as [string, Volta][]) await comPessoa(5, async ({ diz, ler }) => {
    const r = await diz(t, "2026-12-18", v);
    assert.deepEqual(ganhos(await ler()), [["12", "Salário (dia 5)", 1680, "Recebido"], ["12", "Salário (dia 20)", 1120, "Recebido"]], `"${t}" -> ${r}`);
  }, troca);
});

// ───────── cada resposta marca um ganho certo, e cada entrada do banco serve a um só (as contas estão escritas à mão) ─────────

/** Contas de janeiro e fevereiro iguais às de dezembro: 1.715. O que o app diz do mês: [ganhos, recebido, livre]; e o saldo. */
const CONTAS = 1715, r2 = (x: number) => Math.round(x * 100) / 100;
const doMes = async (hoje: string, k: string) => {
  const { mesCalculado } = await import("../src/lib/perguntas"), { readDoc } = await import("../src/lib/store"), ds = datasetOf(await readDoc()), m = mesCalculado(computeAll(ds, hoje), ds, k, hoje)!;
  return [m.ganhos, m.recebido, livreDoMes(m).livre].map(r2);
};
const saldo = async (hoje: string) => {
  const { saldoDeHoje } = await import("../src/lib/saldo"), { readDoc } = await import("../src/lib/store"), { mesDoComeco } = await import("../src/lib/repo"), d = await readDoc();
  return r2(saldoDeHoje(d, computeAll(datasetOf(d), hoje), mesDoComeco(d))!);
};
/** O saldo do banco conferido em 900, com as contas de dezembro já pagas. */
const com900 = (d: any) => { d.recurringPaid = d.recurring.map((r: any) => ({ recurringId: r.id, month: "2026-12", pago: true })); };
type Dela = [nome: string, valor: number, dia: number, status?: string];
const recebe = (...l: Dela[]) => (d: any) => { com900(d); d.incomes = l.map(([descricao, ganhoManual, dia, status = "Pendente"], i) => ({ ...d.incomes[0], id: i + 1, ordem: i + 1, descricao, ganhoManual, dia, status })); };
const toca = async (diz: F["diz"], ler: F["ler"], titulo: string, hoje: string, volta?: Volta) => { const b = botoes(await ler()).find((x: any) => x[0] === titulo); assert.ok(b, `sem o botão ${titulo}`); return diz(b[1], hoje, volta); };
const A = 1234.56, B = 1565.91; // 2.800,47: 30% são 840,14, e o livre é 2.800,47 − 1.715 − 840,14 = 245,33
const AS_DUAS: Dela[] = [["Pagamento do dia 15", A, 15], ["Pagamento do dia 30", B, 30]];

test("27. o botão marca o ganho que ele mostra: \"Pagamento do dia 15\", \"Pagamento do dia 30\" e o ganho chamado só \"Pagamento\"", async () => {
  // 1.200 no lugar de 1.234,56: fica parcial, e o mês continua com 2.800,47 a entrar. Tocar, escrever o nome, "salário" ou o dia dá no mesmo
  for (const t of ["[]", "Pagamento do dia 15", "salário", "é o do dia 15", "pagamento", "é o de dezembro"]) await comPessoa(15, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-14");
    assert.match(await diz("recebi 1200", "2026-12-15"), /De onde veio: \*Pagamento do dia 15\* \(R\$ 1\.234,56 a receber, dia 15\) ou outro dinheiro\?/);
    const r = t === "[]" ? await toca(diz, ler, "Pagamento do dia 15", "2026-12-15") : await diz(t, "2026-12-15");
    assert.deepEqual([ganhos(await ler()), await doMes("2026-12-15", "2026-12"), await saldo("2026-12-15")], [[["12", "Pagamento do dia 15", 1200, "Parcial"], ["12", "Pagamento do dia 30", B, "Pendente"]], [2800.47, 1200, 245.33], 2100], `${t} -> ${r}`);
    // o botão de novo não soma: pergunta se chegaram mais
    if (t === "[]") { assert.match(await diz("recebi 1.200 de Pagamento (dia 15)", "2026-12-15"), /Chegaram mais/); assert.equal(await saldo("2026-12-15"), 2100); }
  }, recebe(...AS_DUAS));
  // em 28/12, "do dia 30" é daqui a dois dias, e não 30 de novembro
  for (const t of ["[]", "Pagamento do dia 30", "recebi 1500 de Pagamento do dia 30"]) await comPessoa(15, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-14"); await diz("recebi 1234,56", "2026-12-15"); await diz("recebi 1500", "2026-12-28");
    const r = t === "[]" ? await toca(diz, ler, "Pagamento do dia 30", "2026-12-28") : await diz(t, "2026-12-28");
    assert.deepEqual([ganhos(await ler()), await doMes("2026-12-28", "2026-12"), await saldo("2026-12-28")], [[["12", "Pagamento do dia 15", A, "Recebido"], ["12", "Pagamento do dia 30", 1500, "Parcial"]], [2800.47, 2734.56, 245.33], 3634.56], `${t} -> ${r}`);
  }, recebe(...AS_DUAS));
  // dito pelo nome, sem pergunta: "salário" é o "Pagamento", se é esse o nome que ela deu
  for (const [t, partes] of [["recebi 1234,56 de salário", [A, 0]], ["recebi 1234,56 de pagamento", [A, 0]], ["recebi 1565,91 de salário", [0, B]], ["caiu o pagamento", [A, 0]]] as [string, number[]][]) await comPessoa(15, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-14"); const r = await diz(t, "2026-12-17"), v = partes[0] + partes[1];
    assert.deepEqual([ganhos(await ler()).map((g: any) => (g[3] === "Recebido" ? g[2] : 0)), await doMes("2026-12-17", "2026-12"), await saldo("2026-12-17")], [partes, [2800.47, v, 245.33], r2(900 + v)], `${t} -> ${r}`);
  }, recebe(...AS_DUAS));
  for (const t of ["[]", "salário", "recebi 2688 de pagamento", "recebi 2688 de salário"]) await comPessoa(5, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-14"); await diz("recebi 2688", "2026-12-28");
    const r = t === "[]" ? await toca(diz, ler, "Pagamento", "2026-12-28") : await diz(t, "2026-12-28");
    assert.deepEqual([ganhos(await ler()), await doMes("2026-12-28", "2026-12"), await saldo("2026-12-28")], [[["12", "Pagamento", 2688, "Parcial"]], [2800, 2688, 245], 3588], `${t} -> ${r}`);
  }, recebe(["Pagamento", 2800, 5]));
});

test("28. duas partes de dezembro por marcar, em 5/1: [Salário] e \"é o de dezembro\" marcam a deste valor, e não a do dia 15", async () => {
  for (const [t, v] of [["[]", FORA], ["[]", dosDois(B, "Salário")[0]], ["é o de dezembro", FORA], ["é o do dia 30", FORA], ["recebi 1565,91 de salário", FORA]] as [string, Volta][]) await comPessoa(15, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-14");
    const um = await diz(t.startsWith("recebi") ? t : "recebi 1565,91", "2027-01-05");
    const r = t === "[]" ? await toca(diz, ler, "Salário", "2027-01-05", v) : t.startsWith("recebi") ? um : await diz(t, "2027-01-05", v);
    assert.deepEqual([ganhos(await ler()).slice(0, 2), caidos(await ler()).length], [[["12", "Salário", A, "Pendente"], ["12", "Salário (dia 30)", B, "Recebido"]], 1], `${t} -> ${r}`);
    assert.deepEqual([await doMes("2027-01-05", "2026-12"), await doMes("2027-01-05", "2027-01"), await saldo("2027-01-05")], [[2800.47, B, 245.33], [2800.47, 0, 245.33], 2465.91], t);
  }, recebe(["Salário", A, 15], ["Salário (dia 30)", B, 30]));
});

test("29. \"já está marcado\" é da parte, e não do mês: a do dia 30 de dezembro, dita em janeiro, entra uma vez", async () => {
  const caso = async (partes: Dela[], v: number, dias: string[]) => { for (const hoje of dias) for (const t of ["é o de dezembro", `é o do dia ${partes[1][2]}`]) await comPessoa(15, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-16");
    let r = await diz(`recebi ${String(v).replace(".", ",")}`, hoje);
    assert.doesNotMatch(r, /já está marcado/, hoje);
    if (/Ainda não anotei/.test(r)) r = await diz(t, hoje);
    const total = r2(partes[0][1] + partes[1][1]);
    assert.deepEqual([caidos(await ler()), await doMes(hoje, "2026-12"), await doMes(hoje, "2027-01"), await saldo(hoje)], [[["12", "Salário", partes[0][1]], ["12", `Salário (dia ${partes[1][2]})`, v]], [total, total, r2(total - CONTAS - r2(total * 0.3))], [total, 0, r2(total - CONTAS - r2(total * 0.3))], r2(900 + v)], `${hoje}, ${t} -> ${r}`);
    // dita de novo: agora está marcada, e a pergunta diz a verdade
    await diz(`recebi ${String(v).replace(".", ",")}`, hoje); await diz("é o de dezembro", hoje);
    assert.equal(await saldo(hoje), r2(900 + v), hoje);
  }, recebe(...partes)); };
  await caso([["Salário", A, 15, "Recebido"], ["Salário (dia 30)", B, 30]], B, ["2027-01-01", "2027-01-04", "2027-01-05", "2027-01-06"]);
  await caso([["Salário", A, 15, "Recebido"], ["Salário (dia 25)", B, 25]], B, ["2027-01-01", "2027-01-06"]);
  await caso([["Salário", 1400, 15, "Recebido"], ["Salário (dia 30)", 1400, 30]], 1400, ["2027-01-04"]);
  // duas partes iguais por cair: "é o de dezembro" marca a mesma que a pergunta mostrou
  for (const t of ["[]", "é o de dezembro", "é o do dia 1"]) await comPessoa(1, async ({ diz, ler }) => {
    assert.match(await diz("recebi 1400", "2026-12-10"), /\*Salário\* \(R\$ 1\.400,00 a receber, dia 1\)/);
    if (t === "é o do dia 1") { await diz("foi no dia 1", "2026-12-10"); assert.deepEqual(caidos(await ler()), []); }
    if (t === "[]") await toca(diz, ler, "Salário", "2026-12-10"); else await diz(t, "2026-12-10");
    assert.deepEqual(caidos(await ler()), [["12", "Salário", 1400]], t);
  }, recebe(["Salário", 1400, 1], ["Salário (dia 15)", 1400, 15]));
  // com as duas de dezembro marcadas, continua perguntando de que mês é, e o de dezembro fica como está
  await comPessoa(15, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-31");
    assert.match(await diz("recebi 1565,91", "2027-01-04"), /Esse é o salário de dezembro, que já está marcado, ou o de janeiro, que caiu antes\?/);
    await diz("é o de janeiro", "2027-01-04");
    assert.deepEqual([caidos(await ler()).at(-1), await saldo("2027-01-04")], [["01", "Salário (dia 30)", B], 2465.91]);
  }, recebe(["Salário", A, 15, "Recebido"], ["Salário (dia 30)", B, 30, "Recebido"]));
});

/** O extrato colado, com o nome que o banco mostra e R$ 187 de gastos. */
const linhas = (...l: string[]) => [...l.map((x) => `${x} C`), ...DIA_A_DIA].join("\n");
const EMPRESA = "PIX RECEBIDO EMPRESA EXEMPLO LTDA";

test("30. pelo extrato, \"Adiantamento\" e \"Salário\" da mesma empresa: cada entrada marca o seu, e janeiro não herda a soma", () => semChave(async () => {
  for (const [nome, antes] of [[EMPRESA, false], [EMPRESA, true], ["SALARIO", false]] as [string, boolean][]) await comPessoa(15, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-14"); if (antes) await diz("recebi 1234,56", "2026-12-15");
    for (const vez of [1, 2]) {
      const r = await diz(linhas(`15/12 ${nome} 1.234,56`, `30/12 ${nome} 1.565,91`), "2026-12-31");
      // livre: 2.800,47 − 1.715 − 187 − 840,14 = 58,33; saldo: 900 + 2.800,47 (os gastos do extrato são de antes da conferência)
      assert.deepEqual([ganhos(await ler()), await doMes("2026-12-31", "2026-12")], [[["12", "Adiantamento", A, "Recebido"], ["12", "Salário", B, "Recebido"]], [2800.47, 2800.47, 58.33]], `${nome}, ${antes}, vez ${vez} -> ${r}`);
      assert.deepEqual([await doMes("2026-12-31", "2027-01"), await saldo("2026-12-31")], [[2800.47, 0, 245.33], 3700.47]);
    }
  }, recebe(["Adiantamento", A, 15], ["Salário", B, 30]));
  // três meses de extrato, com o nome da empresa ou "SALARIO": quem tem "Pagamento do dia 15 e do dia 30" não ganha um terceiro de todo mês
  for (const nome of [EMPRESA, "SALARIO"]) await comPessoa(15, async ({ diz, ler }) => {
    await diz(linhas(...["10", "11", "12"].flatMap((m) => [`15/${m} ${nome} 1.234,56`, `30/${m} ${nome} 1.565,91`])), "2026-12-31"); await diz("sim", "2026-12-31");
    assert.deepEqual([ganhos(await ler()).filter((g: any) => g[0] === "12"), await doMes("2026-12-31", "2027-01")], [[["12", "Pagamento do dia 15", A, "Recebido"], ["12", "Pagamento do dia 30", B, "Recebido"]], [2800.47, 0, 245.33]], nome);
  }, recebe(...AS_DUAS));
}));

test("31. a comissão que ela já contou não vira também o salário quando o extrato chega, e a mais parecida é a dele", () => semChave(async () => {
  const JOAO = "PIX RECEBIDO JOAO CLIENTE", gastos = ["02/01/2027 MERCADO BOA VISTA -20,00", "02/01/2027 UBER TRIP -20,00", "03/01/2027 PADARIA PAO QUENTE -20,00", "03/01/2027 POSTO MODELO -20,00", "04/01/2027 FARMACIA CENTRAL -20,00"];
  // [comissão, o extrato tem o salário?]: ganhos de janeiro 2.800 + comissão; livre = ganhos − 1.715 − 100 − 30%
  for (const [v, texto, tem, livreJan] of [[2800, "2.800,00", false, 2105], [2750, "2.750,00", false, 2070], [2750, "2.750,00", true, 2070]] as [number, string, boolean, number][]) await comPessoa(5, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-31"); await diz(`recebi ${v} de comissão`, "2027-01-04");
    const hoje = tem ? "2027-01-06" : "2027-01-04", r = await diz([`04/01/2027 ${JOAO} ${texto} C`, ...(tem ? [`05/01/2027 ${EMPRESA} 2.800,00 C`] : []), ...gastos].join("\n"), hoje), caiu = tem ? 2800 : 0;
    assert.deepEqual(ganhos(await ler()).slice(1), [["01", "Salário", 2800, tem ? "Recebido" : "Pendente"], ["01", "comissão", v, "Recebido"]], r);
    assert.deepEqual([await doMes(hoje, "2027-01"), await doMes(hoje, "2027-02"), await saldo(hoje)], [[2800 + v, v + caiu, livreJan], [2800, 0, 245], 900 + v + caiu - 100], `${v}, ${tem}`);
  }, recebe(["Salário", 2800, 5, "Recebido"]));
  // "recebi 2700", de 2.800: o extrato mostra o mesmo dinheiro, e os 100 que faltam continuam a receber
  await comPessoa(5, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-04"); await diz("recebi 2700 de salário", "2026-12-05");
    await diz(linhas(`05/12 ${EMPRESA} 2.700,00`), "2026-12-28");
    assert.deepEqual([ganhos(await ler()), await doMes("2026-12-28", "2026-12")], [[["12", "Salário", 2700, "Parcial"]], [2800, 2700, 58]]);
  }, recebe(["Salário", 2800, 5]));
}));

test("32. o salário do dia 30 que caiu em 2/1 é de um mês só: o extrato de janeiro com \"SALARIO\" não marca o de janeiro também", () => semChave(async () => {
  const gastos = ["02/01/2027 MERCADO BOA VISTA -20,00", "02/01/2027 UBER TRIP -20,00", "03/01/2027 PADARIA PAO QUENTE -20,00", "03/01/2027 POSTO MODELO -20,00", "04/01/2027 FARMACIA CENTRAL -20,00"];
  for (const [nome, dito, hoje] of [["SALARIO", true, "2027-01-10"], [EMPRESA, true, "2027-01-10"], ["SALARIO", false, "2027-01-10"], ["SALARIO", false, "2027-01-20"]] as [string, boolean, string][]) await comPessoa(30, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-16");
    if (dito) { await diz("recebi 2800 de salário", "2027-01-02"); await diz("é o de dezembro", "2027-01-02"); }
    const r = await diz([`02/01/2027 ${nome} 2.800,00 C`, ...gastos].join("\n"), hoje);
    assert.deepEqual([caidos(await ler()), await doMes(hoje, "2026-12"), await doMes(hoje, "2027-01"), await saldo(hoje)], [[["12", "Salário", 2800]], [2800, 2800, 245], [2800, 0, 145], 3600], `${nome}, ${dito}, ${hoje} -> ${r}`);
  }, recebe(["Salário", 2800, 30]));
}));

test("33. o trabalho pago mais de uma vez no mês soma sempre; só o ganho de todo mês pergunta, e \"mais\" já responde", async () => {
  // livre = (2.800 + 150 + 200 + 200) − 30% − 1.715 = 630
  for (const [nome, quem] of [["de faxina", "faxina"], ["de comissão", "comissão"], ["da Ana", "Ana"]]) for (const terceira of [`recebi 200 ${nome}`, `recebi mais 200 ${nome}`, `recebi 200 ${nome} de novo`]) await comPessoa(5, async ({ diz, ler }) => {
    await diz("saldo 900", "2026-12-04");
    await diz(`recebi 150 ${nome}`, "2026-12-04"); await diz(`recebi 200 ${nome}`, "2026-12-10");
    const r = await diz(terceira, "2026-12-16");
    assert.deepEqual([ganhos(await ler()).slice(1), await doMes("2026-12-16", "2026-12"), await saldo("2026-12-16")],
      [[150, 200, 200].map((v) => ["12", quem, v, "Recebido"]), [3350, 3350, 630], 1450], `${terceira} -> ${r}`);
  }, com900);
  // o salário já marcado: o mesmo valor pergunta; "mais" soma, com nome e sem nome
  for (const [t, soma] of [["recebi 2800 de salário", false], ["recebi 2800", false], ["recebi mais 2800 de salário", true], ["recebi mais 2800", true]] as [string, boolean][]) await comPessoa(5, async ({ diz, ler }) => {
    const r = await diz(t, "2026-12-14");
    assert.equal(/Chegaram mais \*R\$ 2\.800,00\*, além desse\?/.test(r), !soma, r);
    assert.deepEqual([(await ler()).incomes[0].ganhoManual, await doMes("2026-12-14", "2026-12")], [2800, soma ? [5600, 5600, 2205] : [2800, 2800, 245]], t);
  });
  // quem vive do que cai: o Pix que o extrato já trouxe, dito de novo, é o mesmo; o de um dia que ele ainda não mostrou é outro
  await semChave(() => comPessoa(5, async ({ diz, ler }) => {
    const daAna = async () => ganhos(await ler()).filter((g: any) => /ana/i.test(g[1])).map((g: any) => g[2]);
    await diz(linhas("12/12 PIX RECEBIDO ANA EXEMPLO 150,00"), "2026-12-14"); assert.deepEqual(await daAna(), [150]);
    await diz("recebi 150 da Ana", "2026-12-13"); assert.deepEqual(await daAna(), [150]);
    await diz("recebi 150 da Ana", "2026-12-20"); assert.deepEqual(await daAna(), [150, 150]);
  }, (d: any) => { d.settings.recebe = "variavel"; }));
  // o botão "É outro dinheiro", do salário que veio com outro valor: não vira "pagamento", que é o salário
  await comPessoa(30, async ({ diz, ler }) => {
    await diz("recebi 2430 de Outro pagamento", "2026-12-14");
    assert.deepEqual(ganhos(await ler()), [["12", "Salário", 2800, "Pendente"], ["12", "Outro pagamento", 2430, "Recebido"]]);
  }, aReceber);
  // a comissão de um contrato é uma só: o mesmo valor dito de novo continua sendo ela
  await comPessoa(5, async ({ diz, ler }) => {
    for (const _ of [1, 2]) await diz("recebi 450 do Fulano Exemplo", "2026-12-14");
    assert.deepEqual([ganhos(await ler()).at(-1), (await ler()).incomes.length], [["12", "Fulano Exemplo", 450, "Recebido"], 2]);
  }, (d: any) => d.incomes.push({ ...d.incomes[0], id: 2, ordem: 2, descricao: "Fulano Exemplo", tipo: "Comissão", valorSistema: 45000, ganhoManual: 450, status: "Pendente", dia: null }));
});

test("34. o 13º, as férias, a PLR e a rescisão no extrato nunca são o salário: entram à parte, uma vez só", () => semChave(async () => {
  // R$ 187 de gastos: livre = (2.800 + 782,96) − 30% − 1.715 − 187 = 606,07; o de janeiro continua em 245
  const TREZE = "13º salário", UM: Dela[] = [["Salário", 2800, 30]], DOIS: Dela[] = [["Adiantamento", 1200, 15, "Recebido"], ["Salário", 1600, 30]];
  for (const [banco, nome] of [["13 SALARIO", TREZE], ["DECIMO TERCEIRO SALARIO", TREZE], ["ADIANTAMENTO 13O SALARIO", TREZE], ["SALARIO FERIAS", "Férias"], ["PLR", "Participação"], ["PAGTO RESCISAO", "Rescisão"], ["ABONO SALARIAL", "Abono"]]) for (const dela of banco === "13 SALARIO" ? [UM, DOIS] : [UM]) await comPessoa(30, async ({ diz, ler }) => {
    const onde = `${banco}, ${dela.length}`, fixos = dela.map(([n, v, , st = "Pendente"]) => ["12", n, v, st]), caiu = dela.length === 2 ? 1200 : 0;
    for (const vez of [1, 2]) {
      await diz(linhas(`18/12 ${banco} 782,96`), "2026-12-28");
      assert.deepEqual([ganhos(await ler()), await doMes("2026-12-28", "2026-12"), await doMes("2026-12-28", "2027-01")], [[...fixos, ["12", nome, 782.96, "Recebido"]], [3582.96, r2(782.96 + caiu), 606.07], [2800, 0, 245]], `${onde}, ${vez}`);
    }
    // o salário cai depois, e marca o dele
    await diz(`recebi ${dela.at(-1)![1]} de salário`, "2026-12-30");
    assert.deepEqual([await doMes("2026-12-30", "2026-12"), (await ler()).incomes.find((i: any) => i.descricao === "Salário").status], [[3582.96, 3582.96, 606.07], "Recebido"], onde);
  }, recebe(...dela));
  // dito antes ou depois do extrato, com o valor certo ou arredondado, e com "salário" no nome: é o mesmo dinheiro
  for (const t of ["recebi 782,96 de 13º", "recebi 780 de 13º salário", "recebi 782,96 de décimo terceiro"]) for (const antes of [true, false]) await comPessoa(30, async ({ diz, ler }) => {
    if (antes) await diz(t, "2026-12-18");
    await diz(linhas("18/12 13 SALARIO 782,96"), "2026-12-28");
    if (!antes) await diz(t, "2026-12-29");
    const g = ganhos(await ler()), v = antes && t.includes("780") ? 780 : 782.96;
    assert.deepEqual([g[0], g.length, g[1].slice(2), (await doMes("2026-12-29", "2026-12")).slice(0, 2)], [["12", "Salário", 2800, "Pendente"], 2, [v, "Recebido"], [2800 + v, v]], `${t}, ${antes}`);
  }, recebe(...UM));
  // no arquivo do banco, mesmo quando quem lê chama a linha de "Salário"
  const { pedacoDoArquivo } = await import("../src/lib/extratoLinhas"), { chaveDaLinha } = await import("../src/lib/extratoArquivo");
  const linha = { data: "2026-12-18", descricao: "13 SALARIO", valor: 782.96, entrada: true }, lido = pedacoDoArquivo({ linhas: [linha] } as any, new Map([[chaveDaLinha(linha), { nome: "Salário", natureza: "salario" }]]));
  assert.deepEqual([lido.lancs[0].nome, lido.lancs[0].tipo], [TREZE, "ganho"]);
  // quem já tinha colado o extrato, quando o 13º ficava guardado como salário
  await comPessoa(30, async ({ diz, ler }) => {
    await diz(linhas("18/12 13 SALARIO 782,96"), "2026-12-28");
    assert.deepEqual([ganhos(await ler()), await doMes("2026-12-28", "2026-12")], [[["12", "Salário", 2800, "Pendente"], ["12", TREZE, 782.96, "Recebido"]], [3582.96, 782.96, 606.07]]);
  }, (d: any) => { recebe(...UM)(d); d.extrato = { atualizadoEm: "2026-12-19T12:00:00Z", grupos: [{ nome: "Salario", tipo: "entrada", natureza: "salario", ocorrencias: [{ data: "2026-11-30", valor: 2800 }, { data: "2026-12-18", valor: 782.96 }] }] }; });
  // o 13º que ela esperava com outro valor é este; e em novembro e dezembro ele não vira um ganho de todo mês
  await comPessoa(30, async ({ diz, ler }) => {
    await diz("vou receber 900 de 13º dia 18", "2026-12-14");
    await diz(linhas("20/11 13 SALARIO 700,00", "30/11 SALARIO 2.800,00", "18/12 13 SALARIO 782,96"), "2026-12-28");
    const g = ganhos(await ler()).filter((x: any) => x[0] === "12");
    assert.deepEqual([g.length, g[0], g[1].slice(2)], [2, ["12", "Salário", 2800, "Pendente"], [782.96, "Recebido"]]);
    assert.deepEqual([await doMes("2026-12-28", "2026-12"), await doMes("2026-12-28", "2027-01")], [[3582.96, 782.96, 606.07], [2800, 0, 245]]);
  }, recebe(...UM));
}));

test("35. o que cai uma vez no mês, dito de novo, pergunta mesmo de quem não cadastrou; faxina, comissão e Ana somam", async () => {
  // livre = valor − 30% − 1.715, ou o dobro do valor quando chegaram mais
  const conta = (v: number) => [v, v, r2(v * 0.7 - 1715)], pergunta = (v: string) => new RegExp(`já está como recebid[oa] em dezembro\\. Chegaram mais \\*R\\$ ${v}\\*, além desse\\?`);
  for (const [t, v, escrito] of [["recebi 2800 de salário", 2800, "2\\.800,00"], ["recebi 2800 de pagamento", 2800, "2\\.800,00"], ["recebi 1500 de aposentadoria", 1500, "1\\.500,00"], ["recebi 900 de pensão", 900, "900,00"], ["recebi 600 do bolsa família", 600, "600,00"], ["recebi 1412 do BPC", 1412, "1\\.412,00"],
    ["recebi 1412 do INSS", 1412, "1\\.412,00"], ["recebi 900 do aluguel da casa", 900, "900,00"], ["recebi 1400 de 13º", 1400, "1\\.400,00"], ["recebi 3000 de férias", 3000, "3\\.000,00"], ["recebi 5000 de PLR", 5000, "5\\.000,00"], ["recebi 1412 de abono", 1412, "1\\.412,00"], ["recebi 4000 de rescisão", 4000, "4\\.000,00"]] as [string, number, string][])
    for (const resposta of ["É o mesmo", "Chegaram mais", "é o de dezembro"]) await comPessoa(5, async ({ diz, ler }) => {
      await diz(t, "2026-12-05");
      assert.match(await diz(t, "2026-12-08"), pergunta(escrito), t);
      assert.deepEqual(await doMes("2026-12-08", "2026-12"), conta(v), t);
      if (resposta.startsWith("é o de")) await diz(resposta, "2026-12-08"); else await toca(diz, ler, resposta, "2026-12-08");
      assert.deepEqual(await doMes("2026-12-08", "2026-12"), conta(resposta === "Chegaram mais" ? 2 * v : v), `${t}, ${resposta}`);
    }, (d: any) => { d.incomes = []; });
  // com quem lê também; e "mais" já responde
  for (const [segunda, vezes] of [["recebi 2800 de salário", 1], ["recebi mais 2800 de salário", 2]] as [string, number][]) await comPessoa(5, async ({ diz }) => {
    const v = dosDois(2800, "salário")[0]; await diz("recebi 2800 de salário", "2026-12-05", v); await diz(segunda, "2026-12-08", v);
    assert.deepEqual(await doMes("2026-12-08", "2026-12"), conta(2800 * vezes), segunda);
  }, (d: any) => { d.incomes = []; });
  for (const nome of ["de faxina", "de comissão", "da Ana", "de freela", "de bico"]) await comPessoa(5, async ({ diz }) => {
    for (const dia of ["05", "08"]) await diz(`recebi 200 ${nome}`, `2026-12-${dia}`);
    assert.deepEqual(await doMes("2026-12-08", "2026-12"), [3200, 3200, 525], nome);
  });
});

test("36. \"mais ou menos\", \"mais cedo\" e \"nada mais\" não são mais dinheiro; \"mais 200\", \"mais uma\" e \"mais comissão\" são", async () => {
  for (const t of ["recebi mais ou menos 2800 de salário", "recebi 2800 de salário mais ou menos", "recebi mais ou menos 2800", "recebi o salário mais cedo, 2800", "recebi mais cedo 2800 de salário", "recebi 2800 de salário mais tarde", "recebi 2800 de salário, nada mais", "recebi 2800 de salário e não mais que isso", "confirmando de novo, recebi 2800 de salário"]) for (const volta of [FORA, dosDois(2800, "salário")[0]]) await comPessoa(5, async ({ diz, ler }) => {
    const r = await diz(t, "2026-12-14", volta);
    assert.deepEqual([ganhos(await ler()), livre(await ler())], [[DEZ], 245], `${t} -> ${r}`);
  });
  // e, com o salário por cair, marca o salário, sem sobrar "ou menos" no nome
  for (const t of ["recebi mais ou menos 2800 de salário", "recebi mais ou menos 2800", "recebi o salário mais cedo, 2800"]) await comPessoa(5, async ({ diz, ler }) => {
    await diz(t, "2026-12-05"); assert.deepEqual(ganhos(await ler()), [DEZ], t);
  }, aReceber);
  await comPessoa(5, async ({ diz, ler }) => { await diz("recebi mais ou menos 200 de faxina", "2026-12-14"); assert.deepEqual(ganhos(await ler()).at(-1), ["12", "faxina", 200, "Recebido"]); });
  for (const t of ["recebi mais 2800 de salário", "recebi mais R$ 2.800 de salário", "recebi hoje mais 2800 de salário", "recebi mais salário, 2800", "recebi 2800 de salário de novo"]) await comPessoa(5, async ({ diz }) => {
    const r = await diz(t, "2026-12-14"); assert.deepEqual(await doMes("2026-12-14", "2026-12"), [5600, 5600, 2205], `${t} -> ${r}`);
  });
  await comPessoa(5, async ({ diz, ler }) => {
    for (const t of ["recebi 200 de faxina", "recebi mais uma faxina de 200", "recebi mais 200 de faxina"]) await diz(t, "2026-12-14");
    assert.deepEqual([ganhos(await ler()).slice(1).map((g: any) => g[2]), await doMes("2026-12-14", "2026-12")], [[200, 200, 200], [3400, 3400, 665]]);
  });
});

test("37. férias, abono ou PLR no nome de quem paga: com o valor do salário, ou com o nome do ganho dela, é o ganho dela; o 13º, nunca", () => semChave(async () => {
  // R$ 187 de gastos: livre = 2.800 − 840 − 1.715 − 187 = 58
  for (const banco of ["SALARIO FERIAS TURISMO LTDA", "PIX RECEBIDO FERIAS TURISMO LTDA", "SALARIO ABONO CONTABIL LTDA", "SALARIO PLR CONSULTORIA"]) await comPessoa(20, async ({ diz, ler }) => {
    for (const _ of [1, 2]) await diz(linhas(`18/12 ${banco} 2.800,00`), "2026-12-28");
    assert.deepEqual([ganhos(await ler()), await doMes("2026-12-28", "2026-12")], [[DEZ], [2800, 2800, 58]], banco);
  }, aReceber);
  await comPessoa(20, async ({ diz, ler }) => {
    await diz(linhas("18/12 SALARIO COM ABONO 2.950,00"), "2026-12-28");
    assert.deepEqual([ganhos(await ler()), await doMes("2026-12-28", "2026-12")], [[["12", "Salário", 2950, "Recebido"]], [2950, 2950, 163]]);
  }, aReceber);
  // o 13º do mesmo valor do salário é outro dinheiro, e os dois entram
  const TREZE = ["12", "13º salário", 2800, "Recebido"];
  for (const l of [["18/12 13 SALARIO 2.800,00"], ["18/12 13 SALARIO 2.800,00", "20/12 SALARIO 2.800,00"], ["18/12 SALARIO 2.800,00", "20/12 13 SALARIO 2.800,00"]]) await comPessoa(20, async ({ diz, ler }) => {
    await diz(linhas(...l), "2026-12-28");
    assert.deepEqual([ganhos(await ler()), (await doMes("2026-12-28", "2026-12"))[0]], [[l.length === 1 ? ["12", "Salário", 2800, "Pendente"] : DEZ, TREZE], 5600], l.join(" + "));
  }, aReceber);
  // "Pousada Férias" é o nome de quem paga a ela todo mês
  for (const t of ["recebi 2000 da pousada", linhas("18/12 PIX RECEBIDO POUSADA FERIAS 2.000,00")]) await comPessoa(20, async ({ diz, ler }) => {
    await diz(t, "2026-12-28"); assert.deepEqual(ganhos(await ler()), [["12", "Pousada Férias", 2000, "Recebido"]], t);
  }, recebe(["Pousada Férias", 2000, 20]));
}));

test("38. \"do outro emprego\" é outro dinheiro: o salário continua por cair, e os dois contam", async () => {
  for (const [valor, de] of [[2700, "do outro emprego"], [2800, "do outro emprego"], [2800, "do outro trabalho"]] as [number, string][])
    for (const volta of [FORA, dosDois(valor, de.replace(/^do /, ""))[0]]) await comPessoa(20, async ({ diz, ler }) => {
      await diz(`recebi ${valor} ${de}`, "2026-12-14", volta);
      assert.equal(ganhos(await ler())[0][3], "Pendente", `${valor} ${de}`);
      await diz("caiu o salário", "2026-12-20");
      assert.deepEqual([ganhos(await ler()).map((g: any) => g[2]), (await doMes("2026-12-20", "2026-12"))[0]], [[2800, valor], 2800 + valor], `${valor} ${de}`);
    }, aReceber);
});

test("39. \"caiu meu salário de dezembro\", dito no dia do de janeiro (pelo mês trabalhado): é o de janeiro, e nunca vira o segundo de dezembro", async () => {
  const janeiro = async () => (await doMes("2027-01-06", "2027-01"))[0], recebidos = (d: any) => ganhos(d).filter((g: any) => g[3] === "Recebido");
  for (const hoje of ["2026-12-30", "2027-01-05", "2027-01-06"]) for (const t of ["caiu meu salário de dezembro, 2800", "recebi 2800 do salário de dezembro"])
    for (const volta of [FORA, ...["salário de dezembro", "Salário"].map((nome) => dosDois(2800, nome)[0])]) for (const resposta of ["sim", "É o de janeiro"]) await comPessoa(5, async ({ diz, ler }) => {
      const r = await diz(t, hoje, volta), onde = `${t}, ${hoje}: ${r}`;
      // ou o app pergunta se é o de janeiro, ou já marca o de janeiro; "chegaram mais, além desse?" somaria os dois
      assert.doesNotMatch(r, /Chegaram mais/, onde);
      if (DO_MES.test(r)) { assert.deepEqual(recebidos(await ler()), [DEZ], onde); if (resposta === "sim") await diz("sim", hoje); else await toca(diz, ler, resposta, hoje); }
      assert.deepEqual([recebidos(await ler()), await janeiro()], [[DEZ, JAN], 2800], onde);
    });
  // longe do dia do próximo, o mesmo salário dito de novo continua sendo a pergunta de antes
  await comPessoa(5, async ({ diz }) => assert.match(await diz("caiu meu salário de dezembro, 2800", "2026-12-14"), /já está como recebido em dezembro\. Chegaram mais/));
});
