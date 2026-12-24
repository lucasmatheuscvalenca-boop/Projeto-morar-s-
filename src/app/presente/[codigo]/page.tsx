// O cartão-presente: quem recebe o link de alguém vê de quem é o presente antes de criar a conta.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Simbolo } from "@/components/Marca";
import { acharCupom, cupomPassou, cupomVale, garantirLinksSemNome, vendaDe } from "@/lib/acesso";
import { diaEData, todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual, type Doc } from "@/lib/store";
import { ContarAbertura } from "./ContarAbertura";
import "../../site.css";

export const metadata = { title: "Um presente para você · Meu Banqueiro", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Presente({ params }: { params: Promise<{ codigo: string }> }) {
  if ((await usuarioAtual()) !== BLOQUEADO) redirect("/");
  const { codigo } = await params;
  const docLido = await readDocDe(ADMIN).catch(() => ({} as Partial<Doc>));
  const docAdmin = docLido.venda ? await garantirLinksSemNome(docLido).catch(() => docLido) : docLido;
  const venda = vendaDe(docAdmin);
  const cupom = cupomVale(venda, codigo, docAdmin.usuarios ?? []);
  // o do Instagram espera 7 dias: passou, a pessoa pede outro por lá mesmo
  const antigo = cupom ? undefined : acharCupom(venda.cupons, codigo);
  const venceu = Boolean(antigo && antigo.usos.length === 0 && cupomPassou(antigo, todayISO()));
  // link que acabou (usos, prazo) ou veio errado: explica em vez de cair no site sem aviso
  if (!cupom)
    return (
      <main className="site s-presente">
        <div className="s-presente-dentro">
          <p className="de">Link de presente</p>
          <h1>{venceu ? <>O prazo desse presente{"\u00a0"}acabou</> : <>Esse presente não vale{"\u00a0"}mais</>}</h1>
          <p className="oque">{venceu ? <>Ele valia por 7 dias. Manda um oi no direct do nosso Instagram que a gente renova para{"\u00a0"}você.</> : <>Ele pode ter acabado ou chegado com o endereço incompleto. Peça um link novo a quem te mandou, ou conheça o Meu Banqueiro{"\u00a0"}assim{"\u00a0"}mesmo.</>}</p>
          <Link href="/conheca" className="s-btn branco">Ver como funciona</Link>
          <Link href="/login" className="saber">Já tenho conta</Link>
        </div>
      </main>
    );
  return (
    <main className="site s-presente">
      <div className="s-confete" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} />)}</div>
      <div className="s-presente-dentro">
        <p className="de">{cupom.insta ? "Um presente do" : "Um presente de"}</p>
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
        <p className="oque">Seu dinheiro do mês, organizado pelo seu{"\u00a0"}WhatsApp.{cupom.insta && <> Abra até {diaEData(cupom.insta.ate).replace(" ", "\u00a0")}, sem{"\u00a0"}cartão.</>}</p>
        <Link href={`/comecar?cupom=${cupom.codigo}`} className="s-btn branco">Abrir meu presente</Link>
        <Link href="/conheca" className="saber">Ver como funciona</Link>
        <ContarAbertura codigo={cupom.codigo} />
      </div>
    </main>
  );
}
