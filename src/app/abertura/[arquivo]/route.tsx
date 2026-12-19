import { ImageResponse } from "next/og";
import { ANEL_PONTOS, CORES_ABERTURA, imagensDaAbertura, lerNomeDaAbertura } from "@/lib/abertura";
import { ANEL_30, ANEL_70, TRACO } from "@/components/marcaGeometria";

// Feitas uma vez na publicação (nenhuma conta no servidor quando o aparelho pede)
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return imagensDaAbertura().map((i) => ({ arquivo: i.url.split("/").pop()! }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ arquivo: string }> }) {
  const a = lerNomeDaAbertura((await params).arquivo);
  if (!a) return new Response("não existe", { status: 404 });
  const c = CORES_ABERTURA[a.tema];
  const lado = ANEL_PONTOS * a.densidade;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: c.fundo }}>
        <svg width={lado} height={lado} viewBox="12 12 76 76">
          <g fill="none" strokeWidth={TRACO} strokeLinecap="round">
            <path d={ANEL_70} stroke={c.a70} />
            <path d={ANEL_30} stroke={c.a30} />
          </g>
        </svg>
      </div>
    ),
    { width: a.largura, height: a.altura, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
