import { semanaPng } from "@/lib/cartaoZap";
import { todayISO } from "@/lib/dates";
import { semanaDeHoje } from "@/lib/resumoZap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** O cartão do fechamento da semana de quem está logado (a prévia em Gestão → O app → WhatsApp). */
export async function GET() {
  // o mesmo "por dia" do fechamento que vai na sexta (e da conversa)
  const s = await semanaDeHoje(todayISO());
  if (!s) return new Response("sem o mês", { status: 404 });
  return new Response(new Uint8Array(await semanaPng(s)), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}
