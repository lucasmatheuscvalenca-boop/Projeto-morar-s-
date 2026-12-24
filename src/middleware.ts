import { NextResponse, type NextRequest } from "next/server";
import { checkSession, COOKIE } from "@/lib/auth";

const PUBLIC = [/^\/login/, /^\/sair$/, /^\/privacidade$/, /^\/termos$/, /^\/conheca$/, /^\/comecar$/, /^\/presente\/[^/]{1,60}$/, /^\/api\/presente\/aberto$/, /^\/lp\//, /^\/api\/saude$/, /^\/api\/webauthn\/entrada\//, /^\/api\/whatsapp/, /^\/api\/instagram$/, /^\/api\/asaas$/, /^\/api\/google\/(ir|volta)$/, /^\/api\/cron\//, /^\/api\/fila\/agenda$/, /^\/api\/atalho\//, /^\/api\/calendario\//, /^\/manifest\.webmanifest$/, /^\/sw\.js$/, /^\/icons\//, /^\/marca\//, /^\/video\//, /^\/favicon/, /^\/apple-touch-icon/, /^\/abertura\/[\w.-]{1,40}$/];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) {
    // ações do app só passam sem sessão na tela de entrada (o próprio login); nas outras rotas abertas, nunca
    if (req.method === "POST" && req.headers.has("next-action") && !pathname.startsWith("/login") && pathname !== "/comecar") {
      return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
    }
    const hp = new Headers(req.headers);
    hp.set("x-mb-path", pathname);
    return NextResponse.next({ request: { headers: hp } });
  }

  // Na Vercel os dados ficam num banco conectado ao projeto (Redis da Upstash, ou o Blob antigo): sem nenhum, avisa em vez de quebrar
  const temBanco = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID;
  if (process.env.VERCEL && !temBanco) {
    return new NextResponse(
      `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Falta um passo</title>
      <body style="font-family:system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#111827">
      <h1 style="font-size:22px">Falta conectar o armazenamento</h1>
      <p>Na Vercel, abra o projeto <b>controle-financeiro</b> → <b>Storage</b> → <b>Create Database</b> → <b>Upstash</b> → <b>Redis</b>, escolha o plano <b>Free</b> e conecte ao projeto. Depois faça um novo deploy.</p>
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

  if (await checkSession(req.cookies.get(COOKIE)?.value)) {
    // o layout precisa saber a página para mandar quem ainda não foi liberado para a tela do acesso
    const h = new Headers(req.headers);
    h.set("x-mb-path", pathname);
    return NextResponse.next({ request: { headers: h } });
  }

  if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  const url = req.nextUrl.clone();
  // quem chega sem conta vê primeiro o site; o app instalado vai direto para a entrada (o site cuida disso)
  url.pathname = pathname === "/" ? "/conheca" : "/login";
  url.search = pathname === "/" ? "" : `?volta=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
