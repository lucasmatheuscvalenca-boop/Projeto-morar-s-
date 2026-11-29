import { NextResponse, type NextRequest } from "next/server";
import { COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Encerra a sessão (pessoa desativada ou senha trocada) e volta para a entrada. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "?saiu=1";
  const res = NextResponse.redirect(url);
  res.cookies.delete(COOKIE);
  return res;
}
