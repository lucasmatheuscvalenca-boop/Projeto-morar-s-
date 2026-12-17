import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { senhaDaCopia, trancar } from "@/lib/copiaFora";
import { registrarErro } from "@/lib/erros";
import { ADMIN, listarUsuarios, mutateDe, readDocDe } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * A segunda cópia de segurança, fora da Vercel: devolve os dados de todo mundo num pacote trancado com a COPIA_SENHA.
 * Quem chama é o GitHub Actions (com a senha do agendamento), que guarda o pacote por 30 dias. Sem a COPIA_SENHA
 * configurada, não devolve nada. O pacote só abre com a senha, que nunca passa pelo GitHub.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const veio = Buffer.from(req.headers.get("authorization") ?? "");
  const certo = Buffer.from(`Bearer ${secret}`);
  if (!secret || veio.length !== certo.length || !timingSafeEqual(veio, certo)) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const senha = senhaDaCopia();
  if (!senha) return NextResponse.json({ erro: "cópia fora desligada: falta a COPIA_SENHA" }, { status: 503 });
  try {
    const pessoas: Record<string, unknown> = { [ADMIN]: await readDocDe(ADMIN) };
    for (const u of await listarUsuarios(true)) pessoas[u.id] = await readDocDe(u.id);
    const pacote = trancar({ v: 1, em: new Date().toISOString(), pessoas }, senha);
    await mutateDe(ADMIN, (d) => { d.saude = { ...d.saude, copiaGithubEm: new Date().toISOString() }; });
    return new NextResponse(new Uint8Array(pacote), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  } catch (e) {
    await registrarErro("cópia fora da Vercel", e);
    return NextResponse.json({ erro: "tente de novo" }, { status: 500 });
  }
}
