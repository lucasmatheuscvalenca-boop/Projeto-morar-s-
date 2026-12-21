// Um endereço que não existe (um link antigo, uma letra trocada): o caminho de volta, em português.
import Link from "next/link";

export const metadata = { title: "Página não encontrada · Meu Banqueiro" };

export default function NaoAchei() {
  return (
    <main className="wrap nao-achei">
      <h1>Esta página não existe</h1>
      <p className="muted">O endereço pode ter mudado. Os seus dados estão no lugar de sempre.</p>
      <Link href="/" className="btn primary">Voltar ao Início</Link>
    </main>
  );
}
