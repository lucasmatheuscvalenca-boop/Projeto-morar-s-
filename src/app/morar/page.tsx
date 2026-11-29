import Link from "next/link";
import { deleteMorarItemAction, exemploMorarAction, saveMorarFolgaAction, saveMorarItemAction } from "@/app/actions";
import { Anel } from "@/components/Anel";
import { Folha } from "@/components/Folha";
import { fmtInput } from "@/components/forms";
import { IconChevL } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { M } from "@/components/ui";
import { Valor } from "@/components/Valor";
import { monthShort } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { computeMorar } from "@/lib/morar";
import { computePlano } from "@/lib/plano";
import { getComputed } from "@/lib/repo";
import type { MorarItem } from "@/lib/store";

export const dynamic = "force-dynamic";

function ItemForm({ it, tipo }: { it?: MorarItem; tipo: "mensal" | "unico" }) {
  return (
    <form action={saveMorarItemAction} className="edit">
      {it && <input type="hidden" name="id" value={it.id} />}
      <div className="fields">
        <label className="field full"><span>O que é</span><input className="input" name="nome" defaultValue={it?.nome} placeholder={tipo === "mensal" ? "Aluguel, condomínio, internet…" : "Caução, mudança, geladeira…"} required /></label>
        <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" defaultValue={fmtInput(it?.valor)} placeholder="0,00" required /></label>
        <label className="field"><span>Quando</span>
          <select className="input" name="tipo" defaultValue={it?.tipo ?? tipo}>
            <option value="mensal">Todo mês</option>
            <option value="unico">Uma vez só</option>
          </select>
        </label>
      </div>
      <div className="btns">
        <button className="btn primary">{it ? "Salvar" : "Adicionar"}</button>
        {it && <button className="btn danger" formAction={deleteMorarItemAction}>Excluir</button>}
      </div>
    </form>
  );
}

function Lista({ titulo, tipo, itens, total }: { titulo: string; tipo: "mensal" | "unico"; itens: MorarItem[]; total: number }) {
  return (
    <section className="a-sec">
      <div className="a-h">{titulo} <span><Valor texto={money(total)} /></span></div>
      <div className="a-tbl num">
        {itens.map((it) => (
          <Folha key={it.id} titulo={it.nome} className="a-tr ci" gatilho={<><span className="nome">{it.nome}</span><span className="r"><Valor texto={money(it.valor)} /></span></>}>
            <ItemForm it={it} tipo={tipo} />
          </Folha>
        ))}
        <Folha titulo={tipo === "mensal" ? "Novo custo por mês" : "Novo custo de uma vez"} className="a-tr a-add" gatilho={<span className="nome">+ Adicionar</span>}>
          <ItemForm tipo={tipo} />
        </Folha>
      </div>
    </section>
  );
}

/** Plano Morar Só: quanto custa morar sozinho, quanto guardar e quando fica pronto. */
export default async function Morar() {
  const { doc, ds, c } = await getComputed();
  const p = computePlano(ds, c, doc.metas);
  const v = computeMorar(doc.morar, c, p);
  const mensais = doc.morar.itens.filter((i) => i.tipo === "mensal");
  const unicos = doc.morar.itens.filter((i) => i.tipo === "unico");
  const mes = (k: string) => monthShort(k).toLowerCase();

  return (
    <main className="wrap">
      <TopBar><Link href="/plano" className="mes-nav"><IconChevL /><span>Plano</span></Link></TopBar>
      <header className="a-head">
        <div>
          <div className="eyb">Plano · Morar só</div>
          <h1>{v.vazio ? "Morar só" : v.jaDa ? "Já dá para mudar" : v.prontoEm ? <>Pronto em <span>{mes(v.prontoEm)}</span></> : "Morar só"}</h1>
          <div className="sub">
            {v.vazio
              ? "Liste o que vai custar morar sozinho. O app diz quanto guardar e quando fica pronto."
              : v.jaDa
                ? "O que você já guardou cobre a mudança e a folga. Confira a sobra por mês antes de assinar o contrato."
                : v.prontoEm
                  ? `Faltam ${money(v.falta)}, guardando ${money(v.ritmo)} por mês, que é a sua média.`
                  : "Comece a guardar para o app calcular a data."}
          </div>
        </div>
      </header>

      {v.vazio ? (
        <div className="card stack">
          <p style={{ margin: 0 }}>Coloque o aluguel, o condomínio, as contas da casa e o mercado, e também o que se paga uma vez só: caução, mudança e móveis.</p>
          <form action={exemploMorarAction}><button className="btn primary block">Começar com valores de exemplo</button></form>
          <div className="a-note">Os valores de exemplo são só um ponto de partida: toque em cada um para trocar pelo seu.</div>
        </div>
      ) : (
        <>
          <section className="painel">
            <div className="morar-topo">
              <Anel pct={v.pct} size={96} grossura={10}><b className="num">{pct(v.pct)}</b></Anel>
              <div>
                <div className="l">Reserva para mudar</div>
                <div className="num morar-v"><Valor texto={money(v.guardado)} /> <span className="muted">de <Valor texto={money(v.alvo)} /></span></div>
                <div className="s">Custos de uma vez + {doc.morar.mesesFolga} {doc.morar.mesesFolga === 1 ? "mês" : "meses"} do custo novo de folga.</div>
              </div>
            </div>
            <div className="kpis num">
              <div><span className="l">Custo por mês</span><span className="v"><Valor texto={money(v.custoMensal)} /></span></div>
              <div><span className="l">Custo de uma vez</span><span className="v"><Valor texto={money(v.custoUnico)} /></span></div>
              <div><span className="l">Sobra depois · média</span><span className={`v ${v.sobraMedia != null && v.sobraMedia < 0 ? "neg" : "pos"}`}>{v.sobraMedia == null ? "—" : <Valor texto={money(v.sobraMedia)} />}</span></div>
              <div><span className="l">Sobra depois · só fixo</span><span className={`v ${v.sobraFixo != null && v.sobraFixo < 0 ? "neg" : "pos"}`}>{v.sobraFixo == null ? "—" : <Valor texto={money(v.sobraFixo)} />}</span></div>
            </div>
          </section>

          <div className="mes-cols">
            <Lista titulo="Custo por mês" tipo="mensal" itens={mensais} total={v.custoMensal} />
            <Lista titulo="Para mudar (uma vez)" tipo="unico" itens={unicos} total={v.custoUnico} />
          </div>

          <section className="a-sec">
            <div className="a-h">Folga</div>
            <form action={saveMorarFolgaAction} className="card row" style={{ flexWrap: "wrap" }}>
              <label className="field grow">
                <span>Quantos meses do custo novo ter guardado antes de mudar</span>
                <select className="input" name="meses" defaultValue={doc.morar.mesesFolga}>
                  {[0, 1, 2, 3, 4, 6, 9, 12].map((n) => <option key={n} value={n}>{n === 0 ? "Nenhum" : `${n} ${n === 1 ? "mês" : "meses"}`}</option>)}
                </select>
              </label>
              <button className="btn primary" style={{ alignSelf: "end" }}>Salvar</button>
            </form>
          </section>
          <p className="a-note" style={{ marginTop: 12 }}>
            A reserva usa tudo o que você já guardou (<M v={v.guardado} />). A sobra depois de mudar é a média dos próximos 6 meses do Plano, já descontando as contas de hoje, os {pct(ds.settings.metaGuardar)} guardados e o custo novo. Se alguma conta de hoje deixar de existir quando você mudar, apague ela em Contas fixas.
          </p>
        </>
      )}
    </main>
  );
}
