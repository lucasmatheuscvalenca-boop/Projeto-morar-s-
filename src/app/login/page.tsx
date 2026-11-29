import { ADMIN, readDocDe } from "@/lib/store";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Entrar · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ volta?: string }> }) {
  const { volta } = await searchParams;
  // o botão do Face ID só aparece depois de ativar em algum aparelho (Ajustes → Face ID e digital)
  const faceId = await readDocDe(ADMIN)
    .then((d) => d.passkeys.length > 0 || (d.usuarios ?? []).some((u) => u.ativo && u.temPasskey))
    .catch(() => false);
  const temPessoas = await readDocDe(ADMIN).then((d) => (d.usuarios ?? []).some((u) => u.ativo)).catch(() => false);
  return (
    <main className="login">
      <div className="card stack">
        <LoginForm volta={volta ?? "/"} faceId={faceId} pessoas={temPessoas} />
      </div>
    </main>
  );
}
