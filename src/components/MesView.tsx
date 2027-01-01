import Link from "next/link";
import type { ReactNode } from "react";
import {
  deleteBillAction, devolverEmprestimoAction, responderAssinaturaAction, apagarEmprestimoAction, ignorarSugestaoAction, mesesAntigosAction, nadaHojeAction, receiveIncomeAction, fecharMesAction, voltarAContarAction, saveLimiteAction, startMonthAction, toggleBillAction,
  toggleFaturaAction, toggleRecurringAction, virarFixaAction,
} from "@/app/actions";
import { contaVazia } from "@/lib/comeco";
import { semGanhoNoMes } from "@/lib/cartaoConversa";
import { perguntarFechamento } from "@/lib/fechar";
import { bancoDoCartao } from "@/lib/cartaoBanco";
import { contaDoLimite, resumoDoCartao } from "@/lib/cartaoResumo";
import { visualDoCartao } from "@/lib/cartoesVisual";
import { CartoesMes, type ItemCartaoMes } from "./CartoesMes";
import { cartaoDaCompra, chaveFaturaPaga, datasDoCartaoEstranhas, diasFechaVence, faturaDaCompra, faturasDoCartao, listaCartoes, semGuardar, textoDaFatura, type BillView } from "@/lib/finance";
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
import { addDays, addMonths, isoDate, monthDiff, monthKeyOf, monthLabel, monthName, parseISO, TIMEZONE } from "@/lib/dates";
import { nomeComMes, vencidasDeAntes } from "@/lib/contasAbertas";
import { money, pct } from "@/lib/money";
import { ensureMonth, getComputed, mesDoComeco } from "@/lib/repo";
import { mesesDoHistorico, mesPassado } from "@/lib/historico";
import { MesAntigo } from "./MesAntigo";
import { computePlano } from "@/lib/plano";
import { Folha } from "./Folha";
import { BotoesCobrar } from "./CobrarPix";
import { BillAdd, BillEdit, GuardadoEdit, IncomeEdit, Paguei, Tick } from "./forms";
import { IconAgenda, IconCheck, IconChevL, IconChevR, IconMorar, IconWhats } from "./icons";
import { Olho } from "./Olho";
import { BotaoAjuda, BotaoMenu } from "./TopoBotoes";
import { Anel, AnelPartes } from "./Anel";
import { IrParaSecao, VerTodas } from "./MesCelular";
import { CORES_CASAL, verMetaCasal } from "@/lib/casal";
import { hojeDoMes, livreDoMes, livreEsperaDinheiro } from "@/lib/diaADia";
import { BadgeApp } from "./SemInternet";
import { contasDoBadge } from "@/lib/badge";
import { lembretesParados } from "@/lib/saude";
import { Secao } from "./Secao";
import { Chip } from "./ui";
import { SeuFoco } from "./SeuFoco";
import { Valor } from "./Valor";
import { numerosDoFoco } from "@/lib/focoNumeros";
import type { Bloco } from "@/lib/meuJeito";
import { naOrdemDela } from "@/lib/separar";
import { Grande } from "./Grande";
import { categoriaDe, catsDe } from "@/lib/categorias";
import { Somar } from "./Somar";
import { SaldoDias } from "./SaldoDias";
import { apertoDoMes, projecaoSaldo } from "@/lib/projecao";
import { abertos, emAberto } from "@/lib/emprestimos";
import { restaDoGanho, separados } from "@/lib/dinheiroComDono";
import { doSeparadoHoje, separadoNoMes, separadosNoFim } from "@/lib/separadoTela";
import { juntos, LinhasDoSeparado, nomesNaLista, nomesNoTopo, preso, SeparadoNaConta, SeparadoNoTopo, totalSeparado } from "./Separado";

const MES = (label: string) => label.split(" ")[0];
const minusc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

/** Os desenhos das linhas do mês (no celular e no iPad em pé, numa bolinha à esquerda do nome) e dos atalhos do topo. */
const tr = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const IC = {
  hoje: <svg {...tr}><circle cx="12" cy="12" r="4" /><path d="M12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" /></svg>,
  contas: <svg {...tr}><rect x="4.5" y="3" width="15" height="18" rx="2.5" /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></svg>,
  saldo: <svg {...tr}><path d="M3.5 9.5 12 4.5l8.5 5" /><path d="M6 10.5v7M10 10.5v7M14 10.5v7M18 10.5v7M3.5 20h17" /></svg>,
  cartao: <svg {...tr}><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18M7 14.5h3" /></svg>,
  vai: <svg {...tr}><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5V12l7.4 4.2" /></svg>,
  separado: <svg {...tr}><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11l8.6 8.6a1.5 1.5 0 0 1 0 2.1l-4.9 4.9a1.5 1.5 0 0 1-2.1 0L4 11z" /><circle cx="8.3" cy="8.3" r="1.1" /></svg>,
  deve: <svg {...tr}><circle cx="12" cy="8.5" r="3.5" /><path d="M5.5 20c.7-3.5 3.3-5.5 6.5-5.5s5.8 2 6.5 5.5" /></svg>,
  ganhos: <svg {...tr}><path d="M12 4.5v15M6 13.5l6 6 6-6" /></svg>,
  queda: <svg {...tr}><path d="M3 7l6 6 4-4 8 8" /><path d="M15 17h6v-6" /></svg>,
  sino: <svg {...tr}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>,
  menos: <svg {...tr} strokeWidth={2.2}><path d="M6 12h12" /></svg>,
  ok: <svg {...tr} strokeWidth={2.2}><path d="m5.5 12.5 4.2 4.2L18.5 8" /></svg>,
  mais: <svg {...tr} strokeWidth={2.2}><path d="M12 6v12M6 12h12" /></svg>,
  sobe: <svg {...tr} strokeWidth={2.2}><path d="M12 18.5V6M6.5 11.5 12 6l5.5 5.5" /></svg>,
  ajuste: <svg {...tr}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>,
};
/** As duas últimas palavras juntas (o "Acácias" de "Condomínio do Edifício Jardim das Acácias" não fica sozinho na linha de baixo). */
const amarra = (s: string) => s.replace(/ (\S+)$/, "\u00a0$1");
// listas curtas ("Casa, Viagem e Mercado"): o "e" fica preso ao último item, para ele não cair sozinho na linha de baixo
// valor de milhão no Android pequeno: a fonte do número diminui um pouco para o título caber numa linha
const longo = (v: number) => (Math.abs(v) >= 999_999.995 ? " valor-longo" : "");
const juntarE = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e\u00a0${amarra(xs[xs.length - 1])}`);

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
  /** o banco de onde veio (o do cartão, na fatura; o do extrato, no débito automático): o símbolo é o dele */
  banco?: string | null;
  /** a do mês passado que ficou em aberto, no "Pede atenção": o mês dela (AAAA-MM), que é o que o "Paguei" marca */
  mes?: string;
};

/**
 * Aba Mês: todo mês é o mesmo painel. A faixa verde com o número que importa
 * (livre no mês de hoje, o que sobrou nos que passaram, o previsto nos que vêm)
 * e, embaixo, cada parte do mês numa linha que abre no lugar.
 */
export async function MesView({ mes, comeco, prazo }: { mes: string; /** os dias de acesso estão acabando: primeira linha do "Pede atenção" */ prazo?: { titulo: string; sub: string } | null; /** o cartão "Seu começo" de quem chega, logo abaixo da faixa */ comeco?: ReactNode }) {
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
    // os extratos mostraram este mês: ele aparece inteiro, só para ver (quem escolheu "só a média" abre quando quiser)
    const antigo = quando === "passado" ? mesPassado(doc.historico, mes) : null;
    if (antigo && doc.mesesAntigos !== "media") {
      return (
        <SwipeMes prev={href(prev)} next={href(next)}>
          <section className="cab-verde" aria-label={`${nome}, pelos seus extratos`}>
            {topo}
            <div className="cv-rot">{antigo.sobrou < 0 ? "Saiu mais do que entrou" : `Sobrou em ${nomeMin}`}</div>
            <div className={`cv-num num ${antigo.sobrou < 0 ? "neg" : ""}`}><Grande v={antigo.sobrou} /></div>
            <div className="cv-sub num"><span>Entrou <V v={antigo.entrou} /></span> · <span>saiu <V v={antigo.saiu} /></span></div>
          </section>
          <MesAntigo m={antigo} corrigidas={new Set(Object.keys(doc.historico?.regras ?? {}))} />
        </SwipeMes>
      );
    }
    const temOutros = mesesDoHistorico(doc.historico);
    const buraco = !antigo && temOutros.length > 0 && mes > temOutros[0] && mes < (desde ?? atual);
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
              <div className="cv-sub">O app conta a partir de {MES(monthLabel(desde!)).toLowerCase()}. {antigo ? `O extrato de ${nomeMin} está guardado e entra na sua média.` : buraco ? `Ainda não tenho o extrato de ${nomeMin}.` : `O que aconteceu em ${nomeMin} não entra nas contas.`}</div>
            </>
          ) : (
            <div className="cv-rot">{quando === "passado" ? "Nada anotado neste mês" : "Ainda não começou"}</div>
          )}
        </section>
        {/* antes do começo: o convite para voltar ao primeiro mês (na tela larga ocupa a altura que sobra, sem tela vazia) */}
        {antesDoComeco && (
          <div className="cz-tela-wrap">
            <section className="convite-vazio cz-tela cz-abaixo" aria-label="O começo">
              {antigo ? (
                <>
                  <b>Você escolheu ver só a média</b>
                  <p>Quer abrir {nomeMin} e os outros meses dos seus extratos?</p>
                  <form action={mesesAntigosAction}>
                    <input type="hidden" name="como" value="todos" />
                    <button className="btn primary">Ver todos os meses</button>
                  </form>
                </>
              ) : (
                <>
                  <b>{buraco ? `Falta o extrato de ${nomeMin}` : `Você começou em ${MES(monthLabel(desde!)).toLowerCase()}`}</b>
                  <p>{buraco ? "Mande na conversa, em PDF, CSV ou print, que eu monto este mês também." : "Suas contas e gastos começam lá."}</p>
                  <Link href={href(desde!)} className="btn primary">Ir para {MES(monthLabel(desde!)).toLowerCase()}</Link>
                </>
              )}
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
  // o dinheiro que já tem dono: quanto cada um tirou do livre deste mês, e o que está separado agora (no mês que passou, o que
  // havia no fim dele; no mês que vem, só o que já está previsto)
  const donos = separadoNoMes(c, ds.bills, m);
  const doMesSeparado = donos.flatMap((l) => (l.guardado || l.valor < 0.005 ? [] : [{ para: l.para ?? "", valor: l.valor }]));
  const separadosAqui = ehAtual ? separados(c) : quando === "passado" ? separadosNoFim(c, m.key) : doMesSeparado.filter((x) => x.para);

  // Hoje: o gasto de hoje e quanto dá para gastar por dia até o fim do mês. O limite de hoje é fixo no dia
  // (o livre de manhã dividido pelos dias que faltam); o "por dia até o fim" é o livre de agora dividido pelos
  // mesmos dias: cai na hora a cada gasto. A conta é a mesma do WhatsApp (hojeDoMes).
  // até o próximo dinheiro cair, o valor do dia vem do que está na conta (do saldo do banco ou, sem conferência, do que foi anotado)
  const aperto = projecao ? projecao.aperto : ehAtual ? apertoDoMes(c, m, doc, hoje) : null;
  const hojeM = hojeDoMes(m, hoje, undefined, aperto);
  // quem acabou de entrar e ainda não anotou nada: em vez de "R$ 0,00 por dia", o convite para o primeiro ganho
  const vazia = ehAtual && contaVazia(ds);
  // já anotou gastos, mas nenhum ganho neste mês: o "livre" seria só o gasto com menos na frente (−R$ 55, "sem folga"),
  // e quem acabou de chegar achava que já começou devendo. Mostra o que saiu e o convite para contar o ganho.
  const semGanho = ehAtual && !vazia && semGanhoNoMes(m, hoje);
  // o que o livre separa para guardar (a mesma conta de livreDoMes), para a explicação ao tocar no número
  const reserva = m.comeco ? guardado : Math.max(guardado, m.guardadoPrevisto);
  // não quis guardar e não guardou nada: a parte de guardar não aparece
  const semReserva = semGuardar(m);
  const gastosHoje = hojeM.itens;
  const gastoHoje = hojeM.gasto;
  const dias = hojeM.dias;
  // o que ela gastou hoje do que tinha separado sai de lá: não é gasto do livre nem "previsto"
  const doSeparado = doSeparadoHoje(m, gastosHoje), soPrevisto = Math.round((hojeM.previsto - doSeparado.valor) * 100) / 100;
  const orcHoje = hojeM.limite;
  const porDiaAgora = hojeM.porDia;
  const pctLivre = inicial > 0 ? Math.max(0, Math.min(1, livre / inicial)) : 0;
  const pctHoje = orcHoje > 0 ? Math.min(1, gastoHoje / orcHoje) : gastoHoje > 0 ? 1 : 0;
  const nadaHoje = doc.atividade.nadaEm === hoje;
  // ── o topo do mês de hoje: quanto ainda dá para gastar hoje (a mesma conta do "quanto dá hoje" do WhatsApp) ──
  const sobraHoje = Math.round((orcHoje - gastoHoje) * 100) / 100;
  const hojeDa = Math.max(0, sobraHoje);
  const passouHoje = sobraHoje < -0.004 ? -sobraHoje : 0;
  const ultimoDia = Number(m.last.slice(8, 10));
  const hojeDia = Number(hoje.slice(8, 10));
  // quanto entra no dia em que o dinheiro cai: os ganhos que faltam com aquele dia (do mesmo jeito da projeção do saldo)
  const entraValor =
    aperto && hojeM.entra != null && !aperto.proximoMes && !aperto.semData
      ? m.incomes.filter((i) => i.falta > 0.005 && i.dia != null && Math.min(ultimoDia, Math.max(hojeDia, i.dia)) === aperto.entra).reduce((a, i) => a + i.falta, 0)
      : 0;
  const conferidoEm = projecao ? ddmm(new Date(projecao.conferidoEm).toLocaleDateString("sv-SE", { timeZone: TIMEZONE })) : undefined;
  // conta o dia de hoje: é por esse número que o livre é dividido (e é o que o WhatsApp diz)
  const faltamTxt = diasParaFim <= 0 ? "último dia" : `faltam ${diasParaFim + 1} dias`;
  // a conta do banco no vermelho (pela projeção do saldo): de quando até quando, e o pior dia do trecho
  const vermelho = (() => {
    if (!projecao) return null;
    const ds = projecao.dias;
    const i0 = ds.findIndex((d) => d.saldo < -0.004);
    if (i0 < 0) return null;
    let i1 = i0;
    while (i1 + 1 < ds.length && ds[i1 + 1].saldo < -0.004) i1++;
    const pior = ds.slice(i0, i1 + 1).reduce((a, d) => (d.saldo < a.saldo ? d : a));
    const volta = ds[i1 + 1];
    return { jaHoje: ds[i0].data === hoje, de: ds[i0].dia, ate: volta ? volta.dia : null, valor: pior.saldo };
  })();

  const { y: my, m: mm } = parseISO(m.key);
  const venceEm = (dia: number | null) => (dia == null ? null : isoDate(my, mm, Math.min(dia, new Date(my, mm, 0).getDate())));

  const cartoes = listaCartoes(s);
  // o banco de cada cartão (pelo nome dele ou pelo arquivo da fatura): a fatura aparece com o símbolo do banco
  const bancoDosCartoes = cartoes.map((cart) => ({ id: cart.id, banco: bancoDoCartao(cart, cartoes, ds.bills) }));
  const faturaDoCartao = (cartao: string) => (cartao === "principal" ? m.fatura : m.faturasExtras.find((x) => x.cartaoId === cartao) ?? null);

  // ── Contas: as fixas, as parcelas, a fatura e as contas avulsas (os gastos do dia a dia ficam em "Para onde vai") ──
  const linhas: LinhaConta[] = [
    ...m.recorrentes.map((r) => ({
      chave: `r${r.recurring.id}`, nome: r.recurring.conta, valor: r.noCartao ?? r.valor, data: r.vence ?? venceEm(r.recurring.dia), pago: r.pago,
      sub: r.parcela !== "—" ? `parcela ${r.parcela}` : r.previsaoFatura != null ? (r.valor < r.previsaoFatura - 0.004 ? `resto da previsão de ${money(r.previsaoFatura)}` : "previsão do cartão") : undefined,
      tipo: "rec" as const, id: r.recurring.id, cat: r.cat,
      // a conta fixa que prevê a fatura ("Cartão de crédito"): o símbolo do banco do cartão
      banco: r.cat === "Fatura do cartão" && bancoDosCartoes[0] ? bancoDosCartoes[0].banco : null,
    })),
    ...m.avulsas.filter((b) => b.fatura || b.tipo === "Fixa" || !b.pago).map((b) => {
      const cartao = b.fatura ? (b.cartaoId ?? "principal") : undefined;
      const fv = cartao ? faturaDoCartao(cartao) : null;
      return {
        chave: b.fatura ? `fatura:${cartao}` : `b${b.id}`, nome: b.conta, valor: b.pagoParcial ? b.valor - b.pagoParcial : b.valor, data: b.vence ?? venceEm(b.dia), pago: b.pago,
        sub: fv
          ? `${fv.itens.length} ${fv.itens.length === 1 ? "compra" : "compras"}${b.pagoParcial ? ` · ${money(b.pagoParcial)} já pago` : ""}`
          : b.previsto && b.tipo === "Variável" ? "previsto" : undefined,
        tipo: b.fatura ? ("fatura" as const) : ("bill" as const), id: b.id, b, cartao, cat: b.cat,
        banco: cartao ? bancoDosCartoes.find((x) => x.id === cartao)?.banco ?? null : b.banco ?? null,
      };
    }),
  ].sort((a, b) => Number(a.pago) - Number(b.pago) || (a.data ?? "9").localeCompare(b.data ?? "9"));
  const abertas = linhas.filter((l) => !l.pago);
  const vencidas = abertas.filter((l) => l.data && l.data < hoje).length;
  // ── Pede atenção: as contas vencidas e as que vencem hoje, com o "Paguei" ao lado ──
  // (primeiro as dos meses que passaram e ficaram em aberto: na lista de Contas, que é deste mês, elas não estão)
  const doPassado: LinhaConta[] = !ehAtual ? [] : vencidasDeAntes(c, hoje).flatMap((a): LinhaConta[] => {
    const mAntes = c.months.find((v) => v.key === a.mes)!, [tipo, id] = a.ref.split(":"), nome = nomeComMes(a), igual = { chave: a.id, nome, valor: a.valor, data: a.data, pago: false, mes: mAntes.key };
    const r = tipo === "rec" ? mAntes.recorrentes.find((x) => x.recurring.id === Number(id)) : undefined;
    if (r) return [{ ...igual, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : undefined, tipo: "rec" as const, id: r.recurring.id, cat: r.cat }];
    const b = mAntes.avulsas.find((x) => a.id === `b${x.id}:${mAntes.key}`), cartao = b?.fatura ? b.cartaoId ?? "principal" : undefined;
    return b ? [{ ...igual, tipo: cartao ? "fatura" as const : "bill" as const, id: b.id, b, cartao, cat: b.cat, banco: cartao ? bancoDosCartoes.find((x) => x.id === cartao)?.banco ?? null : b.banco ?? null }] : [];
  });
  const urgentes = ehAtual ? [...doPassado.filter((l) => l.data == null || l.data <= hoje), ...abertas.filter((l) => l.data != null && l.data <= hoje)] : [];
  // no celular a lista começa pelas três próximas (ou, com tudo pago, pelas três primeiras)
  const naPrevia = new Set((abertas.length ? abertas : linhas).slice(0, 3).map((l) => l.chave));
  const somaL = (ls: LinhaConta[]) => ls.reduce((a, l) => a + l.valor, 0);

  // ── Para onde vai: por categoria, com cada lançamento ──
  type ItemCat = { chave: string; nome: string; valor: number; sub: string; b?: BillView };
  const porCat = new Map<string, ItemCat[]>();
  const poe = (cat: string, it: ItemCat) => porCat.set(cat, [...(porCat.get(cat) ?? []), it]);
  // (a paga no crédito já está nas compras do cartão)
  for (const r of m.recorrentes.filter((x) => x.noCartao == null)) poe(r.cat, { chave: `r${r.recurring.id}`, nome: r.recurring.conta, valor: r.valor, sub: r.parcela !== "—" ? `parcela ${r.parcela}` : r.previsaoFatura != null ? "previsão do cartão" : "conta fixa" });
  for (const b of m.avulsas.filter((x) => !x.fatura)) poe(b.cat, { chave: `b${b.id}`, nome: b.conta, valor: b.valor, sub: [b.doDono && (b.doDono.meta != null ? "da meta" : "do separado"), b.previsto && !b.pago && b.tipo === "Variável" && "previsto", b.dia && `dia\u00a0${b.dia}`].filter(Boolean).join(" · "), b });
  // compra paga na fatura de outro mês (comprou depois de fechar): diz qual, porque é lá que ela pesa no livre
  const faturaDeOutroMes = (b: BillView) => {
    const f = faturaDaCompra(b, cartoes);
    return f && (f.primeira !== b.month || f.ultima !== b.month) ? textoDaFatura(f) : null;
  };
  for (const b of m.comprasCartao) poe(b.cat, { chave: `c${b.id}`, nome: b.conta, valor: b.valor, sub: `${faturaDeOutroMes(b) ?? "no cartão"}${b.dia ? ` · dia ${b.dia}` : ""}${b.parcelas && b.parcelas > 1 ? ` · em ${b.parcelas}x` : ""}`, b });
  const totalCats = m.porCategoria.reduce((a, g) => a + g.total, 0);
  // os grupos que a pessoa explicou vêm primeiro, na ordem dela (separar.ts)
  const paraOnde = naOrdemDela(m.porCategoria, doc.separa);

  // ── Cartões: de cada um, a fatura em destaque (no mês de hoje, a próxima a pagar), a seguinte e o limite usado ──
  const cats = catsDe(doc);
  const infoCartoes = cartoes.map((cart) => resumoDoCartao(cart, cartoes, ds.bills, doc, hoje, m.key));
  const cartao = infoCartoes[0] ?? null;
  // os cartões desenhados, empilhados: a próxima fatura de cada um
  const venceTexto = (iso: string) => (iso === hoje ? `vence hoje, ${ddmm(iso)}` : iso === addDays(hoje, 1) ? `vence amanhã, ${ddmm(iso)}` : iso < hoje ? `venceu ${ddmm(iso)}` : `vence ${ddmm(iso)}`);
  // na frente da carteira, o que vence primeiro entre os que ainda têm o que pagar
  const pendente = (x: (typeof infoCartoes)[number]) => !x.pagaF && x.aPagarF > 0.004;
  const itensCartoes: ItemCartaoMes[] = [...infoCartoes]
    .sort((a, b) => Number(pendente(b)) - Number(pendente(a)) || a.venceF.localeCompare(b.venceF))
    .map((x) => {
      const v = visualDoCartao(x.cart, cartoes, ds.bills);
      return {
        id: x.cart.id, nome: x.cart.nome, banco: v.banco.chave === "outro" ? x.cart.banco : v.banco.chave, modelo: v.modelo.nome, bandeira: v.rede, ...(v.final ? { final: v.final } : {}),
        aPagar: x.pagaF ? x.valorF : x.aPagarF, estado: x.estadoF, fecha: ddmm(x.fechaF), vence: venceTexto(x.venceF), compras: x.fats.get(x.chaveF)?.length ?? 0,
        rotulo: ehAtual ? (x.pagaF ? "Fatura paga" : "Próxima fatura") : `Fatura de ${monthName(x.chaveF).toLowerCase()}`,
        ...(x.cart.limite ? (({ livre, passou }) => ({ livre, passou }))(contaDoLimite(x.limiteUsado, x.cart.limite)) : {}),
        ...(ehAtual ? {} : { href: `/cartoes/${x.cart.id}?f=${x.chaveF}` }),
      };
    });
  const nomeCartao = (id: string | null | undefined) => (cartoes.length > 1 ? cartoes.find((x) => x.id === cartaoDaCompra({ cartaoId: id }, cartoes))?.nome ?? "" : "");

  // ── Guardado e metas ──
  const casal = await verMetaCasal(hoje);
  const temGuardado = !semReserva || s.metaGuardar > 0 || Math.abs(m.guardadoAcumulado) > 0.004 || Boolean(casal);
  // ── o app do jeito de cada pessoa, pedido na conversa: o foco no topo, o que vem primeiro e o que ela não quer ver ──
  const jeito = doc.jeito, foco = jeito?.foco?.tipo;
  const some = (b: Bloco) => jeito?.esconde?.includes(b) ?? false;
  const ordem = (b: Bloco, deSempre: string) => (jeito?.primeiro === b ? "o-0" : deSempre);
  const focoNumeros = ehAtual && foco ? numerosDoFoco(doc, c, hoje) : null;
  // primeiro mês começado no fim: conta o que foi guardado; os 30% começam no mês seguinte
  const proxMeta = c.months.find((v) => v.key === next)?.guardadoPrevisto ?? 0;
  const metaGuardado =
    m.comeco ? null
    : m.guardadoPct != null && m.guardadoPct >= 1 ? "feito"
    : quando === "passado" && m.guardadoPrevisto > 0 ? "faltou"
    : ehAtual && diasParaFim <= 5 && m.guardadoPrevisto > 0.004 ? faltamTxt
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
  // nos primeiros dias do mês: o que houve com o livre que sobrou no mês que acabou
  const fechamento = ehAtual ? perguntarFechamento(doc, hoje) : null;
  const ATALHOS_MES: [string, string, ReactNode][] = [["Gastei", "gastei ", IC.menos], ["Paguei", "paguei ", IC.ok], ["Recebi", "recebi ", IC.mais], ["Guardei", "guardei ", IC.sobe]];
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
        <span className="sl-ic"><MarcaIcon nome={l.nome} cat={l.cat} banco={l.banco} size={30} /></span>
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
              <div><span className="muted">Valor</span><V v={r.noCartao ?? r.valor} /></div>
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
          <BillEdit b={b} cartoes={cartoes} cats={cats} bills={ds.bills} informadas={ds.faturasInformadas} />
        </Folha>
      </div>
    );
    return b.origem === "planilha" ? (
      <div key={l.chave}>{linha}</div>
    ) : (
      <SwipeRow key={l.chave} acao={<form action={deleteBillAction}><input type="hidden" name="id" value={b.id} /><button className="swipe-apagar" data-reage="pisca">Apagar</button></form>}>
        {linha}
      </SwipeRow>
    );
  };

  // valor de centenas de milhares: no celular desce para baixo do título (senão o título se espreme)
  const valorLongo = (v: number) => Math.abs(v) >= 99_999.995;
  // Uma conta em "Pede atenção": a marca, o nome, quando venceu, o valor e o "Paguei" (marca como paga, como o círculo)
  const linhaAtencao = (l: LinhaConta) => {
    const venceu = Boolean(l.mes) || l.data! < hoje;
    const qd = <span className={venceu ? "neg" : "vence-hoje"}>{l.mes ? (l.data ? `venceu ${ddmm(l.data)}` : "sem dia") : venceu ? `venceu dia\u00a0${Number(l.data!.slice(8, 10))}` : "vence hoje"}</span>;
    const rotulo = l.tipo === "fatura" ? `Marcar a ${minusc(l.nome)} como paga` : `Marcar ${l.nome} como paga`;
    return (
      <div className={`at-l${valorLongo(l.valor) ? " at-longo" : ""}`} key={`at-${l.chave}`}>
        <span className="at-ic"><MarcaIcon nome={l.nome} cat={l.cat} banco={l.banco} size={32} /></span>
        <span className="at-t"><b>{amarra(l.nome)}</b><small>{l.sub ? <>{l.sub} · </> : null}{qd}</small></span>
        <span className="at-dir">
          <b className="at-v num"><V v={l.valor} /></b>
          {l.tipo === "rec" ? (
            <form action={toggleRecurringAction}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="month" value={l.mes ?? m.key} /><input type="hidden" name="pago" value="1" /><Paguei label={rotulo} /></form>
          ) : l.tipo === "fatura" ? (
            <form action={toggleFaturaAction}><input type="hidden" name="month" value={l.mes ?? m.key} /><input type="hidden" name="cartao" value={l.cartao} /><input type="hidden" name="pago" value="1" /><Paguei label={rotulo} /></form>
          ) : (
            <form action={toggleBillAction}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="pago" value="1" /><Paguei label={rotulo} /></form>
          )}
        </span>
      </div>
    );
  };

  // a frase embaixo do "Hoje dá para gastar": o porquê do número, numa linha
  const frase: ReactNode =
    livre < -0.004 ? "Sem folga até o fim do mês."
    : passouHoje > 0 ? <>Você passou <b><V v={passouHoje} /></b> do valor de hoje.</>
    : hojeM.entra != null && aperto ? (
        aperto.proximoMes ? <>O dinheiro aperta até o dia {aperto.entra} do mês que vem, quando cai o próximo ganho.</>
        : aperto.semData ? "O dinheiro aperta até cair o ganho que falta."
        : entraValor > 0.004 ? <>O dinheiro aperta até o dia {aperto.entra}, quando entram <b><V v={entraValor} /></b>.</>
        : <>O dinheiro aperta até o dia {aperto.entra}, quando cai o próximo ganho.</>
      )
    : orcHoje <= 0.004 ? "Sem folga hoje."
    : gastoHoje > 0.004 ? <>Já saíram <b><V v={gastoHoje} /></b> hoje, de <V v={orcHoje} />.</>
    : "Até o fim do mês, dá isso por dia.";

  // tocou no "Hoje dá para gastar": de onde vem o número
  const explicaHoje = (
    <>
      <div className="folha-info num">
        <div><span className="muted">Valor de hoje</span><V v={orcHoje} /></div>
        <div><span className="muted">Já saiu hoje</span><span>− <V v={gastoHoje} /></span></div>
        <div><b>Hoje dá para gastar</b><b><V v={hojeDa} /></b></div>
      </div>
      {hojeM.entra != null && aperto ? (
        <>
          <p>
            Até o dinheiro cair{aperto.proximoMes ? `, no dia ${aperto.entra} do mês que vem` : aperto.semData ? "" : `, no dia ${aperto.entra}`}, só dá para gastar o que já está na conta.
            {" "}O valor de hoje é o que havia nela hoje cedo, já tirando as contas que vencem antes{separadosAqui.length ? " e o que está separado" : ""}, dividido {aperto.dias === 1 ? "por 1 dia" : `pelos ${aperto.dias} dias`} até lá.
          </p>
          {livreEsperaDinheiro(m) && <p className="muted">O Livre no mês (<V v={livre} />) conta com dinheiro que ainda não entrou. Até ele cair, só dá para gastar o que já está na conta.</p>}
          <p className="muted">Se você paga adiantado uma conta que só vence {aperto.proximoMes || aperto.semData ? "depois de o dinheiro cair" : `no dia ${aperto.entra} ou depois`}, este valor diminui: o dinheiro sai da conta agora e sobra menos até lá. Quando o dinheiro cair, o valor sobe de novo.</p>
        </>
      ) : (
        <p>O valor de hoje é o Livre no mês de hoje cedo dividido {dias === 1 ? "por 1 dia, o de hoje" : `pelos ${dias} dias que faltam em ${nomeMin}, contando hoje`}. Ele fica parado até amanhã: o que você gasta hoje sai dele.</p>
      )}
      {doSeparado.valor > 0.004 && <p className="muted">O que saiu {doSeparado.meta ? "da meta" : "do separado"} hoje (<V v={doSeparado.valor} />) não entra{"\u00a0"}aqui.</p>}
      {soPrevisto > 0.004 && <p className="muted">O gasto que já estava previsto para hoje (<V v={soPrevisto} />) não entra aqui: ele saiu do livre quando foi anotado.</p>}
      <p className="muted">Amanhã a conta é feita de novo, com o que sobrar.</p>
    </>
  );

  // tocou no "Livre no mês": a conta dele
  const explicaLivre = (
    <>
      <p>É o que sobra para gastar em {nomeMin}, depois das contas{doMesSeparado.length ? (semReserva ? <> e do que está{"\u00a0"}separado</> : <>, do que é para guardar e do que está{"\u00a0"}separado</>) : semReserva ? "" : " e do que é para guardar"}.</p>
      <div className="folha-info num">
        <div><span className="muted">Entra no mês</span><V v={m.ganhos} /></div>
        <div><span className="muted">Contas e gastos</span><span>− <V v={m.contas} /></span></div>
        {!semReserva && <div><span className="muted">{m.comeco ? "Guardado" : "Para guardar"}</span><span>− <V v={reserva} /></span></div>}
        <SeparadoNaConta linhas={donos} porFora={m.metaGuardar > 0 ? `Guardado por fora dos ${pct(m.metaGuardar)}` : "Guardado"} />
        <div><b>Livre no mês</b><b><V v={livre} /></b></div>
      </div>
      <p className="muted">
        Não é o dinheiro que está no banco hoje: esta conta já inclui o que ainda vai cair{m.aReceber > 0.004 ? <> (<V v={m.aReceber} /> a receber)</> : null} e as contas que ainda vão vencer.
        {projecao ? ` O dinheiro de verdade na conta, dia a dia, fica em “${vermelho ? "Conta do banco no vermelho" : "Saldo até o fim do mês"}”, mais abaixo. Por isso os dois números podem ser bem diferentes.` : ""}
      </p>
    </>
  );
  const parados = admin ? lembretesParados(doc) : 0;
  const ligarAvisos = ehAtual ? <LigarTudoLinha publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} linkAtalho={await linkDoAtalhoComprovante()} /> : null;

  const colunasFaixa: [string, number, ReactNode][] =
    quando === "passado"
      ? [
          ["Entrou", m.ganhos, m.aReceber > 0.004 ? <>a receber <V v={m.aReceber} /></> : "tudo recebido"],
          ["Gastou", m.contas, m.aPagar > 0.004 ? <>a pagar <V v={m.aPagar} /></> : "contas e gastos"],
          ...(semReserva ? [] : [["Guardou", guardado, m.ganhos > 0.004 ? `${pct(guardado / m.ganhos)} do que entrou` : ""] as [string, number, ReactNode]]),
          ...(doMesSeparado.length ? [["Separou", totalSeparado(doMesSeparado), nomesNoTopo(doMesSeparado)] as [string, number, ReactNode]] : []),
        ]
      : [
          ["Entra", m.ganhos, m.aReceber > 0.004 ? <>a receber <V v={m.aReceber} /></> : quando === "futuro" ? "previsto" : "tudo recebido"],
          ["Contas e gastos", m.contas, m.aPagar > 0.004 ? <>a pagar <V v={m.aPagar} /></> : "tudo pago"],
          ...(semReserva
            ? []
            : [(m.comeco || m.metaGuardar === 0
                ? ["Guardado", guardado, m.comeco ? "primeiro mês no app" : "neste mês"]
                : [`Guardar ${pct(m.metaGuardar)}`, m.guardadoPrevisto, quando === "futuro" ? "do que entra" : <>guardado <V v={guardado} />{m.guardadoPrevisto > 0.004 ? ` · ${pct(guardado / m.guardadoPrevisto)}` : ""}</>]) as [string, number, ReactNode]]),
          // sem ele, a conta do topo não fechava. Quando o total de agora junta outros meses, diz de qual é este número
          ...(doMesSeparado.length
            ? [["Separado", totalSeparado(doMesSeparado), !ehAtual ? "previsto" : !separadosAqui.length ? "quando cair" : Math.abs(totalSeparado(separadosAqui) - totalSeparado(doMesSeparado)) > 0.004 ? "neste mês" : <SeparadoNoTopo key="s" xs={separadosAqui} />] as [string, number, ReactNode]]
            : []),
        ];

  return (
    <SwipeMes prev={href(prev)} next={href(next)}>
      {/* o topo: o saldo, a carteira de cartões (sempre aberta) e o "Pede atenção". No celular, um embaixo do outro; no
          iPad em pé, a carteira ao lado do "Pede atenção"; no iPad deitado e no computador, ao lado do saldo */}
      <div className={`mes-a${cartao ? " com-carteira" : ""}`}>
      <section className={`cab-verde painel-cab ${ehAtual ? "heroi-d" : ""}`} aria-label={nome}>
        {topo}
        {ehAtual ? (
          <>
            {vazia || semGanho ? (
              <>
                <div className="cv-rot">{semGanho ? "Contas e gastos" : "Livre no mês"}</div>
                <div className={`cv-num num ${livre < 0 && !semGanho ? "neg" : ""}`}>
                  {semGanho ? (
                    <ContaNumero valor={m.contas} chave={`saiu:${m.key}`}><Grande v={m.contas} /></ContaNumero>
                  ) : (
                    <ContaNumero valor={livre} chave={`livre:${m.key}`}><Grande v={livre} /></ContaNumero>
                  )}
                </div>
                {dias > 0 && (
                  <div className="cv-pordia"><AbrirConversa className="cv-toque cv-convite" texto="recebi ">Anote seu primeiro ganho e eu digo quanto dá para gastar por{"\u00a0"}dia{"\u00a0"}<span aria-hidden="true">›</span></AbrirConversa></div>
                )}
              </>
            ) : (
              <>
                {/* o número grande é o que ainda dá para gastar hoje; tocou, a conta dele aparece */}
                <div className="cv-rot">Hoje dá para gastar</div>
                <div className="cv-num num">
                  <Folha titulo="Hoje dá para gastar" classeFolha="explica" className="cv-toque" gatilho={<ContaNumero valor={hojeDa} chave={`hojeda:${hoje}`}><Grande v={hojeDa} /></ContaNumero>}>
                    {explicaHoje}
                  </Folha>
                </div>
                <div className="cv-pordia">{frase}</div>
                {/* o livre do mês fica numa linha logo abaixo, com os dias que faltam; tocou, a conta dele */}
                <div className="cv-livre">
                  <Folha titulo="Livre no mês" classeFolha="explica" className="cv-toque" gatilho={<>Livre no mês <b className={`num ${livre < -0.004 ? "neg" : ""}`}><V v={livre} /></b></>}>
                    {explicaLivre}
                  </Folha>
                  <span className="cv-faltam">{faltamTxt}</span>
                </div>
              </>
            )}
            {m.comeco && s.metaGuardar > 0 && <div className="cv-sub num">Primeiro mês: conta o que você guardou{proxMeta > 0.004 ? <> · em {MES(monthLabel(next)).toLowerCase()}, guardar <V v={proxMeta} /></> : null}</div>}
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
            <div className="cv-sub num so-cel"><span>Entrou <V v={m.ganhos} /></span> · <span>gastou <V v={m.contas} /></span>{!semReserva && <> · <span>guardou <V v={guardado} /></span></>}{doMesSeparado.length > 0 && <> · <span>separou <V v={totalSeparado(doMesSeparado)} /></span></>}</div>
          </>
        ) : (
          <>
            <div className="cv-rot">Previsto para {nomeMin}</div>
            <div className={`cv-num num ${livre < 0 ? "neg" : ""}`}><Grande v={livre} /></div>
            <div className="cv-sub num so-cel"><span>Entra <V v={m.ganhos} /></span> · <span>contas <V v={m.contas} /></span>{m.metaGuardar > 0 && <> · <span>guardar <V v={m.guardadoPrevisto} /></span></>}</div>
          </>
        )}
        {/* no computador: os números do mês lado a lado */}
        <div className="cv-cols">
          {colunasFaixa.map(([rot, v, sub]) => (
            <div className="cv-col" key={rot}><span>{rot}</span><b className="num"><V v={v} /></b><small>{sub}</small></div>
          ))}
        </div>
      </section>

      {ehAtual && comeco}

      {/* o que a pessoa disse na conversa que mais quer agora */}
      {ehAtual && foco && focoNumeros && <SeuFoco foco={foco} numeros={focoNumeros} />}

      {/* os cartões: na frente, o que vence primeiro, com a próxima fatura escrita nele */}
      {cartao && (
        <div className="mes-a-cart" role="group" aria-label={infoCartoes.length > 1 ? "Cartões" : "Cartão"}>
          <CartoesMes itens={itensCartoes} />
          {infoCartoes.filter((x) => datasDoCartaoEstranhas(x.cart)).map((x) => (
            <Link key={x.cart.id} href={`/cartoes/${x.cart.id}/editar`} className="cx-aviso"><span><b>Confira as datas do {x.cart.nome}</b><small>assim a fatura vence {diasFechaVence(x.cart)} dias depois de fechar; nos bancos são 7 a 10</small></span><IconChevR /></Link>
          ))}
        </div>
      )}

      {/* Pede atenção: o que pede uma ação agora (conta vencida, conta do banco no vermelho, perguntas e sugestões), num cartão só */}
      {/* Some sozinho (pelo CSS) quando não há nada: os avisos deste aparelho só são conhecidos depois que a tela abre */}
      {ehAtual && (
        <div className="mes-a-at">
          <h2 className="grupo-tit">Pede atenção</h2>
          <section className="atencao-d" aria-label="Pede atenção">
            {prazo && (
              <div className="at-l at-cfg">
                <span className="at-ic at-ic-cfg" aria-hidden="true"><IconAgenda /></span>
                <span className="at-t"><b>{prazo.titulo}</b><small>{prazo.sub}</small></span>
                <span className="at-cfg-dir"><Link href="/assinar" className="at-cfg-btn">Continuar</Link></span>
              </div>
            )}
            {/* primeiro, o que é de configurar: ligar os avisos neste aparelho e o ajuste dos meses */}
            {!comeco && ligarAvisos}
            {admin && precisaAjuste(doc) && (
              <div className="at-l at-cfg">
                <span className="at-ic at-ic-cfg">{IC.ajuste}</span>
                <span className="at-t"><b>Ajuste dos meses pronto</b><small>{"cada ganho no mês em que cai na\u00a0conta"}</small></span>
                <span className="at-cfg-dir"><Link href="/ajuste" className="at-cfg-btn">Revisar</Link></span>
              </div>
            )}
            {urgentes.slice(0, 3).map(linhaAtencao)}
            {doPassado.length > 3 ? (
              <Link href="/agenda" className="at-l at-mais">
                <span className="at-t"><b>Mais {urgentes.length - 3} {urgentes.length - 3 === 1 ? "conta" : "contas"} para pagar</b><small>estão na Agenda</small></span>
                <IconChevR />
              </Link>
            ) : urgentes.length > 3 && (
              <IrParaSecao alvo="mes:contas" className="at-l at-mais">
                <span className="at-t"><b>Mais {urgentes.length - 3} {urgentes.length - 3 === 1 ? "conta" : "contas"} para pagar</b><small>estão em Contas, logo abaixo</small></span>
                <IconChevR />
              </IrParaSecao>
            )}
            {/* com o "Seu começo" na tela, já há um convite de configurar em cima: a conta que venceu vem antes deste */}
            {comeco && ligarAvisos}
            {vermelho && projecao && (
              <Folha
                titulo="Saldo até o fim do mês"
                className={`at-l at-toque${valorLongo(vermelho.valor) ? " at-longo" : ""}`}
                gatilho={
                  <>
                    <span className="at-ic at-ic-neg">{IC.queda}</span>
                    <span className="at-t"><b>{vermelho.jaHoje ? "Conta do banco no\u00a0vermelho" : "A conta do banco vai ficar no\u00a0vermelho"}</b><small>{vermelho.jaHoje ? "de hoje" : `do dia\u00a0${vermelho.de}`} {vermelho.ate ? `até o dia\u00a0${vermelho.ate}` : "até o fim do mês"}</small></span>
                    <span className="at-dir"><b className="at-v num neg"><V v={vermelho.valor} /></b><IconChevR /></span>
                  </>
                }
              >
                <div className="sl-graf"><SaldoDias p={projecao} conferido={conferidoEm} /></div>
              </Folha>
            )}
            {parados > 0 && (
              <Link href="/ajustes" className="at-l at-toque">
                <span className="at-ic">{IC.sino}</span>
                <span className="at-t"><b>Os lembretes estão parados</b><small>Há {parados} horas o agendador não roda. Confira a Vercel e o GitHub.</small></span>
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
            {vr && <VrConfirmar valor={vr.valor} dia={vr.dia} />}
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
                <MarcaIcon nome={doAno[0].r.conta} cat={categoriaDe(doAno[0].r, cats.regras)} size={34} />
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
          </section>
        </div>
      )}
      </div>

      {ehAtual && <BadgeApp n={contasDoBadge(c, hoje)} />}

      <h2 className="grupo-tit">{nome}</h2>
      <div className="secoes painel-secoes mes-d">
        <div className="pcol pcol-a">
        {/* Contas */}
        <Secao
          className={`${ordem("contas", "o-2")} contas-cel ${linhas.length > naPrevia.size ? "so-previa" : ""}${longo(abertas.length ? somaL(abertas) : somaL(linhas))}`}
          fixaNoPc
          icone={IC.contas}
          id="mes:contas"
          titulo="Contas"
          sub={
            abertas.length
              ? <>{abertas.length} a pagar{vencidas ? <>, <span className="neg">{vencidas} {vencidas === 1 ? "vencida" : "vencidas"}</span></> : abertas[0].data ? <span className="prox"> · próxima {ddmm(abertas[0].data)}</span> : ""}</>
              : linhas.length ? "tudo pago" : "nenhuma conta"
          }
          valor={<V v={abertas.length ? somaL(abertas) : somaL(linhas)} />}
        >
          <div className="somar-box" data-somar={`contas-${m.key}`}>
            {linhas.map((l) => <div className={`lc ${naPrevia.has(l.chave) ? "na-previa" : ""}`} key={l.chave}>{linhaConta(l)}</div>)}
          </div>
          {linhas.length > naPrevia.size && <VerTodas>Ver todas as contas</VerTodas>}
          <Folha titulo="Nova conta ou gasto" className="sl add" gatilho={<span>+ Adicionar conta ou gasto</span>}>
            <BillAdd month={m.key} hoje={hoje} cats={cats} cartoes={cartoes} />
          </Folha>
          {linhas.length > 0 && (
            <div className="sl tot num"><span>Pago <V v={somaL(linhas.filter((l) => l.pago))} /></span><Somar alvo={`[data-somar="contas-${m.key}"]`} item=".sl[data-v]" /><span>A pagar <b className={abertas.length ? "neg" : ""}><V v={somaL(abertas)} /></b></span></div>
          )}
        </Secao>

        {/* Saldo na conta dia a dia (só no mês de hoje) */}
        {projecao && !vermelho && !some("saldo") && (
          <Secao
            className={ordem("saldo", "o-3")}
            icone={IC.saldo}
            id="mes:saldo"
            titulo="Saldo até o fim do mês"
            sub={projecao.negativoEm ? <span className="neg">fica negativo dia{"\u00a0"}{ddmm(projecao.negativoEm.data)}</span> : `mais apertado:\u00a0${projecao.menor.data === hoje ? "hoje" : ddmm(projecao.menor.data)}`}
            valor={<V v={projecao.fim.saldo} />}
            neg={projecao.fim.saldo < 0}
          >
            <div className="sl-graf"><SaldoDias p={projecao} conferido={conferidoEm} /></div>
          </Secao>
        )}

        {/* Cartão: com cartão cadastrado, a carteira fica no topo; aqui, só o atalho para cadastrar e as compras no cartão */}
        {!cartao && m.comprasCartao.length > 0 && (
          <Secao
            className="o-5"
            fixaNoPc
            icone={IC.cartao}
            id="mes:cartao"
            titulo="Cartão"
            sub={"sem fechamento e\u00a0vencimento"}
            valor={<V v={m.totalCartao} />}
          >
            <Link href="/cartoes/novo" className="sl sl-hit2"><span className="sl-n">Cadastrar o cartão<small>para a fatura se montar sozinha</small></span><IconChevR /></Link>
            <div className="sl-sub">Compras em {nomeMin}</div>
            {m.comprasCartao.map((b) => (
              <Folha key={b.id} titulo={b.conta} className="sl sl-hit2 com-ic" gatilho={<><MarcaIcon nome={b.conta} cat={b.cat} size={30} /><span className="sl-n">{b.conta} {b.origem === "whatsapp" && <IconWhats />}<small>{[nomeCartao(b.cartaoId), b.dia ? `dia\u00a0${b.dia}` : "no mês", b.parcelas && b.parcelas > 1 ? `em ${b.parcelas}x` : "", faturaDeOutroMes(b)].filter(Boolean).join(" · ")}</small></span><b className="sl-v num"><V v={b.valor} /></b></>}>
                <BillEdit b={b} cartoes={cartoes} cats={cats} bills={ds.bills} informadas={ds.faturasInformadas} />
              </Folha>
            ))}
          </Secao>
        )}

        </div>
        {((ehAtual && !some("hoje")) || (m.porCategoria.length > 0 && !some("categorias"))) && (
          <div className="pcol pcol-b">
        {/* Para onde vai */}
        {m.porCategoria.length > 0 && !some("categorias") && (
          <Secao className={`${ordem("categorias", "o-4")}${longo(totalCats)}`} fixaNoPc icone={IC.vai} id="mes:categorias" titulo="Para onde vai" sub={juntarE(paraOnde.slice(0, 3).map((g) => g.categoria))} valor={<V v={totalCats} />}>
            {paraOnde.map((g) => {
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
                          <BillEdit b={it.b} cartoes={cartoes} cats={cats} bills={ds.bills} informadas={ds.faturasInformadas} />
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
        {ehAtual && !some("hoje") && (
          <div className={`sec hoje3 com-ic ${ordem("hoje", "o-1")}`}>
            <AbrirConversa className="h3-toque">
              <span className="sec-ic-d" aria-hidden="true">{IC.hoje}</span>
              <span className="sec-t"><b>Hoje</b><small>{gastosHoje.length ? juntarE(gastosHoje.map((b) => b.conta.toLowerCase()).slice(0, 4)) : nadaHoje ? "dia sem gastos" : "nada anotado ainda"}</small></span>
              <span className="sec-v num"><V v={gastoHoje} /> <small>{orcHoje > 0.004 ? <>de <V v={orcHoje} /></> : vazia || semGanho ? "anote um ganho" : "sem folga hoje"}</small></span>
              <span className="h2-barra"><i style={{ width: `${(semGanho ? 0 : pctHoje * 100).toFixed(1)}%` }} className={pctHoje >= 1 && !semGanho ? "passou" : ""} /></span>
            </AbrirConversa>
            {doSeparado.valor > 0.004 && <p className="h3-nota">+ <V v={doSeparado.valor} /> {doSeparado.meta ? "da meta" : "do separado"}{juntos(doSeparado.de).length <= 34 ? `: ${juntos(doSeparado.de)}` : ""}</p>}
            {soPrevisto > 0.004 && <p className="h3-nota">+ <V v={soPrevisto} /> que já estava previsto (não conta no de hoje)</p>}
            {hojeM.noCartaoDepois > 0.004 && <p className="h3-nota">+ <V v={hojeM.noCartaoDepois} /> no cartão, na fatura do mês que vem</p>}
            {!nadaHoje && gastosHoje.length === 0 && <form action={nadaHojeAction} className="h3-nada"><button className="mc-acao">Nada hoje</button></form>}
          </div>
        )}

          </div>
        )}
        {(separadosAqui.length > 0 || !some("ganhos") || (temGuardado && !some("guardado")) || (ehAtual && devendo.length > 0 && !some("devendo"))) && <div className="pcol pcol-c">
        {/* Separado: o dinheiro que já tem dono, entre Hoje e Contas. O "Liberar" é só do mês de hoje */}
        {separadosAqui.length > 0 && (
          <Secao className={`o-1 sp-sec${longo(totalSeparado(separadosAqui))}`} fixaNoPc icone={IC.separado} id="mes:separado" titulo="Separado" sub={nomesNaLista(separadosAqui)} valor={<V v={totalSeparado(separadosAqui)} />}>
            <LinhasDoSeparado xs={separadosAqui} libera={ehAtual} />
            {ehAtual && <p className="sl-explica">{separadosAqui.length === 1 ? "Já tem dono" : "Já têm dono"}, fora do livre. Liberar devolve ao livre deste{"\u00a0"}mês.</p>}
          </Secao>
        )}
        {/* Quem me deve (no mês de hoje, quando tem alguém devendo) */}
        {ehAtual && devendo.length > 0 && !some("devendo") && (
          <Secao
            className={ordem("devendo", "o-6")}
            icone={IC.deve}
            id="mes:devendo"
            titulo="Quem me deve"
            sub={juntarE(devendo.map((e) => e.pessoa).slice(0, 3))}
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
        {!some("ganhos") && <Secao
          className={`${ordem("ganhos", "o-3")}${longo(m.ganhos)}`}
          fixaNoPc
          icone={IC.ganhos}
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
              <span className="sl-n">Meta do mês<small><V v={m.precisoGanhar} /> {m.metaGuardar > 0 ? `para guardar ${pct(m.metaGuardar)}` : "para pagar tudo"}{!m.metaBatida && m.precisoPorDiaUtil != null && m.status === "aberto" ? <> · <V v={m.precisoPorDiaUtil} /> por dia útil</> : null}</small></span>
              {m.metaBatida ? <Chip tone="good">Batida</Chip> : <span className="sl-v num">faltam <V v={m.precisoGanhar - m.ganhos} /></span>}
            </div>
          )}
          {ganhos.map((i) => {
            const recebido = i.status === "Recebido";
            const sub =
              i.auto ? "veio do mês anterior"
              : i.status === "Parcial" ? <>recebeu <V v={i.recebido} /></>
              : !recebido && (i.tipo === "Fixo" || i.tipo === "Comissão") ? `cai dia ${i.tipo === "Fixo" ? i.dia ?? s.diaFixo ?? 1 : s.diaComissao ?? 15}`
              : i.dono?.separa && restaDoGanho(i) > 0.004 ? `${i.dono.guardado != null || i.dono.meta != null ? "guardado" : "separado"}: ${preso(i.dono.para)}`
              : i.valorSistema != null ? <>contrato <V v={i.valorSistema} /></>
              : null;
            return (
              <div className={`sl ck ${recebido ? "feito" : ""}`} key={i.id}>
                {recebido ? (
                  <span className="tick on" aria-label="Recebido"><IconCheck /></span>
                ) : i.ganho > 0 && quando !== "futuro" ? (
                  <form action={receiveIncomeAction}><input type="hidden" name="id" value={i.id} /><Tick on={false} label={`Marcar ${i.descricao} como recebido`} reacao="ganho" /></form>
                ) : <span className="tick vazio" aria-hidden="true" />}
                <Folha
                  titulo={i.descricao}
                  className="sl-hit"
                  gatilho={<><span className="sl-n">{i.descricao}{sub && <small>{sub}</small>}</span><span className="sl-d" /><b className="sl-v num"><Valor texto={money(i.ganho, { dash: true })} /></b></>}
                >
                  {!recebido && i.ganho > 0 && (
                    <form action={receiveIncomeAction}><input type="hidden" name="id" value={i.id} /><button className="btn primary block" data-reage="ganho">Marcar como recebido</button></form>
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
        </Secao>}

        {/* Guardado: só para quem guarda (ou quer guardar) */}
        {temGuardado && !some("guardado") && <Secao
          className={ordem("guardado", "o-6")}
          fixaNoPc
          icone={<Anel pct={m.guardadoPrevisto > 0.004 ? guardado / m.guardadoPrevisto : guardado > 0.004 ? 1 : 0} size={32} grossura={5} cor="var(--accent)" />}
          id="mes:guardado"
          titulo="Guardado"
          sub={
            <>
              {m.comeco ? "primeiro mês no app" : m.guardadoPrevisto > 0.004 ? <>meta de {pct(m.metaGuardar)}: <V v={m.guardadoPrevisto} />{metaGuardado ? <span className={metaGuardado === "faltou" ? "neg" : ""}> · {metaGuardado}</span> : null}</> : "sem meta este mês"}
              {casal ? ` · casal ${pct(casal.pct)}` : ""}
            </>
          }
          valor={<V v={guardado} />}
        >
          <div className="sl sl-form"><GuardadoEdit month={m.key} guardado={m.guardado} /></div>
          {m.comeco ? (
            <>
              <div className="sl"><span className="sl-n">Este mês<small>primeiro mês: conta o que você guardou</small></span><span className="sl-v num">{m.ganhos > 0.004 ? `${pct(guardado / m.ganhos)} do que entrou` : "—"}</span></div>
              {s.metaGuardar > 0 && <div className="sl"><span className="sl-n">A partir de {MES(monthLabel(next)).toLowerCase()}<small>{pct(s.metaGuardar)} do que entra</small></span><span className="sl-v num">{proxMeta > 0.004 ? <V v={proxMeta} /> : "—"}</span></div>}
            </>
          ) : m.metaGuardar > 0 && (
            <div className="sl"><span className="sl-n">Meta do mês<small>{pct(m.metaGuardar)} do que entra</small></span><span className="sl-v num"><V v={m.guardadoPrevisto} /></span></div>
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
        </Secao>}
        </div>}
      </div>

    </SwipeMes>
  );
}
