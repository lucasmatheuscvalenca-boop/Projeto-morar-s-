import { addCompromissoAction, apagarCompromissoAction, concluirCompromissoAction, receiveIncomeAction, toggleBillAction, toggleFaturaAction, toggleRecurringAction } from "@/app/actions";
import { horaBonita, proximosCompromissos, quandoTexto } from "@/lib/compromissos";
import { repeticaoTexto } from "@/lib/repeticao";
import { AgendaMes, type MarcaAgenda } from "@/components/AgendaMes";
import { Folha } from "@/components/Folha";
import { MarcaIcon } from "@/components/CatIcon";
import { Tick } from "@/components/forms";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { addDays, addMonths, daysInMonth, isMonthKey, isoDate, monthKeyOf, monthLabel, parseISO, todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { contasNaAgenda, dataNoMes, type ContaNaAgenda } from "@/lib/agendaDoMes";
import { mesCalculado } from "@/lib/perguntas";
import { mesesDeAntes, nomeComMes } from "@/lib/contasAbertas";
import { doMesDele, ganhosDeAntes } from "@/lib/ganhosDeAntes";

export const dynamic = "force-dynamic";

// o dia e o mês não se separam na quebra da linha (saía "ter, 8 de / dez."); só a vírgula do dia da semana quebra, senão
// no celular de 320 a data não cabe e a palavra se parte
const quando = (data: string, hoje: string) => {
  if (data === hoje) return "hoje";
  if (data === addDays(hoje, 1)) return "amanhã";
  return new Date(`${data}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "").replace(/ de /g, "\u00a0de\u00a0");
};

/** Agenda: o mês com o que tem para pagar, para receber, os compromissos e os lembretes, cada um na sua cor. */
export default async function Agenda({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const hoje = todayISO();
  const mesAtual = monthKeyOf(hoje);
  const pedido = (await searchParams).mes ?? "";
  // do mês de agora até 11 meses à frente
  const mes = isMonthKey(pedido) && pedido >= mesAtual && pedido <= addMonths(mesAtual, 11) ? pedido : mesAtual;
  const { c, ds, doc } = await getComputed(hoje);
  // o mês que vem, antes de abrir, é só calculado: as contas de janeiro já aparecem em dezembro, como na conversa
  const doApp = (key: string) => (key < mesAtual ? c.months.find((v) => v.key === key) : mesCalculado(c, ds, key, hoje));
  const agenda = proximosCompromissos(doc, hoje, 400, true).filter((x) => x.data.startsWith(mes));
  const itens: ContaNaAgenda[] = [];
  // dos meses que passaram, o que ficou sem pagar, com o mês escrito, até ela dizer (a luz do dia 28 não some no dia 1); o
  // gasto previsto que não aconteceu não é conta vencida
  // (a que ela disse que paga em outro mês aparece lá, no dia que disse)
  const antes = [...mesesDeAntes(c, hoje), ...c.months.filter((m) => m.key === mesAtual)].filter((m) => m.key < mes), noMes = (i: ContaNaAgenda) => (i.data && i.data >= `${mesAtual}-01` ? i.data.startsWith(mes) : mes === mesAtual);
  for (const v of antes) itens.push(...contasNaAgenda(v, true).filter((i) => !i.previsto && noMes(i)).map((i) => ({ ...i, nome: nomeComMes(i) })));
  const m = doApp(mes);
  if (m) itens.push(...contasNaAgenda(m).filter((i) => !i.data || i.data.startsWith(mes)));
  // o que falta receber no mês: o fixo cai no dia dele (ou no dia do fixo em Ajustes); o resto fica sem dia certo
  const receber = (doApp(mes)?.incomes ?? [])
    .filter((i) => !i.auto && i.falta > 0)
    .map((i) => ({ id: i.id, nome: i.descricao, dia: i.dia, valor: i.falta, data: dataNoMes(mes, i.dia ?? (i.tipo === "Fixo" ? (doc.settings.diaFixo ?? null) : null)) }));

  // o que era para ter caído num mês que passou: com o mês escrito, e fora do "A receber" de cima (ninguém sabe se já veio)
  const queNaoCaiu = (mes === mesAtual ? ganhosDeAntes(c, hoje) : [])
    .map((i) => ({ id: i.id, nome: `${i.descricao}${doMesDele(i)}`, dia: i.dia, valor: i.falta, data: dataNoMes(i.month, i.dia ?? (i.tipo === "Fixo" ? (doc.settings.diaFixo ?? null) : null)) }));

  const soma = (l: { valor: number }[]) => l.reduce((s, i) => s + i.valor, 0);
  // também as deste mês: no celular elas ficavam só como um ponto num dia que já passou
  const vencidas = (mes === mesAtual ? itens : []).filter((i) => (i.data ? i.data < hoje : i.mes < mes) && !i.previsto).sort((a, b) => (a.data ?? `${a.mes}-99`).localeCompare(b.data ?? `${b.mes}-99`));
  const doMes = itens.filter((i) => i.mes === mes);

  const linhaItem = (i: ContaNaAgenda) => (
    <div className="a-tr cc agenda-tr ag-l sai" key={i.chave}>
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
          ) : "para pagar, sem dia"}
          {i.sub ? `\u00a0· ${i.sub}` : ""}
        </span>
      </span>
      <span className="r ag-v">− <Valor texto={money(i.valor)} /></span>
    </div>
  );
  const linhaReceber = (r: (typeof receber)[number]) => (
    <div className="a-tr cc agenda-tr ag-l entra" key={`g${r.id}`}>
      <form action={receiveIncomeAction}>
        <input type="hidden" name="id" value={r.id} />
        {/* o mês ainda não abriu: o ganho é achado pelo nome, pelo dia e pelo valor quando ela marcar */}
        {r.id < 0 && <><input type="hidden" name="mes" value={mes} /><input type="hidden" name="nome" value={r.nome} /><input type="hidden" name="dia" value={r.dia ?? ""} /><input type="hidden" name="valor" value={r.valor} /></>}
        <Tick on={false} label={`Marcar ${r.nome} como recebido`} reacao="ganho" />
      </form>
      <span className="ag-ic entra" aria-hidden="true">+</span>
      <span className="nome">{r.nome}<span className="sub">{r.data ? (r.data < hoje ? `era para ${quando(r.data, hoje)}` : `a receber ${quando(r.data, hoje)}`) : "a receber, sem dia"}</span></span>
      <span className="r ag-v">+ <Valor texto={money(r.valor)} /></span>
    </div>
  );
  const linhaComp = (x: (typeof agenda)[number]) => (
    <div className={`a-tr cc agenda-tr ag-l ${x.tipo === "lembrete" ? "lemb" : "comp"}`} key={`c${x.id}-${x.data}`}>
      <form action={concluirCompromissoAction}>
        <input type="hidden" name="id" value={x.id} />
        <input type="hidden" name="data" value={x.data} />
        <input type="hidden" name="feito" value="1" />
        <Tick on={false} label={`Marcar ${x.titulo} como feito`} />
      </form>
      <span className={`ag-ic ${x.tipo}`} aria-hidden="true">{x.tipo === "lembrete" ? "!" : new Date(`${x.data}T12:00:00Z`).getUTCDate()}</span>
      <span className="nome">
        {x.titulo}
        <span className="sub">{x.hora ? `às ${horaBonita(x.hora)}` : "o dia todo"}{x.repete ? ` · ${repeticaoTexto(x.repete)}` : x.tipo === "lembrete" ? " · lembrete" : " · aviso antes e no dia"}</span>
      </span>
      <form action={apagarCompromissoAction} className="r">
        <input type="hidden" name="id" value={x.id} />
        <button className="btn-texto" aria-label={x.repete ? `Parar de lembrar ${x.titulo}` : `Desmarcar ${x.titulo}`}>{x.repete ? "Parar" : "Desmarcar"}</button>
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
        <label className="field full"><span>Repetir</span>
          <select className="input" name="repete" defaultValue="">
            <option value="">Não repete</option>
            <option value="dia">Todo dia</option>
            <option value="util">De segunda a sexta</option>
            <option value="semana">Toda semana, neste dia</option>
            <option value="mes">Todo mês, neste dia</option>
            <option value="ano">Todo ano, neste dia</option>
          </select>
        </label>
      </div>
      <button className="btn primary">Marcar</button>
    </form>
  );

  const rotuloDia = (data: string) => {
    const longo = new Date(`${data}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    const bonito = longo.charAt(0).toUpperCase() + longo.slice(1);
    return data === hoje ? `Hoje, ${bonito.toLowerCase()}` : data === addDays(hoje, 1) ? `Amanhã, ${bonito.toLowerCase()}` : bonito;
  };
  // o que tem em cada dia do mês: as marcas da grade e as linhas prontas
  const { y, m: mo } = parseISO(mes);
  const marcas: Record<string, MarcaAgenda[]> = {};
  const linhas: Record<string, React.ReactNode> = {};
  const rotulos: Record<string, string> = {};
  for (let d = 1; d <= daysInMonth(y, mo); d++) {
    const dia = isoDate(y, mo, d);
    rotulos[dia] = rotuloDia(dia);
    const comps = agenda.filter((x) => x.data === dia);
    const contas = itens.filter((i) => i.data === dia);
    const entram = receber.filter((r) => r.data === dia);
    if (!comps.length && !contas.length && !entram.length) continue;
    marcas[dia] = [
      // o de todo dia fica na lista de cada dia, sem encher a grade de bolinhas iguais
      ...comps.filter((x) => !(x.repete?.a === "dia" && x.repete.n <= 1)).map((x): MarcaAgenda => ({ t: x.tipo === "lembrete" ? "lemb" : "comp", rot: `${x.hora ? `${horaBonita(x.hora)} ` : ""}${x.titulo}` })),
      ...contas.map((i): MarcaAgenda => ({ t: "sai", rot: i.nome })),
      ...entram.map((r): MarcaAgenda => ({ t: "entra", rot: r.nome })),
    ];
    linhas[dia] = <>{comps.map(linhaComp)}{contas.map(linhaItem)}{entram.map(linhaReceber)}</>;
  }
  const comDia = Object.keys(marcas).sort();
  const inicial = mes === mesAtual ? hoje : (comDia[0] ?? `${mes}-01`);
  const semDia = [...doMes.filter((i) => !i.data).map(linhaItem), ...queNaoCaiu.map(linhaReceber), ...receber.filter((r) => !r.data).map(linhaReceber)];
  const aSeguir = comDia.filter((d) => d > hoje);
  const nomeMes = monthLabel(mes).split(" ")[0].toLowerCase();

  return (
    <main className="wrap sub-largo">
      <div className="faixa">
        <TopBar titulo="Agenda" voltar="/" />
        <section className="ag-resumo" aria-label={`Resumo de ${nomeMes}`}>
          <div><small>A pagar</small><b className="num"><Valor texto={money(soma(doMes.filter((i) => !i.noCartao)))} /></b></div>
          <div><small>A receber</small><b className="num"><Valor texto={money(soma(receber))} /></b></div>
          <div><small>Marcados</small><b>{agenda.length} no mês</b></div>
        </section>
      </div>

      {vencidas.length > 0 && (
        <section className="a-sec ag-venc ag-bloco" id="dia-vencidas">
          <div className="a-h"><span className="neg">Vencidas</span> <span><Valor texto={money(soma(vencidas))} /></span></div>
          <div className="a-tbl num">{vencidas.map(linhaItem)}</div>
        </section>
      )}

      <AgendaMes
        key={mes}
        mes={mes}
        rotuloMes={monthLabel(mes)}
        hoje={hoje}
        anterior={mes > mesAtual ? addMonths(mes, -1) : null}
        proximo={mes < addMonths(mesAtual, 11) ? addMonths(mes, 1) : null}
        inicial={inicial}
        marcas={marcas}
        linhas={linhas}
        rotulos={rotulos}
        marcar={
          <Folha titulo="Marcar na agenda" className="ag-marcar" gatilho={<span>+ Marcar compromisso ou lembrete</span>}>
            {formMarcar}
          </Folha>
        }
      />
      <p className="agm-dica muted small">Ou fale na conversa ou no WhatsApp: “marca dentista dia 15 às 14h” ou “me lembra do lixo toda segunda às 8h”.</p>

      {/* celular: os próximos dias do mês, um embaixo do outro */}
      {aSeguir.length > 0 && (
        <div className="ag-seguir">
          <div className="a-h ag-seguir-h">A seguir em {nomeMes}</div>
          {aSeguir.map((dia) => (
            <section className="a-sec" key={dia}>
              <div className="a-h">{rotulos[dia]}</div>
              <div className="a-tbl num">{linhas[dia]}</div>
            </section>
          ))}
        </div>
      )}
      {semDia.length > 0 && (
        <section className="a-sec ag-bloco">
          <div className="a-h">Sem dia certo <span>em {nomeMes}</span></div>
          <div className="a-tbl num">{semDia}</div>
        </section>
      )}
    </main>
  );
}
