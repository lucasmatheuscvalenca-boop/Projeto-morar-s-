// rede falsa para o servidor local: nada sai para Asaas, Meta nem Claude
const fs = require("node:fs");
const LOG = (process.env.MB_TESTE_DIR || require("node:os").tmpdir()) + "/rede.log";
const orig = globalThis.fetch;
let n = 0;
globalThis.fetch = async (u, init) => {
  const url = typeof u === "string" ? u : u.url ?? String(u);
  const host = (() => { try { return new URL(url).host; } catch { return "?"; } })();
  if (host.startsWith("127.0.0.1") || host.startsWith("localhost")) return orig(u, init);
  const corpo = typeof init?.body === "string" ? init.body.slice(0, 900) : "";
  fs.appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), host, caminho: new URL(url).pathname, corpo }) + "\n");
  const j = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  const cam = new URL(url).pathname;
  if (host === "api.asaas.com" && cam === "/v3/webhooks") return j({ data: ["localhost", "127.0.0.1"].map((h) => ({ id: "wh_falso", url: `https://${h}:3300/api/asaas`, enabled: true, events: ["CHECKOUT_PAID"] })) });
  if (host === "api.asaas.com" && cam.startsWith("/v3/webhooks/")) return j({ id: "wh_falso", events: JSON.parse(init.body).events });
  // o mensal por Pix que renova sozinho: cliente, assinatura e a primeira cobrança em aberto
  if (host === "api.asaas.com" && cam === "/v3/customers") return j({ id: "cus_falso_" + ++n });
  if (host === "api.asaas.com" && cam === "/v3/subscriptions" && init?.method === "POST") return j({ id: "sub_pix_falso_" + ++n, pixAutomaticAuthorizationMode: "OPTIONAL" });
  if (host === "api.asaas.com" && cam === "/v3/payments" && (new URL(url).searchParams.get("subscription") || "").startsWith("sub_pix_falso_")) { const sub = new URL(url).searchParams.get("subscription"); return j({ data: [{ id: "pay_pix_falso", status: "PENDING", dueDate: "2026-12-12", subscription: sub, invoiceUrl: "https://www.asaas.com/i/falso" }] }); }
  if (host === "api.asaas.com" && cam.startsWith("/v3/subscriptions/")) return (init?.method === "DELETE") ? j({ deleted: true }) : j({}, 404);
  if (host === "api.asaas.com" && new URL(url).pathname === "/v3/payments") return j({ data: [{ id: "pay_falso", status: "RECEIVED", installment: null }] });
  if (host === "api.asaas.com" && /refund$/.test(new URL(url).pathname)) return j({ id: "pay_falso", status: "REFUNDED" });
  if (host === "api.asaas.com") return j({ id: "chk_srv_" + process.hrtime.bigint() + "_" + ++n, link: "https://asaas.exemplo/c/" + n });
  // o Google de mentira: o código "codigo-<id>-<nome>" vira a identidade dessa pessoa inventada
  if (host === "oauth2.googleapis.com") { const m = /^codigo-(\d+)-(.+)$/.exec(new URLSearchParams(init.body).get("code") || ""); if (!m) return j({ error: "invalid_grant" }, 400); const p = { sub: m[1], name: m[2], aud: process.env.GOOGLE_CLIENT_ID, iss: "https://accounts.google.com", exp: Math.floor(Date.now() / 1000) + 600 }; return j({ id_token: "x." + Buffer.from(JSON.stringify(p)).toString("base64url") + ".y" }); }
  // a foto do perfil do número: abrir o envio, mandar a imagem e entregar o recibo
  if (host === "graph.facebook.com" && cam.endsWith("/debug_token")) return j({ data: { is_valid: true, app_id: "999000", expires_at: 0, granular_scopes: [] } });
  if (host === "graph.facebook.com" && cam.endsWith("/uploads")) return j({ id: "upload:falso" + ++n });
  if (host === "graph.facebook.com" && cam.includes("/upload:")) return j({ h: "recibo-falso" });
  if (host === "graph.facebook.com" && cam.endsWith("/whatsapp_business_profile")) return j({ success: true });
  if (host === "graph.facebook.com") return j({ messages: [{ id: "wamid.falso" + ++n }] });
  // o Instagram de mentira: dois comentários novos numa publicação; o direct de quem se chama "fechado" a Meta recusa
  if (host === "graph.instagram.com") {
    if (cam.endsWith("/me/subscribed_apps")) return j({ success: true });
    if (cam.endsWith("/refresh_access_token")) return j({ access_token: "IGrenovada" + "x".repeat(50), expires_in: 5184000 });
    if (cam.endsWith("/me/media")) return j({ data: [{ id: "17900000000000001", comments_count: 2 }] });
    if (cam.endsWith("/me/messages")) return corpo.includes("fechado") ? j({ error: { message: "Application does not have the capability", code: 3 } }, 400) : j({ message_id: "mid.falso" + ++n });
    if (cam.endsWith("/comments")) return j({ data: [
      { id: "18000000000000001", text: "QUERO", timestamp: new Date().toISOString(), username: "bia.teste", from: { id: "9001", username: "bia.teste" } },
      { id: "18000000000000002", text: "o que mais some é no delivery", timestamp: new Date().toISOString(), username: "caio.teste", from: { id: "9002", username: "caio.teste" } },
    ] });
    if (cam.endsWith("/replies")) return j({ id: "18000000000009" + ++n });
    if (cam.endsWith("/me")) return j({ user_id: "17841400000000000", username: "meubanqueiro.teste", account_type: "BUSINESS" });
    return j({ username: "pessoa.teste" });
  }
  if (host === "api.groq.com" || host === "api.openai.com") return j({ text: "gastei 10 no teste de audio" });
  if (host === "api.anthropic.com") return j({ type: "error", error: { type: "authentication_error", message: "falso" } }, 401);
  return j({ erro: "rede bloqueada" }, 503);
};
