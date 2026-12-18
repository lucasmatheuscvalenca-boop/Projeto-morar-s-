import Link from "next/link";
import type { ReactNode } from "react";
import {
  deleteBillAction, devolverEmprestimoAction, responderAssinaturaAction, apagarEmprestimoAction, ignorarSugestaoAction, nadaHojeAction, receiveIncomeAction, fecharMesAction, pularComecoAction, semCartaoAction, voltarAContarAction, saveLimiteAction, startMonthAction, toggleBillAction,
  toggleFaturaAction, toggleRecurringAction, virarFixaAction,
} from "@/app/actions";
import { comecoAtivo, contaVazia, passosDoComeco } from "@/lib/comeco";
import { perguntarFechamento } from "@/lib/fechar";
import { cartaoDaCompra, chaveFaturaPaga, datasDoCartaoEstranhas, diasFechaVence, faturasDoCartao, listaCartoes, type BillView } from "@/lib/finance";
import { sugestoes } from "@/lib/sugestoes";
import { assinaturasDoCartao, avisosDeAssinatura, painelDeAssinaturas } from "@/lib/assinaturas";
import { avisosDoAno } from "@/lib/contasFixas";
import { achadoParaMostrar, chaveDoAchado, COMO_EVITAR, fraseDoAchado } from "@/lib/economia";
import { precisaAjuste } from "@/lib/ajusteMeses";
import { LigarTudoLinha } from "./LigarTudo";
import { linkDoAtalhoComprovante } from "@/lib/atalho";
import { VrConfirmar } from "./VrConfirmar";
import { vrAtual } from "@/lib/vr";
import { pushConfigured } from "@/lib/push";
import { souAdmin } from "@/lib/store";
import { ehCLT } from "@/lib/perfil";
import { CatIcon, MarcaIcon } from "./CatIcon";
import { AbrirConversa, ContaNumero, SwipeMes, SwipeRow } from "./Gestos";
import { SaldoForm } from "./SaldoForm";
import { addMonths, isoDate, monthDiff, monthKeyOf, monthLabel, monthName, parseISO, TIMEZONE } from "@/lib/dates";
import { money, pct } from "@/lib/money";
import { ensureMonth, getComputed, mesDoComeco } from "@/lib/repo";
import { computePlano } from "@/lib/plano";
import { Folha } from "./Folha";
import { BotoesCobrar } from "./CobrarPix";
import { BillAdd, BillEdit, GuardadoEdit, IncomeEdit, Tick } from "./forms";
import { IconCheck, IconChevL, IconChevR, IconMorar, IconWhats } from "./icons";
import { Olho } from "./Olho";
import { BotaoAjuda, BotaoMenu } from "./TopoBotoes";
import { Anel, AnelPartes } from "./Anel";
import { Carteira } from "./Carteira";
import { IrParaSecao, VerTodas } from "./MesCelular";
import { CORES_CASAL, verMetaCasal } from "@/lib/casal";
import { hojeDoMes, livreDoMes } from "@/lib/diaADia";
import { BadgeApp } from "./SemInternet";
import { contasDoBadge } from "@/lib/badge";
import { lembretesParados } from "@/lib/saude";
import { Secao } from "./Secao";
import { Chip } from "./ui";
import { Valor } from "./Valor";
import { Grande } from "./Grande";
import { categorizarCom, catsDe } from "@/lib/categorias";
import { Somar } from "./Somar";
import { SaldoDias } from "./SaldoDias";
import { apertoDoMes, projecaoSaldo } from "@/lib/projecao";
import { abertos, emAberto } from "@/lib/emprestimos";

const MES = (label: string) => label.split(" ")[0];
const minusc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

type LinhaConta = {
  chave: string;
  nome: string;
  valor: number;
  data: string | null;
  pago: boolean;
  sub?: string;
  tipo: "rec" | "bill" | "fatura";
  id: number;
  /** a categoria, para o ícone da linha no celular */
  cat?: string | null;
  b?: BillView;
  /** a fatura de qual cartão ("principal" ou o id do cartão extra) */
  cartao?: string;
};

/**
 * Aba Mês: todo mês é o mesmo painel. A faixa verde com o número que importa
 * (livre no mês de hoje, o que sobrou nos que passaram, o previsto nos que vêm)
 * e, embaixo, cada parte do mês numa linha que abre no lugar.
 */
export async function MesView({ mes }: { mes: string }) {
  let { doc, ds, c } = await getComputed();
  // quem vive de salário/bolsa: o mês seguinte já continua sozinho (ganho fixo, contas fixas e parcelas),
  // sem precisar tocar em "Começar"; até 12 meses à frente
  if (!c.months.some((v) => v.key === mes) && mes > monthKeyOf(c.today) && monthDiff(monthKeyOf(c.today), mes) <= 12 && (await ehCLT(ds.settings))) {
    await ensureMonth(mes);
    ({ doc, ds, c } = await getComputed());
  }
  const hoje = c.today;
  const atual = monthKeyOf(hoje);
  const m = c.months.find((v) => v.key === mes);
  const prev = addMonths(mes, -1);
  const next = addMonths(mes, 1);
  const href = (k: string) => (k === atual ? "/" : `/mes/${k}`);
  const quando = mes < atual ? "passado" : mes === atual ? "atual" : "futuro";
  const nome = MES(monthLabel(mes));
  const nomeMin = nome.toLowerCase();
  const ano = mes.slice(0, 4);
  const s = ds.settings;
  const clt = await ehCLT(s);

  const topo = (
    <div className="cv-topo">
      <div className="cv-mes">
        <Link href={href(prev)} className="cv-nav" aria-label={`Ir para ${monthLabel(prev).toLowerCase()}`}><IconChevL /></Link>
        <h1>{nome}{ano !== atual.slice(0, 4) && <small> {ano}</small>}</h1>
        <Link href={href(next)} className="cv-nav" aria-label={`Ir para ${monthLabel(next).toLowerCase()}`}><IconChevR /></Link>
      </div>
      <div className="acts">
        <Olho />
        <BotaoAjuda />
        <BotaoMenu />
      </div>
    </div>
  );

  // Mês que ainda não começou no app: o previsto (quando dá para prever) e o botão de começar
  if (!m) {
    // mês de antes de a pessoa começar no app: não conta, e não dá para "começar" ele
    const desde = mesDoComeco(doc);
    const antesDoComeco = Boolean(desde && mes < desde);
    const p = quando === "futuro" ? computePlano(ds, c, doc.metas, 12).meses.find((x) => x.key === mes) : undefined;
    const entra = p ? (clt ? p.entraFixo : p.entraMedia ?? p.entraFixo) : 0;
    const guardar = p ? (clt ? p.guardarFixo : p.guardarMedia ?? p.guardarFixo) : 0;
    const sobra = p ? (clt ? p.sobraFixo : p.sobraMedia ?? p.sobraFixo) : 0;
    return (
      <SwipeMes prev={href(prev)} next={href(next)}>
        <section className="cab-verde" aria-label={`${nome}: ainda não começou`}>
          {topo}
          {p ? (
            <>
              <div className="cv-rot">Previsto para {nomeMin}</div>
              <div className={`cv-num num ${sobra < 0 ? "neg" : ""}`}><Grande v={sobra} /></div>
              <div className="cv-sub num"><span>Entra <V v={entra} /></span> · <span>contas <V v={p.contas} /></span> · <span>guardar <V v={guardar} /></span></div>
            </>
          ) : antesDoComeco ? (
            <>
              <div className="cv-rot">Antes de você começar no app</div>
              <div className="cv-sub">O app conta a partir de {MES(monthLabel(desde!)).toLowerCase()}. O que aconteceu em {nomeMin} não entra nas contas.</div>
            </>
          ) : (
            <div className="cv-rot">{quando === "passado" ? "Nada anotado neste mês" : "Ainda não começou"}</div>
          )}
        </section>
        {/* antes do começo: o convite para voltar ao primeiro mês (na tela larga ocupa a altura que sobra, sem tela vazia) */}
        {antesDoComeco && (
          <div className="cz-tela-wrap">
            <section className="convite-vazio cz-tela cz-abaixo" aria-label="O começo">
              <b>Você começou em {MES(monthLabel(desde!)).toLowerCase()}</b>
              <p>Suas contas e gastos começam lá.</p>
              <Link href={href(desde!)} className="btn primary">Ir para {MES(monthLabel(desde!)).toLowerCase()}</Link>
            </section>
          </div>
        )}
        {!antesDoComeco && (
          <form action={startMonthAction} className="comecar-mes">
            <input type="hidden" name="month" value={mes} />
            <button className="btn primary block">Começar {nomeMin}</button>
            <span>Entram o ganho fixo, as contas fixas e as parcelas do mês.</span>
          </form>
        )}
      </SwipeMes>
    );
  }

  const guardado = m.guardado ?? 0;
  const diasParaFim = Math.round((Date.parse(m.last) - Date.parse(hoje)) / 86400000);
  const ehAtual = quando === "atual";
  const projecao = ehAtual ? projecaoSaldo(c, m, doc, hoje) : null;
  const devendo = ehAtual ? abertos(doc).sort((a, b) => (a.vence ?? "9").localeCompare(b.vence ?? "9")) : [];
  const admin = await souAdmin();
  // VR que entrou nos ganhos sem a pessoa dizer o valor: pede para confirmar
  const vr = ehAtual && doc.confirmarVR ? vrAtual(doc, hoje) : null;
  const { livre, inicial } = livreDoMes(m);

  // Hoje: o gasto de hoje e quanto dá para gastar por dia até o fim do mês. O limite de hoje é fixo no dia
  // (o livre de manhã dividido pelos dias que faltam); o "por dia até o fim" é o livre de agora dividido pelos
  // mesmos dias: cai na hora a cada gasto. A conta é a mesma do WhatsApp (hojeDoMes).
  // até o próximo dinheiro cair, o valor do dia vem do que está na conta (do saldo do banco ou, sem conferência, do que foi anotado)
  const aperto = projecao ? projecao.aperto : ehAtual ? apertoDoMes(c, m, doc, hoje) : null;
  const hojeM = hojeDoMes(m, hoje, undefined, aperto);
  // quem acabou de entrar e ainda não anotou nada: em vez de "R$ 0,00 por dia", o convite para o primeiro ganho
  const vazia = ehAtual && contaVazia(ds);
  // o que o livre separa para guardar (a mesma conta de livreDoMes), para a explicação ao tocar no número
  const reserva = m.comeco ? guardado : Math.max(guardado, m.guardadoPrevisto);
  const gastosHoje = hojeM.itens;
  const gastoHoje = hojeM.gasto;
  const dias = hojeM.dias;
  const orcHoje = hojeM.limite;
  const porDiaAgora = hojeM.porDia;
  const pctLivre = inicial > 0 ? Math.max(0, Math.min(1, livre / inicial)) : 0;
  const pctHoje = orcHoje > 0 ? Math.min(1, gastoHoje / orcHoje) : gastoHoje > 0 ? 1 : 0;
  const nadaHoje = doc.atividade.nadaEm === hoje;

  const { y: my, m: mm } = parseISO(m.key);
  const venceEm = (dia: number | null) => (dia == null ? null : isoDate(my, mm, Math.min(dia, new Date(my, mm, 0).getDate())));

  const faturaDoCartao = (cartao: string) => (cartao === "principal" ? m.fatura : m.faturasExtras.find((x) => x.cartaoId === cartao) ?? null);

  // ── Contas: as fixas, as parcelas, a fatura e as contas avulsas (os gastos do dia a dia ficam em "Para onde vai") ──
  const linhas: LinhaConta[] = [
    ...m.recorrentes.map((r) => ({
      chave: `r${r.recurring.id}`, nome: r.recurring.conta, valor: r.valor, data: venceEm(r.recurring.dia), pago: r.pago,
      sub: r.parcela !== "—" ? `parcela ${r.parcela}` : r.previsaoFatura != null ? (r.valor < r.previsaoFatura - 0.004 ? `resto da previsão de ${money(r.previsaoFatura)}` : "previsão do cartão") : undefined,
      tipo: "rec" as const, id: r.recurring.id, cat: r.cat,
    })),
    ...m.avulsas.filter((b) => b.fatura || b.tipo === "Fixa" || !b.pago).map((b) => {
      const cartao = b.fatura ? (b.cartaoId ?? "principal") : undefined;
      const fv = cartao ? faturaDoCartao(cartao) : null;
      return {
        chave: b.fatura ? `fatura:${cartao}` : `b${b.id}`, nome: b.conta, valor: b.pagoParcial ? b.valor - b.pagoParcial : b.valor, data: venceEm(b.dia), pago: b.pago,
        sub: fv
          ? `${fv.itens.length} ${fv.itens.length === 1 ? "compra" : "compras"}${b.pagoParcial ? ` · ${money(b.pagoParcial)} já pago` : ""}`
          : b.previsto && b.tipo === "Variável" ? "previsto" : undefined,
        tipo: b.fatura ? ("fatura" as const) : ("bill" as const), id: b.id, b, cartao, cat: b.cat,
      };
    }),
  ].sort((a, b) => Number(a.pago) - Number(b.pago) || (a.data ?? "9").localeCompare(b.data ?? "9"));
  const abertas = linhas.filter((l) => !l.pago);
  const vencidas = abertas.filter((l) => l.data && l.data < hoje).length;
  // no celular a lista começa pelas três próximas (ou, com tudo pago, pelas três primeiras)
  const naPrevia = new Set((abertas.length ? abertas : linhas).slice(0, 3).map((l) => l.chave));
  const somaL = (ls: LinhaConta[]) => ls.reduce((a, l) => a + l.valor, 0);

  // ── Para onde vai: por categoria, com cada lançamento ──
  type ItemCat = { chave: string; nome: string; valor: number; sub: string; b?: BillView };
  const porCat = new Map<string, ItemCat[]>();
  const poe = (cat: string, it: ItemCat) => porCat.set(cat, [...(porCat.get(cat) ?? []), it]);
  for (const r of m.recorrentes) poe(r.cat, { chave: `r${r.recurring.id}`, nome: r.recurring.conta, valor: r.valor, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : r.previsaoFatura != null ? "previsão do cartão" : "conta fixa" });
  for (const b of m.avulsas.filter((x) => !x.fatura)) poe(b.cat, { chave: `b${b.id}`, nome: b.conta, valor: b.valor, sub: `${b.previsto && !b.pago && b.tipo === "Variável" ? "previsto" : ""}${b.previsto && !b.pago && b.tipo === "Variável" && b.dia ? " · " : ""}${b.dia ? `dia\u00a0${b.dia}` : ""}`, b });
  for (const b of m.comprasCartao) poe(b.cat, { chave: `c${b.id}`, nome: b.conta, valor: b.valor, sub: `no cartão${b.dia ? ` · dia ${b.dia}` : ""}${b.parcelas && b.parcelas > 1 ? ` · em ${b.parcelas}x` : ""}`, b });
  const totalCats = m.porCategoria.reduce((a, g) => a + g.total, 0);

  // ── Cartões: de cada um, a fatura em destaque (no mês de hoje, a próxima a pagar), a seguinte e o limite usado ──
  const cartoes = listaCartoes(s);
  const cats = catsDe(doc);
  const infoCartoes = cartoes.map((cart) => {
    const fats = faturasDoCartao(ds.bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === cart.id), cart);
    const paga = (k: string) => doc.faturasPagas[chaveFaturaPaga(k, cart.id)] ?? false;
    const somaF = (k: string) => (fats.get(k) ?? []).reduce((a, i) => a + i.valor, 0);
    const chaveF = ehAtual ? [...fats.keys()].sort().find((k) => k >= m.key && !paga(k) && somaF(k) > 0) ?? m.key : m.key;
    const { y: fy, m: fm } = parseISO(chaveF);
    const venceF = isoDate(fy, fm, Math.min(cart.vencimento, new Date(fy, fm, 0).getDate()));
    const fechaMes = cart.vencimento > cart.fechamento ? chaveF : addMonths(chaveF, -1);
    const { y: cy, m: cm } = parseISO(fechaMes);
    const fechaF = isoDate(cy, cm, Math.min(cart.fechamento, new Date(cy, cm, 0).getDate()));
    const pagaF = paga(chaveF);
    const limiteUsado = [...fats.entries()].filter(([k]) => k >= atual && !paga(k)).reduce((a, [, xs]) => a + xs.reduce((b, i) => b + i.valor, 0), 0);
    return { cart, chaveF, venceF, fechaF, valorF: somaF(chaveF), pagaF, proxima: somaF(addMonths(chaveF, 1)), limiteUsado, estadoF: pagaF ? "paga" : hoje < fechaF ? "aberta" : "fechada" };
  });
  const cartao = infoCartoes[0] ?? null;
  const nomeCartao = (id: string | null | undefined) => (cartoes.length > 1 ? cartoes.find((x) => x.id === cartaoDaCompra({ cartaoId: id }, cartoes))?.nome ?? "" : "");

  // ── Guardado e metas ──
  const casal = await verMetaCasal(hoje);
  // primeiro mês começado no fim: conta o que foi guardado; os 30% começam no mês seguinte
  const proxMeta = c.months.find((v) => v.key === next)?.guardadoPrevisto ?? 0;
  const metaGuardado =
    m.comeco ? null
    : m.guardadoPct != null && m.guardadoPct >= 1 ? "feito"
    : quando === "passado" && m.guardadoPrevisto > 0 ? "faltou"
    : ehAtual && diasParaFim <= 5 && m.guardadoPrevisto > 0.004 ? (diasParaFim <= 0 ? "último dia" : diasParaFim === 1 ? "falta 1 dia" : `faltam ${diasParaFim} dias`)
    : null;

  // ── Só no mês de hoje: primeiros passos e sugestões ──
  const sugs = ehAtual ? sugestoes(c, { ignoradas: doc.sugestoesIgnoradas, limites: doc.limites, fixas: ds.recurring.map((r) => r.conta) }) : [];
  // assinaturas que se repetem nas faturas: o app pergunta se ainda usa
  const assin = ehAtual ? assinaturasDoCartao(c, { fixas: ds.recurring.map((r) => r.conta), respostas: doc.assinaturas ?? {}, hoje }) : [];
  const totalAssin = assin.reduce((s, a) => s + a.valor, 0);
  // conta de uma vez por ano chegando (60 dias): o susto vira parcela de guardar
  const doAno = ehAtual ? avisosDoAno(ds.recurring, ds.recurringPaid, hoje) : [];
  // a economia achada do mês que passou (juros, multa, tarifa, anuidade, IOF): só nos primeiros 10 dias
  const achado = ehAtual ? achadoParaMostrar(c, hoje, doc.sugestoesIgnoradas) : null;
  // assinatura com preço que subiu ou cobrada duas vezes no mês
  const avisoAssin = ehAtual ? avisosDeAssinatura(painelDeAssinaturas(c, ds.recurring, doc.assinaturas ?? {}), doc.assinaturas ?? {}, atual)[0] ?? null : null;
  const ultimaConf = doc.saldos[doc.saldos.length - 1];
  // começo guiado: os quatro passos (só para quem chegou há pouco e ainda não terminou)
  const passos = ehAtual && comecoAtivo(doc, hoje) ? passosDoComeco(doc) : [];
  // nos primeiros dias do mês: o que houve com o livre que sobrou no mês que acabou
  const fechamento = ehAtual ? perguntarFechamento(doc, hoje) : null;
  const feitos = passos.filter((p) => p.ok).length;
  const proximo = passos.find((p) => !p.ok);
  const ATALHOS_MES: [string, string, string][] = [["Gastei", "gastei ", "−"], ["Paguei", "paguei ", "✓"], ["Recebi", "recebi ", "+"], ["Guardei", "guardei ", "↑"]];
  const ganhos = m.incomes.filter((i) => !(i.auto && i.ganho < 0.005));
  // dinheiro de passagem do mês (fora das contas): a entrada e a saída
  const repasses = [
    ...doc.incomes.filter((i) => i.repasse && i.month === m.key).map((i) => ({ tipo: "ganho" as const, id: i.id, nome: i.descricao, valor: i.ganhoManual ?? i.valorRecebido ?? 0 })),
    ...doc.bills.filter((b) => b.repasse && b.month === m.key).map((b) => ({ tipo: "gasto" as const, id: b.id, nome: b.conta, valor: b.valor })),
  ];

  // Uma conta na lista: o círculo de pagar e, tocando no nome, os detalhes ou a edição
  const linhaConta = (l: LinhaConta) => {
    const venceu = !l.pago && l.data != null && l.data < hoje;
    const gatilho = (
      <>
        <span className="sl-ic"><MarcaIcon nome={l.nome} cat={l.cat} size={30} /></span>
        <span className="sl-n">{l.nome} {l.b?.origem === "whatsapp" && <IconWhats />}{l.sub && <small>{l.sub}</small>}</span>
        <span className={`sl-d ${venceu ? "neg" : ""}`}>{venceu ? "venceu" : l.data ? ddmm(l.data) : ""}</span>
        <b className="sl-v num"><V v={l.valor} /></b>
      </>
    );
    if (l.tipo === "rec") {
      const r = m.recorrentes.find((x) => x.recurring.id === l.id)!;
      return (
        <div className={`sl ck ${l.pago ? "feito" : ""}`} key={l.chave} data-v={l.valor} data-tipo="gasto">
          <form action={toggleRecurringAction}>
            <input type="hidden" name="id" value={l.id} />
            <input type="hidden" name="month" value={m.key} />
            <input type="hidden" name="pago" value={l.pago ? "0" : "1"} />
            <Tick on={l.pago} label={l.pago ? `Desmarcar ${l.nome}` : `Marcar ${l.nome} como paga`} />
          </form>
          <Folha titulo={l.nome} className="sl-hit" gatilho={gatilho}>
            <div className="folha-info num">
              <div><span className="muted">Tipo</span><span>{r.recurring.tipo === "Parcela" ? `Parcela ${r.parcela}` : "Conta fixa todo mês"}</span></div>
              <div><span className="muted">Valor</span><V v={r.valor} /></div>
              <div><span className="muted">Vencimento</span><span>{r.recurring.dia ? `dia ${r.recurring.dia}` : "sem dia"}</span></div>
              <div><span className="muted">Neste mês</span><span>{r.pago ? "Paga" : r.status}</span></div>
            </div>
            <Link href="/contas" className="btn block">Editar em Contas fixas</Link>
          </Folha>
        </div>
      );
    }
    const fl = l.tipo === "fatura" && l.cartao ? faturaDoCartao(l.cartao) : null;
    if (l.tipo === "fatura" && fl) {
      const f = fl;
      return (
        <div className={`sl ck ${l.pago ? "feito" : ""}`} key={l.chave} data-v={l.valor} data-tipo="gasto">
          <form action={toggleFaturaAction}>
            <input type="hidden" name="month" value={m.key} />
            <input type="hidden" name="cartao" value={l.cartao} />
            <input type="hidden" name="pago" value={l.pago ? "0" : "1"} />
            <Tick on={l.pago} label={l.pago ? `Desmarcar a ${minusc(l.nome)}` : `Marcar a ${minusc(l.nome)} como paga`} />
          </form>
          <Folha titulo={`${l.nome} · ${nomeMin}`} className="sl-hit" gatilho={gatilho}>
            <div className="folha-info num">
              <div><span className="muted">Fecha</span><span>{ddmm(f.fecha)}</span></div>
              <div><span className="muted">Vence</span><span>{ddmm(f.vence)}</span></div>
              <div><b>Total</b><b><V v={f.valor} /></b></div>
            </div>
            <div className="a-tbl num">
              {f.itens.map((x, i) => (
                <div className="a-tr cat-tr" key={i}>
                  <MarcaIcon nome={x.conta} cat={x.cat} size={28} />
                  <span className="nome">{x.conta}<span className="sub">{ddmm(x.data)}{x.parcela ? ` · parcela ${x.parcela}` : ""}</span></span>
                  <span className="r"><V v={x.valor} /></span>
                </div>
              ))}
            </div>
          </Folha>
        </div>
      );
    }
    const b = l.b!;
    const linha = (
      <div className={`sl ck ${l.pago ? "feito" : ""}`} data-v={l.valor} data-tipo="gasto">
        <form action={toggleBillAction}>
          <input type="hidden" name="id" value={b.id} />
          <input type="hidden" name="pago" value={b.pago ? "0" : "1"} />
          <Tick on={b.pago} label={b.pago ? `Desmarcar ${b.conta}` : `Marcar ${b.conta} como paga`} />
        </form>
        <Folha titulo={b.conta} className="sl-hit" gatilho={gatilho}>
          <BillEdit b={b} cartoes={cartoes} cats={cats} />
        </Folha>
      </div>
    );
    return b.origem === "planilha" ? (
      <div key={l.chave}>{linha}</div>
    ) : (
      <SwipeRow key={l.chave} acao={<form action={deleteBillAction}><input type="hidden" name="id" value={b.id} /><button className="swipe-apagar">Apagar</button></form>}>
        {linha}
      </SwipeRow>
    );
  };

  const colunasFaixa: [string, number, ReactNode][] =
    quando === "passado"
      ? [
          ["Entrou", m.ganhos, m.aReceber > 0.004 ? <>a receber <V v={m.aReceber} /></> : "tudo recebido"],
          ["Gastou", m.contas, m.aPagar > 0.004 ? <>a pagar <V v={m.aPagar} /></> : "contas e gastos"],
          ["Guardou", guardado, m.ganhos > 0.004 ? `${pct(guardado / m.ganhos)} do que entrou` : ""],
        ]
      : [
          ["Entra", m.ganhos, m.aReceber > 0.004 ? <>a receber <V v={m.aReceber} /></> : quando === "futuro" ? "previsto" : "tudo recebido"],
          ["Contas e gastos", m.contas, m.aPagar > 0.004 ? <>a pagar <V v={m.aPagar} /></> : "tudo pago"],
          m.comeco
            ? ["Guardado", guardado, "primeiro mês no app"]
            : [`Guardar ${pct(s.metaGuardar)}`, m.guardadoPrevisto, quando === "futuro" ? "do que entra" : <>guardado <V v={guardado} />{m.guardadoPrevisto > 0.004 ? ` · ${pct(guardado / m.guardadoPrevisto)}` : ""}</>],
        ];

  return (
    <SwipeMes prev={href(prev)} next={href(next)}>
      <section className="cab-verde painel-cab" aria-label={nome}>
        {topo}
        {ehAtual ? (
          <>
            {Math.abs(livre) < 100000 && <Carteira className="cv-carteira" />}
            <div className="cv-rot">Livre no mês</div>
            <div className={`cv-num num ${livre < 0 ? "neg" : ""}`}>
              {vazia ? (
                <ContaNumero valor={livre} chave={`livre:${m.key}`}><Grande v={livre} /></ContaNumero>
              ) : (
                /* tocou no número, a conta dele aparece (o desenho do painel não muda) */
                <Folha titulo="Livre no mês" classeFolha="explica" className="cv-toque" gatilho={<ContaNumero valor={livre} chave={`livre:${m.key}`}><Grande v={livre} /></ContaNumero>}>
                  <p>É o que sobra para gastar em {nomeMin}, depois das contas e do que é para guardar.</p>
                  <div className="folha-info num">
                    <div><span className="muted">Entra no mês</span><V v={m.ganhos} /></div>
                    <div><span className="muted">Contas e gastos</span><span>− <V v={m.contas} /></span></div>
                    <div><span className="muted">{m.comeco ? "Guardado" : "Para guardar"}</span><span>− <V v={reserva} /></span></div>
                    <div><b>Livre no mês</b><b><V v={livre} /></b></div>
                  </div>
                  <p className="muted">
                    Não é o dinheiro que está no banco hoje: esta conta já inclui o que ainda vai cair{m.aReceber > 0.004 ? <> (<V v={m.aReceber} /> a receber)</> : null} e as contas que ainda vão vencer.
                    {projecao ? " O dinheiro de verdade na conta, dia a dia, fica em “Saldo até o fim do mês”, mais abaixo. Por isso os dois números podem ser bem diferentes." : ""}
                  </p>
                </Folha>
              )}
            </div>
            {dias > 0 && vazia && (
              <div className="cv-pordia"><AbrirConversa className="cv-toque cv-convite" texto="recebi ">Anote seu primeiro ganho e eu digo quanto dá para gastar por dia <span aria-hidden="true">›</span></AbrirConversa></div>
            )}
            {dias > 0 && !vazia && (
              <div className="cv-pordia num">
                {livre < -0.004 ? "Sem folga até o fim do mês" : (
                  <Folha titulo="De onde vem o valor por dia" classeFolha="explica" className="cv-toque" gatilho={<><V v={porDiaAgora} /> por dia <span className="cv-ate">{hojeM.entra ? `até o dinheiro cair (dia ${hojeM.entra})` : "até o fim"}</span></>}>
                    {hojeM.entra && aperto ? (
                      <>
                        <p>
                          Hoje há <b><V v={Math.max(0, aperto.disponivel)} /></b> na conta para gastar, já tirando as contas que vencem antes de o próximo dinheiro cair.
                          {" "}Dividindo {aperto.dias === 1 ? "por 1 dia" : `pelos ${aperto.dias} dias`} {aperto.proximoMes ? `até o dinheiro cair, no dia ${aperto.entra} do mês que vem` : aperto.semData ? "até o fim do mês (o ganho que falta não tem dia marcado)" : `até o dia ${aperto.ate}, a véspera de o dinheiro cair`}, dá <b><V v={porDiaAgora} /> por dia</b>.
                        </p>
                        <p className="muted">O Livre no mês (<V v={livre} />) conta com dinheiro que ainda não entrou. Até ele cair, só dá para gastar o que já está na conta.</p>
                        <p className="muted">Se você paga adiantado uma conta que só vence {aperto.proximoMes || aperto.semData ? "depois de o dinheiro cair" : `no dia ${aperto.entra} ou depois`}, este valor diminui: o dinheiro sai da conta agora e sobra menos até lá. Quando o dinheiro cair, o valor sobe de novo.</p>
                      </>
                    ) : (
                      <>
                        <p>É o Livre no mês (<b><V v={livre} /></b>) dividido {dias === 1 ? "por 1 dia, o de hoje" : `pelos ${dias} dias que faltam em ${nomeMin}, contando hoje`}: <b><V v={porDiaAgora} /> por dia</b>.</p>
                        <p className="muted">Ele cai na hora a cada gasto que você anota e sobe quando entra um ganho.</p>
                      </>
                    )}
                  </Folha>
                )}
              </div>
            )}
            {m.comeco && <div className="cv-sub num">Primeiro mês: conta o que você guardou{proxMeta > 0.004 ? <> · em {MES(monthLabel(next)).toLowerCase()}, guardar <V v={proxMeta} /></> : null}</div>}
            <div className="cv-barra" role="img" aria-label={`${pct(pctLivre)} do mês ainda livre`}><i style={{ width: `${(pctLivre * 100).toFixed(1)}%` }} /></div>
            <div className="cv-atalhos">
              {ATALHOS_MES.map(([rot, txt, ic]) => (
                <AbrirConversa key={rot} className="cv-at" texto={txt}><i aria-hidden="true">{ic}</i><span>{rot}</span></AbrirConversa>
              ))}
            </div>
          </>
        ) : quando === "passado" ? (
          <>
            <div className="cv-rot">Sobrou em {nomeMin}</div>
            <div className={`cv-num num ${m.gasteComoQuiser < 0 ? "neg" : ""}`}><Grande v={m.gasteComoQuiser} /></div>
            <div className="cv-sub num so-cel"><span>Entrou <V v={m.ganhos} /></span> · <span>gastou <V v={m.contas} /></span> · <span>guardou <V v={guardado} /></span></div>
          </>
        ) : (
          <>
            <div className="cv-rot">Previsto para {nomeMin}</div>
            <div className={`cv-num num ${livre < 0 ? "neg" : ""}`}><Grande v={livre} /></div>
            <div className="cv-sub num so-cel"><span>Entra <V v={m.ganhos} /></span> · <span>contas <V v={m.contas} /></span> · <span>guardar <V v={m.guardadoPrevisto} /></span></div>
          </>
        )}
        {/* no computador: os números do mês lado a lado */}
        <div className="cv-cols">
          {colunasFaixa.map(([rot, v, sub]) => (
            <div className="cv-col" key={rot}><span>{rot}</span><b className="num"><V v={v} /></b><small>{sub}</small></div>
          ))}
        </div>
      </section>

      {/* no celular: a meta de guardar logo abaixo dos atalhos; tocou, abre "Guardado" */}
      {ehAtual && (
        <IrParaSecao alvo="mes:guardado" className="meta-topo">
          <Anel pct={m.guardadoPrevisto > 0.004 ? guardado / m.guardadoPrevisto : guardado > 0.004 ? 1 : 0} size={44} grossura={7} cor="var(--accent)" />
          <span className="mt-txt">
            <b>{!m.comeco && m.guardadoPrevisto > 0.004 ? `Meta de guardar (${pct(s.metaGuardar)})` : "Guardado"}</b>
            <span className="num">
              {!m.comeco && m.guardadoPrevisto > 0.004 ? <><strong><V v={guardado} /></strong> de <V v={m.guardadoPrevisto} /></> : <><strong><V v={guardado} /></strong>{m.comeco ? " · primeiro mês no app" : " · sem meta este mês"}</>}
            </span>
          </span>
          <IconChevR />
        </IrParaSecao>
      )}

      {ehAtual && (
        <>
          <BadgeApp n={contasDoBadge(c, hoje)} />
          {admin && lembretesParados(doc) > 0 && (
            <Link href="/ajustes" className="aviso-ajuste">
              <span><b>Os lembretes estão parados</b><span className="sub">Há {lembretesParados(doc)} horas o agendador não roda. Confira a Vercel e o GitHub.</span></span>
              <IconChevR />
            </Link>
          )}
          {admin && precisaAjuste(doc) && (
            <Link href="/ajuste" className="aviso-ajuste">
              <span><b>Ajuste dos meses pronto para revisar</b><span className="sub">Os ganhos e as contas passam para o mês em que caem.</span></span>
              <IconChevR />
            </Link>
          )}
          {fechamento && (
            <section className="fechar-linha" aria-label={`Fechar ${MES(monthLabel(fechamento.mes)).toLowerCase()}`}>
              <p>
                <b>{MES(monthLabel(fechamento.mes))} acabou com <V v={fechamento.valor} /> de livre.</b>{" "}
                <span className="muted">O que aconteceu com esse dinheiro?</span>
              </p>
              <div className="fl-botoes">
                <form action={fecharMesAction}>
                  <input type="hidden" name="mes" value={fechamento.mes} />
                  <input type="hidden" name="modo" value="gasto" />
                  <button className="btn small primary">Gastei sem anotar</button>
                </form>
                <form action={fecharMesAction}>
                  <input type="hidden" name="mes" value={fechamento.mes} />
                  <input type="hidden" name="modo" value="sobra" />
                  <button className="btn small">Passou para {nomeMin}</button>
                </form>
                <form action={fecharMesAction}>
                  <input type="hidden" name="mes" value={fechamento.mes} />
                  <input type="hidden" name="modo" value="certo" />
                  <button className="btn-texto">Está certo assim</button>
                </form>
              </div>
            </section>
          )}
          <LigarTudoLinha publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} linkAtalho={ehAtual ? await linkDoAtalhoComprovante() : null} />
          {vr && <VrConfirmar valor={vr.valor} dia={vr.dia} />}
          {passos.length > 0 && feitos < passos.length && (
            <details className="passos2" aria-label="Começo em 4 passos">
              <summary>
                <div className="p2-tit"><b>Começo · {feitos} de {passos.length}</b>{proximo && <span>agora: {proximo.texto.toLowerCase()}</span>}<span className="p2-s" aria-hidden="true"><IconChevR /></span></div>
                <div className="passos-barra"><i style={{ width: `${(feitos / passos.length) * 100}%` }} /></div>
              </summary>
              {passos.map((p) => (
                <div className={`pp ${p.ok ? "pp-ok" : ""} ${p === proximo ? "pp-agora" : ""}`} key={p.chave}>
                  <span className="pp-v" aria-hidden="true">{p.ok ? "✓" : p.n}</span>
                  {p.ok ? <span className="pp-txt">{p.texto}</span> : <AbrirConversa className="pp-txt" texto={p.modelo || undefined}>{p.texto}</AbrirConversa>}
                  {!p.ok && p.chave === "cartao" && (
                    <form action={semCartaoAction}><button className="btn-texto">Não uso cartão</button></form>
                  )}
                </div>
              ))}
              <form action={pularComecoAction} className="p2-pular"><button className="btn-texto">Já sei usar: tirar os passos</button></form>
            </details>
          )}
          {achado && (
            <div className="sug eco">
              <span className="eco-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></svg>
              </span>
              <div className="grow">
                <b>Achei <V v={achado.total} /> em {monthName(achado.mes).toLowerCase()}</b>
                <span className="sub">{fraseDoAchado(achado).replace(/R\$ /g, "R$\u00a0")}. Dinheiro que dá para não pagar.</span>
                <div className="sug-botoes">
                  <Folha titulo="Como evitar" className="btn small primary" gatilho={<>Como evitar</>}>
                    <div className="eco-dicas">
                      {achado.grupos.map((g) => (
                        <div className="eco-dica" key={g.tipo}>
                          <b>{g.rotulo}: <V v={g.valor} /></b>
                          <p>{COMO_EVITAR[g.tipo]}</p>
                        </div>
                      ))}
                      <p className="small muted">Achei nos gastos que você anotou e nos extratos. O total do ano fica no Resumo.</p>
                    </div>
                  </Folha>
                  <form action={ignorarSugestaoAction}><input type="hidden" name="chave" value={chaveDoAchado(achado.mes)} /><button className="btn small">Dispensar</button></form>
                </div>
              </div>
            </div>
          )}
          {doAno.length > 0 && (
            <div className="sug ano">
              <MarcaIcon nome={doAno[0].r.conta} cat={doAno[0].r.categoria ?? categorizarCom(doAno[0].r.conta, cats.regras)} size={34} />
              <div className="grow">
                <b>{doAno[0].r.conta} chega em {doAno[0].r.dia ? `${doAno[0].data.slice(8, 10)}/${doAno[0].data.slice(5, 7)}` : monthName(doAno[0].mes).toLowerCase()}: <V v={doAno[0].r.valor} /></b>
                <span className="sub">
                  {doAno[0].faltam > 1 ? <>Separando <V v={doAno[0].guardarAteLa} /> por mês até lá, o mês do vencimento não aperta.</> : <>Já entra nas contas do mês que vem.</>}
                  {doAno.length > 1 && <> Depois vem {doAno.slice(1).map((x) => x.r.conta).join(" e ")}.</>}
                </span>
                <div className="sug-botoes">
                  <Link href="/contas" className="btn small">Ver as do ano</Link>
                </div>
              </div>
            </div>
          )}
          {avisoAssin && (
            <div className="sug assin-aviso">
              <MarcaIcon nome={avisoAssin.a.nome} cat={avisoAssin.a.cat} size={34} />
              <div className="grow">
                {avisoAssin.tipo === "repetida" ? (
                  <>
                    <b>{avisoAssin.a.nome} veio 2 vezes na fatura</b>
                    <span className="sub">Duas cobranças de <V v={avisoAssin.a.valor} /> em poucos dias. Se for erro, peça o estorno no app do cartão.</span>
                  </>
                ) : (
                  <>
                    <b>{avisoAssin.a.nome} subiu: <V v={avisoAssin.a.antes ?? 0} /> → <V v={avisoAssin.a.valor} /></b>
                    <span className="sub">São <V v={(avisoAssin.a.valor - (avisoAssin.a.antes ?? 0)) * 12} /> a mais no ano. Ainda vale a pena?</span>
                  </>
                )}
                <div className="sug-botoes">
                  <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={avisoAssin.chave} /><input type="hidden" name="status" value="uso" /><button className="btn small primary">{avisoAssin.tipo === "repetida" ? "Já vi" : "Ainda vale"}</button></form>
                  {avisoAssin.tipo === "subiu" && avisoAssin.a.origem === "cartao" && (
                    <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={avisoAssin.a.chave} /><input type="hidden" name="status" value="cancelei" /><input type="hidden" name="valor" value={avisoAssin.a.valor} /><button className="btn small">Cancelei</button></form>
                  )}
                  <Link href="/contas" className="btn small">Ver assinaturas</Link>
                </div>
              </div>
            </div>
          )}
          {assin.length > 0 && (
            <div className="sug assin">
              <span className="assin-logos" aria-hidden="true">
                {assin.slice(0, 3).map((a) => <MarcaIcon key={a.chave} nome={a.nome} cat={a.cat} size={34} />)}
              </span>
              <div className="grow">
                <b>{assin.length === 1 ? `${assin[0].nome} se repete todo mês no cartão` : `${assin.length} assinaturas no cartão`}</b>
                <span className="sub"><V v={totalAssin} /> por mês. {assin.length === 1 ? "Ainda usa?" : "Ainda usa todas?"}</span>
                <div className="sug-botoes">
                  {assin.length === 1 ? (
                    <>
                      <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={assin[0].chave} /><input type="hidden" name="status" value="uso" /><button className="btn small primary">Ainda uso</button></form>
                      <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={assin[0].chave} /><input type="hidden" name="status" value="cancelei" /><input type="hidden" name="valor" value={assin[0].valor} /><button className="btn small">Cancelei</button></form>
                    </>
                  ) : (
                    <Folha titulo="Assinaturas no cartão" className="btn small primary" gatilho={<>Ver uma por uma</>}>
                      <div className="assin-lista">
                        {assin.map((a) => (
                          <div className="assin-l" key={a.chave}>
                            <MarcaIcon nome={a.nome} cat={a.cat} size={36} />
                            <span className="sl-n">{a.nome}<small>apareceu em {a.meses} faturas</small></span>
                            <b className="sl-v num"><V v={a.valor} /></b>
                            <div className="assin-bt">
                              <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={a.chave} /><input type="hidden" name="status" value="uso" /><button className="btn small">Ainda uso</button></form>
                              <form action={responderAssinaturaAction}><input type="hidden" name="chave" value={a.chave} /><input type="hidden" name="status" value="cancelei" /><input type="hidden" name="valor" value={a.valor} /><button className="btn small">Cancelei</button></form>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="small muted" style={{ margin: "12px 0 0" }}>O que você cancelar some daqui. Se voltar a aparecer na fatura, eu pergunto de novo.</p>
                    </Folha>
                  )}
                </div>
              </div>
            </div>
          )}
          {sugs.map((sg) => (
            <div className="sug" key={sg.chave}>
              <CatIcon cat={sg.categoria} />
              <div className="grow">
                {sg.tipo === "fixa" ? (
                  <>
                    <b>{sg.nome} apareceu {sg.meses} meses seguidos</b>
                    <span className="sub"><V v={sg.valor} />{sg.dia ? ` por volta do dia ${sg.dia}` : ""}. Virar conta fixa?</span>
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
                  </>
                ) : (
                  <>
                    <b>{sg.categoria}: <V v={sg.total} /> este mês</b>
                    <span className="sub">A média é <V v={sg.media} />. Pôr um limite? O app avisa em 80% e quando passar.</span>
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
                  </>
                )}
              </div>
            </div>
          ))}
        </>
      )}

      <div className="secoes painel-secoes">
        <div className="pcol pcol-a">
        {/* Contas */}
        <Secao
          className={`o-2 contas-cel ${linhas.length > naPrevia.size ? "so-previa" : ""}`}
          fixaNoPc
          abertaNoCelular={ehAtual}
          id="mes:contas"
          titulo="Contas"
          sub={
            abertas.length
              ? <>{abertas.length} para pagar{vencidas ? <span className="neg"> · {vencidas} {vencidas === 1 ? "vencida" : "vencidas"}</span> : abertas[0].data ? <span className="prox"> · próxima {ddmm(abertas[0].data)}</span> : ""}</>
              : linhas.length ? "tudo pago" : "nenhuma conta"
          }
          valor={<V v={abertas.length ? somaL(abertas) : somaL(linhas)} />}
        >
          <div className="somar-box" data-somar={`contas-${m.key}`}>
            {linhas.map((l) => <div className={`lc ${naPrevia.has(l.chave) ? "na-previa" : ""}`} key={l.chave}>{linhaConta(l)}</div>)}
          </div>
          {linhas.length > naPrevia.size && <VerTodas>Ver todas as contas</VerTodas>}
          <Folha titulo="Nova conta ou gasto" className="sl add" gatilho={<span>+ Adicionar conta ou gasto</span>}>
            <BillAdd month={m.key} hoje={hoje} cats={cats} />
          </Folha>
          {linhas.length > 0 && (
            <div className="sl tot num"><span>Pago <V v={somaL(linhas.filter((l) => l.pago))} /></span><Somar alvo={`[data-somar="contas-${m.key}"]`} item=".sl[data-v]" /><span>A pagar <b className={abertas.length ? "neg" : ""}><V v={somaL(abertas)} /></b></span></div>
          )}
        </Secao>

        {/* Saldo na conta dia a dia (só no mês de hoje) */}
        {projecao && (
          <Secao
            className="o-3"
            id="mes:saldo"
            titulo="Saldo até o fim do mês"
            sub={projecao.negativoEm ? <span className="neg">fica negativo dia {ddmm(projecao.negativoEm.data)}</span> : `mais apertado: ${projecao.menor.data === hoje ? "hoje" : ddmm(projecao.menor.data)}`}
            valor={<V v={projecao.fim.saldo} />}
            neg={projecao.fim.saldo < 0}
          >
            <div className="sl-graf"><SaldoDias p={projecao} /></div>
            <p className="sl-explica">
              É o dinheiro na conta do banco, dia a dia, se você pagar as contas e gastar todo o Livre. Parte do saldo conferido em {ddmm(new Date(projecao.conferidoEm).toLocaleDateString("sv-SE", { timeZone: TIMEZONE }))}.
              {" "}O Livre no mês é outra conta: o que entra no mês menos as contas e o que é para guardar.
              {projecao.fim.saldo < -0.004 && livre > 0.004 ? " Se termina abaixo de zero com Livre sobrando, há menos dinheiro no banco do que o anotado aqui: pode faltar anotar um gasto. Confira o saldo de novo." : ""}
            </p>
          </Secao>
        )}

        {/* Cartões */}
        {(cartao || m.comprasCartao.length > 0) && (
          <Secao
            className="o-5"
            fixaNoPc
            id="mes:cartao"
            titulo={infoCartoes.length > 1 ? "Cartões" : "Cartão"}
            sub={
              infoCartoes.length > 1 ? `${infoCartoes.length} cartões · a próxima fatura de cada um`
              : cartao ? `fatura ${cartao.estadoF} · vence ${ddmm(cartao.venceF)}`
              : "sem fechamento e vencimento"
            }
            valor={<V v={cartao ? infoCartoes.reduce((a, x) => a + x.valorF, 0) : m.totalCartao} />}
          >
            {cartao ? (
              infoCartoes.map((x) => (
                <div className="cartao-bloco" key={x.cart.id}>
                  {infoCartoes.length > 1 && (
                    <div className="sl"><span className="sl-n"><b>{x.cart.nome}</b><small>fatura {x.estadoF} · vence {ddmm(x.venceF)}</small></span><b className="sl-v num"><V v={x.valorF} /></b></div>
                  )}
                  {x.cart.limite ? (
                    <div className="sl">
                      <span className="sl-n">Limite usado<span className="limbar largo"><i style={{ width: `${Math.min(100, (x.limiteUsado / x.cart.limite) * 100)}%` }} /></span><small>{pct(x.limiteUsado / x.cart.limite)} · disponível <V v={Math.max(0, x.cart.limite - x.limiteUsado)} /></small></span>
                      <b className="sl-v num"><V v={x.limiteUsado} /></b>
                    </div>
                  ) : null}
                  <div className="sl"><span className="sl-n">Fecha</span><span className="sl-v num">{ddmm(x.fechaF)}</span></div>
                  {datasDoCartaoEstranhas(x.cart) && (
                    <Link href="/ajustes#cartao" className="sl sl-hit2"><span className="sl-n neg">Confira as datas do cartão<small>assim a fatura vence {diasFechaVence(x.cart)} dias depois de fechar; nos bancos são 7 a 10</small></span><IconChevR /></Link>
                  )}
                  <div className="sl"><span className="sl-n">Fatura de {MES(monthLabel(addMonths(x.chaveF, 1))).toLowerCase()}<small>a seguinte</small></span><b className="sl-v num"><V v={x.proxima} /></b></div>
                </div>
              ))
            ) : (
              <Link href="/ajustes#cartao" className="sl sl-hit2"><span className="sl-n">Configurar o cartão<small>para a fatura se montar sozinha</small></span><IconChevR /></Link>
            )}
            {m.comprasCartao.length > 0 && <div className="sl-sub">Compras em {nomeMin}</div>}
            {m.comprasCartao.map((b) => (
              <Folha key={b.id} titulo={b.conta} className="sl sl-hit2 com-ic" gatilho={<><MarcaIcon nome={b.conta} cat={b.cat} size={30} /><span className="sl-n">{b.conta} {b.origem === "whatsapp" && <IconWhats />}<small>{[nomeCartao(b.cartaoId), b.dia ? `dia\u00a0${b.dia}` : "no mês", b.parcelas && b.parcelas > 1 ? `em ${b.parcelas}x` : ""].filter(Boolean).join(" · ")}</small></span><b className="sl-v num"><V v={b.valor} /></b></>}>
                <BillEdit b={b} cartoes={cartoes} cats={cats} />
              </Folha>
            ))}
          </Secao>
        )}

        </div>
        {(ehAtual || m.porCategoria.length > 0) && (
          <div className="pcol pcol-b">
        {/* Para onde vai */}
        {m.porCategoria.length > 0 && (
          <Secao className="o-4" fixaNoPc id="mes:categorias" titulo="Para onde vai" sub={m.porCategoria.slice(0, 3).map((g) => g.categoria).join(", ")} valor={<V v={totalCats} />}>
            {m.porCategoria.map((g) => {
              const lim = doc.limites[g.categoria];
              const r = lim ? g.total / lim : null;
              const itens = porCat.get(g.categoria) ?? [];
              return (
                <details className="sl-cat" key={g.categoria}>
                  <summary>
                    <CatIcon cat={g.categoria} size={30} />
                    <span className="sl-n">
                      {g.categoria}
                      {lim ? (
                        <>
                          <span className={`limbar ${r! >= 1 ? "passou" : r! >= 0.8 ? "perto" : ""}`}><i style={{ width: `${Math.min(100, (r ?? 0) * 100)}%` }} /></span>
                          <small>{pct(r)} de <V v={lim} /></small>
                        </>
                      ) : (
                        <small>{itens.length} {itens.length === 1 ? "lançamento" : "lançamentos"}</small>
                      )}
                    </span>
                    <b className="sl-v num"><V v={g.total} /></b>
                    <span className="sec-s" aria-hidden="true"><IconChevR /></span>
                  </summary>
                  <div className="sl-cat-corpo">
                    {itens.map((it) =>
                      it.b ? (
                        <Folha key={it.chave} titulo={it.b.conta} className="sl sl-hit2" gatilho={<><span className="sl-n">{it.nome}{it.sub && <small>{it.sub}</small>}</span><b className="sl-v num"><V v={it.valor} /></b></>}>
                          <BillEdit b={it.b} cartoes={cartoes} cats={cats} />
                        </Folha>
                      ) : (
                        <Link key={it.chave} href="/contas" className="sl sl-hit2"><span className="sl-n">{it.nome}<small>{it.sub}</small></span><b className="sl-v num"><V v={it.valor} /></b></Link>
                      ),
                    )}
                    <form action={saveLimiteAction} className="sl sl-limite">
                      <input type="hidden" name="categoria" value={g.categoria} />
                      <label className="sl-n">Limite por mês<input className="input" name="limite" inputMode="decimal" defaultValue={lim ? String(lim).replace(".", ",") : ""} placeholder="sem limite" aria-label={`Limite por mês para ${g.categoria}`} /></label>
                      <button className="btn small">Salvar</button>
                    </form>
                  </div>
                </details>
              );
            })}
            {m.avulsas.some((b) => !b.fatura) || m.comprasCartao.length > 0 ? <Link href={`/extrato?mes=${m.key}`} className="sl-ver-todos">ver todos os lançamentos</Link> : null}
          </Secao>
        )}

        {/* Hoje */}
        {ehAtual && (
          <div className="sec hoje3 o-1">
            <AbrirConversa className="h3-toque">
              <span className="sec-t"><b>Hoje</b><small>{gastosHoje.length ? gastosHoje.map((b) => b.conta.toLowerCase()).slice(0, 4).join(", ") : nadaHoje ? "dia sem gastos" : "nada anotado ainda"}</small></span>
              <span className="sec-v num"><V v={gastoHoje} /> <small>{orcHoje > 0.004 ? <>de <V v={orcHoje} /></> : vazia ? "anote um ganho" : "sem folga hoje"}</small></span>
              <span className="h2-barra"><i style={{ width: `${(pctHoje * 100).toFixed(1)}%` }} className={pctHoje >= 1 ? "passou" : ""} /></span>
            </AbrirConversa>
            {hojeM.previsto > 0.004 && <p className="h3-nota">+ <V v={hojeM.previsto} /> que já estava previsto (não conta no de hoje)</p>}
            {hojeM.noCartaoDepois > 0.004 && <p className="h3-nota">+ <V v={hojeM.noCartaoDepois} /> no cartão, na fatura do mês que vem</p>}
            {!nadaHoje && gastosHoje.length === 0 && <form action={nadaHojeAction} className="h3-nada"><button className="mc-acao">Nada hoje</button></form>}
          </div>
        )}

          </div>
        )}
        <div className="pcol pcol-c">
        {/* Quem me deve (no mês de hoje, quando tem alguém devendo) */}
        {ehAtual && devendo.length > 0 && (
          <Secao
            className="o-6"
            id="mes:devendo"
            titulo="Quem me deve"
            sub={devendo.map((e) => e.pessoa).slice(0, 3).join(", ")}
            valor={<V v={devendo.reduce((a, e) => a + emAberto(e), 0)} />}
          >
            {devendo.map((e) => {
              const venceu = e.vence != null && e.vence < hoje;
              return (
                <Folha
                  key={e.id}
                  titulo={`${e.pessoa} te deve`}
                  className="sl sl-hit2"
                  gatilho={
                    <>
                      <span className="sl-n">{e.pessoa}<small>{e.devolvido > 0.004 ? `de ${money(e.valor)} · ` : ""}emprestado {ddmm(e.data)}</small></span>
                      <span className={`sl-d ${venceu ? "neg" : ""}`}>{e.vence ? (venceu ? "venceu" : ddmm(e.vence)) : ""}</span>
                      <b className="sl-v num"><V v={emAberto(e)} /></b>
                    </>
                  }
                >
                  <BotoesCobrar para={e.pessoa} valor={emAberto(e)} motivo="emprestimo" pix={doc.pix} />
                  <form action={devolverEmprestimoAction} className="edit">
                    <input type="hidden" name="id" value={e.id} />
                    <div className="fields">
                      <label className="field full"><span>Quanto voltou (vazio = tudo)</span><input className="input" name="valor" inputMode="decimal" placeholder={String(emAberto(e)).replace(".", ",")} /></label>
                    </div>
                    <div className="small muted">Não conta como ganho: só dá baixa no que {e.pessoa} te deve.</div>
                    <div className="btns">
                      <button className="btn primary">Dar baixa</button>
                      <button className="btn danger" formAction={apagarEmprestimoAction}>Apagar</button>
                    </div>
                  </form>
                </Folha>
              );
            })}
          </Secao>
        )}

        {/* Ganhos */}
        <Secao
          className="o-3"
          fixaNoPc
          id="mes:ganhos"
          titulo="Ganhos"
          sub={
            m.aReceber > 0.004 ? <>a receber <V v={m.aReceber} /></>
            : ganhos.length ? (quando === "futuro" ? `${ganhos.length} ${ganhos.length === 1 ? "ganho previsto" : "ganhos previstos"}` : "tudo recebido")
            : "nenhum ganho"
          }
          valor={<V v={m.ganhos} />}
        >
          {!clt && (m.precisoGanhar > 0.004 || m.ganhos > 0.004) && (
            <div className="sl">
              <span className="sl-n">Meta do mês<small><V v={m.precisoGanhar} /> para guardar {pct(s.metaGuardar)}{!m.metaBatida && m.precisoPorDiaUtil != null && m.status === "aberto" ? <> · <V v={m.precisoPorDiaUtil} /> por dia útil</> : null}</small></span>
              {m.metaBatida ? <Chip tone="good">Batida</Chip> : <span className="sl-v num">faltam <V v={m.precisoGanhar - m.ganhos} /></span>}
            </div>
          )}
          {ganhos.map((i) => {
            const recebido = i.status === "Recebido";
            const sub =
              i.auto ? "veio do mês anterior"
              : i.status === "Parcial" ? <>recebeu <V v={i.recebido} /></>
              : !recebido && (i.tipo === "Fixo" || i.tipo === "Comissão") ? `cai dia ${i.tipo === "Fixo" ? i.dia ?? s.diaFixo ?? 1 : s.diaComissao ?? 15}`
              : i.valorSistema != null ? <>contrato <V v={i.valorSistema} /></>
              : null;
            return (
              <div className={`sl ck ${recebido ? "feito" : ""}`} key={i.id}>
                {recebido ? (
                  <span className="tick on" aria-label="Recebido"><IconCheck /></span>
                ) : i.ganho > 0 && quando !== "futuro" ? (
                  <form action={receiveIncomeAction}><input type="hidden" name="id" value={i.id} /><Tick on={false} label={`Marcar ${i.descricao} como recebido`} /></form>
                ) : <span className="tick vazio" aria-hidden="true" />}
                <Folha
                  titulo={i.descricao}
                  className="sl-hit"
                  gatilho={<><span className="sl-n">{i.descricao}{sub && <small>{sub}</small>}</span><span className="sl-d" /><b className="sl-v num"><Valor texto={money(i.ganho, { dash: true })} /></b></>}
                >
                  {!recebido && i.ganho > 0 && (
                    <form action={receiveIncomeAction}><input type="hidden" name="id" value={i.id} /><button className="btn primary block">Marcar como recebido</button></form>
                  )}
                  <IncomeEdit i={i} month={m.key} clt={clt} />
                </Folha>
              </div>
            );
          })}
          {!clt && m.contratosFechados > 0.004 && (
            <div className="sl"><span className="sl-n">Contratos fechados</span><b className="sl-v num"><V v={m.contratosFechados} /></b></div>
          )}
          {/* dinheiro de passagem: entrou e saiu para outra pessoa; aparece aqui, sem contar em nada */}
          {repasses.map((r) => (
            <div className="sl passagem" key={`${r.tipo}-${r.id}`}>
              <span className="sl-n">
                {r.nome}
                <small>
                  de passagem, não conta · {r.tipo === "ganho" ? "entrou" : "saiu"} ·{" "}
                  <form action={voltarAContarAction} className="inline">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="tipo" value={r.tipo} />
                    <button className="btn-texto" aria-label={`${r.nome}: voltar a contar`}>voltar a contar</button>
                  </form>
                </small>
              </span>
              <b className="sl-v num"><V v={r.valor} /></b>
            </div>
          ))}
          <Folha titulo="Novo ganho" className="sl add" gatilho={<span>+ Adicionar ganho</span>}>
            <IncomeEdit month={m.key} clt={clt} />
          </Folha>
        </Secao>

        {/* Guardado */}
        <Secao
          className="o-6"
          fixaNoPc
          id="mes:guardado"
          titulo="Guardado"
          sub={
            <>
              {m.comeco ? "primeiro mês no app" : m.guardadoPrevisto > 0.004 ? <>meta <V v={m.guardadoPrevisto} />{metaGuardado ? <span className={metaGuardado === "faltou" ? "neg" : ""}> · {metaGuardado}</span> : null}</> : "sem meta este mês"}
              {casal ? ` · casal ${pct(casal.pct)}` : ""}
            </>
          }
          valor={<V v={guardado} />}
        >
          <div className="sl sl-form"><GuardadoEdit month={m.key} guardado={m.guardado} /></div>
          {m.comeco ? (
            <>
              <div className="sl"><span className="sl-n">Este mês<small>primeiro mês: conta o que você guardou</small></span><span className="sl-v num">{m.ganhos > 0.004 ? `${pct(guardado / m.ganhos)} do que entrou` : "—"}</span></div>
              <div className="sl"><span className="sl-n">A partir de {MES(monthLabel(next)).toLowerCase()}<small>{pct(s.metaGuardar)} do que entra</small></span><span className="sl-v num">{proxMeta > 0.004 ? <V v={proxMeta} /> : "—"}</span></div>
            </>
          ) : (
            <div className="sl"><span className="sl-n">Meta do mês<small>{pct(s.metaGuardar)} do que entra</small></span><span className="sl-v num"><V v={m.guardadoPrevisto} /></span></div>
          )}
          <div className="sl"><span className="sl-n">Guardado até agora</span><span className="sl-v num"><V v={m.guardadoAcumulado} /></span></div>
          {m.mediaGuardada != null && <div className="sl"><span className="sl-n">Média por mês<small>{m.mesesComGuardado} {m.mesesComGuardado === 1 ? "mês" : "meses"}</small></span><span className="sl-v num"><V v={m.mediaGuardada} /></span></div>}
          {casal && (
            <Link href="/a-dois" className="sl sl-hit2 com-ic">
              <AnelPartes size={30} grossura={4} rotulo={`Meta juntos: ${pct(casal.pct)}`} partes={[...casal.aneis].sort((a, b) => Number(b.eu) - Number(a.eu)).map((a) => ({ pct: a.pct, cor: a.eu ? CORES_CASAL.eu : CORES_CASAL.outro }))} />
              <span className="sl-n">{casal.meta.nome}<small>{pct(casal.pct)} juntos · sua parte <V v={casal.eu.total} /></small></span>
              <IconChevR />
            </Link>
          )}
          <Link href="/plano" className="sl sl-hit2 com-ic">
            <span className="sec-ic mini" aria-hidden="true"><IconMorar /></span>
            <span className="sl-n">Minhas metas<small>juntar para o que quiser</small></span>
            <IconChevR />
          </Link>
          {ehAtual && (
            <Folha
              titulo="Conferir com o saldo do banco"
              className="sl sl-hit2"
              gatilho={<><span className="sl-n">Conferir com o saldo do banco<small>{ultimaConf ? `última vez em ${new Date(ultimaConf.em).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}` : "veja se faltou anotar alguma coisa"}</small></span><IconChevR /></>}
            >
              <SaldoForm ultima={ultimaConf ? new Date(ultimaConf.em).toLocaleDateString("pt-BR", { timeZone: "America/Recife" }) : null} />
            </Folha>
          )}
        </Secao>
        </div>
      </div>
    </SwipeMes>
  );
}
