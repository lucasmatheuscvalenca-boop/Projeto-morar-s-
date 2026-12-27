// "Esqueci minha senha": a troca começa no WhatsApp da própria pessoa (o número da conta prova que é ela).
import Link from "next/link";
import { Logo } from "@/components/Marca";
import { TelaEscura } from "@/components/TelaEscura";
import { COR_NOITE } from "@/lib/themes";
import { ADMIN, readDocDe } from "@/lib/store";
import { vitrine } from "@/lib/vitrine";
import "../../site.css";

export const metadata = { title: "Esqueci minha senha · Meu Banqueiro", robots: { index: false } };
export const viewport = { themeColor: COR_NOITE };
export const dynamic = "force-dynamic";

export default async function Esqueci() {
  const bot = await readDocDe(ADMIN).then((d) => (d.whatsapp.displayNumber ?? "").replace(/\D/g, "")).catch(() => "");
  const { contato } = await vitrine();
  const link = bot ? `https://wa.me/${bot}?text=${encodeURIComponent("Esqueci minha senha")}` : null;
  return (
    <div className="site noite s-meio">
      <TelaEscura />
      <main className="s-cartao">
        <Link href="/conheca" aria-label="Meu Banqueiro" className="s-logo"><Logo altura={28} /></Link>
        <h1>Esqueceu a senha?</h1>
        <p>A troca é feita pelo seu WhatsApp, do mesmo número da sua conta. Leva um minuto.</p>
        <ol className="s-roteiro">
          <li><b>Mande “Esqueci minha senha”</b><span>O botão abaixo abre a conversa com a mensagem pronta. É só enviar.</span></li>
          <li><b>Confirme que é você</b><span>O banqueiro mostra os dados da conta e pergunta se o pedido é seu.</span></li>
          <li><b>Crie a senha nova</b><span>Ele manda um link que abre a tela da senha nova. Vale por 20 minutos.</span></li>
        </ol>
        {link ? (
          <a href={link} className="s-btn cheio s-largo" rel="noopener noreferrer">Abrir o WhatsApp</a>
        ) : (
          <p>Mande <b>Esqueci minha senha</b> na conversa do Meu Banqueiro no seu WhatsApp.</p>
        )}
        <p className="s-miudo">Trocou de número e não tem mais o antigo?{contato ? <> Fale com a gente: <b>{contato}</b>.</> : " Fale com quem te convidou para o Meu Banqueiro."}</p>
        <Link href="/login" className="s-sair">Voltar para a entrada</Link>
      </main>
    </div>
  );
}
