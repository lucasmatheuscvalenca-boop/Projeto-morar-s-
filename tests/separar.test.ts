// Como cada pessoa separa o dinheiro, explicado por ela: os grupos, o que entra em cada um e para onde vai cada ganho.
// Tudo com dados inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { relogioDe } from "./relogio-de";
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

relogioDe("2026-12-17T15:00:00Z"); // as datas daqui são de dezembro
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
    // desde 27/12 ela diz quanto falta da conta, e por que o livre sobe (tests/dinheiro-com-dono.test.ts)
    assert.match(r, /Foi para o \*aluguel\*\. Faltam \*R\$ 300,00\* dele\. Ele já tinha saído do livre, por isso o livre sobe\./);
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

describe("as falhas que o testador achou em 26/12", () => {
  const limpo = () => mutate((d) => { d.bills = []; d.recurring = []; d.incomes = []; d.recurringPaid = []; delete d.separa; delete d.esperando; d.regrasCategoria = []; d.categoriasProprias = []; d.months = []; d.actions = []; ops.ensureMonth(d, MES); });
  beforeEach(async () => { await limpo(); });
  const manda = async (t: string) => (await runText(t, { source: "app" })).reply.replace(/\u00a0/g, " ");
  test("sem vírgula, como no áudio, cada nome é um grupo", () => {
    for (const [t, certo] of [
      ["separo em casa carro e filha", "Casa: | Carro: | Filha:"], ["separo em casa carro filha e lazer", "Casa: | Carro: | Filha: | Lazer:"],
      ["separo em casa trabalho filhos e lazer", "Casa: | Trabalho: | Filhos: | Lazer:"], ["eu separo em mercado casa e carro", "Mercado: | Casa: | Carro:"],
      ["separo em caza carro e filia", "Casa: | Carro: | Filha:"], ["separo em contas da casa carro e lazer", "Casa: | Carro: | Lazer:"],
    ]) assert.equal(grupos(t), certo, t);
    // um nome que o app não conhece ao lado de um que conhece: quem lê melhor decide
    assert.equal(lerSeparacao("separo em casa praia e carro", sabe), null);
    assert.equal(grupos("separo em casa da praia e carro"), "Casa da praia: | Carro:");
    assert.equal(grupos(comoDivisao("casa carro e filha")), "Casa: | Carro: | Filha:");
    assert.equal(grupos(comoDivisao("casa carro filha")), "Casa: | Carro: | Filha:");
    assert.equal(comoDivisao("tudo bem por aí"), "tudo bem por aí");
  });
  test("primeiro o grupo, depois o que entra nele", () => {
    for (const [t, certo] of [
      ["transporte é uber e gasolina", "Transporte: uber, gasolina"], ["o grupo carro é gasolina e oficina", "Carro: gasolina, oficina"],
      ["casa é aluguel e luz, carro é gasolina e seguro", "Casa: aluguel, luz | Carro: gasolina, seguro"], ["casa é aluguel e luz carro é gasolina e seguro", "Casa: aluguel, luz | Carro: gasolina, seguro"],
      ["moradia é aluguel e luz, transporte é uber e gasolina, diversão é cinema e ifood", "Moradia: aluguel, luz | Transporte: uber, gasolina | Diversão: cinema, ifood"],
      ["no carro eu coloco gasolina e seguro", "Carro: gasolina, seguro"], ["carro inclui gasolina, seguro e oficina", "Carro: gasolina, seguro, oficina"],
    ]) assert.equal(grupos(t), certo, t);
    // o que ela gasta, de onde vem o dinheiro, ou um comentário: não é uma explicação
    for (const t of ["meus gastos são mercado, uber e ifood", "minhas contas são aluguel, luz e internet", "meu trabalho é uber e ifood", "em casa tem internet e luz", "no trabalho tem almoço e café"]) assert.equal(lerSeparacao(t, sabe), null, t);
    for (const t of ["mercado é caro e longe", "casa é alugada", "meu trabalho é longe e cansativo", "transporte é uber"]) assert.equal(lerSeparacao(t, sabe), null, t);
  });
  test("comentário não vira grupo: quem lê melhor decide e, sem ninguém, o app pergunta antes", async () => {
    for (const t of ["o plano de saúde é da empresa", "a festa é de criança", "sou diarista, passagem é do serviço", "o carro é da minha filha", "carro é dívida", "trabalho é trabalho", "mercado é essencial né"])
      assert.equal(lerSeparacao(t, { ...sabe, contas: ["Aluguel", "Parcela do carro"] }), null, t);
    assert.equal(lerSeparacao("o presente é pra minha filha", { ...sabe, proprias: ["Filha"], separa: { grupos: ["Filha"], em: "" } }), null);
    const r = await runText("o plano de saúde é da empresa", { source: "app" });
    assert.match(r.reply, /Quer que eu ponha \*Plano de saúde\* no grupo \*Empresa\*/);
    assert.equal((await readDoc()).separa, undefined);
    const sim = r.botoes!.find((b) => b.titulo === "Sim")!.texto;
    assert.match(await manda(sim), /\*Plano de saúde\* agora é \*Empresa\*/);
  });
  test("singular e plural são o mesmo grupo, e “meu” não entra no nome", async () => {
    await manda("cria um grupo crianças");
    await manda("quero um grupo pro meu sítio");
    await manda("cria um grupo meu casamento");
    assert.deepEqual((await readDoc()).separa!.grupos, ["Crianças", "Sítio", "Casamento"]);
    const cat = async (t: string) => { await manda(t); const d = await readDoc(); return categoriaDe(d.bills[d.bills.length - 1], d.regrasCategoria); };
    assert.equal(await cat("gastei 40 com remédio da criança"), "Crianças");
    assert.equal(await cat("gastei 200 com mourão do sítio"), "Sítio");
    assert.equal(await cat("gastei 500 com buffet do casamento"), "Casamento");
  });
  test("fixo e variável, e “o resto”, pegam tudo o que está anotado", async () => {
    await mutate((d) => {
      ops.addRecurring(d, { conta: "Aluguel", tipo: "Fixo", dia: 5, valor: 1200, inicio: MES, fim: null } as never);
      ops.addRecurring(d, { conta: "Academia", tipo: "Fixo", dia: 8, valor: 90, inicio: MES, fim: null } as never);
      ops.addBill(d, { month: MES, conta: "Mercado", dia: 1, valor: 100, pago: true });
      ops.addBill(d, { month: MES, conta: "Coisa sem nome", dia: 1, valor: 10, pago: true });
    });
    const de = async () => { const d = await readDoc(); return [...d.recurring, ...d.bills].map((x) => categoriaDe(x, d.regrasCategoria)); };
    await manda("separo em gastos fixos e variáveis");
    assert.deepEqual(await de(), ["Gastos fixos", "Gastos fixos", "Variáveis", "Variáveis"]);
    // conta nova de todo mês entra no fixo
    await mutate((d) => { ops.addRecurring(d, { conta: "Natação", tipo: "Fixo", dia: 8, valor: 90, inicio: MES, fim: null } as never); });
    assert.equal((await de())[2], "Gastos fixos");
    await manda("separo em casa e o resto");
    assert.deepEqual(await de(), ["Casa", "Resto", "Resto", "Resto", "Resto"]);
    await manda("desfazer");
    assert.deepEqual(await de(), ["Gastos fixos", "Gastos fixos", "Gastos fixos", "Variáveis", "Variáveis"]);
    await limpo();
    await manda("divido em contas da casa e meus gastos");
    assert.deepEqual((await readDoc()).separa!.grupos, ["Casa", "Meus gastos"]);
  });
  test("uma divisão nova toma o lugar da de antes, e o que ela explicou um a um fica", async () => {
    await manda("separo em casa, carro e crianças");
    await manda("uber é do trabalho, não é lazer");
    assert.match(await manda("separo em essencial e vontade"), /No lugar de Casa, Carro e Crianças/);
    const d = await readDoc();
    assert.deepEqual([d.separa!.grupos, categorizarCom("Uber", d.regrasCategoria), categorizarCom("Gasolina", d.regrasCategoria)], [["Essencial", "Vontade", "Trabalho"], "Trabalho", "Essencial"]);
    await manda("desfazer");
    assert.deepEqual((await readDoc()).separa!.grupos, ["Casa", "Carro", "Crianças", "Trabalho"]);
  });
  test("50 30 20 e o destino do décimo terceiro", async () => {
    assert.equal(grupos("eu uso o 50 30 20, essencial, vontade e guardar"), "Essencial: | Vontade: | Guardar:");
    await manda("décimo terceiro é pra dívida");
    const s = (await readDoc()).separa;
    for (const n of ["Décimo terceiro", "13º salário", "13 salário"]) assert.equal(destinoDoGanho(s, n), "dívida", n);
  });
});

describe("ver o dinheiro nos grupos dela", () => {
  beforeEach(async () => { await mutate((d) => { d.bills = []; d.recurring = []; d.incomes = []; d.recurringPaid = []; delete d.separa; d.regrasCategoria = []; d.categoriasProprias = []; d.months = []; ops.ensureMonth(d, MES); }); });
  const anota = async (l: [string, number][]) => { await mutate((d) => { for (const [conta, valor] of l) ops.addBill(d, { month: MES, conta, dia: 1, valor, pago: true, origem: "app" }); }); };
  test("para onde foi meu dinheiro: os grupos primeiro, o resto depois, e a soma bate", async () => {
    await anota([["Uber", 25], ["Mercado", 100.1], ["Farmácia", 40]]);
    await runText("uber é do trabalho, não é lazer", { source: "app" });
    await runText("paguei 60 da natação", { source: "app" });
    await runText("natação é da filha", { source: "app" });
    for (const t of ["para onde foi meu dinheiro?", "pra onde vai o meu dinheiro esse mês", "quanto gastei em cada grupo?"]) {
      const r = (await runText(t, { source: "app" })).reply;
      assert.match(r, /R\$ 225,10/, t);
      assert.match(r, /Do jeito que você separa\*\n[\s\S]*Trabalho: R\$ 25,00[\s\S]*O resto: R\$ 140,10/, t);
      assert.match(r, /Filha: R\$ 60,00[\s\S]*O resto/, t);
    }
  });
  test("sem explicar nada, a mesma pergunta mostra por categoria", async () => {
    await anota([["Mercado", 100]]);
    const r = (await runText("para onde foi o dinheiro?", { source: "app" })).reply;
    assert.match(r, /por categoria\*\nMercado: R\$ 100,00/);
  });
  test("o que paga e é de um grupo dela já diz o grupo", async () => {
    await runText("separo em casa, carro e filha", { source: "app" });
    assert.match((await runText("paguei 60 da natação", { source: "app" })).reply, /Natação \(Filha\)/);
  });
  test("como eu separo", async () => {
    await runText("separo em casa, carro e filha", { source: "app" });
    assert.match((await runText("me mostra como eu separo", { source: "app" })).reply, /Como eu separo os seus gastos/);
  });
});

describe("a segunda rodada do testador, em 26/12", () => {
  const limpo = () => mutate((d) => { d.bills = []; d.recurring = []; d.incomes = []; d.recurringPaid = []; delete d.separa; delete d.esperando; d.regrasCategoria = []; d.categoriasProprias = []; d.months = []; d.actions = []; ops.ensureMonth(d, MES); });
  beforeEach(async () => { await limpo(); });
  const manda = async (t: string) => (await runText(t, { source: "app" })).reply.replace(/\u00a0/g, " ");
  test("um gasto só: pergunta antes, e “sim” ou “não” escritos valem o botão", async () => {
    for (const t of ["meu carro é gasolina", "carro é combustível", "trabalho é gasolina"]) assert.equal(lerSeparacao(t, sabe), null, t);
    assert.match(await manda("transporte é uber"), /Certo: \*Uber\* já entra em \*Transporte\*/);
    assert.match(await manda("meu carro é gasolina"), /Quer que eu ponha \*Gasolina\* no grupo \*Carro\*/);
    // não é de onde vem o dinheiro
    assert.equal((await readDoc()).fontes?.length ?? 0, 0);
    assert.match(await manda("deixa como está"), /fica como está/);
    assert.equal((await readDoc()).separa, undefined);
    await manda("meu carro é gasolina");
    assert.match(await manda("pode sim"), /\*Gasolina\* agora é \*Carro\*/);
    // quem paga o reembolso segue indo para as fontes
    await manda("Empresa Boa Vista é o reembolso de combustível");
    assert.equal((await readDoc()).fontes?.length, 1);
  });
  test("moradia leva o aluguel e a luz, e “o que sobra” é o resto", async () => {
    await mutate((d) => { for (const [conta, valor] of [["Aluguel", 900], ["Luz", 180], ["Ração", 120], ["Parcela do carro", 700]] as const) ops.addRecurring(d, { conta, tipo: "Fixo", dia: 5, valor, inicio: MES, fim: null } as never); });
    const onde = async (n: string) => { const d = await readDoc(); return categoriaDe(d.recurring.find((r) => r.conta === n)!, d.regrasCategoria); };
    await manda("separo em alimentação, moradia e transporte");
    assert.deepEqual([await onde("Aluguel"), await onde("Luz")], ["Moradia", "Moradia"]);
    assert.match(await manda("separo em casa e o que sobrar"), /\*O que sobrar\*: /);
    assert.deepEqual([await onde("Aluguel"), await onde("Ração")], ["Casa", "O que sobrar"]);
    // a conta de todo mês que o app não sabe o que é: pergunta pelo nome
    const r = await runText("separo em essencial e vontade", { source: "app" });
    assert.match(r.reply, /E \*(?:Parcela do carro|Ração)\*, entra em qual\?/);
    const b = r.botoes!.find((x) => x.titulo === "Essencial")!.texto;
    const r2 = await runText(b, { source: "app" });
    assert.match(r2.reply, /agora é \*Essencial\*/);
    if (r2.botoes) await manda(r2.botoes.find((x) => x.titulo === "Deixar à parte")!.texto);
    assert.match([await onde("Parcela do carro"), await onde("Ração")].join(), /Essencial/);
  });
  test("itens sem vírgula, como no áudio, sem quebrar o nome composto", () => {
    for (const [t, certo] of [
      ["carro é gasolina seguro e oficina", "Carro: gasolina, seguro, oficina"], ["beleza é unha cabelo e maquiagem", "Beleza: unha, cabelo, maquiagem"],
      ["trabalho é uber almoço e estacionamento", "Trabalho: uber, almoço, estacionamento"], ["carro é gasolina, seguro do carro e lava jato", "Carro: gasolina, seguro do carro, lava jato"],
      ["trabalho é uber posto ipiranga e almoço", "Trabalho: uber, posto ipiranga, almoço"], ["coloca uber e ifood no grupo trabalho", "Trabalho: uber, ifood"],
      ["gasolina, seguro e oficina são do carro", "Carro: gasolina, seguro, oficina"], ["separo em aluguel mercado e filha", "Aluguel: | Mercado: | Filha:"],
    ]) assert.equal(grupos(t), certo, t);
    assert.equal(grupos("separo assim casa carro roça e escola das crianças", true), "Casa: | Carro: | Roça: | Escola das crianças:");
    assert.equal(grupos("separo em roça casa e carro", true), "Roça: | Casa: | Carro:");
  });
  test("o nome do grupo é o que ela deu, e desfazer diz como ficou", async () => {
    await manda("quero um grupo pros meus estudos");
    await manda("cria um grupo pras minhas plantas");
    await manda("cria um grupo dos meus remédios");
    assert.deepEqual((await readDoc()).separa!.grupos, ["Estudos", "Plantas", "Remédios"]);
    assert.match(await manda("volta como era"), /Seus grupos: \*Estudos, Plantas\*/);
  });
  test("dizer quanto é a conta não paga a conta", async () => {
    await mutate((d) => { for (const [conta, valor] of [["Aluguel", 1300], ["Luz", 180]] as const) ops.addRecurring(d, { conta, tipo: "Fixo", dia: 28, valor, inicio: MES, fim: null } as never); });
    for (const t of ["o aluguel é 1300", "a luz é 180", "o aluguel é 1300 e a luz é 180", "a luz é 190"]) await manda(t);
    const d = await readDoc();
    assert.deepEqual([d.recurringPaid.filter((x) => x.pago).length, d.bills.length], [0, 0]);
    assert.equal(d.recurring.find((r) => r.conta === "Luz")!.valoresMes?.[MES], 190);
    assert.match(await manda("a luz foi 190"), /Paga: \*Luz\*/);
  });
});
