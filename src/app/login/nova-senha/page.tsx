// A tela da senha nova: só abre pelo link que o banqueiro manda no WhatsApp (uso único, vida curta).
import Link from "next/link";
import { Logo } from "@/components/Marca";
import { TelaEscura } from "@/components/TelaEscura";
import { COR_NOITE } from "@/lib/themes";
import { linkDaTroca } from "@/lib/trocaSenha";
import { NovaSenha } from "./NovaSenha";
import "../../site.css";

export const metadata = { title: "Senha nova · Meu Banqueiro", robots: { index: false }, referrer: "no-referrer" as const };
export const viewport = { themeColor: COR_NOITE };
export const dynamic = "force-dynamic";

export default async function Pagina({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const token = typeof t === "string" ? t : "";
  const dono = token ? await linkDaTroca(token).catch(() => null) : null;
  return (
    <div className="site noite s-meio">
      <TelaEscura />
      <main className="s-cartao">
        <Link href="/conheca" aria-label="Meu Banqueiro" className="s-logo"><Logo altura={28} /></Link>
        {dono ? (
          <>
            <h1>{dono.nome}, crie a sua senha nova.</h1>
            <p>Depois de salvar, você já entra no app. Os outros aparelhos vão pedir a senha nova.</p>
            <NovaSenha token={token} />
          </>
        ) : (
          <>
            <h1>Este link não vale mais.</h1>
            <p>Ele só funciona uma vez e por 20 minutos. Peça outro: é rápido.</p>
            <Link href="/login/esqueci" className="s-btn cheio s-largo">Pedir outro link</Link>
            <Link href="/login" className="s-sair">Voltar para a entrada</Link>
          </>
        )}
      </main>
    </div>
  );
}
