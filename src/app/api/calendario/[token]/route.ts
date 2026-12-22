import { NextResponse, type NextRequest } from "next/server";
import { donoDoCalendario, eventosDoCalendario, gerarIcs } from "@/lib/calendario";
import { todayISO } from "@/lib/dates";
import { getComputed } from "@/lib/repo";
import { comUsuario } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * O calendário que o iPhone, o Mac e o Google Agenda assinam (GET /api/calendario/<link pessoal>.ics).
 * Sem login: quem tem o link vê as contas. Trocar o link em Ajustes invalida o antigo.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  let link = token;
  try {
    link = decodeURIComponent(token);
  } catch {
    // endereço quebrado ("%E0%A4%A"): não é de ninguém
  }
  const uid = await donoDoCalendario(link.replace(/\.ics$/i, ""));
  if (!uid) return new NextResponse("Calendário não encontrado. Gere um novo link em Ajustes → Calendário.", { status: 404 });
  const ics = await comUsuario(uid, async () => {
    const hoje = todayISO();
    const { c, doc, ds } = await getComputed(hoje);
    return gerarIcs(eventosDoCalendario(c, hoje, doc.compromissos ?? [], ds), "Meu Banqueiro");
  });
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="meu-banqueiro.ics"',
      "Cache-Control": "private, max-age=600",
    },
  });
}
