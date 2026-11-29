import Link from "next/link";
import { receiveIncomeAction, saveLimiteAction, startMonthAction, toggleBillAction, toggleRecurringAction } from "@/app/actions";
import { addMonths, monthKeyOf, monthLabel, monthShort } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { Folha } from "./Folha";
import { BillAdd, BillEdit, GuardadoEdit, IncomeEdit, Tick } from "./forms";
import { IconChevL, IconChevR, IconWhats } from "./icons";
import { TopBar } from "./TopBar";
import { Chip, M, StatusGanhoChip } from "./ui";
import { Valor } from "./Valor";

const MES = (label: string) => label.split(" ")[0];
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** O número grande: "R$" e os centavos menores, escondível pelo olho. */
function Grande({ v }: { v: number }) {
  const t = money(v);
  const p = t.match(/^(-?)R\$[\s\u00a0]?(-?[\d.]+)(,\d{2})$/);
  if (!p) return <Valor texto={t} />;
  return (
    <span className="valor">
      <span className="v-on"><span className="cur">R$</span>{p[1]}{p[2]}<span className="dec">{p[3]}</span></span>
      <span className="v-off" aria-label="valor escondido"><span className="cur">R$</span>••••</span>
    </span>
  );
}

/** Aba Mês: um painel e as tabelas da planilha (Ganhos, Contas, No cartão), cada uma com total. */
export async function MesView({ mes }: { mes: string }) {
  const { doc, ds, c } = await getComputed();
  const hoje = c.today;
  const atual = monthKeyOf(hoje);
  const m = c.months.find((v) => v.key === mes);
  const prev = addMonths(mes, -1);
  const next = addMonths(mes, 1);
  const href = (k: string) => (k === atual ? "/" : `/mes/${k}`);

  const topo = (
    <TopBar>
      <Link href={href(prev)} className="mes-nav" aria-label={`Ir para ${monthLabel(prev).toLowerCase()}`}><IconChevL /><span>{MES(monthLabel(prev))}</span></Link>
      <Link href={href(next)} className="mes-nav" aria-label={`Ir para ${monthLabel(next).toLowerCase()}`}><span>{MES(monthLabel(next))}</span><IconChevR /></Link>
      {mes !== atual && <Link href="/" className="mes-nav hoje">Hoje</Link>}
    </TopBar>
  );

  if (!m) {
    return (
      <>
        {topo}
        <header className="a-head">
          <div>
            <div className="eyb">A começar</div>
            <h1>{MES(monthLabel(mes))} <span>{mes.slice(0, 4)}</span></h1>
            <div className="sub">Este mês ainda não começou no app.</div>
          </div>
        </header>
        <form action={startMonthAction} className="a-box">
          <input type="hidden" name="month" value={mes} />
          <p style={{ margin: 0 }}>Ao começar, o app já coloca o ganho fixo e as parcelas e contas fixas deste mês. O que vem pela frente também aparece na aba Plano.</p>
          <button className="btn primary">Começar {monthLabel(mes).toLowerCase()}</button>
        </form>
      </>
    );
  }

  const s = ds.settings;
  const guardado = m.guardado ?? 0;
  const diasParaFim = Math.round((Date.parse(m.last) - Date.parse(hoje)) / 86400000);
  const guardarChip =
    m.guardadoPct != null && m.guardadoPct >= 1 ? <Chip tone="good">Feito</Chip>
    : m.status === "finalizado" && m.guardadoPrevisto > 0 ? <Chip tone="bad">Faltou</Chip>
    : m.status === "aberto" && diasParaFim <= 5 ? <Chip tone="warn">{diasParaFim <= 0 ? "Hoje" : diasParaFim === 1 ? "Falta 1 dia" : `Faltam ${diasParaFim} dias`}</Chip>
    : null;
  const totalAvulsas = m.avulsas.reduce((a, b) => a + b.valor, 0);
  const vs = m.comparativo;

  return (
    <>
      {topo}
      <header className="a-head">
        <div>
          <div className="eyb">
            {m.status === "aberto" ? "Em aberto" : m.status === "finalizado" ? "Mês fechado" : "A começar"}
            {" · "}
            {m.status === "aberto"
              ? m.diasUteisRestantes === 0 ? "nenhum dia útil restante" : `${m.diasUteisRestantes} ${m.diasUteisRestantes === 1 ? "dia útil restante" : "dias úteis restantes"}`
              : `${m.diasUteis} dias úteis`}
          </div>
          <h1>{MES(m.label)} <span>{m.key.slice(0, 4)}</span></h1>
        </div>
      </header>

      {/* Painel */}
      <section className="painel">
        <div className="hero2">
          <div className="l">Gaste como quiser</div>
          <div className={`v num ${m.gasteComoQuiser < 0 ? "neg" : ""}`}><Grande v={m.gasteComoQuiser} /></div>
          <div className="s">{m.status === "finalizado" ? "O que sobrou no mês, depois das contas e do guardado." : `Sobra até ${ddmm(m.last)}, depois das contas e do guardado.`}</div>
        </div>
        <div className="kpis num">
          <div><span className="l">Recebido</span><span className="v"><Valor texto={money(m.recebido, { dash: true })} /></span></div>
          <div><span className="l">A receber</span><span className="v"><Valor texto={money(m.aReceber, { dash: true })} /></span></div>
          <div><span className="l">Pago</span><span className="v"><Valor texto={money(m.pago, { dash: true })} /></span></div>
          <div><span className="l">A pagar</span><span className={`v ${m.aPagar > 0.004 ? "neg" : ""}`}><Valor texto={money(m.aPagar, { dash: true })} /></span></div>
        </div>
        <div className="grupo">
          <div className="a-line">
            <span>Meta do mês<span className="sub"><M v={m.precisoGanhar} /> para guardar {pct(s.metaGuardar)}</span></span>
            {m.metaBatida ? (
              <Chip tone="good">Batida</Chip>
            ) : (
              <span className="small muted">faltam <M v={m.precisoGanhar - m.ganhos} />{m.precisoPorDiaUtil != null && m.status === "aberto" ? <> · <M v={m.precisoPorDiaUtil} />/dia útil</> : null}</span>
            )}
          </div>
          <Folha
            titulo={`Guardado em ${m.label.toLowerCase()}`}
            className="a-line"
            rotulo="Editar o guardado do mês"
            gatilho={
              <>
                <span>
                  {m.status === "finalizado" ? "Guardado" : `Guardar até ${ddmm(m.last)}`}
                  <span className="sub"><Valor texto={money(guardado)} /> de <M v={m.guardadoPrevisto} /></span>
                </span>
                {guardarChip ?? <span className="seta" aria-hidden="true">›</span>}
              </>
            }
          >
            <GuardadoEdit month={m.key} guardado={m.guardado} />
            <div className="folha-info num">
              <div><span className="muted">Meta ({pct(s.metaGuardar)} dos ganhos)</span><M v={m.guardadoPrevisto} /></div>
              <div><span className="muted">Guardado acumulado</span><M v={m.guardadoAcumulado} /></div>
              <div><span className="muted">Média por mês · {m.mesesComGuardado} {m.mesesComGuardado === 1 ? "mês" : "meses"}</span><M v={m.mediaGuardada} /></div>
              <div><span className="muted">Projeção em 6 meses</span><M v={m.projecao6} /></div>
            </div>
            <div className="a-note">Também dá para mandar “guardei 1000” no WhatsApp.</div>
          </Folha>
        </div>
      </section>

      <div className="mes-cols">
      {/* Contas */}
      <section className="a-sec">
        <div className="a-h">Contas <span>toque no círculo para pagar</span></div>
        <div className="a-tbl num">
          <div className="a-tr h cc"><span /><span className="cc-h"><span>Conta</span><span className="r">Parc.</span><span className="r">Valor</span></span></div>
          {m.recorrentes.map((r) => (
            <div className={`a-tr cc ${r.pago ? "feito" : ""}`} key={`r${r.recurring.id}`}>
              <form action={toggleRecurringAction}>
                <input type="hidden" name="id" value={r.recurring.id} />
                <input type="hidden" name="month" value={m.key} />
                <input type="hidden" name="pago" value={r.pago ? "0" : "1"} />
                <Tick on={r.pago} label={r.pago ? `Desmarcar ${r.recurring.conta}` : `Marcar ${r.recurring.conta} como paga`} />
              </form>
              <Folha
                titulo={r.recurring.conta}
                className="a-hit"
                gatilho={
                  <>
                    <span className="nome">
                      {r.recurring.conta}
                      {(r.status === "Vencida" || r.recurring.dia) && (
                        <span className="sub">{r.status === "Vencida" ? <span className="neg">vencida</span> : `vence dia ${r.recurring.dia}`}</span>
                      )}
                    </span>
                    <span className="r">{r.parcela}</span>
                    <span className="r"><Valor texto={money(r.valor)} /></span>
                  </>
                }
              >
                <div className="folha-info num">
                  <div><span className="muted">Tipo</span><span>{r.recurring.tipo === "Parcela" ? `Parcela ${r.parcela}` : "Conta fixa todo mês"}</span></div>
                  <div><span className="muted">Valor</span><M v={r.valor} /></div>
                  <div><span className="muted">Vencimento</span><span>{r.recurring.dia ? `dia ${r.recurring.dia}` : "sem dia"}</span></div>
                  <div><span className="muted">Neste mês</span><span>{r.pago ? "Paga" : r.status}</span></div>
                </div>
                <Link href="/contas" className="btn block">Editar em Contas fixas e parcelas</Link>
              </Folha>
            </div>
          ))}
          {m.avulsas.map((b) => (
            <div className={`a-tr cc ${b.pago ? "feito" : ""}`} key={`b${b.id}`}>
              <form action={toggleBillAction}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="pago" value={b.pago ? "0" : "1"} />
                <Tick on={b.pago} label={b.pago ? `Desmarcar ${b.conta}` : `Marcar ${b.conta} como paga`} />
              </form>
              <Folha
                titulo={b.conta}
                className="a-hit"
                gatilho={
                  <>
                    <span className="nome">
                      {b.conta} {b.origem === "whatsapp" && <IconWhats />}
                      {(b.dia || b.status === "Vencida") && (
                        <span className="sub">{b.status === "Vencida" ? <span className="neg">vencida</span> : b.pago ? `dia ${b.dia}` : `vence dia ${b.dia}`}</span>
                      )}
                    </span>
                    <span className="r">—</span>
                    <span className="r"><Valor texto={money(b.valor)} /></span>
                  </>
                }
              >
                <BillEdit b={b} />
              </Folha>
            </div>
          ))}
          <Folha titulo="Nova conta ou gasto" className="a-tr a-add" gatilho={<span className="nome">+ Adicionar conta ou gasto</span>}>
            <BillAdd month={m.key} hoje={hoje} />
          </Folha>
          <div className="a-tr t ci"><span>Pago</span><span className="r"><Valor texto={money(m.pago)} /></span></div>
          <div className="a-tr t ci"><span>A pagar</span><span className={`r ${m.aPagar > 0.004 ? "neg" : ""}`}><Valor texto={money(m.aPagar)} /></span></div>
        </div>
        {totalAvulsas > 0 && m.recorrentes.length > 0 && <div className="a-note">Total de contas no mês: <M v={m.contas} /></div>}
      </section>

      {/* Ganhos */}
      <section className="a-sec">
        <div className="a-h">Ganhos <span><M v={m.ganhos} /></span></div>
        <div className="a-tbl num">
          <div className="a-tr h cg"><span>Ganho</span><span className="r">Valor</span><span className="r">Status</span></div>
          {m.incomes.map((i) => (
            <Folha
              key={i.id}
              titulo={i.descricao}
              className={`a-tr cg ${i.status === "Recebido" ? "feito" : ""}`}
              gatilho={
                <>
                  <span className="nome">
                    {i.descricao}
                    {i.valorSistema != null && <span className="sub">contrato <Valor texto={money(i.valorSistema)} /></span>}
                    {i.status === "Parcial" && <span className="sub">recebeu <Valor texto={money(i.recebido)} /></span>}
                  </span>
                  <span className="r"><Valor texto={money(i.ganho, { dash: true })} /></span>
                  <StatusGanhoChip s={i.status} />
                </>
              }
            >
              {i.status !== "Recebido" && i.ganho > 0 && (
                <form action={receiveIncomeAction}>
                  <input type="hidden" name="id" value={i.id} />
                  <button className="btn primary block">Marcar como recebido</button>
                </form>
              )}
              <IncomeEdit i={i} month={m.key} />
            </Folha>
          ))}
          <Folha titulo="Novo ganho" className="a-tr cg a-add" gatilho={<span className="nome">+ Adicionar ganho</span>}>
            <IncomeEdit month={m.key} />
          </Folha>
          <div className="a-tr t cg"><span>Total</span><span className="r"><Valor texto={money(m.ganhos)} /></span><span /></div>
        </div>
      </section>

      {/* No cartão */}
      {m.comprasCartao.length > 0 && (
        <section className="a-sec">
          <div className="a-h">No cartão <span>vão para a fatura</span></div>
          <div className="a-tbl num">
            <div className="a-tr h cx"><span>Compra</span><span className="r">Dia</span><span className="r">Valor</span></div>
            {m.comprasCartao.map((b) => (
              <Folha
                key={b.id}
                titulo={b.conta}
                className="a-tr cx"
                gatilho={
                  <>
                    <span className="nome">{b.conta} {b.origem === "whatsapp" && <IconWhats />}</span>
                    <span className="r">{b.dia ?? "—"}</span>
                    <span className="r"><Valor texto={money(b.valor)} /></span>
                  </>
                }
              >
                <BillEdit b={b} />
              </Folha>
            ))}
            <div className="a-tr t cx"><span>Total</span><span /><span className="r"><Valor texto={money(m.totalCartao)} /></span></div>
          </div>
          <div className="a-note">Não somam nas contas do mês para não contar duas vezes: o valor entra quando a fatura do cartão for lançada.</div>
        </section>
      )}

      {/* Por categoria */}
      {m.porCategoria.length > 0 && (
        <section className="a-sec">
          <div className="a-h">Por categoria <span>toque para pôr um limite</span></div>
          <div className="a-tbl num">
            <div className="a-tr h cg"><span>Categoria</span><span className="r">Valor</span><span className="r">Limite</span></div>
            {m.porCategoria.map((g) => {
              const lim = doc.limites[g.categoria];
              const r = lim ? g.total / lim : null;
              return (
                <Folha
                  key={g.categoria}
                  titulo={g.categoria}
                  className="a-tr cg"
                  gatilho={
                    <>
                      <span className="nome">
                        {g.categoria}
                        <span className="sub">
                          {lim ? <span className="mono">{"█".repeat(Math.min(10, Math.round((r ?? 0) * 10)))}{"░".repeat(Math.max(0, 10 - Math.round((r ?? 0) * 10)))}</span> : `${g.itens.length} ${g.itens.length === 1 ? "item" : "itens"}`}
                        </span>
                      </span>
                      <span className="r"><Valor texto={money(g.total)} /></span>
                      {lim ? (
                        <Chip tone={r! >= 1 ? "bad" : r! >= 0.8 ? "warn" : "good"}>{pct(r)}</Chip>
                      ) : (
                        <span className="r muted small">—</span>
                      )}
                    </>
                  }
                >
                  <div className="a-tbl num">
                    {g.itens.map((x, i) => (
                      <div className="a-tr ci" key={i}><span className="nome">{x.nome}{x.cartao && <span className="sub">no cartão</span>}</span><span className="r"><Valor texto={money(x.valor)} /></span></div>
                    ))}
                    <div className="a-tr t ci"><span>Total</span><span className="r"><Valor texto={money(g.total)} /></span></div>
                  </div>
                  <form action={saveLimiteAction} className="row">
                    <input type="hidden" name="categoria" value={g.categoria} />
                    <label className="field grow">
                      <span>Limite por mês para {g.categoria}</span>
                      <input className="input" name="limite" inputMode="decimal" defaultValue={lim ? String(lim).replace(".", ",") : ""} placeholder="vazio = sem limite" />
                    </label>
                    <button className="btn primary" style={{ alignSelf: "end" }}>Salvar</button>
                  </form>
                  <div className="a-note">O app avisa no celular quando chegar em 80% e quando passar do limite. Para mudar a categoria de um gasto, toque nele na tabela de Contas.</div>
                </Folha>
              );
            })}
          </div>
          <div className="a-note">Inclui as compras no cartão; a fatura do cartão aparece como categoria própria.</div>
        </section>
      )}

      {/* Números do mês */}
      <details className="a-sec dobra">
        <summary className="a-h">Números do mês <span className="seta" aria-hidden="true">›</span></summary>
        <div className="a-tbl num">
          <div className="a-tr ci"><span>Contas do mês</span><span className="r"><M v={m.contas} /></span></div>
          <div className="a-tr ci"><span>Restante previsto (ganhos − contas)</span><span className={`r ${m.restantePrevisto < 0 ? "neg" : ""}`}><M v={m.restantePrevisto} /></span></div>
          <div className="a-tr ci"><span>Ganho por dia útil</span><span className="r"><M v={m.ganhoPorDiaUtil} /></span></div>
          <div className="a-tr ci"><span>Contratos fechados</span><span className="r"><M v={m.contratosFechados} dash /></span></div>
          {vs && (
            <div className="a-tr ci">
              <span>Comparado a {monthShort(prev).split("/")[0].toLowerCase()}</span>
              <span className="r small">ganhos {pct(vs.ganhos.variacao, 1, true)} · contas {pct(vs.contas.variacao, 1, true)}</span>
            </div>
          )}
        </div>
      </details>
      </div>
    </>
  );
}

