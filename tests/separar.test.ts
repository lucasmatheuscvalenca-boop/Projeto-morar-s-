// Como cada pessoa separa o dinheiro, explicado por ela: os grupos, o que entra em cada um e para onde vai cada ganho.
// Tudo com dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, test } from "node:test";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "separar-")), "dados.json");
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;

import { docFromBackup, docToBackup } from "../src/lib/backup";
import { categoriaDe, categorizarCom } from "../src/lib/categorias";
import { runText } from "../src/lib/commands";
import { todayISO } from "../src/lib/dates";
import { escolherIniciativa } from "../src/lib/iniciativa";
import { getComputed, ops } from "../src/lib/repo";
import { aplicarSeparacao, comoDivisao, destinoDoGanho, gastoComGrupo, lerSeparacao, naOrdemDela, separacaoLida, voltarSeparacao, type DadosSeparar } from "../src/lib/separar";
import { mutate, readDoc } from "../src/lib/store";

const HOJE = todayISO(), MES = HOJE.slice(0, 7);
const sabe = { proprias: [] as string[], contas: ["Aluguel", "Internet", "Seguro do carro"] };
/** só os grupos: "Trabalho: uber" */
const grupos = (t: string, solto = false, s: Parameters<typeof lerSeparacao>[1] = sabe) => {
  const p = lerSeparacao(t, s, solto);
  return p?.tipo === "separar" ? p.grupos.map((g) => `${g.nome}: ${g.itens.join(", ")}`.trim()).join(" | ") || p.ganhos.map((x) => `${x.nome} -> ${x.para}`).join(" | ") : p ? p.tipo : null;
};

describe("entender a explicação", () => {
  const casos: [string, string][] = [
    ["uber é do trabalho, não é lazer", "Trabalho: uber"],
    ["Uber não é lazer, é trabalho", "Trabalho: uber"],
    ["eu separo minhas contas em casa, carro e filha", "Casa: | Carro: | Filha:"],
    ["quero dividir em essencial, vontade e futuro", "Essencial: | Vontade: | Futuro:"],
    ["eu organizo assim: contas de casa, coisas do carro e lazer", "Casa: | Carro: | Lazer:"],
    ["quero separar o que é meu do que é da loja", "Pessoal: | Loja:"],
    ["o aluguel, a luz e a internet são da casa; o seguro e a gasolina são do carro", "Casa: aluguel, luz, internet | Carro: seguro, gasolina"],
    ["cria um grupo chamado carro com gasolina, seguro e oficina", "Carro: gasolina, seguro, oficina"],
    ["quando eu falar oficina é do carro", "Carro: oficina"],
    ["farmácia da minha mãe não é saúde minha, é ajuda pra família", "Ajuda pra família: farmácia da minha mãe"],
    ["muda a categoria do uber para trabalho", "Trabalho: uber"],
    ["coloca a gasolina na categoria trabalho", "Trabalho: gasolina"],
    ["netflix e spotify são lazer", "Lazer: netflix, spotify"],
    ["a comissão é para pagar o aluguel", "Comissão -> aluguel"],
    ["meu salário paga as contas e a comissão eu guardo", "Salário -> contas | Comissão -> guardar"],
    ["o vale é só pra comida", "Vale -> comida"],
    ["como você separa meus gastos?", "ver"],
    ["volta a separar como antes", "tirar"],
  ];
  for (const [frase, certo] of casos) test(frase, () => assert.equal(grupos(frase), certo));
  test("o que não é explicação segue o caminho de sempre", () => {
    for (const t of ["hoje é o aniversário da minha mãe", "a gasolina é cara", "o aluguel é dia 10", "o presente é para minha filha", "deixa o carro na oficina", "passa o cartão no mercado", "coloca o dentista na agenda",
      "netflix é da maria", "a internet é da vivo", "separa um dinheiro para a viagem", "divide a conta com a ana", "a luz é no débito automático", "a academia vai no cartão", "quero organizar minhas finanças",
      "meu salário é para dia 5", "vou separar da minha esposa", "guardo o salário no nubank", "a comissão vai cair na conta", "gasolina 80", "separei 200 para a viagem", "o que é essencial?", "padaria é sempre Mercado", "mercado 45", "paguei a luz"]) {
      assert.equal(lerSeparacao(t, sabe), null, t);
      assert.equal(lerSeparacao(t, sabe, true), null, `solto: ${t}`);
    }
  });
  test("a resposta da pergunta pode ser só os nomes", () => {
    assert.equal(comoDivisao("casa, carro e filha"), "separo em casa, carro e filha");
    for (const t of ["mercado 45", "quanto posso gastar?", "sim", "uber é do trabalho, não é lazer"]) assert.equal(comoDivisao(t), t);
  });
});

describe("arrumar o app", () => {
  const novo = (): DadosSeparar => ({
    bills: [{ id: 1, conta: "Mercado", valor: 300, month: MES }, { id: 2, conta: "Uber", valor: 30, month: MES, categoria: "Transporte" }, { id: 3, conta: "Gasolina", valor: 200, month: MES }, { id: 4, conta: "Presente", valor: 50, month: MES, categoria: "Saúde" }],
    recurring: [{ id: 1, conta: "Aluguel", valor: 1300 }, { id: 2, conta: "Internet", valor: 100 }, { id: 3, conta: "Escola", valor: 500 }],
  });
  const faz = (d: DadosSeparar, t: string) => aplicarSeparacao(d, lerSeparacao(t, { proprias: d.categoriasProprias, contas: d.recurring.map((r) => r.conta), separa: d.separa }, true)!, MES, `${HOJE}T12:00:00Z`);
  const onde = (d: DadosSeparar, conta: string) => categoriaDe([...d.bills, ...d.recurring].find((x) => x.conta === conta)!, d.regrasCategoria);

  test("a divisão traz o que é óbvio de cada grupo e pergunta só do que ficou de fora", () => {
    const d = novo(), r = faz(d, "separo em casa, carro e filha");
    assert.deepEqual(["Aluguel", "Internet", "Gasolina", "Escola", "Uber", "Mercado"].map((x) => onde(d, x)), ["Casa", "Casa", "Carro", "Filha", "Transporte", "Mercado"]);
    assert.deepEqual(d.separa?.grupos, ["Casa", "Carro", "Filha"]);
    assert.match(r.texto, /\*Mercado\*, entra em qual\?/);
    assert.deepEqual(r.botoes?.map((b) => b.titulo), ["Casa", "Carro", "Deixar à parte"]);
    for (const b of r.botoes!) assert.ok(b.titulo.length <= 20 && lerSeparacao(b.texto, { proprias: d.categoriasProprias, separa: d.separa }), b.texto);
  });
  test("o que ela diz vale mais que o que o app supôs, e muda o que já estava anotado", () => {
    const d = novo();
    faz(d, "separo em casa, carro e filha");
    faz(d, "gasolina é do trabalho");
    assert.equal(onde(d, "Gasolina"), "Trabalho");
    faz(d, "uber é do trabalho, não é lazer");
    assert.equal(onde(d, "Uber"), "Trabalho");
    // a categoria escolhida à mão em outro gasto não é mexida
    assert.equal(onde(d, "Presente"), "Saúde");
    // e uma divisão nova não desfaz o que ela já tinha explicado
    faz(d, "separo em casa e carro");
    assert.equal(onde(d, "Gasolina"), "Trabalho");
  });
  test("uma categoria inteira pode ir para um grupo dela", () => {
    const d = novo();
    faz(d, "quero dividir em essencial e vontade");
    assert.deepEqual(["Aluguel", "Mercado", "Uber", "Escola"].map((x) => onde(d, x)), ["Essencial", "Essencial", "Essencial", "Essencial"]);
    assert.equal(categorizarCom("Cinema", d.regrasCategoria), "Vontade");
    assert.equal(categorizarCom("Fatura do cartão", d.regrasCategoria), "Fatura do cartão");
  });
  test("o grupo dito no próprio gasto vence", () => {
    const d = novo();
    faz(d, "separo em casa, carro e trabalho");
    assert.equal(categorizarCom("Gasolina do trabalho", d.regrasCategoria), "Trabalho");
    assert.equal(categorizarCom("Almoço no trabalho", d.regrasCategoria), "Trabalho");
    assert.equal(categorizarCom("Gasolina", d.regrasCategoria), "Carro");
    assert.equal(gastoComGrupo("uber 25 do trabalho", d.categoriasProprias), "gastei 25 com uber do trabalho");
    assert.equal(gastoComGrupo("gastei 25 de uber no trabalho", d.categoriasProprias), "gastei 25 com uber no trabalho");
    assert.equal(gastoComGrupo("almoço 30 no trabalho", undefined), "gastei 30 com almoço no trabalho", "sem grupo nenhum, com um gasto conhecido");
    for (const t of ["uber 25", "recebi 300 do trabalho", "uber 25 do joão"]) assert.equal(gastoComGrupo(t, d.categoriasProprias), t);
  });
  test("voltar atrás devolve tudo como estava", () => {
    const d = novo(), antes = structuredClone(d);
    const r = faz(d, "separo em casa, carro e trabalho");
    voltarSeparacao(d, r.antes);
    assert.deepEqual(d.bills, antes.bills);
    assert.deepEqual([d.separa, d.regrasCategoria, d.categoriasProprias], [undefined, [], []]);
    faz(d, "separo em casa, carro e filha");
    faz(d, "apaga o grupo carro");
    assert.deepEqual(d.separa?.grupos, ["Casa", "Filha"]);
    assert.equal(onde(d, "Gasolina"), "Transporte");
    faz(d, "volta a separar do jeito do app");
    assert.deepEqual([onde(d, "Escola"), d.separa], ["Educação", undefined]);
  });
  test("o que vem de quem lê melhor é limpo antes de entrar", () => {
    assert.equal(separacaoLida({ grupos: [], ganhos: [] }), null);
    assert.equal(separacaoLida({ grupos: [{ nome: "Cartão", itens: ["uber"] }], ganhos: [] }), null);
    const p = separacaoLida({ dividiu: true, grupos: [{ nome: "*casa*", itens: ["Aluguel 1300", "x"] }, { nome: "carro", itens: [] }], ganhos: [{ nome: "comissão", para: "aluguel" }] });
    assert.deepEqual(p, { tipo: "separar", declarou: true, grupos: [{ nome: "Casa", itens: ["aluguel"] }, { nome: "Carro", itens: [] }], ganhos: [{ nome: "Comissão", para: "aluguel" }] });
  });
  test("na tela, os grupos dela vêm primeiro, na ordem dela", () => {
    const l = ["Mercado", "Filha", "Casa"].map((categoria) => ({ categoria }));
    assert.deepEqual(naOrdemDela(l, { grupos: ["Casa", "Filha"], em: "x" }).map((x) => x.categoria), ["Casa", "Filha", "Mercado"]);
    assert.deepEqual(naOrdemDela(l, undefined), l);
    assert.equal(destinoDoGanho({ grupos: [], ganhos: [{ nome: "Comissão", para: "aluguel" }], em: "x" }, "Comissão de vendas"), "aluguel");
  });
});

describe("na conversa", () => {
  const manda = async (t: string) => (await runText(t, { source: "whatsapp" })).reply.replace(/\u00a0/g, " ");
  beforeEach(async () => {
    await mutate((d) => {
      ops.recomecar(d, HOJE);
      delete d.regrasCategoria; delete d.categoriasProprias; delete d.separa;
      d.comecoFeito = "2026-10-01T12:00:00Z"; d.settings.comecoEm = "2026-10-01T12:00:00Z";
      ops.ensureMonth(d, MES);
      d.incomes = [{ id: 1, month: MES, descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 1 }] as never;
      d.recurring = [{ id: 1, conta: "Aluguel", valor: 1200, dia: 28, inicio: "2026-01-01", parcelas: null, ordem: 1 }] as never;
    });
  });
  test("a comissão que é para o aluguel não marca o aluguel como pago, e é lembrada quando cai", async () => {
    assert.match(await manda("a comissão é para pagar o aluguel"), /Comissão → aluguel/);
    assert.equal((await readDoc()).recurringPaid.filter((p) => p.pago).length, 0);
    const r = await manda("recebi 900 de comissão");
    assert.match(r, /vai para: \*aluguel\*/);
    assert.match(r, /\*Aluguel\* \(R\$ 1\.200,00\) ainda está em aberto/);
  });
  test("explica, responde a pergunta, anota no grupo, corrige e desfaz", async () => {
    await manda("mercado 100");
    assert.match(await manda("separo em casa, carro e trabalho"), /\*Mercado\*, entra em qual\?/);
    assert.match(await manda("casa"), /\*Mercado\* agora é \*Casa\*/);
    assert.match(await manda("gasolina 80"), /Gasolina \(Carro\)/);
    assert.match(await manda("uber 25 do trabalho"), /R\$ 25,00.*\(Trabalho\)/);
    await manda("padaria 14");
    assert.match(await manda("isso é do trabalho"), /\*Padaria\* foi para \*Trabalho\*/);
    const m = (await getComputed(HOJE)).c.months.find((x) => x.key === MES)!;
    const total = (c: string) => m.porCategoria.find((g) => g.categoria === c)?.total ?? 0;
    assert.deepEqual([total("Casa"), total("Carro"), total("Trabalho")], [1300, 80, 39]);
    assert.match(await manda("quanto gastei com trabalho esse mês?"), /39,00/);
    assert.match(await manda("o que você sabe de mim?"), /Como eu separo os seus gastos/);
    await manda("volta a separar como antes");
    assert.equal((await readDoc()).separa, undefined);
    await manda("desfazer");
    assert.deepEqual((await readDoc()).separa?.grupos, ["Casa", "Carro", "Trabalho"]);
    // esquecer tudo leva a separação junto, e tem volta
    await manda("esquece tudo que você sabe de mim");
    assert.equal((await readDoc()).separa, undefined);
    await manda("desfazer");
    assert.deepEqual((await readDoc()).separa?.grupos, ["Casa", "Carro", "Trabalho"]);
  });
  test("a pergunta única: a resposta solta, e “deixa como está”", async () => {
    const pergunta = () => mutate((d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), separa: true }; });
    await pergunta();
    assert.match(await manda("casa, carro e filha"), /\*Carro\*/);
    assert.deepEqual((await readDoc()).separa?.grupos, ["Casa", "Carro", "Filha"]);
    await manda("desfazer");
    await pergunta();
    assert.match(await manda("deixa como está"), /fica como está/);
    assert.equal((await readDoc()).esperando, undefined);
  });
  test("vai na cópia de segurança, e “começar do zero” esquece", async () => {
    await manda("separo em casa, carro e filha");
    const d = await readDoc(), copia = JSON.parse(JSON.stringify(docToBackup(d)));
    const volta = docFromBackup(copia, { ...d, separa: undefined, regrasCategoria: undefined, categoriasProprias: undefined });
    assert.deepEqual(volta.separa?.grupos, ["Casa", "Carro", "Filha"]);
    assert.equal(categorizarCom("Gasolina", volta.regrasCategoria), "Carro");
    await mutate((x) => { ops.recomecar(x, HOJE); });
    const z = await readDoc();
    assert.deepEqual([z.separa, z.regrasCategoria], [undefined, []]);
  });
});

describe("a pergunta única", () => {
  const DIA = "2026-12-16"; // quarta
  const as = (h: number) => new Date(`${DIA}T${String(h + 3).padStart(2, "0")}:05:00Z`);
  const base = (extra: any = {}): any => ({
    comecoFeito: "2026-10-01T12:00:00Z", settings: { comecoEm: "2026-10-01T12:00:00Z" }, incomes: [{ id: 1, month: "2026-12", descricao: "Salário", ganho: 2000, dia: 5, status: "Recebido", tipo: "Fixo" }], recurring: [], bills: [], sent: [], cartoes: [], metas: [],
    conversa: [{ de: "voce", texto: "mercado 45", at: "2026-12-16T12:00:00Z", via: "app" }], lembretes: { modo: "2h" },
    atividade: { dias: Object.fromEntries(["10", "11", "12", "13", "14"].map((x) => [`2026-12-${x}`, 2])) }, ...extra,
  });
  const escolhe = (d: any, h: number) => escolherIniciativa(d, { incomes: d.incomes }, DIA, h, as(h));
  test("no fim da tarde, para quem já usa o app, uma vez na vida", () => {
    const i = escolhe(base(), 17);
    assert.equal(i?.chave, "oferta:separa");
    assert.ok(i!.separa!.botoes.length <= 3 && i!.separa!.botoes.every((b) => b.titulo.length <= 20));
    assert.equal(escolhe(base(), 16), null, "antes das 17h, não");
    assert.equal(escolhe(base({ perguntouSepara: "2026-11-01T20:00:00Z" }), 17), null, "já perguntou uma vez");
    assert.equal(escolhe(base({ separa: { grupos: ["Casa"], em: "x" } }), 17), null, "já explicou");
    assert.equal(escolhe(base({ atividade: { dias: { "2026-12-14": 3 } } }), 17), null, "ainda está chegando");
    assert.equal(escolhe(base({ semIniciativa: true }), 17), null, "pediu silêncio");
  });
});
