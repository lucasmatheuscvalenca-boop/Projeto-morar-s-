import { readDoc } from "@/lib/store";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Entrar · Meu Banqueiro" };
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ volta?: string }> }) {
  const { volta } = await searchParams;
  // o botão do Face ID só aparece depois de ativar em algum aparelho (Ajustes → Face ID e digital)
  const faceId = await readDoc().then((d) => d.passkeys.length > 0).catch(() => false);
  return (
    <main className="login">
      <div className="card stack">
        <LoginForm volta={volta ?? "/"} faceId={faceId} />
      </div>
    </main>
  );
}
