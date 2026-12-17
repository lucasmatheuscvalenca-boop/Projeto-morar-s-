// Ida para o Google: guarda um bilhete de ida e volta no aparelho e manda a pessoa escolher a conta.
import { NextResponse } from "next/server";
import { baseDoPedido, COOKIE_ESTADO, googleLigado, novoEstado, selar, urlDeIda, type ModoGoogle } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const base = baseDoPedido(req.headers.get("host"));
  if (!googleLigado()) return NextResponse.redirect(`${base}/login`);
  const q = new URL(req.url).searchParams;
  const m = q.get("modo");
  const modo: ModoGoogle = m === "ligar" || m === "entrar" ? m : "criar";
  const estado = novoEstado();
  const res = NextResponse.redirect(urlDeIda(base, estado));
  res.cookies.set(COOKIE_ESTADO, selar({ estado, modo, cupom: (q.get("cupom") ?? "").slice(0, 40), convite: (q.get("convite") ?? "").slice(0, 40) }, 10), { httpOnly: true, sameSite: "lax", secure: base.startsWith("https"), path: "/", maxAge: 600 });
  return res;
}
