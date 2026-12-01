import Link from "next/link";
import { Lancar } from "@/components/Lancar";
import { MesView } from "@/components/MesView";
import { TopBar } from "@/components/TopBar";
import { Grande } from "@/components/Grande";
import { Valor } from "@/components/Valor";
import { IconChevR } from "@/components/icons";
import { nomeDoAdmin } from "@/lib/casal";
import { proximosCompromissos, quandoTexto } from "@/lib/compromissos";
import { daysInMonth, hourIn, isoDate, monthKeyOf, monthName, parseISO, todayISO } from "@/lib/dates";
import { diasAteFim, livreDoMes } from "@/lib/diaADia";
import { diaDoGasto } from "@/lib/diaDoGasto";
import { abertos, emAberto } from "@/lib/emprestimos";
import { money, pct } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { ADMIN, listarUsuarios, usuarioAtual } from "@/lib/store";

export const dynamic = "force-dynamic";

const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

/** As perguntas mais usadas, embaixo da conversa (o "O que posso pedir" tem o resto). */
const CHIPS: [string, string][] = [
  ["Gastei", "gastei "],
  ["Paguei", "paguei "],
  ["Recebi", "recebi "],
  ["Quanto já comprometi?", "quanto já tenho comprometido no mês que vem?"],
  ["3 maiores gastos", "quais os meus 3 maiores gastos?"],
  ["Minha agenda", "minha agenda"],
];

/**
 * Início, no caminho "Conversa": o número do mês num cartão, o resumo do dia como a primeira mensagem
 * e a conversa com o banqueiro na própria tela. No computador, o mês inteiro fica ao lado.
 */
export default async function Inicio() {
  const { doc, c } = await getComputed();
  const hoje = c.today ?? todayISO();
  const atual = monthKeyOf(hoje);
  const m = c.months.find((x) => x.key === atual) ?? c.overview.atual;
  const uid = await usuarioAtual();
  const nome = doc.apelido || (uid === ADMIN ? nomeDoAdmin() : (await listarUsuarios()).find((u) => u.id === uid)?.nome ?? "").split(" ")[0];
  const h = hourIn();
  const saudacao = `${h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}${nome ? `, ${nome}` : ""}`;

  let hero = null;
  let resumo: React.ReactNode = null;
  if (m) {
    const { livre, inicial } = livreDoMes(m);
    const gastosHoje = [...m.avulsas.filter((b) => !b.fatura && b.origem !== "planilha"), ...m.comprasCartao].filter((b) => diaDoGasto(b) === hoje);
    const gastoHoje = gastosHoje.reduce((a, b) => a + b.valor, 0);
    const dias = diasAteFim(m, hoje);
    const porDia = dias > 0 ? Math.max(0, (livre + gastoHoje) / dias) : 0;
    const pctLivre = inicial > 0 ? Math.max(0, Math.min(1, livre / inicial)) : 0;
    hero = (
      <section className="ic-hero" aria-label="Livre no mês">
        <div className="ic-rot">Livre em {monthName(atual).toLowerCase()}</div>
        <div className={`ic-num num ${livre < 0 ? "neg" : ""}`}><Grande v={livre} /></div>
        <div className="ic-sub num">
          {dias > 0 ? <><V v={porDia} /> por dia</> : "o mês acabou"}
          {!m.comeco && m.guardadoPrevisto > 0.004 ? <> · guardar <V v={m.guardadoPrevisto} /> ({pct(doc.settings.metaGuardar)})</> : null}
        </div>
        <div className="ic-barra" role="img" aria-label={`${pct(pctLivre)} do mês ainda livre`}><i style={{ width: `${(pctLivre * 100).toFixed(1)}%` }} /></div>
        <Link href="/mes" className="ic-mes">Ver o mês <IconChevR /></Link>
      </section>
    );

    // Resumo de hoje: as contas que vencem, a agenda, o que está perto do limite e o gasto do dia
    const { y, m: mo, d } = parseISO(hoje);
    const dataDe = (dia: number | null) => (dia == null ? null : isoDate(y, mo, Math.min(dia, daysInMonth(y, mo))));
    const contas = [
      ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: r.recurring.conta, valor: r.valor, data: dataDe(r.recurring.dia) })),
      ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, valor: b.valor, data: dataDe(b.dia) })),
    ];
    const venceHoje = contas.filter((x) => x.data === hoje);
    const vencidas = contas.filter((x) => x.data && x.data < hoje);
    const agenda = proximosCompromissos(doc, hoje, 1).filter((x) => x.data === hoje);
    const perto = m.porCategoria
      .map((g) => ({ g, lim: doc.limites[g.categoria] }))
      .filter((x) => x.lim && x.g.total / x.lim >= 0.8)
      .sort((a, b) => b.g.total / b.lim - a.g.total / a.lim)
      .slice(0, 2);
    const devolvem = abertos(doc).filter((e) => e.vence === hoje);
    const linhas: React.ReactNode[] = [
      ...vencidas.slice(0, 2).map((x, i) => <div className="lin neg" key={`v${i}`}><span>{x.nome} venceu</span><span className="num"><V v={x.valor} /></span></div>),
      ...venceHoje.slice(0, 3).map((x, i) => <div className="lin" key={`h${i}`}><span>{x.nome} vence hoje</span><span className="num"><V v={x.valor} /></span></div>),
      ...agenda.map((x) => <div className="lin" key={`a${x.id}`}><span>{x.titulo}</span><span>{quandoTexto(x, hoje)}</span></div>),
      ...devolvem.map((e) => <div className="lin" key={`e${e.id}`}><span>{e.pessoa} devolve hoje</span><span className="num"><V v={emAberto(e)} /></span></div>),
      ...perto.map((x) => (
        <div className="lin-barra" key={`l${x.g.categoria}`}>
          <div className="lin"><span>{x.g.categoria}</span><span>{pct(x.g.total / x.lim)} do limite</span></div>
          <div className="ic-barra fina"><i style={{ width: `${Math.min(100, (x.g.total / x.lim) * 100).toFixed(1)}%` }} /></div>
        </div>
      )),
      <div className="lin" key="hoje"><span>Gasto hoje</span><span className="num"><V v={gastoHoje} /> de <V v={porDia} /></span></div>,
    ];
    resumo = (
      <div className="bolha app ic-resumo">
        <div className="texto"><b>Resumo de hoje</b> <span className="muted">· {d} de {monthName(atual).toLowerCase()}</span></div>
        <div className="recibos"><div className="recibo resumo-dia">{linhas}</div></div>
      </div>
    );
  }

  return (
    <main className="wrap largo inicio-conv">
      <div className="ic-cols">
        <section className="ic-feed" aria-label="Conversa com o banqueiro">
          <TopBar titulo={saudacao} />
          {hero}
          <div className="conv ic-conv">
            <Lancar aberto topo={resumo} chips={CHIPS} />
          </div>
        </section>
        <aside className="ic-lado" aria-label="O mês">
          <MesView mes={atual} />
        </aside>
      </div>
    </main>
  );
}
