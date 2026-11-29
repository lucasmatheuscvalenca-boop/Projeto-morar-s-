import { NextResponse } from "next/server";
import { pushAll } from "@/lib/push";

export const runtime = "nodejs";

export async function POST() {
  const n = await pushAll({ title: "🔔 Notificações ligadas", body: "É assim que os avisos do seu controle financeiro vão chegar.", url: "/ajustes", tag: "teste" });
  return NextResponse.json({ enviados: n });
}
