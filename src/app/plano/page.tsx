import Link from "next/link";
import { Folha } from "@/components/Folha";
import { MetaEdit } from "@/components/forms";
import { Simulador } from "@/components/Simulador";
import { Anel } from "@/components/Anel";
import { BarrasSobra } from "@/components/Graficos";
import { computeMorar } from "@/lib/morar";
import { TopBar } from "@/components/TopBar";
import { M } from "@/components/ui";
import { Valor } from "@/components/Valor";
import { addMonths, monthShort } from "@/lib/dates";
import { money, numBR, pct } from "@/lib/money";
import { computePlano } from "@/lib/plano";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

const curto = (k: string) => monthShort(k).toLowerCase();
const mesNome = (k: string) => monthShort(k).split("/")[0];

export default async function PlanoPage() {
  const { doc, ds, c } = await getComputed();
  const p = computePlano(ds, c, doc.metas);
  const ini = p.meses[0]?.key;
  const fim = p.meses[p.meses.length - 1]?.key;
  const temMedia = p.media != null;
  const r = p.reserva;
  const mo = computeMorar(doc.morar, c, p);

  return (
    <main className="wrap">
      <TopBar>{ini && fim ? <span>{monthShort(ini)} a {monthShort(fim)}</span> : null}</TopBar>
      <header className="a-head">
        <div>
          <h1>Plano</h1>
          <div className="sub">O que vem pela frente, se nada mudar.</div>
        </div>
      </header>

      {/* Morar só */}
      <Link href="/morar" className="morar-card">
        <Anel pct={mo.pct} size={58} grossura={7}><b className="num" style={{ fontSize: 13 }}>{mo.vazio ? "—" : pct(mo.pct)}</b></Anel>
        <span className="grow">
          <b>Morar só</b>
          <span className="sub">
            {mo.vazio ? "Liste os custos e veja quando dá para mudar." : mo.jaDa ? "A reserva para mudar já está pronta." : mo.prontoEm ? `Pronto em ${curto(mo.prontoEm)} · ${money(mo.custoMensal)} por mês` : `Custo de ${money(mo.custoMensal)} por mês`}
          </span>
        </span>
        <span className="seta" aria-hidden="true">›</span>
      </Link>

      {/* Próximos 6 meses */}
      <section className="a-sec">
        <div className="a-h">Próximos 6 meses <span>quanto sobra, em R$</span></div>
        <BarrasSobra rotulo="Quanto sobra por mês, com a média de ganhos (ou só o fixo, sem média)" dados={p.meses.map((m) => ({ rotulo: mesNome(m.key), v: m.sobraMedia ?? m.sobraFixo, href: `/mes/${m.key}` }))} />
        <div className="a-tbl num">
          <div className="a-tr h cp"><span>Mês</span><span className="r">Contas</span><span className="r">Só fixo</span><span className="r">C/ média</span></div>
          {p.meses.map((m) => (
            <Link key={m.key} href={`/mes/${m.key}`} className="a-tr cp">
              <span>{mesNome(m.key)}</span>
              <span className="r"><Valor simbolo={false} texto={numBR(m.contas)} /></span>
              <span className={`r ${m.sobraFixo < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={numBR(m.sobraFixo)} /></span>
              <span className={`r ${m.sobraMedia != null && m.sobraMedia < 0 ? "neg" : ""}`}>{m.sobraMedia == null ? "—" : <Valor simbolo={false} texto={numBR(m.sobraMedia)} />}</span>
            </Link>
          ))}
          <div className="a-tr t cp">
            <span>Total</span>
            <span className="r"><Valor simbolo={false} texto={numBR(p.totais.contas)} /></span>
            <span className={`r ${p.totais.sobraFixo < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={numBR(p.totais.sobraFixo)} /></span>
            <span className="r">{p.totais.sobraMedia == null ? "—" : <Valor simbolo={false} texto={numBR(p.totais.sobraMedia)} />}</span>
          </div>
        </div>
        <div className="a-note">
          Sobra = o que entra − contas − {pct(ds.settings.metaGuardar)} guardado. Só fixo: <M v={p.fixo} /> por mês (mais o que já estiver lançado no mês).{" "}
          {temMedia ? <>Com média: <M v={p.media} />, {p.mesesFechados === 1 ? "o ganho do mês fechado" : `a média dos ${p.mesesFechados} meses fechados`}.</> : "A coluna com a média aparece quando o primeiro mês fechar."}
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
                {r.prontaMedia && <><b>{curto(r.prontaMedia)}</b> com a média</>}
                {r.prontaMedia && r.prontaFixo && " · "}
                {r.prontaFixo ? <><b>{curto(r.prontaFixo)}</b> só com o fixo</> : !r.prontaMedia && "lance o ganho fixo para calcular"}
              </span>
            )}
          </div>
          <div className="a-note">Guardando {pct(ds.settings.metaGuardar)} do que entra todo mês.</div>
        </div>
      </section>

      {/* Metas */}
      <section className="a-sec">
        <div className="a-h">Metas <span>para o que você está juntando</span></div>
        <div className="a-tbl num">
          {p.metas.map((m) => (
            <Folha
              key={m.id}
              titulo={m.nome}
              className="a-tr meta-tr"
              gatilho={
                <>
                  <Anel pct={m.pct} size={40} grossura={5} />
                  <span className="nome">
                    <b>{m.nome}</b>
                    <span className="sub"><Valor texto={money(m.atual)} /> de <Valor texto={money(m.alvo)} /> até {curto(m.prazo)} · {pct(m.pct)}</span>
                  </span>
                  <span className="r">
                    {m.pct >= 1 ? <span className="chip good">Pronta</span> : m.atrasada ? <span className="chip bad">Prazo passou</span> : <><Valor texto={money(m.porMes)} /><span className="sub">por mês</span></>}
                  </span>
                </>
              }
            >
              <MetaEdit m={m} prazoPadrao={addMonths(p.atual, 12)} />
            </Folha>
          ))}
          <Folha titulo="Nova meta" className="a-tr a-add" gatilho={<span className="nome">+ Nova meta{p.metas.length === 0 ? <span className="sub">Ex.: morar só, R$ 15.000 até dez/27. O app diz quanto guardar por mês.</span> : null}</span>}>
            <MetaEdit prazoPadrao={addMonths(p.atual, 12)} />
          </Folha>
        </div>
      </section>

      {/* E se… */}
      <section className="a-sec">
        <div className="a-h">E se… <span>simulação, não grava nada</span></div>
        <Simulador meses={p.meses} />
      </section>
    </main>
  );
}
