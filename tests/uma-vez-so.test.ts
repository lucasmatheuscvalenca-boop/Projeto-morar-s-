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
    return fn({ ler: readDoc, diz: (t, hoje = HOJE, volta = FORA) => com(volta, async () => limpo((await runText(t, { source: "whatsapp", today: hoje, hora: 12, agora: new Date(AGORA.getTime() + ++k * 60_000) })).reply)) });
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
