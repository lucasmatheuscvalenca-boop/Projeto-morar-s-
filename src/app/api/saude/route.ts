import { NextResponse } from "next/server";
import { ADMIN, comUsuario, mutateDe, readDoc, storageName } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Só confere se o armazenamento responde. Não mostra nenhum valor. (A conferência da mudança para o banco novo,
// que relia os arquivos antigos a cada chamada, saiu: a mudança terminou em 3/12.)
export async function GET() {
  try {
    const inicio = Date.now();
    let d = await comUsuario(ADMIN, () => readDoc());
    const { acertarLimite, faltaAcertarLimite } = await import("@/lib/config");
    if (faltaAcertarLimite(d)) d = await mutateDe(ADMIN, (x) => { acertarLimite(x); return x; });
    // `ms` é quanto a leitura demorou: mostra se o banco está perto do app
    // os totais do app vão só para o registro da Vercel, nunca na resposta (que é pública)
    console.log("[conferência]", (await import("@/lib/conferencia")).linhaDaConferencia(d));
    const corpo: Record<string, unknown> = { ok: true, armazenamento: storageName(), comDados: d.months.length > 0, ms: Date.now() - inicio };
    // quanto do limite grátis do banco o mês já gastou (em %), para conferir a folga sem abrir o app
    if (storageName() === "redis") {
      const { usoDoBanco } = await import("@/lib/redis");
      const u = await usoDoBanco().catch(() => null);
      if (u) corpo.bancoMes = { pct: Math.round(u.fracao * 1000) / 10, ritmoPct: Math.round(u.projecao * 1000) / 10 };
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
