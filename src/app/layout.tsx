import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Nav } from "@/components/Nav";
import { SwRegister } from "@/components/SwRegister";
import { OCULTAR_COOKIE } from "@/lib/ocultar";
import { THEME_COOKIE, themeById } from "@/lib/themes";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meu Banqueiro",
  description: "Meu Banqueiro: controle financeiro pessoal",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Meu Banqueiro", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export async function generateViewport(): Promise<Viewport> {
  const t = themeById((await cookies()).get(THEME_COOKIE)?.value);
  return { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: t.cor };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const t = themeById(jar.get(THEME_COOKIE)?.value);
  const oculto = jar.get(OCULTAR_COOKIE)?.value === "1";
  return (
    <html lang="pt-BR" data-theme={t.id} data-ocultar={oculto ? "1" : undefined}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${t.fontes}&display=swap`} />
      </head>
      <body>
        {children}
        <Nav />
        <SwRegister />
      </body>
    </html>
  );
}
