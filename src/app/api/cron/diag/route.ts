import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/** Diagnóstico temporário do armazenamento (só com a chave do cron). Não mostra dados. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const k = req.nextUrl.searchParams.get("k") ?? req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!secret || k !== secret) return new NextResponse("forbidden", { status: 403 });
  const { get, head, put } = await import("@vercel/blob");
  const P = "controle/dados.json";
  const out: Record<string, unknown> = {};
  const meta = await head(P);
  out.headEtag = meta.etag;
  out.headUploadedAt = meta.uploadedAt;
  const r = await get(P, { access: "private", useCache: false, abortSignal: new AbortController().signal, headers: { "x-leitura": crypto.randomUUID() } });
  const text = r?.stream ? await new Response(r.stream).text() : "";
  out.getEtag = r?.blob.etag;
  out.getUploadedAt = r?.blob.uploadedAt;
  out.mesmoTamanho = text.length === meta.size;
  try {
    const doc = JSON.parse(text);
    out.rev = doc.rev ?? null;
    out.temToken = Boolean(doc.secrets?.waToken);
  } catch {
    out.rev = "json inválido";
  }
  if (req.nextUrl.searchParams.get("gravar") === "1") {
    try {
      const w = await put(P, text, { access: "private", contentType: "application/json", allowOverwrite: true, cacheControlMaxAge: 60, ifMatch: meta.etag });
      out.gravarComEtagDoHead = `ok, etag nova ${w.etag}`;
    } catch (e) {
      out.gravarComEtagDoHead = `erro: ${e instanceof Error ? `${e.name} ${e.message}` : e}`;
    }
  }
  return NextResponse.json(out);
}
