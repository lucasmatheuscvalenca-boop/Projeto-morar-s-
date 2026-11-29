import Link from "next/link";
import { notFound } from "next/navigation";
import {
  addBillAction, deleteBillAction, deleteIncomeAction, receiveIncomeAction, saveBillAction, saveGuardadoAction,
  saveIncomeAction, toggleBillAction, toggleRecurringAction,
} from "@/app/actions";
import { IconCheck, IconWhats } from "@/components/icons";
import { Bar, Chip, M, Section, Stat, StatusContaChip, StatusGanhoChip, StatusMesChip, TipoGanhoChip } from "@/components/ui";
import { addMonths, isMonthKey, monthLabel, monthShort, todayISO } from "@/lib/dates";
import { STATUS_GANHO, TIPOS_GANHO, type Comparacao, type IncomeView } from "@/lib/finance";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

function Tick({ on, label }: { on: boolean; label: string }) {
  return (
    <button className={`tick ${on ? "on" : ""}`} aria-label={label} aria-pressed={on}>
      {on && <IconCheck />}
    </button>
  );
}

const fmtInput = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

function IncomeEdit({ i, month }: { i?: IncomeView; month: string }) {
  return (
    <form action={saveIncomeAction} className="edit">
      {i && <input type="hidden" name="id" value={i.id} />}
      <input type="hidden" name="month" value={month} />
      {i?.auto && <input type="hidden" name="auto" value="1" />}
      {i?.auto ? (
        <div className="small muted" style={{ paddingTop: 8 }}>Valor calculado sozinho: o que ficou a receber no mês anterior, depois do dia 15.</div>
      ) : (
        <div className="fields">
          <label className="field full"><span>Descrição</span><input className="input" name="descricao" defaultValue={i?.descricao} required /></label>
          <label className="field"><span>Tipo</span>
            <select className="input" name="tipo" defaultValue={i?.tipo ?? "Comissão"}>
              {TIPOS_GANHO.filter((t) => t !== "Saldo anterior").map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="field"><span>Valor do sistema</span><input className="input" name="valorSistema" inputMode="decimal" defaultValue={fmtInput(i?.valorSistema)} placeholder="contrato" /></label>
          <label className="field"><span>Ganho manual</span><input className="input" name="ganhoManual" inputMode="decimal" defaultValue={fmtInput(i?.ganhoManual)} placeholder="vazio = 10%" /></label>
        </div>
      )}
      <div className="fields">
        <label className="field"><span>Status</span>
          <select className="input" name="status" defaultValue={i?.status ?? "Pendente"}>
            {STATUS_GANHO.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="field"><span>Valor recebido (parcial)</span><input className="input" name="valorRecebido" inputMode="decimal" defaultValue={fmtInput(i?.valorRecebido)} /></label>
        <label className="field full"><span>Observações</span><input className="input" name="obs" defaultValue={i?.obs ?? ""} /></label>
      </div>
      <div className="btns">
        <button className="btn primary small">{i ? "Salvar" : "Adicionar ganho"}</button>
        {i && !i.auto && <button className="btn small danger" formAction={deleteIncomeAction}>Excluir</button>}
      </div>
    </form>
  );
}

function Compare({ titulo, c }: { titulo: string; c: Comparacao }) {
  const max = Math.max(c.antes, c.agora, 1);
  return (
    <div className="item" style={{ display: "block" }}>
      <div className="row between">
        <div className="title">{titulo}</div>
        <Chip tone={c.variacao == null ? "" : (titulo === "Contas" ? c.variacao <= 0 : c.variacao >= 0) ? "good" : "bad"}>{pct(c.variacao, 1, true)}</Chip>
      </div>
      <div className="row small" style={{ marginTop: 6 }}><span className="muted" style={{ width: 92 }}>Mês anterior</span><div className="grow"><Bar value={c.antes / max} tone="warn" /></div><span className="num" style={{ width: 96, textAlign: "right" }}>{money(c.antes, { dash: true })}</span></div>
      <div className="row small" style={{ marginTop: 4 }}><span className="muted" style={{ width: 92 }}>Este mês</span><div className="grow"><Bar value={c.agora / max} /></div><span className="num" style={{ width: 96, textAlign: "right" }}>{money(c.agora, { dash: true })}</span></div>
    </div>
  );
}

export default async function Mes({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isMonthKey(key)) notFound();
  const { ds, c } = await getComputed();
  const m = c.months.find((v) => v.key === key);
  const prevKey = addMonths(key, -1);
  const nextKey = addMonths(key, 1);
  const hasPrev = c.months.some((v) => v.key === prevKey);
  const hasNext = c.months.some((v) => v.key === nextKey);

  if (!m) {
    return (
      <main className="wrap">
        <header className="top"><h1>{monthLabel(key)}</h1></header>
        <div className="card">Este mês ainda não foi criado. Crie pela tela Início.</div>
      </main>
    );
  }
  const today = todayISO();
  const defaultDate = today.startsWith(key) ? today : `${key}-01`;
  const guardadoBar = m.guardadoPct == null ? 0 : Math.min(1.25, m.guardadoPct) / 1.25;

  return (
    <main className="wrap">
      <nav className="monthnav" aria-label="Meses">
        <Link href={`/mes/${prevKey}`} className={hasPrev ? "" : "disabled"}>← {monthShort(prevKey)}</Link>
        <Link href="/" className="small muted">← Início</Link>
        <Link href={`/mes/${nextKey}`} className={hasNext ? "" : "disabled"}>{monthShort(nextKey)} →</Link>
      </nav>

      <header className="top">
        <div>
          <h1>{m.label}</h1>
          <div className="sub small muted">
            {m.diasUteis} dias úteis{m.status === "aberto" ? ` · ${m.diasUteisRestantes} ${m.diasUteisRestantes === 1 ? "restante" : "restantes"}` : ""}
          </div>
        </div>
        <StatusMesChip s={m.status} />
      </header>

      <div className={`card hero ${m.gasteComoQuiser < 0 ? "negativo" : ""}`}>
        <div className="label">Gaste como quiser</div>
        <div className="big num">{money(m.gasteComoQuiser)}</div>
        <div className="sub">Restante {money(m.restante)} − guardado {money(m.guardado ?? 0)}</div>
        <div className="minis">
          <div><div className="label">Recebido</div><div className="value num">{money(m.recebido)}</div></div>
          <div><div className="label">A receber</div><div className="value num">{money(m.aReceber)}</div></div>
          <div><div className="label">Pago</div><div className="value num">{money(m.pago)}</div></div>
          <div><div className="label">A pagar</div><div className="value num">{money(m.aPagar)}</div></div>
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 12 }}>
        <Stat label="Ganhos do mês" hint={`${money(m.ganhoPorDiaUtil)} por dia útil`}><M v={m.ganhos} /></Stat>
        <Stat label="Preciso ganhar" tone={m.metaBatida ? "good" : undefined} hint={m.metaBatida ? "✅ Meta batida" : `${money(m.precisoPorDiaUtil)} por dia útil`}><M v={m.precisoGanhar} /></Stat>
        <Stat label="Contas do mês" hint={`A pagar: ${money(m.aPagar)}`}><M v={m.contas} /></Stat>
        <Stat label="Restante previsto" hint="ganhos − contas" tone={m.restantePrevisto < 0 ? "bad" : undefined}><M v={m.restantePrevisto} /></Stat>
        <Stat label="Contratos fechados"><M v={m.contratosFechados} dash /></Stat>
        <div className="card stat">
          <div className="label">Reserva de emergência</div>
          <div className="value">{pct(m.reservaPct)}</div>
          <div style={{ marginTop: 6 }}><Bar value={m.reservaPct} tone="good" /></div>
        </div>
      </div>

      <Section title="Guardado" aside={`meta: ${pct(ds.settings.metaGuardar)} dos ganhos`}>
        <div className="card stack">
          <form action={saveGuardadoAction} className="row">
            <input type="hidden" name="month" value={m.key} />
            <label className="field grow">
              <span>Guardado este mês</span>
              <input className="input" name="guardado" inputMode="decimal" defaultValue={fmtInput(m.guardado)} placeholder="0,00" />
            </label>
            <button className="btn primary" style={{ alignSelf: "end" }}>Salvar</button>
          </form>
          <div>
            <div className="row between small"><span className="muted">Previsto ({pct(ds.settings.metaGuardar)})</span><span><M v={m.guardadoPrevisto} /> · {pct(m.guardadoPct)}</span></div>
            <div style={{ marginTop: 6 }}><Bar value={guardadoBar} mark={1 / 1.25} tone={m.guardadoPct != null && m.guardadoPct >= 1 ? "good" : ""} /></div>
          </div>
          <div className="row between small"><span className="muted">Guardado acumulado</span><M v={m.guardadoAcumulado} /></div>
          <div className="row between small"><span className="muted">Média guardada por mês · {m.mesesComGuardado} {m.mesesComGuardado === 1 ? "mês" : "meses"}</span><M v={m.mediaGuardada} /></div>
          <div className="row between small"><span className="muted">Projeção em 6 meses</span><M v={m.projecao6} /></div>
        </div>
      </Section>

      <Section title="Ganhos" aside={money(m.ganhos)}>
        <div className="list">
          {m.incomes.length === 0 && <div className="empty">Nenhum ganho neste mês.</div>}
          {m.incomes.map((i) => (
            <details key={i.id}>
              <summary>
                <div className={`item ${i.status === "Recebido" ? "done" : ""}`}>
                  <div className="grow">
                    <div className="title ellipsis">{i.descricao}</div>
                    <div className="meta row" style={{ gap: 6, flexWrap: "wrap" }}>
                      <TipoGanhoChip t={i.tipo} />
                      {i.valorSistema != null && <span>contrato {money(i.valorSistema)}</span>}
                      {i.status === "Parcial" && <span>recebeu {money(i.recebido)}</span>}
                    </div>
                    {i.obs && <div className="meta">{i.obs}</div>}
                  </div>
                  <div className="right">
                    <div className="num" style={{ fontWeight: 650 }}>{money(i.ganho, { dash: true })}</div>
                    <StatusGanhoChip s={i.status} />
                  </div>
                </div>
              </summary>
              {i.status !== "Recebido" && i.ganho > 0 && (
                <form action={receiveIncomeAction} className="edit" style={{ paddingTop: 10, paddingBottom: 0 }}>
                  <input type="hidden" name="id" value={i.id} />
                  <button className="btn small">✓ Marcar como recebido</button>
                </form>
              )}
              <IncomeEdit i={i} month={m.key} />
            </details>
          ))}
          <details>
            <summary><div className="item"><span className="linkbtn">+ Adicionar ganho</span></div></summary>
            <IncomeEdit month={m.key} />
          </details>
          <div className="total"><span>Recebido <M v={m.recebido} /></span><span>A receber <M v={m.aReceber} /></span></div>
        </div>
      </Section>

      <Section title="Parcelas e contas fixas" aside={<Link className="linkbtn" href="/contas">editar</Link>}>
        <div className="list" id="contas">
          {m.recorrentes.length === 0 && <div className="empty">Nenhuma parcela ou conta fixa neste mês.</div>}
          {m.recorrentes.map((r) => (
            <div className={`item ${r.pago ? "done" : ""}`} key={r.recurring.id}>
              <form action={toggleRecurringAction}>
                <input type="hidden" name="id" value={r.recurring.id} />
                <input type="hidden" name="month" value={m.key} />
                <input type="hidden" name="pago" value={r.pago ? "0" : "1"} />
                <Tick on={r.pago} label={r.pago ? `Desmarcar ${r.recurring.conta}` : `Marcar ${r.recurring.conta} como paga`} />
              </form>
              <div className="grow">
                <div className="title ellipsis">{r.recurring.conta}</div>
                <div className="meta">{r.recurring.tipo}{r.parcela !== "—" ? ` · ${r.parcela}` : ""}{r.recurring.dia ? ` · dia ${r.recurring.dia}` : ""}</div>
              </div>
              <div className="right">
                <M v={r.valor} />
                <div><StatusContaChip s={r.status} /></div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Contas avulsas e gastos" aside={money(m.avulsas.reduce((s, b) => s + b.valor, 0))}>
        <div className="list">
          {m.avulsas.length === 0 && <div className="empty">Nada por aqui ainda.</div>}
          {m.avulsas.map((b) => (
            <div className="xrow" key={b.id}>
            <form action={toggleBillAction} className="xtick">
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="pago" value={b.pago ? "0" : "1"} />
              <Tick on={b.pago} label={b.pago ? `Desmarcar ${b.conta}` : `Marcar ${b.conta} como paga`} />
            </form>
            <details className="grow">
              <summary>
                <div className={`item ${b.pago ? "done" : ""}`}>
                  <div className="grow">
                    <div className="title ellipsis">{b.conta} {b.origem === "whatsapp" && <IconWhats />}</div>
                    <div className="meta">{b.tipo}{b.dia ? ` · dia ${b.dia}` : ""}</div>
                  </div>
                  <div className="right">
                    <M v={b.valor} />
                    <div><StatusContaChip s={b.status} /></div>
                  </div>
                </div>
              </summary>
              <form action={saveBillAction} className="edit">
                <input type="hidden" name="id" value={b.id} />
                <div className="fields">
                  <label className="field full"><span>Conta</span><input className="input" name="conta" defaultValue={b.conta} /></label>
                  <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" defaultValue={fmtInput(b.valor)} /></label>
                  <label className="field"><span>Dia</span><input className="input" name="dia" inputMode="numeric" defaultValue={b.dia ?? ""} /></label>
                  <label className="field"><span>Tipo</span><select className="input" name="tipo" defaultValue={b.tipo}><option>Variável</option><option>Fixa</option></select></label>
                  <label className="check"><input type="checkbox" name="pago" defaultChecked={b.pago} /> Pago</label>
                  <label className="check full"><input type="checkbox" name="noCartao" defaultChecked={b.noCartao} /> Compra no cartão de crédito (vai para a fatura)</label>
                </div>
                <div className="btns">
                  <button className="btn primary small">Salvar</button>
                  <button className="btn small danger" formAction={deleteBillAction}>Excluir</button>
                </div>
              </form>
            </details>
            </div>
          ))}
          <details>
            <summary><div className="item"><span className="linkbtn">+ Adicionar conta ou gasto</span></div></summary>
            <form action={addBillAction} className="edit">
              <input type="hidden" name="month" value={m.key} />
              <div className="fields">
                <label className="field full"><span>Conta / gasto</span><input className="input" name="conta" required /></label>
                <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" required /></label>
                <label className="field"><span>Dia</span><input className="input" name="dia" inputMode="numeric" /></label>
                <label className="field"><span>Tipo</span><select className="input" name="tipo"><option>Variável</option><option>Fixa</option></select></label>
                <label className="check"><input type="checkbox" name="pago" /> Já pago</label>
                <label className="check full"><input type="checkbox" name="noCartao" /> Compra no cartão de crédito</label>
              </div>
              <button className="btn primary small">Adicionar</button>
            </form>
          </details>
          <div className="total"><span>Pago <M v={m.pago} /></span><span>A pagar <M v={m.aPagar} /></span></div>
        </div>
      </Section>

      {m.comprasCartao.length > 0 && (
        <Section title="Compras no cartão" aside="vão para a fatura">
          <div className="list">
            {m.comprasCartao.map((b) => (
              <details key={b.id}>
                <summary>
                  <div className="item">
                    <div className="grow">
                      <div className="title ellipsis">{b.conta} {b.origem === "whatsapp" && <IconWhats />}</div>
                      <div className="meta">{b.dia ? `dia ${b.dia}` : ""}</div>
                    </div>
                    <M v={b.valor} />
                  </div>
                </summary>
                <form action={deleteBillAction} className="edit" style={{ paddingTop: 10 }}>
                  <input type="hidden" name="id" value={b.id} />
                  <button className="btn small danger">Excluir</button>
                </form>
              </details>
            ))}
            <div className="total"><span>Total no cartão</span><M v={m.totalCartao} /></div>
          </div>
          <div className="tiny muted" style={{ margin: "6px 2px 0" }}>Não somam nas contas do mês para não contar duas vezes: o valor entra quando a fatura do cartão for lançada.</div>
        </Section>
      )}

      {m.contratos.length > 0 && (
        <Section title="Contratos">
          <div className="list">
            {m.contratos.map((k, idx) => (
              <div className="item" key={idx}>
                <div className="grow title ellipsis">{k.descricao}</div>
                <div className="right"><M v={k.valorSistema} /><div className="tiny muted">comissão <M v={k.ganho} /></div></div>
              </div>
            ))}
            <div className="total"><span>Total</span><span><M v={m.contratos.reduce((s, k) => s + k.valorSistema, 0)} /> · <M v={m.contratos.reduce((s, k) => s + k.ganho, 0)} /></span></div>
          </div>
        </Section>
      )}

      {m.comparativo && (
        <Section title="Comparativo com o mês anterior">
          <div className="list">
            <Compare titulo="Ganhos" c={m.comparativo.ganhos} />
            <Compare titulo="Contas" c={m.comparativo.contas} />
            <Compare titulo="Guardado" c={m.comparativo.guardado} />
          </div>
        </Section>
      )}

      <Section title="Lançar gasto neste mês">
        <form action={addBillAction} className="card stack">
          <input type="hidden" name="pago" value="on" />
          <div className="fields">
            <label className="field full"><span>O que foi</span><input className="input" name="conta" placeholder="Mercado" required /></label>
            <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" placeholder="0,00" required /></label>
            <label className="field"><span>Data</span><input className="input" type="date" name="data" defaultValue={defaultDate} min={m.first} max={m.last} /></label>
            <label className="check full"><input type="checkbox" name="noCartao" /> Foi no cartão de crédito</label>
          </div>
          <button className="btn primary">Lançar gasto</button>
        </form>
      </Section>
    </main>
  );
}
