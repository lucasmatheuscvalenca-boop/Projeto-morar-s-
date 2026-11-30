import Link from "next/link";
import { guardarNoPlanoAction } from "@/app/actions";
import { Anel } from "@/components/Anel";
import { Folha } from "@/components/Folha";
import { IconChevL } from "@/components/icons";
import { PlanoForm } from "@/components/PlanoForm";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { monthDiff, monthKeyOf, monthShort, todayISO } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { garantirPlanoMorar } from "@/lib/planos";
import { computePlano } from "@/lib/plano";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Planos: juntar dinheiro para o que quiser, com quanto guardar por mês. */
export default async function Planos() {
  await garantirPlanoMorar();
  const { doc, ds, c } = await getComputed();
  const p = computePlano(ds, c, doc.metas);
  const mesAtual = monthKeyOf(todayISO());
  const totalMes = p.metas.filter((m) => m.pct < 1).reduce((a, m) => a + m.porMes, 0);

  return (
    <main className="wrap">
      <TopBar><Link href="/plano" className="mes-nav"><IconChevL /><span>Plano</span></Link></TopBar>
      <header className="a-head">
        <div>
          <div className="eyb">Juntar dinheiro</div>
          <h1>Planos</h1>
          <div className="sub">Diga quanto quer ter e em quantos meses. O app calcula quanto guardar por mês, e você vai guardando.</div>
        </div>
      </header>

      {p.metas.length > 0 && (
        <section className="painel">
          <div className="kpis num duas">
            <div><span className="l">Guardar por mês</span><span className="v"><Valor texto={money(totalMes, { dash: true })} /></span></div>
            <div><span className="l">Já guardado</span><span className="v"><Valor texto={money(p.metas.reduce((a, m) => a + m.atual, 0))} /></span></div>
          </div>
        </section>
      )}

      <section className="a-sec">
        <div className="a-h">{p.metas.length ? "Seus planos" : "Nenhum plano ainda"} <span>toque para guardar ou editar</span></div>
        <div className="a-tbl num">
          {p.metas.map((m) => {
            const restam = Math.max(1, monthDiff(mesAtual, m.prazo));
            return (
              <Folha
                key={m.id}
                titulo={m.nome}
                className="a-tr meta-tr"
                gatilho={
                  <>
                    <Anel pct={m.pct} size={44} grossura={5} />
                    <span className="nome">
                      <b>{m.nome}</b>
                      <span className="sub"><Valor texto={money(m.atual)} /> de <Valor texto={money(m.alvo)} /> · até {monthShort(m.prazo).toLowerCase()}</span>
                    </span>
                    <span className="r">
                      {m.pct >= 1 ? <span className="chip good">Pronto</span> : m.atrasada ? <span className="chip bad">Prazo passou</span> : <><Valor texto={money(m.porMes)} /><span className="sub">por mês</span></>}
                    </span>
                  </>
                }
              >
                <div className="folha-info num">
                  <div><span className="muted">Já guardado</span><Valor texto={money(m.atual)} /></div>
                  <div><span className="muted">Falta</span><Valor texto={money(Math.max(0, m.alvo - m.atual))} /></div>
                  <div><span className="muted">Por mês</span><b><Valor texto={money(m.porMes)} /></b></div>
                  <div><span className="muted">Até</span><span>{monthShort(m.prazo).toLowerCase()} · {restam} {restam === 1 ? "mês" : "meses"}</span></div>
                </div>
                <form action={guardarNoPlanoAction} className="edit">
                  <input type="hidden" name="id" value={m.id} />
                  <div className="fields">
                    <label className="field full"><span>Quanto guardou agora</span><input className="input" name="valor" inputMode="decimal" placeholder={m.porMes > 0 ? String(m.porMes).replace(".", ",") : "0,00"} required /></label>
                    <label className="check full"><input type="checkbox" name="contar" defaultChecked /> Contar no guardado do mês ({pct(ds.settings.metaGuardar)})</label>
                  </div>
                  <button className="btn primary">Guardar no plano</button>
                </form>
                <details className="editar">
                  <summary className="linkbtn">Editar ou apagar o plano</summary>
                  <PlanoForm plano={{ id: m.id, nome: m.nome, alvo: m.alvo, atual: m.atual, meses: restam }} mesAtual={mesAtual} />
                </details>
              </Folha>
            );
          })}
          <Folha titulo="Novo plano" className="a-tr a-add" gatilho={<span className="nome">+ Novo plano{p.metas.length === 0 ? <span className="sub">Ex.: Morar só, R$ 20.000 em 6 meses. O app diz quanto guardar por mês.</span> : null}</span>}>
            <PlanoForm mesAtual={mesAtual} />
          </Folha>
        </div>
      </section>
      <div className="a-note">Pela conversa também dá: mande “guardei 500 no morar só”. O que vai para os planos conta no guardado do mês, a não ser que você desmarque.</div>
    </main>
  );
}
