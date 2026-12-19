// A retrospectiva do ano: o toque na notificação de janeiro ("Seu 2026 no Meu Banqueiro") abre aqui, dentro do app,
// com o cartão, um jeito de salvar a imagem e a volta ao Início (antes abria só a imagem solta, sem como voltar no app da tela).
import { redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { todayISO } from "@/lib/dates";
import { retroDeHoje } from "@/lib/retro";
import { BLOQUEADO, usuarioAtual } from "@/lib/store";
import "../quadros.css";

export const metadata = { title: "Seu ano · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function Retro() {
  if ((await usuarioAtual()) === BLOQUEADO) redirect("/login");
  const hoje = todayISO();
  const [ano, mes] = hoje.split("-").map(Number);
  // em janeiro, o ano que acabou; no resto do ano, o ano até agora (a mesma conta da imagem)
  const alvo = mes === 1 ? ano - 1 : ano;
  const r = await retroDeHoje(alvo, hoje).catch(() => null);
  return (
    <main className="wrap qd-tela">
      <TopBar titulo={`Seu ${alvo}`} voltar="/" />
      {r ? (
        <section className="qd-cartao" style={{ display: "grid", gap: 14, padding: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/api/cartao-retro" alt={`O seu ${alvo} no Meu Banqueiro`} style={{ width: "100%", height: "auto", borderRadius: 14, display: "block" }} />
          <a className="btn" href="/api/cartao-retro" download={`meu-${alvo}-no-meu-banqueiro.png`} style={{ justifySelf: "center" }}>Salvar a imagem</a>
        </section>
      ) : (
        <section className="qd-cartao" style={{ padding: 18 }}>
          <p style={{ margin: 0 }}>Ainda não tem meses anotados para montar o seu {alvo}.</p>
        </section>
      )}
      <p style={{ textAlign: "center", marginTop: 18 }}><a href="/" className="btn">Voltar ao Início</a></p>
    </main>
  );
}
