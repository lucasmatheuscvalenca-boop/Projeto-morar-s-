import Link from "next/link";
import { Olho } from "@/components/Olho";
import { Chip, M, Section, Stat, StatusMesChip } from "@/components/ui";
import { computeResumo } from "@/lib/finance";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { Valor } from "@/components/Valor";

export const dynamic = "force-dynamic";

export default async function ResumoPage() {
  const { ds, c } = await getComputed();
  const r = computeResumo(c.months, ds.settings);
  const first = c.months[0];
  const last = c.months[c.months.length - 1];
  const maxBar = Math.max(1, ...r.linhas.map((l) => Math.max(l.ganhos, l.contas)));
  return (
    <main className="wrap">
      <header className="top">
        <div>
          <h1>Resumo</h1>
          <div className="sub small muted">
            {first && last ? `${first.label} a ${last.label}` : ""} · médias só dos meses finalizados ({r.finalizados})
          </div>
        </div>
        <Olho />
      </header>

      <div className="grid2">
        <Stat label="Ganhos no período"><M v={r.total.ganhos} /></Stat>
        <Stat label="Contas no período"><M v={r.total.contas} /></Stat>
        <Stat label="Guardado no período"><M v={r.total.guardado} /></Stat>
        <Stat label="% da renda guardado" hint={`meta ${pct(ds.settings.metaGuardar)}`}>{pct(r.pctRenda, 1)}</Stat>
        <Stat label="Média de ganhos/mês"><M v={r.mediaGanhos} /></Stat>
        <Stat label="Média de contas/mês"><M v={r.mediaContas} /></Stat>
        <Stat label="Média guardada/mês"><M v={r.mediaGuardado} /></Stat>
        <Stat label="Projeção em 6 meses"><M v={r.projecao6} /></Stat>
        <Stat label="Receita: 1º → último finalizado">{pct(r.receitaVar, 1, true)}</Stat>
        <Stat label="Custos: 1º → último finalizado">{pct(r.custosVar, 1, true)}</Stat>
        <Stat label="Meses que bateram a meta">{r.mesesBateram}</Stat>
        <Stat label="Guardado acumulado"><M v={r.acumulado} /></Stat>
      </div>

      <Section title="Mês a mês">
        <div className="list">
          {r.linhas.map((l) => (
            <Link href={`/mes/${l.key}`} className="item" key={l.key} style={{ display: "block" }}>
              <div className="row between">
                <div className="title">{l.short}</div>
                <div className="row" style={{ gap: 6 }}>
                  {l.bateu != null && <Chip tone={l.bateu ? "good" : "bad"}>{l.bateu ? "Bateu a meta" : "Não bateu"}</Chip>}
                  <StatusMesChip s={l.status} />
                </div>
              </div>
              <div className="row small" style={{ marginTop: 8 }}>
                <span className="muted" style={{ width: 70 }}>Ganhos</span>
                <div className="grow"><div className="bar good"><span style={{ width: `${(l.ganhos / maxBar) * 100}%` }} /></div></div>
                <span className="num" style={{ width: 104, textAlign: "right" }}>{<Valor texto={money(l.ganhos)} />}</span>
              </div>
              <div className="row small" style={{ marginTop: 4 }}>
                <span className="muted" style={{ width: 70 }}>Contas</span>
                <div className="grow"><div className="bar warn"><span style={{ width: `${(l.contas / maxBar) * 100}%` }} /></div></div>
                <span className="num" style={{ width: 104, textAlign: "right" }}>{<Valor texto={money(l.contas)} />}</span>
              </div>
              <div className="row between tiny muted" style={{ marginTop: 6 }}>
                <span>Guardado {<Valor texto={money(l.guardado, { dash: true })} />} de {<Valor texto={money(l.meta)} />} ({pct(l.pct, 1)})</span>
                <span>Acum. {<Valor texto={money(l.acumulado)} />}</span>
              </div>
              {l.saldoRepassado > 0 && <div className="tiny muted">Saldo repassado do mês anterior: {<Valor texto={money(l.saldoRepassado)} />}</div>}
            </Link>
          ))}
          <div className="total"><span>Total</span><span><M v={r.total.ganhos} /> · <M v={r.total.contas} /></span></div>
        </div>
        <p className="tiny muted" style={{ margin: "8px 2px" }}>O total de ganhos desconta o saldo repassado de um mês para o outro, que aparece nos dois meses.</p>
      </Section>
    </main>
  );
}
