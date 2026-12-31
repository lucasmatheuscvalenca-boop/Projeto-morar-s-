// Lembretes que cobram: a cada 2 horas (das 6h à meia-noite; quietos da meia-noite às 6h) enquanto você não atualiza o dia.
// Cada atualização (lançar, pagar, receber, guardar, "nada hoje") diminui os lembretes;
// no dia seguinte tudo recomeça. Todo dia, mesmo atualizando, chegam a abertura (8h: quanto dá para gastar hoje)
// e o fechamento (22h: quanto gastou e quanto sobra). Função pura (planejar) + execução (rodarLembretes).
import { apertoDoMes, diaDeCair } from "./projecao";
import { hojeDoMes, livreDoMes, semGanhoNoMes } from "./diaADia";
import { diaDoGasto } from "./diaDoGasto";
import { addDays, addMonths, daysInMonth, hourIn, parseISO, TIMEZONE, todayISO } from "./dates";

/** Os minutos da hora agora, no fuso do app. */
const minutoIn = (agora: Date = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));
import { semGuardar, type Computed, type Dataset, type MonthView } from "./finance";
import { comMesSeRepete, contasAbertasDoMes, contasDoProximoMes, foraDaFatura, vencidasParaAvisar } from "./contasAbertas";
import { fraseCurtaDasAntigas, fraseDoQueNaoCaiu } from "./coordenador";
import { focoEmFrase } from "./focoNumeros";
import { money, r2 } from "./money";
import { perfilDe } from "./perfil";
import { pushAll, type PushPayload } from "./push";
import { getComputed } from "./repo";
import { ADMIN, mutate, readDoc, usuarioAtual, type Doc, type ModoLembrete, comEnviado } from "./store";
import { usaWhatsapp } from "./usuarios";
import { elogioDoDia } from "./ritmo";
import { cobrancaDoDia, DIAS_DE_COBRAR, diaDaChegada, type Chegada } from "./comeco";
import { DIAS_PARA_VOLTAR } from "./voltar";
import { contasDaManha, escolherRecados, numaFrase, quatroPorDia, recado } from "./quatroAvisos";

export const JANELAS = [6, 8, 10, 12, 14, 16, 18, 20, 22];
const POUCAS = [12, 18, 22];
/** Abertura do dia (quanto dá para gastar hoje) e fechamento (quanto gastou e quanto sobra): chegam todo dia. */
export const ABERTURA = 8;
export const FECHAMENTO = 22;

/** Em quais janelas do dia cobrar, conforme o modo e quantas vezes você já atualizou hoje. */
export function janelasDoDia(modo: ModoLembrete, atualizacoes: number, nadaHoje: boolean, abertura: number | null = ABERTURA): number[] {
  if (modo === "off") return [];
  const base = modo === "3x" ? POUCAS : JANELAS;
  const cobrar = nadaHoje || atualizacoes >= 2 ? [] : atualizacoes <= 0 ? base : base.filter((h) => POUCAS.includes(h));
  return [...new Set([...cobrar, ...(abertura != null ? [abertura] : []), FECHAMENTO])].sort((a, b) => a - b);
}

/** A janela do resumo da manhã: a da hora escolhida (6h30 → a janela das 6h), ou null se a pessoa pausou o resumo. */
export function janelaDaAbertura(l: Pick<Doc["lembretes"], "abertura" | "semResumo">): number | null {
  if (l.semResumo) return null;
  // antes das 6h (5h, 5h30) é a primeira janela do dia, a das 6h
  return l.abertura ? (l.abertura.h < JANELAS[0] ? JANELAS[0] : janelaDaHora(l.abertura.h) ?? ABERTURA) : ABERTURA;
}

/** Janela em que a hora cai (6 cobre 6h e 7h, 8 cobre 8h e 9h… 22 cobre 22h e 23h). Da meia-noite às 6h, nenhuma. */
export function janelaDaHora(hora: number): number | null {
  for (const h of JANELAS) if (hora >= h && hora < h + 2) return h;
  return null;
}

/**
 * Nos 4 por dia, a pergunta do dia, o passo do começo e o ano que acabou não somam um quinto aviso: ocupam a vez do
 * meio-dia ou das 18h que ainda está livre. Nos outros modos, qualquer hora serve.
 */
export function temVez(doc: Pick<Doc, "lembretes" | "sent" | "recurring" | "incomes" | "push">, hoje: string, janela: number | null): boolean {
  if (!quatroPorDia(doc)) return true;
  if ((janela !== 12 && janela !== 18) || doc.sent.includes(`lembrete:${hoje}:${janela}`)) return false;
  const abertura = janelaDaAbertura(doc.lembretes);
  // o resumo da manhã não chegou (aparelho fora do ar): a vez é das contas que ele diria. Quem usa só o WhatsApp não tem
  // aparelho, e não há resumo para esperar: a vez está livre
  const naoChegou = Boolean(doc.push?.length) && abertura != null && abertura < janela && !doc.sent.includes(`lembrete:${hoje}:${abertura}`) && !contaNova(doc);
  return janela !== abertura && !naoChegou;
}

/** Dias seguidos sem atualizar antes de hoje (só conta depois do primeiro dia registrado). */
export function diasSemAtualizar(dias: Record<string, number>, hoje: string): number {
  const chaves = Object.keys(dias).sort();
  if (!chaves.length) return 0;
  const primeiro = chaves[0];
  let n = 0;
  for (let d = addDays(hoje, -1); d >= primeiro && n < 60; d = addDays(d, -1)) {
    if ((dias[d] ?? 0) > 0) break;
    n++;
  }
  return n;
}

export interface Lembrete {
  tipo: "comecar" | "abertura" | "fechamento" | "guardar" | "conta" | "receber" | "dia" | "mais";
  payload: PushPayload;
  /** nos 4 por dia: as marcas das contas ditas neste aviso */
  chaves?: string[];
  /** o convite do fim do texto: o que mais houver para dizer entra antes dele */
  convite?: string;
}

const MES = (label: string) => label.split(" ")[0].toLowerCase();

/** Escolhe o que cobrar agora, do mais urgente ao mais geral. */
export interface OpcoesLembrete {
  /** quem tem o WhatsApp ligado pode anotar por lá; os outros, na conversa do app */
  canal?: "whatsapp" | "app";
  /** conta ainda sem contas fixas nem ganho fixo: o lembrete é para começar */
  novo?: boolean;
  /** recebe salário (CLT): o lembrete de receber fala do salário, não de clientes */
  clt?: boolean;
  /** não tem valor fixo: os avisos não pedem salário */
  semFixo?: boolean;
  /** os dados, para montar as contas do começo do mês que vem (aluguel do dia 1 lembrado no dia 31) */
  ds?: Dataset;
  /** 4 avisos por dia: as contas do dia vêm todas na abertura (quatroAvisos.ts) */
  quatro?: boolean;
}

/**
 * Conta ainda sem nada para fazer a conta: nenhuma conta fixa e nenhum ganho anotado (os automáticos não contam).
 * Qualquer ganho conta, não só o salário fixo: quem recebe sem valor fixo anota "recebi 800" (um ganho "Outro")
 * e ficava "nova" para sempre, sem abertura, fechamento, resumo da sexta nem alertas (19/12).
 */
export const contaNova = (d: Pick<Doc, "recurring" | "incomes">) => d.recurring.length === 0 && !d.incomes.some((i) => !i.auto);

export function escolherLembrete(c: Computed, doc: Pick<Doc, "atividade" | "sent"> & Partial<Pick<Doc, "saldos" | "settings" | "emprestimos">>, hoje: string, janela: number, opcoes: OpcoesLembrete = {}): Lembrete {
  // até o próximo dinheiro cair, o valor do dia vem do que está na conta (precisa de uma conferência com o banco)
  const apertoDe = (mv: MonthView) => (doc.saldos && doc.settings ? apertoDoMes(c, mv, { saldos: doc.saldos, settings: doc.settings, emprestimos: doc.emprestimos }, hoje) : null);
  const m = c.overview.atual;
  const ondeAnotar = opcoes.canal === "whatsapp" ? "no WhatsApp ou aqui no app" : "na conversa do app";

  // 0) Conta nova: de 2 em 2 horas até cadastrar as contas
  if (opcoes.novo) {
    const titulos: Record<number, string> = {
      6: "Bom dia! Vamos começar?",
      8: "Abertura do dia",
      10: "Leva 1 minuto: cadastre suas contas",
      12: "Estou sentindo sua falta",
      14: "Ainda dá tempo hoje",
      16: "1 minuto e está pronto",
      18: "Vamos deixar tudo pronto?",
      20: "Antes de descansar: 1 minuto",
      22: "Fechamento do dia",
    };
    const corpos: Record<number, string> = {
      8: "Ainda não consigo te dizer quanto você tem para gastar hoje: faltam suas contas fixas e o salário. Cole na conversa, uma por linha, e em 1 minuto eu te digo. Vamos lá?",
      12: "Ainda não sei quanto você pode gastar. Cole na conversa suas contas fixas e o salário, uma por linha, e eu faço a conta para você.",
      22: "Hoje ainda não deu para fechar a sua conta: faltam suas contas fixas e o salário. Cole na conversa, uma por linha: leva 1 minuto.",
    };
    return {
      tipo: "comecar",
      payload: {
        title: titulos[janela] ?? "Vamos começar?",
        body: corpos[janela] ?? "Cole na conversa suas contas fixas e o salário, uma por linha. Eu cadastro tudo e passo a te avisar das contas.",
        url: "/?comecar=1",
        tag: "lembrete",
      },
    };
  }
  const n = doc.atividade.dias[hoje] ?? 0;
  const usados = (tipo: string) => doc.sent.filter((k) => k.startsWith(`lembtipo:${hoje}:${tipo}`)).length;
  const { y, m: mo, d } = parseISO(hoje);
  const ultimoDia = daysInMonth(y, mo);
  // sem nenhum ganho anotado no mês, o "livre" seria só o gasto com sinal de menos: fica de fora
  const gaste = m && !semGanhoNoMes(m, hoje) ? ` Livre no mês: ${money(livreDoMes(m).livre)}.` : "";
  const sem = diasSemAtualizar(doc.atividade.dias, hoje);
  // as contas com dia deste mês, as dos meses que passaram e ficaram em aberto e, no fim do mês, as do começo do mês que
  // vem que vencem até amanhã
  const abertas = m
    ? comMesSeRepete([...vencidasParaAvisar(c, hoje), ...contasAbertasDoMes(m), ...contasDoProximoMes(c, opcoes.ds, hoje, addDays(hoje, 1))]).filter((a): a is typeof a & { data: string } => a.data != null)
    : [];
  const listaContas = (l: { nome: string; valor: number; data?: string }[]) =>
    l.slice(0, 2).map((a) => `${a.nome}${a.data && l.filter((x) => x.nome === a.nome).length > 1 ? ` de ${a.data.slice(8, 10)}/${a.data.slice(5, 7)}` : ""} (${money(a.valor)})`).join(", ") + (l.length > 2 ? ` e mais ${l.length - 2}` : "");

  // tocou em "Amanhã" ontem: hoje a conta tem um aviso só, o que ela pediu (sai às 8h, em notify.ts)
  const pedidaHoje = (ref: string) => doc.sent.includes(`adiado:${ref}:${hoje}`);

  // Abertura e fechamento do dia
  if (m && (janela === ABERTURA || janela === FECHAMENTO)) {
    const ate = `${String(ultimoDia).padStart(2, "0")}/${String(mo).padStart(2, "0")}`;
    // Livre no mês: o que entra menos as contas (pagas ou não) e o guardado do mês
    const livre = livreDoMes(m).livre;
    const semGanho = m.ganhos <= 0.004;
    const faltaGanho = `Ainda não consigo te dizer quanto você tem para gastar: falta ${opcoes.semFixo ? "o que você recebeu" : opcoes.clt ? "o salário" : "o ganho"} deste mês. Mande ${opcoes.semFixo ? '"recebi 300 de um serviço" quando entrar dinheiro,' : '"salário 3500, cai dia 5"'} ${ondeAnotar}.`;

    if (janela === ABERTURA) {
      const hojeVence = abertas.filter((a) => a.data === hoje && !a.previsto && !pedidaHoje(a.ref));
      // a que já passou do dia não é "para pagar hoje": quem acabou de chegar costuma já ter pago
      const passou = abertas.filter((a) => a.data < hoje && !a.previsto && !pedidaHoje(a.ref));
      const emAberto = passou.length
        ? ` Ainda em aberto: ${listaContas(passou)}.${foraDaFatura(passou)} Já pagou? Mande "paguei ${passou[0].nome.toLowerCase()}".`
        : "";
      const hojePrevisto = abertas.filter((a) => a.data === hoje && a.previsto && !pedidaHoje(a.ref));
      const daManha = opcoes.quatro ? contasDaManha(c, m, opcoes.ds, doc.sent, hoje) : null;
      const vence = daManha
        ? daManha.texto && ` ${daManha.texto}`
        : (hojeVence.length ? ` Para pagar hoje: ${listaContas(hojeVence)}.${foraDaFatura(hojeVence)}` : "") + (hojePrevisto.length ? ` Previsto para hoje (já separado): ${listaContas(hojePrevisto)}.` : "") + emAberto;
      const abre = (title: string, body: string, convite?: string): Lembrete => ({
        tipo: "abertura",
        payload: { title: daManha?.titulo ? `Abertura do dia: ${daManha.titulo}` : title, body, url: "/", tag: "lembrete", ...daManha?.uma },
        ...(daManha ? { chaves: daManha.chaves } : {}),
        ...(convite ? { convite } : {}),
      });
      if (sem >= DIAS_PARA_VOLTAR) {
        const volta = `Vamos achar para onde foi o dinheiro desses dias: mande o extrato, ou só os 3 maiores gastos que lembrar, ${ondeAnotar}. Eu digo o que ainda falta explicar.`;
        // nos 4 por dia não há outro aviso da conta: ela vem antes
        return abre(`Abertura do dia: ${sem} dias sem você`, daManha ? `${vence} ${volta}`.trim() : volta + vence);
      }
      if (sem >= 1 && semGanho)
        return abre(sem === 1 ? "Abertura do dia: senti sua falta ontem" : `Abertura do dia: ${sem} dias sem você`, `Não consigo te dizer quanto você tem para gastar hoje: ${sem === 1 ? "ontem ficou" : `faz ${sem} dias que ficou`} sem anotar os gastos. Anote o que lembrar ${ondeAnotar} e eu refaço a conta.${vence}`);
      if (semGanho) return abre("Abertura do dia", faltaGanho + vence);
      // um ou dois dias sem anotar: o número existe, então ela recebe o número, e só depois o convite para lembrar
      const anotado = sem >= 1 ? ", pelo que está anotado" : "";
      const convite = sem >= 1 ? ` Se lembrar de algum gasto de ${sem === 1 ? "ontem" : "ontem ou de anteontem"}, mande ${ondeAnotar}.` : "";
      // a mesma conta do cartão Hoje do app: o que já foi anotado hoje não diminui o valor do dia
      // (até o próximo dinheiro cair, o valor do dia vem do que está na conta)
      const aperto = apertoDe(m), h = hojeDoMes(m, hoje, TIMEZONE, aperto);
      // o salário do dia 5 que ela não disse se caiu fica de fora do valor de hoje: diz, logo depois do número
      const naoContei = aperto?.naoCaiu ? ` ${fraseDoQueNaoCaiu(aperto.naoCaiu).replace(/\*/g, '"')}` : "";
      const cai = h.entra != null ? diaDeCair(aperto, hoje) : null, ateCair = cai ? ` Até o dinheiro cair (dia ${cai}), conte só com o que está na conta.` : "";
      const jaSaiu = h.gasto > 0.004 ? ` Já saiu ${money(h.gasto)}.` : "";
      const receber = m.aReceber > 0.004 ? ` (contando ${money(m.aReceber)} que ainda vai receber)` : "";
      const contas = `as contas${semGuardar(m) ? "" : " e o guardado"}`;
      return abre(
        "Abertura do dia",
        (livre > 0.004
          ? daManha
            // a notificação mostra o começo do texto: o número, as contas e só depois o mês
            ? `Hoje você pode gastar até ${money(h.limite)}${anotado}.${jaSaiu}${naoContei}${vence}${ateCair} No mês ficam livres ${money(livre)} até ${ate}${vence ? "" : `, já separando ${contas}`}${receber}.`
            : `Hoje você pode gastar até ${money(h.limite)}${anotado}.${jaSaiu}${naoContei}${ateCair} No mês ficam livres ${money(livre)} até ${ate}, já separando ${contas}${receber}.${vence}`
          : `Hoje o ideal é não gastar${anotado}: ${contas} já ${livre < -0.004 ? `passam do que entra em ${money(-livre)}` : "levam tudo o que entra"}.${vence}`) + convite,
        convite,
      );
    }

    // Fechamento: sem nada anotado hoje, cobra; com anotação, fecha os números
    if (n === 0 && doc.atividade.nadaEm !== hoje)
      return {
        tipo: "fechamento",
        payload: {
          title: sem >= 1 ? "Fechamento do dia: senti sua falta" : "Fechamento do dia",
          body: `Não consigo fechar o seu dia: nada foi anotado hoje. Gastou algo? Mande agora ${ondeAnotar}. Se não gastou, mande "nada hoje".`,
          url: "/",
          tag: "lembrete",
        },
      };
    if (semGanho) return { tipo: "fechamento", payload: { title: "Fechamento do dia", body: faltaGanho, url: "/", tag: "lembrete" } };
    // o que saiu hoje do livre deste mês (compra no cartão que vai para a fatura do mês que vem fica à parte)
    const aperto = apertoDe(m);
    const h = hojeDoMes(m, hoje, TIMEZONE, aperto);
    const gastoHoje = h.gasto;
    const doDia = gastoHoje > 0.004 && h.limite > 0.004 ? (gastoHoje <= h.limite + 0.004 ? ` (de ${money(h.limite)} do dia)` : ` (passou ${money(gastoHoje - h.limite)} do de hoje)`) : "";
    const cartaoDepois = h.noCartaoDepois > 0.004 ? ` Mais ${money(h.noCartaoDepois)} no cartão, para a fatura do mês que vem.` : "";
    const amanha = addDays(hoje, 1);
    const venceAmanha = abertas.filter((a) => a.data === amanha);
    const sobra =
      d === ultimoDia
        ? livre >= 0 ? `O mês fecha hoje com ${money(livre)} livres.` : `O mês fecha hoje ${money(-livre)} no vermelho.`
        : livre > 0.004
          // os dias de amanhã até a véspera de o dinheiro cair (com os do mês que vem, quando ele só cai lá)
          ? aperto && aperto.dias > 1 && Math.max(0, aperto.disponivel) / (aperto.dias - 1) < livre / (ultimoDia - d)
            ? `Amanhã você pode gastar até ${money(Math.max(0, aperto.disponivel) / (aperto.dias - 1))}: ${diaDeCair(aperto, hoje) ? `até o dinheiro cair (dia ${diaDeCair(aperto, hoje)}), ` : ""}só o que está na conta.${aperto.antigas ? ` ${fraseCurtaDasAntigas(aperto.antigas)}` : ""} No mês ficam livres ${money(livre)} até ${ate}.`
            : `Amanhã você pode gastar até ${money(livre / (ultimoDia - d))}: ficam livres ${money(livre)} até ${ate}.`
          : `As contas${semGuardar(m) ? "" : " e o guardado"} ${livre < -0.004 ? `passam do que entra em ${money(-livre)}` : "levam tudo o que entra"}: segure os gastos.`;
    return {
      tipo: "fechamento",
      payload: {
        title: "Fechamento do dia",
        body: `Hoje: ${gastoHoje > 0.004 ? `${money(gastoHoje)} em gastos${doDia}` : "nenhum gasto"}.${cartaoDepois} ${sobra}${venceAmanha.length ? ` Amanhã vence: ${listaContas(venceAmanha)}.${foraDaFatura(venceAmanha)}` : ""}`,
        url: "/",
        tag: "lembrete",
      },
    };
  }

  // 1) Guardar: últimos 5 dias do mês sem o guardado, ou começo do mês com o anterior sem anotar
  if (m && usados("guardar") < 3) {
    if (ultimoDia - d <= 4 && !(m.guardado && m.guardado > 0) && m.guardadoPrevisto > 0) {
      const falta = ultimoDia - d;
      return {
        tipo: "guardar",
        payload: {
          title: falta === 0 ? "Último dia: quanto você guardou?" : falta === 1 ? "Falta 1 dia: quanto você guardou?" : `Faltam ${falta} dias: quanto você guardou?`,
          body: `${m.comeco ? "No primeiro mês, conta o que você guardou de fato" : `A meta de ${MES(m.label)} é ${money(m.guardadoPrevisto)}`}. Mande "guardei 1000" ${ondeAnotar} ou toque para anotar.`,
          url: "/",
          tag: "lembrete",
        },
      };
    }
    const ant = c.months.find((v) => v.key === addMonths(m.key, -1));
    if (d <= 3 && ant && ant.status === "finalizado" && !(ant.guardado && ant.guardado > 0) && ant.guardadoPrevisto > 0) {
      return {
        tipo: "guardar",
        payload: {
          title: `Quanto você guardou em ${MES(ant.label)}?`,
          body: `Ainda não está anotado.${ant.comeco ? "" : ` A meta era ${money(ant.guardadoPrevisto)}.`} Toque para anotar.`,
          url: `/mes/${ant.key}`,
          tag: "lembrete",
        },
      };
    }
  }

  // 2) Contas vencendo hoje ou amanhã, ou vencidas
  if (m && usados("conta") < 2) {
    // a pessoa tocou em "Amanhã" no aviso desta conta: hoje ela não aparece mais
    const adiada = (ref: string) => doc.sent.some((k) => k.startsWith(`adiado:${ref}:`) && k.slice(-10) > hoje);
    // nos 4 por dia, a que já foi dita hoje não volta (a que entrou depois das 8h, sim); a que ela pediu para lembrar
    // hoje também não, em nenhum modo (nem sai antes das 8h, que é a hora dela)
    const jaDita = (ref: string) => (doc.sent.includes(`lembconta:${hoje}:${ref}`) && (Boolean(opcoes.quatro) || pedidaHoje(ref))) || (janela < ABERTURA && pedidaHoje(ref));
    // (o que ela ia comprar no cartão e o dia passou é uma pergunta só, da conversa: iniciativa.ts)
    const urgente = contaDaVez(abertas.filter((a) => !adiada(a.ref) && !jaDita(a.ref) && !(a.noCartao && a.data < hoje)), hoje, usados("conta"));
    if (urgente) {
      const quando = urgente.previsto
        ? urgente.data < hoje ? `estava previsto para ${urgente.data.slice(8, 10)}/${urgente.data.slice(5, 7)}` : urgente.data === hoje ? "está previsto para hoje" : "está previsto para amanhã"
        : urgente.data < hoje ? `venceu dia ${urgente.data.slice(8, 10)}/${urgente.data.slice(5, 7)}` : urgente.data === hoje ? "vence hoje" : "vence amanhã";
      return {
        tipo: "conta",
        payload: {
          title: `${urgente.nome} ${quando}`,
          body: `${money(urgente.valor)}${urgente.previsto ? `, ${urgente.noCartao ? "no cartão" : "já separado do livre"}. Gastou?` : `.${foraDaFatura([urgente])} Já pagou?`} Toque em "Paguei" aqui ou mande "paguei ${urgente.nome.toLowerCase()}".`,
          url: "/agenda",
          tag: "lembrete",
          acoes: [{ acao: "paguei", titulo: "Paguei" }, { acao: "amanha", titulo: "Amanhã" }],
          ref: urgente.ref,
        },
      };
    }
  }

  // 3) Ganhos a receber (comissões ou salário), da segunda quinzena em diante
  if (m && d >= 16 && m.aReceber > 0.004 && usados("receber") < 1) {
    const pend = m.incomes.filter((i) => i.falta > 0.004 && !i.auto);
    if (pend.length)
      return {
        tipo: "receber",
        payload: {
          title: "Recebeu alguma coisa?",
          body: opcoes.clt
            ? `Faltam ${money(m.aReceber)} a receber. Caiu? Mande "recebi ${pend[0].descricao.toLowerCase()}" ${ondeAnotar}.`
            : `Faltam ${money(m.aReceber)} a receber em ${pend.length} ${pend.length === 1 ? "ganho" : "ganhos"}. Mande "recebi 900 do ${pend[0].descricao}".`,
          url: "/",
          tag: "lembrete",
        },
      };
  }

  // 4) Cobrança do dia
  if (n === 0) {
    const prefixo = sem >= 1 ? `${sem + 1}º dia sem atualizar. ` : "";
    const textos: Record<number, [string, string]> = {
      6: ["Bom dia!", `Hoje eu te lembro de anotar os gastos. Comece pelo café ou pelo transporte, ${ondeAnotar}.${gaste}`],
      8: ["Já gastou algo hoje?", `Café, Uber, padaria: anote agora para não esquecer.${gaste}`],
      10: ["Seu banqueiro está esperando", `Ainda nada anotado hoje. Mande "gastei 25 no almoço" ${ondeAnotar}.${gaste}`],
      12: ["E o almoço?", `Anote o que gastou até agora. Leva 5 segundos ${ondeAnotar}.${gaste}`],
      14: ["Atualize o Meu Banqueiro", `Hoje ainda está em branco.${gaste}`],
      16: ["Como está o dia?", `Anote os gastos de hoje enquanto lembra.${gaste}`],
      18: ["Fim de tarde: o que saiu hoje?", `Anote os gastos do dia.${gaste}`],
      20: ["O dia está quase fechando", `Nada anotado hoje. Gastou algo? Se não, mande "nada hoje".`],
      22: ["Feche o dia", `Ainda não atualizou hoje. Mande os gastos ou "nada hoje" para eu parar de cobrar.`],
    };
    if (sem >= 1 && janela === 12)
      return {
        tipo: "dia",
        payload: {
          title: "Estou sentindo sua falta",
          body: sem >= DIAS_PARA_VOLTAR
            ? `${sem + 1}º dia sem anotar. Escreva "voltei" ${ondeAnotar}: eu te ajudo a achar para onde foi o dinheiro desses dias.`
            // de manhã ela recebeu o número pelo que está anotado: ao meio-dia o app não pode dizer que não sabe
            : gaste ? `${sem + 1}º dia sem anotar. Mande o que lembrar ${ondeAnotar} e eu acerto quanto ainda dá para gastar.`
            : `${sem + 1}º dia sem anotar. Sem os seus gastos eu não consigo te dizer quanto ainda dá para gastar. Mande o que lembrar ${ondeAnotar}.`,
          url: "/",
          tag: "lembrete",
        },
      };
    const [t, b] = textos[janela] ?? textos[14];
    return { tipo: "dia", payload: { title: prefixo ? `${prefixo}${t}` : t, body: b, url: "/", tag: "lembrete" } };
  }
  return {
    tipo: "mais",
    payload: {
      title: janela >= 22 ? "Fechando o dia: faltou algo?" : "Mais algum gasto hoje?",
      body: `Você já atualizou ${n} ${n === 1 ? "vez" : "vezes"} hoje.${gaste} Se não tem mais nada, mande "nada hoje".`,
      url: "/",
      tag: "lembrete",
    },
  };
}

/**
 * De qual conta falar agora. Primeiro as de hoje e de amanhã, uma em cada aviso. Uma esquecida não toma o lugar delas:
 * aparece uma vez por dia nos 5 primeiros dias, depois de 3 em 3 dias, e para em duas semanas (no app ela continua à vista).
 */
export function contaDaVez<T extends { data: string }>(abertas: T[], hoje: string, jaHoje: number): T | undefined {
  const ordem = (a: T, b: T) => a.data.localeCompare(b.data);
  const agora = abertas.filter((a) => a.data >= hoje && a.data <= addDays(hoje, 1)).sort(ordem);
  if (agora.length > jaHoje || (agora.length && jaHoje < 2)) return agora[jaHoje % agora.length];
  if (jaHoje > 0) return undefined;
  const atraso = (a: T) => Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${a.data}T12:00:00Z`)) / 86_400_000);
  const vencidas = abertas.filter((a) => a.data < hoje && atraso(a) <= 14 && (atraso(a) <= 5 || atraso(a) % 3 === 0)).sort((a, b) => ordem(b, a));
  return vencidas.length ? vencidas[parseISO(hoje).d % vencidas.length] : undefined;
}

export interface ResultadoLembrete {
  hoje: string;
  hora: number;
  janela: number | null;
  janelasHoje: number[];
  atualizacoes: number;
  enviado: string | null;
  aparelhos: number;
  motivo: string;
}

/** Roda a cada hora (GitHub Actions / cron). Manda no máximo um lembrete por janela de 2 horas. */
export async function rodarLembretes(opts: { hoje?: string; hora?: number; simular?: boolean; /** o aviso de que o acesso está acabando, se houver (nos 4 por dia ele vai aqui dentro) */ acesso?: { chave: string; titulo: string; corpo: string } | null } = {}): Promise<ResultadoLembrete> {
  const hoje = opts.hoje ?? todayISO();
  const hora = opts.hora ?? hourIn();
  const doc = await readDoc();
  const n = doc.atividade.dias[hoje] ?? 0;
  const abertura = janelaDaAbertura(doc.lembretes);
  const janelasHoje = janelasDoDia(doc.lembretes.modo, n, doc.atividade.nadaEm === hoje, abertura);
  const ab = doc.lembretes.abertura;
  const agoraMin = hora * 60 + (opts.simular ? 59 : minutoIn());
  // o resumo da manhã que ainda não foi (a rodada da janela dele passou antes da hora escolhida, ou falhou): vai
  // na rodada seguinte, até o meio-dia, no lugar do lembrete dela (senão as 7h30 e as 9h30 nunca chegavam)
  const atrasado =
    abertura != null && janelaDaHora(hora) != null && (janelaDaHora(hora) as number) > abertura && hora <= 12 &&
    !doc.sent.includes(`lembrete:${hoje}:${abertura}`) && (!ab || agoraMin >= ab.h * 60 + ab.m);
  const janela = atrasado ? abertura : janelaDaHora(hora);
  const base = { hoje, hora, janela, janelasHoje, atualizacoes: n, enviado: null, aparelhos: 0 };
  // o resumo da manhã na hora escolhida: antes dos minutos pedidos, espera a próxima rodada
  if (janela != null && janela === abertura && ab && !opts.simular && agoraMin < ab.h * 60 + ab.m) return { ...base, motivo: "ainda não é a hora do resumo" };
  if (janela == null) return { ...base, motivo: "horário de silêncio (meia-noite às 6h)" };
  if (!janelasHoje.includes(janela)) return { ...base, motivo: janelasHoje.length ? "esta janela não precisa de lembrete" : "hoje não precisa mais cobrar" };
  const chave = `lembrete:${hoje}:${janela}`;
  if (doc.sent.includes(chave)) return { ...base, motivo: "já mandado nesta janela" };
  const fixa = janela === abertura || janela === FECHAMENTO;
  if (!fixa && doc.atividade.ultima && Date.now() - Date.parse(doc.atividade.ultima) < 90 * 60_000 && !opts.simular)
    return { ...base, motivo: "atualizou há menos de 1h30" };

  const { c, ds } = await getComputed(hoje);
  const uid = await usuarioAtual();
  const admin = uid === ADMIN;
  // a janela do resumo da manhã (que pode não ser a das 8h) conta como abertura
  const logica = janela === abertura ? ABERTURA : janela === ABERTURA ? ABERTURA + 1 : janela;
  const l = escolherLembrete(c, doc, hoje, logica, { canal: (await usaWhatsapp(uid)) ? "whatsapp" : "app", novo: contaNova(doc), clt: perfilDe(doc.settings, admin) === "clt", semFixo: doc.settings.recebe === "variavel", ds, quatro: quatroPorDia(doc) });
  // quem chega (não quem cuida do app): no lugar do "vamos começar" de 2 em 2 horas, o aviso do passo que falta nos
  // dias 1, 2, 4 e 7 (rodarCobrancaDoComeco)
  if (l.tipo === "comecar" && !admin) return { ...base, motivo: "conta nova: quem cobra é o aviso do começo (dias 1, 2, 4 e 7)" };
  // o foco que ela escolheu, com o número de agora, fecha o resumo da manhã
  const foco = l.tipo === "abertura" && doc.jeito?.foco ? focoEmFrase(doc, c, hoje) : null;
  if (foco) l.payload = { ...l.payload, body: `${l.payload.body} Seu foco: ${foco}.` };
  if (l.tipo === "abertura" && doc.apelido) l.payload = { ...l.payload, title: `${doc.apelido}, ${l.payload.title.charAt(0).toLowerCase()}${l.payload.title.slice(1)}` };
  // fechamento com o dia dentro do valor: o elogio entra na notificação e, com a janela aberta, vai no WhatsApp
  if (l.tipo === "fechamento" && janela === FECHAMENTO && !contaNova(doc)) {
    const elogio = await elogioDoDia(hoje, n > 0 || doc.atividade.nadaEm === hoje, !opts.simular).catch(() => null);
    if (elogio) l.payload = { ...l.payload, body: `${l.payload.body} ${elogio}` };
  }
  // nos 4 por dia, o que mais houver para dizer entra aqui (não existe quinto aviso); o que não couber espera o próximo
  if (quatroPorDia(doc) && l.tipo !== "comecar") {
    const outros = await recadosDeAgora(hoje, l.tipo, opts.acesso);
    const mais = escolherRecados(outros, l.payload.body, l.tipo);
    // antes do convite e do foco, que são os menos urgentes
    const onde = l.convite ? l.payload.body.lastIndexOf(l.convite) : l.payload.body.length;
    if (mais.texto) l.payload = { ...l.payload, body: `${l.payload.body.slice(0, onde)} ${mais.texto}${l.payload.body.slice(onde)}` };
    l.chaves = [...(l.chaves ?? []), ...mais.chaves];
    // o acesso acabando: o toque abre os planos, como na notificação de quem não está nos 4 (o boleto de hoje, se o texto
    // manda tocar para copiar, continua na frente)
    if (opts.acesso && mais.chaves.includes(opts.acesso.chave) && !l.payload.url?.startsWith("/boleto/")) l.payload = { ...l.payload, url: "/assinar" };
  }
  if (opts.simular) return { ...base, enviado: `${l.payload.title} — ${l.payload.body}`, motivo: "simulação (nada enviado)" };
  // sem aparelho com notificação não há o que mandar: sai antes de gravar
  if (!doc.push?.length) return { ...base, motivo: "nenhum aparelho com notificação ligada" };
  // marca antes de mandar: duas rodadas ao mesmo tempo não mandam o mesmo lembrete duas vezes
  const daVez = await mutate((d) => {
    if (d.sent.includes(chave)) return false;
    d.sent = comEnviado(d.sent, chave, ...(atrasado ? [`lembrete:${hoje}:${janelaDaHora(hora)}`] : []));
    return true;
  });
  if (!daVez) return { ...base, motivo: "já mandado nesta janela" };
  const aparelhos = await pushAll(l.payload);
  await mutate((d) => {
    // sem nenhum aparelho, a janela fica livre de novo (como antes); com aparelho, registra o tipo
    d.sent = aparelhos > 0 ? comEnviado(d.sent, `lembtipo:${hoje}:${l.tipo}:${janela}`, ...(l.tipo === "conta" && l.payload.ref ? [`lembconta:${hoje}:${l.payload.ref}`] : []), ...(l.chaves ?? []).filter((k) => !d.sent.includes(k))) : d.sent.filter((k) => k !== chave);
  });
  return { ...base, enviado: l.payload.title, aparelhos, motivo: aparelhos ? "enviado" : "nenhum aparelho com notificação ligada" };
}

/** Tudo o que sairia por fora dos 4: os avisos do dia, o limite de categoria, o acesso acabando e, na sexta, a semana. */
async function recadosDeAgora(hoje: string, tipo: Lembrete["tipo"], acesso?: { chave: string; titulo: string; corpo: string } | null) {
  const [{ recadosDoDia }, { limitesParaAvisar }, { linhaDaSemana }] = await Promise.all([import("./notify"), import("./limites"), import("./resumoZap")]);
  const doc = await readDoc();
  const semana = await linhaDaSemana(hoje, tipo === "fechamento");
  return [
    ...(acesso && !doc.sent.includes(acesso.chave) ? [recado(acesso.chave, numaFrase(`${acesso.titulo}.`, acesso.corpo))] : []),
    ...(await recadosDoDia(hoje)),
    ...limitesParaAvisar(doc, hoje.slice(0, 7), hoje).map((a) => recado(a.key, a.texto)),
    ...(semana ? [recado(semana.chave, semana.texto)] : []),
  ];
}

/**
 * O aviso do começo de quem chega: nos dias 1, 2, 4 e 7 depois da conta criada (às 10h ou às 18h), o passo que falta,
 * na notificação do próprio app (sem custo). Um por dia, no máximo; depois do 7º dia, para. Ocupa a janela: o lembrete
 * comum da mesma janela não vai junto. Nos 4 por dia, ele toma a vez do meio-dia ou das 18h. Devolve o título mandado
 * (ou o motivo de não mandar).
 */
export async function rodarCobrancaDoComeco(eu: Chegada, opts: { hoje?: string; hora?: number; simular?: boolean } = {}): Promise<{ enviado: string | null; motivo: string }> {
  const hoje = opts.hoje ?? todayISO();
  const janela = janelaDaHora(opts.hora ?? hourIn());
  const doc = await readDoc();
  const marcada = DIAS_DE_COBRAR[diaDaChegada(eu.criadoEm, hoje)];
  const naVezDosQuatro = quatroPorDia(doc) && marcada != null && janela != null && janela >= marcada && temVez(doc, hoje, janela);
  const c = cobrancaDoDia(doc, eu, hoje, quatroPorDia(doc) ? (naVezDosQuatro ? marcada : null) : janela);
  if (!c) return { enviado: null, motivo: "hoje não é dia de aviso do começo (ou já está tudo feito)" };
  const chave = `comeco:${c.dia}`;
  if (doc.sent.includes(chave)) return { enviado: null, motivo: "o aviso de hoje já foi" };
  if (opts.simular) return { enviado: `${c.aviso.title} — ${c.aviso.body}`, motivo: "simulação (nada enviado)" };
  if (!doc.push?.length) return { enviado: null, motivo: "nenhum aparelho com notificação ligada" };
  // marca antes de mandar: duas rodadas ao mesmo tempo não mandam duas vezes
  const daVez = await mutate((d) => {
    if (d.sent.includes(chave)) return false;
    d.sent = comEnviado(d.sent, chave, `lembrete:${hoje}:${janela}`);
    return true;
  });
  if (!daVez) return { enviado: null, motivo: "o aviso de hoje já foi" };
  const aparelhos = await pushAll({ ...c.aviso, tag: "comeco" });
  // não chegou em nenhum aparelho: solta a marca, para a próxima rodada do dia tentar de novo
  if (!aparelhos)
    await mutate((d) => {
      d.sent = d.sent.filter((k) => k !== chave && k !== `lembrete:${hoje}:${janela}`);
    });
  return { enviado: aparelhos ? c.aviso.title : null, motivo: aparelhos ? `enviado (passo: ${c.chave})` : "nenhum aparelho recebeu" };
}

/** Para a tela de Ajustes: como está o dia. */
export function resumoDoDia(doc: Doc, hoje: string = todayISO(), hora: number = hourIn()) {
  const n = doc.atividade.dias[hoje] ?? 0;
  const janelas = janelasDoDia(doc.lembretes.modo, n, doc.atividade.nadaEm === hoje, janelaDaAbertura(doc.lembretes));
  const proximas = janelas.filter((h) => h + 2 > hora && !doc.sent.includes(`lembrete:${hoje}:${h}`));
  return { atualizacoes: n, proximas, sem: diasSemAtualizar(doc.atividade.dias, hoje), nadaHoje: doc.atividade.nadaEm === hoje };
}

