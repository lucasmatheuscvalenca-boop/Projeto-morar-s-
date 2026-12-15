import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN, BLOQUEADO, listarUsuarios, readDoc, usuarioAtual } from "@/lib/store";
import { versaoDaFoto } from "@/lib/foto";
import { COOKIE } from "@/lib/auth";
import { Nav, Rail } from "@/components/Nav";
import { SwRegister } from "@/components/SwRegister";
import { AnelAnimado } from "@/components/AnelAnimado";
import { AvisoSemInternet } from "@/components/SemInternet";
import { AtualizaSozinho } from "@/components/AtualizaSozinho";
import { temCasa } from "@/lib/casa";
import { situacaoAtual } from "@/lib/acesso";
import { OCULTAR_COOKIE } from "@/lib/ocultar";
import { COR_CLARO, COR_ESCURO, THEME_COOKIE, themeById } from "@/lib/themes";
import "@fontsource/geist-sans/400.css";
import "@fontsource/geist-sans/500.css";
import "@fontsource/geist-sans/600.css";
import "@fontsource/geist-sans/700.css";
import "./globals.css";
import "./tema-conversa.css";
import "./mes-celular.css";
import "./telas-celular.css";
import "./barra-lateral.css";

/** Ler um extrato em PDF pelo Claude pode levar quase um minuto. */
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "Meu Banqueiro",
  description: "Meu Banqueiro: controle financeiro pessoal",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Meu Banqueiro", statusBarStyle: "default" },
  icons: { icon: [{ url: "/favicon.svg?v=3", type: "image/svg+xml" }, { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png?v=3" },
  formatDetection: { telephone: false },
};

export async function generateViewport(): Promise<Viewport> {
  const t = themeById((await cookies()).get(THEME_COOKIE)?.value);
  const themeColor =
    t.id === "claro" ? COR_CLARO
    : t.id === "escuro" ? COR_ESCURO
    : [
        { media: "(prefers-color-scheme: light)", color: COR_CLARO },
        { media: "(prefers-color-scheme: dark)", color: COR_ESCURO },
      ];
  return { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const t = themeById(jar.get(THEME_COOKIE)?.value);
  const oculto = jar.get(OCULTAR_COOKIE)?.value === "1";
  // no computador: menu lateral recolhido e conversa fechada (o que a pessoa escolheu neste aparelho)
  const lateralFechada = jar.get("mb_lateral")?.value === "fechada";
  // a conversa no computador começa fechada e abre ao lado quando a pessoa clica
  const conversaFechada = jar.get("mb_conversa")?.value !== "aberta";
  // pessoa desativada ou senha trocada em outro aparelho: sai e pede para entrar de novo
  const uid = await usuarioAtual();
  const logado = uid !== BLOQUEADO;
  if (!logado && jar.get(COOKIE)?.value) redirect("/sair");
  const whatsapp = uid === ADMIN;
  // quem se cadastrou e ainda não foi liberado (ou o período acabou) só vê a tela do acesso
  const liberado = !logado || uid === ADMIN || (await situacaoAtual().catch(() => "liberado")) === "liberado";
  const caminho = (await headers()).get("x-mb-path") ?? "";
  if (!liberado && caminho && !/^\/(acesso|assinar|sair|privacidade|termos|conheca)$/.test(caminho) && !caminho.startsWith("/presente/")) redirect("/acesso");
  const casca = logado && liberado && !/^\/(conheca|comecar|termos|bem-vindo|assinar)$/.test(caminho) && !caminho.startsWith("/presente/");
  const casa = logado ? await temCasa().catch(() => false) : false;
  // o perfil no menu: o nome (o apelido, se tiver) e a foto (o endereço muda quando a foto é trocada)
  let perfil = { nome: "Você", foto: null as string | null };
  if (logado) {
    const doc = await readDoc().catch(() => null);
    const nome = doc?.apelido || (uid === ADMIN ? "" : (await listarUsuarios().catch(() => [])).find((u) => u.id === uid)?.nome) || "Você";
    perfil = { nome, foto: doc?.foto ? `/api/foto?v=${versaoDaFoto(doc.foto.em)}` : null };
  }
  return (
    <html lang="pt-BR" data-theme={t.id} data-ocultar={oculto ? "1" : undefined} data-lateral={lateralFechada ? "fechada" : undefined} data-conversa={conversaFechada ? "fechada" : undefined}>
      <body>
        {/* sem sessão (tela de entrada): sem menu e sem conversa */}
        {casca && <Nav whatsapp={whatsapp} casa={casa} perfil={perfil} />}
        <div className="app-main">{children}</div>
        {casca && <Rail whatsapp={whatsapp} />}
        <SwRegister />
        {logado && liberado && <AnelAnimado />}
        <AvisoSemInternet />
        {logado && <AtualizaSozinho />}
      </body>
    </html>
  );
}
