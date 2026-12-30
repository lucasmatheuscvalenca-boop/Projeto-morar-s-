// Quem usa só o WhatsApp, nos 4 avisos por dia, não tem aparelho para receber o resumo das 8h. O app esperava por ele, e nenhuma
// pergunta saía: nem a da virada do mês (o Juiz, 30/12), nem o combinado, nem o "já caiu?". Seis dias seguidos, de hora em hora, na
// ordem do agendamento, com a Meta e o serviço de notificação de mentira. A pessoa é a de pendente-base.ts.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { base, pessoa, type Doc, type Pessoa } from "./pendente-base";

const pedir = createRequire(__filename), chaves = pedir("web-push/src/vapid-helper.js").generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = chaves.publicKey; process.env.VAPID_PRIVATE_KEY = chaves.privateKey;
process.env.WHATSAPP_TOKEN = "token-de-teste"; process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
const NUMERO = "5581900000001";
let saiu: string[] = [], fora = false;
pedir("web-push/src/web-push-lib.js").WebPushLib.prototype.sendNotification = async (_s: unknown, corpo: string) => {
  if (fora) throw Object.assign(new Error("fora do ar"), { statusCode: 500 });
  saiu.push(`aparelho ${JSON.parse(corpo).title}`);
};
const meta = () => { globalThis.fetch = (async (_u: unknown, o: { body: string | FormData }) => {
  if (!(o.body instanceof FormData)) { const b = JSON.parse(o.body); saiu.push(`WhatsApp ${b.text?.body ?? b.interactive?.body?.text ?? b.image?.caption ?? ""}`); }
  return new Response(JSON.stringify({ id: "midia", messages: [{ id: "x" }] }));
}) as unknown as typeof fetch; };

/** Dezembro com a luz, a internet e a comissão sem resposta, um combinado para o dia 2 e um freela que costuma cair no dia 4. */
const quem = (modo: "3x" | "2h", aparelho: boolean) => (d: Doc) => {
  base({ nunca: true })(d); d.lembretes = { ...d.lembretes, modo };
  d.push = aparelho ? [{ endpoint: "https://push.falso/a", p256dh: "x", auth: "y", userAgent: "Android", createdAt: "2026-12-26T12:00:00.000Z" }] : [];
  d.whatsapp = { ...d.whatsapp, waId: NUMERO, ultimaEntrada: "2026-12-31T23:00:00Z" };
  d.fontes = [{ id: "f1", nome: "Freela", dias: [4], de: 300, ate: 500, em: "2026-12-01T00:00:00Z" }] as unknown as Doc["fontes"];
  d.retornos = [{ id: "r1", data: "2027-01-02", pergunta: "Conseguiu negociar o cartão?", em: "2026-12-20T12:00:00Z" }];
};
/** De 1 a 6 de janeiro, com um "bom dia" dela às 9h (a janela de 24 horas da Meta fica aberta). Cada saída: "dia, hora, onde, começo do texto". */
async function seisDias(f: Pessoa, fala = true): Promise<string[]> {
  const { runDaily } = await import("../src/lib/notify"), { rodarLembretes } = await import("../src/lib/lembretes"), { rodarIniciativa } = await import("../src/lib/rodarIniciativa"), { rodarRetro } = await import("../src/lib/retro");
  const { ADMIN, mutateDe, usuarioAtual } = await import("../src/lib/store"), uid = await usuarioAtual(), tudo: string[] = [];
  await mutateDe(ADMIN, (d) => { d.usuarios!.find((x) => x.id === uid)!.whatsapp = NUMERO; });
  for (let k = 1; k <= 6; k++) for (let hora = 8; hora <= 22; hora++) {
    const hoje = `2027-01-0${k}`; await f.dia(hoje, hora); meta(); saiu = [];
    if (fala && hora === 9) await f.muda((d) => { const at = new Date().toISOString(); d.whatsapp.ultimaEntrada = at; d.conversa.push({ de: "voce", texto: "bom dia", at, via: "whatsapp" }); });
    if (hora === 8) await runDaily(hoje);
    await rodarRetro({ hoje, hora }); await rodarIniciativa({ hoje, hora, agora: new Date() }); await rodarLembretes({ hoje, hora });
    tudo.push(...saiu.map((x) => `${k}, ${hora}h, ${x.replace(/\*/g, "").split(/[\n.?]/)[0].replace(/:$/, "")}`));
  }
  return tudo;
}
const noZap = (l: string[]) => l.filter((x) => x.includes("WhatsApp")), noAparelho = (l: string[]) => l.filter((x) => x.includes("aparelho")), horas = (l: string[]) => noAparelho(l).map((x) => x.replace(/h, .*/, "h"));
const comoE = (ini: (d: Doc) => void, fn: (l: string[], f: Pessoa) => void | Promise<void>, fala = true, quebrado = false) => pessoa(ini, "2026-12-31", async (f) => { fora = quebrado; const l = await seisDias(f, fala); fora = false; await fn(l, f); });

const ANO = "1, 9h, WhatsApp Seu 2026";
describe("de 1 a 6 de janeiro, aviso por aviso", () => {
  it("só WhatsApp, 4 por dia: a virada sai em 1/1 ao meio-dia, e as outras perguntas na vez delas, uma por dia", async () => {
    await comoE(quem("3x", false), async (l, f) => {
      assert.deepEqual(l, [ANO, "1, 12h, WhatsApp Dezembro acabou, e ficou sem resposta", "2, 12h, WhatsApp Conseguiu negociar o cartão", "4, 13h, WhatsApp Freela costuma cair hoje"]);
      assert.equal((await f.ler()).sent.filter((x) => /^iniciativa:/.test(x)).length, 3);
    });
  });
  it("e, se ela não escreve mais, nada sai depois que a janela da Meta fecha, e nada conta como perguntado", async () => {
    // a última mensagem foi em 31/12, às 20h: em 1/1 a janela ainda está aberta; no dia 2, a pergunta ficaria só no app, sem ela ver
    for (const modo of ["3x", "2h"] as const) await comoE(quem(modo, false), async (l, f) => {
      assert.deepEqual(l, [ANO, `1, ${modo === "3x" ? 12 : 10}h, WhatsApp Dezembro acabou, e ficou sem resposta`], modo);
      assert.deepEqual((await f.ler()).sent.filter((x) => /^iniciativa:/.test(x)), ["iniciativa:2027-01-01"], modo);
    }, false);
  });
  it("com a janela fechada em 1/1, a mensagem do mês que acabou espera ela voltar a escrever, e o que ela escreve antes não é lido como resposta", async () => {
    const { rodarIniciativa } = await import("../src/lib/rodarIniciativa"), { ADMIN, mutateDe, usuarioAtual } = await import("../src/lib/store");
    const roda = async (f: Pessoa, dia: string, hora: number) => { await f.dia(dia, hora); meta(); saiu = []; await rodarIniciativa({ hoje: dia, hora, agora: new Date() }); return saiu.map((x) => x.split("\n")[0]); };
    for (const modo of ["3x", "2h"] as const) await pessoa((d) => { quem(modo, false)(d); delete d.retornos; d.whatsapp.ultimaEntrada = "2026-12-30T23:00:00Z"; }, "2026-12-31", async (f) => {
      const hora = modo === "3x" ? 12 : 10, uid = await usuarioAtual(); await mutateDe(ADMIN, (x) => { x.usuarios!.find((y) => y.id === uid)!.whatsapp = NUMERO; });
      for (const dia of ["2027-01-01", "2027-01-02"]) assert.deepEqual(await roda(f, dia, hora), [], `${modo} ${dia}`);
      let d = await f.ler(); assert.ok(!d.sent.some((x) => /^iniciativa:|^virada:/.test(x)), modo); assert.equal(d.esperando, undefined, modo);
      await f.dia("2027-01-03", 9); await f.muda((x) => { x.whatsapp.ultimaEntrada = new Date().toISOString(); });
      const r = await f.diz("já paguei", null, "whatsapp"); d = await f.ler(); assert.ok(!d.recurringPaid.some((p) => p.pago && p.month === "2026-12" && [11, 12].includes(p.recurringId)), r);
      assert.deepEqual(await roda(f, "2027-01-03", hora), ["WhatsApp Dezembro acabou, e ficou sem resposta:"], modo);
    });
  });
  it("só WhatsApp, de 2 em 2 horas: igual ao que era", async () => {
    await comoE(quem("2h", false), (l) => assert.deepEqual(l, [ANO, "1, 10h, WhatsApp Dezembro acabou, e ficou sem resposta", "2, 10h, WhatsApp Conseguiu negociar o cartão", "4, 13h, WhatsApp Freela costuma cair hoje"]));
  });
  it("com aparelho, 4 por dia: igual ao que era, quatro por dia, e a pergunta no lugar do lembrete", async () => {
    await comoE(quem("3x", true), (l) => {
      assert.deepEqual(horas(l), [1, 2, 3, 4, 5, 6].flatMap((k) => [8, 12, 18, 22].map((h) => `${k}, ${h}h`)));
      assert.deepEqual(noAparelho(l).filter((x) => /Seu 2026|acabou|Como foi|já caiu/.test(x)), ["1, 12h, aparelho Seu 2026 no Meu Banqueiro", "1, 18h, aparelho Dezembro acabou", "2, 12h, aparelho Como foi", "4, 18h, aparelho Freela: já caiu"]);
      assert.deepEqual(noZap(l), [ANO, "1, 18h, WhatsApp Dezembro acabou, e ficou sem resposta", "2, 12h, WhatsApp Conseguiu negociar o cartão", "4, 18h, WhatsApp Freela costuma cair hoje"]);
    });
  });
  it("com o aparelho fora do ar, 4 por dia: igual ao que era, a vez espera o resumo das 8h", async () => {
    await comoE(quem("3x", true), async (l, f) => { assert.deepEqual(l, [ANO]); assert.ok(!(await f.ler()).sent.some((x) => /^iniciativa:|^virada:/.test(x))); }, true, true);
  });
});
