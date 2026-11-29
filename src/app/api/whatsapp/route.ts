import { after, NextResponse, type NextRequest } from "next/server";
import { runText } from "@/lib/commands";
import { q } from "@/lib/db";
import { pushAll } from "@/lib/push";
import { extractMessages, markRead, sameNumber, sendText, verifySignature, type IncomingMessage } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Verificação do webhook (a Meta chama uma vez quando você cadastra a URL)
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("forbidden", { status: 403 });
}

async function handle(msg: IncomingMessage) {
  // A Meta pode reenviar o mesmo webhook: processa cada mensagem uma vez só
  const fresh = await q("insert into wa_messages(id, sender, body) values ($1,$2,$3) on conflict do nothing returning id", [msg.id, msg.from, msg.text]);
  if (!fresh.length) return;

  const to = process.env.WHATSAPP_ALLOWED_NUMBER || msg.from;
  await markRead(msg.id).catch(() => {});
  if (msg.type !== "text" && !msg.text) {
    await sendText(to, msg.type === "audio" ? "Ainda não entendo áudio 🙉 Me manda por texto, tipo: *gastei 50 no mercado*." : "Por enquanto só entendo mensagens de texto. Mande *ajuda* para ver exemplos.");
    return;
  }
  try {
    const r = await runText(msg.text, { source: "whatsapp" });
    await sendText(to, r.reply);
    if (r.changed) {
      const gaste = r.reply.match(/Gaste como quiser: \*([^*]+)\*/)?.[1];
      await pushAll({ title: r.headline || "Anotado pelo WhatsApp", body: gaste ? `Gaste como quiser: ${gaste}` : "Seu controle foi atualizado.", url: "/", tag: "whatsapp" });
    }
  } catch (e) {
    console.error("[whatsapp] erro ao processar:", e);
    await sendText(to, "Deu um erro aqui e não consegui anotar 😕 Tente de novo em instantes.");
  }
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (secret) {
    if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), secret)) return new NextResponse("assinatura inválida", { status: 401 });
  } else if (process.env.NODE_ENV === "production") {
    console.error("[whatsapp] WHATSAPP_APP_SECRET não configurado: webhook recusado");
    return new NextResponse("configure WHATSAPP_APP_SECRET", { status: 503 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("json inválido", { status: 400 });
  }

  const allowed = process.env.WHATSAPP_ALLOWED_NUMBER;
  const msgs = extractMessages(payload).filter((m) => {
    const ok = allowed ? sameNumber(m.from, allowed) : process.env.NODE_ENV !== "production";
    if (!ok) console.warn("[whatsapp] mensagem ignorada de número não autorizado");
    return ok;
  });

  // Responde 200 na hora (a Meta reenvia se demorar) e processa logo depois
  if (msgs.length) after(async () => {
    for (const m of msgs) await handle(m);
  });
  return NextResponse.json({ ok: true });
}
