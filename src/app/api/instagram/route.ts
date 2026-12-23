// Os avisos da Meta sobre comentários e mensagens do Instagram. Só vale o que vem assinado com a chave do aplicativo.
import { after, NextResponse, type NextRequest } from "next/server";
import { registrarErro } from "@/lib/erros";
import { configDe, eventosDe, receber } from "@/lib/instagram";
import { decrypt } from "@/lib/secrets";
import { ADMIN, readDocDe } from "@/lib/store";
import { verifySignature } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// a Meta confere o endereço quando ele é cadastrado
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const { verifyToken } = configDe(await readDocDe(ADMIN));
  if (verifyToken && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === verifyToken) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const corpo = await req.text();
  const d = await readDocDe(ADMIN);
  const segredo = decrypt(d.secrets.igAppSecret);
  if (!segredo || corpo.length > 300_000 || !verifySignature(corpo, req.headers.get("x-hub-signature-256"), segredo)) {
    return new NextResponse("forbidden", { status: 403 });
  }
  if (configDe(d).modo !== "desligado") {
    try {
      const eventos = eventosDe(JSON.parse(corpo));
      // responde logo para a Meta e atende depois (ela manda de novo se demorar)
      if (eventos.length) after(() => receber(eventos.slice(0, 40), true).catch((e) => registrarErro("instagram: atender", e)));
    } catch (e) {
      await registrarErro("instagram: aviso da Meta", e);
    }
  }
  return NextResponse.json({ ok: true });
}
