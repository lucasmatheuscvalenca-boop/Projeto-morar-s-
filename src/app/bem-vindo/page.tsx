// Primeiros passos de quem acabou de ser liberado, um por tela: pôr o app na tela do aparelho (o primeiro), ligar os
// avisos e ligar o WhatsApp. Antes deles, a pergunta de como a pessoa recebe.
import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { codigoDoZap, diasRestantes, situacao } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual } from "@/lib/store";
import { urlDoApp } from "@/lib/config";
import { pushConfigured } from "@/lib/push";
import { ComoRecebe } from "./ComoRecebe";
import { Trilho } from "./Trilho";
import "../site.css";

export const metadata = { title: "Boas-vindas · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const bonito = (n: string) => {
  const d = n.replace(/^55/, "");
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
};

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
      <div className="site s-meio">
        <main className="s-cartao">
          <Logo altura={28} />
          <h1>{eu.nome.split(" ")[0]}, como você recebe?</h1>
          <p>Uma pergunta só, para o Meu Banqueiro já começar do seu jeito. Dá para mudar depois em Ajustes.</p>
          <ComoRecebe />
        </main>
      </div>
    );
  const ligado = Boolean(eu.whatsapp);
  const bot = (admin.whatsapp.displayNumber ?? "").replace(/\D/g, "");
  const codigo = !ligado && bot ? await codigoDoZap(uid) : null;
  const zap = codigo
    ? { codigo, link: `https://wa.me/${bot}?text=${encodeURIComponent(`Oi! Meu código é ${codigo}`)}`, numero: eu.zapPedido ? bonito(eu.zapPedido) : "do cadastro" }
    : null;
  const dias = diasRestantes(eu, hoje);
  const pedido = Number((await searchParams).passo);
  const inicio = pedido >= 1 && pedido <= 3 ? pedido : (eu.trilho ?? 1);
  // no computador, o passo 1 mostra um QR para abrir no celular
  const QR = await import("qrcode");
  const qr = await QR.toString(`${urlDoApp()}/bem-vindo`, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } }).catch(() => null);
  return (
    <div className="site s-meio">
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
        />
      </main>
    </div>
  );
}
