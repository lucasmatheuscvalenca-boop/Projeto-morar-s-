// O cartão-presente: quem recebe o link de alguém vê de quem é o presente antes de criar a conta.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Simbolo } from "@/components/Marca";
import { cupomVale, vendaDe } from "@/lib/acesso";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual } from "@/lib/store";
import { ContarAbertura } from "./ContarAbertura";
import "../../site.css";

export const metadata = { title: "Um presente para você · Meu Banqueiro", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Presente({ params }: { params: Promise<{ codigo: string }> }) {
  if ((await usuarioAtual()) !== BLOQUEADO) redirect("/");
  const { codigo } = await params;
  const docAdmin = await readDocDe(ADMIN).catch(() => ({} as { venda?: undefined; usuarios?: { id: string; nome: string }[] }));
  const cupom = cupomVale(vendaDe(docAdmin), codigo, docAdmin.usuarios ?? []);
  // link que acabou (usos, prazo) ou veio errado: explica em vez de cair no site sem aviso
  if (!cupom)
    return (
      <main className="site s-presente">
        <div className="s-presente-dentro">
          <p className="de">Link de presente</p>
          <h1>Esse presente não vale{"\u00a0"}mais</h1>
          <p className="oque">Ele pode ter acabado ou chegado com o endereço incompleto. Peça um link novo a quem te mandou, ou conheça o Meu Banqueiro{"\u00a0"}assim{"\u00a0"}mesmo.</p>
          <Link href="/conheca" className="s-btn branco">Ver como funciona</Link>
          <Link href="/login" className="saber">Já tenho conta</Link>
        </div>
      </main>
    );
  return (
    <main className="site s-presente">
      <div className="s-confete" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} />)}</div>
      <div className="s-presente-dentro">
        <p className="de">Um presente de</p>
        <h1>{cupom.nome}</h1>
        <div className="s-mimo">
          <Simbolo tamanho={60} />
          {cupom.semCusto ? (
            <>
              <strong>Grátis</strong>
              <span>o Meu Banqueiro completo, sem pagar{"\u00a0"}nada</span>
            </>
          ) : (
            <>
              <strong>1 mês</strong>
              <span>de Meu Banqueiro, um presente para você{"\u00a0"}começar</span>
            </>
          )}
        </div>
        <p className="oque">Seu dinheiro do mês, organizado pelo seu{"\u00a0"}WhatsApp.</p>
        <Link href={`/comecar?cupom=${cupom.codigo}`} className="s-btn branco">Abrir meu presente</Link>
        <Link href="/conheca" className="saber">Ver como funciona</Link>
        <ContarAbertura codigo={cupom.codigo} />
      </div>
    </main>
  );
}
