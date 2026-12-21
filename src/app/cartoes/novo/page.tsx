import { CartaoDoComeco, CartaoForm } from "@/components/CartaoForm";
import { TopBar } from "@/components/TopBar";
import { passosDaChegada, passosDoComeco } from "@/lib/comeco";
import { listaCartoes } from "@/lib/finance";
import { ADMIN, BLOQUEADO, listarUsuarios, readDoc, usuarioAtual } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Cadastrar um cartão (mais um, se já tiver). Vindo do "Seu começo" (?comeco=1), é o passo "Tem cartão de crédito?". */
export default async function NovoCartao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const doc = await readDoc();
  const jaTem = listaCartoes(doc.settings).length;
  if (sp.comeco === "1") {
    const uid = await usuarioAtual();
    const u = uid !== ADMIN && uid !== BLOQUEADO ? (await listarUsuarios(false)).find((x) => x.id === uid) : undefined;
    const passos = u ? passosDaChegada(doc, u) : passosDoComeco(doc);
    const i = passos.findIndex((p) => p.chave === "cartao");
    return (
      <main className="wrap cx-tela">
        <TopBar titulo="Seu começo" voltar="/" />
        <div className="cx-pagina">
          <CartaoDoComeco passo={i >= 0 ? i + 1 : passos.length} total={Math.max(passos.length, 1)} jaTem={jaTem} />
        </div>
      </main>
    );
  }
  return (
    <main className="wrap cx-tela">
      <TopBar titulo="Cartões" voltar="/" />
      <div className="cx-pagina">
        <CartaoForm id="novo" />
      </div>
    </main>
  );
}
