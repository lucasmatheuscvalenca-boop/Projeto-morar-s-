import { NextResponse, type NextRequest } from "next/server";
import { checkSession, COOKIE } from "@/lib/auth";

const PUBLIC = [/^\/login/, /^\/api\/whatsapp/, /^\/api\/cron\//, /^\/manifest\.webmanifest$/, /^\/sw\.js$/, /^\/icons\//, /^\/favicon/, /^\/apple-touch-icon/];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();

  if (!process.env.APP_PASSWORD) {
    if (process.env.NODE_ENV === "production") {
      return new NextResponse("Configure a variável APP_PASSWORD para usar o app.", { status: 503 });
    }
    return NextResponse.next();
  }

  if (await checkSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?volta=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
