// Quem tem conta mas ainda não pode usar: esperando a liberação, ou com o período encerrado.
import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { situacao, vendaDe } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual } from "@/lib/store";
import { EsperaLiberacao } from "@/components/EsperaLiberacao";
import { precoTexto } from "@/lib/vitrine";
import "../site.css";

export const metadata = { title: "Seu acesso · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function Acesso() {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) redirect("/login");
  if (uid === ADMIN) redirect("/");
  const admin = await readDocDe(ADMIN);
  const eu = (admin.usuarios ?? []).find((u) => u.id === uid);
  const sit = eu ? situacao(eu, todayISO()) : "liberado";
  if (eu && sit === "liberado" && eu.acesso && !eu.whatsapp) redirect("/bem-vindo");
  if (!eu || sit === "liberado") redirect("/");
  // já pagou e espera a conferência: a página do pagamento mostra isso
  if (eu.acesso?.status === "pagar" && eu.acesso.pagou) redirect("/assinar");
  const venda = vendaDe(admin);
  const nome = eu.nome.split(" ")[0];
  const bot = (admin.whatsapp.displayNumber ?? "").replace(/\D/g, "");
  const falar = bot ? `https://wa.me/${bot}?text=${encodeURIComponent("Oi! Quero continuar com o Meu Banqueiro.")}` : null;
  return (
    <div className="site s-meio">
      <main className="s-cartao">
        <Logo altura={28} />
        {sit === "aguardando" ? (
          <>
            <h1>{nome}, seu pedido chegou.</h1>
            <p>Estamos liberando as contas aos poucos, para cuidar bem de cada pessoa. Avisamos você pelo WhatsApp assim que a sua for liberada.</p>
            <EsperaLiberacao />
            <ol className="s-lista">
              <li className="feito"><span className="n">✓</span><div><b>Conta criada</b><p>Você entra com o seu WhatsApp e a senha que escolheu.</p></div></li>
              <li className="agora"><span className="n">2</span><div><b>Liberação</b><p>Normalmente no mesmo dia.{eu.acesso?.origem === "cupom" ? " O seu mês de presente só começa a contar depois dela." : ""}</p></div></li>
              <li><span className="n">3</span><div><b>Ligar o WhatsApp e começar</b><p>Um toque, e você já anota o primeiro gasto.</p></div></li>
            </ol>
            <a href="/acesso" className="s-btn claro" style={{ marginTop: 24, width: "100%" }}>Já fui liberado? Atualizar</a>
          </>
        ) : (
          <>
            <h1>{nome}, {eu.acesso?.status === "pagar" ? "sua conta está criada." : eu.acesso?.status === "teste" ? "seus dias grátis acabaram." : "seu acesso está parado."}</h1>
            <p>{eu.acesso?.status === "pagar" ? "Falta só escolher o plano para começar a usar. O mensal custa" : "Seus dados continuam guardados. Para voltar a anotar e ver o seu mês, é só continuar com a mensalidade de"} <b>R$ {precoTexto(venda.preco)}</b>. Sem multa e sem fidelidade.</p>
            {venda.asaas?.chave ? (
              <a href="/assinar" className="s-btn cheio" style={{ marginTop: 24, width: "100%" }}>Escolher o plano e continuar</a>
            ) : venda.linkPagamento ? (
              <>
                <a href={venda.linkPagamento} className="s-btn cheio" style={{ marginTop: 24, width: "100%" }} rel="noopener noreferrer">Pagar R$ {precoTexto(venda.preco)} e continuar</a>
                <p style={{ fontSize: 14 }}>Depois de pagar, a liberação pode levar algumas horas.</p>
              </>
            ) : falar ? (
              <a href={falar} className="s-btn cheio" style={{ marginTop: 24, width: "100%" }} rel="noopener noreferrer">Quero continuar</a>
            ) : null}
            <p style={{ fontSize: 14 }}>Não quer continuar? Peça para apagar seus dados{falar ? <> pelo <a href={falar.replace(encodeURIComponent("Oi! Quero continuar com o Meu Banqueiro."), encodeURIComponent("Oi! Quero apagar minha conta do Meu Banqueiro."))} style={{ textDecoration: "underline" }}>WhatsApp</a></> : ""} e apagamos tudo.</p>
          </>
        )}
        <a href="/sair" className="s-sair">Sair</a>
      </main>
    </div>
  );
}
