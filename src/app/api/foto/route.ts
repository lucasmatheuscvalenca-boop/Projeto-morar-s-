import { BLOQUEADO, readDoc, usuarioAtual } from "@/lib/store";
import { lerFoto } from "@/lib/foto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A foto do perfil de quem está usando (só a própria). O endereço leva a data da troca (?v=),
// então o aparelho guarda a foto e só busca de novo quando ela muda.
export async function GET() {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return new Response(null, { status: 401 });
  const foto = lerFoto((await readDoc()).foto?.dados);
  if (!foto) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return new Response(new Uint8Array(foto.bytes), {
    headers: { "Content-Type": foto.tipo, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
