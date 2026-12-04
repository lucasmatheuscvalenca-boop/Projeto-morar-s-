// Avisos também no WhatsApp quando a janela de 24 horas da Meta está aberta (grátis), com trava de 900 mensagens
// no mês, e o resumo de 6 em 6 horas (na sexta, o da semana). Dados inventados.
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

test("o texto da notificação vira texto de WhatsApp, e os botões viram botões", async () => {
  const { textoParaZap, botoesDoAviso, rotuloDoAviso } = await import("../src/lib/zapAvisos");
  assert.equal(textoParaZap('R$ 120,00. Já pagou? Toque em "Paguei".', true), 'R$ 120,00. Já pagou? Toque em "Paguei" aqui embaixo.');
  assert.equal(textoParaZap('R$ 120,00. Já pagou? Toque em "Paguei" aqui ou mande "paguei luz".', true), 'R$ 120,00. Já pagou? Toque em "Paguei" aqui embaixo ou mande "paguei luz".');
  assert.equal(textoParaZap('R$ 120,00. Já pagou? Toque em "Paguei" aqui ou mande "paguei luz".', false), 'R$ 120,00. Já pagou? Mande "paguei luz".');
  assert.equal(textoParaZap('A meta é R$ 900,00. Mande "guardei 1000" no WhatsApp ou aqui no app ou toque para anotar.', false), 'A meta é R$ 900,00. Mande "guardei 1000" aqui.');
  assert.equal(textoParaZap("Ainda não está anotado. Toque para anotar.", false), 'Ainda não está anotado. Mande, por exemplo, "guardei 500".');
  const ref = "rec:3:2026-12";
  assert.deepEqual(
    botoesDoAviso({ title: "Luz vence hoje", body: "", ref, acoes: [{ acao: "paguei", titulo: "Paguei" }, { acao: "amanha", titulo: "Amanhã" }] }).map((b) => b.id),
    [`cmd:conta paguei ${ref}`, `cmd:conta amanha ${ref}`],
  );
  assert.deepEqual(botoesDoAviso({ title: "Sua semana", body: "" }), []);
  assert.equal(rotuloDoAviso(`conta paguei ${ref}`), "✅ Paguei");
  assert.equal(rotuloDoAviso(`conta amanha ${ref}`), "⏰ Amanhã");
  assert.equal(rotuloDoAviso("paguei a luz"), null);
});

test("o resumo vai às 9h, 15h e 21h (a rodada seguinte ainda pega), nunca de madrugada", async () => {
  const { horaDoResumo } = await import("../src/lib/resumoZap");
  assert.deepEqual([6, 8, 9, 10, 11, 14, 15, 16, 17, 20, 21, 22, 23, 0, 3].map(horaDoResumo), [null, null, 9, 9, null, null, 15, 15, null, null, 21, 21, null, null, null]);
});

test("conta cada mensagem do mês; perto de 900 os avisos param e as respostas seguem", async () => {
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

test("o aviso da conta vai também no WhatsApp com Paguei e Amanhã, e os botões funcionam", async () => {
  const { runDaily } = await import("../src/lib/notify");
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
        assert.equal(r.whatsapp, true);
        assert.equal(r.aparelhos, 0, "sem celular com notificação neste teste");
        const aviso = enviados.find((e) => /Aluguel vence hoje/.test(e.texto));
        assert.ok(aviso, enviados.map((e) => e.texto).join(" | "));
        assert.equal(aviso.tipo, "interactive");
        assert.equal(aviso.texto, '*Aluguel vence hoje*\nR$ 1.500,00. Já pagou? Toque em "Paguei" aqui embaixo.');
        assert.deepEqual(aviso.ids, ["cmd:conta paguei rec:7:2026-12", "cmd:conta amanha rec:7:2026-12"]);
        // foi pelo WhatsApp: conta como mandado (não repete na próxima rodada)
        const n = enviados.length;
        assert.deepEqual((await runDaily("2026-12-04")).enviados, []);
        assert.equal(enviados.length, n);
        // o aviso aparece na conversa do app também
        assert.ok((await readDoc()).conversa.some((m) => m.de === "banqueiro" && /Aluguel vence hoje/.test(m.texto)));

        // "Amanhã": lembra de novo amanhã
        const am = await runText("conta amanha rec:7:2026-12", { source: "whatsapp" });
        assert.match(am.reply, /lembro de novo amanhã/);
        assert.ok((await readDoc()).sent.some((k) => k.startsWith("adiado:rec:7:2026-12:")));
        // "Paguei": marca como paga, com desfazer
        const pg = await runText("conta paguei rec:7:2026-12", { source: "whatsapp" });
        assert.match(pg.reply, /\*Aluguel\* \(R\$ 1\.500,00\) marcada como paga/);
        let d = await readDoc();
        assert.ok(d.recurringPaid.some((p) => p.recurringId === 7 && p.month === "2026-12" && p.pago));
        const conversa = d.conversa.slice(-2);
        assert.equal(conversa[0].texto, "✅ Paguei");
        await runText("desfazer", { source: "whatsapp" });
        d = await readDoc();
        assert.ok(!d.recurringPaid.some((p) => p.recurringId === 7 && p.month === "2026-12" && p.pago));
      },
    ),
  );
});

test("com a janela fechada, o aviso vai só no celular", async () => {
  const { runDaily } = await import("../src/lib/notify");
  await comZap((enviados) =>
    noAdmin(
      (d) => {
        d.whatsapp.ultimaEntrada = new Date(Date.now() - 30 * 3600_000).toISOString();
        d.recurring = [rec(8, "Internet", 120, 4)];
        d.seq.recurring = 8;
      },
      async () => {
        const r = await runDaily("2026-12-04");
        assert.equal(r.whatsapp, false);
        assert.equal(enviados.length, 0);
      },
    ),
  );
});

test("o lembrete do dia vai no WhatsApp; logo depois do resumo, vai só no celular", async () => {
  const { rodarLembretes } = await import("../src/lib/lembretes");
  await comZap((enviados) =>
    noAdmin(
      (d) => {
        d.recurring = [rec(9, "Condomínio", 400, 20)];
        d.seq.recurring = 9;
      },
      async () => {
        const r = await rodarLembretes({ hoje: "2026-12-03", hora: 22 });
        assert.equal(r.whatsapp, true, r.motivo);
        assert.ok(enviados.some((e) => e.texto.startsWith(`*${r.enviado}*`)), enviados.map((e) => e.texto).join(" | "));
        const n = enviados.length;
        const s = await rodarLembretes({ hoje: "2026-12-02", hora: 22, semZap: true });
        assert.equal(s.whatsapp, false);
        assert.equal(enviados.length, n);
      },
    ),
  );
});

test("resumo de 6 em 6 horas: o do dia; na sexta, o da semana; um por horário e só com a janela aberta", async () => {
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
        // quinta, 15h: o resumo do dia
        const qui = await rodarResumoZap({ hoje: "2026-12-03", hora: 15 });
        assert.equal(qui.enviado, true, qui.motivo);
        const t1 = enviados.at(-1)!.texto;
        assert.match(t1, /^📊 \*Resumo do dia\* · 15h/);
        assert.match(t1, /Mercado Bom Preço: R\$ 80,00/);
        assert.match(t1, /\*Amanhã\*: Luz R\$ 180,00/);
        // um por horário; fora do horário, nada
        assert.equal((await rodarResumoZap({ hoje: "2026-12-03", hora: 16 })).motivo, "já mandado neste horário");
        assert.equal((await rodarResumoZap({ hoje: "2026-12-03", hora: 13 })).enviado, false);

        // sexta, 9h: o da semana (segunda a sexta), comparado com a semana passada, e o dia junto
        const sex = await rodarResumoZap({ hoje: "2026-12-04", hora: 9 });
        assert.equal(sex.enviado, true, sex.motivo);
        const t2 = enviados.at(-1)!.texto;
        assert.match(t2, /^📊 \*Resumo da semana\* · 30\/11 a 04\/12/);
        assert.match(t2, /3 lançamentos: \*R\$ 150,00\*/);
        assert.match(t2, /Mais em: Mercado R\$ 80,00/);
        assert.match(t2, /Semana passada, de segunda a sexta: R\$ 60,00 \(R\$ 90,00 a mais agora\)/);
        assert.match(t2, /Nada lançado hoje ainda/);
        assert.match(t2, /\*Vence hoje\*: Luz R\$ 180,00/);

        // janela fechada: não manda
        await mutate((d) => {
          d.whatsapp.ultimaEntrada = new Date(Date.now() - 26 * 3600_000).toISOString();
        });
        const fechada = await rodarResumoZap({ hoje: "2026-12-04", hora: 15 });
        assert.equal(fechada.enviado, false);
        assert.equal(fechada.motivo, "janela do WhatsApp fechada");
      },
    ),
  );
});
