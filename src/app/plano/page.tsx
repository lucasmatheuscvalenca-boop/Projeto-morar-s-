import Link from "next/link";
import "../plano-novo.css";
import { guardarNoPlanoAction } from "@/app/actions";
import { Anel, AnelPartes } from "@/components/Anel";
import { Folha } from "@/components/Folha";
import { AbrirConversa } from "@/components/Gestos";
import { Grande } from "@/components/Grande";
import { IconCasa, IconChevR } from "@/components/icons";
import { PlanoForm } from "@/components/PlanoForm";
import { SairDoVermelho } from "@/components/SairDoVermelho";
import { CartaoSeparado } from "@/components/Separado";
import { Simulador } from "@/components/Simulador";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { verCasa } from "@/lib/casa";
import { CORES_CASAL, verMetaCasal } from "@/lib/casal";
import { contaVazia } from "@/lib/comeco";
import { contextoDoCoordenador } from "@/lib/coordenadorConversa";
import { monthDiff, monthKeyOf as mesDe, monthShort, todayISO as hojeISO } from "@/lib/dates";
import { separados } from "@/lib/dinheiroComDono";
import { formatoDaTabela, larguraDaColuna } from "@/lib/larguraNum";
import { money, numBR, pct } from "@/lib/money";
import { ehCLT } from "@/lib/perfil";
import { computePlano, type Plano } from "@/lib/plano";
import { garantirPlanoMorar } from "@/lib/planos";
import { barrasDosMeses, dividirMetas, fraseMesesNoVermelho, frasesDasParcelas } from "@/lib/planoTela";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

const curto = (k: string) => monthShort(k).toLowerCase();
const mesNome = (k: string) => monthShort(k).split("/")[0];
const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;
const N = ({ v, f = numBR }: { v: number; f?: (v: number) => string }) => <Valor simbolo={false} texto={f(v)} />;

type MetaVista = Plano["metas"][number];

/** Uma meta: a linha com o anel abre a folha para guardar nela, mudar ou apagar. */
function LinhaMeta({ m, mesAtual, guardarPct }: { m: MetaVista; mesAtual: string; guardarPct: number }) {
  const restam = Math.max(1, monthDiff(mesAtual, m.prazo));
  const falta = Math.max(0, m.alvo - m.atual);
  const pronta = m.pct >= 1;
  return (
    <Folha
      titulo={m.nome}
      className="pn-row pn-meta"
      gatilho={
        <>
          <span className="pn-anel"><Anel pct={m.pct} size={40} grossura={5} cor="var(--accent)" /></span>
          <span className="pn-nome">
            {m.nome}
            <small>
              {pronta ? "meta batida" : m.atrasada ? <><span className="pn-nq">falta <V v={falta} /></span><span className="pn-sep"> · </span><span className="pn-q">era até {curto(m.prazo)}</span></> : <><span className="pn-nq">falta <V v={falta} /></span><span className="pn-sep"> · </span><span className="pn-q"><V v={m.porMes} /> por mês</span></>}
            </small>
          </span>
          <span className="pn-v">
            <b className="num">{pct(Math.min(1, m.pct))}</b>
            <small className={m.atrasada ? "neg" : undefined}>{pronta ? "pronta" : m.atrasada ? "prazo passou" : `até ${curto(m.prazo)}`}</small>
          </span>
          <IconChevR />
        </>
      }
    >
      <div className="folha-info num">
        <div><span className="muted">Já guardado</span><V v={m.atual} /></div>
        <div><span className="muted">Falta</span><V v={falta} /></div>
        <div><span className="muted">Por mês</span><b><V v={m.porMes} /></b></div>
        <div><span className="muted">Até</span><span>{curto(m.prazo)} · {restam} {restam === 1 ? "mês" : "meses"}</span></div>
      </div>
      <form action={guardarNoPlanoAction} className="edit">
        <input type="hidden" name="id" value={m.id} />
        <div className="fields">
          <label className="field full"><span>Quanto guardou agora</span><input className="input" name="valor" inputMode="decimal" placeholder={m.porMes > 0 ? String(m.porMes).replace(".", ",") : "0,00"} required /></label>
          <label className="check full"><input type="checkbox" name="contar" defaultChecked /> Contar no guardado do mês{guardarPct > 0 ? ` (${pct(guardarPct)})` : ""}</label>
        </div>
        <button className="btn primary">Guardar nesta meta</button>
      </form>
      <details className="editar">
        <summary className="linkbtn">Mudar ou apagar a meta</summary>
        <PlanoForm plano={{ id: m.id, nome: m.nome, alvo: m.alvo, atual: m.atual, meses: restam }} mesAtual={mesAtual} />
      </details>
    </Folha>
  );
}

/** Aba Plano: quanto sobra em cada mês que vem e quanto falta para cada meta. */
export default async function PlanoPage() {
  await garantirPlanoMorar();
  const { doc, ds, c } = await getComputed();
  const p = computePlano(ds, c, doc.metas);
  const mesAtual = mesDe(hojeISO());
  const ini = p.meses[0]?.key;
  const fim = p.meses[p.meses.length - 1]?.key;
  const clt = await ehCLT(ds.settings);
  const comMedia = !clt && p.media != null;
  const r = p.reserva;
  const casal = await verMetaCasal();
  const casa = await verCasa(mesAtual);
  const sobraTotal = comMedia ? p.totais.sobraMedia ?? p.totais.sobraFixo : p.totais.sobraFixo;
  const sobraDe = (m: (typeof p.meses)[number]) => (comMedia ? m.sobraMedia ?? m.sobraFixo : m.sobraFixo);
  // o "guardar por mês" do cartão soma só as metas em dia (a que já passou do prazo não tem um valor por mês)
  const porMesPlanos = p.metas.filter((m) => m.pct < 1 && !m.atrasada).reduce((x, m) => x + m.porMes, 0);
  const barras = barrasDosMeses(p.meses.map(sobraDe));
  const noVermelho = fraseMesesNoVermelho(p.meses.map((m) => ({ key: m.key, sobra: sobraDe(m) })));
  const parcelas = frasesDasParcelas(p.parcelas);
  const metas = dividirMetas(p.metas);
  const colunas = comMedia ? "cp" : "cg";
  // as colunas de números têm a largura do maior número delas (valores grandes não passam por cima do vizinho)
  const fmt = formatoDaTabela(p.meses.flatMap((m) => [m.contas, m.sobraFixo, m.sobraMedia ?? 0]).concat([p.totais.contas, p.totais.sobraFixo, p.totais.sobraMedia ?? 0]));
  const fonteCol = comMedia ? 13.5 : 15;
  const larguras = [
    larguraDaColuna([...p.meses.map((m) => fmt(m.contas)), fmt(p.totais.contas)], fonteCol, comMedia ? 62 : 70),
    larguraDaColuna([...p.meses.map((m) => fmt(m.sobraFixo)), fmt(p.totais.sobraFixo)], fonteCol, comMedia ? 62 : 76),
    larguraDaColuna([...p.meses.map((m) => (m.sobraMedia == null ? "—" : fmt(m.sobraMedia))), p.totais.sobraMedia == null ? "—" : fmt(p.totais.sobraMedia)], fonteCol, 72),
  ];
  const reservaAte = r.falta > 0 ? (!clt && r.prontaMedia) || r.prontaFixo : null;
  // sem nome conhecido (a outra pessoa ainda não disse como quer aparecer), o cartão fica só com "A dois"
  const outroNome = [casa ? casa.nomes[casa.outro] : undefined, casal?.aneis.find((a) => !a.eu)?.nome].find((n) => n && n !== "A outra pessoa");
  const linhasDeMeta = metas.visiveis.length + 1;

  const vazia = contaVazia(ds);
  const convite = (
    <>
      <b className="t">Seu plano começa aqui</b>
      <p>Quando você anotar o que ganha e as suas contas, eu mostro quanto sobra em cada um dos próximos meses e quanto falta para as suas metas.</p>
      <p className="ex">Pode ser do seu jeito, por exemplo: “recebi 2.500 de salário”.</p>
    </>
  );

  // quem acabou de entrar e ainda não anotou nada: o convite ocupa a tela
  if (vazia && p.metas.length === 0 && !doc.dividas?.length && !casa && !casal) {
    return (
      <main className="wrap largo">
        <TopBar titulo="Plano" />
        <div className="pn">
          <section className="pn-card pn-convite pn-tela-vazia" aria-label="Comece pelo primeiro ganho">
            {convite}
            <div className="pn-acoes">
              <AbrirConversa className="btn primary" texto="recebi ">Anotar meu primeiro ganho</AbrirConversa>
              <Folha titulo="Nova meta" className="pn-btn" gatilho="Criar uma meta"><PlanoForm mesAtual={mesAtual} /></Folha>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="wrap largo">
      <TopBar titulo="Plano" />

      <div className="pn">
        <div className="pn-grade duas">
          {/* ainda sem ganhos nem contas (mas já com meta ou contas a dois): o convite no lugar dos meses zerados */}
          {vazia && (
            <section className="pn-card pn-convite pn-meses-vazio" aria-label="Comece pelo primeiro ganho">
              <div className="pn-convite-corpo">
                {convite}
                <AbrirConversa className="btn primary" texto="recebi ">Anotar meu primeiro ganho</AbrirConversa>
              </div>
            </section>
          )}
          {/* os próximos meses: cada mês é uma linha com a sua barra, as contas e a sobra */}
          {!vazia && <section className="pn-card pn-meses" aria-label="Sobra prevista">
            <h2>Sobra prevista{ini && fim ? `, ${mesNome(ini).toLowerCase()} a ${mesNome(fim).toLowerCase()}` : ""}</h2>
            <div className={`pn-big num ${sobraTotal < 0 ? "neg" : ""}`}><Grande v={sobraTotal} /></div>
            <p className="pn-sub">{clt ? "com o salário" : comMedia ? "com a média de ganhos" : "só com o ganho fixo"}, depois das contas{ds.settings.metaGuardar > 0 ? ` e dos ${pct(ds.settings.metaGuardar)} guardados` : ""}</p>

            <div className="pn-mlista num" style={{ ["--n" as string]: p.meses.length + 1, ["--pn-c1" as string]: `${larguras[0]}px`, ["--pn-c2" as string]: `${larguras[1]}px`, ["--pn-c3" as string]: `${larguras[2]}px` }}>
              <div className={`pn-mes h ${colunas}`}>
                <span>Mês</span><span />
                <span>Contas</span>
                <span>{comMedia ? "Só fixo" : "Sobra"}</span>
                {comMedia && <span>Com a média</span>}
              </div>
              {p.meses.map((m, i) => (
                <Link key={m.key} href={`/mes/${m.key}`} className={`pn-mes ${colunas}`}>
                  <span>{mesNome(m.key)}</span>
                  <span className="tr" aria-hidden="true"><i className={barras[i].negativa ? "neg" : undefined} style={{ width: `${barras[i].largura}%` }} /></span>
                  <span className="c"><N f={fmt} v={m.contas} /></span>
                  <span className={m.sobraFixo < 0 ? "neg" : undefined}><N f={fmt} v={m.sobraFixo} /></span>
                  {comMedia && <span className={m.sobraMedia != null && m.sobraMedia < 0 ? "neg" : undefined}>{m.sobraMedia == null ? "—" : <N f={fmt} v={m.sobraMedia} />}</span>}
                </Link>
              ))}
              <div className={`pn-mes t ${colunas}`}>
                <span>Total</span><span />
                <span className="c"><N f={fmt} v={p.totais.contas} /></span>
                <span className={p.totais.sobraFixo < 0 ? "neg" : undefined}><N f={fmt} v={p.totais.sobraFixo} /></span>
                {comMedia && <span className={p.totais.sobraMedia != null && p.totais.sobraMedia < 0 ? "neg" : undefined}>{p.totais.sobraMedia == null ? "—" : <N f={fmt} v={p.totais.sobraMedia} />}</span>}
              </div>
            </div>

            <div className="pn-pe-card">
              {noVermelho && <p className="pn-aviso falta">{noVermelho} Toque no mês para ver o que pesa nele.</p>}
              {parcelas.frases.length > 0 && (
                <p className="pn-aviso">
                  {parcelas.frases.map((f) => (
                    <span key={`${f.conta}-${f.acaba}`}><b>{f.conta}</b> acaba em {f.acaba}. A partir de {f.libera} sobram <b><Valor texto={f.valor} /></b> a mais por mês.</span>
                  ))}
                  {parcelas.resto > 0 && <span>E mais {parcelas.resto} {parcelas.resto === 1 ? "parcela acaba" : "parcelas acabam"} em até um ano: <Link href="/contas">ver em Contas fixas</Link>.</span>}
                </p>
              )}
              <div className="pn-acoes">
                <Link href="/plano/meses" className="pn-btn">Ver conta por conta</Link>
                <Folha titulo="E se eu tiver um gasto novo?" className="pn-btn" gatilho="E se eu tiver um gasto novo?">
                  <p className="pn-folha-sub">Um gasto novo por mês, só para ver como ficam os meses. Não grava nada.</p>
                  <Simulador meses={p.meses} clt={clt} />
                </Folha>
              </div>
            </div>
          </section>}

          <div className="pn-col">
            {/* só para quem tem dívida anotada: quando acaba e por onde começar */}
            {!!doc.dividas?.length && <SairDoVermelho ctx={contextoDoCoordenador(doc, ds, c, hojeISO())} pagas={doc.dividasPagas} agora={Date.parse(hojeISO())} />}
            {/* o que já tem dono e está fora do livre: "a comissão é para a viagem" */}
            <CartaoSeparado xs={separados(c)} />
            {/* as metas: cada uma com o anel, o que falta, quanto guardar por mês e até quando */}
            <section className="pn-card pn-metas" aria-label="Minhas metas">
              <h2>Quanto falta para as minhas metas{porMesPlanos > 0.004 && <span>guardar <V v={porMesPlanos} /> por mês</span>}</h2>
              <div className={`pn-rows ${p.metas.length ? "estica" : "borda-baixo"}`} style={{ ["--n" as string]: linhasDeMeta }}>
                {metas.visiveis.map((m) => <LinhaMeta key={m.id} m={m} mesAtual={mesAtual} guardarPct={ds.settings.metaGuardar} />)}
                <Folha
                  titulo="Reserva de emergência"
                  className="pn-row pn-meta"
                  gatilho={
                    <>
                      <span className="pn-anel"><Anel pct={r.pct ?? 0} size={40} grossura={5} cor="var(--accent)" /></span>
                      <span className="pn-nome">
                        Reserva de emergência
                        <small>
                          {r.meta <= 0.004 ? "aparece quando você cadastrar suas contas" : r.falta <= 0 ? "já está pronta" : <><span className="pn-nq">falta <V v={r.falta} /></span><span className="pn-sep"> · </span><span className="pn-q">{ds.settings.mesesReserva} meses de contas</span></>}
                        </small>
                      </span>
                      <span className="pn-v">
                        <b className="num">{r.pct == null ? "—" : pct(r.pct)}</b>
                        {reservaAte && <small>até {curto(reservaAte)}</small>}
                      </span>
                      <IconChevR />
                    </>
                  }
                >
                  <p className="pn-folha-sub">É tudo o que você já guardou, comparado com {ds.settings.mesesReserva} meses das suas contas. Serve para um aperto: ficar sem trabalho, um conserto, uma doença.</p>
                  <div className="folha-info num">
                    <div><span className="muted">Já guardado</span><V v={r.atual} /></div>
                    <div><span className="muted">{ds.settings.mesesReserva} meses de contas</span><V v={r.meta} /></div>
                    {r.falta > 0 && <div><span className="muted">Falta</span><b><V v={r.falta} /></b></div>}
                    {r.falta > 0 && !clt && r.prontaMedia && <div><span className="muted">Pronta com a média de ganhos</span><span>{curto(r.prontaMedia)}</span></div>}
                    {r.falta > 0 && <div><span className="muted">Pronta {clt ? "com o salário" : "só com o ganho fixo"}</span><span>{r.prontaFixo ? curto(r.prontaFixo) : "cadastre o ganho fixo"}</span></div>}
                  </div>
                </Folha>
              </div>
              {metas.resto.length > 0 && (
                <details className="pn-mais">
                  <summary>Ver todas as metas ({p.metas.length})</summary>
                  <div className="pn-rows">
                    {metas.resto.map((m) => <LinhaMeta key={m.id} m={m} mesAtual={mesAtual} guardarPct={ds.settings.metaGuardar} />)}
                  </div>
                </details>
              )}
              {p.metas.length === 0 ? (
                <div className="pn-convite dentro">
                  <b className="t">Quer juntar para alguma coisa?</b>
                  <p>Diga o valor e o prazo. O app mostra quanto guardar por mês e acompanha com você.</p>
                  <p className="ex">Por exemplo: Morar só, R$ 20.000 em 6 meses.</p>
                  <Folha titulo="Nova meta" className="btn primary" gatilho="Criar minha primeira meta"><PlanoForm mesAtual={mesAtual} /></Folha>
                </div>
              ) : (
                <div className="pn-fim"><Folha titulo="Nova meta" className="pn-btn cheio" gatilho="+ Nova meta"><PlanoForm mesAtual={mesAtual} /></Folha></div>
              )}
            </section>

            {/* só para quem divide contas da casa ou tem uma meta a dois */}
            {(casa || casal) && (
              <section className="pn-card pn-adois" aria-label="A dois">
                <h2>A dois{outroNome && <span>com {outroNome}</span>}</h2>
                <div className="pn-rows">
                  {casa && (
                    <Link href="/a-dois" className="pn-row pn-meta">
                      <span className="sec-ic casa" aria-hidden="true"><IconCasa /></span>
                      <span className="pn-nome">Contas da casa<small>{casa.deve ? (casa.deve.de === casa.eu ? (casa.nomes[casa.deve.para] ? `você deve a ${casa.nomes[casa.deve.para]}` : "você deve à outra pessoa") : `${casa.nomes[casa.deve.de] ?? "A outra pessoa"} deve a você`) : "tudo acertado"}</small></span>
                      <span className="pn-v">{casa.deve && <b className="num"><V v={casa.deve.valor} /></b>}</span>
                      <IconChevR />
                    </Link>
                  )}
                  {casal && (
                    <Link href="/a-dois" className="pn-row pn-meta">
                      <span className="pn-anel fixo"><AnelPartes size={40} grossura={5} rotulo={`Juntos: ${pct(casal.pct)}`} partes={[...casal.aneis].sort((a, b) => Number(b.eu) - Number(a.eu)).map((a) => ({ pct: a.pct, cor: a.eu ? CORES_CASAL.eu : CORES_CASAL.outro }))} /></span>
                      <span className="pn-nome">{casal.meta.nome}<small>{casal.eu.inicial == null ? "informe quanto você já tem" : <>{money(casal.meta.alvo)} até {curto(casal.meta.prazo)}</>}</small></span>
                      <span className="pn-v"><b className="num">{pct(casal.pct)}</b><small>juntos</small></span>
                      <IconChevR />
                    </Link>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
