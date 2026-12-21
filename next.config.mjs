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
          // o app não abre dentro de outro site (proteção contra toque falso por cima)
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
