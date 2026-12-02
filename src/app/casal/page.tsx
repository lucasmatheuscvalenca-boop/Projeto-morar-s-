import { salvarCasalAction } from "@/app/actions";
import { AnelPartes } from "@/components/Anel";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { CORES_CASAL, nomeDoAdmin, verMetaCasal } from "@/lib/casal";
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
        <TopBar titulo="Meta do casal" voltar="/plano" />
        <div className="empty">Você não participa de uma meta do casal.</div>
      </main>
    );
  }
  const { meta, eu, aneis } = v;
  const outros = aneis.filter((a) => !a.eu);
  const euUid = aneis.find((a) => a.eu)!.uid;
  const atual = monthKeyOf(todayISO());
  const prazos = Array.from({ length: 36 }, (_, i) => addMonths(atual, i + 1));
  const ate = monthShort(meta.prazo).toLowerCase();
  const semNome = euUid === ADMIN && !meta.pessoas.find((p) => p.uid === ADMIN)?.nome && nomeDoAdmin() === "Administrador";

  return (
    <main className="wrap sub-largo">
      <div className="faixa">
      <TopBar titulo={meta.nome} voltar="/plano" />
      <div className="d-sub topo-sub">{money(meta.alvo)} até {monthLabel(meta.prazo).toLowerCase()} · {money(eu.alvo)} para cada um</div>
      </div>

      <div className="sub-2col">
      <div>
      <section className="casal-topo">
        <AnelPartes
          size={104}
          grossura={12}
          rotulo={`Juntos: ${pct(v.pct)} da meta`}
          partes={[...aneis].sort((a, b) => Number(b.eu) - Number(a.eu)).map((a) => ({ pct: a.pct, cor: a.eu ? CORES_CASAL.eu : CORES_CASAL.outro }))}
        >
          <b className="num casal-pct">{pct(v.pct)}</b>
          <span className="casal-juntos">juntos</span>
        </AnelPartes>
        <div className="casal-pessoas">
          <div className="casal-pessoa">
            <span className="ponto" style={{ background: CORES_CASAL.eu }} aria-hidden="true" />
            <span className="grow">
              <b>Você</b>
              <span className="sub">{pct(Math.min(1, eu.total / eu.alvo))} da sua parte</span>
            </span>
            <b className="num"><Valor texto={money(eu.total)} /></b>
          </div>
          {outros.map((o) => (
            <div className="casal-pessoa" key={o.uid}>
              <span className="ponto" style={{ background: CORES_CASAL.outro }} aria-hidden="true" />
              <span className="grow">
                <b>{o.nome}</b>
                <span className="sub">guardando no próprio ritmo</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {semNome && (
        <form action={salvarCasalAction} className="pedido">
          <b>Como você aparece na meta?</b>
          <span className="sub">Para a outra pessoa, hoje você aparece como “Administrador”.</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" name="nome" placeholder="Seu nome" maxLength={30} aria-label="Seu nome na meta" required />
            <button className="btn primary">Salvar</button>
          </div>
        </form>
      )}

      {eu.inicial == null && (
        <form action={salvarCasalAction} className="pedido">
          <b>Quanto você já tem guardado?</b>
          <span className="sub">É o seu ponto de partida na meta, e só você vê. Depois, o que você anotar como guardado em cada mês entra sozinho.</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" name="inicial" inputMode="decimal" placeholder="0,00" aria-label="Quanto você já tem guardado" required />
            <button className="btn primary">Salvar</button>
          </div>
        </form>
      )}

      <section className="a-sec">
        <div className="a-h">Sua parte <span>só você vê</span></div>
        <div className="grupo">
          <div className="a-line"><span>Guardado</span><b className="num"><Valor texto={money(eu.total)} /></b></div>
          <div className="a-line"><span>Falta para {money(eu.alvo)}</span><b className="num"><Valor texto={money(Math.max(0, eu.alvo - eu.total))} /></b></div>
          <div className="a-line"><span>Por mês até {ate}</span><b className="num"><Valor texto={money(eu.porMes)} /></b></div>
          {eu.ritmo != null && (
            <div className="a-line"><span>Sua previsão por mês{eu.ritmoEscolhido ? "" : " (os 30%)"}</span><b className="num"><Valor texto={money(eu.ritmo)} /></b></div>
          )}
        </div>
        {eu.projecao != null && (
          <div className="a-note">
            No seu ritmo, você chega a <b>{money(eu.projecao)}</b> em {monthLabel(meta.prazo).toLowerCase()}:{" "}
            {eu.projecao >= eu.alvo - 0.005 ? "a sua parte fecha." : `${pct(eu.projecao / eu.alvo)} da sua parte.`}
          </div>
        )}
      </section>

      </div>
      <div>
      <section className="a-sec">
        <div className="a-h">Juntos <span>{v.meses} {v.meses === 1 ? "mês" : "meses"}, {monthShort(v.primeiroMes).toLowerCase()} a {ate}</span></div>
        <div className="grupo">
          <div className="a-line"><span>Já juntaram</span><b className="num">{pct(v.pct)}</b></div>
          {v.projecaoPct != null && (
            <div className="a-line"><span>No ritmo dos dois, em {ate}</span><b className="num">{v.projecaoPct >= 1 ? "meta batida" : pct(v.projecaoPct)}</b></div>
          )}
        </div>
      </section>

      <section className="a-sec">
        <div className="a-h">Seus números</div>
        <form action={salvarCasalAction} className="stack">
          <div className="fields">
            <label className="field"><span>Já tinha guardado</span><input className="input" name="inicial" inputMode="decimal" defaultValue={fmt(eu.inicial)} placeholder="0,00" /></label>
            <label className="field"><span>Previsão por mês</span><input className="input" name="ritmo" inputMode="decimal" defaultValue={eu.ritmoEscolhido ? fmt(eu.ritmo) : ""} placeholder="os 30% do mês" /></label>
          </div>
          <button className="btn primary small" style={{ justifySelf: "start" }}>Salvar</button>
        </form>
      </section>

      <div className="blocos" style={{ marginTop: 22 }}>
      <details className="bloco">
        <summary><span>Mudar a meta</span><span className="dir">{money(meta.alvo)} · {ate}</span></summary>
        <div className="dentro">
          <form action={salvarCasalAction} className="stack">
            <div className="fields">
              <label className="field"><span>Valor da meta</span><input className="input" name="alvo" inputMode="decimal" defaultValue={fmt(meta.alvo)} /></label>
              <label className="field"><span>Até</span>
                <select key={meta.prazo} className="input" name="prazo" defaultValue={meta.prazo}>
                  {(prazos.includes(meta.prazo) ? prazos : [meta.prazo, ...prazos]).map((k) => <option key={k} value={k}>{monthShort(k)}</option>)}
                </select>
              </label>
            </div>
            <button className="btn small" style={{ justifySelf: "start" }}>Salvar a meta</button>
          </form>
        </div>
      </details>
      </div>

      <div className="a-note" style={{ marginTop: 12 }}>
        {outros.map((o) => `${o.nome} não vê o seu valor, e você não vê o de ${o.nome}: só a fatia de cada um no anel.`).join(" ")}
      </div>
      </div>
      </div>
    </main>
  );
}
