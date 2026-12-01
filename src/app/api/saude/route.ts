import { NextResponse } from "next/server";
import { ADMIN, comUsuario, readDoc, storageName } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Só confere se o armazenamento responde. Não mostra nenhum valor.
export async function GET() {
  try {
    const d = await comUsuario(ADMIN, () => readDoc());
    return NextResponse.json({ ok: true, armazenamento: storageName(), comDados: d.months.length > 0 });
  } catch (e) {
    console.error("[saude]", e);
    if (storageName() === "blob") {
      try {
        const { porQueOBlobRecusou } = await import("@/lib/diagnosticoBlob");
        console.error("[saude] motivo:", (await porQueOBlobRecusou("controle/dados.json")).join(" | "));
      } catch (e2) {
        console.error("[saude] não consegui apurar o motivo", e2);
      }
    }
    return NextResponse.json({ ok: false, armazenamento: storageName() }, { status: 500 });
  }
}
