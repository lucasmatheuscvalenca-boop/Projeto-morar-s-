// WhatsApp Cloud API (Meta). Docs: developers.facebook.com/docs/whatsapp/cloud-api
import crypto from "node:crypto";

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

const version = () => process.env.WHATSAPP_API_VERSION || "v26.0";

/** Confere a assinatura X-Hub-Signature-256 que a Meta manda em cada webhook. */
export function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const got = header.slice(7);
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

const digits = (s: string) => s.replace(/\D/g, "");

/**
 * Compara números aceitando o "9" extra dos celulares brasileiros
 * (a Meta às vezes manda 55 81 9xxxx-xxxx e às vezes 55 81 xxxx-xxxx).
 */
export function sameNumber(a: string, b: string): boolean {
  const x = digits(a);
  const y = digits(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const br = (n: string) => (n.startsWith("55") && (n.length === 12 || n.length === 13) ? { ddd: n.slice(2, 4), tail: n.slice(-8) } : null);
  const bx = br(x);
  const by = br(y);
  return Boolean(bx && by && bx.ddd === by.ddd && bx.tail === by.tail);
}

export interface IncomingMessage {
  id: string;
  from: string;
  type: string;
  text: string;
}

export function extractMessages(payload: any): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const m of change?.value?.messages ?? []) {
        let text = "";
        if (m.type === "text") text = m.text?.body ?? "";
        else if (m.type === "button") text = m.button?.text ?? "";
        else if (m.type === "interactive") text = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "";
        out.push({ id: String(m.id), from: String(m.from), type: String(m.type), text });
      }
    }
  }
  return out;
}

async function graph(body: unknown): Promise<void> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) {
    console.log("[whatsapp] sem WHATSAPP_TOKEN/WHATSAPP_PHONE_NUMBER_ID — mensagem não enviada:", JSON.stringify(body));
    return;
  }
  const res = await fetch(`https://graph.facebook.com/${version()}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.error("[whatsapp] erro", res.status, await res.text().catch(() => ""));
}

export async function sendText(to: string, text: string): Promise<void> {
  await graph({ messaging_product: "whatsapp", recipient_type: "individual", to: digits(to), type: "text", text: { preview_url: false, body: text.slice(0, 4000) } });
}

export async function markRead(messageId: string): Promise<void> {
  await graph({ messaging_product: "whatsapp", status: "read", message_id: messageId });
}
