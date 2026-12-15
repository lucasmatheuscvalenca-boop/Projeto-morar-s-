// Um pedido de suporte, como chega para quem cuida do app: o motivo, o pagamento e a conversa.
import { notFound, redirect } from "next/navigation";
import { fecharPedidoAction } from "@/app/suporte-actions";
import { TopBar } from "@/components/TopBar";
import { todayISO } from "@/lib/dates";
import { ADMIN, readDocDe, usuarioAtual } from "@/lib/store";
import { dentroDoPrazo, DIAS_PARA_DESISTIR, ROTULO_MOTIVO } from "@/lib/suporte";
import { Devolver, Responder } from "./Acoes";

export const metadata = { title: "Suporte · Gestão" };
export const dynamic = "force-dynamic";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function PedidoNaGestao({ params }: { params: Promise<{ id: string }> }) {
  if ((await usuarioAtual()) !== ADMIN) redirect("/");
  const { id } = await params;
  const doc = await readDocDe(ADMIN);
  const p = (doc.suporte ?? []).find((x) => x.id === id);
  if (!p) notFound();
  const hoje = todayISO();
  const noPrazo = p.pagamento ? dentroDoPrazo(p.pagamento.pagoEm, hoje) : false;
  const outros = p.pagamento ? (doc.venda?.cobrancas ?? []).filter((c) => c.uid === p.uid && c.pagoEm === p.pagamento!.pagoEm && !c.devolvidoEm).length : 0;
  return (
    <main className="wrap g-tela">
      <TopBar titulo={p.nome} voltar="/gestao" />
      <div className={`g-motivo ${p.motivo === "duvida" || p.motivo === "outro" ? "" : "ruim"}`}>{ROTULO_MOTIVO[p.motivo]}{p.pagamento && p.motivo !== "duvida" ? ` · ${noPrazo ? `dentro dos ${DIAS_PARA_DESISTIR} dias` : `fora dos ${DIAS_PARA_DESISTIR} dias`}` : ""}{p.estado === "fechado" ? " · encerrado" : ""}</div>
      {p.pagamento ? (
        <div className="g-pag">
          <b>{dia(p.pagamento.pagoEm)} · {reais(p.pagamento.valor)}</b>
          <span>Plano {p.pagamento.plano}{outros > 1 ? ` · ${outros} pagamentos no mesmo dia` : ""}{p.devolvido ? ` · devolvido em ${dia(p.devolvido.em)}` : ""}</span>
        </div>
      ) : (
        <div className="g-pag"><span>Sem pagamento pelo site no nome dessa pessoa.</span></div>
      )}
      <div className="g-conversa">
        {p.msgs.map((m, i) => (
          <div key={i} className={`g-msg ${m.de === "pessoa" ? "ela" : m.de === "sistema" ? "sis" : "eu"}`}>
            {m.texto}
            <time>{hora(m.at)}</time>
          </div>
        ))}
      </div>
      {p.motivo !== "contestacao" && <Responder id={p.id} />}
      <div className="g-botoes">
        {p.pagamento && !p.devolvido && <Devolver id={p.id} valor={reais(p.pagamento.valor)} />}
        {p.estado !== "fechado" && <form action={fecharPedidoAction}><input type="hidden" name="id" value={p.id} /><button className="btn">Encerrar o pedido</button></form>}
      </div>
    </main>
  );
}
