import { datasNoMes, DIAS_SEMANA } from "@/lib/finance";
import { addCompromissoAction, apagarCompromissoAction, concluirCompromissoAction, toggleBillAction, toggleFaturaAction, toggleRecurringAction } from "@/app/actions";
import { horaBonita, proximosCompromissos, quandoTexto } from "@/lib/compromissos";
import { Calendario, type MarcaDoDia } from "@/components/Calendario";
import { Folha } from "@/components/Folha";
import { MarcaIcon } from "@/components/CatIcon";
import { Tick } from "@/components/forms";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { Grande } from "@/components/Grande";
import { addDays, addMonths, daysInMonth, isoDate, monthKeyOf, monthLabel, parseISO, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { DIAS_DO_MES_PASSADO } from "@/lib/contasAbertas";

export const dynamic = "force-dynamic";

type Item = {
  chave: string;
  nome: string;
  cat: string;
  valor: number;
  data: string | null;
  mes: string;
  sub?: string;
  /** gasto previsto: "previsto para quarta", não "vence quarta" */
  previsto?: boolean;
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
  // do mês passado, na primeira semana, só o que venceu e ficou sem pagar (a luz do dia 28 não some no dia 1); o
  // gasto previsto que não aconteceu não é conta vencida
  const mesPassado = addMonths(mesAtual, -1);
  const meses = parseISO(hoje).d <= DIAS_DO_MES_PASSADO ? [mesPassado, mesAtual] : [mesAtual];
  for (const key of [...meses, addMonths(mesAtual, 1)]) {
    const m = c.months.find((v) => v.key === key);
    if (!m) continue;
    const poe = (i: Item) => {
      if (key !== mesPassado || (i.data != null && i.data < hoje && !i.previsto)) itens.push(i);
    };
    const { y, m: mo } = parseISO(key);
    const dataDe = (dia: number | null) => (dia == null ? null : isoDate(y, mo, Math.min(dia, daysInMonth(y, mo))));
    for (const r of m.recorrentes.filter((x) => !x.pago && x.recurring.semana != null))
      for (const data of datasNoMes(r.recurring.semana as number, key, r.recurring.inicio))
        poe({ chave: `r${r.recurring.id}:${data}`, nome: r.recurring.conta, cat: r.cat, valor: r.recurring.valor, data, mes: key, sub: `toda ${DIAS_SEMANA[r.recurring.semana as number]}`, form: { tipo: "rec", id: r.recurring.id } });
    for (const r of m.recorrentes.filter((x) => !x.pago && x.recurring.semana == null))
      poe({ chave: `r${r.recurring.id}:${key}`, nome: r.recurring.conta, cat: r.cat, valor: r.valor, data: dataDe(r.recurring.dia), mes: key, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : undefined, form: { tipo: "rec", id: r.recurring.id } });
    for (const b of m.avulsas.filter((x) => !x.pago))
      poe({
        chave: b.fatura ? `f:${key}:${b.cartaoId ?? "principal"}` : `b${b.id}`, nome: b.conta, cat: b.cat, valor: b.pagoParcial ? b.valor - b.pagoParcial : b.valor, data: dataDe(b.dia), mes: key,
        sub: b.fatura && m.fatura ? `${m.fatura.itens.length} compras${b.pagoParcial ? ` · ${money(b.pagoParcial)} já pago` : ""}` : undefined,
        ...(b.previsto && b.tipo === "Variável" ? { previsto: true } : {}),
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

  // uma conta e um compromisso na lista (as mesmas linhas no celular e no computador)
  const linhaItem = (i: Item) => (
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
          {i.data ? (
            i.previsto
              ? <span className={i.data < hoje ? "neg" : ""}>{i.data < hoje ? `gasto previsto · era para ${quando(i.data, hoje)}` : "gasto previsto"}</span>
              : <span className={i.data < hoje ? "neg" : ""}>{i.data < hoje ? `venceu ${quando(i.data, hoje)}` : `vence ${quando(i.data, hoje)}`}</span>
          ) : "sem dia"}
          {i.sub ? ` · ${i.sub}` : ""}
        </span>
      </span>
      <span className="r"><Valor texto={money(i.valor)} /></span>
    </div>
  );
  const linhaComp = (x: (typeof agenda)[number], noDia = false) => (
    <div className="a-tr cc agenda-tr" key={x.id}>
      <form action={concluirCompromissoAction}>
        <input type="hidden" name="id" value={x.id} />
        <input type="hidden" name="feito" value="1" />
        <Tick on={false} label={`Marcar ${x.titulo} como feito`} />
      </form>
      <span className={`ag-ic ${x.tipo}`} aria-hidden="true">{x.tipo === "lembrete" ? "!" : new Date(`${x.data}T12:00:00Z`).getUTCDate()}</span>
      <span className="nome">
        {x.titulo}
        <span className="sub">{noDia ? (x.hora ? `às ${horaBonita(x.hora)}` : "o dia todo") : quandoTexto(x, hoje)}{x.tipo === "lembrete" ? " · lembrete" : " · aviso antes e no dia"}</span>
      </span>
      <form action={apagarCompromissoAction} className="r">
        <input type="hidden" name="id" value={x.id} />
        <button className="btn-texto" aria-label={`Desmarcar ${x.titulo}`}>Desmarcar</button>
      </form>
    </div>
  );
  const formMarcar = (
    <form action={addCompromissoAction} className="edit">
      <div className="fields">
        <label className="field full"><span>O quê</span><input className="input" name="titulo" placeholder="Consulta no dentista" required maxLength={80} /></label>
        <label className="field"><span>Dia</span><input className="input" type="date" name="data" defaultValue={hoje} min={hoje} required /></label>
        <label className="field"><span>Hora (opcional)</span><input className="input" type="time" name="hora" /></label>
        <label className="field full"><span>Tipo</span>
          <select className="input" name="tipo" defaultValue="compromisso">
            <option value="compromisso">Compromisso (aviso 2 dias antes, na véspera e no dia)</option>
            <option value="lembrete">Lembrete (aviso na hora)</option>
          </select>
        </label>
      </div>
      <button className="btn primary">Marcar</button>
    </form>
  );

  // ── celular: o calendário do mês e a lista dia a dia ──
  const rotuloDia = (data: string) => {
    const curto = new Date(`${data}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
    if (data === hoje) return `Hoje, ${curto}`;
    if (data === addDays(hoje, 1)) return `Amanhã, ${curto}`;
    const longo = new Date(`${data}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(/\./g, "");
    return longo.charAt(0).toUpperCase() + longo.slice(1);
  };
  const marcas: Record<string, MarcaDoDia> = {};
  const marca = (data: string) => (marcas[data] ??= { contas: 0, compromissos: 0 });
  for (const i of itens) if (i.data) { marca(i.data).contas += 1; if (i.data < hoje) marca(i.data).vencida = true; }
  for (const x of agenda) marca(x.data).compromissos += 1;
  const datas = [...new Set([...itens.filter((i) => i.data && i.data >= hoje).map((i) => i.data as string), ...agenda.map((x) => x.data)])].sort();
  const semDia = itens.filter((i) => !i.data);

  return (
    <main className="wrap sub-largo">
      <div className="faixa">
      <TopBar titulo="Agenda" voltar="/" />
      <section className="destaque" aria-label="O que falta pagar">
        <div className="d-rot">Falta pagar em {monthLabel(mesAtual).split(" ")[0].toLowerCase()}</div>
        <div className="d-num num"><Grande v={soma(doMes)} /></div>
        <div className="d-sub">
          {vencidas.length > 0 && <><span className="neg"><Valor texto={money(soma(vencidas))} /> {vencidas.length === 1 ? "venceu" : "venceram"}</span> · </>}
          {dias7.length ? <><Valor texto={money(soma(dias7))} /> nos próximos 7 dias</> : "nada vence nos próximos 7 dias"}
        </div>
      </section>
      </div>

      {/* celular e iPad em pé: calendário do mês e a lista dia a dia */}
      <div className="ag-cel">
        <Calendario mes={mesAtual} hoje={hoje} marcas={marcas} />
        <Folha titulo="Marcar na agenda" className="ag-marcar" gatilho={<span>+ Marcar compromisso ou lembrete</span>}>
          {formMarcar}
        </Folha>
        {vencidas.length > 0 && (
          <section className="a-sec" id="dia-vencidas">
            <div className="a-h"><span className="neg">Vencidas</span> <span><Valor texto={money(soma(vencidas))} /></span></div>
            <div className="a-tbl num">{vencidas.sort((a, b) => (a.data ?? "").localeCompare(b.data ?? "")).map(linhaItem)}</div>
          </section>
        )}
        {datas.map((data) => {
          const contas = itens.filter((i) => i.data === data);
          const comps = agenda.filter((x) => x.data === data);
          return (
            <section className="a-sec" id={`dia-${data}`} key={data}>
              <div className="a-h">{rotuloDia(data)} <span>{contas.length ? <Valor texto={money(soma(contas))} /> : ""}</span></div>
              <div className="a-tbl num">
                {comps.map((x) => linhaComp(x, true))}
                {contas.map(linhaItem)}
              </div>
            </section>
          );
        })}
        {semDia.length > 0 && (
          <section className="a-sec">
            <div className="a-h">Sem dia certo <span><Valor texto={money(soma(semDia))} /></span></div>
            <div className="a-tbl num">{semDia.map(linhaItem)}</div>
          </section>
        )}
        {itens.length === 0 && agenda.length === 0 && <div className="empty">Nada marcado e nenhuma conta em aberto neste mês nem no próximo.</div>}
      </div>

      <div className="ag-pc">
      <section className="a-sec ag-comp">
        <div className="a-h">Compromissos e lembretes <span>{agenda.length ? `${agenda.length} ${agenda.length === 1 ? "marcado" : "marcados"}` : "na conversa ou no WhatsApp"}</span></div>
        <div className="a-tbl">
          {agenda.length === 0 && <div className="ag-vazio muted small">Mande na conversa ou no WhatsApp: “marca consulta no dentista dia 15 às 14h” ou “me lembra de ligar pro João amanhã às 10h”. Eu aviso 2 dias antes, na véspera e no dia.</div>}
          {agenda.slice(0, 12).map((x) => linhaComp(x))}
          <Folha titulo="Marcar na agenda" className="a-tr ag-add" gatilho={<span>+ Marcar compromisso ou lembrete</span>}>
            {formMarcar}
          </Folha>
        </div>
      </section>
      {itens.length === 0 && <div className="empty">Tudo pago. Nenhuma conta em aberto neste mês nem no próximo.</div>}
      <div className="sub-grade">
      {grupos.filter((g) => g.itens.length).map((g) => (
        <section className="a-sec" key={g.titulo}>
          <div className="a-h">{g.titulo} <span>{g.nota ?? <Valor texto={money(soma(g.itens))} />}</span></div>
          <div className="a-tbl num">
            {g.itens.map(linhaItem)}
          </div>
        </section>
      ))}
      </div>
      </div>
    </main>
  );
}
