import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "extrato-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-11-30";

// extrato fictício de 3 meses, colado em texto
const EXTRATO = [
  "05/09 PIX RECEBIDO EMPRESA EXEMPLO SALARIO 3.200,00 C",
  "10/09 PIX ENVIADO IMOBILIARIA MODELO -900,00",
  "15/09 DEBITO AUTOMATICO NET INTERNET -99,90",
  "12/09 UBER TRIP -18,40",
  "13/09 UBER TRIP -22,10",
  "14/09 UBER TRIP -15,00",
  "20/09 MERCADO BOA VISTA -230,55",
  "05/10 PIX RECEBIDO EMPRESA EXEMPLO SALARIO 3.200,00 C",
  "10/10 PIX ENVIADO IMOBILIARIA MODELO -900,00",
  "15/10 DEBITO AUTOMATICO NET INTERNET -99,90",
  "11/10 UBER TRIP -19,90",
  "12/10 UBER TRIP -25,00",
  "17/10 UBER TRIP -12,30",
  "05/11 PIX RECEBIDO EMPRESA EXEMPLO SALARIO 3.200,00 C",
  "10/11 PIX ENVIADO IMOBILIARIA MODELO -900,00",
  "15/11 DEBITO AUTOMATICO NET INTERNET -99,90",
  "18/11 FARMACIA CENTRAL -45,00",
].join("\n");

test("extrato colado: acha o que se repete todo mês e deixa de fora o dia a dia", async () => {
  const { pareceExtrato, lerExtratoTexto, mesclarExtrato, recorrentes, mesesLidos } = await import("../src/lib/extrato");
  assert.ok(pareceExtrato(EXTRATO));
  assert.equal(pareceExtrato("gastei 20 no mercado\nuber 15"), false);
  const e = mesclarExtrato(undefined, lerExtratoTexto(EXTRATO, T), T);
  assert.deepEqual(mesesLidos(e), ["2026-09", "2026-10", "2026-11"]);
  const r = recorrentes(e, T);
  const contas = r.filter((i) => i.kind === "contaFixa").map((i: any) => [i.valor, i.dia]);
  assert.deepEqual(contas.sort(), [[900, 10], [99.9, 15]]);
  const ganhos = r.filter((i) => i.kind === "ganhoFixo") as any[];
  assert.equal(ganhos.length, 1);
  assert.equal(ganhos[0].descricao, "Salário");
  assert.equal(ganhos[0].valor, 3200);
  assert.equal(ganhos[0].dia, 5);
  assert.equal(r.length, 3, "Uber (várias vezes no mês), mercado e farmácia não viram conta fixa");
});

test("parcela vista no extrato: segue com o número certo; a que já acabou fica de fora", async () => {
  const { recorrentes } = await import("../src/lib/extrato");
  const g = (nome: string, atual: number, total: number) => ({
    nome, tipo: "saida" as const, natureza: "parcela", parcelaAtual: atual, parcelasTotal: total,
    ocorrencias: [{ data: "2026-09-20", valor: 300 }, { data: "2026-10-20", valor: 300 }],
  });
  const r = recorrentes({ grupos: [g("Celular", 4, 10), g("Sofá", 10, 10)], atualizadoEm: "" }, T) as any[];
  assert.equal(r.length, 1);
  assert.equal(r[0].conta, "Celular");
  assert.equal(r[0].parcelas, 10);
  assert.equal(r[0].parcelaAtual, 5, "outubro era a 4ª; novembro é a 5ª");
});

test("na conversa: um mês só pede os outros; três meses cadastram o que se repete", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Dani", "dani", "senha-da-dani");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    const so = EXTRATO.split("\n").filter((l) => l.includes("/09")).join("\n");
    const um = await runText(so, { source: "app", today: T });
    assert.equal(um.changed, false);
    assert.match(um.reply, /Já li setembro\. Faltam \*novembro\* \(até hoje\) e \*outubro\*/);
    // daqui em diante, como quem já passou do começo guiado
    await mutate((d) => { d.comecoFeito = T; });
    const tres = await runText(EXTRATO, { source: "app", today: T });
    assert.ok(tres.changed);
    assert.match(tres.reply, /Li os extratos de set, out e nov/);
    assert.match(tres.reply, /Em \*setembro\* e \*outubro\*: entraram \*R\$\s6\.400,00\* e saíram/, "os meses de antes ficam guardados à parte");
    const d = await readDoc();
    assert.equal(d.recurring.length, 2);
    assert.ok(d.incomes.some((i) => i.descricao === "Salário" && i.ganhoManual === 3200));
    assert.equal(d.bills.length, 1, "só o gasto deste mês que não é conta fixa (a farmácia) virou lançamento");
    assert.equal(d.bills[0].month, "2026-11");
    assert.match(d.bills[0].conta, /farmacia/i);
    assert.match(tres.reply, /Lancei 1 gasto de novembro/);
    assert.match(tres.reply, /Marquei como pagas este mês/);
    assert.equal(d.recurringPaid.filter((p) => p.month === "2026-11" && p.pago).length, 2, "aluguel e internet pagos em novembro");
    assert.match(d.conversa[d.conversa.length - 2].texto, /Extrato colado/);
    // mandar de novo não cadastra duas vezes
    const de_novo = await runText(EXTRATO, { source: "app", today: T });
    assert.equal(de_novo.changed, false);
    assert.match(de_novo.reply, /já estava cadastrado/);
  });
});

test("VR que estava como conta fixa vira ganho sozinho e a conversa pergunta, sem falar de mais ninguém", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { getComputed, ops } = await import("../src/lib/repo");
  const { runText } = await import("../src/lib/commands");
  const { confirmarVr, vrAtual } = await import("../src/lib/vr");
  const r = await criarUsuario("Eva", "eva", "senha-da-eva");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      ops.ensureMonth(d, "2026-11");
      ops.addRecurring(d, { conta: "VR", valor: 800, dia: 1, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", categoria: null } as any);
    });
    const { doc } = await getComputed(T);
    assert.equal(doc.recurring.length, 0, "saiu das contas");
    assert.equal(doc.confirmarVR, true);
    assert.ok(!doc.incomes.some((i) => i.month === "2026-11" && i.descricao.startsWith("VR")), "o dia 1º de novembro já passou: começa em dezembro");
    assert.deepEqual(vrAtual(doc, T), { nome: "VR (vale-refeição)", valor: 800, dia: 1 });
    const msg = doc.conversa[doc.conversa.length - 1].texto;
    assert.match(msg, /Você vai receber o VR em dinheiro\?/);
    assert.match(msg, /VR separado/);
    assert.doesNotMatch(msg, /administrador|Lucas/i);
    // a correção vale uma vez e dá para desfazer
    assert.equal((await getComputed(T)).doc.recurring.length, 0);

    // ela confirma pela conversa o valor e o dia
    const ok = await runText("VR 720, cai dia 3", { source: "app", today: T });
    assert.ok(ok.changed);
    const d2 = await readDoc();
    assert.equal(d2.confirmarVR, false);
    assert.deepEqual(vrAtual(d2, T), { nome: "VR (vale-refeição)", valor: 720, dia: 3 });

    // ou pede o VR separado do dinheiro do mês
    const sep = await runText("quero o VR separado", { source: "app", today: T });
    assert.ok(sep.changed);
    assert.match(sep.reply, /fica separado/);
    assert.equal(vrAtual(await readDoc(), T), null);

    // pelo cartão do Mês também confirma
    await mutate((d) => {
      ops.addIncome(d, { month: "2026-12", descricao: "VR (vale-refeição)", tipo: "Fixo", valorSistema: null, ganhoManual: 800, status: "Pendente", valorRecebido: null, obs: null, dia: 1 });
      d.confirmarVR = true;
      confirmarVr(d, 650, 2, T);
    });
    const d3 = await readDoc();
    assert.equal(d3.confirmarVR, false);
    assert.deepEqual(vrAtual(d3, T), { nome: "VR (vale-refeição)", valor: 650, dia: 2 });
  });
});

test("Depois do extrato, a conversa confere o que montou: 'tira o 2' tira, 'sim' fecha, o resto segue normal", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const r = await criarUsuario("Lia", "lia", "senha-da-lia");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    // primeiro, como ver os meses de antes; depois, a lista
    assert.match((await runText(EXTRATO, { source: "app", today: T })).reply, /Li \*3 meses\*[\s\S]*Como você quer ver no app\?/);
    const tres = await runText("só a média", { source: "app", today: T });
    assert.match(tres.reply, /\*Entra todo mês\*\n1\. Salário/);
    assert.match(tres.reply, /\*Sai todo mês\*\n2\. /);
    assert.match(tres.reply, /Achei isto nos seus extratos\. Confere para mim\?/);
    let d = await readDoc();
    assert.equal(d.revisaoExtrato?.itens.length, 3);
    assert.equal(d.recurring.length, 2);
    // uma mensagem comum no meio não é confundida com a conferência
    const gasto = await runText("gastei 10 no café", { source: "app", today: T });
    assert.match(gasto.reply, /Anotado/);
    // pelo nome
    const tira = await runText("tira a internet, não é fixa", { source: "app", today: T });
    assert.match(tira.reply, /Tirei: Net internet/i);
    d = await readDoc();
    assert.equal(d.recurring.length, 1);
    assert.ok(!d.recurring.some((x) => /internet/i.test(x.conta)));
    // pelo número da lista (o 2 é a imobiliária)
    const tira2 = await runText("tira o 2", { source: "app", today: T });
    assert.match(tira2.reply, /Tirei: Imobiliaria modelo/i);
    d = await readDoc();
    assert.equal(d.recurring.length, 0);
    assert.ok(d.incomes.some((i) => i.descricao === "Salário"), "o salário continua");
    const sim = await runText("sim", { source: "app", today: T });
    assert.match(sim.reply, /Fechado/);
    assert.equal((await readDoc()).revisaoExtrato, undefined);
    // depois de fechado, "sim" não é mais sobre o extrato
    const outro = await runText("sim", { source: "app", today: T });
    assert.doesNotMatch(outro.reply, /Fechado/);
  });
});

test("extrato de quem não tem valor fixo: o que entrou este mês vira ganho, e a comissão fica com o valor que caiu de verdade", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { saveSettings } = await import("../src/lib/repo");
  const HOJE = "2026-12-17";
  const AUTONOMO = [
    "03/10 PIX RECEBIDO MARIA SOUZA 300,00 C", "09/10 PIX RECEBIDO JOAO LIMA 450,00 C", "10/10 PIX ENVIADO IMOBILIARIA MODELO -900,00", "15/10 DEBITO AUTOMATICO NET INTERNET -99,90",
    "04/11 PIX RECEBIDO ANA REIS 620,00 C", "18/11 PIX RECEBIDO JOAO LIMA 500,00 C", "10/11 PIX ENVIADO IMOBILIARIA MODELO -900,00", "15/11 DEBITO AUTOMATICO NET INTERNET -99,90",
    "02/12 PIX RECEBIDO PEDRO ALVES 700,00 C", "12/12 PIX RECEBIDO JOAO LIMA 480,00 C", "10/12 PIX ENVIADO IMOBILIARIA MODELO -900,00", "15/12 DEBITO AUTOMATICO NET INTERNET -99,90",
  ].join("\n");
  const a = await criarUsuario("Auto", "autonomo", "senha-do-auto");
  assert.ok(a.usuario, a.erro);
  await comUsuario(a.usuario!.id, async () => {
    await saveSettings({ recebe: "variavel", perfil: "clt" });
    const r = await runText(AUTONOMO, { source: "whatsapp", today: HOJE });
    assert.match(r.reply, /Também entrou em dezembro, e já conta no seu mês:\n• Pedro alves: R\$ 700,00 \(02\/12\)/);
    const { getComputed } = await import("../src/lib/repo");
    const { livreDoMes } = await import("../src/lib/diaADia");
    assert.equal(livreDoMes((await getComputed(HOJE)).c.overview.atual!).livre, 180.1, "o livre já conta o que entrou");
    const d = await readDoc();
    assert.ok(d.incomes.some((i) => i.month === "2026-12" && i.descricao === "Pedro alves" && i.ganhoManual === 700 && i.status === "Recebido"));
    assert.ok(!d.incomes.some((i) => /maria|ana reis/i.test(i.descricao)), "o que entrou em meses passados não é lançado");
    const de_novo = await runText(AUTONOMO, { source: "whatsapp", today: HOJE });
    assert.equal((await readDoc()).incomes.filter((i) => i.descricao === "Pedro alves").length, 1, "mandar de novo não lança duas vezes");
    assert.doesNotMatch(de_novo.reply, /Também entrou/);
  });
  const VENDEDOR = [
    "05/10 PIX RECEBIDO LOJA EXEMPLO SALARIO 2.000,00 C", "15/10 PIX RECEBIDO LOJA EXEMPLO COMISSAO 850,00 C", "10/10 PIX ENVIADO IMOBILIARIA MODELO -900,00",
    "05/11 PIX RECEBIDO LOJA EXEMPLO SALARIO 2.000,00 C", "16/11 PIX RECEBIDO LOJA EXEMPLO COMISSAO 1.420,00 C", "10/11 PIX ENVIADO IMOBILIARIA MODELO -900,00",
    "05/12 PIX RECEBIDO LOJA EXEMPLO SALARIO 2.000,00 C", "15/12 PIX RECEBIDO LOJA EXEMPLO COMISSAO 610,00 C", "10/12 PIX ENVIADO IMOBILIARIA MODELO -900,00",
  ].join("\n");
  const v = await criarUsuario("Vende", "vendedor", "senha-do-vende");
  assert.ok(v.usuario, v.erro);
  await comUsuario(v.usuario!.id, async () => {
    await saveSettings({ recebe: "comissao", perfil: "comissao", taxaComissao: 0 });
    await runText(VENDEDOR, { source: "whatsapp", today: HOJE });
    const com = (await readDoc()).incomes.find((i) => i.month === "2026-12" && /comissao/i.test(i.descricao));
    assert.equal(com?.ganhoManual, 610, "dezembro fica com os 610 que caíram, não com a média dos 3 meses");
    assert.equal(com?.status, "Recebido");
  });
});

test("saldo de um banco só é conferência, não gasto", async () => {
  const { saldoPorBanco } = await import("../src/lib/bancos");
  assert.deepEqual(saldoPorBanco("saldo Nubank 1200")?.map((b) => b.valor), [1200]);
  assert.equal(saldoPorBanco("saldo mercado 1200"), null, "o que não é banco conhecido segue como antes");
});
