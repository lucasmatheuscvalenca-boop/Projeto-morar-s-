// Suporte: a pessoa escolhe o motivo, escreve, e acompanha a resposta aqui mesmo.
import { redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { situacaoAtual } from "@/lib/acesso";
import { diaLocal, todayISO } from "@/lib/dates";
import { ADMIN, BLOQUEADO, usuarioAtual } from "@/lib/store";
import { dentroDoPrazo, DIAS_PARA_DESISTIR, marcarLido, MOTIVOS, pagamentoDe, pedidosDe } from "@/lib/suporte";
import { SuporteTela, type PedidoTela } from "./Formularios";
import "../quadros.css";

export const metadata = { title: "Suporte · Meu Banqueiro" };
export const dynamic = "force-dynamic";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function Suporte({ searchParams }: { searchParams?: Promise<{ assunto?: string }> }) {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) redirect("/login");
  if (uid === ADMIN) redirect("/gestao");
  const hoje = todayISO();
  const [pedidos, pag, sit] = await Promise.all([pedidosDe(uid), pagamentoDe(uid), situacaoAtual(hoje)]);
  await marcarLido(uid);
  const rotulo = (m: string) => MOTIVOS.find((x) => x.id === m)?.rotulo ?? "Suporte";
  const paraTela = (p: (typeof pedidos)[number]): PedidoTela => ({
    id: p.id,
    motivo: p.motivo,
    rotulo: rotulo(p.motivo),
    fechado: p.estado === "fechado",
    nota: p.estado === "fechado" ? `aberto em ${dia(diaLocal(p.criadoEm))}` : p.estado === "respondido" ? "Respondido" : "Recebido · respondemos em até 1 dia útil",
    msgs: p.msgs.map((m) => ({ de: m.de, texto: m.texto, hora: hora(m.at) })),
  });
  const abertos = pedidos.filter((p) => p.estado !== "fechado").map(paraTela);
  const fechados = pedidos.filter((p) => p.estado === "fechado").map(paraTela);
  const pagamento = pag ? { linha: `${dia(pag.pagoEm)} · ${reais(pag.valor)}`, nota: `Plano ${pag.plano} · ${dentroDoPrazo(pag.pagoEm, hoje) ? `dentro dos ${DIAS_PARA_DESISTIR} dias` : `pago há mais de ${DIAS_PARA_DESISTIR} dias`}` } : null;
  return (
    <main className="wrap qd-tela">
      {sit === "liberado" ? <TopBar titulo="Suporte" voltar="/" /> : <header className="topo"><h1>Suporte</h1><div className="acts"><a className="btn small" href="/acesso">Voltar</a></div></header>}
      <SuporteTela motivos={MOTIVOS} pagamento={pagamento} abertos={abertos} fechados={fechados} passeio={sit === "liberado"} apagar={(await searchParams)?.assunto === "apagar"} />
    </main>
  );
}
