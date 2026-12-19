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
