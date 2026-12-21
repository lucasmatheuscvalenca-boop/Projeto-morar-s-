import { NextResponse } from "next/server";
import { VERSAO_APP } from "@/lib/versaoApp";

export const dynamic = "force-dynamic";

// A versão que está no servidor agora: o app aberto compara com a dele e, se mudou, abre a nova sozinho.
export function GET() {
  return NextResponse.json({ versao: VERSAO_APP }, { headers: { "Cache-Control": "no-store" } });
}
