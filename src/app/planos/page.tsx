import { guardarNoPlanoAction } from "@/app/actions";
import { Anel } from "@/components/Anel";
import { Folha } from "@/components/Folha";
import { PlanoForm } from "@/components/PlanoForm";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { Grande } from "@/components/Grande";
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
    <main className="wrap sub-largo">
      <div className="faixa">
      <TopBar titulo="Planos" voltar="/plano" />

      {p.metas.length > 0 && (
        <section className="destaque" aria-label="Guardar por mês">
          <div className="d-rot">Guardar por mês</div>
          <div className="d-num num"><Grande v={totalMes} /></div>
          <div className="d-sub">já guardado <Valor texto={money(p.metas.reduce((a, m) => a + m.atual, 0))} /></div>
        </section>
      )}
      </div>

      <section className="a-sec planos-lista">
        <div className="a-h">{p.metas.length ? "Seus planos" : "Nenhum plano ainda"}</div>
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
                    <span className="pc-so">
                    <Anel pct={m.pct} size={44} grossura={5} />
                    <span className="nome">
                      <b>{m.nome}</b>
                      <span className="sub"><Valor texto={money(m.atual)} /> de <Valor texto={money(m.alvo)} /> · até {monthShort(m.prazo).toLowerCase()}</span>
                    </span>
                    <span className="r">
                      {m.pct >= 1 ? <span className="chip good">Pronto</span> : m.atrasada ? <span className="chip bad">Prazo passou</span> : <><Valor texto={money(m.porMes)} /><span className="sub">por mês</span></>}
                    </span>
                    </span>
                    {/* celular: o cartão da meta, com a barra (como na tela Plano) */}
                    <span className="cel-so pl2">
                      <span className="ml-n">{m.nome}<small><Valor texto={money(m.atual)} /> de <Valor texto={money(m.alvo)} /></small></span>
                      <span className="ml-p">{m.pct >= 1 ? <span className="chip good">Pronto</span> : pct(m.pct)}</span>
                      <span className="ml-b"><i style={{ width: `${Math.min(100, Math.round(m.pct * 100))}%` }} /></span>
                      <span className="pl2-pe">
                        {m.pct >= 1 ? "Meta batida" : m.atrasada ? <span className="neg">O prazo era {monthShort(m.prazo).toLowerCase()}</span> : <>Guardar <b><Valor texto={money(m.porMes)} /></b> por mês até {monthShort(m.prazo).toLowerCase()}</>}
                      </span>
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
    </main>
  );
}
