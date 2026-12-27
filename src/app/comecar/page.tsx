// Cadastro pelo site: nome, WhatsApp, senha e a confirmação.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { TelaEscura } from "@/components/TelaEscura";
import { COR_NOITE } from "@/lib/themes";
import { conviteVale, CUPOM_DIAS, cupomVale, deQuemE, garantirLinksSemNome, precoAnualDe, vendaDe } from "@/lib/acesso";
import { cookies, headers } from "next/headers";
import { todayISO } from "@/lib/dates";
import { abrir, COOKIE_NOVO, googleLigado, navegadorEmbutido } from "@/lib/google";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual, type Doc } from "@/lib/store";
import { precoTexto } from "@/lib/vitrine";
import { Passos } from "./Passos";
import "../site.css";

export const metadata = { title: "Criar conta · Meu Banqueiro" };
export const viewport = { themeColor: COR_NOITE };
export const dynamic = "force-dynamic";

export default async function Comecar({ searchParams }: { searchParams: Promise<{ convite?: string; cupom?: string }> }) {
  // quem já está dentro não precisa de outra conta
  if ((await usuarioAtual()) !== BLOQUEADO) redirect("/");
  const sp = await searchParams;
  const convite = (sp.convite ?? "").slice(0, 40);
  const docLido = await readDocDe(ADMIN).catch(() => ({} as Partial<Doc>));
  const docAdmin = docLido.venda ? await garantirLinksSemNome(docLido).catch(() => docLido) : docLido;
  const venda = vendaDe(docAdmin);
  const comConvite = conviteVale(venda, convite, todayISO());
  const cupom = comConvite ? null : cupomVale(venda, (sp.cupom ?? "").slice(0, 40), docAdmin.usuarios ?? []);
  const direto = comConvite || Boolean(cupom);
  // sem cupom nem convite: cria a conta e escolhe o plano (o acesso abre depois do pagamento conferido)
  const pagar = !direto;
  const comGoogle = googleLigado();
  const doGoogle = comGoogle ? abrir((await cookies()).get(COOKIE_NOVO)?.value) : null;
  const fechado = venda.modo === "fechado" && !comConvite && !cupom;
  const dias = cupom?.semCusto ? 0 : cupom ? Math.max(CUPOM_DIAS, venda.diasGratis) : direto ? venda.diasGratis : 0;
  return (
    <div className="site noite s-passo-pagina">
      <TelaEscura />
      <aside className="s-lado">
        <Link href="/conheca" aria-label="Voltar para o site" className="s-logo"><Logo altura={30} /></Link>
        <h1>{cupom ? `Presente ${deQuemE(cupom.nome)}.` : comConvite ? "Você foi convidado." : "Antes\u00a0de\u00a0gastar, uma\u00a0vírgula."}</h1>
        <p>{cupom?.semCusto ? "Sua conta é presente: você não paga nada. É só criar e começar." : cupom ? "Um mês grátis já está aplicado. É só criar a conta e começar." : dias > 0 ? `${dias} dias grátis para testar com calma.` : "Crie sua conta em um minuto."}</p>
        <ul>
          <li>{pagar ? "Pix ou cartão, sem fidelidade" : "Sem cartão para começar"}</li>
          <li>Sem senha de banco</li>
          <li>{cupom?.semCusto ? "Sem mensalidade, nem depois" : "Cancele quando quiser"}</li>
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
          <>
          {convite && !comConvite && <div className="s-erro s-aviso-convite" role="status">Este convite já foi usado ou venceu. Você ainda pode criar a conta normalmente.</div>}
          <Passos convite={comConvite ? convite : ""} cupom={cupom?.codigo ?? ""} presenteDe={cupom ? deQuemE(cupom.nome) : ""} semCusto={Boolean(cupom?.semCusto)} preco={precoTexto(venda.preco)} anual={precoTexto(precoAnualDe(venda))} diasGratis={dias} direto={direto} pagar={pagar} podeCupom={!direto} google={comGoogle && !navegadorEmbutido((await headers()).get("user-agent"))} nomeGoogle={doGoogle ? doGoogle.nome || "Você" : ""} />
          </>
        )}
      </main>
    </div>
  );
}
