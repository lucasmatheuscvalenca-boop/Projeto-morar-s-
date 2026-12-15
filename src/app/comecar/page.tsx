// Cadastro pelo site: nome, WhatsApp, senha e a confirmação.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { conviteVale, vendaDe } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual } from "@/lib/store";
import { precoTexto } from "@/lib/vitrine";
import { Passos } from "./Passos";
import "../site.css";

export const metadata = { title: "Criar conta · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function Comecar({ searchParams }: { searchParams: Promise<{ convite?: string }> }) {
  // quem já está dentro não precisa de outra conta
  if ((await usuarioAtual()) !== BLOQUEADO) redirect("/");
  const convite = ((await searchParams).convite ?? "").slice(0, 40);
  const venda = vendaDe(await readDocDe(ADMIN).catch(() => ({})));
  const comConvite = conviteVale(venda, convite, todayISO());
  const direto = comConvite || venda.modo === "automatico";
  const fechado = venda.modo === "fechado" && !comConvite;
  return (
    <div className="site s-passo-pagina">
      <aside className="s-lado">
        <Link href="/conheca" aria-label="Voltar para o site"><Logo altura={30} /></Link>
        <h1>{comConvite ? "Você foi convidado." : "Seu dinheiro em boas mãos."}</h1>
        <p>{venda.diasGratis > 0 ? `${venda.diasGratis} dias grátis para testar com calma.` : "Crie sua conta em um minuto."}</p>
        <ul>
          <li>Sem cartão para começar</li>
          <li>Sem senha de banco</li>
          <li>Cancele quando quiser</li>
        </ul>
      </aside>
      <main className="s-forma">
        {fechado ? (
          <div className="caixa">
            <h2>No momento, só com convite</h2>
            <p className="ajuda">Estamos abrindo aos poucos. Se você recebeu um link de convite, abra por ele.</p>
            <div className="linha-btn"><Link href="/conheca" className="s-btn claro">Voltar para o site</Link></div>
          </div>
        ) : (
          <Passos convite={comConvite ? convite : ""} preco={precoTexto(venda.preco)} diasGratis={venda.diasGratis} direto={direto} />
        )}
      </main>
    </div>
  );
}
