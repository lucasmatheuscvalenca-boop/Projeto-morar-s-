import { NextResponse, type NextRequest } from "next/server";
import { todayISO } from "@/lib/dates";
import { previewDaily, runDaily } from "@/lib/notify";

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
  const r = await runDaily(today);
  return NextResponse.json({ hoje: today, ...r });
}
