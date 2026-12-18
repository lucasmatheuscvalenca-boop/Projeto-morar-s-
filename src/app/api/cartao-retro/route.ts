import { retroPng } from "@/lib/cartaoZap";
import { todayISO } from "@/lib/dates";
import { retroDeHoje } from "@/lib/retro";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** O cartão da retrospectiva de quem está logado: em janeiro, o ano que acabou; no resto do ano, o ano corrente até agora. */
export async function GET() {
  const hoje = todayISO();
  const [ano, mes] = hoje.split("-").map(Number);
  const r = await retroDeHoje(mes === 1 ? ano - 1 : ano, hoje);
  if (!r) return new Response("Ainda não tem meses anotados para montar o seu ano.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(new Uint8Array(await retroPng(r)), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}
