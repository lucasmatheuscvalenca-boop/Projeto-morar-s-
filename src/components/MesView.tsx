import Link from "next/link";
import {
  deleteBillAction, ignorarSugestaoAction, nadaHojeAction, receiveIncomeAction, saveLimiteAction, startMonthAction, toggleBillAction,
  toggleFaturaAction, toggleRecurringAction, virarFixaAction,
} from "@/app/actions";
import { faturasDoCartao } from "@/lib/finance";
import { sugestoes } from "@/lib/sugestoes";
import { precisaAjuste } from "@/lib/ajusteMeses";
import { MODELO_CADASTRO } from "@/lib/modelo";
import { AvisosCartao } from "./PushManager";
import { VrConfirmar } from "./VrConfirmar";
import { vrAtual } from "@/lib/vr";
import { pushConfigured } from "@/lib/push";
import { souAdmin } from "@/lib/store";
import { ehCLT } from "@/lib/perfil";
import { CatIcon } from "./CatIcon";
import { AbrirConversa, ContaNumero, SwipeMes, SwipeRow } from "./Gestos";
import { SaldoForm } from "./SaldoForm";
import { addDays, addMonths, isoDate, monthKeyOf, monthLabel, monthShort, parseISO } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { Folha } from "./Folha";
import { BillAdd, BillEdit, GuardadoEdit, IncomeEdit, Tick } from "./forms";
import { IconAjustes, IconChevL, IconChevR, IconWhats } from "./icons";
import { Olho } from "./Olho";
import { Anel, AnelPartes } from "./Anel";
import { CORES_CASAL, verMetaCasal } from "@/lib/casal";
import { diasAteFim, livreDoMes } from "@/lib/diaADia";
import { BadgeApp } from "./SemInternet";
import { contasDoBadge } from "@/lib/badge";
import { lembretesParados } from "@/lib/saude";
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
      <span className="v-on"><span className="cur">R$</span>{p[1]}<span className="inteiro">{p[2]}</span><span className="dec">{p[3]}</span></span>
      <span className="v-off" aria-label="valor escondido"><span className="cur">R$</span>••••</span>
    </span>
  );
}

/** Aba Mês: um painel e as tabelas da planilha (Ganhos, Contas, No cartão), cada uma com total. */
export async function MesView({ mes, completo = false }: { mes: string; /** o mês de hoje com tudo (o "ver o mês completo") */ completo?: boolean }) {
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
  const clt = await ehCLT(s);
  const guardarChip =
    m.guardadoPct != null && m.guardadoPct >= 1 ? <Chip tone="good">Feito</Chip>
    : m.status === "finalizado" && m.guardadoPrevisto > 0 ? <Chip tone="bad">Faltou</Chip>
    : m.status === "aberto" && diasParaFim <= 5 && m.guardadoPrevisto > 0.004 ? <Chip tone="warn">{diasParaFim <= 0 ? "Hoje" : diasParaFim === 1 ? "Falta 1 dia" : `Faltam ${diasParaFim} dias`}</Chip>
    : null;
  const totalAvulsas = m.avulsas.reduce((a, b) => a + b.valor, 0);
  const vs = m.comparativo;
  const ehAtual = mes === atual;
  // VR que entrou nos ganhos sem a pessoa dizer o valor: pede para confirmar
  const vr = ehAtual && doc.confirmarVR ? vrAtual(doc, hoje) : null;

  // Bloco Hoje: gasto de hoje e o que vence hoje ou amanhã
  const diaLocal = (iso: string) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Recife" }) : "");
  const gastosHoje = [...m.avulsas.filter((b) => !b.fatura && b.origem !== "planilha"), ...m.comprasCartao].filter((b) => diaLocal(b.createdAt) === hoje);
  const gastoHoje = gastosHoje.reduce((a, b) => a + b.valor, 0);
  const amanha = addDays(hoje, 1);
  const { y: my, m: mm } = parseISO(m.key);
  const venceEm = (dia: number | null) => (dia == null ? null : isoDate(my, mm, Math.min(dia, new Date(my, mm, 0).getDate())));
  const vencendo = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: r.recurring.conta, valor: r.valor, data: venceEm(r.recurring.dia) })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, valor: b.valor, data: venceEm(b.dia) })),
  ]
    .filter((x): x is { nome: string; valor: number; data: string } => !!x.data && x.data <= amanha)
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(0, 3);
  const nadaHoje = doc.atividade.nadaEm === hoje;
  const diaSemana = new Date(`${hoje}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", timeZone: "UTC" });

  const sugs = ehAtual ? sugestoes(c, { ignoradas: doc.sugestoesIgnoradas, limites: doc.limites, fixas: ds.recurring.map((r) => r.conta) }) : [];
  const ultimaConf = doc.saldos[doc.saldos.length - 1];

  // Cartão: fatura deste mês, a próxima e o limite usado
  const cartao = s.cartao && s.cartao.fechamento && s.cartao.vencimento ? s.cartao : null;
  const fats = cartao ? faturasDoCartao(ds.bills, cartao) : null;
  const somaF = (k: string) => (fats?.get(k) ?? []).reduce((a, i) => a + i.valor, 0);
  // No mês de hoje, a fatura em destaque é a próxima a pagar (a que está recebendo as compras)
  const chaveF = ehAtual && fats ? [...fats.keys()].sort().find((k) => k >= m.key && !doc.faturasPagas[k] && somaF(k) > 0) ?? m.key : m.key;
  const vF = c.months.find((x) => x.key === chaveF)?.fatura;
  const { y: fy, m: fm } = parseISO(chaveF);
  const venceF = cartao ? isoDate(fy, fm, Math.min(cartao.vencimento, new Date(fy, fm, 0).getDate())) : null;
  const fechaMes = cartao ? (cartao.vencimento > cartao.fechamento ? chaveF : addMonths(chaveF, -1)) : chaveF;
  const { y: cy, m: cm } = parseISO(fechaMes);
  const fechaF = cartao ? isoDate(cy, cm, Math.min(cartao.fechamento, new Date(cy, cm, 0).getDate())) : null;
  const valorF = somaF(chaveF);
  const pagaF = doc.faturasPagas[chaveF] ?? false;
  const proxima = somaF(addMonths(chaveF, 1));
  const limiteUsado = fats ? [...fats.entries()].filter(([k]) => k >= atual && !doc.faturasPagas[k]).reduce((a, [, xs]) => a + xs.reduce((b, i) => b + i.valor, 0), 0) : 0;
  const totalCats = m.porCategoria.reduce((a, g) => a + g.total, 0);

  // ── O mês de hoje, simples: a faixa verde com o livre do mês e cartões curtos (caminho 2, escolhido) ──
  if (ehAtual && !completo) {
    const { livre, inicial } = livreDoMes(m);
    const dias = diasAteFim(m, hoje);
    const orcHoje = dias > 0 ? Math.max(0, (livre + gastoHoje) / dias) : 0;
    const pctLivre = inicial > 0 ? Math.max(0, Math.min(1, livre / inicial)) : 0;
    const pctHoje = orcHoje > 0 ? Math.min(1, gastoHoje / orcHoje) : gastoHoje > 0 ? 1 : 0;
    const proximas = [
      ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: r.recurring.conta, valor: r.valor, data: venceEm(r.recurring.dia) })),
      ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, valor: b.valor, data: venceEm(b.dia) })),
    ].sort((a, b) => (a.data ?? "9").localeCompare(b.data ?? "9")).slice(0, 3);
    const casal = await verMetaCasal(hoje);
    const reserva = c.overview.reservaPct;
    const passos = [
      { ok: doc.push.length > 0, texto: "Ligar os avisos", acao: null as string | null },
      { ok: doc.recurring.length > 0 || doc.incomes.some((i) => i.tipo === "Fixo" && !i.auto), texto: "Cadastrar contas e salário", acao: MODELO_CADASTRO },
      { ok: doc.bills.some((b) => b.origem !== "planilha"), texto: "Anotar o primeiro gasto", acao: "gastei " },
    ];
    const feitos = passos.filter((p) => p.ok).length;
    const ATALHOS_MES: [string, string, string][] = [["Gastei", "gastei ", "−"], ["Paguei", "paguei ", "✓"], ["Recebi", "recebi ", "+"], ["Guardei", "guardei ", "↑"]];
    return (
      <SwipeMes prev={href(prev)} next={href(next)}>
        <section className="cab-verde" aria-label={`${MES(m.label)}: livre no mês`}>
          <div className="cv-topo">
            <div className="cv-mes">
              <Link href={href(prev)} className="cv-nav" aria-label={`Ir para ${monthLabel(prev).toLowerCase()}`}><IconChevL /></Link>
              <h1>{MES(m.label)}</h1>
              <Link href={href(next)} className="cv-nav" aria-label={`Ir para ${monthLabel(next).toLowerCase()}`}><IconChevR /></Link>
            </div>
            <div className="acts">
              <Olho />
              <Link href="/ajustes" className="engrenagem" aria-label="Ajustes" title="Ajustes"><IconAjustes /></Link>
            </div>
          </div>
          <div className="cv-rot">Livre no mês</div>
          <div className={`cv-num num ${livre < 0 ? "neg" : ""}`}><ContaNumero valor={livre} chave={`livre:${m.key}`}><Grande v={livre} /></ContaNumero></div>
          <div className="cv-barra" role="img" aria-label={`${pct(pctLivre)} do mês ainda livre`}><i style={{ width: `${(pctLivre * 100).toFixed(1)}%` }} /></div>
          <div className="cv-atalhos">
            {ATALHOS_MES.map(([rot, txt, ic]) => (
              <AbrirConversa key={rot} className="cv-at" texto={txt}><i aria-hidden="true">{ic}</i><span>{rot}</span></AbrirConversa>
            ))}
          </div>
        </section>

        <BadgeApp n={contasDoBadge(c, hoje)} />
        {(await souAdmin()) && lembretesParados(doc) > 0 && (
          <Link href="/ajustes" className="aviso-ajuste">
            <span><b>Os lembretes estão parados</b><span className="sub">Há {lembretesParados(doc)} horas o agendador não roda. Confira a Vercel e o GitHub.</span></span>
            <IconChevR />
          </Link>
        )}
        {precisaAjuste(doc) && (await souAdmin()) && (
          <Link href="/ajuste" className="aviso-ajuste">
            <span><b>Ajuste dos meses pronto para revisar</b><span className="sub">Os ganhos e as contas passam para o mês em que caem.</span></span>
            <IconChevR />
          </Link>
        )}
        <AvisosCartao publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} />
        {vr && <VrConfirmar valor={vr.valor} dia={vr.dia} />}
        {feitos < passos.length && (
          <section className="mc passos" aria-label="Primeiros passos">
            <div className="mc-tit">Primeiros passos <span>{feitos} de {passos.length}</span></div>
            <div className="mc-card">
              <div className="passos-barra"><i style={{ width: `${(feitos / passos.length) * 100}%` }} /></div>
              {passos.map((p) => (
                <div className={`pp ${p.ok ? "pp-ok" : ""}`} key={p.texto}>
                  <span className="pp-v" aria-hidden="true">{p.ok ? "✓" : ""}</span>
                  {p.ok ? <span className="pp-txt">{p.texto}</span> : p.acao ? <AbrirConversa className="pp-txt" texto={p.acao}>{p.texto}</AbrirConversa> : <Link href="/ajustes" className="pp-txt">{p.texto}</Link>}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mc" aria-label="Hoje">
          <div className="mc-tit">
            Hoje
            {nadaHoje && gastoHoje === 0 ? <Chip tone="good">Sem gastos</Chip> : gastoHoje === 0 ? <form action={nadaHojeAction}><button className="mc-acao">Nada hoje</button></form> : null}
          </div>
          <AbrirConversa className="mc-card hoje2">
            <span className="h2-num num"><b><Valor texto={money(gastoHoje)} /></b> de <Valor texto={money(orcHoje)} /></span>
            <span className="h2-barra"><i style={{ width: `${(pctHoje * 100).toFixed(1)}%` }} className={pctHoje >= 1 ? "passou" : ""} /></span>
            <span className="h2-nomes">{gastosHoje.length ? gastosHoje.map((b) => b.conta.toLowerCase()).slice(0, 4).join(", ") : "nada anotado ainda"}</span>
          </AbrirConversa>
        </section>

        <section className="mc" aria-label="Contas">
          <div className="mc-tit">Contas {m.aPagar > 0.004 ? <Link href="/agenda" className="mc-acao">A pagar <Valor texto={money(m.aPagar)} /></Link> : null}</div>
          <div className="mc-card linhas2">
            {proximas.length ? proximas.map((p, i) => (
              <Link href="/agenda" className="l2" key={i}>
                <span>{p.nome}</span>
                <span className={`l2-d ${p.data && p.data < hoje ? "neg" : ""}`}>{p.data ? (p.data < hoje ? "venceu" : ddmm(p.data)) : ""}</span>
                <b className="num"><Valor texto={money(p.valor)} /></b>
              </Link>
            )) : <span className="l2 vazio">Tudo pago este mês</span>}
          </div>
        </section>

        <section className="mc" aria-label="Metas">
          <div className="mc-tit">Metas</div>
          <Link href={casal ? "/casal" : "/plano"} className="mc-card metas2">
            {casal ? (
              <AnelPartes size={44} grossura={6} rotulo={`Meta do casal: ${pct(casal.pct)}`} partes={[...casal.aneis].sort((a, b) => Number(b.eu) - Number(a.eu)).map((a) => ({ pct: a.pct, cor: a.eu ? CORES_CASAL.eu : CORES_CASAL.outro }))} />
            ) : (
              <Anel pct={m.guardadoPct ?? 0} size={44} grossura={6} />
            )}
            <span className="m2-txt">
              {casal ? <><b>Casal {pct(casal.pct)}</b>{reserva != null ? <> · Reserva {pct(reserva)}</> : null}</> : <><b>Guardado <Valor texto={money(guardado)} /></b> de <Valor texto={money(m.guardadoPrevisto)} /></>}
            </span>
            <IconChevR />
          </Link>
        </section>

        <Link href={`/mes/${m.key}?completo=1`} className="ver-mes">Ver o mês completo <IconChevR /></Link>
      </SwipeMes>
    );
  }

  return (
    <SwipeMes prev={href(prev)} next={href(next)}>
      {topo}
      <header className="a-head">
        <div>
          <div className="eyb">
            {m.status === "aberto" ? "Em aberto" : m.status === "finalizado" ? "Mês fechado" : "A começar"}
            {clt
              ? m.status === "aberto" && (diasParaFim <= 0 ? " · último dia do mês" : ` · ${diasParaFim} ${diasParaFim === 1 ? "dia" : "dias"} até o fim do mês`)
              : <>
                  {" · "}
                  {m.status === "aberto"
                    ? m.diasUteisRestantes === 0 ? "nenhum dia útil restante" : `${m.diasUteisRestantes} ${m.diasUteisRestantes === 1 ? "dia útil restante" : "dias úteis restantes"}`
                    : `${m.diasUteis} dias úteis`}
                </>}
          </div>
          <h1>{MES(m.label)} <span>{m.key.slice(0, 4)}</span></h1>
        </div>
      </header>

      {/* Ajuste dos meses pendente */}
      {ehAtual && precisaAjuste(doc) && (await souAdmin()) && (
        <Link href="/ajuste" className="aviso-ajuste">
          <span><b>Ajuste dos meses pronto para revisar</b><span className="sub">Os ganhos e as contas passam para o mês em que caem na conta.</span></span>
          <IconChevR />
        </Link>
      )}

      {/* Avisos: enquanto este aparelho não recebe */}
      {ehAtual && <AvisosCartao publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} />}
      {vr && <VrConfirmar valor={vr.valor} dia={vr.dia} />}

      {/* Conta nova: cadastrar tudo colando a lista na conversa */}
      {ehAtual && doc.recurring.length === 0 && !doc.incomes.some((i) => i.tipo === "Fixo" && !i.auto) && (
        <AbrirConversa className="aviso-ajuste comecar" texto={MODELO_CADASTRO}>
          <span><b>Comece em 1 minuto</b><span className="sub">Abra a conversa e cole suas contas fixas e o salário, uma por linha. O banqueiro cadastra tudo de uma vez.</span></span>
          <IconChevR />
        </AbrirConversa>
      )}

      {/* Hoje */}
      {ehAtual && (
        <section className="hoje" aria-label="Hoje">
          <div className="hoje-topo">
            <span className="l">Hoje · {diaSemana}</span>
            {nadaHoje && gastoHoje === 0 && <Chip tone="good">Sem gastos hoje</Chip>}
          </div>
          <div className="a-line">
            <span>Gasto hoje{gastosHoje.length > 0 && <span className="sub">{gastosHoje.map((b) => b.conta).slice(0, 3).join(", ")}</span>}</span>
            <b className="num"><Valor texto={money(gastoHoje)} /></b>
          </div>
          {vencendo.map((v, i) => (
            <div className="a-line" key={i}>
              <span>{v.nome}<span className="sub">{v.data < hoje ? "vencida" : v.data === hoje ? "vence hoje" : "vence amanhã"}</span></span>
              <b className="num neg"><Valor texto={money(v.valor)} /></b>
            </div>
          ))}
          {vencendo.length > 0 && <Link href="/agenda" className="a-line a-link"><span>Ver a agenda de contas</span><IconChevR /></Link>}
          <div className="hoje-botoes">
            <AbrirConversa className="btn primary">Anotar gasto</AbrirConversa>
            {!nadaHoje && gastoHoje === 0 && (
              <form action={nadaHojeAction}><button className="btn">Nada hoje</button></form>
            )}
          </div>
        </section>
      )}

      {/* Painel */}
      <section className="painel">
        <div className="hero2">
          <div className="l">Gaste como quiser</div>
          <div className={`v num ${m.gasteComoQuiser < 0 ? "neg" : ""}`}><ContaNumero valor={m.gasteComoQuiser} chave={`gaste:${m.key}`}><Grande v={m.gasteComoQuiser} /></ContaNumero></div>
          <div className="s">{m.status === "finalizado" ? "O que sobrou no mês, depois das contas e do guardado." : `Sobra até ${ddmm(m.last)}, depois das contas e do guardado.`}</div>
        </div>
        <div className="kpis num">
          <div><span className="l">Recebido</span><span className="v"><Valor texto={money(m.recebido, { dash: true })} /></span></div>
          <div><span className="l">A receber</span><span className="v"><Valor texto={money(m.aReceber, { dash: true })} /></span></div>
          <div><span className="l">Pago</span><span className="v"><Valor texto={money(m.pago, { dash: true })} /></span></div>
          <div><span className="l">A pagar</span><span className={`v ${m.aPagar > 0.004 ? "neg" : ""}`}><Valor texto={money(m.aPagar, { dash: true })} /></span></div>
        </div>
        <div className="grupo">
          {/* sem contas nem ganhos ainda (conta nova), a meta não diz nada */}
          {!clt && (m.precisoGanhar > 0.004 || m.ganhos > 0.004) && (
            <div className="a-line">
              <span>Meta do mês<span className="sub"><M v={m.precisoGanhar} /> para guardar {pct(s.metaGuardar)}</span></span>
              {m.metaBatida ? (
                <Chip tone="good">Batida</Chip>
              ) : (
                <span className="small muted">faltam <M v={m.precisoGanhar - m.ganhos} />{m.precisoPorDiaUtil != null && m.status === "aberto" ? <> · <M v={m.precisoPorDiaUtil} />/dia útil</> : null}</span>
              )}
            </div>
          )}
          {(m.guardadoPrevisto > 0.004 || guardado > 0.004) && (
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
            <div className="a-note">Também dá para mandar “guardei 1000” na conversa.</div>
          </Folha>
          )}
          {ehAtual && (
            <Folha
              titulo="Conferir com o saldo do banco"
              className="a-line"
              gatilho={
                <>
                  <span>Conferir saldo do banco<span className="sub">{ultimaConf ? `última vez em ${new Date(ultimaConf.em).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}` : "veja se faltou anotar alguma coisa"}</span></span>
                  <span className="seta" aria-hidden="true">›</span>
                </>
              }
            >
              <SaldoForm ultima={ultimaConf ? new Date(ultimaConf.em).toLocaleDateString("pt-BR", { timeZone: "America/Recife" }) : null} />
            </Folha>
          )}
        </div>
      </section>

      {/* Avisos inteligentes */}
      {sugs.length > 0 && (
        <section className="sugs" aria-label="Sugestões">
          {sugs.map((sg) =>
            sg.tipo === "fixa" ? (
              <div className="sug" key={sg.chave}>
                <CatIcon cat={sg.categoria} />
                <div className="grow">
                  <b>{sg.nome} apareceu {sg.meses} meses seguidos</b>
                  <span className="sub"><Valor texto={money(sg.valor)} />{sg.dia ? ` por volta do dia ${sg.dia}` : ""}. Virar conta fixa? Assim ela entra sozinha todo mês e conta no Plano.</span>
                  <div className="sug-botoes">
                    <form action={virarFixaAction}>
                      <input type="hidden" name="conta" value={sg.nome} />
                      <input type="hidden" name="valor" value={String(sg.valor).replace(".", ",")} />
                      <input type="hidden" name="dia" value={sg.dia ?? ""} />
                      <input type="hidden" name="categoria" value={sg.categoria} />
                      <input type="hidden" name="chave" value={sg.chave} />
                      <button className="btn small primary">Virar conta fixa</button>
                    </form>
                    <form action={ignorarSugestaoAction}><input type="hidden" name="chave" value={sg.chave} /><button className="btn small">Agora não</button></form>
                  </div>
                </div>
              </div>
            ) : (
              <div className="sug" key={sg.chave}>
                <CatIcon cat={sg.categoria} />
                <div className="grow">
                  <b>{sg.categoria}: <Valor texto={money(sg.total)} /> este mês</b>
                  <span className="sub">Sua média é <Valor texto={money(sg.media)} />. Quer pôr um limite? O app avisa em 80% e quando passar.</span>
                  <div className="sug-botoes">
                    <Folha titulo={`Limite para ${sg.categoria}`} className="btn small primary" gatilho={<>Pôr limite</>}>
                      <form action={saveLimiteAction} className="stack">
                        <input type="hidden" name="categoria" value={sg.categoria} />
                        <label className="field"><span>Limite por mês</span><input className="input" name="limite" inputMode="decimal" defaultValue={String(Math.ceil((sg.media * 1.2) / 10) * 10)} /></label>
                        <button className="btn primary">Salvar limite</button>
                      </form>
                    </Folha>
                    <form action={ignorarSugestaoAction}><input type="hidden" name="chave" value={sg.chave} /><button className="btn small">Não</button></form>
                  </div>
                </div>
              </div>
            ),
          )}
        </section>
      )}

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
          {m.avulsas.map((b) => {
            if (b.fatura && m.fatura) {
              const f = m.fatura;
              return (
                <div className={`a-tr cc ${b.pago ? "feito" : ""}`} key="fatura">
                  <form action={toggleFaturaAction}>
                    <input type="hidden" name="month" value={m.key} />
                    <input type="hidden" name="pago" value={b.pago ? "0" : "1"} />
                    <Tick on={b.pago} label={b.pago ? "Desmarcar a fatura do cartão" : "Marcar a fatura do cartão como paga"} />
                  </form>
                  <Folha
                    titulo={`Fatura do cartão · ${MES(m.label).toLowerCase()}`}
                    className="a-hit"
                    gatilho={
                      <>
                        <span className="nome">
                          Fatura do cartão
                          <span className="sub">{b.status === "Vencida" ? <span className="neg">vencida</span> : `${f.aberta ? "aberta" : "fechada"} · vence dia ${b.dia}`}</span>
                        </span>
                        <span className="r">{f.itens.length}</span>
                        <span className="r"><Valor texto={money(b.valor)} /></span>
                      </>
                    }
                  >
                    <div className="folha-info num">
                      <div><span className="muted">Fecha</span><span>{ddmm(f.fecha)}</span></div>
                      <div><span className="muted">Vence</span><span>{ddmm(f.vence)}</span></div>
                      <div><b>Total</b><b><Valor texto={money(f.valor)} /></b></div>
                    </div>
                    <div className="a-tbl num">
                      {f.itens.map((x, i) => (
                        <div className="a-tr cat-tr" key={i}>
                          <CatIcon cat={x.cat} size={28} />
                          <span className="nome">{x.conta}<span className="sub">{ddmm(x.data)}{x.parcela ? ` · parcela ${x.parcela}` : ""}</span></span>
                          <span className="r"><Valor texto={money(x.valor)} /></span>
                        </div>
                      ))}
                    </div>
                    <div className="a-note">A fatura se monta sozinha com as compras no cartão. Para mudar o fechamento ou o vencimento, vá em Ajustes → Cartão de crédito.</div>
                  </Folha>
                </div>
              );
            }
            const linha = (
              <div className={`a-tr cc ${b.pago ? "feito" : ""}`}>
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
            );
            return b.origem === "planilha" ? (
              <div key={`b${b.id}`} className="swipe-row sem">{linha}</div>
            ) : (
              <SwipeRow
                key={`b${b.id}`}
                acao={
                  <form action={deleteBillAction}>
                    <input type="hidden" name="id" value={b.id} />
                    <button className="swipe-apagar">Apagar</button>
                  </form>
                }
              >
                {linha}
              </SwipeRow>
            );
          })}
          <Folha titulo="Nova conta ou gasto" className="a-tr a-add" gatilho={<span className="nome">+ Adicionar conta ou gasto</span>}>
            <BillAdd month={m.key} hoje={hoje} />
          </Folha>
          <div className="a-tr t ci"><span>Pago</span><span className="r"><Valor texto={money(m.pago)} /></span></div>
          <div className="a-tr t ci"><span>A pagar</span><span className={`r ${m.aPagar > 0.004 ? "neg" : ""}`}><Valor texto={money(m.aPagar)} /></span></div>
        </div>
        {totalAvulsas > 0 && m.recorrentes.length > 0 && <div className="a-note">Total de contas no mês: <M v={m.contas} /></div>}
        <Link href="/extrato" className="ver-tudo"><span>Ver todos os lançamentos</span><span className="seta" aria-hidden="true">›</span></Link>
      </section>

      {/* Ganhos */}
      <section className="a-sec">
        <div className="a-h">Ganhos <span><M v={m.ganhos} /></span></div>
        <div className="a-tbl num">
          <div className="a-tr h cg"><span>Ganho</span><span className="r">Valor</span><span className="r">Status</span></div>
          {m.incomes.filter((i) => !(clt && i.auto && i.ganho < 0.005)).map((i) => (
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
                    {i.status !== "Recebido" && (i.tipo === "Fixo" || i.tipo === "Comissão") && (
                      <span className="sub">cai dia {i.tipo === "Fixo" ? i.dia ?? s.diaFixo ?? 1 : s.diaComissao ?? 15}{m.status !== "aberto" ? ` de ${MES(m.label).toLowerCase()}` : ""}</span>
                    )}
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
              <IncomeEdit i={i} month={m.key} clt={clt} />
            </Folha>
          ))}
          <Folha titulo="Novo ganho" className="a-tr cg a-add" gatilho={<span className="nome">+ Adicionar ganho</span>}>
            <IncomeEdit month={m.key} clt={clt} />
          </Folha>
          <div className="a-tr t cg"><span>Total</span><span className="r"><Valor texto={money(m.ganhos)} /></span><span /></div>
        </div>
      </section>

      {/* Para onde foi */}
      {m.porCategoria.length > 0 && (
        <section className="a-sec">
          <div className="a-h">Para onde foi <span><Valor texto={money(totalCats)} /></span></div>
          <div className="a-tbl num">
            {m.porCategoria.map((g) => {
              const lim = doc.limites[g.categoria];
              const r = lim ? g.total / lim : null;
              return (
                <Folha
                  key={g.categoria}
                  titulo={g.categoria}
                  className="a-tr cat-tr"
                  gatilho={
                    <>
                      <CatIcon cat={g.categoria} />
                      <span className="nome">
                        {g.categoria}
                        {lim ? (
                          <>
                            <span className={`limbar ${r! >= 1 ? "passou" : r! >= 0.8 ? "perto" : ""}`}><i style={{ width: `${Math.min(100, (r ?? 0) * 100)}%` }} /></span>
                            <span className="sub">{pct(r)} de <Valor texto={money(lim)} /></span>
                          </>
                        ) : (
                          <span className="sub">{g.itens.length} {g.itens.length === 1 ? "item" : "itens"}</span>
                        )}
                      </span>
                      <span className="r"><Valor texto={money(g.total)} /></span>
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
                  <div className="a-note">O app avisa no celular quando chegar em 80% e quando passar do limite.</div>
                </Folha>
              );
            })}
          </div>
          <div className="a-note">Inclui as compras no cartão pelo dia da compra. A fatura em si não entra aqui, para não contar duas vezes.</div>
        </section>
      )}

      {/* Cartão de crédito */}
      {(cartao || m.comprasCartao.length > 0) && (
        <section className="a-sec">
          <div className="a-h">Cartão de crédito {cartao ? <span>fecha dia {cartao.fechamento} · vence dia {cartao.vencimento}</span> : <Link href="/ajustes">configurar</Link>}</div>
          {cartao && (
            <div className="cartao-box num">
              <div className="nm">{`Fatura de ${MES(monthLabel(chaveF)).toLowerCase()} · ${pagaF ? "paga" : fechaF && hoje < fechaF ? "aberta" : "fechada"}${venceF ? ` · vence ${ddmm(venceF)}` : ""}`}</div>
              <div className="vl"><Valor texto={money(vF?.valor ?? valorF)} /></div>
              {cartao.limite ? (
                <>
                  <div className="cbar"><i style={{ width: `${Math.min(100, (limiteUsado / cartao.limite) * 100)}%` }} /></div>
                  <div className="ft"><span>{pct(limiteUsado / cartao.limite)} do limite</span><span>disponível <Valor texto={money(Math.max(0, cartao.limite - limiteUsado))} /></span></div>
                </>
              ) : null}
              <div className="ft"><span>Fatura seguinte ({MES(monthLabel(addMonths(chaveF, 1))).toLowerCase()})</span><span><Valor texto={money(proxima)} /></span></div>
            </div>
          )}
          {m.comprasCartao.length > 0 && (
            <div className="a-tbl num">
              {m.comprasCartao.map((b) => (
                <Folha
                  key={b.id}
                  titulo={b.conta}
                  className="a-tr cat-tr"
                  gatilho={
                    <>
                      <CatIcon cat={b.cat} />
                      <span className="nome">{b.conta} {b.origem === "whatsapp" && <IconWhats />}<span className="sub">{b.dia ? `dia ${b.dia}` : "no mês"}{b.parcelas && b.parcelas > 1 ? ` · em ${b.parcelas}x` : ""}</span></span>
                      <span className="r"><Valor texto={money(b.valor)} /></span>
                    </>
                  }
                >
                  <BillEdit b={b} />
                </Folha>
              ))}
            </div>
          )}
          <div className="a-note">
            {cartao
              ? "As compras no cartão entram sozinhas na fatura certa, parceladas quando for o caso, e a fatura vira uma conta a pagar no mês do vencimento."
              : "Compras no cartão não somam nas contas do mês. Configure o fechamento e o vencimento em Ajustes → Cartão de crédito para a fatura se montar sozinha."}
          </div>
        </section>
      )}

      {/* Números do mês */}
      <details className="a-sec dobra">
        <summary className="a-h">Números do mês <span className="seta" aria-hidden="true">›</span></summary>
        <div className="a-tbl num">
          <div className="a-tr ci"><span>Contas do mês</span><span className="r"><M v={m.contas} /></span></div>
          <div className="a-tr ci"><span>Restante previsto (ganhos − contas)</span><span className={`r ${m.restantePrevisto < 0 ? "neg" : ""}`}><M v={m.restantePrevisto} /></span></div>
          {!clt && <div className="a-tr ci"><span>Ganho por dia útil</span><span className="r"><M v={m.ganhoPorDiaUtil} /></span></div>}
          {!clt && <div className="a-tr ci"><span>Contratos fechados</span><span className="r"><M v={m.contratosFechados} dash /></span></div>}
          {vs && (
            <div className="a-tr ci">
              <span>Comparado a {monthShort(prev).split("/")[0].toLowerCase()}</span>
              <span className="r small">ganhos {pct(vs.ganhos.variacao, 1, true)} · contas {pct(vs.contas.variacao, 1, true)}</span>
            </div>
          )}
        </div>
      </details>
      </div>
    </SwipeMes>
  );
}

