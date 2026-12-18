import Link from "next/link";
import { Simulador } from "@/components/Simulador";
import { ehCLT } from "@/lib/perfil";
import { Anel, AnelPartes } from "@/components/Anel";
import { BarrasSobra, LinhaMeses } from "@/components/Graficos";
import { IrParaSecao } from "@/components/MesCelular";
import { Grande } from "@/components/Grande";
import { Secao, SecaoLink } from "@/components/Secao";
import { garantirPlanoMorar } from "@/lib/planos";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { monthShort } from "@/lib/dates";
import { money, numBR, pct } from "@/lib/money";
import { computePlano } from "@/lib/plano";
import { getComputed } from "@/lib/repo";
import { CORES_CASAL, verMetaCasal } from "@/lib/casal";
import { verCasa } from "@/lib/casa";
import { monthKeyOf as mesDe, todayISO as hojeISO } from "@/lib/dates";
import { IconCasa, IconChevR } from "@/components/icons";

export const dynamic = "force-dynamic";

const curto = (k: string) => monthShort(k).toLowerCase();
const mesNome = (k: string) => monthShort(k).split("/")[0];
const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

/** Aba Plano: o que vem pela frente. O número no topo e cada parte numa linha que abre no lugar. */
export default async function PlanoPage() {
  await garantirPlanoMorar();
  const { doc, ds, c } = await getComputed();
  const p = computePlano(ds, c, doc.metas);
  const ini = p.meses[0]?.key;
  const fim = p.meses[p.meses.length - 1]?.key;
  const clt = await ehCLT(ds.settings);
  const comMedia = !clt && p.media != null;
  const r = p.reserva;
  const somaAlvo = p.metas.reduce((x, m) => x + m.alvo, 0);
  const planosPct = somaAlvo > 0 ? Math.min(1, p.metas.reduce((x, m) => x + m.atual, 0) / somaAlvo) : 0;
  const casal = await verMetaCasal();
  const casa = await verCasa(mesDe(hojeISO()));
  const sobraTotal = comMedia ? p.totais.sobraMedia ?? p.totais.sobraFixo : p.totais.sobraFixo;
  const sobraDe = (m: (typeof p.meses)[number]) => (comMedia ? m.sobraMedia ?? m.sobraFixo : m.sobraFixo);
  const porMesPlanos = p.metas.filter((m) => m.pct < 1).reduce((x, m) => x + m.porMes, 0);

  return (
    <main className="wrap largo">
      <TopBar titulo="Plano" />

      {/* celular e iPad em pé: a projeção em linha, a sobra prevista e as metas com a barra de progresso */}
      <div className="pl-cel">
        <LinhaMeses rotulo="Quanto sobra por mês" dados={p.meses.map((m) => ({ rotulo: mesNome(m.key), v: sobraDe(m), href: `/mes/${m.key}` }))} />
        <section className="cartao-num" aria-label="Sobra prevista">
          <span className="cn-rot">Sobra prevista{ini && fim ? `, ${mesNome(ini).toLowerCase()} a ${mesNome(fim).toLowerCase()}` : ""}</span>
          <b className={`cn-num num ${sobraTotal < 0 ? "neg" : ""}`}><Grande v={sobraTotal} /></b>
          <span className="cn-sub">{clt ? "com o salário" : comMedia ? "com a média de ganhos" : "só com o ganho fixo"}, depois das contas e dos {pct(ds.settings.metaGuardar)} guardados</span>
        </section>
        <section className="a-sec">
          <div className="a-h">Minhas metas</div>
          <div className="metas-l">
            {p.metas.map((m) => (
              <Link href="/planos" className="meta-l" key={m.id}>
                <span className="ml-n">{m.nome}<small><V v={m.atual} /> de <V v={m.alvo} /></small></span>
                <b className="ml-p num">{pct(Math.min(1, m.pct))}</b>
                <span className="ml-b" aria-hidden="true"><i style={{ width: `${(Math.min(1, Math.max(0, m.pct)) * 100).toFixed(1)}%` }} /></span>
              </Link>
            ))}
            <IrParaSecao alvo="plano:reserva" className="meta-l">
              <span className="ml-n">Reserva de emergência<small><V v={r.atual} /> de <V v={r.meta} /></small></span>
              <b className="ml-p num">{pct(r.pct)}</b>
              <span className="ml-b" aria-hidden="true"><i style={{ width: `${(Math.min(1, Math.max(0, r.pct ?? 0)) * 100).toFixed(1)}%` }} /></span>
            </IrParaSecao>
            {casal && (
              <Link href="/casal" className="meta-l">
                <span className="ml-n">{casal.meta.nome}<small>juntos · {money(casal.meta.alvo)} até {curto(casal.meta.prazo)}</small></span>
                <b className="ml-p num">{pct(casal.pct)}</b>
                <span className="ml-b" aria-hidden="true"><i style={{ width: `${(Math.min(1, Math.max(0, casal.pct)) * 100).toFixed(1)}%` }} /></span>
              </Link>
            )}
            <Link href="/planos" className="meta-nova">+ Nova meta</Link>
          </div>
        </section>
      </div>

      <section className="destaque pl-pc" aria-label="Sobra prevista">
        <div className="d-rot">Sobra prevista{ini && fim ? `, ${mesNome(ini).toLowerCase()} a ${mesNome(fim).toLowerCase()}` : ""}</div>
        <div className={`d-num num ${sobraTotal < 0 ? "neg" : ""}`}><Grande v={sobraTotal} /></div>
        <div className="d-sub">{clt ? "com o salário" : comMedia ? "com a média de ganhos" : "só com o ganho fixo"}, depois das contas e dos {pct(ds.settings.metaGuardar)} guardados</div>
        <BarrasSobra rotulo="Quanto sobra por mês" dados={p.meses.map((m) => ({ rotulo: mesNome(m.key), v: sobraDe(m), href: `/mes/${m.key}` }))} />
      </section>

      <div className="secoes painel-secoes">
        <div className="pcol pcol-a">
        <Secao id="plano:meses" className="o-4" fixaNoPc titulo="Próximos meses" sub="o que entra, as contas e a sobra" valor={<V v={sobraTotal} />}>
          <div className="a-tbl num">
            <div className={`a-tr h ${comMedia ? "cp" : "cg"}`}><span>Mês</span><span className="r">Contas</span><span className="r">{comMedia ? "Só fixo" : "Sobra"}</span>{comMedia && <span className="r">C/ média</span>}</div>
            {p.meses.map((m) => (
              <Link key={m.key} href={`/mes/${m.key}`} className={`a-tr ${comMedia ? "cp" : "cg"}`}>
                <span>{mesNome(m.key)}</span>
                <span className="r"><Valor simbolo={false} texto={numBR(m.contas)} /></span>
                <span className={`r ${m.sobraFixo < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={numBR(m.sobraFixo)} /></span>
                {comMedia && <span className={`r ${m.sobraMedia != null && m.sobraMedia < 0 ? "neg" : ""}`}>{m.sobraMedia == null ? "—" : <Valor simbolo={false} texto={numBR(m.sobraMedia)} />}</span>}
              </Link>
            ))}
            <div className={`a-tr t ${comMedia ? "cp" : "cg"}`}>
              <span>Total</span>
              <span className="r"><Valor simbolo={false} texto={numBR(p.totais.contas)} /></span>
              <span className={`r ${p.totais.sobraFixo < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={numBR(p.totais.sobraFixo)} /></span>
              {comMedia && <span className="r">{p.totais.sobraMedia == null ? "—" : <Valor simbolo={false} texto={numBR(p.totais.sobraMedia)} />}</span>}
            </div>
          </div>
          <Link href="/plano/meses" className="sl sl-hit2"><span className="sl-n">Ver os meses lado a lado<small>conta por conta, mês a mês</small></span><IconChevR /></Link>
        </Secao>
        </div>

        <div className="pcol pcol-b">
        {casal && (
          <SecaoLink
            className="o-1 pl-pc"
            href="/casal"
            antes={<AnelPartes size={40} grossura={5} rotulo={`Juntos: ${pct(casal.pct)}`} partes={[...casal.aneis].sort((a, b) => Number(b.eu) - Number(a.eu)).map((a) => ({ pct: a.pct, cor: a.eu ? CORES_CASAL.eu : CORES_CASAL.outro }))} />}
            titulo={casal.meta.nome}
            sub={<>{pct(casal.pct)} juntos · {money(casal.meta.alvo)} até {curto(casal.meta.prazo)}{casal.eu.inicial == null ? " · informe quanto você já tem" : ""}</>}
          />
        )}
        {casa && (
          <SecaoLink
            className="o-2"
            href="/casa"
            antes={<span className="sec-ic casa" aria-hidden="true"><IconCasa /></span>}
            titulo="Contas da casa"
            sub={casa.deve ? `${casa.deve.de === casa.eu ? "Você deve" : `${casa.nomes[casa.deve.de] ?? "A outra pessoa"} deve`} ${money(casa.deve.valor)}` : "tudo acertado"}
          />
        )}
        <SecaoLink
          className="o-3 pl-pc"
          href="/planos"
          antes={<Anel pct={planosPct} size={40} grossura={5} />}
          titulo="Planos"
          sub={p.metas.length ? <>{p.metas.length} {p.metas.length === 1 ? "plano" : "planos"} · <V v={porMesPlanos} /> por mês</> : "juntar para o que quiser"}
          valor={p.metas.length ? pct(planosPct) : undefined}
        />

        <Secao
          id="plano:reserva"
          className="o-5"
          fixaNoPc
          titulo="Reserva de emergência"
          sub={r.meta <= 0.004 ? "aparece quando você cadastrar suas contas" : r.falta <= 0 ? "já está pronta" : r.prontaFixo || r.prontaMedia ? `pronta em ${curto((!clt && r.prontaMedia) || r.prontaFixo!)}` : `${ds.settings.mesesReserva} meses de contas`}
          valor={pct(r.pct)}
        >
          <div className="sl com-anel">
            <Anel pct={r.pct ?? 0} size={44} grossura={6} />
            <span className="sl-n"><V v={r.atual} /> de <V v={r.meta} /><small>{ds.settings.mesesReserva} meses de contas</small></span>
          </div>
          {r.falta > 0 && <div className="sl"><span className="sl-n">Falta</span><b className="sl-v num"><V v={r.falta} /></b></div>}
          {r.falta > 0 && !clt && r.prontaMedia && <div className="sl"><span className="sl-n">Pronta com a média</span><span className="sl-v">{curto(r.prontaMedia)}</span></div>}
          {r.falta > 0 && <div className="sl"><span className="sl-n">Pronta {clt ? "com o salário" : "só com o fixo"}</span><span className="sl-v">{r.prontaFixo ? curto(r.prontaFixo) : "cadastre o ganho fixo"}</span></div>}
        </Secao>

        <Secao
          id="plano:parcelas"
          className="o-6"
          fixaNoPc
          titulo="Parcelas que acabam"
          sub={p.parcelas.length ? `${p.parcelas[0].conta} em ${curto(p.parcelas[0].ultima)}${p.parcelas.length > 1 ? ` e mais ${p.parcelas.length - 1}` : ""}` : "nenhuma nos próximos 12 meses"}
          valor={p.liberaAteFim > 0 ? <>+<V v={p.liberaAteFim} /></> : undefined}
        >
          {p.parcelas.map((x) => (
            <div className="sl" key={`${x.conta}-${x.ultima}`}>
              <span className="sl-n">{x.conta}<small>última em {curto(x.ultima)} · sobra a partir de {curto(x.libera)}</small></span>
              <b className="sl-v num"><V v={x.valor} /></b>
            </div>
          ))}
          {p.liberaAteFim > 0 && fim && <div className="sl tot num"><span>A mais por mês até {curto(fim)}</span><b><V v={p.liberaAteFim} /></b></div>}
          <Link href="/contas" className="sl sl-hit2"><span className="sl-n">Contas fixas e parcelas</span><IconChevR /></Link>
        </Secao>

        </div>

        <div className="pcol pcol-c">
        <Secao id="plano:simular" className="o-7" fixaNoPc titulo="E se…" sub="um gasto novo por mês, sem gravar nada">
          <Simulador meses={p.meses} clt={clt} />
        </Secao>
        </div>
      </div>
    </main>
  );
}
