import { redirect } from "next/navigation";
import { CartaoForm } from "@/components/CartaoForm";
import { TopBar } from "@/components/TopBar";
import { oQueSaiComOCartao } from "@/lib/cadastroCartao";
import { visualDoCartao } from "@/lib/cartoesVisual";
import { todayISO } from "@/lib/dates";
import { listaCartoes } from "@/lib/finance";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Mudar um cartão já cadastrado: o banco, o modelo, as datas, o final, o limite. Ou tirar. */
export default async function EditarCartao({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { doc, ds } = await getComputed();
  const cartoes = listaCartoes(ds.settings);
  const c = cartoes.find((x) => x.id === id);
  if (!c) redirect("/");
  const v = visualDoCartao(c, cartoes, ds.bills);
  const sai = oQueSaiComOCartao(doc, c.id, todayISO());
  return (
    <main className="wrap cx-tela">
      <TopBar titulo={c.nome} voltar={`/cartoes/${c.id}`} />
      <div className="cx-pagina">
        <CartaoForm
          id={c.id}
          editando
          saida={{ compras: sai?.compras.length ?? 0, aPagar: sai?.aPagar ?? 0 }}
          inicial={{
            nome: c.nome,
            banco: v.banco.chave,
            modelo: v.modelo.nome,
            bandeira: v.rede,
            final: v.final ?? undefined,
            fechamento: c.fechamento,
            vencimento: c.vencimento,
            limite: c.limite ?? null,
          }}
        />
      </div>
    </main>
  );
}
