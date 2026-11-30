import Link from "next/link";
import { salvarCasalAction } from "@/app/actions";
import { IconChevL } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { verMetaCasal } from "@/lib/casal";
import { addMonths, monthKeyOf, monthLabel, monthShort, todayISO } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { ADMIN } from "@/lib/store";

export const dynamic = "force-dynamic";

const fmt = (v: number | null) => (v == null ? "" : String(v).replace(".", ","));

export default async function CasalPage() {
  const v = await verMetaCasal();
  if (!v) {
    return (
      <main className="wrap">
        <TopBar><Link href="/plano" className="mes-nav"><IconChevL /><span>Plano</span></Link></TopBar>
        <header className="a-head"><div><h1>Meta do casal</h1><div className="sub">Você não participa de uma meta do casal.</div></div></header>
      </main>
    );
  }
  const { meta, partes } = v;
  const eu = partes.find((p) => p.eu)!;
  const outros = partes.filter((p) => !p.eu);
  const cores = ["var(--marca-70)", "var(--marca-30)", "var(--tint)"];
  const ritmoJunto = partes.every((p) => p.ritmo != null) ? partes.reduce((s, p) => s + (p.ritmo ?? 0), 0) : null;
  const diferenca = v.projecao != null ? v.projecao - meta.alvo : null;
  const atual = monthKeyOf(todayISO());
  const prazos = Array.from({ length: 36 }, (_, i) => addMonths(atual, i + 1));

  return (
    <main className="wrap">
      <TopBar><Link href="/plano" className="mes-nav"><IconChevL /><span>Plano</span></Link></TopBar>
      <header className="a-head">
        <div>
          <h1>{meta.nome}</h1>
          <div className="sub">{money(meta.alvo)} até {monthLabel(meta.prazo).toLowerCase()} · {money(eu.alvo)} para cada um</div>
        </div>
      </header>

      <section className="card stack casal">
        <div className="casal-total">
          <span className="num"><Valor texto={money(v.total)} /></span>
          <span className="muted">de {money(meta.alvo)} · {pct(v.pct)}</span>
        </div>
        <div className="casal-barra" role="img" aria-label={`Guardado ${pct(v.pct)} da meta`}>
          {partes.map((p, i) => (
            <span key={p.uid} style={{ width: `${Math.min(100, (p.total / meta.alvo) * 100)}%`, background: cores[i] }} />
          ))}
        </div>
        <div className="casal-pessoas">
          {partes.map((p, i) => (
            <div key={p.uid} className="casal-pessoa">
              <span className="ponto" style={{ background: cores[i] }} aria-hidden="true" />
              <span className="grow">
                <b>{p.eu ? "Você" : p.nome}</b>
                <span className="sub">
                  {p.inicial == null ? "ainda não informou o que já tem" : `${money(p.inicial)} que já tinha`}
                  {p.desdeInicio > 0 ? ` + ${money(p.desdeInicio)} desde ${monthShort(meta.inicio).toLowerCase()}` : ""}
                </span>
              </span>
              <span className="r">
                <b className="num"><Valor texto={money(p.total)} /></b>
                <span className="sub">{pct(Math.min(1, p.total / p.alvo))} de {money(p.alvo)}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {eu.uid === ADMIN && !meta.pessoas.find((p) => p.uid === ADMIN)?.nome && (
        <form action={salvarCasalAction} className="avisos-cartao" style={{ marginTop: 12 }}>
          <b>Como você aparece na meta?</b>
          <span className="sub">Para a outra pessoa, hoje você aparece como “Administrador”.</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" name="nome" placeholder="Seu nome" maxLength={30} aria-label="Seu nome na meta" required />
            <button className="btn primary">Salvar</button>
          </div>
        </form>
      )}

      {eu.inicial == null && (
        <form action={salvarCasalAction} className="avisos-cartao" style={{ marginTop: 12 }}>
          <b>Quanto você já tem guardado?</b>
          <span className="sub">Conta como o seu ponto de partida na meta. Depois, o que você anotar como guardado em cada mês entra sozinho.</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" name="inicial" inputMode="decimal" placeholder="0,00" aria-label="Quanto você já tem guardado" required />
            <button className="btn primary">Salvar</button>
          </div>
        </form>
      )}

      <section className="a-sec">
        <div className="a-h">Para chegar <span>{v.meses} {v.meses === 1 ? "mês" : "meses"}, {monthShort(v.primeiroMes).toLowerCase()} a {monthShort(meta.prazo).toLowerCase()}</span></div>
        <div className="card">
          <div className="a-line"><span>Falta juntar</span><b className="num"><Valor texto={money(Math.max(0, meta.alvo - v.total))} /></b></div>
          <div className="a-line"><span>Por mês, juntos</span><b className="num"><Valor texto={money(v.porMesJuntos)} /></b></div>
          {partes.map((p) => (
            <div className="a-line" key={p.uid}><span>{p.eu ? "Você" : p.nome}, por mês</span><b className="num"><Valor texto={money(p.porMes)} /></b></div>
          ))}
        </div>
        {v.projecao != null && ritmoJunto != null && (
          <div className={`a-note ${diferenca != null && diferenca < 0 ? "aviso" : ""}`}>
            No ritmo de agora ({partes.map((p) => `${p.eu ? "você" : p.nome} ${money(p.ritmo ?? 0)}`).join(" + ")} por mês), vocês chegam a{" "}
            <b>{money(v.projecao)}</b> em {monthLabel(meta.prazo).toLowerCase()}.{" "}
            {diferenca != null && diferenca < 0
              ? `Faltariam ${money(-diferenca)}: dá ${money(-diferenca / Math.max(1, v.meses))} a mais por mês, juntos.`
              : "A meta fecha."}
          </div>
        )}
      </section>

      <section className="a-sec">
        <div className="a-h">Seus números</div>
        <form action={salvarCasalAction} className="card stack">
          <div className="fields">
            <label className="field"><span>Já tinha guardado</span><input className="input" name="inicial" inputMode="decimal" defaultValue={fmt(eu.inicial)} placeholder="0,00" /></label>
            <label className="field"><span>Guardo por mês</span><input className="input" name="ritmo" inputMode="decimal" defaultValue={fmt(eu.ritmo)} placeholder="0,00" /></label>
            <label className="field full"><span>Seu nome na meta</span><input className="input" name="nome" defaultValue={meta.pessoas.find((p) => p.uid === eu.uid)?.nome ?? ""} placeholder={eu.nome} maxLength={30} /></label>
          </div>
          <button className="btn primary small" style={{ justifySelf: "start" }}>Salvar</button>
        </form>
      </section>

      <details className="bloco">
        <summary><span>Mudar a meta</span><span className="dir">{money(meta.alvo)} · {monthShort(meta.prazo).toLowerCase()}</span></summary>
        <div className="dentro">
          <form action={salvarCasalAction} className="card stack">
            <div className="fields">
              <label className="field"><span>Valor da meta</span><input className="input" name="alvo" inputMode="decimal" defaultValue={fmt(meta.alvo)} /></label>
              <label className="field"><span>Até</span>
                <select className="input" name="prazo" defaultValue={meta.prazo}>
                  {(prazos.includes(meta.prazo) ? prazos : [meta.prazo, ...prazos]).map((k) => <option key={k} value={k}>{monthShort(k)}</option>)}
                </select>
              </label>
            </div>
            <button className="btn small" style={{ justifySelf: "start" }}>Salvar a meta</button>
          </form>
        </div>
      </details>

      <div className="a-note">
        Como conta: o que cada um já tinha + o que anota como guardado em cada mês (“guardei 1000”), de {monthLabel(meta.inicio).toLowerCase()} em diante.
        {outros.length > 0 && ` ${outros.map((o) => o.nome).join(" e ")} vê só o que você guardou para a meta; o resto continua separado, para os dois.`}
      </div>
    </main>
  );
}
