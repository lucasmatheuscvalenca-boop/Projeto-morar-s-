import { NextResponse, type NextRequest } from "next/server";
import { ADMIN, comUsuario, conferirMudanca, readDoc, storageName } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Só confere se o armazenamento responde. Não mostra nenhum valor.
// Com ?conferir=mudanca (nos três dias depois de os dados irem para o banco novo), confere a cópia pessoa por pessoa
// e devolve só as contagens.
export async function GET(req: NextRequest) {
  try {
    const d = await comUsuario(ADMIN, () => readDoc());
    const corpo: Record<string, unknown> = { ok: true, armazenamento: storageName(), comDados: d.months.length > 0 };
    if (storageName() === "redis" && req.nextUrl.searchParams.get("conferir") === "mudanca") {
      const m = await conferirMudanca();
      corpo.mudanca = m && Date.now() - Date.parse(m.quando) < 3 * 86400_000 ? m : m ? { quando: m.quando } : null;
      return NextResponse.json(corpo);
    }
    // a resposta vale 30 segundos na rede da Vercel: chamadas repetidas de fora não viram idas ao banco
    return NextResponse.json(corpo, { headers: { "Cache-Control": "public, s-maxage=30" } });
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
