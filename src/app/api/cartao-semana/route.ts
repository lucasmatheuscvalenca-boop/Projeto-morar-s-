import { semanaPng, semValoresPng } from "@/lib/cartaoZap";
import { todayISO } from "@/lib/dates";
import { semanaDeHoje } from "@/lib/resumoZap";
import { fimDaSemana, semanaSemValores } from "@/lib/semana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * O cartão da semana de quem está logado. Sem nada, os últimos 7 dias (a prévia em Ajustes). Na tela da semana,
 * a que fechou na sexta: `?ver=com` com os valores e `?ver=sem` só com porcentagens, para compartilhar.
 */
export async function GET(req: Request) {
  const ver = new URL(req.url).searchParams.get("ver");
  const hoje = todayISO();
  // o mesmo "por dia" do fechamento que vai na sexta (e da conversa)
  const s = await semanaDeHoje(ver ? fimDaSemana(hoje) : hoje);
  if (!s) return new Response("sem o mês", { status: 404 });
  const v = ver === "sem" ? semanaSemValores(s) : null;
  if (ver === "sem" && !v) return new Response("sem gastos na semana", { status: 404 });
  return new Response(new Uint8Array(v ? await semValoresPng(v) : await semanaPng(s)), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}
