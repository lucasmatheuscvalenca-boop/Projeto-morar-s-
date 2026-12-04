// Pelo WhatsApp, só os 3 resumos do dia (8h30, 12h e 22h30; na sexta, com a semana) e só com a janela de 24 horas
// da Meta aberta (grátis), com trava de 900 mensagens no mês. Os outros avisos ficam no celular. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zap-avisos-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) delete process.env[k];

const NUMERO = "5581900000001";
const rec = (id: number, conta: string, valor: number, dia: number) => ({ id, conta, valor, inicio: "2026-01-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
const gasto = (id: number, month: string, dia: number, conta: string, valor: number) => ({ id, month, conta, tipo: "Variável", dia, valor, pago: true, noCartao: false, origem: "app", createdAt: `${month}-${String(dia).padStart(2, "0")}T12:00:00.000Z` });

type Enviado = { to: string; tipo: string; texto: string; ids: string[] };

/** Finge a Meta: guarda o que o app mandou. */
async function comZap<R>(fn: (enviados: Enviado[]) => Promise<R>): Promise<R> {
  const enviados: Enviado[] = [];
  const antes = globalThis.fetch;
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    const b = JSON.parse(init.body);
    enviados.push({
      to: String(b.to),
      tipo: String(b.type),
      texto: b.text?.body ?? b.interactive?.body?.text ?? "",
      ids: (b.interactive?.action?.buttons ?? []).map((x: { reply: { id: string } }) => x.reply.id),
    });
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    return await fn(enviados);
  } finally {
    globalThis.fetch = antes;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
}

/** O administrador com o WhatsApp ligado, a janela aberta (falou há 1 hora) e um mês arrumado. */
async function noAdmin<R>(prep: (d: any) => void, fn: () => Promise<R>): Promise<R> {
  const { ADMIN, comUsuario, mutate } = await import("../src/lib/store");
  return comUsuario(ADMIN, async () => {
    await mutate((d: any) => {
      d.whatsapp.waId = NUMERO;
      d.whatsapp.ultimaEntrada = new Date(Date.now() - 3600_000).toISOString();
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 6000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [];
      d.recurringPaid = [];
      d.bills = [];
      d.sent = [];
      d.conversa = [];
      d.atividade = { dias: {} };
      delete d.zapMes;
      prep(d);
    });
    return fn();
  });
}

test("os resumos vão às 8h30, 12h e 22h30 (a rodada seguinte ainda pega)", async () => {
  const { resumoDaHora } = await import("../src/lib/resumoZap");
  const casos: [number, number, string | null][] = [
    [8, 5, null], [8, 30, "manha"], [8, 37, "manha"], [9, 59, "manha"], [10, 0, null],
    [12, 5, "meio"], [13, 29, "meio"], [13, 30, null], [17, 18, null],
    [20, 5, null], [22, 5, null], [22, 30, "noite"], [22, 35, "noite"], [23, 37, "noite"], [0, 5, null],
  ];
  for (const [h, m, esperado] of casos) assert.equal(resumoDaHora(h, m), esperado, `${h}:${m}`);
});

test("botões de aviso que já foram pelo WhatsApp aparecem certos na conversa", async () => {
  const { rotuloDoAviso } = await import("../src/lib/zapAvisos");
  assert.equal(rotuloDoAviso("conta paguei rec:3:2026-12"), "✅ Paguei");
  assert.equal(rotuloDoAviso("conta amanha rec:3:2026-12"), "⏰ Amanhã");
  assert.equal(rotuloDoAviso("paguei a luz"), null);
});

test("conta cada mensagem do mês; em 900 o que sai sozinho para e as respostas seguem", async () => {
  const { avisoNoZap, enviadasNoMes, LIMITE_AVISOS_MES } = await import("../src/lib/zapAvisos");
  const { sendText } = await import("../src/lib/whatsapp");
  const { waConfig } = await import("../src/lib/config");
  const { ADMIN, readDocDe, mutate } = await import("../src/lib/store");
  const { monthKeyOf, todayISO } = await import("../src/lib/dates");
  const mes = monthKeyOf(todayISO());
  assert.equal(LIMITE_AVISOS_MES, 900);
  await comZap((enviados) =>
    noAdmin(
      (d) => {
        d.zapMes = { mes, n: 898 };
      },
      async () => {
        assert.equal(await avisoNoZap("Aviso 1"), true);
        assert.equal(await avisoNoZap("Aviso 2"), true);
        assert.equal(enviadasNoMes(await readDocDe(ADMIN)), 900);
        // chegou na trava: o aviso não vai
        assert.equal(await avisoNoZap("Aviso 3"), false);
        assert.equal(enviados.length, 2);
        // a resposta a uma mensagem segue normal (e conta)
        assert.equal(await sendText(waConfig(await readDocDe(ADMIN)), NUMERO, "Anotado: R$ 10,00"), true);
        assert.equal(enviadasNoMes(await readDocDe(ADMIN)), 901);
        // mês novo: conta do zero
        await mutate((d) => {
          d.zapMes = { mes: "2026-01", n: 950 };
        });
        assert.equal(enviadasNoMes(await readDocDe(ADMIN)), 0);
        assert.equal(await avisoNoZap("Aviso 4"), true);
        assert.deepEqual((await readDocDe(ADMIN)).zapMes, { mes, n: 1 });
        // janela fechada (falou há 25 horas): não manda, a Meta cobraria
        await mutate((d) => {
          d.whatsapp.ultimaEntrada = new Date(Date.now() - 25 * 3600_000).toISOString();
        });
        assert.equal(await avisoNoZap("Aviso 5"), false);
        assert.equal(enviados.filter((e) => e.texto.startsWith("Aviso")).length, 3);
        assert.ok(enviados.every((e) => e.to === NUMERO));
      },
    ),
  );
});

test("os outros avisos ficam só no celular, mesmo com a janela aberta", async () => {
  const { runDaily } = await import("../src/lib/notify");
  const { rodarLembretes } = await import("../src/lib/lembretes");
  const { runText } = await import("../src/lib/commands");
  const { readDoc } = await import("../src/lib/store");
  await comZap((enviados) =>
    noAdmin(
      (d) => {
        d.recurring = [rec(7, "Aluguel", 1500, 4)];
        d.seq.recurring = 7;
      },
      async () => {
        const r = await runDaily("2026-12-04");
        assert.equal(r.whatsapp, false);
        await rodarLembretes({ hoje: "2026-12-03", hora: 22 });
        assert.equal(enviados.length, 0);
        // um aviso com botões que já tinha ido pelo WhatsApp: "Amanhã" e "Paguei" seguem funcionando
        const am = await runText("conta amanha rec:7:2026-12", { source: "whatsapp" });
        assert.match(am.reply, /lembro de novo amanhã/);
        assert.ok((await readDoc()).sent.some((k) => k.startsWith("adiado:rec:7:2026-12:")));
        const pg = await runText("conta paguei rec:7:2026-12", { source: "whatsapp" });
        assert.match(pg.reply, /\*Aluguel\* \(R\$ 1\.500,00\) marcada como paga/);
        let d = await readDoc();
        assert.ok(d.recurringPaid.some((p) => p.recurringId === 7 && p.month === "2026-12" && p.pago));
        assert.equal(d.conversa.at(-2)?.texto, "✅ Paguei");
        await runText("desfazer", { source: "whatsapp" });
        d = await readDoc();
        assert.ok(!d.recurringPaid.some((p) => p.recurringId === 7 && p.month === "2026-12" && p.pago));
      },
    ),
  );
});

test("resumos: manhã, meio-dia e noite; na sexta, com a semana; um de cada por dia e só com a janela aberta", async () => {
  const { rodarResumoZap } = await import("../src/lib/resumoZap");
  const { mutate } = await import("../src/lib/store");
  await comZap((enviados) =>
    noAdmin(
      (d) => {
        d.recurring = [rec(10, "Luz", 180, 4)];
        d.seq.recurring = 10;
        d.bills = [
          gasto(101, "2026-11", 24, "Mercado Bom Preço", 60),
          gasto(102, "2026-11", 30, "Farmácia Vida", 50),
          gasto(103, "2026-12", 1, "Uber", 20),
          gasto(104, "2026-12", 3, "Mercado Bom Preço", 80),
        ];
        d.seq.bill = 104;
      },
      async () => {
        // quinta, 8h30: quanto dá para hoje (já com o mercado da manhã)
        assert.equal((await rodarResumoZap({ hoje: "2026-12-03", hora: 8, minuto: 5 })).tipo, null);
        const manha = await rodarResumoZap({ hoje: "2026-12-03", hora: 8, minuto: 30 });
        assert.equal(manha.enviado, true, manha.motivo);
        assert.match(enviados.at(-1)!.texto, /^☀️ \*Bom dia!\* Resumo para hoje/);
        // quinta, meio-dia: o dia até agora
        const meio = await rodarResumoZap({ hoje: "2026-12-03", hora: 12, minuto: 5 });
        assert.equal(meio.enviado, true, meio.motivo);
        const t1 = enviados.at(-1)!.texto;
        assert.match(t1, /^📊 \*Resumo do dia até agora\*/);
        assert.match(t1, /Mercado Bom Preço: R\$ 80,00/);
        assert.match(t1, /\*Amanhã\*: Luz R\$ 180,00/);
        assert.doesNotMatch(t1, /Semana/);
        // um de cada por dia; fora do horário, nada
        assert.equal((await rodarResumoZap({ hoje: "2026-12-03", hora: 13, minuto: 5 })).motivo, "já mandado");
        assert.equal((await rodarResumoZap({ hoje: "2026-12-03", hora: 15, minuto: 5 })).enviado, false);

        // sexta, 22h30: a noite, com a semana (segunda a sexta) comparada com a semana passada
        const noite = await rodarResumoZap({ hoje: "2026-12-04", hora: 22, minuto: 35 });
        assert.equal(noite.enviado, true, noite.motivo);
        const t2 = enviados.at(-1)!.texto;
        assert.match(t2, /^🌙 \*Resumo da noite\*/);
        assert.match(t2, /\*Semana\* · 30\/11 a 04\/12\n3 lançamentos: \*R\$ 150,00\*/);
        assert.match(t2, /Mais em: Mercado R\$ 80,00/);
        assert.match(t2, /Semana passada, no mesmo período: R\$ 60,00 \(R\$ 90,00 a mais agora\)/);
        assert.match(t2, /Nada anotado hoje\./);
        assert.match(t2, /\*Vence hoje\*: Luz R\$ 180,00/);

        // mandar um agora, fora do horário (pedido pelo agendamento)
        const agora = await rodarResumoZap({ hoje: "2026-12-04", hora: 17, minuto: 18, forcar: "meio" });
        assert.equal(agora.enviado, true, agora.motivo);
        assert.match(enviados.at(-1)!.texto, /^📊 \*Resumo do dia até agora\*\n\n\*Semana\*/);

        // o resumo da semana, pedido em Ajustes: a prévia é igual ao que vai; uma vez por dia
        const { previaResumo } = await import("../src/lib/resumoZap");
        const previa = await previaResumo("semana", "2026-12-04");
        assert.match(previa ?? "", /^📅 \*Resumo da semana\* · 30\/11 a 04\/12\n\n3 lançamentos: \*R\$ 150,00\*/);
        assert.match(previa ?? "", /Livre no mês: R\$ [\d.,]+ · R\$ [\d.,]+ por dia até o fim/);
        const semana = await rodarResumoZap({ hoje: "2026-12-04", forcar: "semana" });
        assert.equal(semana.enviado, true, semana.motivo);
        assert.equal(enviados.at(-1)!.texto, previa);
        assert.equal((await rodarResumoZap({ hoje: "2026-12-04", forcar: "semana" })).motivo, "já mandado");

        // janela fechada: não manda
        await mutate((d) => {
          d.whatsapp.ultimaEntrada = new Date(Date.now() - 26 * 3600_000).toISOString();
        });
        const fechada = await rodarResumoZap({ hoje: "2026-12-05", hora: 12, minuto: 5 });
        assert.equal(fechada.enviado, false);
        assert.equal(fechada.motivo, "janela do WhatsApp fechada");
      },
    ),
  );
});
