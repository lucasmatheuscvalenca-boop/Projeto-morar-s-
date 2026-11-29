import { NextResponse, type NextRequest } from "next/server";
import { todayISO } from "@/lib/dates";
import { previewDaily, runDaily } from "@/lib/notify";
import { ADMIN, backupDoc, comUsuario, listarUsuarios } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const hoje = req.nextUrl.searchParams.get("hoje");
  const today = hoje && /^\d{4}-\d{2}-\d{2}$/.test(hoje) ? hoje : todayISO();
  if (req.nextUrl.searchParams.get("simular") === "1") return NextResponse.json({ hoje: today, alertas: await previewDaily(today) });
  // para cada pessoa: os avisos do dia e a cópia de segurança diária (fica 120 dias)
  const pessoas = [ADMIN, ...(await listarUsuarios(true)).filter((u) => u.ativo).map((u) => u.id)];
  const resultado: Record<string, unknown> = {};
  for (const uid of pessoas) {
    resultado[uid === ADMIN ? "administrador" : uid] = await comUsuario(uid, async () => {
      const r = await runDaily(today).catch((e) => ({ erro: String(e) }));
      await backupDoc(today).catch((e) => console.error("[backup]", uid, e));
      return r;
    });
  }
  return NextResponse.json({ hoje: today, pessoas: resultado });
}
