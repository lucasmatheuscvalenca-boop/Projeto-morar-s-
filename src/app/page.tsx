import Link from "next/link";
import { createNextMonthAction } from "@/app/actions";
import { IconWhats } from "@/components/icons";
import { QuickInput } from "@/components/QuickInput";
import { Bar, M, Section, Stat, StatusMesChip } from "@/components/ui";
import { formatDay, monthLabel } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const { c } = await getComputed();
  const o = c.overview;
  const m = o.atual ?? c.months[c.months.length - 1];
  const recentes = c.months
    .flatMap((v) => [...v.avulsas, ...v.comprasCartao].map((b) => ({ ...b, mes: v.key })))
    .filter((b) => b.origem !== "planilha")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);
  const ultimo = c.months[c.months.length - 1]?.key;

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <div className="eyebrow">Controle financeiro</div>
          <h1>{m.label}</h1>
        </div>
        <StatusMesChip s={m.status} />
      </header>

      <Link href={`/mes/${m.key}`} className={`card hero ${m.gasteComoQuiser < 0 ? "negativo" : ""}`} style={{ display: "block" }}>
        <div className="label">Gaste como quiser</div>
        <div className="big num">{money(m.gasteComoQuiser)}</div>
        <div className="sub">
          Restante (recebido − pago) {money(m.restante)} − guardado {money(m.guardado ?? 0)}
        </div>
        <div className="minis">
          <div><div className="label">Recebido</div><div className="value num">{money(m.recebido)}</div></div>
          <div><div className="label">A receber</div><div className="value num">{money(m.aReceber)}</div></div>
          <div><div className="label">Pago</div><div className="value num">{money(m.pago)}</div></div>
          <div><div className="label">A pagar</div><div className="value num">{money(m.aPagar)}</div></div>
        </div>
      </Link>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="small muted" style={{ marginBottom: 8 }}>Anote do mesmo jeito que no WhatsApp</div>
        <QuickInput />
      </div>

      <div className="card">
        <div className="row between">
          <div>
            <div className="small muted">Ganhos do mês</div>
            <div style={{ fontWeight: 650, fontSize: 18 }}><M v={m.ganhos} /></div>
          </div>
          <div className="right">
            <div className="small muted">Preciso ganhar</div>
            <div style={{ fontWeight: 650, fontSize: 18 }}><M v={m.precisoGanhar} /></div>
          </div>
        </div>
        <div style={{ margin: "10px 0 6px" }}>
          <Bar value={m.precisoGanhar ? m.ganhos / m.precisoGanhar : 1} tone={m.metaBatida ? "good" : ""} />
        </div>
        <div className="small muted">
          {m.metaBatida ? "✅ Meta batida" : `Preciso de ${money(m.precisoPorDiaUtil)} por dia útil (${m.diasUteisRestantes} restantes)`} · {money(m.ganhoPorDiaUtil)} por dia útil
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 12 }}>
        <Stat label="Total guardado" hint={`Média de contas: ${money(o.mediaContas)}`}>
          <M v={o.totalGuardado} />
        </Stat>
        <div className="card stat">
          <div className="label">Reserva de emergência</div>
          <div className="value">{pct(o.reservaPct)}</div>
          <div style={{ margin: "6px 0 4px" }}><Bar value={o.reservaPct} tone="good" /></div>
          <div className="hint">Meta: {money(o.metaReserva)} (6 meses de contas)</div>
        </div>
      </div>

      <Section title="Últimos lançamentos" aside={<Link className="linkbtn" href={`/mes/${m.key}#contas`}>ver mês</Link>}>
        <div className="list">
          {recentes.length === 0 && <div className="empty">Nada lançado ainda. Mande “gastei 50 no mercado” no WhatsApp.</div>}
          {recentes.map((b) => (
            <div className="item" key={b.id}>
              <div className="grow">
                <div className="title ellipsis">{b.conta} {b.origem === "whatsapp" && <IconWhats />}</div>
                <div className="meta">
                  {b.dia ? `${formatDay(`${b.mes}-${String(b.dia).padStart(2, "0")}`)} · ` : ""}
                  {b.noCartao ? "no cartão" : b.pago ? "pago" : "a pagar"}
                  {b.mes !== m.key ? ` · ${monthLabel(b.mes)}` : ""}
                </div>
              </div>
              <M v={b.valor} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Meses" aside="toque para abrir">
        <div className="list">
          {c.months.map((v) => (
            <Link href={`/mes/${v.key}`} className="item" key={v.key}>
              <div className="grow">
                <div className="title">
                  {v.label}
                  {v.key === o.atual?.key && <span className="muted small"> · você está aqui</span>}
                </div>
                <div className="meta">
                  Contas <M v={v.contas} /> · Guardado <M v={v.guardado} dash />
                </div>
              </div>
              <div className="right">
                <StatusMesChip s={v.status} />
                <div className="tiny muted" style={{ marginTop: 4 }}>Acum. <M v={v.guardadoAcumulado} /></div>
              </div>
            </Link>
          ))}
        </div>
        <form action={createNextMonthAction} style={{ marginTop: 10 }}>
          <input type="hidden" name="last" value={ultimo ?? ""} />
          <button className="btn block">+ Criar o próximo mês</button>
        </form>
      </Section>

      <div className="btns" style={{ marginTop: 16 }}>
        <Link className="btn" href="/contas">Contas fixas e parcelas</Link>
        <Link className="btn" href="/resumo">Resumo</Link>
      </div>
    </main>
  );
}
