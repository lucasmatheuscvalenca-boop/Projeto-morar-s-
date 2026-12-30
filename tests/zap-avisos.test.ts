// Pelo WhatsApp, sozinho, só o fechamento da semana (sexta, 22h30, em cartão) e só com a janela de 24 horas da Meta
// aberta (grátis), com trava de 900 mensagens no mês; com a janela fechada, vai na notificação. Os outros avisos
// ficam no celular. Dados inventados.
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

/** Finge a Meta: guarda o que o app mandou (a imagem subida aparece como "upload"). */
async function comZap<R>(fn: (enviados: Enviado[], meta: { uploadFalha: boolean }) => Promise<R>): Promise<R> {
  const enviados: Enviado[] = [];
  const meta = { uploadFalha: false };
  const antes = globalThis.fetch;
  process.env.WHATSAPP_TOKEN = "token-de-teste";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  globalThis.fetch = (async (_url: unknown, init: { body: string | FormData }) => {
    if (init.body instanceof FormData) {
      const f = init.body.get("file") as Blob;
      enviados.push({ to: "", tipo: "upload", texto: `${f.type} ${f.size}`, ids: [] });
      return meta.uploadFalha ? new Response("{}", { status: 500 }) : new Response(JSON.stringify({ id: "midia-1" }), { status: 200 });
    }
    const b = JSON.parse(init.body);
    enviados.push({
      to: String(b.to),
      tipo: String(b.type),
      texto: String(b.text?.body ?? b.interactive?.body?.text ?? b.image?.caption ?? "").replace(/\u00a0/g, " "), // o "R$" vai preso ao número
      ids: (b.interactive?.action?.buttons ?? []).map((x: { reply: { id: string } }) => x.reply.id),
    });
    return new Response(JSON.stringify({ messages: [{ id: "x" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    return await fn(enviados, meta);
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

test("o fechamento vai na sexta às 22h30 (a rodada seguinte ainda pega); nos outros dias, nada", async () => {
  const { ehHoraDoFechamento } = await import("../src/lib/resumoZap");
  const casos: [string, number, number, boolean][] = [
    ["2026-12-04", 8, 30, false], ["2026-12-04", 12, 5, false], ["2026-12-04", 22, 5, false], ["2026-12-04", 22, 30, true],
    ["2026-12-04", 22, 35, true], ["2026-12-04", 23, 59, true], ["2026-12-03", 22, 35, false], ["2026-12-05", 0, 5, false], ["2026-12-05", 22, 35, false],
  ];
  for (const [dia, h, m, esperado] of casos) assert.equal(ehHoraDoFechamento(dia, h, m), esperado, `${dia} ${h}:${m}`);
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

test("fechamento da semana: cartão em imagem na sexta, de sábado a sexta, um por semana e só com a janela aberta", async () => {
  const { rodarResumoZap, previaFechamento } = await import("../src/lib/resumoZap");
  const { mutate, readDoc } = await import("../src/lib/store");
  await comZap((enviados, meta) =>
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
        // nos outros dias e horários, nada (os resumos do dia saíram)
        for (const [dia, h, m] of [["2026-12-03", 8, 30], ["2026-12-03", 12, 5], ["2026-12-03", 22, 35], ["2026-12-04", 12, 5]] as const)
          assert.equal((await rodarResumoZap({ hoje: dia, hora: h, minuto: m })).motivo, "não é hora do fechamento");
        assert.equal(enviados.length, 0);

        // sexta, 22h35: o cartão (sábado 28/11 a sexta 04/12) com a legenda curta
        const r = await rodarResumoZap({ hoje: "2026-12-04", hora: 22, minuto: 35 });
        assert.equal(r.enviado, true, r.motivo);
        assert.equal(r.via, "whatsapp");
        assert.equal(enviados.length, 2);
        assert.match(enviados[0].texto, /^image\/png \d{4,}/);
        // a imagem vai com o botão da versão para compartilhar, na mesma mensagem
        assert.equal(enviados[1].tipo, "interactive");
        assert.deepEqual(enviados[1].ids, ["cmd:minha semana sem valores"]);
        const legenda = enviados[1].texto;
        assert.equal(legenda, "Sua semana: *R$ 150,00* em 3 gastos (R$ 90,00 a mais que a semana anterior).\n*Próximos dias*: Luz hoje R$ 180,00");
        // na conversa do app fica o texto completo
        const conversa = (await readDoc()).conversa.at(-1)!.texto;
        assert.match(conversa, /^📅 \*Sua semana\* · 28\/11 a 04\/12\n3 gastos: \*R\$ 150,00\*\nMais em: Mercado R\$ 80,00/);
        assert.match(conversa, /R\$ 90,00 a mais que a semana anterior\./);
        assert.match(conversa, /Livre no mês: R\$ [\d.,]+ · R\$ [\d.,]+ por dia até (o fim|o dinheiro cair \(dia 5 de janeiro\))/);

        // um por semana; a prévia de Ajustes é a mesma legenda
        assert.equal((await rodarResumoZap({ hoje: "2026-12-04", hora: 23, minuto: 5 })).motivo, "já mandado");
        assert.equal((await previaFechamento("2026-12-04"))?.legenda, legenda);

        // o botão em Ajustes manda de novo, na hora; se a imagem falha, vai o texto
        meta.uploadFalha = true;
        const forcado = await rodarResumoZap({ hoje: "2026-12-04", forcar: true });
        assert.equal(forcado.enviado, true, forcado.motivo);
        assert.equal(enviados.at(-1)!.tipo, "interactive");
        assert.equal(enviados.at(-1)!.texto, conversa);
        meta.uploadFalha = false;

        // janela fechada: nada no WhatsApp (sem aparelho com notificação, não vai por lugar nenhum)
        await mutate((d) => {
          d.whatsapp.ultimaEntrada = new Date(Date.now() - 26 * 3600_000).toISOString();
        });
        const n = enviados.length;
        const fechada = await rodarResumoZap({ hoje: "2026-12-11", hora: 22, minuto: 35 });
        assert.equal(fechada.enviado, false);
        assert.equal(fechada.via, undefined);
        assert.equal((await rodarResumoZap({ hoje: "2026-12-04", forcar: true })).motivo, "janela do WhatsApp fechada");
        assert.equal(enviados.length, n);
      },
    ),
  );
});

test("\"resumo da semana\" na conversa: o fechamento dos últimos 7 dias (no WhatsApp, em cartão)", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  for (const t of ["resumo da semana", "como foi minha semana?", "quanto gastei essa semana", "fechamento da semana", "gastos da semana"])
    assert.deepEqual(parseMessage(t, "2026-12-04"), [{ kind: "consulta", tipo: "semana" }], t);
  for (const t of ["academia toda semana 100", "quanto gastei semana passada", "resumo"]) assert.notDeepEqual(parseMessage(t, "2026-12-04"), [{ kind: "consulta", tipo: "semana" }], t);
  const { runText } = await import("../src/lib/commands");
  await noAdmin(
    (d) => {
      d.bills = [gasto(201, "2026-12", 2, "Padaria Pão Quente", 12.5), gasto(202, "2026-12", 4, "Uber", 30)];
      d.seq.bill = 202;
    },
    async () => {
      const r = await runText("resumo da semana", { source: "whatsapp", today: "2026-12-04" });
      assert.equal(r.claude, false);
      assert.match(r.reply, /^📅 \*Sua semana\* · 28\/11 a 04\/12\n2 gastos: \*R\$ 42,50\*/);
      assert.match(r.semana?.legenda ?? "", /^Sua semana: \*R\$ 42,50\* em 2 gastos\./);
      const app = await runText("resumo da semana", { source: "app", today: "2026-12-04" });
      assert.equal(app.semana, undefined);
      // a versão para compartilhar: no WhatsApp vai a imagem; em nenhum lugar sai um valor em reais
      const sem = await runText("minha semana sem valores", { source: "whatsapp", today: "2026-12-04" });
      assert.equal(sem.claude, false);
      assert.equal(sem.semValores?.dados.grande, "2");
      assert.doesNotMatch(sem.reply, /R\$|42|30/);
    },
  );
});
