// Alguém abriu o link de um presente: conta uma vez por aparelho, sem guardar quem foi.
// A página chama isto pelo navegador depois de aparecer, então a prévia automática do WhatsApp (que não roda nada) não conta.
import { NextResponse, type NextRequest } from "next/server";
import { codigoDoCupom, contarAbertura } from "@/lib/acesso";
import { registrarErro } from "@/lib/erros";
import { BLOQUEADO, usuarioAtual } from "@/lib/store";

export async function POST(req: NextRequest) {
  const res = new NextResponse(null, { status: 204 });
  const corpo = (await req.json().catch(() => null)) as { codigo?: unknown } | null;
  const c = codigoDoCupom(String(corpo?.codigo ?? "").slice(0, 40));
  // quem já tem conta (a própria dona do cupom, por exemplo) não conta
  if (!c || (await usuarioAtual()) !== BLOQUEADO) return res;
  const nome = `mb_pv_${c}`;
  if (req.cookies.get(nome)) return res;
  res.cookies.set(nome, "1", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86400 });
  await contarAbertura(c).catch((e) => registrarErro("presente: contar a abertura do link", e));
  return res;
}
