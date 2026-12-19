// Primeiros passos de quem acabou de ser liberado: pôr o app na tela do aparelho (o primeiro), ligar o WhatsApp e contar o mês.
import { redirect } from "next/navigation";
import { Logo } from "@/components/Marca";
import { codigoDoZap, diasRestantes, situacao } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, readDocDe, usuarioAtual } from "@/lib/store";
import { InstalarApp } from "@/components/InstalarApp";
import { LigarTudoPasso } from "@/components/LigarTudo";
import { pushConfigured } from "@/lib/push";
import { TrocarNumero } from "./TrocarNumero";
import { ComoRecebe } from "./ComoRecebe";
import "../site.css";

export const metadata = { title: "Bem-vindo · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const bonito = (n: string) => {
  const d = n.replace(/^55/, "");
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
};

export default async function BemVindo() {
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
  const link = codigo ? `https://wa.me/${bot}?text=${encodeURIComponent(`Oi! Meu código é ${codigo}`)}` : null;
  const dias = diasRestantes(eu, hoje);
  return (
    <div className="site s-meio">
      <main className="s-cartao">
        <Logo altura={28} />
        <h1>{eu.nome.split(" ")[0]}, seu acesso está liberado.</h1>
        <p>{eu.acesso?.status === "teste" && dias != null ? `Você tem ${dias} dias grátis. ` : ""}Faltam três passos rápidos.</p>
        <ol className="s-lista">
          <li className="agora">
            <span className="n">1</span>
            <div><b>Coloque o app na tela do seu aparelho</b><p>Assim ele abre com um toque, como um aplicativo, e os avisos chegam.</p><InstalarApp /><LigarTudoPasso publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} linkAtalho={admin.atalhoComprovante?.link ?? null} /></div>
          </li>
          <li className={ligado ? "feito" : undefined}>
            <span className="n">{ligado ? "✓" : "2"}</span>
            <div>
              <b>{ligado ? "WhatsApp ligado" : "Ligue o seu WhatsApp"}</b>
              {ligado ? (
                <p>Tudo que você mandar pelo seu número vai para os seus dados.</p>
              ) : link ? (
                <>
                  <p>Toque no botão e envie a mensagem que já vem pronta, pelo número <b>{eu.zapPedido ? bonito(eu.zapPedido) : "do cadastro"}</b>.</p>
                  <span className="s-codigo s-num" aria-label={`Seu código: ${codigo}`}>{codigo}</span>
                  <a href={link} className="s-btn cheio" rel="noopener noreferrer">Abrir o WhatsApp</a>
                  <p style={{ fontSize: 14 }}>O código vale por 30 minutos. Depois de enviar, <a href="/bem-vindo" style={{ textDecoration: "underline" }}>atualize esta página</a>.</p>
                  <TrocarNumero />
                </>
              ) : (
                <p>O WhatsApp do Meu Banqueiro ainda está sendo preparado. Enquanto isso, você já pode usar o app.</p>
              )}
            </div>
          </li>
          <li>
            <span className="n">3</span>
            <div><b>Comece pelos extratos (recomendado)</b><p>Mande os extratos dos últimos 3 meses do seu banco, pelo WhatsApp ou pelo app. Com eles o banqueiro acha sozinho o que entra e o que sai todo mês, e você não precisa cadastrar conta por conta.</p><p>Não é obrigatório: se preferir, comece só anotando os gastos do dia e cadastre o resto aos poucos.</p>{/* <a> comum: o app abre por inteiro, com o menu e a barra de baixo */}<a href="/" className={ligado ? "s-btn cheio" : "s-btn claro"}>Abrir o app</a></div>
          </li>
        </ol>
      </main>
    </div>
  );
}
