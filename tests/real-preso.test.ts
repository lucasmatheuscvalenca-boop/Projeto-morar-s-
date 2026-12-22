// "R$" nunca se separa do número: no WhatsApp (texto, botões, legenda) e na conversa do app (22/12).
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";

process.env.DATA_FILE = path.join(os.tmpdir(), `real-preso-${process.pid}.json`);

test('WhatsApp: o "R$" vai preso ao número no texto, nos botões e na legenda', async () => {
  const { sendButtons, sendImage, sendText } = await import("../src/lib/whatsapp");
  const cfg = { token: "t", appSecret: null, phoneNumberId: "PN", wabaId: null, appId: null, allowedNumber: null, verifyToken: null, pin: null, apiVersion: "v21.0" };
  const enviados: any[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_u: string | URL, init?: RequestInit) => {
    enviados.push(JSON.parse(String(init!.body)));
    return new Response(JSON.stringify({ messages: [{ id: "w" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    await sendText(cfg, "5500000000009", "Hoje dá R$ 44,10 e até o fim do mês R$ 1.680");
    await sendButtons(cfg, "5500000000009", "Luz de R$ 180,00?", [{ id: "a", titulo: "Paguei" }]);
    await sendImage(cfg, "5500000000009", "MID", "Livre: R$ -20,00");
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(enviados[0].text.body, "Hoje dá R$\u00a044,10 e até o fim do mês R$\u00a01.680");
  assert.equal(enviados[1].interactive.body.text, "Luz de R$\u00a0180,00?");
  assert.equal(enviados[2].image.caption, "Livre: R$\u00a0-20,00");
});

test("conversa do app: o valor sem centavos também se esconde com o olhinho e não leva o ponto final", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ComValores } = await import("../src/components/Valor");
  const html = renderToStaticMarkup(createElement(ComValores, { texto: "Hoje dá R$ 44. Livre: R$ 1.680,50, e o carro custa R$ 45 mil." }));
  const vistos = [...html.matchAll(/class="v-on">([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(vistos, ["R$ 44", "R$ 1.680,50", "R$ 45 mil"]);
});
