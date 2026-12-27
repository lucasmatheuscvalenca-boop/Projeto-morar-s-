import { createHash } from "node:crypto";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

// A versão deste build: o app aberto no aparelho compara com a do servidor (/api/versao) e, quando sai uma nova,
// abre a nova sozinho (AtualizaSozinho). Na Vercel muda a cada publicação; fora dela, a cada build.
// Precisa ser a mesma no app e no servidor: o build lê esta configuração em mais de um processo, e a hora mudaria
// de um para o outro. Por isso a primeira leitura guarda o valor no ambiente, que os outros processos herdam.
process.env.MB_VERSAO_APP ||= process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now()}`;
const VERSAO_APP = process.env.MB_VERSAO_APP;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_VERSAO_APP: VERSAO_APP },
  poweredByHeader: false,
  serverExternalPackages: ["pg", "web-push"],
  // o cartão em imagem do WhatsApp lê as fontes e os desenhos das marcas do disco; qualquer tela ou rota pode
  // mandar um (aviso de suporte, de conta nova, de ritmo), então vão em todas
  outputFileTracingIncludes: {
    "/**": ["./assets/fonts/*.woff", "./public/marca/logos.svg", "./public/marca/logo-escuro.svg"],
  },
  // fotos de comprovante e áudios enviados pelo chat do app
  // staleTimes: as abas que ficam carregadas (Link com prefetch e AbasProntas) e as telas já abertas valem 2 min;
  // o AbasProntas pede de novo as que vencem ou que o Next jogou fora (tela atualizada, algo anotado), para a troca
  // de aba ser na hora. Sem o "dynamic", a tela em que o app abriu ficava vencida na hora e o toque esperava o servidor.
  experimental: { serverActions: { bodySizeLimit: "10mb" }, staleTimes: { dynamic: 120, static: 120 } },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // o app não abre dentro de outro site (proteção contra toque falso por cima). A lista completa do que pode
          // rodar em cada tela (Content-Security-Policy) sai do middleware, porque muda a cada pedido.
          { key: "X-Frame-Options", value: "DENY" },
          // sempre pela conexão segura, mesmo que alguém digite sem o https
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          // só o microfone (o áudio da conversa); câmera ao vivo, localização e o resto o app não usa
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), midi=(), display-capture=(), accelerometer=(), gyroscope=(), magnetometer=()" },
        ],
      },
      // só a página de entrada do site aparece no Google (pedido do Lucas em 27/12). Vem depois da regra geral porque vale a
      // última: todo o resto continua escondido, inclusive o que for criado depois.
      { source: "/conheca", headers: [{ key: "X-Robots-Tag", value: "index, follow" }] },
    ];
  },
};

// O nome interno de cada botão que fala com o servidor depende de uma chave. Sem uma fixa, o Next sorteia outra de tempos em
// tempos, e quem estava com o app aberto toca num botão que "não existe mais": a tela recarrega e o que foi digitado se
// perde. Com a chave saindo do segredo do próprio app, ela é sempre a mesma, de uma publicação para a outra.
// Nunca imprimir a chave: ela fica só no servidor.
function fixarBotoes() {
  if (process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY || !process.env.AUTH_SECRET) return;
  process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY = createHash("sha256").update(`botoes|${process.env.AUTH_SECRET}`).digest("base64");
}

// No registro da publicação (que só o dono vê) fica escrito se as senhas do servidor são compridas o bastante. Nunca o valor.
function conferirSenhas() {
  if (!process.env.VERCEL || process.env.MB_SENHAS_VISTAS) return;
  process.env.MB_SENHAS_VISTAS = "1";
  const mostra = (nome, minimo) => {
    const n = (process.env[nome] ?? "").length;
    console.log(`[segurança] ${nome}: ${n === 0 ? "FALTA" : n >= minimo ? "boa" : "CURTA"}`);
  };
  mostra("AUTH_SECRET", 32);
  mostra("CRON_SECRET", 24);
  mostra("APP_PASSWORD", 12);
}

export default function config(fase) {
  if (fase === PHASE_PRODUCTION_BUILD) {
    fixarBotoes();
    conferirSenhas();
  }
  return nextConfig;
}
