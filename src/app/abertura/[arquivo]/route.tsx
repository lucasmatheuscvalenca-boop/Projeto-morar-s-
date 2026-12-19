import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { CORES_ABERTURA, fundoDaAbertura, imagensDaAbertura, lerNomeDaAbertura } from "@/lib/abertura";

// Feitas uma vez na publicação (nenhuma conta no servidor quando o aparelho pede)
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return imagensDaAbertura().map((i) => ({ arquivo: i.url.split("/").pop()! }));
}

/** Largura e altura de um PNG (lidas do cabeçalho). */
const tamanhoDoPng = (b: Buffer) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) });

export async function GET(_req: Request, { params }: { params: Promise<{ arquivo: string }> }) {
  const a = lerNomeDaAbertura((await params).arquivo);
  if (!a) return new Response("não existe", { status: 404 });
  const c = CORES_ABERTURA[a.tema];
  const foto = await readFile(path.join(process.cwd(), "src/lib/abertura-fundos", fundoDaAbertura(a.largura, a.altura, a.densidade, a.tema)));
  // a foto pequena esticada até cobrir a tela, presa no topo (a faixa colorida fica onde ela fica no app)
  const t = tamanhoDoPng(foto);
  const escala = Math.max(a.largura / t.w, a.altura / t.h);
  const w = Math.ceil(t.w * escala);
  const h = Math.ceil(t.h * escala);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", overflow: "hidden", background: c.fundo }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${foto.toString("base64")}`} width={w} height={h} alt="" style={{ position: "absolute", top: 0, left: Math.round((a.largura - w) / 2) }} />
      </div>
    ),
    { width: a.largura, height: a.altura, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
