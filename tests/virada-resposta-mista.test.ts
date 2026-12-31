// Quatro respostas que davam baixa no que não devia, ou perguntavam de volta (o revisor, 30/12). "recebi 3000", com a comissão de 800 e a aula
// de 300 em aberto, perguntava "De qual: Aula ou Comissão?". "paguei a luz, a internet só dia 10" pagava as duas, com o Claude no ar ou sem o
// app ter perguntado. "recebi o aluguel e paguei a luz", de quem paga um aluguel e recebe outro, pagava os dois. E "tudo pago menos a luz",
// depois de "Qual muda para dia 10?", mudava a data das que ela já tinha pagado. E, na segunda volta: "o seguro do carro" pagava também a conta
// Carro, "recebi tudo menos o aluguel" recebia o aluguel, e "a internet só dia 20", dito em 1/1, pagava a internet. A pessoa é a de pendente-base.ts: a luz (200, dia 10), a
// internet (100, dia 20) e a comissão (800, dia 22) de dezembro. Na última volta: "o condomínio só pago dia 10" pagava o condomínio, e "não paguei
// o condomínio nem o dentista, só pago dia 10" pagava todas as outras.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

const uma = async (hoje: string, hora: number) => (await import("../src/lib/rodarIniciativa")).rodarIniciativa({ hoje, hora, agora: new Date() });
const pendente = (d: Doc) => { d.incomes.find((i) => i.descricao === "Comissão")!.status = "Pendente"; };
const aula = (d: Doc, valor = 300) => { d.incomes.push(ganho(10, "2026-12", "Aula", valor, 20, "Pendente")); };
const doisAlugueis = (d: Doc) => { d.recurring.push(conta(21, "Aluguel", 1200, 15)); d.incomes.push(ganho(10, "2026-12", "Aluguel", 800, 20, "Pendente")); };
const seguros = (d: Doc) => {
  d.recurring.push(conta(21, "Aluguel", 1200, 15), conta(23, "Seguro", 210, 5), conta(24, "Carro", 950, 8), conta(25, "Casa", 400, 9), conta(26, "Escola", 700, 7), conta(27, "Pedro", 150, 6));
  d.incomes.push(ganho(10, "2026-12", "Loja", 500, 21, "Pendente"));
};
const doMes = (d: Doc) => {
  d.recurring.push(conta(41, "Condomínio", 380, 6), conta(42, "Dentista", 145, 9), conta(43, "Creche", 520, 7), conta(44, "Farmácia", 88, 12));
  d.incomes.push(ganho(45, "2026-12", "Faxina", 260, 21, "Pendente"), ganho(46, "2026-12", "Pensão", 610, 23, "Pendente"));
};
/** 1/1, com a pergunta da virada no ar */
const virada = async (f: Pessoa) => { await f.dia("2027-01-01", 13); assert.ok(await uma("2027-01-01", 13)); await f.dia("2027-01-01", 15); };
const dia28 = (t?: string) => async (f: Pessoa) => { await f.dia("2026-12-28", 12); if (t) await f.diz(t, null, "whatsapp"); };
const TIPOS = {
  contas: [base({ nunca: true, semComissao: true }), virada],
  misto: [base({ nunca: true }), virada],
  recebe: [base({ tudo: true, mexe: (d) => { pendente(d); aula(d); } }), virada],
  /** dois recebimentos do mesmo valor */
  iguais: [base({ tudo: true, mexe: (d) => { pendente(d); aula(d, 800); } }), virada],
  um: [base({ tudo: true, mexe: pendente }), virada],
  aluguel: [base({ nunca: true, semComissao: true, mexe: doisAlugueis }), virada],
  /** 28/12, sem o app ter perguntado */
  comum: [base({ nunca: true }), dia28()],
  comumAluguel: [base({ nunca: true, mexe: doisAlugueis }), dia28()],
  comumSeguro: [base({ nunca: true, semComissao: true, mexe: seguros }), dia28()],
  seguro: [base({ nunca: true, semComissao: true, mexe: seguros }), virada],
  /** o seguro de dezembro já pago: a pergunta de 1/1 não fala dele */
  seguroPago: [base({ nunca: true, semComissao: true, mexe: (d) => { seguros(d); d.recurringPaid.push({ recurringId: 23, month: "2026-12", pago: true, paidAt: "2026-12-05T12:00:00.000Z" } as Doc["recurringPaid"][number]); } }), virada],
  /** a conta é "Seguro do carro", e tem outra, "Carro" */
  comumNome: [base({ nunca: true, semComissao: true, mexe: (d) => { seguros(d); d.recurring.find((r) => r.id === 23)!.conta = "Seguro do carro"; } }), dia28()],
  /** o salário de janeiro é do mesmo valor da comissão de dezembro */
  salario800: [base({ tudo: true, mexe: (d) => { pendente(d); aula(d); for (const i of d.incomes) if (i.descricao === "Salário") i.ganhoManual = 800; } }), virada],
  /** 28/12, com "Chegaram R$ 800,00. De onde veio?" no ar */
  onde: [base({ nunca: true, mexe: (d) => aula(d, 800) }), dia28("caiu 800")],
  /** 1/1, sem o app ter perguntado: dezembro todo pago */
  dia1: [base({ tudo: true }), async (f) => { await f.dia("2027-01-01", 11); }],
  /** 28/12, com "Você já pagou a natação e o judô?" no ar */
  esportes: [base({ tudo: true }), dia28("natação 80 todo dia 26 e judô 60 todo dia 27")],
  /** condomínio, dentista, creche, farmácia, luz e internet em aberto, com a faxina e a pensão por cair */
  mes: [base({ nunca: true, semComissao: true, mexe: doMes }), virada],
  comumMes: [base({ nunca: true, semComissao: true, mexe: doMes }), dia28()],
  /** 2/1, com as de dezembro em aberto e sem a pergunta */
  janeiro: [base({ nunca: true, semComissao: true, mexe: doMes }), async (f) => { await f.dia("2027-01-02", 11); }],
} satisfies Record<string, [(d: Doc) => void, (f: Pessoa) => Promise<void>]>;
/** com o Claude, ele só diria "Combinado.": o que muda é o app que faz */
const COM = { resposta: "Combinado." }, OS_DOIS = [null, COM];
const VARIAVEIS = ["Comissão", "Aula", "Salário", "Faxina", "Pensão"], aluguelQueEntra = (i: { id: number; descricao: string }) => i.descricao === "Aluguel";
const ficou = (d: Doc) => {
  const nome = (id: number) => d.recurring.find((r) => r.id === id)!.conta, ganhos = d.incomes.filter((i) => VARIAVEIS.includes(i.descricao) || aluguelQueEntra(i));
  return {
    pagas: d.recurringPaid.filter((p) => p.pago && p.month >= "2026-11" && !(p.month === "2026-11" && ["Luz", "Internet"].includes(nome(p.recurringId)))).map((p) => `${nome(p.recurringId)} ${p.month.slice(5)}`).sort(),
    dias: Object.fromEntries(Object.entries(d.aindaDevo ?? {}).filter(([k, v]) => k.startsWith("rec:") && v).map(([k, v]) => [nome(Number(k.split(":")[1])), v])),
    caiu: ganhos.filter((i) => i.status === "Recebido" && i.month >= "2026-12" && !(i.descricao === "Salário" && i.month === "2026-12")).map((i) => `${i.descricao} ${i.ganhoManual ?? i.valorSistema}`).sort(),
    falta: ganhos.filter((i) => i.status !== "Recebido" && i.descricao !== "Salário").map((i) => `${i.descricao} ${i.month}-${String(i.dia).padStart(2, "0")}`).sort(),
  };
};
type Ficou = ReturnType<typeof ficou>;
type Tipo = keyof typeof TIPOS;
interface Mais { antes?: string[]; leitores?: (typeof COM | null)[]; canais?: ("whatsapp" | "app")[] }
/** fala, confere o que mudou (e só aquilo), e um "desfazer" volta tudo */
const fica = (tipo: Tipo, falas: string[], muda: Partial<Ficou>, diz: RegExp[] = [], { antes = [], leitores = OS_DOIS, canais = ["whatsapp"] }: Mais = {}) => it(`${tipo}${antes.length ? `, depois de "${antes.join('", "')}"` : ""}: ${falas.map((x) => `"${x}"`).join(", ")}`, async () => {
  for (const fala of falas) for (const canal of canais) for (const claude of leitores) await pessoa(TIPOS[tipo][0], "2026-12-08", async (f) => {
    await TIPOS[tipo][1](f);
    for (const t of antes) await f.diz(t, null, canal);
    const era = ficou(await f.ler()), r = await f.diz(fala, claude, canal), onde = `${fala} (${claude ? "com" : "sem"} o Claude): ${r}`;
    assert.deepEqual(ficou(await f.ler()), { ...era, ...muda }, onde); for (const x of diz) assert.match(r, x, onde);
    if (!Object.keys(muda).length) return;
    assert.match(await f.diz("desfazer", claude, canal), /^Desfeito/, onde); assert.deepEqual(ficou(await f.ler()), era, `desfazer: ${onde}`);
  });
});
const SEM = { leitores: [null] }, APP = { canais: ["app" as const] }, DEZ = "2027-01-10";

describe("\"recebi 3000\", com dois recebimentos menores em aberto: não é nenhum deles", () => {
  fica("recebe", ["recebi 3000", "caiu 3000"], { caiu: ["Salário 3000"] }, [/^Recebido de Salário: R\$ 3\.000,00/], { ...SEM, canais: ["whatsapp", "app"] });
  it("com o Claude, quem responde é ele", () => pessoa(TIPOS.recebe[0], "2026-12-08", async (f) => { await virada(f); assert.equal(await f.diz("recebi 3000", COM, "whatsapp"), "Combinado."); }));
  fica("recebe", ["recebi 800", "caiu 800", "800", "recebi 800,00"], { caiu: ["Comissão 800"], falta: ["Aula 2026-12-20"] }, [/^Recebido de Comissão \(de dezembro\): R\$ 800,00/]);
  fica("recebe", ["recebi 300", "300"], { caiu: ["Aula 300"], falta: ["Comissão 2026-12-22"] }, [/^Recebido de Aula \(de dezembro\): R\$ 300,00/], APP);
  // não dá para saber: a soma dos dois, uma parte de um, o número sozinho, e dois do mesmo valor
  fica("recebe", ["recebi 1100", "recebi 1200", "recebi 500", "3000"], {}, [/^De qual: Aula de dezembro ou Comissão de dezembro\?/]);
  fica("iguais", ["recebi 800", "800"], {}, [/^De qual: /]);
  fica("um", ["recebi 3000"], { caiu: ["Salário 3000"] }, [], SEM);
});

describe("\"paguei a luz, a internet só dia 10\": uma já foi, e a outra ainda vem", () => {
  const LUZ = { pagas: ["Luz 12"], dias: { Internet: DEZ } }, DIZ = [/^Paga: Luz de dezembro 2026/m, /Internet de dezembro fica para 10\/01/];
  fica("contas", ["paguei a luz, a internet só dia 10"], LUZ, DIZ, { canais: ["whatsapp", "app"] });
  fica("misto", ["paguei a luz e a internet só dia 10", "já paguei a luz, mas a internet só dia 10", "a internet só dia 10, a luz já paguei", "Paguei a luz. A internet só dia 10.", "a luz ta paga, a internet eu pago dia 10", "paguei a luz de dezembro, a internet só dia 10 de janeiro"], LUZ, DIZ);
  fica("misto", ["paguei a luz, vou pagar a internet na sexta que vem"], { pagas: ["Luz 12"], dias: { Internet: "2027-01-08" } }, [], SEM);
  fica("misto", ["já paguei todas e a comissão só cai dia 10", "paguei a luz e a internet, a comissão só dia 10"], { pagas: ["Internet 12", "Luz 12"], falta: ["Comissão 2027-01-10"] }, [/Passei para 10 de janeiro:\n• Comissão/]);
  fica("misto", ["a comissão caiu, a luz só dia 10"], { caiu: ["Comissão 800"], falta: [], dias: { Luz: DEZ } }, [], APP);
  fica("esportes", ["paguei a natação, o judô só dia 30"], { pagas: ["Internet 12", "Luz 12", "Natação 12"], dias: { "Judô": "2026-12-30" } }, [/^Paga: Natação/m, /Judô de dezembro fica para 30\/12/], { canais: ["whatsapp", "app"] });
  // sem o app ter perguntado
  fica("comum", ["paguei a luz, a internet só dia 10", "paguei a luz e a internet só dia 10", "paguei a luz. a internet só dia 10"], LUZ, [/^Paga: Luz/m, /Internet de dezembro fica para 10\/01/]);
  fica("comum", ["paguei a luz, a internet só na quarta", "já paguei a luz, a internet eu pago dia 30"], { pagas: ["Luz 12"], dias: { Internet: "2026-12-30" } }, [], APP);
  fica("comum", ["paguei a luz e a internet, a comissão só cai dia 30"], { pagas: ["Internet 12", "Luz 12"], falta: ["Comissão 2026-12-30"] });
  // sem certeza, pergunta qual, e não marca
  fica("contas", ["a luz caiu, a internet só dia 10"], {}, [/^Qual: Luz de dezembro ou Internet de dezembro\?/], SEM);
  fica("comumAluguel", ["paguei a luz, o aluguel só dia 10"], {}, [/^Qual: /], SEM);
  fica("comumAluguel", ["paguei a luz, o aluguel só dia 10"], {}, [/^Combinado\.$/], { leitores: [COM] });
});

describe("\"recebi o aluguel e paguei a luz\", de quem paga um aluguel e recebe outro", () => {
  const RECEBI = { pagas: ["Luz 12"], caiu: ["Aluguel 800"], falta: [] };
  fica("aluguel", ["recebi o aluguel e paguei a luz"], RECEBI, [/^Paga: Luz de dezembro/m, /^Recebido de Aluguel \(de dezembro\): R\$ 800,00/m], { canais: ["whatsapp", "app"] });
  fica("aluguel", ["paguei a luz e recebi o aluguel", "recebi o aluguel, paguei a luz", "o aluguel caiu e a luz foi paga"], RECEBI);
  fica("aluguel", ["recebi o aluguel e paguei a luz e a internet"], { ...RECEBI, pagas: ["Internet 12", "Luz 12"] });
  fica("aluguel", ["paguei o aluguel e recebi o aluguel"], { pagas: ["Aluguel 12"], caiu: ["Aluguel 800"], falta: [] }, [], SEM);
  fica("aluguel", ["recebi o aluguel, a luz só dia 10"], { caiu: ["Aluguel 800"], falta: [], dias: { Luz: DEZ } });
  fica("comumAluguel", ["recebi o aluguel e paguei a luz"], { ...RECEBI, falta: ["Comissão 2026-12-22"] }, [], SEM);
});

describe("\"tudo pago menos a luz\", depois de \"Qual muda para dia 10?\": as outras já foram, e a luz é que falta", () => {
  const FALTA = { pagas: ["Internet 12"], dias: { Luz: DEZ } }, DIZ = [/^Paga: Internet de dezembro/m, /Luz de dezembro fica para 10\/01/];
  fica("contas", ["tudo pago menos a luz"], FALTA, DIZ, { antes: ["vou pagar dia 10"], canais: ["whatsapp", "app"] });
  fica("contas", ["todas pagas menos a luz", "já paguei tudo, menos a luz", "paguei todas exceto a luz"], FALTA, DIZ, { antes: ["vou pagar dia 10"] });
  // a comissão, que ela não disse, fica como estava
  fica("misto", ["tudo pago menos a luz"], FALTA, DIZ, { antes: ["dia 10"] });
  fica("recebe", ["já caiu tudo menos a aula"], { caiu: ["Comissão 800"], falta: ["Aula 2027-01-10"] }, [], { antes: ["só recebo dia 10"] });
  // sem dizer que pagou, são as outras que mudam, como antes
  fica("contas", ["tudo menos a luz", "todas menos a luz"], { dias: { Internet: DEZ } }, [/Internet de dezembro fica para 10\/01/], { antes: ["vou pagar dia 10"] });
});

describe("\"o seguro do carro\", de quem tem as contas Seguro e Carro: é só o seguro", () => {
  const SEGURO = { pagas: ["Seguro 12"], dias: { Internet: DEZ } };
  for (const tipo of ["comumSeguro", "seguro"] as const) {
    fica(tipo, ["paguei o seguro do carro, a internet só dia 10"], SEGURO, [/^Paga: Seguro/m, /Internet de dezembro fica para 10\/01/], { canais: ["whatsapp", "app"] });
    fica(tipo, ["a internet só dia 10, o seguro do carro já paguei"], SEGURO);
    fica(tipo, ["paguei a escola do Pedro, a internet só dia 10"], { ...SEGURO, pagas: ["Escola 12"] });
    fica(tipo, ["paguei a luz da casa, a internet só dia 10"], { ...SEGURO, pagas: ["Luz 12"] });
    fica(tipo, ["paguei o aluguel da loja, a internet só dia 10"], { ...SEGURO, pagas: ["Aluguel 12"] });
    fica(tipo, ["paguei o carro, o seguro do carro só dia 10"], { pagas: ["Carro 12"], dias: { Seguro: DEZ } });
    fica(tipo, ["paguei o seguro, o carro só dia 10"], { pagas: ["Seguro 12"], dias: { Carro: DEZ } });
  }
  fica("seguro", ["paguei o seguro do carro", "paguei o seguro de dezembro do carro"], { pagas: ["Seguro 12"] });
  fica("seguro", ["paguei o seguro e o carro"], { pagas: ["Carro 12", "Seguro 12"] });
  fica("seguroPago", ["paguei o seguro do carro, a internet só dia 10"], { pagas: ["Seguro 01", "Seguro 12"], dias: { Internet: DEZ } });
  // o nome da conta é esse
  fica("comumNome", ["paguei o seguro do carro, a internet só dia 10"], { ...SEGURO, pagas: ["Seguro do carro 12"] });
  fica("comumNome", ["paguei o carro, o seguro do carro só dia 10"], { pagas: ["Carro 12"], dias: { "Seguro do carro": DEZ } });
});

describe("\"recebi tudo menos o aluguel\", de quem paga um aluguel e recebe outro: é o que ela recebe que falta", () => {
  for (const tipo of ["aluguel", "comumAluguel"] as const) fica(tipo, ["recebi tudo menos o aluguel", "caiu tudo, menos o aluguel"], {});
  it("na pergunta de 1/1, com a comissão no meio, só a comissão caiu", () => pessoa((d) => { base({ nunca: true, mexe: doisAlugueis })(d); }, "2026-12-08", async (f) => {
    await virada(f); await f.diz("recebi tudo menos o aluguel", null, "whatsapp");
    const x = ficou(await f.ler()); assert.deepEqual([x.pagas, x.caiu, x.falta, x.dias], [[], ["Comissão 800"], ["Aluguel 2026-12-20"], {}]);
  }));
  fica("aluguel", ["paguei tudo menos o aluguel"], { pagas: ["Internet 12", "Luz 12"] }, [/Aluguel de dezembro segue em aberto/]);
});

describe("a pergunta que já estava no ar (\"De onde veio?\") continua", () => {
  for (const [fala, muda] of [["paguei a luz, a internet só dia 10", { pagas: ["Luz 12"], dias: { Internet: DEZ } }], ["paguei a luz, a internet só dia 28", {}]] as const) for (const claude of OS_DOIS)
    it(`"${fala}" (${claude ? "com" : "sem"} o Claude), e depois "aula"`, () => pessoa(TIPOS.onde[0], "2026-12-08", async (f) => {
      await TIPOS.onde[1](f);
      const era = ficou(await f.ler()), r = await f.diz(fala, claude, "whatsapp");
      assert.deepEqual(ficou(await f.ler()), { ...era, ...muda }, r); assert.match(r, /Ainda não anotei os R\$ 800,00/);
      await f.diz("aula", claude, "whatsapp");
      assert.deepEqual(ficou(await f.ler()), { ...era, ...muda, caiu: ["Aula 800"], falta: ["Comissão 2026-12-22"] });
    }));
});

describe("\"só dia N\" é sempre o que vem: a segunda conta nunca sai paga", () => {
  const proximo = (hoje: string, n: number) => { const d = new Date(`${hoje}T12:00:00Z`); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDate() !== n); return d.toISOString().slice(0, 10); };
  for (const [hoje, meses] of [["2026-12-28", []], ["2027-01-01", []], ["2027-01-07", []], ["2027-02-28", ["2027-01"]], ["2027-03-31", ["2027-01", "2027-02"]]] as [string, string[]][])
    it(`em ${hoje}, do dia 1 ao 31`, () => pessoa(base({ tudo: true }), "2026-12-08", async (f) => {
      for (const m of meses) await f.vive(m);
      await f.dia(hoje, 11);
      const mes = hoje.slice(0, 7);
      if (mes === "2026-12") await f.muda((d) => { d.recurringPaid = d.recurringPaid.filter((p) => p.month !== mes); });
      const paga = (d: Doc, id: number) => d.recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago), comeco = await f.ler();
      for (let n = 1; n <= 31; n++) for (const claude of OS_DOIS) {
        await f.muda((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (!(k in comeco)) delete d[k]; Object.assign(d, structuredClone(comeco)); });
        const r = await f.diz(`paguei a luz, a internet só dia ${n}`, claude, "whatsapp"), d = await f.ler(), onde = `dia ${n}, ${claude ? "com" : "sem"} o Claude: ${r}`;
        assert.equal(paga(d, 12), false, onde);
        // o próprio dia: não dá para saber, e pergunta. O dia 20 já é o da internet
        if (n === Number(hoje.slice(8))) { assert.equal(paga(d, 11), false, onde); assert.match(r, claude ? /^Combinado\.$/ : /^Qual: Luz ou Internet\?/, onde); continue; }
        assert.equal(paga(d, 11), true, onde);
        assert.equal(d.aindaDevo?.[`rec:12:${mes}`] ?? `${mes}-20`, proximo(hoje, n), onde);
      }
    }));
  // na dúvida, pergunta: o dia que passou depois do dia em que ela pagou, e o pedaço que o app não lê
  for (const fala of ["paguei a luz dia 10 e a internet só dia 15", "paguei a luz na quarta e a internet só na sexta", "paguei a luz do próximo mês, a internet só dia 20", "paguei a luz, a internet vence todo dia 20"]) {
    fica("comum", [fala], {}, [/^Qual: Luz ou Internet\?/], SEM);
    fica("comum", [fala], {}, [/^Combinado\.$/], { leitores: [COM] });
  }
  fica("comum", ["paguei o cartão, a internet só dia 20", "paguei a luz 137,45, a internet só dia 20"], {});
  // o que não muda nada na frase
  fica("comum", ["bom dia, paguei a luz, a internet só dia 20", "paguei a luz agora, a internet só dia 20", "pguei a luz, a internet só dia 20", "paguei a luz de dezembro, a internet só dia 20", "paguei a luz deste mês, a internet só dia 20", "paguei a luz\na internet só dia 20"], { pagas: ["Luz 12"], dias: { Internet: "2027-01-20" } });
  fica("comum", ["paguei a luz de janeiro, a internet só dia 20"], { pagas: ["Luz 01"], dias: { Internet: "2027-01-20" } });
});

describe("\"só falta a internet\", \"depois eu pago a internet\", \"ficou pra dia 20\"", () => {
  const FALTAM = ["paguei a luz, só falta a internet", "paguei a luz, falta a internet", "paguei a luz, depois eu pago a internet", "paguei a luz, mais tarde pago a internet", "paguei a luz, a internet só depois", "paguei a luz, a internet fica pra depois"];
  fica("comum", FALTAM, { pagas: ["Luz 12"] }, [/^Paga: Luz/m, /Internet de dezembro segue em aberto/]);
  fica("contas", FALTAM, { pagas: ["Luz 12"] }, [/^Paga: Luz de dezembro/m, /Internet de dezembro segue em aberto/]);
  fica("comum", ["paguei a luz, falta a internet, dia 30", "paguei a luz e não paguei a internet, só dia 30"], { pagas: ["Luz 12"], dias: { Internet: "2026-12-30" } });
  fica("dia1", FALTAM.slice(0, 3), { pagas: ["Internet 12", "Luz 01", "Luz 12"] });
  for (const tipo of ["comum", "contas"] as const) for (const claude of OS_DOIS) it(`${tipo}: "paguei a luz e a internet ficou pra dia 20" (${claude ? "com" : "sem"} o Claude), e o vencimento da luz não muda`, () => pessoa(TIPOS[tipo][0], "2026-12-08", async (f) => {
    await TIPOS[tipo][1](f);
    const era = ficou(await f.ler()), r = await f.diz("paguei a luz e a internet ficou pra dia 20", claude, "whatsapp"), d = await f.ler();
    assert.deepEqual(ficou(d), { ...era, pagas: ["Luz 12"], dias: { Internet: "2027-01-20" } }, r); assert.deepEqual(d.recurring.map((x) => x.dia), [10, 20], r);
  }));
});

describe("\"recebi 800\", com a comissão de 800 na pergunta e o salário do mês também de 800", () => {
  fica("salario800", ["recebi 800", "800", "caiu 800"], {}, [/^De qual: Aula de dezembro ou Comissão de dezembro\?/], { canais: ["whatsapp", "app"] });
  fica("salario800", ["recebi 300"], { caiu: ["Aula 300"], falta: ["Comissão 2026-12-22"] });
  fica("salario800", ["recebi 800 da comissão"], { caiu: ["Comissão 800"], falta: ["Aula 2026-12-20"] });
});

describe("as que já valiam continuam iguais", () => {
  it("quem ainda não tem conta nenhuma", () => pessoa((d) => { TIPOS.comum[0](d); d.recurring = []; d.incomes = []; d.bills = []; }, "2026-12-28", async (f) => { for (const claude of OS_DOIS) assert.ok(await f.diz("paguei a luz, a internet só dia 10", claude, "whatsapp")); }));
  const AS_DUAS = { pagas: ["Internet 12", "Luz 12"] };
  fica("contas", ["paguei a luz e a internet", "já paguei todas", "paguei tudo dia 10"], AS_DUAS);
  fica("contas", ["paguei a luz só dia 10", "paguei a luz"], { pagas: ["Luz 12"] });
  fica("contas", ["a internet só dia 10"], { dias: { Internet: DEZ } });
  fica("contas", ["tudo pago menos a luz"], { pagas: ["Internet 12"] }, [/Luz de dezembro segue em aberto/]);
  // o dia que já passou é o de quando ela pagou
  fica("comum", ["paguei a luz dia 10 e a internet dia 15", "paguei a luz na quarta e a internet na sexta", "paguei a luz e a internet"], AS_DUAS);
  fica("comum", ["paguei a luz e depois paguei a internet"], AS_DUAS, [], SEM);
  fica("comum", ["não paguei a luz, só dia 30", "não paguei a luz, a internet só dia 30"], {}, [/^Certo: Luz de dezembro segue em aberto/], SEM);
  // ela não disse que pagou nada: não há o que perguntar
  for (const [fala, diz] of [["o salário não caiu, minha chefe disse que só dia 8", /^Salário de janeiro: R\$ 3\.000,00, dia 8/], ["a internet vence dia 15 e a academia dia 18", /^Contas em aberto/]] as const)
    it(`contas, sem o Claude: "${fala}"`, () => pessoa(TIPOS.contas[0], "2026-12-08", async (f) => { await virada(f); assert.match(await f.diz(fala, null, "whatsapp"), diz); }));
  fica("aluguel", ["paguei o aluguel e a luz"], { pagas: ["Aluguel 12", "Luz 12"] });
  fica("aluguel", ["recebi o aluguel"], { caiu: ["Aluguel 800"], falta: [] });
});

describe("sem vírgula, e com \"falta\": o que ela disse que pagou não fica em aberto, nem muda de dia", () => {
  const DUAS = { pagas: ["Internet 12", "Luz 12"] }, SO_A_ESCOLA = [/Escola de dezembro segue em aberto/, /^(?![^]*Internet de dezembro segue)/];
  fica("seguro", ["paguei a luz e a internet só falta a escola", "já paguei a luz e a internet só falta pagar a escola", "paguei a luz e a internet falta a escola", "paguei a luz, a internet, falta a escola"], DUAS, SO_A_ESCOLA);
  fica("seguro", ["paguei a escola, falta a luz e a internet", "paguei a escola, faltam a luz e a internet", "falta a luz e a internet, paguei a escola"], { pagas: ["Escola 12"] }, [/Luz de dezembro/, /Internet de dezembro/, /segue/]);
  fica("contas", ["paguei a luz falta a internet"], { pagas: ["Luz 12"] }, [/Internet de dezembro segue em aberto/]);
  fica("aluguel", ["recebi o aluguel, falta a luz e a internet"], { caiu: ["Aluguel 800"], falta: [] });
  fica("aluguel", ["tudo pago, falta o aluguel"], DUAS, [/Aluguel de dezembro segue em aberto, R\$ 1\.200,00/]);
  fica("seguro", ["paguei a luz e a internet só falta a escola dia 10", "paguei a luz e a internet, falta a escola só dia 10", "paguei a luz e a internet, só falta pagar a escola dia 10"], { ...DUAS, dias: { Escola: DEZ } });
  // dois nomes no mesmo pedaço é vírgula que faltou: a internet, que ela pagou, ia junto para o dia 10
  const JUNTAS = ["paguei a luz e a internet a escola só dia 10", "paguei a luz e a internet só a escola dia 10", "paguei a luz e a internet a escola só depois", "paguei a luz e a internet amanhã pago a escola", "paguei a luz e a internet vou pagar a escola dia 10", "paguei a luz e a internet a escola ficou pra dia 10"];
  for (const tipo of ["seguro", "comumSeguro"] as const) { fica(tipo, JUNTAS, {}, [/^Qual: /], SEM); fica(tipo, JUNTAS, {}, [/^Combinado\.$/], { leitores: [COM] }); }
  fica("seguro", ["paguei a luz e a internet\na escola só dia 10"], { ...DUAS, dias: { Escola: DEZ } });
});

describe("sem vírgula, do lado do que foi pago: a conta que falta não leva baixa junto", () => {
  // a escola é da que falta, ou do dia 10: não dá para saber, e ela não é paga
  const JUNTAS = ["falta a internet e a escola paguei a luz", "falta a internet e a escola a luz já paguei", "só falta o carro e a escola já paguei a luz e a internet", "a internet só dia 10 e a escola paguei a luz", "paguei a luz a internet e a escola só dia 10", "paguei a luz o carro e a escola eu pago dia 10", "paguei a luz a internet e a escola só depois"];
  for (const tipo of ["seguro", "comumSeguro"] as const) { fica(tipo, JUNTAS, {}, [/^Qual: /], SEM); fica(tipo, JUNTAS, {}, [/^Combinado\.$/], { leitores: [COM] }); }
  // aqui dá para saber
  const DUAS = { pagas: ["Internet 12", "Luz 12"] };
  fica("seguro", ["paguei a luz a internet, a escola só dia 10", "a luz e a internet já paguei e a escola só dia 10", "a escola só dia 10, paguei a luz a internet"], { ...DUAS, dias: { Escola: DEZ } });
  fica("seguro", ["paguei a luz a internet e só falta a escola", "falta a escola, paguei a luz a internet", "falta a escola e já paguei a luz e a internet"], DUAS, [/Escola de dezembro segue em aberto/]);
});

describe("a conta entre a que foi paga e a que falta: é da lista dela, ou pergunta", () => {
  // a pergunta da virada no ar: já era lido, e tinha passado a perguntar
  const DUAS = { pagas: ["Internet 12", "Luz 12"] }, UMA = { pagas: ["Luz 12"] }, FALTA_A_ESCOLA = [/Escola de dezembro segue em aberto/], FALTAM = [/Internet de dezembro/, /Escola de dezembro/, /segue/];
  fica("seguro", ["falta a escola, a luz e a internet já paguei", "só falta a escola, a luz e a internet já paguei", "paguei a luz e a internet ontem, falta a escola", "paguei a luz e a internet ontem, só falta a escola", "paguei a luz e a internet hoje só falta a escola"], DUAS, FALTA_A_ESCOLA);
  fica("seguro", ["falta a internet, a escola, paguei a luz", "falta a internet e a escola e já paguei a luz", "paguei a luz hoje, a internet e a escola faltam", "a luz já paguei, a internet e a escola falta", "paguei a luz mas a internet e a escola falta", "paguei a luz falta a internet a escola"], UMA, FALTAM);
  fica("aluguel", ["paguei a luz, o aluguel ainda falta", "falta o aluguel, a luz já paguei"], UMA, [/Aluguel de dezembro segue em aberto, R\$ 1\.200,00/]);
  fica("seguro", ["a luz já paguei, a internet e a escola só dia 10"], { ...UMA, dias: { Internet: DEZ, Escola: DEZ } });
  fica("seguro", ["paguei a luz e a internet ontem, a escola só dia 10", "paguei a luz e a internet ontem e a escola só dia 10"], { ...DUAS, dias: { Escola: DEZ } });
  // o que caiu não é conta: o seguro não é da loja que caiu, e não leva baixa
  fica("seguro", ["a loja caiu e a luz, a internet falta"], {}, [/Luz de dezembro/, /Internet de dezembro/, /segue/]);
  // pode ser dos dois lados: não paga o que ela não disse
  const DOS_DOIS = ["a luz já paguei e a internet, a escola só dia 10", "a luz já paguei a internet, a escola só dia 10"];
  fica("seguro", [...DOS_DOIS, "paguei a luz\na internet, a escola só dia 10"], {}, [/^Qual: /], SEM);
  fica("seguro", DOS_DOIS, {}, [/^Combinado\.$/], { leitores: [COM] });
  // duas coisas no mesmo pedaço, com o que entrou: a luz e a internet são do dia 10
  fica("aluguel", ["a luz e a internet eu pago dia 10 recebi o aluguel"], {}, [/^Qual: /], SEM);
  it("muitos espaços seguidos não travam a leitura", async () => {
    const { pagouEVem } = await import("../src/lib/iniciativa"), doc = { recurring: [conta(11, "Luz", 200, 10), conta(12, "Internet", 100, 20)], incomes: [], bills: [] }, t = performance.now();
    assert.ok(pagouEVem(`paguei a luz${" ".repeat(100_000)}, a internet só dia 30`, doc, "2026-12-28"));
    assert.ok(performance.now() - t < 1_000, `levou ${Math.round(performance.now() - t)} ms`);
  });
});

describe("\"só pago dia 10\": ela ainda vai pagar, e nada é marcado como pago", () => {
  const COND = { dias: { "Condomínio": DEZ } }, DOIS = { dias: { "Condomínio": DEZ, Dentista: DEZ } }, segue = (x: string) => new RegExp(`${x} de dezembro segue em aberto`);
  // a tabela do pedido, com a pergunta da virada no ar
  fica("mes", ["o condomínio só pago dia 10"], COND, [/^Certo: Condomínio de dezembro fica para 10\/01/], { canais: ["whatsapp", "app"] });
  fica("mes", ["o condomínio e o dentista só pago dia 10, a creche falta"], DOIS, [segue("Creche")]);
  fica("mes", ["só pago dia 10 o condomínio, e a creche falta", "o condomínio só pago dia 10 e a creche falta"], COND, [segue("Creche")]);
  fica("mes", ["falta o condomínio, a creche eu pago dia 10"], { dias: { Creche: DEZ } }, [segue("Condomínio")]);
  fica("mes", ["não paguei o condomínio nem o dentista, só pago dia 10", "nao paguei o condominio nem o dentista so pago dia 10", "o condomínio e o dentista não foram pagos, só pago dia 10", "nem o condomínio nem o dentista, só pago dia 10"], DOIS, [/^(?![^]*(?:Paga|Creche|Luz|Farmácia|Internet) )/], { canais: ["whatsapp", "app"] });
  fica("mes", ["ainda não paguei o condomínio\no dentista só pago dia 10"], { dias: { Dentista: DEZ } }, [segue("Condomínio")]);
  fica("mes", ["o condomínio só pago dia 10, a creche dia 12"], { dias: { "Condomínio": DEZ, Creche: "2027-01-12" } });
  fica("mes", ["o condomínio eu pago amanhã e a creche falta"], { dias: { "Condomínio": "2027-01-02" } }, [segue("Creche")]);
  // o app não perguntou nada, com o Claude e sem ele
  fica("comumMes", ["o condomínio só pago dia 10", "o condomínio, só pago dia 10", "dia 10 eu pago o condomínio"], COND, [/^Certo: Condomínio de dezembro fica para 10\/01/]);
  fica("comumMes", ["falta o condomínio, a creche eu pago dia 10"], { dias: { Creche: DEZ } }, [segue("Condomínio")]);
  fica("comumMes", ["o condomínio só pago dia 10, a creche dia 12"], { dias: { "Condomínio": DEZ, Creche: "2027-01-12" } });
  fica("comumMes", ["paguei a creche mas o dentista e a farmácia não"], { pagas: ["Creche 12"] }, [segue("Dentista"), segue("Farmácia")]);
  fica("comumMes", ["ainda não paguei o condomínio e o dentista\na farmácia já paguei"], { pagas: ["Farmácia 12"] }, [segue("Condomínio"), segue("Dentista")]);

  // os outros jeitos de dizer, com um, dois e três nomes
  for (const tipo of ["mes", "comumMes"] as const) {
    fica(tipo, ["o condomínio só vou pagar dia 10", "o condomínio só consigo pagar dia 10", "o condomínio dá pra pagar só dia 10", "o condomínio pago só dia 10", "o condomínio a gente só paga dia 10", "só pago 10/01 o condomínio", "o condomínio deixei pra pagar dia 10", "não paguei o condomínio, só pago dia 10", "o condomínio não foi pago, só pago dia 10", "não, o condomínio só pago dia 10"], COND, [], SEM);
    fica(tipo, ["o condomínio e o dentista só pago dia 10", "só pago o condomínio e o dentista dia 10", "só pago dia 10: condomínio e dentista", "condomínio\ndentista\nsó pago dia 10"], DOIS, [], SEM);
    fica(tipo, ["o condomínio, o dentista e a creche só pago dia 10", "só pago dia 10 o condomínio, o dentista e a creche", "não paguei o condomínio, nem o dentista, nem a creche. só pago dia 10"], { dias: { ...DOIS.dias, Creche: DEZ } }, [], SEM);
    fica(tipo, ["o condomínio e o dentista só pago amanhã", "amanhã eu pago o condomínio e o dentista"], { dias: Object.fromEntries(["Condomínio", "Dentista"].map((x) => [x, tipo === "mes" ? "2027-01-02" : "2026-12-29"])) }, [], SEM);
    fica(tipo, ["o condomínio só pago quando cair o salário", "o condomínio só pago quando receber", "depois eu pago o condomínio", "o condomínio só pago se cair a faxina"], {}, [segue("Condomínio")], SEM);
    fica(tipo, ["o condomínio só pago quando cair o salário, a farmácia já paguei"], { pagas: ["Farmácia 12"] }, [segue("Condomínio")], SEM);
    fica(tipo, ["a faxina só recebo dia 10 e o condomínio só pago dia 10"], { ...COND, falta: ["Faxina 2027-01-10", "Pensão 2026-12-23"] }, [], SEM);
    fica(tipo, ["não paguei a farmácia, só pago dia 10, o condomínio e o dentista dia 12"], { dias: { "Farmácia": DEZ, "Condomínio": "2027-01-12", Dentista: "2027-01-12" } }, [], SEM);
    // não dá para saber o dia, ou de qual: não marca nada
    fica(tipo, ["o condomínio eu pago hoje", "o condomínio só pago depois do dia 10", "o condomínio só pago mais pra frente", "metade do condomínio só pago dia 10", "não pago mais o condomínio", "condomínio não pago", "a pensão eu pago dia 10", "o condomínio eu pago"], {}, [/^(?!Paga)/], SEM);
  }
  // "tudo" e "as outras" são as da pergunta
  const SEIS = Object.fromEntries(["Condomínio", "Creche", "Dentista", "Farmácia", "Internet", "Luz"].map((x) => [x, DEZ])), CINCO = ["Creche 12", "Dentista 12", "Farmácia 12", "Internet 12", "Luz 12"];
  fica("mes", ["tudo só pago dia 10", "as contas só pago dia 10", "não paguei nada, só pago dia 10"], { dias: SEIS });
  fica("mes", ["tudo pago menos o condomínio, só pago dia 10", "paguei tudo, só o condomínio que pago dia 10", "já paguei as outras, o condomínio só pago dia 10", "sim, menos o condomínio que só pago dia 10", "todas menos o condomínio, esse eu só pago dia 10"], { pagas: CINCO, ...COND });
  fica("mes", ["tudo pago menos o condomínio", "não paguei o condomínio, já paguei as outras"], { pagas: CINCO }, [segue("Condomínio")]);
  fica("comumMes", ["tudo pago menos o condomínio", "tudo pago menos o condomínio, só pago dia 10", "sim, menos o condomínio que só pago dia 10", "as contas só pago dia 10"], {}, [/^(?!Paga)/], SEM);
});

describe("o \"pago\" do que já foi continua dando baixa", () => {
  const PAGA = { pagas: ["Condomínio 12"] };
  // 28/12, e o dia 10 de dezembro já passou. Na virada, a conta é a de dezembro
  for (const tipo of ["mes", "comumMes"] as const) fica(tipo, ["condomínio pago dia 10", "o condomínio foi pago dia 10", "o condomínio só paguei dia 10", "condomínio pago", "o condomínio já tá pago", "só pago o condomínio"], PAGA, [/^Paga: Condomínio/], SEM);
  fica("mes", ["o condomínio pago dia 30", "o condomínio eu paguei, a creche falta"], PAGA, [/^Paga: Condomínio/]);
  for (const tipo of ["mes", "comumMes"] as const) fica(tipo, ["condomínio pago dia 5, dentista só pago dia 10"], { ...PAGA, dias: { Dentista: DEZ } });
  // o dia 30 ainda vem, e dava baixa na de novembro
  fica("comumMes", ["condomínio pago dia 30", "pago o condomínio dia 30"], { dias: { "Condomínio": "2026-12-30" } }, [], SEM);
  fica("mes", ["só pago o condomínio, falta a creche"], PAGA, [/Creche de dezembro segue em aberto/]);
  fica("mes", ["só pago o condomínio, falta a creche dia 10"], { ...PAGA, dias: { Creche: DEZ } });
  // com o valor, e todo mês: é o cadastro da conta
  it("\"eu pago 120 de internet todo mês\" muda o valor da conta", async () => {
    for (const tipo of ["mes", "comumMes"] as const) for (const fala of ["eu pago 120 de internet todo mês", "agora eu pago 120 de internet"]) await pessoa(TIPOS[tipo][0], "2026-12-08", async (f) => {
      await TIPOS[tipo][1](f); await f.diz(fala, null, "whatsapp");
      const d = await f.ler(); assert.equal(d.recurring.find((r) => r.conta === "Internet")!.valor, 120, fala); assert.deepEqual(ficou(d).pagas, [], fala);
    });
  });
});

describe("\"pago dia 30\", dito no começo de janeiro: foi no dia 30 que passou", () => {
  const COND = { pagas: ["Condomínio 12"] };
  fica("janeiro", ["o condomínio pago dia 30", "o condomínio paga dia 28", "o condomínio de dezembro pago dia 30"], COND, [/^Paga: Condomínio/], SEM);
  fica("janeiro", ["condomínio pago dia 30, o dentista só pago dia 10"], { ...COND, dias: { Dentista: DEZ } }, [], SEM);
  // com o Claude, quem lê é ele
  fica("janeiro", ["o condomínio pago dia 30"], {}, [/^Combinado\.$/], { leitores: [COM] });
  // o dia 10 está mais perto do que o de dezembro
  fica("janeiro", ["o condomínio pago dia 10"], { dias: { "Condomínio": DEZ } }, [], SEM);
  fica("janeiro", ["o condomínio só pago dia 30"], { dias: { "Condomínio": "2027-01-30" } }, [], SEM);
  // "o resto" não é a luz, que ela disse à parte
  fica("mes", ["só a luz, o resto só pago dia 10", "só a luz e a internet, as outras só pago dia 10"], {}, [/^Qual: /], SEM);
  fica("mes", ["só a luz, o resto só pago dia 10"], {}, [/^Combinado\.$/], { leitores: [COM] });
  // perto de 160 letras, a mensagem dela ainda é lida
  fica("mes", ["bom dia, ontem de manhã eu já paguei a luz, a creche e a farmácia, a internet eu só pago dia 10, o condomínio eu só pago dia 15 e o resto eu só pago dia 20"], { pagas: ["Creche 12", "Farmácia 12", "Luz 12"], dias: { Internet: DEZ, "Condomínio": "2027-01-15", Dentista: "2027-01-20" } }, [], SEM);
  it("a fatura que ela só paga dia 10 não fica paga", async () => {
    for (const fala of ["a fatura só pago dia 10", "só pago a fatura dia 10", "o cartão só pago dia 10"]) await pessoa((d) => {
      TIPOS.mes[0](d); d.settings.cartao = { fechamento: 11, vencimento: 28, limite: null, desde: "2026-10-01", nome: "Cartão" } as Doc["settings"]["cartao"];
      d.bills.push({ id: 90, month: "2026-12", conta: "Outras compras no cartão", tipo: "Variável", dia: 10, valor: 1260, pago: true, noCartao: true, origem: "app", createdAt: "2026-12-10T12:00:00.000Z", forma: "credito", categoria: "Fatura do cartão", ajusteFatura: "2026-12" } as unknown as Doc["bills"][number]);
    }, "2026-12-08", async (f) => { await virada(f); await f.diz(fala, null, "whatsapp"); assert.deepEqual(Object.values((await f.ler()).faturasPagas ?? {}).filter(Boolean), [], fala); });
  });
});

describe("\"a luz já foi, o gás pago dia 10\": o que já foi é a luz, e o gás ainda vem", () => {
  const UM = { pagas: ["Condomínio 12"], dias: { Creche: DEZ } };
  const FALAS = ["o condomínio já foi, a creche pago dia 10", "o condomínio tá pago, a creche pago dia 10", "condomínio pago, pago a creche dia 10", "a creche pago dia 10 e o condomínio já foi", "condomínio pago ontem, a creche pago dia 10", "condomínio quitado, a creche pago dia 10"];
  fica("comumMes", FALAS, UM, [/^Paga: Condomínio/, /Creche de dezembro fica para 10\/01/]);
  fica("mes", FALAS, UM, [/Creche de dezembro fica para 10\/01/]);
  // sem a vírgula, o app pergunta
  fica("comumMes", ["a creche tá paga o condomínio pago dia 10", "o condomínio pago dia 10 a creche tá paga"], {}, [/^Qual: /], SEM);
  // "as outras pago dia 10" é o que ela vai pagar: não dá baixa em nenhuma
  fica("mes", ["paguei a creche, falta o condomínio, as outras pago dia 10"], { pagas: ["Creche 12"], dias: { Dentista: DEZ, "Farmácia": DEZ, Luz: DEZ, Internet: DEZ } }, [], SEM);
  // as duas com o dia, do mesmo jeito: as duas já foram
  fica("comumMes", ["condomínio pago dia 6, a creche paga dia 7"], { pagas: ["Condomínio 12", "Creche 12"] }, [], SEM);
  // "a luz pago", ao lado de "a creche paga": a luz é a que ela ainda vai pagar
  for (const tipo of ["comumMes", "mes"] as const) fica(tipo, ["a creche paga dia 7, a luz pago dia 10", "a luz pago dia 10, a creche paga dia 7", "a creche paga dia 7 e a luz pago dia 10"], { pagas: ["Creche 12"], dias: { Luz: DEZ } });
  const cartao = (d: Doc) => {
    TIPOS.mes[0](d); d.settings.cartao = { fechamento: 11, vencimento: 28, limite: null, desde: "2026-10-01", nome: "Cartão" } as Doc["settings"]["cartao"];
    d.bills.push({ id: 90, month: "2026-12", conta: "Outras compras no cartão", tipo: "Variável", dia: 10, valor: 1260, pago: true, noCartao: true, origem: "app", createdAt: "2026-12-10T12:00:00.000Z", forma: "credito", categoria: "Fatura do cartão", ajusteFatura: "2026-12" } as unknown as Doc["bills"][number]);
  };
  it("\"a fatura tá paga, a creche pago dia 10\" não dá baixa na creche", async () => {
    for (const claude of OS_DOIS) await pessoa(cartao, "2026-12-08", async (f) => { await dia28()(f); const era = ficou(await f.ler()); await f.diz("a fatura tá paga, a creche pago dia 10", claude, "whatsapp"); assert.deepEqual(ficou(await f.ler()), era); });
  });
  it("\"só vou conseguir pagar a fatura dia 10\", com a pergunta da virada no ar, muda o dia da fatura", async () => {
    for (const fala of ["só vou conseguir pagar a fatura dia 10", "a fatura vou conseguir pagar dia 10"]) await pessoa(cartao, "2026-12-08", async (f) => { await virada(f); await f.diz(fala, null, "whatsapp"); assert.equal((await f.ler()).aindaDevo?.["fatura:2026-12"], DEZ, fala); });
  });
});

describe("\"a creche pago dia 20\" (e não \"paga\") é o que ela ainda vai pagar, mesmo com o dia 20 que passou mais perto", () => {
  const VINTE = "2027-01-20", QUINZE = "2027-01-15";
  fica("mes", ["o condomínio já foi, a creche pago dia 20", "a creche pago dia 20, o condomínio tá pago"], { pagas: ["Condomínio 12"], dias: { Creche: VINTE } }, [/Creche de dezembro fica para 20\/01/]);
  fica("comumMes", ["o condomínio já foi, a creche pago dia 15", "a creche pago dia 15, o condomínio tá pago"], { pagas: ["Condomínio 12"], dias: { Creche: QUINZE } }, [/Creche de dezembro fica para 15\/01/]);
  // dava baixa nas cinco
  fica("mes", ["falta o condomínio, as outras pago dia 20", "as outras pago dia 20, falta o condomínio"], { dias: { Dentista: VINTE, Creche: VINTE, "Farmácia": VINTE, Luz: VINTE, Internet: VINTE } }, [/Condomínio de dezembro segue em aberto/]);
  fica("mes", ["falta o condomínio, as outras pagas dia 20", "falta o condomínio, as outras paguei dia 20"], { pagas: ["Creche 12", "Dentista 12", "Farmácia 12", "Internet 12", "Luz 12"] }, [/Condomínio de dezembro segue em aberto/]);
  // "a creche pago dia 30" diz que o "pago" é o que vem: a farmácia do dia 10 também, e o app dava baixa nela. E "pago a creche dia 10", com uma que falta, também vem
  fica("comumMes", ["a creche pago dia 30, a farmácia pago dia 10", "o condomínio pago dia 30, o dentista pago dia 10"], {}, [/^Qual: /], SEM);
  fica("comumMes", ["a creche pago dia 30, a farmácia pago dia 10", "o condomínio pago dia 30, o dentista pago dia 10"], {}, [], { leitores: [COM] });
  fica("comumMes", ["falta a creche, pago a farmácia dia 10"], { dias: { "Farmácia": DEZ } }, [/Creche de dezembro segue em aberto/]);
  // sem a pergunta no ar, dava baixa no condomínio
  fica("janeiro", ["falta o condomínio, o resto pago dia 5", "falta o condomínio, as outras pago dia 5"], {}, [/^(?!Paga)/]);
});

describe("\"o condomínio já foi, o dentista pago dia 18\", em 1/1: o 18 que passou e o que vem estão longe, e o app pergunta", () => {
  fica("mes", ["o condomínio já foi, o dentista pago dia 18", "o dentista pago dia 18, o condomínio tá pago"], {}, [/^Qual: /], SEM);
  fica("mes", ["o condomínio já foi, o dentista pago dia 18", "o dentista pago dia 18, o condomínio tá pago"], {}, [], { leitores: [COM] });
  // com a palavra que diz que já foi, ou com o dia logo ali atrás, é baixa
  fica("mes", ["o condomínio já foi, o dentista foi pago dia 18", "o condomínio já foi, paguei o dentista dia 18", "o condomínio já foi, o dentista pago dia 29"], { pagas: ["Condomínio 12", "Dentista 12"] });
});

describe("\"o condomínio já foi, amanhã pago o dentista\": com o dia dito assim, o \"pago\" é o que ela ainda vai pagar", () => {
  const UM = (Dentista: string) => ({ pagas: ["Condomínio 12"], dias: { Dentista } }), SEGUNDA = "2027-01-04";
  for (const quando of ["comumMes", "mes", "janeiro"] as const) {
    // dava baixa no dentista
    fica(quando, ["o condomínio já foi, dia 10 pago o dentista", "dia 10 pago o dentista, o condomínio já foi", "o condomínio tá pago, o dentista pago dia 10 de janeiro", "o condomínio já foi, o dentista pago no dia 10 de janeiro", "o condomínio já foi, falta a creche, dia 10 pago o dentista"], UM(DEZ), [/Dentista de dezembro fica para 10\/01/]);
    fica(quando, ["o condomínio já foi, o dentista pago na segunda", "o condomínio tá pago, segunda pago o dentista", "o dentista pago segunda, o condomínio já foi"], UM(SEGUNDA), [/Dentista de dezembro fica para 04\/01/]);
  }
  fica("comumMes", ["o condomínio já foi, amanhã pago o dentista"], UM("2026-12-29"), [/Dentista de dezembro fica para 29\/12/]);
  fica("mes", ["o condomínio já foi, amanhã pago o dentista"], UM("2027-01-02"), [/Dentista de dezembro fica para 02\/01/]);
  // com o mês que passou, ou com a semana passada, já foi
  fica("mes", ["o condomínio já foi, o dentista pago dia 30 de dezembro", "o condomínio já foi, o dentista pago ontem"], { pagas: ["Condomínio 12", "Dentista 12"] }, [], SEM);
});

describe("\"o condomínio pago\" pode ser o que ela ainda vai pagar; \"a creche paga dia 15\" já foi", () => {
  fica("mes", ["a creche paga dia 15", "a creche foi paga dia 15"], { pagas: ["Creche 12"] });
});

describe("\"paguei tudo menos o condomínio, pago dia 10\": a que ficou de fora é a do dia 10", () => {
  fica("comumMes", ["falta o condomínio, pago dia 10", "não paguei o condomínio, pago dia 10", "só falta o condomínio, pago dia 10"], { pagas: [], dias: { "Condomínio": "2027-01-10" } }, [/Condomínio de dezembro fica para 10\/01/]);
  fica("mes", ["paguei o dentista, falta o condomínio, pago dia 10"], { pagas: ["Dentista 12"], dias: { "Condomínio": "2027-01-10" } }, [/Condomínio de dezembro fica para 10\/01/]);
});

describe("\"a creche paga dia 28, o condomínio pago dia 10\", em 1/1: os dois já foram, ou o condomínio é para o dia 10? O app pergunta", () => {
  fica("mes", ["a creche paga dia 28, o condomínio pago dia 10", "o condomínio pago dia 10, a creche paga dia 28", "a creche paga dia 28 e o condomínio pago dia 10"], {}, [/^Qual: /], SEM);
  fica("mes", ["a creche paga dia 28, o condomínio pago dia 10"], {}, [], { leitores: [COM] });
  // com a palavra que diz que já foi, é baixa
  fica("mes", ["a creche foi paga dia 28, o condomínio foi pago dia 10"], { pagas: ["Condomínio 12", "Creche 12"] });
});

describe("\"dentista dia 10, creche dia 12, condomínio já paguei\": o que tem só o dia ainda vem", () => {
  const DOZE = "2027-01-12", TRES = { pagas: ["Condomínio 12"], dias: { Dentista: DEZ, Creche: DOZE } }, DUAS = { pagas: ["Luz 12"], dias: { Dentista: DEZ } };
  const TODAS_AS_TRES = [
    "dentista dia 10, creche dia 12, condomínio já paguei", "o dentista dia 10, a creche dia 12, o condomínio já paguei", "dentista dia 10, creche dia 12 e condomínio já paguei", "o condomínio já paguei, dentista dia 10, creche dia 12",
    "condomínio pago, dentista dia 10, creche dia 12", "paguei o condomínio, dentista dia 10, creche dia 12", "dentista dia 10, creche dia 12, paguei o condomínio", "dentista dia 10\ncreche dia 12\ncondomínio já paguei", "dentista dia 10 creche dia 12 condomínio já paguei",
  ];
  const AS_DUAS = ["a luz já paguei, o dentista dia 10", "dentista dia 10, luz já foi", "luz foi, dentista dia 10", "luz já paguei ontem, dentista dia 10"], COM_OK = ["luz ok, dentista dia 10", "dentista dia 10, luz ok"];
  // com a pergunta no ar, e em 28/12, sem ela. O Claude no ar, só dizendo "Combinado.", e fora: o app dava baixa nas três
  for (const fala of TODAS_AS_TRES) for (const tipo of ["mes", "comumMes"] as const) fica(tipo, [fala], TRES, [/^Paga: Condomínio/, /Dentista de dezembro fica para 10\/01/, /Creche de dezembro fica para 12\/01/]);
  for (const fala of AS_DUAS) for (const tipo of ["mes", "comumMes"] as const) fica(tipo, [fala], { ...DUAS }, [/^Paga: Luz/, /Dentista de dezembro fica para 10\/01/]);
  // "ok" é a resposta da pergunta. Sem ela, pode ser o cadastro que ela confere ("aluguel 1200 todo dia 15, escola 700 todo dia 20", "aluguel ok, escola dia 25")
  fica("mes", COM_OK, { ...DUAS }, [/^Paga: Luz/, /Dentista de dezembro fica para 10\/01/]);
  fica("comumMes", COM_OK, {});
  // em 28/12, sem a pergunta, com o dia em que ela venceu (o dentista no dia 9, a creche no dia 7): pagou no dia dele, ou só em janeiro? Não adivinha
  fica("comumMes", ["paguei o condomínio, dentista dia 9, creche dia 7", "dentista dia 9, condomínio já paguei"], {}, [/^Qual: /], SEM);
  fica("mes", ["paguei o condomínio, dentista dia 9, creche dia 7"], { pagas: ["Condomínio 12"], dias: { Dentista: "2027-01-09", Creche: "2027-01-07" } });
  for (const tipo of ["mes", "comumMes"] as const) fica(tipo, ["dentista e creche dia 10, condomínio já paguei"], { pagas: ["Condomínio 12"], dias: { Dentista: DEZ, Creche: DEZ } }, [/^Paga: Condomínio/]);
  fica("mes", ["dentista dia 10, creche dia 12, o resto já paguei", "o resto já paguei, dentista dia 10 e creche dia 12"], { pagas: ["Condomínio 12", "Farmácia 12", "Internet 12", "Luz 12"], dias: { Dentista: DEZ, Creche: DOZE } });
  fica("comumMes", ["dentista dia 10, creche dia 12, o resto já paguei"], {}, [/^Qual: /], SEM);
  // cada uma no dia dela (a creche ia para o dia 10)
  fica("mes", ["dentista dia 10 e creche dia 12"], { dias: { Dentista: DEZ, Creche: DOZE } });
  fica("mes", ["falta a luz, pago o dentista dia 10"], { dias: { Dentista: DEZ } }, [/Luz de dezembro segue em aberto/]);
  fica("comumMes", ["falta a luz, pago o dentista dia 10"], { dias: { Dentista: DEZ } }, [/Luz de dezembro segue em aberto/]);
  fica("mes", ["a pensão dia 10, a luz já paguei"], { pagas: ["Luz 12"], falta: ["Faxina 2026-12-21", "Pensão 2027-01-10"] });
  // o dia que passou por perto continua sendo baixa; longe dos dois lados, pergunta
  fica("mes", ["dentista dia 28, luz já foi"], { pagas: ["Dentista 12", "Luz 12"] });
  fica("mes", ["dentista dia 28, creche dia 12, luz já paguei"], { pagas: ["Dentista 12", "Luz 12"], dias: { Creche: DOZE } });
  fica("mes", ["dentista dia 20, luz já foi", "dentista dia 10 e creche dia 28", "dentista dia 10, creche dia 20, luz já paguei"], {}, [/^Qual: /], SEM);
  fica("comumMes", ["dentista dia 20, luz já paguei", "dentista dia 10, creche dia 28, luz já paguei"], {}, [/^Qual: /], SEM);
  // uma conta que o app não conhece: não dá baixa nas que têm só o dia
  for (const tipo of ["mes", "comumMes"] as const) fica(tipo, ["dentista dia 10, creche dia 12, consórcio já paguei"], {}, [/^Qual: /], SEM);
  // a lista do que ela já pagou, com o dia de cada uma, não vira o que vem
  for (const fala of ["paguei a luz dia 5, dentista dia 10, creche dia 12", "luz dia 5, dentista dia 10, já paguei", "paguei a luz e o dentista dia 10"]) fica("mes", [fala], {}, [/^Qual: /], SEM);
});
