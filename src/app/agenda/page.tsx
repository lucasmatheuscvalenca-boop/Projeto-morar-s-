import Link from "next/link";
import { toggleBillAction, toggleFaturaAction, toggleRecurringAction } from "@/app/actions";
import { CatIcon } from "@/components/CatIcon";
import { Tick } from "@/components/forms";
import { IconChevL } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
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
  form: { tipo: "rec"; id: number } | { tipo: "bill"; id: number } | { tipo: "fatura" };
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
  const { c } = await getComputed(hoje);
  const itens: Item[] = [];
  for (const key of [mesAtual, addMonths(mesAtual, 1)]) {
    const m = c.months.find((v) => v.key === key);
    if (!m) continue;
    const { y, m: mo } = parseISO(key);
    const dataDe = (dia: number | null) => (dia == null ? null : isoDate(y, mo, Math.min(dia, daysInMonth(y, mo))));
    for (const r of m.recorrentes.filter((x) => !x.pago))
      itens.push({ chave: `r${r.recurring.id}:${key}`, nome: r.recurring.conta, cat: r.cat, valor: r.valor, data: dataDe(r.recurring.dia), mes: key, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : undefined, form: { tipo: "rec", id: r.recurring.id } });
    for (const b of m.avulsas.filter((x) => !x.pago))
      itens.push({
        chave: b.fatura ? `f:${key}` : `b${b.id}`, nome: b.conta, cat: b.cat, valor: b.valor, data: dataDe(b.dia), mes: key,
        sub: b.fatura && m.fatura ? `${m.fatura.itens.length} compras` : undefined,
        form: b.fatura ? { tipo: "fatura" } : { tipo: "bill", id: b.id },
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
  const dias7 = itens.filter((i) => i.data && i.data <= semana);
  const doMes = itens.filter((i) => i.mes === mesAtual);

  return (
    <main className="wrap">
      <TopBar><Link href="/" className="mes-nav"><IconChevL /><span>Mês</span></Link></TopBar>
      <header className="a-head"><div><div className="eyb">O que falta pagar</div><h1>Agenda de contas</h1></div></header>
      <section className="painel">
        <div className="kpis num duas">
          <div><span className="l">Próximos 7 dias</span><span className={`v ${dias7.length ? "neg" : ""}`}><Valor texto={money(soma(dias7), { dash: true })} /></span></div>
          <div><span className="l">Falta neste mês</span><span className="v"><Valor texto={money(soma(doMes), { dash: true })} /></span></div>
        </div>
      </section>
      {itens.length === 0 && <div className="empty">Tudo pago. Nenhuma conta em aberto neste mês nem no próximo.</div>}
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
                    <input type="hidden" name="pago" value="1" />
                    <Tick on={false} label="Marcar a fatura do cartão como paga" />
                  </form>
                )}
                <CatIcon cat={i.cat} size={30} />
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
      <div className="a-note">Os avisos no celular chegam às 8h: no dia, um dia antes e três dias antes. Na notificação dá para tocar em &quot;Paguei&quot; ou &quot;Amanhã&quot; sem abrir o app.</div>
    </main>
  );
}
