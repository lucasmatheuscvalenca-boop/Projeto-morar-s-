import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { ADMIN, BLOQUEADO, listarUsuarios, readDoc, readDocDe, usuarioAtual } from "@/lib/store";
import { temRespostaNova } from "@/lib/suporte";
import { bolinhaDeQuemCuida } from "@/lib/appGeral";
import { IrPara } from "@/components/IrPara";
import { Passeio } from "@/components/Passeio";

/** Contas criadas a partir deste dia veem o passo a passo na primeira entrada (quem já usava o app não é interrompido). */
const PASSEIO_DESDE = "2026-12-15";
import { versaoDaFoto } from "@/lib/foto";
import { imagensDaAbertura, SCRIPT_ABERTURA } from "@/lib/abertura";
import { COOKIE } from "@/lib/auth";
import { Nav, Rail } from "@/components/Nav";
import { SwRegister } from "@/components/SwRegister";
import { Comemora } from "@/components/Comemora";
import { Movimento } from "@/components/Movimento";
import { AvisoSemInternet } from "@/components/SemInternet";
import { AtualizaSozinho } from "@/components/AtualizaSozinho";
import { TemaPedido } from "@/components/TemaPedido";
import { AbasProntas } from "@/components/AbasProntas";
import { CascaCerta } from "@/components/CascaCerta";
import { NaTela } from "@/components/NaTela";
import { precisaCasca } from "@/lib/casca";
import { temCasa } from "@/lib/casa";
import { situacaoAtual } from "@/lib/acesso";
import { OCULTAR_COOKIE } from "@/lib/ocultar";
import { COR_CLARO, COR_ESCURO, sempreEscura, THEME_COOKIE, THEME_PEDIDO_COOKIE, themeById } from "@/lib/themes";
import "@fontsource/geist-sans/300.css";
import "@fontsource/geist-sans/400.css";
import "@fontsource/geist-sans/500.css";
import "@fontsource/geist-sans/600.css";
import "@fontsource/geist-sans/700.css";
import "./globals.css";
import "./tema-conversa.css";
import "./mes-celular.css";
import "./telas-celular.css";
import "./barra-lateral.css";
import "./gestao.css";
import "./agenda.css";
import "./conversa-folha.css";
import "./movimento.css";
import "./mes-d.css";
import "./cartoes.css";
import "./cara.css";
import "./meses-antigos.css";
import "./separado.css";

/** Ler um extrato em PDF pelo Claude pode levar quase um minuto. */
export const maxDuration = 300;

const IMAGEM_DO_LINK = { url: "/marca/compartilhar-2.jpg", width: 1200, height: 630, alt: "Antes de gastar, me pergunta. O banqueiro de terno, com uma vírgula no lugar da cabeça, aponta para você." };

export const metadata: Metadata = {
  title: "Meu Banqueiro",
  description: "Antes de gastar, uma vírgula: pergunte no WhatsApp e ele responde quanto ainda dá.",
  metadataBase: new URL("https://meubanqueiro.com"),
  // o que aparece quando alguém manda o link (WhatsApp, Instagram)
  openGraph: { siteName: "Meu Banqueiro", locale: "pt_BR", type: "website", images: [IMAGEM_DO_LINK] },
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
  // startupImage: enquanto o app instalado abre, o iPhone e o iPad mostram a tela Início embaçada (e não uma tela preta ou branca)
  appleWebApp: { capable: true, title: "Meu Banqueiro", statusBarStyle: "default", startupImage: imagensDaAbertura() },
  icons: { icon: [{ url: "/favicon.svg?v=6", type: "image/svg+xml" }, { url: "/icons/icon-192.png?v=6", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png?v=6" },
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
  let t = themeById(jar.get(THEME_COOKIE)?.value);
  // a aparência pedida na conversa, que este aparelho ainda não aplicou
  let temaPedido: { id: string; em: string } | null = null;
  const oculto = jar.get(OCULTAR_COOKIE)?.value === "1";
  // no computador: menu lateral recolhido e conversa fechada (o que a pessoa escolheu neste aparelho)
  const lateralFechada = jar.get("mb_lateral")?.value === "fechada";
  // a conversa no computador começa fechada e abre ao lado quando a pessoa clica
  const conversaFechada = jar.get("mb_conversa")?.value !== "aberta";
  // pessoa desativada ou senha trocada em outro aparelho: sai e pede para entrar de novo
  const uid = await usuarioAtual();
  const logado = uid !== BLOQUEADO;
  const cabecalhos = await headers();
  // só o pedido da página inteira pode ser redirecionado daqui; com a tela já aberta, quem leva é o IrPara
  const paginaInteira = (cabecalhos.get("accept") ?? "").includes("text/html");
  let irPara: string | null = !logado && jar.get(COOKIE)?.value ? "/sair" : null;
  const whatsapp = uid === ADMIN;
  // quem se cadastrou e ainda não foi liberado (ou o período acabou) só vê a tela do acesso
  const liberado = !logado || uid === ADMIN || (await situacaoAtual().catch(() => "liberado")) === "liberado";
  const caminho = cabecalhos.get("x-mb-path") ?? "";
  if (!liberado && caminho && !/^\/(acesso|assinar|suporte|sair|privacidade|termos|conheca)$/.test(caminho) && !caminho.startsWith("/presente/")) irPara = "/acesso";
  if (irPara && paginaInteira) redirect(irPara);
  if (irPara) return <html lang="pt-BR" data-theme={sempreEscura(caminho) ? "escuro" : t.id} data-cara="aurora" suppressHydrationWarning><body><IrPara para={irPara} /></body></html>;
  const casca = precisaCasca(logado && liberado, caminho);
  const casa = logado ? await temCasa().catch(() => false) : false;
  // o perfil no menu: o nome (o apelido, se tiver) e a foto (o endereço muda quando a foto é trocada)
  let perfil = { nome: "Você", foto: null as string | null };
  // a bolinha do menu: tudo o que espera por quem cuida do app (suporte, atrasados, quem não pagou, um problema do app) ou resposta nova do suporte (para a pessoa)
  let aviso = 0;
  // o passo a passo aparece sozinho só na primeira entrada de quem criou a conta depois que ele existe
  let primeiraVez = false;
  // quem ainda não abriu pelo ícone da tela de início: o aparelho conta quando abrir
  let semTela = false;
  if (logado) {
    const doc = await readDoc().catch(() => null);
    const eu = uid === ADMIN ? null : (await listarUsuarios().catch(() => [])).find((u) => u.id === uid);
    const nome = doc?.apelido || eu?.nome || "Você";
    const pedido = doc?.jeito?.tema;
    if (pedido && jar.get(THEME_PEDIDO_COOKIE)?.value !== pedido.em) { temaPedido = pedido; t = themeById(pedido.id); }
    semTela = Boolean(eu && !eu.naTelaEm);
    if (casca) {
      const central = uid === ADMIN ? doc : await readDocDe(ADMIN).catch(() => null);
      // o atendimento do Instagram ligado: aproveita que alguém abriu o app para olhar os comentários (no máximo a cada poucos minutos)
      if (central?.instagram && central.instagram.modo !== "desligado") after(() => import("@/lib/instagram").then((m) => m.olharInstagram()).catch(() => {}));
      if (central) aviso = uid === ADMIN ? bolinhaDeQuemCuida(central) : temRespostaNova(central, uid) ? 1 : 0;
      // só depois que a pessoa contou o mês dela (um ganho fixo ou uma conta): o passeio mostra telas com conteúdo, não um app vazio
      const temMes = Boolean(doc && (doc.recurring.length > 0 || doc.incomes.some((i) => i.tipo === "Fixo" && !i.auto)));
      primeiraVez = Boolean(eu && doc && !doc.passeioEm && eu.criadoEm >= PASSEIO_DESDE && temMes);
    }
    perfil = { nome, foto: doc?.foto ? `/api/foto?v=${versaoDaFoto(doc.foto.em)}` : null };
  }
  return (
    // suppressHydrationWarning: o roteirinho da abertura marca o <html> antes de o app carregar
    <html lang="pt-BR" data-theme={sempreEscura(caminho) ? "escuro" : t.id} data-cara="aurora" data-ocultar={oculto ? "1" : undefined} data-lateral={lateralFechada ? "fechada" : undefined} data-conversa={conversaFechada ? "fechada" : undefined} suppressHydrationWarning>
      <head>
        {/* abrir o app: a tela embaçada com a vírgula da marca se desenhando por cima; não aparece junto com o passo a passo */}
        {casca && !primeiraVez && <script nonce={cabecalhos.get("x-nonce") ?? undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SCRIPT_ABERTURA }} />}
      </head>
      <body>
        {/* sem sessão (tela de entrada): sem menu e sem conversa */}
        {casca && <Nav whatsapp={whatsapp} casa={casa} perfil={perfil} papel={uid === ADMIN ? "admin" : "pessoa"} aviso={aviso} />}
        <div className="app-main">{children}</div>
        {casca && <Rail whatsapp={whatsapp} />}
        {casca && <Passeio primeiraVez={primeiraVez} />}
        <SwRegister />
        {logado && liberado && <Comemora />}
        {casca && <Movimento />}
        <AvisoSemInternet />
        {logado && <AtualizaSozinho />}
        {temaPedido && <TemaPedido id={t.id} em={temaPedido.em} cookie={THEME_COOKIE} marca={THEME_PEDIDO_COOKIE} noAr={!sempreEscura(caminho)} />}
        {logado && liberado && casca && <AbasProntas />}
        <CascaCerta caminho={caminho} casca={casca} pode={logado && liberado} />
        {logado && liberado && semTela && <NaTela />}
      </body>
    </html>
  );
}
