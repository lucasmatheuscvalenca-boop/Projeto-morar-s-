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
  for (const dia of [1, 5]) for (const hoje of ["2026-12-30", "2026-12-31"]) for (const [t, volta] of [...dosDois(2800).map((v) => ["recebi 2800", v]), ...dosDois(2800, "Salário").map((v) => ["recebi 2800 de salário", v]), ["recebi o salário", FORA], ["recebi 2.800 do trabalho", FORA]] as [string, Volta][])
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
