import { ADMIN, readDocDe } from "@/lib/store";
import { LoginForm } from "./LoginForm";
import { headers } from "next/headers";
import { googleLigado, navegadorEmbutido } from "@/lib/google";
import { Carteira } from "@/components/Carteira";
import { Logo } from "@/components/Marca";

export const metadata = { title: "Entrar · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ volta?: string; google?: string }> }) {
  const { volta, google } = await searchParams;
  // o botão do Face ID só aparece depois de ativar em algum aparelho (Ajustes → Face ID e digital)
  const faceId = await readDocDe(ADMIN)
    .then((d) => d.passkeys.length > 0 || (d.usuarios ?? []).some((u) => u.ativo && u.temPasskey))
    .catch(() => false);
  const temPessoas = await readDocDe(ADMIN).then((d) => (d.usuarios ?? []).some((u) => u.ativo)).catch(() => false);
  return (
    <main className="login">
      {/* celular: a marca numa faixa no topo, e o formulário logo abaixo */}
      <div className="login-faixa cel-so">
        <Logo altura={36} />
        <p>Antes&nbsp;de&nbsp;gastar, uma&nbsp;vírgula.</p>
        <Carteira className="login-carteira" />
      </div>
      <div className="card stack">
        <LoginForm volta={volta ?? "/"} faceId={faceId} pessoas={temPessoas} google={googleLigado() && temPessoas && !navegadorEmbutido((await headers()).get("user-agent"))} googleFalhou={google === "falhou"} />
      </div>
    </main>
  );
}
