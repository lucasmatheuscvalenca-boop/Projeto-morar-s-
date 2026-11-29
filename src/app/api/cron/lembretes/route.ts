import { NextResponse, type NextRequest } from "next/server";
import { rodarLembretes } from "@/lib/lembretes";

export const dynamic = "force-dynamic";

/**
 * Chamado de hora em hora (GitHub Actions) e pelo cron da Vercel.
 * Sem a chave, roda só no horário real e manda no máximo um lembrete por janela de 2 horas,
 * então chamar de novo não repete nada. Com a chave do cron, aceita ?simular=1, ?hoje= e ?hora= para testar.
 */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const autorizado = Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`;
  const q = req.nextUrl.searchParams;
  const hoje = autorizado && /^\d{4}-\d{2}-\d{2}$/.test(q.get("hoje") ?? "") ? (q.get("hoje") as string) : undefined;
  const hora = autorizado && q.get("hora") != null ? Number(q.get("hora")) : undefined;
  const simular = autorizado && q.get("simular") === "1";
  const r = await rodarLembretes({ hoje, hora: Number.isFinite(hora) ? hora : undefined, simular });
  // Sem a chave, não devolve o texto do lembrete
  return NextResponse.json(autorizado ? r : { ok: true, janela: r.janela, enviado: Boolean(r.enviado), motivo: r.motivo });
}

export const GET = handle;
export const POST = handle;
