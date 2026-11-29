import { after, NextResponse, type NextRequest } from "next/server";
import { runText } from "@/lib/commands";
import { waConfig, type WaEffective } from "@/lib/config";
import { pushAll } from "@/lib/push";
import { mutate, readDoc, trimTail } from "@/lib/store";
import { extractMessages, extractStatuses, markRead, sameNumber, sendText, verifySignature, type IncomingMessage } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Verificação do webhook (a Meta chama quando o webhook é registrado)
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const cfg = waConfig(await readDoc());
  if (cfg.verifyToken && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === cfg.verifyToken) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("forbidden", { status: 403 });
}

async function handle(cfg: WaEffective, msg: IncomingMessage) {
  // A Meta pode reenviar o mesmo webhook: cada mensagem é processada uma vez só
  const nova = await mutate((d) => {
    if (d.waSeen.includes(msg.id)) return false;
    d.waSeen = trimTail([...d.waSeen, msg.id], 300);
    if (msg.from && d.whatsapp.waId !== msg.from) d.whatsapp.waId = msg.from;
    if (msg.from && msg.userId && d.whatsapp.userId !== msg.userId) d.whatsapp.userId = msg.userId;
    return true;
  });
  if (!nova) return;

  // Responde para o número exato que mandou: no Brasil a Meta às vezes usa o número sem o 9,
  // e mandar para o número com o 9 pode não chegar.
  const to = msg.from || cfg.allowedNumber || "";
  await markRead(cfg, msg.id);
  if (msg.type !== "text" && !msg.text) {
    await sendText(cfg, to, msg.type === "audio" ? "Ainda não entendo áudio. Manda por texto, tipo: *gastei 50 no mercado*." : "Por enquanto só entendo texto. Mande *ajuda* para ver exemplos.");
    return;
  }
  try {
    const r = await runText(msg.text, { source: "whatsapp" });
    await sendText(cfg, to, r.reply);
    if (r.changed) {
      const gaste = r.reply.match(/Gaste como quiser: \*([^*]+)\*/)?.[1];
      await pushAll({ title: r.headline || "Anotado pelo WhatsApp", body: gaste ? `Gaste como quiser: ${gaste}` : "Seu controle foi atualizado.", url: "/", tag: "whatsapp" });
    }
  } catch (e) {
    console.error("[whatsapp] erro ao processar:", e);
    await sendText(cfg, to, "Deu um erro aqui e não consegui anotar. Tente de novo em instantes.");
  }
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const doc = await readDoc();
  const cfg = waConfig(doc);
  if (cfg.appSecret) {
    if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), cfg.appSecret)) return new NextResponse("assinatura inválida", { status: 401 });
  } else if (process.env.NODE_ENV === "production") {
    return new NextResponse("WhatsApp não configurado", { status: 503 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("json inválido", { status: 400 });
  }

  for (const st of extractStatuses(payload)) {
    if (st.erro) console.error(`[whatsapp] mensagem ${st.status}: ${st.erro}`);
    else console.log(`[whatsapp] mensagem ${st.status}`);
  }

  const msgs = extractMessages(payload).filter((m) => {
    // Pelo número; ou pelo ID do WhatsApp (BSUID) já visto junto com o seu número antes
    const ok = cfg.allowedNumber
      ? (m.from !== "" && sameNumber(m.from, cfg.allowedNumber)) || (!!m.userId && m.userId === doc.whatsapp.userId)
      : process.env.NODE_ENV !== "production";
    if (!ok) console.warn("[whatsapp] mensagem ignorada de número não autorizado");
    return ok;
  });

  // Responde 200 na hora (a Meta reenvia se demorar) e processa logo depois
  if (msgs.length)
    after(async () => {
      for (const m of msgs) await handle(cfg, m);
    });
  return NextResponse.json({ ok: true });
}
