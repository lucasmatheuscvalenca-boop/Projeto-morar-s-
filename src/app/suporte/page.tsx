// Suporte: a pessoa escolhe o motivo, escreve, e acompanha a resposta aqui mesmo.
import { redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { situacaoAtual } from "@/lib/acesso";
import { todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, usuarioAtual } from "@/lib/store";
import { dentroDoPrazo, DIAS_PARA_DESISTIR, marcarLido, MOTIVOS, pagamentoDe, pedidosDe } from "@/lib/suporte";
import { Escrever, NovoPedido } from "./Formularios";

export const metadata = { title: "Suporte · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function Suporte() {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) redirect("/login");
  if (uid === ADMIN) redirect("/gestao");
  const hoje = todayISO();
  const [pedidos, pag, sit] = await Promise.all([pedidosDe(uid), pagamentoDe(uid), situacaoAtual(hoje)]);
  await marcarLido(uid);
  const abertos = pedidos.filter((p) => p.estado !== "fechado");
  const fechados = pedidos.filter((p) => p.estado === "fechado");
  const rotulo = (m: string) => MOTIVOS.find((x) => x.id === m)?.rotulo ?? "Suporte";
  const pagamento = pag ? { linha: `${dia(pag.pagoEm)} · ${reais(pag.valor)}`, nota: `Plano ${pag.plano} · ${dentroDoPrazo(pag.pagoEm, hoje) ? `dentro dos ${DIAS_PARA_DESISTIR} dias` : `pago há mais de ${DIAS_PARA_DESISTIR} dias`}` } : null;
  return (
    <main className="wrap g-tela">
      {sit === "liberado" ? <TopBar titulo="Suporte" voltar="/" /> : <header className="topo"><h1>Suporte</h1><div className="acts"><a className="btn small" href="/acesso">Voltar</a></div></header>}
      {abertos.map((p) => (
        <section key={p.id} className="g-pedido" aria-label={rotulo(p.motivo)}>
          <div className="g-cab"><b>{rotulo(p.motivo)}</b><span>{p.estado === "respondido" ? "Respondido" : "Recebido · respondemos em até 1 dia útil"}</span></div>
          <div className="g-conversa">
            {p.msgs.map((m, i) => (
              <div key={i} className={`g-msg ${m.de === "pessoa" ? "eu" : m.de === "sistema" ? "sis" : "ela"}`}>
                {m.texto}
                <time>{hora(m.at)}</time>
              </div>
            ))}
          </div>
          <Escrever id={p.id} />
        </section>
      ))}
      <section className="g-bloco">
        <h2>{abertos.length ? "Outro assunto?" : "Como posso ajudar?"}</h2>
        <NovoPedido motivos={MOTIVOS} pagamento={pagamento} />
      </section>
      {fechados.length > 0 && (
        <details className="g-antigos">
          <summary>Pedidos encerrados · {fechados.length}</summary>
          {fechados.map((p) => (
            <div key={p.id} className="g-conversa">
              <small>{rotulo(p.motivo)} · {dia(p.criadoEm.slice(0, 10))}</small>
              {p.msgs.map((m, i) => <div key={i} className={`g-msg ${m.de === "pessoa" ? "eu" : m.de === "sistema" ? "sis" : "ela"}`}>{m.texto}</div>)}
            </div>
          ))}
        </details>
      )}
    </main>
  );
}
