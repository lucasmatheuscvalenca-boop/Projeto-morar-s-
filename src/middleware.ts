import { NextResponse, type NextRequest } from "next/server";
import { checkSession, COOKIE } from "@/lib/auth";
import { passouDoFreio } from "@/lib/freio";

const PUBLIC = [/^\/login/, /^\/sair$/, /^\/privacidade$/, /^\/termos$/, /^\/conheca$/, /^\/comecar$/, /^\/presente\/[^/]{1,60}$/, /^\/insta$/, /^\/api\/presente\/aberto$/, /^\/lp\//, /^\/api\/saude$/, /^\/api\/webauthn\/entrada\//, /^\/api\/whatsapp$/, /^\/api\/instagram$/, /^\/api\/asaas$/, /^\/api\/google\/(ir|volta)$/, /^\/api\/cron\//, /^\/api\/fila\/agenda$/, /^\/api\/atalho\//, /^\/api\/calendario\//, /^\/manifest\.webmanifest$/, /^\/(?:robots\.txt|sitemap\.xml)$/, /^\/sw\.js$/, /^\/icons\//, /^\/marca\//, /^\/video\//, /^\/favicon/, /^\/apple-touch-icon/, /^\/abertura\/[\w.-]{1,40}$/];

/** Desenhos, fontes e outros arquivos soltos: não passam pelo banco, então não contam no limite. */
const ARQUIVO = /^\/(?:lp|icons|marca|abertura)\/|\.(?:png|jpe?g|svg|webp|gif|ico|css|js|woff2?|mp4|webmanifest|txt|xml)$/;
/** Quem manda aviso para o app (Meta, Asaas, agendamentos): vêm muitos do mesmo endereço, e cada um tem a própria senha. */
const AVISOS = /^\/api\/(?:whatsapp|instagram|asaas|cron\/|fila\/|atalho\/|calendario\/)/;
/** O site e os textos dele não leem o banco a cada visita: o limite é folgado. */
const SITE = /^\/(?:conheca|privacidade|termos)?$/;
const MAX_PEDIDOS = 120;
/** No 4G muita gente divide o mesmo endereço: com 120 para tudo, 20 visitas ao site no mesmo minuto (6 pedidos cada) já barravam a próxima. */
const MAX_SITE = 600;
const MAX_AVISOS = 600;
/** Abrir presente é chutar código: o limite é menor. */
const MAX_PRESENTES = 40;

/**
 * O que pode rodar e carregar em cada tela. Só roda código com o número sorteado deste pedido (o Next põe sozinho nos
 * dele): um texto com código dentro, vindo de um extrato ou de uma mensagem, não roda mesmo que escape para a tela.
 */
function regrasDaTela(numero: string): string {
  const script = process.env.NODE_ENV === "production" ? `'self' 'nonce-${numero}' 'strict-dynamic'` : "'self' 'unsafe-inline' 'unsafe-eval'";
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' data: blob:",
    process.env.NODE_ENV === "production" ? "connect-src 'self'" : "connect-src 'self' ws:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    // sem JavaScript, o pagamento sai de um formulário e vai para a página do Asaas
    "form-action 'self' https://*.asaas.com",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Deixa o pedido seguir, com o endereço da tela (o layout precisa dele) e as regras do que pode rodar. */
function seguir(req: NextRequest): NextResponse {
  const numero = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const regras = regrasDaTela(numero);
  const h = new Headers(req.headers);
  h.set("x-mb-path", req.nextUrl.pathname);
  h.set("x-nonce", numero);
  h.set("content-security-policy", regras);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set("Content-Security-Policy", regras);
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const entrou = await checkSession(req.cookies.get(COOKIE)?.value);
  // quem não entrou tem um limite de pedidos por minuto: uma enxurrada de fora não gasta o banco nem para o app
  if (!entrou && !ARQUIVO.test(pathname)) {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
    const aviso = AVISOS.test(pathname);
    const presente = pathname.startsWith("/presente/");
    const site = SITE.test(pathname);
    if (ip && passouDoFreio(`${aviso ? "a" : presente ? "c" : site ? "s" : "p"}:${ip}`, aviso ? MAX_AVISOS : presente ? MAX_PRESENTES : site ? MAX_SITE : MAX_PEDIDOS)) {
      return new NextResponse("Muitos pedidos seguidos. Espere um minuto e tente de novo.", { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60" } });
    }
  }
  if (PUBLIC.some((r) => r.test(pathname))) {
    // ações do app só passam sem sessão na tela de entrada (o próprio login); nas outras telas abertas, nenhum envio passa
    if (!pathname.startsWith("/api/") && req.method !== "GET" && req.method !== "HEAD" && !pathname.startsWith("/login") && pathname !== "/comecar") {
      return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
    }
    return seguir(req);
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
    return seguir(req);
  }

  if (entrou) return seguir(req);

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
