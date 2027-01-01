// As contas refeitas por fora, item a item: a parte de uma dívida apagada, corrigida ou desmarcada; o "resto" no mês seguinte; a conta inteira
// na tela; o mês apagado; o preço novo depois da parte; a meia semana; a parcela em duas vezes; e a conta prevista paga antes do dia. Cada uma
// na conta de verdade e no modo teste, com e sem o cérebro quando a frase passa por ele. Dados inventados, sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conta, ganho, pessoa, type Doc, type Pessoa } from "./pendente-base";

console.warn = () => {}; console.error = () => {};
const DEZ = "2026-12", JAN = "2027-01", r2 = (n: number) => Math.round(n * 100) / 100;
const acao = (tipo: string, x: Record<string, unknown>) => ({
  tipo, valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null,
  categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x,
});
// (os dois últimos campos só existem no modo teste: sem eles, quem lia lá era o app)
const paga = (descricao: string, valor: number | null, data: string) => ({ acoes: [acao("pagar_conta", { descricao, valor, data })], mudancas: [], naoDeu: "" });
const ini = (d: Doc) => {
  d.comecoFeito = "2026-11-01T12:00:00Z"; d.settings.comecoEm = d.comecoFeito; d.settings.metaGuardar = 0; d.dicas = { vistas: [], desligadas: true } as never;
  d.months = ["2026-11", DEZ].map((key) => ({ key, guardado: 0 })) as Doc["months"];
  d.incomes = [ganho(1, "2026-11", "Salário", 5200, 5, "Recebido", { tipo: "Fixo" }), ganho(2, DEZ, "Salário", 5200, 5, "Recebido", { tipo: "Fixo" })];
  d.recurring = [conta(11, "Condomínio", 620, 15, { inicio: "2026-11-01" }), conta(12, "Convênio", 430, 18, { inicio: "2026-11-01" }), conta(13, "Jardineiro", 120, null, { inicio: "2026-11-01", semana: 4 }), conta(14, "Parcela da moto", 380, 22, { inicio: "2026-11-01", parcelas: 18 })];
  d.recurringPaid = [11, 12, 13, 14].map((recurringId) => ({ recurringId, month: "2026-11", pago: true, paidAt: "2026-11-20T12:00:00Z" }));
  d.dividas = [{ id: "moto", nome: "Consignado", saldo: 5000, juros: 0.02, parcela: 380, em: "2026-11-02", comeco: 5400, nasContas: true, conta: 14, suaConta: true, mes: "2026-11" }];
  d.seq = { ...d.seq, income: 60, bill: 60, recurring: 60, action: 60 };
};

/** a mesma história na conta de uma pessoa e no modo teste de quem administra */
async function nasDuas(fn: (f: Pessoa, onde: string) => Promise<void>, dia = "2026-12-10") {
  await pessoa(ini, dia, (f) => fn(f, "conta de verdade"));
  await pessoa(() => {}, dia, async (f) => {
    const { comUsuario, emptyDoc, mutate, TESTE } = await import("../src/lib/store");
    await comUsuario(TESTE, async () => {
      await mutate((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k]; Object.assign(d, structuredClone(emptyDoc()), { semIniciativa: true }); ini(d); });
      await fn(f, "modo teste");
    });
  });
}
const toca = async (nome: string, campos: Record<string, unknown>) => {
  const f = new FormData(); for (const [k, v] of Object.entries(campos)) if (v != null) f.set(k, String(v));
  await ((await import("../src/app/actions")) as unknown as Record<string, (f: FormData) => Promise<unknown>>)[nome](f);
};
const parte = async (f: Pessoa, valor: number) => (await f.ler()).bills.findLast((b) => b.valor === valor && b.tipo === "Fixa")!;
const divida = async (f: Pessoa) => (await f.ler()).dividas?.find((x) => x.id === "moto")?.saldo;
const hoje = async () => (await import("../src/lib/dates")).todayISO();
/** quanto falta e quanto já saiu de uma conta no mês, e o que sobra dele */
async function no(nome: string, mes = DEZ) {
  const { getComputed } = await import("../src/lib/repo"), { livreDoMes } = await import("../src/lib/diaADia"), { mesCalculado } = await import("../src/lib/perguntas"), dia = await hoje(), { c, ds } = await getComputed(dia), m = mesCalculado(c, ds, mes, dia)!;
  const l = [...m.recorrentes.map((r) => ({ nome: r.recurring.conta, valor: r.valor, pago: r.pago })), ...m.avulsas.map((b) => ({ nome: b.conta, valor: b.valor, pago: b.pago }))].filter((x) => x.nome === nome || (nome === "Parcela da moto" && x.nome === "Dívida: Consignado")), soma = (p: boolean) => r2(l.filter((x) => x.pago === p).reduce((s, x) => s + x.valor, 0));
  return { falta: soma(false), saiu: soma(true), livre: r2(livreDoMes(m).livre) };
}
const saldo = async (f: Pessoa) => (await f.foto()).saldo;

test("a parte de uma parcela apagada, corrigida ou desmarcada na tela: a dívida acompanha, e pagar o resto dá o mesmo que pagar de uma vez", async () => {
  await nasDuas(async (f, onde) => {
    const inteira = r2(5000 * 1.02 - 380);
    await f.diz("paguei só 140 da parcela da moto"); assert.equal(await divida(f), 4860, onde);
    const id = async () => (await parte(f, 140)).id;
    await toca("deleteBillAction", { id: await id() }); assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [5000, 380], `${onde}: apagou`);
    await f.diz("desfazer"); assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [4860, 240], `${onde}: desfez o apagar`);
    await toca("toggleBillAction", { id: await id(), pago: "0" }); assert.equal(await divida(f), 5000, `${onde}: desmarcou`);
    await toca("toggleBillAction", { id: await id(), pago: "1" }); assert.equal(await divida(f), 4860, `${onde}: marcou de novo`);
    // desmarcada e então apagada: não devolve duas vezes, e a parcela volta a ser a inteira
    await toca("toggleBillAction", { id: await id(), pago: "0" }); await toca("deleteBillAction", { id: await id() });
    assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [5000, 380], `${onde}: desmarcou e apagou`);
    await f.diz("paguei só 140 da parcela da moto");
    await toca("saveBillAction", { id: await id(), conta: "Parcela da moto", valor: "95", dia: 10, tipo: "Fixa", pago: "on" });
    assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [4905, 285], `${onde}: era 95`);
    await f.diz("paguei o resto da parcela da moto"); assert.equal(await divida(f), inteira, `${onde}: e o resto`);
  });
});

test("a parte paga pelo nome da dívida, a anotada antes desta marca, e a corrigida pela conversa: tudo volta para a dívida", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz("paguei 140 da dívida do consignado"); assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [4860, 240], onde);
    await toca("deleteBillAction", { id: (await parte(f, 140)).id }); assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [5000, 380], `${onde}: pelo nome da dívida`);
    // o lançamento de quem já usa o app não diz de qual dívida saiu
    for (const frase of ["paguei só 140 da parcela da moto", "paguei 140 da dívida do consignado"]) {
      await f.diz(frase); await f.muda((d) => { for (const b of d.bills) delete b.abateu; });
      await toca("deleteBillAction", { id: (await parte(f, 140)).id }); assert.equal(await divida(f), 5000, `${onde}: antiga, ${frase}`);
    }
    await f.diz("paguei só 140 da parcela da moto"); await f.diz("era 90"); assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [4910, 290], `${onde}: era 90`);
  });
});

test("o saldo que ela disse depois da parte já contava com ela: apagar não devolve", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz("paguei só 140 da parcela da moto"); await f.dia("2026-12-12");
    await toca("salvarDividaAction", { id: "moto", nome: "Consignado", saldo: "4700", juros: "2", parcela: "380" });
    await toca("deleteBillAction", { id: (await parte(f, 140)).id }); assert.equal(await divida(f), 4700, onde);
    // e a parcela paga depois leva os juros do saldo que ela disse
    await f.diz("paguei a parcela da moto"); assert.equal(await divida(f), r2(4700 * 1.02 - 380), onde);
  });
});

test("a mesma parcela em duas ou três vezes: a dívida e os juros da resposta são os de uma vez só", async () => {
  await nasDuas(async (f, onde) => {
    const inteira = r2(5000 * 1.02 - 380);
    const r = await f.diz("paguei a parcela da moto"); assert.equal(await divida(f), inteira, onde); assert.match(r, /R\$ 100,00 da parcela foram juros/, onde); await f.diz("desfazer");
    for (const partes of [[150], [90, 110], [280], [310]]) {
      for (const [i, v] of partes.entries()) await f.diz(`paguei ${i ? "mais" : "só"} ${v} da parcela da moto`);
      const fim = await f.diz("paguei o resto da parcela da moto"), em = `${onde}: ${partes.join(" + ")} → ${fim}`;
      assert.equal(await divida(f), inteira, em); assert.match(fim, /R\$ 100,00 da parcela foram juros/, em);
      for (let i = 0; i <= partes.length; i++) await f.diz("desfazer");
      assert.equal(await divida(f), 5000, `${em}: desfeito`);
    }
    // em janeiro os juros são os do mês novo
    await f.diz("paguei só 150 da parcela da moto"); await f.diz("paguei o resto da parcela da moto"); await f.dia("2027-01-12"); await f.diz("paguei só 80 da parcela da moto"); await f.diz("paguei o resto da parcela da moto");
    assert.equal(await divida(f), r2(inteira * 1.02 - 380), `${onde}: janeiro`);
  });
});

test("'paguei o resto' no mês seguinte fecha o mês que tem a parte paga, dito de qualquer jeito", async () => {
  for (const frase of ["paguei o resto do condomínio", "paguei o que faltava do condomínio", "terminei de pagar o condomínio", "quitei o que faltava do condomínio", "paguei o resto do condomínio, 410"]) await nasDuas(async (f, onde) => {
    await f.diz("paguei só 210 do condomínio"); await f.dia("2027-01-14");
    for (const cerebro of [null, paga("Condomínio", /410/.test(frase) ? 410 : null, "2027-01-14")]) {
      const era = await saldo(f), r = await f.diz(frase, cerebro), em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${frase} → ${r}`;
      assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta, r2(era - await saldo(f))], [0, 620, 410], em);
      await f.diz("desfazer"); assert.deepEqual([(await no("Condomínio")).falta, await saldo(f)], [410, era], em);
    }
  });
});

test("parte paga em dois meses: pergunta de qual é, e o botão, o mês escrito ou o valor respondem; dito o valor, não pergunta", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz("paguei só 210 do condomínio"); await f.dia("2027-01-14"); await f.diz("paguei só 300 do condomínio de janeiro");
    const falta = async () => [(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta];
    assert.deepEqual(await falta(), [410, 320], onde);
    for (const [resposta, fica] of [["dezembro", [0, 320]], ["foi o de janeiro", [410, 0]], ["320", [410, 0]], ["botão", [0, 320]]] as const) {
      const r = await f.diz("paguei o resto do condomínio"), em = `${onde}: ${resposta} → ${r}`; assert.match(r, /Qual resto de Condomínio você pagou: o de dezembro \(faltam R\$ 410,00\) ou o de janeiro \(faltam R\$ 320,00\)\? Ainda não mudei nada\./, em); assert.deepEqual(await falta(), [410, 320], em);
      const botoes = (await f.ler()).conversa.at(-1)!.cartoes!.botoes!; assert.deepEqual(botoes.map((b) => b.titulo), ["Dezembro", "Janeiro"], em);
      const depois = await f.diz(resposta === "botão" ? botoes[0].texto : resposta); assert.deepEqual(await falta(), fica, `${em} / ${depois}`); await f.diz("desfazer"); assert.deepEqual(await falta(), [410, 320], em);
    }
    await f.diz("terminei de pagar o condomínio"); assert.equal(await f.diz("deixa"), "Certo, fica como está."); assert.deepEqual(await falta(), [410, 320], onde);
    await f.diz("paguei o resto do condomínio, 320"); assert.deepEqual(await falta(), [410, 0], `${onde}: pelo valor`);
  });
});

test("o resto deste mês, com o mês passado inteiro em aberto: fecha o que tem a parte paga, e não o que venceu", async () => {
  await nasDuas(async (f, onde) => {
    await f.dia("2027-01-04"); await f.diz("paguei só 300 do condomínio de janeiro"); const r = await f.diz("paguei o resto do condomínio");
    assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta], [620, 0], `${onde}: ${r}`);
  });
});

test("a tela Contas fixas mostra a conta inteira, e não o que falta: no mês, no gráfico e na de toda semana", async () => {
  await nasDuas(async (f, onde) => {
    const { linhasDasContas, projecaoContas } = await import("../src/lib/contasFixas"), { getComputed } = await import("../src/lib/repo");
    const tela = async () => { const { ds } = await getComputed(await hoje()), l = linhasDasContas(ds.recurring, DEZ); return { cada: Object.fromEntries(l.map((x) => [x.r.conta, x.noMes])), meses: JSON.stringify(projecaoContas(ds.recurring, DEZ, 3)) }; };
    const antes = await tela(); assert.deepEqual(antes.cada, { "Condomínio": 620, "Convênio": 430, "Jardineiro": 600, "Parcela da moto": 380 }, onde);
    for (const frase of ["paguei só 210 do condomínio", "paguei só 140 da dívida do consignado", "paguei o jardineiro 120", "paguei só 70 do jardineiro", "paguei o resto do condomínio", "paguei o resto do jardineiro"]) { const r = await f.diz(frase); assert.deepEqual(await tela(), antes, `${onde}: ${frase} → ${r}`); }
    // a conta que ficou por outro valor continua dizendo o que foi pago
    await f.diz("paguei o convênio, esse mês foi 400"); assert.equal((await tela()).cada["Convênio"], 400, onde);
    assert.ok(!JSON.stringify(await f.ler()).includes("inteira"), `${onde}: o valor inteiro é só do cálculo`);
    const { default: T } = (await import("../src/app/contas/page")) as unknown as { default: unknown }; assert.ok(T, onde);
  });
});

test("o mês apagado com uma parte paga: a conta volta inteira, a dívida volta ao que era, e o Desfazer devolve tudo", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz("paguei só 180 do convênio"); await f.diz("paguei só 140 da parcela da moto"); await f.diz("paguei só 70 do jardineiro"); await f.diz("paguei só 100 do condomínio"); await f.diz("paguei o resto do condomínio");
    const tudo = async () => { const d = await f.ler(); const porId = <T extends { id: number }>(l: T[]) => [...l].sort((a, b) => a.id - b.id); return JSON.stringify([porId(d.bills), porId(d.recurring).map((r) => ({ ...r, valoresMes: r.valoresMes ?? {} })), d.recurringPaid.filter((p) => p.pago).map((p) => [p.recurringId, p.month]).sort(), d.dividas]); }, era = await tudo();
    await toca("apagarMesAction", { mes: DEZ, confirma: "apagar" });
    assert.deepEqual([(await no("Convênio")).falta, (await no("Parcela da moto")).falta, (await no("Jardineiro")).falta, (await no("Condomínio")).falta, await divida(f)], [430, 380, 600, 620, 5000], onde);
    await f.diz("desfazer"); assert.equal(await tudo(), era, `${onde}: desfeito`);
    // a parcela paga inteira também volta para a dívida
    await f.diz("paguei o resto da parcela da moto"); assert.equal(await divida(f), 4720, onde); const pagou = await tudo();
    await toca("apagarMesAction", { mes: DEZ, confirma: "apagar" }); assert.deepEqual([await divida(f), (await no("Parcela da moto")).falta], [5000, 380], `${onde}: a parcela inteira`);
    await f.diz("desfazer"); assert.equal(await tudo(), pagou, `${onde}: desfeito de novo`);
    // fechada em três vezes, com uma delas apagada: a conta volta pelo valor de sempre
    await f.diz("paguei mais 90 do convênio"); await f.diz("paguei o resto do convênio"); await toca("deleteBillAction", { id: (await parte(f, 90)).id });
    await toca("apagarMesAction", { mes: DEZ, confirma: "apagar" }); assert.equal((await no("Convênio")).falta, 430, `${onde}: uma parte apagada depois de fechar`);
  });
});

test("o preço novo pela tela, com uma parte já paga: falta o preço novo menos a parte; e se a parte já paga tudo, a conta fecha", async () => {
  const salva = (valor: number, mais = {}) => toca("saveRecurringAction", { id: 11, conta: "Condomínio", valor: String(valor), inicio: "2026-11-01", dia: 15, ...mais });
  await nasDuas(async (f, onde) => {
    await f.diz("paguei só 210 do condomínio");
    // este mês ela tinha dito 600: mudar só o dia não mexe no valor dele
    await f.muda((d) => { d.recurring[0].valoresMes = { [DEZ]: 390 }; }); await salva(620, { dia: 16 }); assert.equal((await no("Condomínio")).falta, 390, `${onde}: só o dia mudou`);
    await salva(690); assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio")).saiu, (await no("Condomínio", JAN)).falta], [480, 210, 690], `${onde}: mais caro`);
    await salva(560, { conta: "Condomínio novo" }); assert.equal((await no("Condomínio novo")).falta, 350, `${onde}: mais barato, com outro nome`);
    await salva(210, { conta: "Condomínio novo" }); assert.deepEqual([(await no("Condomínio novo")).falta, (await no("Condomínio novo", JAN)).falta], [0, 210], `${onde}: a parte já era tudo`);
    assert.ok((await f.ler()).recurringPaid.some((p) => p.recurringId === 11 && p.month === DEZ && p.pago), `${onde}: e a conta fica paga`);
  });
  // a conta que mudou de nome leva a parte junto: apagada, a conta volta a ser a inteira
  await nasDuas(async (f, onde) => {
    await f.diz("paguei só 210 do condomínio"); await salva(620, { conta: "Prédio" }); assert.deepEqual([(await no("Prédio")).falta, (await no("Prédio")).saiu], [410, 210], onde);
    await toca("deleteBillAction", { id: (await parte(f, 210)).id }); assert.equal((await no("Prédio")).falta, 620, `${onde}: apagada`);
  });
  // pela conversa, o mesmo
  await nasDuas(async (f, onde) => { await f.diz("paguei só 210 do condomínio"); const r = await f.diz("o condomínio aumentou para 690"); assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta], [480, 690], `${onde}: ${r}`);
    const s = await f.diz("o condomínio baixou para 200"); assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta], [0, 200], `${onde}: ${s}`);
    await f.diz("desfazer"); assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta], [480, 690], `${onde}: desfeito`); });
});

const salva = (valor: number, mais = {}) => toca("saveRecurringAction", { id: 11, conta: "Condomínio", valor: String(valor), inicio: "2026-11-01", dia: 15, ...mais });
/** o condomínio: falta e saiu em dezembro, falta em janeiro, o livre de dezembro e o saldo */
const cond = async (f: Pessoa) => { const x = await no("Condomínio"); return [x.falta, x.saiu, (await no("Condomínio", JAN)).falta, x.livre, await saldo(f)]; };

test("preço digitado menor que a parte já paga: corrigir reabre com o que falta, e desfazer ou apagar a parte não vira conta paga", async () => {
  await nasDuas(async (f, onde) => {
    const [, , , livre, banco] = await cond(f), certo = [430, 210, 640, livre - 20, banco - 210];
    await f.diz("paguei só 210 do condomínio"); await salva(64); assert.deepEqual((await cond(f)).slice(0, 3), [0, 210, 64], `${onde}: fechou`);
    await salva(640); assert.deepEqual(await cond(f), certo, `${onde}: corrigido na tela`);
    await salva(64); await f.diz("o condomínio aumentou para 640"); assert.deepEqual(await cond(f), certo, `${onde}: corrigido na conversa`); await f.diz("desfazer"); assert.deepEqual((await cond(f)).slice(0, 3), [0, 210, 64], `${onde}: desfeita a correção`);
    await salva(64); await f.diz("desfazer"); assert.deepEqual(await cond(f), [64, 0, 64, livre + 556, banco], `${onde}: desfeita a parte`); await salva(620); assert.deepEqual(await cond(f), [620, 0, 620, livre, banco], `${onde}: e o preço certo`);
    // duas partes: sai uma, na tela ou no Desfazer, e a conta reabre só com o que a outra não paga
    for (const jeito of ["desfazer", "apagar"]) {
      await f.diz("paguei só 210 do condomínio"); await f.diz("paguei mais 95 do condomínio"); await salva(230); assert.equal((await no("Condomínio")).falta, 0, onde);
      if (jeito === "desfazer") await f.diz("desfazer"); else await toca("deleteBillAction", { id: (await parte(f, 95)).id });
      assert.deepEqual((await cond(f)).slice(0, 3), [20, 210, 230], `${onde}: ${jeito}`); await salva(620); assert.deepEqual((await cond(f)).slice(0, 3), [410, 210, 620], `${onde}: ${jeito}, e o preço certo`);
      if (jeito === "apagar") await f.diz("desfazer"); if (jeito === "apagar") { assert.deepEqual((await cond(f)).slice(0, 3), [315, 305, 620], `${onde}: a parte de volta`); await f.diz("desfazer"); } await f.diz("desfazer"); assert.deepEqual(await cond(f), [620, 0, 620, livre, banco], `${onde}: ${jeito}, tudo desfeito`);
    }
  });
});

test("parte, preço novo na tela e desfazer: sai só a parte, e o preço novo fica", async () => {
  await nasDuas(async (f, onde) => {
    const [, , , livre, banco] = await cond(f);
    await f.diz("paguei só 210 do condomínio"); await f.diz("paguei mais 95 do condomínio"); await salva(690, { dia: 17 });
    await f.diz("desfazer"); assert.deepEqual(await cond(f), [480, 210, 690, livre - 70, banco - 210], `${onde}: a segunda`);
    await f.diz("desfazer"); assert.deepEqual(await cond(f), [690, 0, 690, livre - 70, banco], `${onde}: a primeira`); assert.equal((await f.ler()).recurring.find((r) => r.id === 11)!.dia, 17, onde);
    // quem não paga em partes: o Desfazer continua como sempre foi
    await f.diz("o condomínio aumentou para 700"); await salva(720); await f.diz("desfazer"); assert.equal((await no("Condomínio")).falta, 690, `${onde}: sem parte`);
  });
});

test("parte apagada e depois o preço novo na tela: vale também para este mês", async () => {
  await nasDuas(async (f, onde) => {
    const [, , , livre, banco] = await cond(f);
    await f.diz("paguei só 210 do condomínio"); await toca("deleteBillAction", { id: (await parte(f, 210)).id }); await salva(690);
    assert.deepEqual(await cond(f), [690, 0, 690, livre - 70, banco], onde);
    await f.diz("desfazer"); assert.deepEqual(await cond(f), [480, 210, 690, livre - 70, banco - 210], `${onde}: a parte de volta`);
  });
});

test("fechada em duas vezes, com a primeira apagada: desmarcar ou apagar o mês devolve a conta inteira", async () => {
  await nasDuas(async (f, onde) => {
    const [, , , livre, banco] = await cond(f), desmarca = (pago: string) => toca("toggleRecurringAction", { id: 11, month: DEZ, pago });
    await f.diz("paguei só 210 do condomínio"); await f.diz("paguei o resto do condomínio"); await desmarca("0"); assert.deepEqual((await cond(f)).slice(0, 2), [410, 210], `${onde}: com a parte`); await f.diz("desfazer");
    await toca("deleteBillAction", { id: (await parte(f, 210)).id }); const paga = await cond(f); assert.deepEqual(paga.slice(0, 2), [0, 410], onde);
    await desmarca("0"); assert.deepEqual(await cond(f), [620, 0, 620, livre, banco], `${onde}: desmarcada`);
    await f.diz("desfazer"); assert.deepEqual(await cond(f), paga, `${onde}: desfeito`);
    await toca("apagarMesAction", { mes: DEZ, confirma: "apagar" }); assert.equal((await no("Condomínio")).falta, 620, `${onde}: o mês apagado`);
    await f.diz("desfazer"); assert.deepEqual(await cond(f), paga, `${onde}: o mês de volta`);
    // o preço que mudou com ela já paga vale quando desmarca
    await salva(690); await desmarca("0"); assert.deepEqual((await cond(f)).slice(0, 3), [690, 0, 690], `${onde}: com o preço novo`);
  });
});

test("meia semana em aberto, e ela paga essa metade mais uma ou duas inteiras", async () => {
  for (const [primeiro, depois, falta] of [[70, 170, 360], [45, 195, 360], [70, 290, 240], [70, 50, 480]] as const) await nasDuas(async (f, onde) => {
    await f.diz(`paguei só ${primeiro} do jardineiro`);
    for (const cerebro of [null, paga("Jardineiro", depois, "2026-12-10")]) {
      const r = await f.diz(`paguei ${depois} do jardineiro`, cerebro), x = await no("Jardineiro"); assert.deepEqual([x.falta, x.saiu], [falta, primeiro + depois], `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${primeiro} e ${depois} → ${r}`); await f.diz("desfazer");
    }
  });
});

test("a conta prevista paga antes do dia, com o valor, é ela que fecha: neste mês ou no que vem, por igual, mais ou menos", async () => {
  for (const [marca, mes, dia] of [["dia 24 tenho que pagar 270 do vidraceiro", DEZ, "2026-12-11"], ["dia 24 vou pagar 270 do vidraceiro", DEZ, "2026-12-22"], ["dia 8 de janeiro preciso pagar 270 do vidraceiro", JAN, "2026-12-28"]] as const) await nasDuas(async (f, onde) => {
    await f.diz(marca); const livre = (await no("Vidraceiro", mes)).livre;
    await f.dia(dia); const era = await saldo(f);
    for (const [frase, v] of [["paguei vidraceiro 270", 270], ["paguei o vidraceiro 235", 235], ["paguei 300 do vidraceiro", 300]] as const) for (const cerebro of [null, paga("Vidraceiro", v, dia)]) {
      const r = await f.diz(frase, cerebro), x = await no("Vidraceiro", mes), em = `${onde}, ${cerebro ? "com" : "sem"} o cérebro: ${marca} | ${frase} → ${r}`;
      assert.match(r, /^Paga: Vidraceiro/, em); assert.deepEqual([x.falta, x.saiu, x.livre, r2(era - await saldo(f))], [0, v, r2(livre + 270 - v), v], em);
      assert.equal((await f.ler()).bills.filter((b) => b.conta === "Vidraceiro").length, 1, em);
      await f.diz("desfazer"); assert.deepEqual([(await no("Vidraceiro", mes)).falta, await saldo(f)], [270, era], em);
    }
  });
});

test("bem menos que a conta prevista: pergunta se foi só uma parte, e as duas respostas fecham a conta certa", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz("dia 24 tenho que pagar 270 do vidraceiro"); const livre = (await no("Vidraceiro")).livre;
    const r = await f.diz("paguei vidraceiro 90"); assert.match(r, /Foi só uma parte, ou o vidraceiro ficou em R\$ 90,00\? Ainda não mudei nada/, onde); assert.equal((await no("Vidraceiro")).falta, 270, onde);
    const [uma, toda] = (await f.ler()).conversa.at(-1)!.cartoes!.botoes!;
    await f.diz(toda.texto); assert.deepEqual(await no("Vidraceiro"), { falta: 0, saiu: 90, livre: livre + 180 }, `${onde}: ficou em 90`); await f.diz("desfazer");
    // ela já disse quanto ficou: não pergunta
    const s = await f.diz("paguei o vidraceiro, ficou em 90"); assert.deepEqual(await no("Vidraceiro"), { falta: 0, saiu: 90, livre: livre + 180 }, `${onde}: ${s}`); await f.diz("desfazer");
    await f.diz(uma.texto); assert.deepEqual(await no("Vidraceiro"), { falta: 180, saiu: 90, livre }, `${onde}: só uma parte`); await f.diz("desfazer");
    // fechou por um pouco menos, e era só uma parte: o que falta continua no dia dela
    await f.diz("paguei vidraceiro 235"); await f.diz("foi só uma parte de vidraceiro de dezembro, 235"); const aberta = (await f.ler()).bills.find((b) => b.conta === "Vidraceiro" && !b.pago)!;
    assert.deepEqual([aberta.valor, aberta.dia, aberta.previsto, (await no("Vidraceiro")).livre], [35, 24, true, livre], `${onde}: volta para o dia 24`);
  });
});

test("o gasto que ela ia fazer: com o nome e valor parecido fecha; no lugar ou no mês que vem, pergunta; com outro valor, é outro gasto", async () => {
  const PERGUNTA = /Era o gasto de R\$ 160,00 previsto para/;
  for (const [marca, dia, frase, deve] of [
    ["dia 23 vou gastar 160 na feira", "2026-12-12", "paguei feira 150", "fecha"], ["dia 23 vou gastar 160 na feira", "2026-12-12", "paguei 150 na feira", "pergunta"], ["dia 23 vou gastar 160 na feira", "2026-12-12", "paguei feira 90", "outro"],
    ["dia 23 vou gastar 160 na feira", "2026-12-12", "paguei feira 30", "outro"], ["dia 6 de janeiro vou gastar 160 na feira", "2026-12-28", "paguei feira 150", "pergunta"], ["dia 23 tenho que pagar 160 da feira", "2026-12-12", "gastei 150 na feira", "pergunta"],
  ] as const) await nasDuas(async (f, onde) => {
    await f.diz(marca); await f.dia(dia); const r = await f.diz(frase), l = (await f.ler()).bills.filter((b) => b.conta === "Feira"), em = `${onde}: ${marca} | ${frase} → ${r}`;
    if (deve === "fecha") { assert.deepEqual([l.length, l[0].pago], [1, true], em); return; }
    assert.equal(l.length, 2, em); if (deve === "outro") { assert.doesNotMatch(r, PERGUNTA, em); return; }
    assert.match(r, PERGUNTA, em); await f.diz("era ele"); assert.equal((await f.ler()).bills.filter((b) => b.conta === "Feira").length, 1, em);
  });
});

test("a conta prevista paga no crédito antes do dia vai para a fatura: pergunta se era ela, e a fatura paga não conta de novo", async () => {
  for (const [marca, frase, v] of [["dia 23 tenho que pagar 270 do vidraceiro", "paguei vidraceiro 270 no crédito", 270], ["dia 23 vou gastar 160 na feira", "paguei a feira 150 no crédito", 150]] as const) await nasDuas(async (f, onde) => {
    await f.muda((d) => { d.settings.cartao = { nome: "Cartão", fechamento: 20, vencimento: 28, limite: null, desde: "2026-10-01" } as never; });
    const livre = async () => (await no("Condomínio")).livre, era = await livre();
    await f.diz(marca); const r = await f.diz(frase); assert.match(r, /no cartão[\s\S]*previsto para 23\/12\?/, `${onde}: ${r}`);
    await f.diz("sim"); const b = (await f.ler()).bills.filter((x) => /vidraceiro|feira/i.test(x.conta));
    assert.deepEqual([b.length, b[0].noCartao, b[0].valor, r2(era - await livre())], [1, true, v, v], `${onde}: era ele`);
    await f.dia("2026-12-28"); await f.diz(`paguei ${v} da fatura`); assert.equal(r2(era - await livre()), v, `${onde}: a fatura paga`);
  });
  // em três vezes, as parcelas ficam; e 35 na feira de 160 é outra compra, sem pergunta
  await nasDuas(async (f, onde) => {
    await f.muda((d) => { d.settings.cartao = { nome: "Cartão", fechamento: 20, vencimento: 28, limite: null, desde: "2026-10-01" } as never; });
    await f.diz("dia 23 tenho que pagar 270 do vidraceiro"); await f.diz("paguei vidraceiro 270 no crédito em 3x"); await f.diz("era ele");
    assert.deepEqual((await f.ler()).bills.filter((b) => b.conta === "Vidraceiro").map((b) => [b.noCartao, b.parcelas]), [[true, 3]], onde);
    await f.diz("dia 23 vou gastar 160 na feira"); assert.doesNotMatch(await f.diz("paguei feira 35 no crédito"), /previsto para/, onde);
  });
  // só uma parte, no crédito: também é da fatura, e não sai da conta
  for (const [marca, frase, v] of [["dia 23 tenho que pagar 270 do vidraceiro", "paguei só 90 do vidraceiro no crédito", 90], ["dia 23 vou gastar 160 na feira", "paguei só 35 da feira no crédito", 35]] as const) await nasDuas(async (f, onde) => {
    await f.muda((d) => { d.settings.cartao = { nome: "Cartão", fechamento: 20, vencimento: 28, limite: null, desde: "2026-10-01" } as never; });
    await f.diz(marca); const saldo = (await f.foto()).saldo, r = await f.diz(frase);
    assert.deepEqual([(await f.foto()).saldo, (await f.ler()).bills.filter((b) => b.noCartao).map((b) => b.valor)], [saldo, [v]], `${onde}: ${r}`);
  });
});

test("'acabei de pagar o condomínio' é o deste mês, e não o resto do mês passado", async () => {
  for (const frase of ["acabei de pagar o condomínio", "acabei de pagar o condomínio, 620"]) await nasDuas(async (f, onde) => {
    await f.diz("paguei só 210 do condomínio"); await f.dia("2027-01-15"); await f.diz(frase);
    assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta], [410, 0], `${onde}: ${frase}`); await f.diz("desfazer");
    await f.diz("acabei de pagar o resto do condomínio"); assert.deepEqual([(await no("Condomínio")).falta, (await no("Condomínio", JAN)).falta], [0, 620], `${onde}: o resto`);
  });
});

test("outra conta com um pedaço do nome não fecha a prevista calada", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz("dia 24 tenho que pagar 270 do seguro do carro"); await f.diz("paguei gasolina do carro 200");
    assert.equal((await no("Seguro do carro")).falta, 270, onde);
  });
});

test("a cópia de segurança leva a marca do pagamento e a da conta prevista, e a de antes, sem elas, abre com a mesma conta", async () => {
  await nasDuas(async (f, onde) => {
    await f.diz("dia 24 tenho que pagar 270 do vidraceiro"); await f.diz("paguei só 140 da parcela da moto");
    const { docToBackup, docFromBackup, validarBackup } = await import("../src/lib/backup"), { readDoc } = await import("../src/lib/store"), b = JSON.parse(JSON.stringify(docToBackup(await readDoc())));
    assert.ok(validarBackup(b), onde); const novo = docFromBackup(b, await readDoc());
    assert.deepEqual(novo.bills.map((x) => [x.conta, x.abateu, x.aPagar]), (await f.ler()).bills.map((x) => [x.conta, x.abateu, x.aPagar]), onde);
    const antes = [await no("Vidraceiro"), await no("Parcela da moto")]; await f.muda((d) => { for (const x of d.bills) { delete x.abateu; delete x.aPagar; } }); assert.deepEqual([await no("Vidraceiro"), await no("Parcela da moto")], antes, onde);
  });
});

// Sorteio: histórias com a dívida, partes apagadas, corrigidas e desmarcadas na tela, o mês apagado, a conta prevista e "o resto" no mês
// seguinte, com a conta refeita aqui, sem usar nada do app. HISTORIAS=800 roda mais, e SEMENTE muda o sorteio.
interface Mensal { cheia: number; partes: { v: number; on: boolean }[]; /** o último pagamento, que fechou o mês */ fim: number | null }
interface Mundo { m: Record<string, Mensal>; semanas: number; previsto: { v: number; pago: boolean } | null; ganho: number }
test("sorteio: cada conta, a dívida, o saldo, o livre e a tela Contas fixas batem com a conta feita por fora, também depois de janeiro virar", async () => {
  let s = Number(process.env.SEMENTE ?? 5); const sorte = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, um = <T>(xs: readonly T[]): T => xs[Math.floor(sorte() * xs.length)];
  const { comUsuario, emptyDoc, mutate, TESTE, usuarioAtual } = await import("../src/lib/store"), { linhasDasContas } = await import("../src/lib/contasFixas"), { getComputed } = await import("../src/lib/repo");
  const soma = (l: number[]) => r2(l.reduce((a, x) => a + x, 0)), on = (c: Mensal) => soma(c.partes.filter((p) => p.on).map((p) => p.v)), todas = (c: Mensal) => soma(c.partes.map((p) => p.v)), MOTO = "Parcela da moto", passos = new Map<string, number>();
  // (o preço novo pode ser menor que o que ela já pagou: aí não falta nada)
  const inteira = (c: Mensal) => (c.fim == null ? Math.max(c.cheia, todas(c)) : r2(c.fim + todas(c))), saiu = (c: Mensal) => r2(on(c) + (c.fim ?? 0)), falta = (c: Mensal) => r2(inteira(c) - saiu(c)), aDivida = (c: Mensal) => r2(c.fim == null ? 5000 - on(c) : 5100 - saiu(c));
  await pessoa(ini, "2026-12-10", async (f) => {
    const eu = await usuarioAtual();
    for (let h = 0; h < Number(process.env.HISTORIAS ?? 24); h++) await comUsuario(h % 2 ? eu : TESTE, async () => {
      const cerebro = h % 4 > 1, fez: string[] = [], pilha: Mundo[] = [];
      await f.dia("2026-12-10"); await mutate((d) => { for (const k of Object.keys(d) as (keyof Doc)[]) if (k !== "rev") delete d[k]; Object.assign(d, structuredClone(emptyDoc()), { semIniciativa: true }); ini(d); });
      await f.diz("saldo 9000"); await f.diz("dia 24 tenho que pagar 270 do vidraceiro");
      let w: Mundo = { m: { "Condomínio": { cheia: 620, partes: [], fim: null }, "Convênio": { cheia: 430, partes: [], fim: null }, [MOTO]: { cheia: 380, partes: [], fim: null } }, semanas: 0, previsto: { v: 270, pago: false }, ganho: 5200 };
      const confere = async (r: string) => {
        const em = `história ${h} (${cerebro ? "com" : "sem"} o cérebro): ${fez.join(" | ")} → ${r.split("\n")[0]}`, contas = Object.entries(w.m), jard = w.semanas * 120;
        for (const [nome, c] of contas) { const x = await no(nome); assert.deepEqual([nome, x.saiu, x.falta], [nome, saiu(c), falta(c)], em); }
        assert.equal(await divida(f), aDivida(w.m[MOTO]), em); assert.equal((await no("Jardineiro")).falta, 600 - jard, em);
        const pagou = r2(soma(contas.map(([, c]) => saiu(c))) + jard + (w.previsto?.pago ? w.previsto.v : 0)), { ds } = await getComputed(await hoje()), tela = linhasDasContas(ds.recurring, DEZ);
        assert.equal((await no("Condomínio")).livre, r2(w.ganho - soma(contas.map(([, c]) => inteira(c))) - 600 - (w.previsto?.v ?? 0)), em); assert.equal(await saldo(f), r2(9000 - pagou), em); // (o salário já tinha caído quando ela disse os 9.000: com ele apagado, o saldo fica, #350)
        assert.deepEqual(tela.map((x) => [x.r.conta, x.noMes]).sort(), [...contas.map(([n, c]) => [n, inteira(c)]), ["Jardineiro", 600]].sort(), em);
      };
      for (let k = 0; k < 7; k++) {
        const antes = structuredClone(w), nome = um(["Condomínio", "Convênio", MOTO, MOTO]), c = w.m[nome], n = nome.toLowerCase(), resta = r2(c.cheia - todas(c)), passo = um(["parte", "parte", "parte", "resto", "resto", "apaga", "corrige", "corrige", "troca", "troca", "mês", "previsto", "semana", "desfaz", "desfaz", "preço", "preço", "resto", "desmarca", "desmarca", "desmarca", "apaga"]);
        const daTela = async (i: number) => { const b = (await f.ler()).bills.filter((x) => x.month === DEZ && x.tipo === "Fixa" && x.previsto && [nome, nome === MOTO ? "Dívida: Consignado" : nome].includes(x.conta)); assert.equal(b.length, c.partes.length); return b.find((x) => x.valor === c.partes[i].v && x.pago === c.partes[i].on)!; };
        let r = "";
        if (passo === "desfaz") { if (!pilha.length) continue; w = pilha.pop()!; fez.push("desfazer"); r = await f.diz("desfazer"); }
        else if (passo === "parte") {
          const v = um([35, 48.5, 61, 74]) + c.partes.length; if (c.fim != null || resta - v < 90 || c.partes.length > 2) continue;
          const pela = nome === MOTO && sorte() < 0.4, frase = pela ? `paguei ${String(v).replace(".", ",")} da dívida do consignado` : `paguei ${c.partes.some((p) => p.on) ? "mais" : "só"} ${String(v).replace(".", ",")} d${nome === MOTO ? "a" : "o"} ${n}`; c.partes.push({ v, on: true });
          fez.push(frase); r = await f.diz(frase, cerebro && !pela ? paga(nome, v, "2026-12-10") : null);
        } else if (passo === "resto") { if (c.fim != null || !on(c)) continue; c.fim = resta; const frase = `${um(["paguei o resto", "terminei de pagar", "quitei o que faltava"])}`, fala = frase.startsWith("terminei") ? `${frase} ${nome === MOTO ? "a" : "o"} ${n}` : `${frase} d${nome === MOTO ? "a" : "o"} ${n}`; fez.push(fala); r = await f.diz(fala, cerebro ? paga(nome, null, "2026-12-10") : null); }
        else if (passo === "desmarca") { const qual = Object.keys(w.m).find((x) => w.m[x].fim != null); if (!qual) continue; w.m[qual].fim = null; fez.push(`desmarca ${qual}`); await toca("toggleRecurringAction", { id: qual === "Condomínio" ? 11 : qual === "Convênio" ? 12 : 14, month: DEZ, pago: "0" }); }
        // a tela de Contas fixas não entra no Desfazer: o preço novo vale também para o que ele devolver
        else if (passo === "preço") { if (nome === MOTO) continue; const v = um([95, 310, 455, 690]); fez.push(`preço ${n} ${v}`); for (const x of [w, ...pilha]) x.m[nome].cheia = v; await salva(v, nome === "Convênio" ? { id: 12, conta: nome, dia: 18 } : {}); }
        else if (passo === "mês") { if (sorte() < 0.5) continue; w = { m: Object.fromEntries(Object.entries(w.m).map(([x, y]) => [x, { cheia: y.cheia, partes: [], fim: null }])), semanas: 0, previsto: null, ganho: 0 }; fez.push("apaga o mês"); await toca("apagarMesAction", { mes: DEZ, confirma: "apagar" }); }
        else if (passo === "previsto") { if (!w.previsto || w.previsto.pago) continue; const v = um([270, 240, 295]); w.previsto = { v, pago: true }; fez.push(`paguei vidraceiro ${v}`); r = await f.diz(`paguei vidraceiro ${v}`, cerebro ? paga("Vidraceiro", v, "2026-12-10") : null); }
        else if (passo === "semana") { if (w.semanas > 2) continue; const frase = w.semanas++ ? "paguei mais 120 do jardineiro" : "paguei o jardineiro 120"; fez.push(frase); r = await f.diz(frase, cerebro ? paga("Jardineiro", 120, "2026-12-10") : null); }
        else {
          if (!c.partes.length) continue; const i = Math.floor(sorte() * c.partes.length), p = c.partes[i], b = await daTela(i); fez.push(`${passo} ${b.conta} ${p.v}`);
          if (passo === "apaga") { c.partes.splice(i, 1); await toca("deleteBillAction", { id: b.id }); }
          else if (passo === "troca") { p.on = !p.on; await toca("toggleBillAction", { id: b.id, pago: p.on ? "1" : "0" }); }
          else { p.v = r2(p.v + um([-12, 7.25, 16])); await toca("saveBillAction", { id: b.id, conta: b.conta, valor: String(p.v), dia: 10, tipo: "Fixa", ...(p.on ? { pago: "on" } : {}) }); }
        }
        if (passo !== "desfaz" && passo !== "preço") pilha.push(antes);
        passos.set(passo, (passos.get(passo) ?? 0) + 1); await confere(r);
      }
      // janeiro chega, e "o resto" é o de dezembro
      const nome = Object.keys(w.m).find((x) => w.m[x].fim == null && on(w.m[x]) && w.m[x].cheia > todas(w.m[x])); if (!nome) return;
      const c = w.m[nome], fala = `paguei o resto d${nome === MOTO ? "a" : "o"} ${nome.toLowerCase()}`; await f.dia("2027-01-14"); fez.push(`em janeiro: ${fala}`); c.fim = r2(c.cheia - todas(c));
      const r = await f.diz(fala, cerebro ? paga(nome, null, "2027-01-14") : null); passos.set("em janeiro", (passos.get("em janeiro") ?? 0) + 1);
      const x = await no(nome), y = await no(nome, JAN), em = `história ${h}: ${fez.join(" | ")} → ${r}`; assert.deepEqual([x.saiu, x.falta, y.saiu, y.falta], [saiu(c), falta(c), 0, c.cheia], em); assert.equal(await divida(f), aDivida(w.m[MOTO]), em);
    });
  });
  if (process.env.SAIDA) (await import("node:fs")).writeFileSync(process.env.SAIDA, JSON.stringify([...passos], null, 1));
});
