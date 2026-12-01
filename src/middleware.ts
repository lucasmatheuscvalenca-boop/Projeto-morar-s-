import { NextResponse, type NextRequest } from "next/server";
import { checkSession, COOKIE } from "@/lib/auth";

const PUBLIC = [/^\/login/, /^\/sair$/, /^\/privacidade$/, /^\/api\/saude$/, /^\/api\/webauthn\/entrada\//, /^\/api\/whatsapp/, /^\/api\/cron\//, /^\/api\/atalho\//, /^\/api\/calendario\//, /^\/manifest\.webmanifest$/, /^\/sw\.js$/, /^\/icons\//, /^\/marca\//, /^\/favicon/, /^\/apple-touch-icon/];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) {
    // ações do app só passam sem sessão na tela de entrada (o próprio login); nas outras rotas abertas, nunca
    if (req.method === "POST" && req.headers.has("next-action") && !pathname.startsWith("/login")) {
      return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // Na Vercel os dados ficam no Blob: sem ele conectado, avisa em vez de quebrar
  if (process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
    return new NextResponse(
      `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Falta um passo</title>
      <body style="font-family:system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#111827">
      <h1 style="font-size:22px">Falta conectar o armazenamento</h1>
      <p>Na Vercel, abra o projeto <b>controle-financeiro</b> → <b>Storage</b> → <b>Create</b> → <b>Blob</b>, escolha <b>Private</b> e conecte ao projeto. Depois faça um novo deploy.</p>
      </body></html>`,
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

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
