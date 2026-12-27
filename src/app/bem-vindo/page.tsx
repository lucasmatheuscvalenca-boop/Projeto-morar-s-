// Primeiros passos de quem acabou de ser liberado, um por tela: pôr o app na tela do aparelho (o primeiro), ligar os
// avisos e ligar o WhatsApp. Antes deles, a pergunta de como a pessoa recebe.
import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { TelaEscura } from "@/components/TelaEscura";
import { COR_ESCURO } from "@/lib/themes";
import { diasRestantes, ligacaoDoZap, situacao } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual } from "@/lib/store";
import { urlDoApp } from "@/lib/config";
import { avisosDeFabrica, estadoDoJeito, horaDaManha } from "@/lib/meuJeito";
import { pushConfigured } from "@/lib/push";
import { diaDoComeco } from "@/lib/repo";
import { ComoRecebe } from "./ComoRecebe";
import { Trilho } from "./Trilho";
import "../site.css";

export const metadata = { title: "Boas-vindas · Meu Banqueiro" };
export const viewport = { themeColor: COR_ESCURO };
export const dynamic = "force-dynamic";

export default async function BemVindo({ searchParams }: { searchParams: Promise<{ passo?: string }> }) {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) redirect("/login");
  if (uid === ADMIN) redirect("/");
  const admin = await readDocDe(ADMIN);
  const eu = (admin.usuarios ?? []).find((u) => u.id === uid);
  if (!eu) redirect("/");
  const hoje = todayISO();
  if (situacao(eu, hoje) !== "liberado") redirect("/acesso");
  // conta nova: antes de tudo, como a pessoa recebe (para o app já nascer do jeito dela)
  if (eu.perguntarRenda)
    return (
      <div className="site noite s-meio">
        <TelaEscura />
        <main className="s-cartao">
          <Logo altura={28} />
          <h1>{eu.nome.split(" ")[0]}, como você recebe?</h1>
          <p>Uma pergunta só, para o Meu Banqueiro já começar do seu jeito. Dá para mudar depois em Ajustes.</p>
          <ComoRecebe />
        </main>
      </div>
    );
  // quantos avisos por dia ela vai receber: quem ainda não abriu o app começa com 4 assim que abrir (lib/repo.ts)
  const dela = await readDocDe(eu.id);
  const quatro = dela.lembretes.modo === "3x" || (!dela.settings.comecoEm && dela.lembretes.modo === "2h" && avisosDeFabrica({ comecoEm: diaDoComeco(dela, hoje) }) === "3x");
  const manha = quatro ? horaDaManha(estadoDoJeito(dela).resumo) : null;
  const ligado = Boolean(eu.whatsapp);
  const zap = await ligacaoDoZap(eu);
  const dias = diasRestantes(eu, hoje);
  const pedido = Number((await searchParams).passo);
  const inicio = pedido >= 1 && pedido <= 3 ? pedido : (eu.trilho ?? 1);
  // no computador, o passo 1 mostra um QR para abrir no celular
  const QR = await import("qrcode");
  const qr = await QR.toString(`${urlDoApp()}/bem-vindo`, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } }).catch(() => null);
  return (
    <div className="site noite s-meio">
      <TelaEscura />
      <main className="s-cartao tr-cartao">
        <Logo altura={28} />
        <Trilho
          nome={eu.nome.split(" ")[0]}
          gratis={eu.acesso?.status === "teste" && dias != null && dias >= 0 ? (dias === 0 ? "Hoje é seu último dia grátis. " : `Você tem ${dias} ${dias === 1 ? "dia grátis" : "dias grátis"}. `) : ""}
          inicio={inicio}
          naTela={Boolean(eu.naTelaEm)}
          ligado={ligado}
          zap={zap}
          publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null}
          qr={qr}
          manha={manha}
        />
      </main>
    </div>
  );
}
