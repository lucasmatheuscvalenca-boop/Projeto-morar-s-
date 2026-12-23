// Auditoria de 8/12/2026, datas que se aproximam: a virada do ano (31/12 → 1/1), a madrugada, o 13º e os lembretes
// tarde da noite. Cada teste reproduz um erro achado (e falhava antes da correção). Dados fictícios; relógio parado.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud812-datas-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("sem rede nos testes"); }) as typeof fetch;
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-08T15:00:00.000Z") });

/** Põe o relógio neste instante (com o fuso: Recife é UTC−3). */
const relogio = (iso: string) => mock.timers.setTime(Date.parse(iso));

const inc = (id: number, month: string, descricao: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Pendente", valorRecebido: null, obs: null, auto: false, ordem: id, ...extra,
});
const rec = (id: number, conta: string, valor: number, dia: number | null) => ({ id, conta, valor, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const bill = (id: number, month: string, conta: string, valor: number, dia: number) => ({
  id, month, conta, tipo: "Variável", dia, valor, pago: true, noCartao: false, origem: "app", createdAt: `${month}-${String(dia).padStart(2, "0")}T15:00:00Z`,
});

/** Uma pessoa nova (só dados fictícios), com o que `prep` põe nos dados dela; `fn` roda como ela. */
async function pessoa<R>(login: string, prep: (d: any) => void, fn: (uid: string) => Promise<R>): Promise<R> {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(login, login, "senha-de-teste-123");
  assert.ok(r.usuario, r.erro);
  return comUsuario(r.usuario!.id, async () => {
    await mutate((d: any) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      prep(d);
    });
    return fn(r.usuario!.id);
  });
}

test("#1 pagamento por aproximação à 0h30 de 1/1: a compra fica no dia 1 (e na fatura dele), não na noite de 31/12", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await pessoa(
    "atalhovirada",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      d.incomes = [inc(1, "2026-12", "Salário", 4000, { status: "Recebido", dia: 5 }), inc(2, "2027-01", "Salário", 4000, { dia: 5 })];
      d.settings.cartao = { nome: "Cartão", fechamento: 1, vencimento: 8, limite: null, desde: "2026-11-01" };
    },
    async () => {
      // como a rota do atalho chama (sem "today" nem "hora"): 1/1 às 0h30 em Recife
      relogio("2027-01-01T03:30:00Z");
      const r = await runText("gastei 120 no Bar da Virada no cartão", { source: "app", rotulo: "Pagamento por aproximação: Bar da Virada R$ 120,00", aproximacao: true });
      assert.doesNotMatch(r.reply, /madrugada/i);
      const b = (await readDoc()).bills.find((x) => /Bar da Virada/.test(x.conta));
      assert.ok(b);
      assert.deepEqual({ month: b!.month, dia: b!.dia }, { month: "2027-01", dia: 1 });
      // escrito na conversa de madrugada, continua contando na noite anterior
      const w = await runText("gastei 80 no Quiosque da Praia no cartão", { source: "app", hora: 0 });
      assert.match(w.reply, /madrugada conta no dia anterior/i);
      const q = (await readDoc()).bills.find((x) => /Quiosque/.test(x.conta));
      assert.deepEqual({ month: q!.month, dia: q!.dia }, { month: "2026-12", dia: 31 });
    },
  );
});

test("#2 aluguel de janeiro pago em 31/12: a conferência bate e o saldo não cai de novo na virada", async () => {
  const { runText } = await import("../src/lib/commands");
  const { pagarPorRef } = await import("../src/lib/contaPorRef");
  const { getComputed, mesDoComeco } = await import("../src/lib/repo");
  const { saldoDeHoje } = await import("../src/lib/saldo");
  await pessoa(
    "aluguelantes",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: 1500 }];
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { status: "Recebido", dia: 5 })];
      d.recurring = [rec(10, "Aluguel", 1500, 1)];
      d.recurringPaid = [{ recurringId: 10, month: "2026-12", pago: true }];
    },
    async () => {
      // 31/12 10h: "Paguei" no aviso "Aluguel vence amanhã" (o aluguel de janeiro)
      relogio("2026-12-31T13:00:00Z");
      await pagarPorRef("rec:10:2027-01", "app");
      // 31/12 20h: o banco já mostra o aluguel pago (5.000 − 1.500 − 1.500 guardados − 1.500 de janeiro)
      relogio("2026-12-31T23:00:00Z");
      const r1 = await runText("saldo 500", { source: "app", today: "2026-12-31", hora: 20 });
      assert.match(r1.reply, /Bateu/, r1.reply);
      // 1/1: nada mudou na conta; antes, o saldo do app caía para −1.000
      relogio("2027-01-01T15:00:00Z");
      const { c, doc } = await getComputed("2027-01-01");
      assert.equal(saldoDeHoje(doc, c, mesDoComeco(doc)), 500);
      relogio("2027-01-02T15:00:00Z");
      const r2 = await runText("saldo 500", { source: "app", today: "2027-01-02", hora: 12 });
      assert.match(r2.reply, /Bateu/, r2.reply);
    },
  );
});

test("#2 a conferência guardada antes da mudança não pula: segue comparada na conta antiga", async () => {
  const { getComputed, mesDoComeco } = await import("../src/lib/repo");
  const { saldoDeHoje, totaisDoApp } = await import("../src/lib/saldo");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  await pessoa(
    "conferenciaantiga",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: 1500 }, { key: "2027-01", guardado: null }];
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { status: "Recebido", dia: 5 })];
      d.recurring = [rec(10, "Aluguel", 1500, 1)];
      // o aluguel de janeiro já pago (e já fora do banco) quando a conferência antiga foi guardada
      d.recurringPaid = [{ recurringId: 10, month: "2026-12", pago: true }, { recurringId: 10, month: "2027-01", pago: true }];
    },
    async () => {
      relogio("2026-12-20T15:00:00Z");
      const { mutate } = await import("../src/lib/store");
      await mutate((d) => {
        // como era guardada antes (sem a versão): totais só dos meses já começados
        const velho = totaisDoApp(computeAll(datasetOf(d), "2026-12-20"), 1);
        d.saldos = [{ em: new Date().toISOString(), saldo: 500, ...velho, diferenca: null }];
      });
      const { c, doc } = await getComputed("2026-12-20");
      assert.equal(saldoDeHoje(doc, c, mesDoComeco(doc)), 500, "no dia da mudança, o saldo de quem já tinha conferido não muda");
    },
  );
});

test("#3 fechar dezembro com \"passou para janeiro\": a sobra não entra de novo no saldo da conta", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed, mesDoComeco } = await import("../src/lib/repo");
  const { saldoDeHoje } = await import("../src/lib/saldo");
  const { mutate } = await import("../src/lib/store");
  const { fecharMes } = await import("../src/lib/fechar");
  await pessoa(
    "sobravirada",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: 1500 }];
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { status: "Recebido", dia: 5 })];
      d.recurring = [rec(10, "Aluguel", 1500, 10)];
      d.recurringPaid = [{ recurringId: 10, month: "2026-12", pago: true }];
      d.bills = [bill(20, "2026-12", "Mercado", 1200, 12)];
      // conferência de 20/12 (guardada antes da mudança, sem versão): o banco tinha 800
      d.saldos = [{ em: "2026-12-20T15:00:00.000Z", saldo: 800, recebido: 5000, pago: 2700, guardado: 1500, diferenca: 0 }];
    },
    async () => {
      relogio("2027-01-02T13:00:00Z");
      await getComputed("2027-01-02");
      // o botão "Passou para janeiro" no Mês
      await mutate((d) => fecharMes(d, "2026-12", "2027-01-02", "sobra"));
      const { c, doc } = await getComputed("2027-01-02");
      assert.ok(doc.incomes.some((i) => i.descricao === "Sobra de dezembro" && i.month === "2027-01"));
      assert.equal(saldoDeHoje(doc, c, mesDoComeco(doc)), 800, "o banco continua com 800");
      const r = await runText("saldo 800", { source: "app", today: "2027-01-02", hora: 12 });
      assert.match(r.reply, /Bateu/, r.reply);
    },
  );
});

test("#3 a sobra de antes da marca é reconhecida pelo nome; a anotada na conversa é dinheiro novo", async () => {
  const { sobraJaNaConta } = await import("../src/lib/saldo");
  const base = { tipo: "Outro" as const, obs: null };
  assert.equal(sobraJaNaConta({ ...base, descricao: "Sobra de novembro", month: "2026-12" }), true);
  assert.equal(sobraJaNaConta({ ...base, descricao: "Sobra de dezembro", month: "2027-01" }), true);
  assert.equal(sobraJaNaConta({ ...base, descricao: "Sobra de novembro", month: "2027-01" }), false, "o nome não bate com o mês anterior");
  assert.equal(sobraJaNaConta({ ...base, descricao: "sobra de outubro", month: "2026-11", obs: "Lançado pelo app" }), false);
  assert.equal(sobraJaNaConta({ ...base, descricao: "Sobra da vaquinha", month: "2026-12" }), false);
  assert.equal(sobraJaNaConta({ ...base, descricao: "Qualquer nome", month: "2026-12", jaNaConta: true }), true);
});

test("#5 a luz de dezembro vencida e não paga continua no ícone, nos avisos e no lembrete em 1/1", async () => {
  const { previewDaily } = await import("../src/lib/notify");
  const { getComputed } = await import("../src/lib/repo");
  const { contasDoBadge } = await import("../src/lib/badge");
  const { escolherLembrete } = await import("../src/lib/lembretes");
  await pessoa(
    "luzvencida",
    (d) => {
      // (dezembro com o guardado anotado: no dia 1 o lembrete não pergunta quanto foi guardado)
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: 1500 }];
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { status: "Recebido", dia: 5 })];
      d.recurring = [rec(10, "Luz", 180, 28), rec(11, "Internet", 99.9, 20)];
      d.recurringPaid = [{ recurringId: 11, month: "2026-12", pago: true }];
      d.atividade = { dias: { "2026-12-30": 1, "2026-12-31": 1, "2027-01-01": 1 } };
    },
    async () => {
      relogio("2027-01-01T15:00:00Z");
      const hoje = "2027-01-01";
      const { c, doc, ds } = await getComputed(hoje);
      assert.equal(contasDoBadge(c, hoje, ds), 1, "a luz de dezembro continua no número do ícone");
      const avisos = await previewDaily(hoje);
      const vencida = avisos.find((a) => a.title === "Conta vencida" && /Luz/.test(a.body));
      assert.ok(vencida, JSON.stringify(avisos.map((a) => a.title)));
      // a chave é a do mês da conta: o aviso que já saiu em dezembro não se repete
      assert.equal(vencida!.key, "vencida:2026-12:r10");
      assert.equal(vencida!.ref, "rec:10:2026-12", "o \"Paguei\" do aviso marca a luz de dezembro");
      const l = escolherLembrete(c, doc, hoje, 12, { ds });
      assert.match(l.payload.title, /Luz venceu dia \d\d\/12/);
      // só na primeira semana: no dia 8 a conta de dezembro que ninguém marcou sai (não faz barulho o mês inteiro)
      const dia8 = await getComputed("2027-01-08");
      assert.equal(contasDoBadge(dia8.c, "2027-01-08", dia8.ds), 0);
    },
  );
});

test("#6 \"recebi o salário\" em 2/1 com o de dezembro ainda a receber: marca o de dezembro", async () => {
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  await pessoa(
    "salarioatrasado",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }, { key: "2027-01", guardado: null }];
      d.incomes = [
        inc(1, "2026-12", "Salário", 5000, { dia: 30 }),
        inc(2, "2027-01", "Salário", 5000, { dia: 30 }),
        inc(3, "2027-01", "Saldo do mês anterior", 0, { tipo: "Saldo anterior", auto: true, ganhoManual: null, ordem: 0 }),
      ];
      d.recurring = [rec(10, "Aluguel", 1500, 10)];
    },
    async () => {
      relogio("2027-01-02T13:00:00Z");
      const r = await runText("recebi o salário", { source: "app", today: "2027-01-02", hora: 10 });
      assert.match(r.reply, /dezembro/i, r.reply);
      assert.match(r.reply, /Se era o deste mês/, r.reply);
      const d = await readDoc();
      const status = Object.fromEntries(d.incomes.filter((i) => i.descricao === "Salário").map((i) => [i.month, i.status]));
      assert.deepEqual(status, { "2026-12": "Recebido", "2027-01": "Pendente" });
      // em 20/1, janeiro não conta o salário duas vezes (o de dezembro não passa para lá como "saldo do mês anterior")
      const jan = computeAll(datasetOf(d), "2027-01-20").months.find((m) => m.key === "2027-01")!;
      assert.equal(jan.ganhos, 5000);
      // mandando de novo, é o de janeiro
      const r2 = await runText("recebi o salário", { source: "app", today: "2027-01-02", hora: 10 });
      assert.doesNotMatch(r2.reply, /dezembro/i, r2.reply);
      assert.equal((await readDoc()).incomes.find((i) => i.descricao === "Salário" && i.month === "2027-01")!.status, "Recebido");
    },
  );
});

test("#7 em 28/12, com o salário só em 5/1: o por dia reparte o que está na conta até lá; em 1/1 o texto não se contradiz", async () => {
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const { apertoDeHoje } = await import("../src/lib/projecao");
  const { mutate } = await import("../src/lib/store");
  await pessoa(
    "pordiavirada",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: 1500 }];
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { status: "Recebido", dia: 5 })];
      d.recurring = [rec(10, "Aluguel", 1500, 10)];
      d.recurringPaid = [{ recurringId: 10, month: "2026-12", pago: true }];
      d.bills = [bill(20, "2026-12", "Mercado", 1200, 12)];
      d.saldos = [{ em: "2026-12-20T15:00:00.000Z", saldo: 800, recebido: 5000, pago: 2700, guardado: 1500, diferenca: 0 }];
    },
    async () => {
      relogio("2026-12-28T12:00:00Z");
      const g = await getComputed("2026-12-28");
      const a = apertoDeHoje(g.c, g.doc, "2026-12-28");
      // R$ 800 na conta para 28/12 a 4/1 (8 dias): R$ 100 por dia, não os R$ 200 dos 4 dias de dezembro
      assert.deepEqual(a && { porDia: a.porDia, entra: a.entra, dias: a.dias, proximoMes: a.proximoMes }, { porDia: 100, entra: 5, dias: 8, proximoMes: true });
      const r = await runText("quanto posso gastar hoje?", { source: "app", today: "2026-12-28", hora: 9 });
      assert.match(r.reply, /Para hoje dá \*R\$\s?100,00\*/, r.reply);
      // gastou tudo até 31/12: em 1/1 a conta está zerada e o salário cai dia 5
      await mutate((d) => {
        for (const [i, dia] of [28, 29, 30, 31].entries()) d.bills.push({ ...bill(30 + i, "2026-12", "Festas", 200, dia) } as never);
      });
      relogio("2027-01-01T12:00:00Z");
      const r1 = await runText("quanto posso gastar hoje?", { source: "app", today: "2027-01-01", hora: 9 });
      assert.doesNotMatch(r1.reply, /o mês está sem folga \(livre R\$\s?2\.000,00\)/, r1.reply);
      assert.match(r1.reply, /até o dinheiro cair \(dia 5\)/, r1.reply);
    },
  );
});

test("#8 calendário em 28/12: as contas de janeiro já aparecem, mesmo com janeiro ainda não aberto no app", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { novoTokenCalendario } = await import("../src/lib/calendario");
  const { GET } = await import("../src/app/api/calendario/[token]/route");
  const { NextRequest } = await import("next/server");
  relogio("2026-12-28T15:00:00Z");
  const uid = await pessoa(
    "calendariovirada",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [inc(1, "2026-12", "Salário", 5000, { status: "Recebido", dia: 5 })];
      d.recurring = [rec(10, "Aluguel", 1500, 1), rec(11, "Escola", 900, 2), rec(12, "Luz", 180, 28)];
    },
    async (id) => id,
  );
  const token = novoTokenCalendario(uid);
  await comUsuario(uid, () => mutate((d) => {
    d.calendario = { token, criadoEm: "2026-12-28T15:00:00.000Z" };
  }));
  const r = await GET(new NextRequest(`http://local/api/calendario/${token}.ics`), { params: Promise.resolve({ token: `${token}.ics` }) });
  const ics = await r.text();
  assert.match(ics, /DTSTART;VALUE=DATE:20270101[\s\S]*?SUMMARY:Aluguel/, "aluguel de 1/1");
  assert.match(ics, /DTSTART;VALUE=DATE:20270102[\s\S]*?SUMMARY:Escola/, "escola de 2/1");
  assert.match(ics, /DTSTART;VALUE=DATE:20270105[\s\S]*?SUMMARY:Cai: Salário/, "o salário de janeiro também");
});

test("#9 13º, PLR e o que \"vou receber\" entram uma vez só, como ganho a receber (nem fixo, nem gasto)", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const { runText } = await import("../src/lib/commands");
  const { getComputed } = await import("../src/lib/repo");
  const hoje = "2026-12-08";
  for (const msg of ["13º salário 2500 cai dia 18", "décimo terceiro 2500 cai dia 18", "segunda parcela do 13º de 2500 dia 18", "vou receber o 13º de 2500 dia 18"])
    assert.deepEqual(parseMessage(msg, hoje), [{ kind: "ganhoFixo", descricao: "13º salário", valor: 2500, dia: 18, parcelas: 1 }], msg);
  assert.deepEqual(parseMessage("PLR 4000 cai dia 20", hoje), [{ kind: "ganhoFixo", descricao: "PLR", valor: 4000, dia: 20, parcelas: 1 }]);
  assert.deepEqual(parseMessage("vou receber 300 do Caio dia 18", hoje), [{ kind: "ganhoFixo", descricao: "Caio", valor: 300, dia: 18, parcelas: 1 }]);
  // o salário continua fixo; "recebi o 13º" continua sendo recebimento
  assert.deepEqual(parseMessage("salário 3500 cai dia 5", hoje), [{ kind: "ganhoFixo", descricao: "Salário", valor: 3500, dia: 5 }]);
  assert.equal(parseMessage("recebi o 13º 2500", hoje)[0].kind, "recebimento");
  await pessoa(
    "decimoterceiro",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [inc(1, "2026-12", "Salário", 4000, { status: "Recebido", dia: 5 })];
      d.recurring = [rec(10, "Aluguel", 1500, 10)];
    },
    async () => {
      relogio("2026-12-08T15:00:00Z");
      const r = await runText("13º salário 2500 cai dia 18", { source: "app", today: hoje, hora: 12 });
      assert.match(r.reply, /só uma vez/, r.reply);
      relogio("2027-01-02T15:00:00Z");
      const { c } = await getComputed("2027-01-02");
      const nomes = (k: string) => c.months.find((m) => m.key === k)!.incomes.filter((i) => !i.auto).map((i) => i.descricao);
      assert.deepEqual(nomes("2026-12"), ["Salário", "13º salário"]);
      assert.deepEqual(nomes("2027-01"), ["Salário"], "o 13º não se repete em janeiro");
    },
  );
});

test("#10 lembretes tarde da noite: 23h50 sai na última rodada, meia-noite e 0h na véspera, e a resposta diz quando", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const { avisosDevidos } = await import("../src/lib/compromissos");
  const { runText } = await import("../src/lib/commands");
  // 31/12 às 20h em Recife
  relogio("2026-12-31T23:00:00Z");
  assert.deepEqual(parseMessage("me lembra à meia-noite de mandar mensagem pra vó", "2026-12-31"), [{ kind: "compromisso", tipo: "lembrete", titulo: "Mandar mensagem pra vó", data: "2027-01-01", hora: "00:00" }]);
  assert.deepEqual(parseMessage("me lembra dia 31 à meia-noite de ligar pra vó", "2026-12-30"), [{ kind: "compromisso", tipo: "lembrete", titulo: "Ligar pra vó", data: "2027-01-01", hora: "00:00" }]);
  assert.deepEqual(parseMessage("me lembra amanhã às 0h de pagar o boleto", "2026-12-31"), [{ kind: "compromisso", tipo: "lembrete", titulo: "Pagar o boleto", data: "2027-01-01", hora: "00:00" }]);

  const tarde = { id: 1, tipo: "lembrete" as const, titulo: "Mandar mensagem pra vó", data: "2026-12-31", hora: "23:50", criadoEm: "" };
  // a última rodada do dia (23h05) já manda; antes, nenhuma rodada mandava e o lembrete se perdia
  assert.equal(avisosDevidos(tarde, "2026-12-31", 22 * 60 + 35, []).length, 0);
  const ultima = avisosDevidos(tarde, "2026-12-31", 23 * 60 + 5, []);
  assert.equal(ultima.length, 1);
  assert.match(ultima[0].corpo, /às 23h50/);
  // se nenhuma rodada da noite mandou, vai na primeira da manhã seguinte
  assert.match(avisosDevidos(tarde, "2027-01-01", 6 * 60 + 5, [])[0]?.corpo ?? "", /Era para ontem às 23h50/);
  assert.equal(avisosDevidos(tarde, "2027-01-01", 6 * 60 + 5, ["lemb:1"]).length, 0, "uma vez só");

  const zero = { id: 2, tipo: "lembrete" as const, titulo: "Pagar o boleto", data: "2027-01-01", hora: "00:00", criadoEm: "" };
  assert.equal(avisosDevidos(zero, "2026-12-31", 23 * 60 + 5, []).length, 1, "o da 0h sai na última rodada da véspera, não às 6h");
  // os de sempre não mudam
  const manha = { id: 3, tipo: "lembrete" as const, titulo: "Ligar pro banco", data: "2026-12-31", hora: "10:00", criadoEm: "" };
  assert.equal(avisosDevidos(manha, "2026-12-31", 9 * 60 + 5, []).length, 0);
  assert.equal(avisosDevidos(manha, "2026-12-31", 10 * 60 + 5, [])[0]?.corpo, "Você pediu para eu lembrar às 10h.");

  await pessoa(
    "lembretenoite",
    (d) => {
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
    },
    async () => {
      const r = await runText("me lembra às 23h50 de mandar mensagem pra vó", { source: "app", today: "2026-12-31", hora: 20 });
      assert.match(r.reply, /por volta das 23h/, r.reply);
      const z = await runText("me lembra amanhã às 0h de pagar o boleto", { source: "app", today: "2026-12-31", hora: 20 });
      assert.match(z.reply, /noite anterior, por volta das 23h/, z.reply);
    },
  );
});

test("#12 \"uber 20 2/1\" escrito em 31/12 é de 2/1/2027, não de janeiro passado", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  assert.deepEqual(parseMessage("uber 20 2/1", "2026-12-31"), [{ kind: "gasto", valor: 20, descricao: "Uber", data: "2027-01-02", noCartao: false }]);
  // as de sempre continuam: a data que passou há pouco é deste ano
  assert.equal((parseMessage("uber 20 31/12", "2027-01-01")[0] as { data: string }).data, "2026-12-31");
  assert.equal((parseMessage("uber 20 5/12", "2026-12-08")[0] as { data: string }).data, "2026-12-05");
  // 22/12: a data deste mês que ainda vem é uma conta a vencer (antes virava um gasto de um ano atrás, que sumia)
  assert.deepEqual(parseMessage("uber 20 20/12", "2026-12-08"), [{ kind: "gastoPrevisto", valor: 20, descricao: "Uber", data: "2026-12-20" }]);
});
