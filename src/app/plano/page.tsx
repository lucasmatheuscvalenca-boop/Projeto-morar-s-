import Link from "next/link";
import { Simulador } from "@/components/Simulador";
import { ehCLT } from "@/lib/perfil";
import { Anel, AnelPartes } from "@/components/Anel";
import { BarrasSobra } from "@/components/Graficos";
import { garantirPlanoMorar } from "@/lib/planos";
import { TopBar } from "@/components/TopBar";
import { M } from "@/components/ui";
import { Valor } from "@/components/Valor";
import { monthShort } from "@/lib/dates";
import { money, numBR, pct } from "@/lib/money";
import { computePlano } from "@/lib/plano";
import { getComputed } from "@/lib/repo";
import { CORES_CASAL, verMetaCasal } from "@/lib/casal";
import { verCasa } from "@/lib/casa";
import { monthKeyOf as mesDe, todayISO as hojeISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

const curto = (k: string) => monthShort(k).toLowerCase();
const mesNome = (k: string) => monthShort(k).split("/")[0];

export default async function PlanoPage() {
  await garantirPlanoMorar();
  const { doc, ds, c } = await getComputed();
  const p = computePlano(ds, c, doc.metas);
  const ini = p.meses[0]?.key;
  const fim = p.meses[p.meses.length - 1]?.key;
  const clt = await ehCLT(ds.settings);
  const temMedia = !clt && p.media != null;
  const r = p.reserva;
  const somaAlvo = p.metas.reduce((x, m) => x + m.alvo, 0);
  const planosPct = somaAlvo > 0 ? Math.min(1, p.metas.reduce((x, m) => x + m.atual, 0) / somaAlvo) : 0;
  const casal = await verMetaCasal();
  const casa = await verCasa(mesDe(hojeISO()));

  return (
    <main className="wrap">
      <TopBar>{ini && fim ? <span>{monthShort(ini)} a {monthShort(fim)}</span> : null}</TopBar>
      <header className="a-head">
        <div>
          <h1>Plano</h1>
          <div className="sub">O que vem pela frente, se nada mudar.</div>
        </div>
      </header>

      {/* Meta do casal */}
      {casal && (
        <Link href="/casal" className="morar-card" style={{ marginBottom: 12 }}>
          <AnelPartes size={58} grossura={7} rotulo={`Juntos: ${pct(casal.pct)}`} partes={[...casal.aneis].sort((a, b) => Number(b.eu) - Number(a.eu)).map((a) => ({ pct: a.pct, cor: a.eu ? CORES_CASAL.eu : CORES_CASAL.outro }))}>
            <b className="num" style={{ fontSize: 13 }}>{pct(casal.pct)}</b>
          </AnelPartes>
          <span className="grow">
            <b>{casal.meta.nome}</b>
            <span className="sub">
              {money(casal.meta.alvo)} até {curto(casal.meta.prazo)} · sua parte: {money(casal.eu.total)} de {money(casal.eu.alvo)}
              {casal.eu.inicial == null ? " · informe quanto você já tem" : ""}
            </span>
          </span>
          <span className="seta" aria-hidden="true">›</span>
        </Link>
      )}

      {/* Contas da casa divididas */}
      {casa && (
        <Link href="/casa" className="morar-card" style={{ marginBottom: 12 }}>
          <span className="casa-ic" aria-hidden="true">⌂</span>
          <span className="grow">
            <b>Contas da casa</b>
            <span className="sub">
              {casa.deve ? `${casa.deve.de === casa.eu ? "Você deve" : `${casa.nomes[casa.deve.de] ?? "A outra pessoa"} deve`} ${money(casa.deve.valor)}` : "Tudo acertado"}
            </span>
          </span>
          <span className="seta" aria-hidden="true">›</span>
        </Link>
      )}

      {/* Planos */}
      <Link href="/planos" className="morar-card">
        <Anel pct={planosPct} size={58} grossura={7}><b className="num" style={{ fontSize: 13 }}>{p.metas.length ? pct(planosPct) : "—"}</b></Anel>
        <span className="grow">
          <b>Planos</b>
          <span className="sub">
            {p.metas.length
              ? `${p.metas.map((m) => m.nome).slice(0, 3).join(", ")} · guardar ${money(p.metas.filter((m) => m.pct < 1).reduce((x, m) => x + m.porMes, 0))} por mês`
              : "Quanto quer ter e em quantos meses: o app diz quanto guardar por mês."}
          </span>
        </span>
        <span className="seta" aria-hidden="true">›</span>
      </Link>

      {/* Próximos 6 meses */}
      <section className="a-sec">
        <div className="a-h">Próximos 6 meses <span>quanto sobra, em R$</span></div>
        <BarrasSobra rotulo={clt ? "Quanto sobra por mês com o salário" : "Quanto sobra por mês, com a média de ganhos (ou só o fixo, sem média)"} dados={p.meses.map((m) => ({ rotulo: mesNome(m.key), v: clt ? m.sobraFixo : m.sobraMedia ?? m.sobraFixo, href: `/mes/${m.key}` }))} />
        <div className="a-tbl num">
          <div className={`a-tr h ${clt ? "cg" : "cp"}`}><span>Mês</span><span className="r">Contas</span><span className="r">{clt ? "Sobra" : "Só fixo"}</span>{!clt && <span className="r">C/ média</span>}</div>
          {p.meses.map((m) => (
            <Link key={m.key} href={`/mes/${m.key}`} className={`a-tr ${clt ? "cg" : "cp"}`}>
              <span>{mesNome(m.key)}</span>
              <span className="r"><Valor simbolo={false} texto={numBR(m.contas)} /></span>
              <span className={`r ${m.sobraFixo < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={numBR(m.sobraFixo)} /></span>
              {!clt && <span className={`r ${m.sobraMedia != null && m.sobraMedia < 0 ? "neg" : ""}`}>{m.sobraMedia == null ? "—" : <Valor simbolo={false} texto={numBR(m.sobraMedia)} />}</span>}
            </Link>
          ))}
          <div className={`a-tr t ${clt ? "cg" : "cp"}`}>
            <span>Total</span>
            <span className="r"><Valor simbolo={false} texto={numBR(p.totais.contas)} /></span>
            <span className={`r ${p.totais.sobraFixo < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={numBR(p.totais.sobraFixo)} /></span>
            {!clt && <span className="r">{p.totais.sobraMedia == null ? "—" : <Valor simbolo={false} texto={numBR(p.totais.sobraMedia)} />}</span>}
          </div>
        </div>
        <div className="a-note">
          Sobra = o que entra − contas − {pct(ds.settings.metaGuardar)} guardado. {clt ? "Salário" : "Só fixo"}: <M v={p.fixo} /> por mês (mais o que já estiver lançado no mês).{" "}
          {clt ? null : temMedia ? <>Com média: <M v={p.media} />, {p.mesesFechados === 1 ? "o ganho do mês fechado" : `a média dos ${p.mesesFechados} meses fechados`}.</> : "A coluna com a média aparece quando o primeiro mês fechar."}
        </div>
      </section>

      {/* Parcelas que acabam */}
      <section className="a-sec">
        <div className="a-h">Parcelas que acabam <Link href="/contas">editar</Link></div>
        {p.parcelas.length === 0 ? (
          <div className="a-box a-note">Nenhuma parcela termina nos próximos 12 meses.</div>
        ) : (
          <div className="a-tbl num">
            <div className="a-tr h cpar"><span>Conta</span><span className="r">Última</span><span className="r">Libera</span></div>
            {p.parcelas.map((x) => (
              <div className="a-tr cpar" key={`${x.conta}-${x.ultima}`}>
                <span className="nome">{x.conta}<span className="sub">{x.parcelas} parcelas · sobra a partir de {curto(x.libera)}</span></span>
                <span className="r">{curto(x.ultima)}</span>
                <span className="r"><Valor texto={money(x.valor)} /></span>
              </div>
            ))}
            {p.liberaAteFim > 0 && fim && (
              <div className="a-tr t ci"><span>A mais por mês até {curto(fim)}</span><span className="r"><Valor texto={money(p.liberaAteFim)} /></span></div>
            )}
          </div>
        )}
      </section>

      {/* Reserva */}
      <section className="a-sec">
        <div className="a-h">Reserva de emergência <span>{ds.settings.mesesReserva} meses de contas</span></div>
        <div className="a-box num">
          <div className="morar-topo" style={{ padding: 0 }}>
            <Anel pct={r.pct ?? 0} size={76} grossura={9}><b className="num" style={{ fontSize: 14 }}>{pct(r.pct)}</b></Anel>
            <div>
              <div className="num morar-v" style={{ fontSize: 20 }}><Valor texto={money(r.atual)} /> <span className="muted">de <Valor texto={money(r.meta)} /></span></div>
              {r.falta > 0 && <div className="s">faltam <M v={r.falta} /></div>}
            </div>
          </div>
          <div className="row2">
            <span className="muted">Pronta em</span>
            {r.falta <= 0 ? (
              <b>já está pronta</b>
            ) : (
              <span>
                {!clt && r.prontaMedia && <><b>{curto(r.prontaMedia)}</b> com a média</>}
                {!clt && r.prontaMedia && r.prontaFixo && " · "}
                {r.prontaFixo ? <><b>{curto(r.prontaFixo)}</b> {clt ? "com o salário" : "só com o fixo"}</> : (clt || !r.prontaMedia) && (clt ? "cadastre o salário para calcular" : "lance o ganho fixo para calcular")}
              </span>
            )}
          </div>
          <div className="a-note">Guardando {pct(ds.settings.metaGuardar)} do que entra todo mês.</div>
        </div>
      </section>

      {/* E se… */}
      <section className="a-sec">
        <div className="a-h">E se… <span>simulação, não grava nada</span></div>
        <Simulador meses={p.meses} clt={clt} />
      </section>
    </main>
  );
}
