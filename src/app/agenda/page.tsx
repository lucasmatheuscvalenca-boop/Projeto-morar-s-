import { datasNoMes, DIAS_SEMANA } from "@/lib/finance";
import { addCompromissoAction, apagarCompromissoAction, concluirCompromissoAction, toggleBillAction, toggleFaturaAction, toggleRecurringAction } from "@/app/actions";
import { proximosCompromissos, quandoTexto } from "@/lib/compromissos";
import { Folha } from "@/components/Folha";
import { MarcaIcon } from "@/components/CatIcon";
import { Tick } from "@/components/forms";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { Grande } from "@/components/Grande";
import { addDays, addMonths, daysInMonth, isoDate, monthKeyOf, monthLabel, parseISO, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";

export const dynamic = "force-dynamic";

type Item = {
  chave: string;
  nome: string;
  cat: string;
  valor: number;
  data: string | null;
  mes: string;
  sub?: string;
  form: { tipo: "rec"; id: number } | { tipo: "bill"; id: number } | { tipo: "fatura"; cartao: string };
};

const quando = (data: string, hoje: string) => {
  if (data === hoje) return "hoje";
  if (data === addDays(hoje, 1)) return "amanhã";
  return new Date(`${data}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
};

/** Agenda de contas: o que falta pagar, em ordem de vencimento, deste mês e do próximo. */
export default async function Agenda() {
  const hoje = todayISO();
  const mesAtual = monthKeyOf(hoje);
  const { c, doc } = await getComputed(hoje);
  const agenda = proximosCompromissos(doc, hoje, 90);
  const itens: Item[] = [];
  for (const key of [mesAtual, addMonths(mesAtual, 1)]) {
    const m = c.months.find((v) => v.key === key);
    if (!m) continue;
    const { y, m: mo } = parseISO(key);
    const dataDe = (dia: number | null) => (dia == null ? null : isoDate(y, mo, Math.min(dia, daysInMonth(y, mo))));
    for (const r of m.recorrentes.filter((x) => !x.pago && x.recurring.semana != null))
      for (const data of datasNoMes(r.recurring.semana as number, key, r.recurring.inicio))
        itens.push({ chave: `r${r.recurring.id}:${data}`, nome: r.recurring.conta, cat: r.cat, valor: r.recurring.valor, data, mes: key, sub: `toda ${DIAS_SEMANA[r.recurring.semana as number]}`, form: { tipo: "rec", id: r.recurring.id } });
    for (const r of m.recorrentes.filter((x) => !x.pago && x.recurring.semana == null))
      itens.push({ chave: `r${r.recurring.id}:${key}`, nome: r.recurring.conta, cat: r.cat, valor: r.valor, data: dataDe(r.recurring.dia), mes: key, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : undefined, form: { tipo: "rec", id: r.recurring.id } });
    for (const b of m.avulsas.filter((x) => !x.pago))
      itens.push({
        chave: b.fatura ? `f:${key}:${b.cartaoId ?? "principal"}` : `b${b.id}`, nome: b.conta, cat: b.cat, valor: b.valor, data: dataDe(b.dia), mes: key,
        sub: b.fatura && m.fatura ? `${m.fatura.itens.length} compras` : undefined,
        form: b.fatura ? { tipo: "fatura", cartao: b.cartaoId ?? "principal" } : { tipo: "bill", id: b.id },
      });
  }
  const semana = addDays(hoje, 7);
  const proxMes = addMonths(mesAtual, 1);
  const grupos: { titulo: string; nota?: string; itens: Item[] }[] = [
    { titulo: "Vencidas", nota: "ainda sem pagar", itens: itens.filter((i) => i.data && i.data < hoje) },
    { titulo: "Hoje e amanhã", itens: itens.filter((i) => i.data && i.data >= hoje && i.data <= addDays(hoje, 1)) },
    { titulo: "Próximos 7 dias", itens: itens.filter((i) => i.data && i.data > addDays(hoje, 1) && i.data <= semana) },
    { titulo: `Até o fim de ${monthLabel(mesAtual).split(" ")[0].toLowerCase()}`, itens: itens.filter((i) => i.mes === mesAtual && i.data && i.data > semana) },
    { titulo: "Sem dia certo", nota: "deste mês", itens: itens.filter((i) => i.mes === mesAtual && !i.data) },
    { titulo: monthLabel(proxMes), nota: "o que já está previsto", itens: itens.filter((i) => i.mes === proxMes && (!i.data || i.data > semana)) },
  ].map((g) => ({ ...g, itens: g.itens.sort((a, b) => (a.data ?? "9").localeCompare(b.data ?? "9")) }));

  const soma = (l: Item[]) => l.reduce((s, i) => s + i.valor, 0);
  const vencidas = itens.filter((i) => i.data && i.data < hoje);
  const dias7 = itens.filter((i) => i.data && i.data >= hoje && i.data <= semana);
  const doMes = itens.filter((i) => i.mes === mesAtual);

  return (
    <main className="wrap sub-largo">
      <TopBar titulo="Agenda" voltar="/" />
      <section className="destaque" aria-label="O que falta pagar">
        <div className="d-rot">Falta pagar em {monthLabel(mesAtual).split(" ")[0].toLowerCase()}</div>
        <div className="d-num num"><Grande v={soma(doMes)} /></div>
        <div className="d-sub">
          {vencidas.length > 0 && <><span className="neg"><Valor texto={money(soma(vencidas))} /> {vencidas.length === 1 ? "venceu" : "venceram"}</span> · </>}
          {dias7.length ? <><Valor texto={money(soma(dias7))} /> nos próximos 7 dias</> : "nada vence nos próximos 7 dias"}
        </div>
      </section>
      <section className="a-sec ag-comp">
        <div className="a-h">Compromissos e lembretes <span>{agenda.length ? `${agenda.length} ${agenda.length === 1 ? "marcado" : "marcados"}` : "na conversa ou no WhatsApp"}</span></div>
        <div className="a-tbl">
          {agenda.length === 0 && <div className="ag-vazio muted small">Mande na conversa ou no WhatsApp: “marca consulta no dentista dia 15 às 14h” ou “me lembra de ligar pro João amanhã às 10h”. Eu aviso na véspera e no dia.</div>}
          {agenda.slice(0, 12).map((x) => (
            <div className="a-tr cc agenda-tr" key={x.id}>
              <form action={concluirCompromissoAction}>
                <input type="hidden" name="id" value={x.id} />
                <input type="hidden" name="feito" value="1" />
                <Tick on={false} label={`Marcar ${x.titulo} como feito`} />
              </form>
              <span className={`ag-ic ${x.tipo}`} aria-hidden="true">{x.tipo === "lembrete" ? "!" : new Date(`${x.data}T12:00:00Z`).getUTCDate()}</span>
              <span className="nome">
                {x.titulo}
                <span className="sub">{quandoTexto(x, hoje)}{x.tipo === "lembrete" ? " · lembrete" : " · aviso na véspera"}</span>
              </span>
              <form action={apagarCompromissoAction} className="r">
                <input type="hidden" name="id" value={x.id} />
                <button className="btn-texto" aria-label={`Desmarcar ${x.titulo}`}>Desmarcar</button>
              </form>
            </div>
          ))}
          <Folha titulo="Marcar na agenda" className="a-tr ag-add" gatilho={<span>+ Marcar compromisso ou lembrete</span>}>
            <form action={addCompromissoAction} className="edit">
              <div className="fields">
                <label className="field full"><span>O quê</span><input className="input" name="titulo" placeholder="Consulta no dentista" required maxLength={80} /></label>
                <label className="field"><span>Dia</span><input className="input" type="date" name="data" defaultValue={hoje} min={hoje} required /></label>
                <label className="field"><span>Hora (opcional)</span><input className="input" type="time" name="hora" /></label>
                <label className="field full"><span>Tipo</span>
                  <select className="input" name="tipo" defaultValue="compromisso">
                    <option value="compromisso">Compromisso (aviso na véspera e no dia)</option>
                    <option value="lembrete">Lembrete (aviso na hora)</option>
                  </select>
                </label>
              </div>
              <button className="btn primary">Marcar</button>
            </form>
          </Folha>
        </div>
      </section>
      {itens.length === 0 && <div className="empty">Tudo pago. Nenhuma conta em aberto neste mês nem no próximo.</div>}
      <div className="sub-grade">
      {grupos.filter((g) => g.itens.length).map((g) => (
        <section className="a-sec" key={g.titulo}>
          <div className="a-h">{g.titulo} <span>{g.nota ?? money(soma(g.itens))}</span></div>
          <div className="a-tbl num">
            {g.itens.map((i) => (
              <div className="a-tr cc agenda-tr" key={i.chave}>
                {i.form.tipo === "rec" ? (
                  <form action={toggleRecurringAction}>
                    <input type="hidden" name="id" value={i.form.id} />
                    <input type="hidden" name="month" value={i.mes} />
                    <input type="hidden" name="pago" value="1" />
                    <Tick on={false} label={`Marcar ${i.nome} como paga`} />
                  </form>
                ) : i.form.tipo === "bill" ? (
                  <form action={toggleBillAction}>
                    <input type="hidden" name="id" value={i.form.id} />
                    <input type="hidden" name="pago" value="1" />
                    <Tick on={false} label={`Marcar ${i.nome} como paga`} />
                  </form>
                ) : (
                  <form action={toggleFaturaAction}>
                    <input type="hidden" name="month" value={i.mes} />
                    <input type="hidden" name="cartao" value={i.form.tipo === "fatura" ? i.form.cartao : "principal"} />
                    <input type="hidden" name="pago" value="1" />
                    <Tick on={false} label={`Marcar ${i.nome} como paga`} />
                  </form>
                )}
                <MarcaIcon nome={i.nome} cat={i.cat} size={30} />
                <span className="nome">
                  {i.nome}
                  <span className="sub">
                    {i.data ? <span className={i.data < hoje ? "neg" : ""}>{i.data < hoje ? `venceu ${quando(i.data, hoje)}` : `vence ${quando(i.data, hoje)}`}</span> : "sem dia"}
                    {i.sub ? ` · ${i.sub}` : ""}
                  </span>
                </span>
                <span className="r"><Valor texto={money(i.valor)} /></span>
              </div>
            ))}
          </div>
        </section>
      ))}
      </div>
    </main>
  );
}
