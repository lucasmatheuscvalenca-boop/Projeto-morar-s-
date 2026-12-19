/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["pg", "web-push"],
  // o cartão em imagem do WhatsApp lê as fontes e os desenhos das marcas do disco; qualquer tela ou rota pode
  // mandar um (aviso de suporte, de conta nova, de ritmo), então vão em todas
  outputFileTracingIncludes: {
    "/**": ["./assets/fonts/*.woff", "./public/marca/logos.svg"],
  },
  // fotos de comprovante e áudios enviados pelo chat do app
  // staleTimes.static: as abas que já ficam carregadas (Link com prefetch) valem 30 s; depois, a tela busca os números de novo
  experimental: { serverActions: { bodySizeLimit: "10mb" }, staleTimes: { static: 30 } },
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
