import { semanaPng } from "@/lib/cartaoZap";
import { todayISO } from "@/lib/dates";
import { getComputed } from "@/lib/repo";
import { dadosSemana } from "@/lib/semana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** O cartão do fechamento da semana de quem está logado (a prévia em Ajustes → WhatsApp). */
export async function GET() {
  const hoje = todayISO();
  const { c, ds } = await getComputed(hoje);
  const s = dadosSemana(c, hoje, ds);
  if (!s) return new Response("sem o mês", { status: 404 });
  return new Response(new Uint8Array(await semanaPng(s)), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}
