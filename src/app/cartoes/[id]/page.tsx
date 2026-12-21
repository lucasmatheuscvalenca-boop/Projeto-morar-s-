import Link from "next/link";
import { redirect } from "next/navigation";
import { toggleFaturaAction } from "@/app/actions";
import { CartaoFace } from "@/components/CartaoFace";
import { MarcaIcon } from "@/components/CatIcon";
import { Folha } from "@/components/Folha";
import { BillEdit } from "@/components/forms";
import { IconWhats } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { catsDe } from "@/lib/categorias";
import { aPagarDaFatura, contaDoLimite, datasDaFatura, resumoDoCartao, type EstadoFatura } from "@/lib/cartaoResumo";
import { visualDoCartao } from "@/lib/cartoesVisual";
import { addDays, addMonths, isMonthKey, monthName, todayISO } from "@/lib/dates";
import { listaCartoes, type BillView } from "@/lib/finance";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const Mes = (k: string) => {
  const n = monthName(k).toLowerCase();
  return n.charAt(0).toUpperCase() + n.slice(1);
};
const NOME_ESTADO: Record<EstadoFatura, string> = { paga: "paga", fechada: "fechada", aberta: "aberta", "próxima": "próxima" };
const CHEV = <svg className="cx-chev" viewBox="0 0 8 13" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5" /></svg>;

/** Um cartão: ele em cima, a fatura (a de agora e a seguinte), o limite e as compras, por dia. */
export default async function CartaoTela({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { doc, ds } = await getComputed();
  const cartoes = listaCartoes(ds.settings);
  const cart = cartoes.find((c) => c.id === id);
  if (!cart) redirect("/");
  const hoje = todayISO();
  const r = resumoDoCartao(cart, cartoes, ds.bills, doc, hoje);
  const v = visualDoCartao(cart, cartoes, ds.bills);
  const cats = catsDe(doc);

  // as abas: a fatura em destaque e a seguinte (ou a pedida e a seguinte dela)
  const pedida = isMonthKey(um(sp.f)) ? um(sp.f) : null;
  const inicio = pedida && pedida !== r.chaveF && pedida !== addMonths(r.chaveF, 1) ? pedida : r.chaveF;
  const abas = [inicio, addMonths(inicio, 1)];
  const aba = pedida && abas.includes(pedida) ? pedida : inicio;
  const anteriores = [...r.fats.keys()].some((k) => k < inicio && (r.fats.get(k)?.length ?? 0) > 0);

  const itens = [...(r.fats.get(aba) ?? [])].sort((a, b) => b.data.localeCompare(a.data) || b.billId - a.billId);
  const total = r.soma(aba);
  const paga = r.paga(aba);
  const jaPago = paga ? 0 : Math.min(total, r.parcial(aba));
  const aPagar = paga ? 0 : aPagarDaFatura(total, jaPago);
  const estado = r.estado(aba);
  const { vence, fecha } = datasDaFatura(cart, aba);
  const venceTxt = vence < hoje ? `venceu ${ddmm(vence)}` : vence === hoje ? "vence hoje" : vence === addDays(hoje, 1) ? "vence amanhã" : `vence ${ddmm(vence)}`;
  const rotulo =
    estado === "paga" ? `Paga · ${venceTxt}`
    : estado === "fechada" ? `Fatura fechada · ${venceTxt}`
    : estado === "aberta" ? `A pagar · fecha ${ddmm(fecha)} · ${venceTxt}`
    : `Vai fechar em ${ddmm(fecha)}`;
  const lim = cart.limite ? contaDoLimite(r.limiteUsado, cart.limite) : null;

  // as compras por dia
  const ontem = addDays(hoje, -1);
  const nomeDia = (d: string) => (d === hoje ? "Hoje" : d === ontem ? "Ontem" : `${Number(d.slice(8, 10))} de ${monthName(d.slice(0, 7)).toLowerCase()}${d.slice(0, 4) !== hoje.slice(0, 4) ? ` de ${d.slice(0, 4)}` : ""}`);
  const dias = [...new Set(itens.map((i) => i.data))];
  const bill = (billId: number, cat: string): BillView | null => {
    const b = ds.bills.find((x) => x.id === billId);
    return b ? { ...b, cat, status: "Paga" } : null;
  };
  const anterior = datasDaFatura(cart, addMonths(aba, -1)).fecha;

  return (
    <main className="wrap cx-tela">
      <TopBar titulo={cart.nome} voltar="/" />
      <div className="cx-pagina">
        <CartaoFace c={{ id: cart.id, nome: cart.nome, banco: v.banco.chave === "outro" ? cart.banco : v.banco.chave, modelo: v.modelo.nome, bandeira: v.rede, ...(v.final ? { final: v.final } : {}) }} />
        <nav className="cx-abas" aria-label="Faturas">
          {abas.map((k) => (
            <Link key={k} href={k === r.chaveF ? `/cartoes/${cart.id}` : `/cartoes/${cart.id}?f=${k}`} replace scroll={false} aria-current={k === aba ? "page" : undefined}>
              {Mes(k)} · {NOME_ESTADO[r.estado(k)]}
            </Link>
          ))}
        </nav>
        <section className="cx-fat" aria-label={`Fatura de ${monthName(aba).toLowerCase()}`}>
          <div className="k">{rotulo}</div>
          <div className="g num"><Valor texto={money(paga ? total : aPagar)} /></div>
          {jaPago > 0.004 && (
            <div className="cx-linhas num">
              <div><span>Compras</span><span><Valor texto={money(total)} /></span></div>
              <div><span>Já pago</span><span>−<Valor texto={money(jaPago)} /></span></div>
            </div>
          )}
          {lim && cart.limite ? (
            <div className={`cx-lim${lim.passou > 0 ? " passou" : lim.fracao >= 0.8 ? " perto" : ""}`}>
              <div className="t"><span>Limite livre</span><b className="num"><Valor texto={money(lim.livre)} /></b></div>
              <div className="bar"><i style={{ width: `${(lim.fracao * 100).toFixed(1)}%` }} /></div>
              <div className="s">{lim.passou > 0 ? <>passou <Valor texto={money(lim.passou)} /> do limite de <Valor texto={money(cart.limite)} /></> : <>usado <Valor texto={money(r.limiteUsado)} /> de <Valor texto={money(cart.limite)} /></>}</div>
            </div>
          ) : null}
          {total > 0.004 && estado !== "próxima" && (
            <form action={toggleFaturaAction} className="cx-pagar">
              <input type="hidden" name="month" value={aba} />
              <input type="hidden" name="cartao" value={cart.id} />
              <input type="hidden" name="pago" value={paga ? "0" : "1"} />
              <button className={`cx-botao${paga ? " fino" : ""}`}>{paga ? "Desmarcar como paga" : "Paguei esta fatura"}</button>
            </form>
          )}
        </section>
        <div className="cx-rot">Compras{itens.length ? ` · ${itens.length}` : ""}</div>
        <div className="cx-grupo">
          {itens.length ? (
            dias.map((d) => (
              <div key={d} className="cx-dia-g">
                <div className="cx-dia">{nomeDia(d)}</div>
                {itens.filter((i) => i.data === d).map((i) => {
                  const b = bill(i.billId, i.cat);
                  const linha = (
                    <>
                      <MarcaIcon nome={i.conta} cat={i.cat} size={40} />
                      <span className="cx-n"><b>{i.conta} {b?.origem === "whatsapp" && <IconWhats />}</b><small>{i.cat}{i.parcela ? ` · parcela ${i.parcela}` : ""}</small></span>
                      <span className="cx-v num"><Valor texto={money(i.valor)} />{CHEV}</span>
                    </>
                  );
                  return b ? (
                    <Folha key={`${i.billId}-${i.parcela ?? ""}`} titulo={i.conta} className="cx-lin" gatilho={linha}>
                      <BillEdit b={b} cartoes={cartoes} cats={cats} bills={ds.bills} informadas={ds.faturasInformadas} />
                    </Folha>
                  ) : (
                    <div key={`${i.billId}-${i.parcela ?? ""}`} className="cx-lin">{linha}</div>
                  );
                })}
              </div>
            ))
          ) : (
            <div className="cx-vazio">{estado === "próxima" || estado === "aberta" ? `Nenhuma compra ainda. As compras depois de ${ddmm(anterior)} entram aqui.` : "Nenhuma compra nesta fatura."}</div>
          )}
        </div>
        {anteriores && <Link className="cx-botao fino" href={`/cartoes/${cart.id}?f=${addMonths(inicio, -1)}`} replace>Ver a fatura de {monthName(addMonths(inicio, -1)).toLowerCase()}</Link>}
        <Link className="cx-botao claro cx-mais" href={`/cartoes/${cart.id}/editar`}>Editar o cartão</Link>
        <p className="cx-ajuda cx-centro">Fecha dia {cart.fechamento} e vence dia {cart.vencimento}{cart.limite ? <> · limite de <Valor texto={money(cart.limite)} /></> : null}</p>
      </div>
    </main>
  );
}

