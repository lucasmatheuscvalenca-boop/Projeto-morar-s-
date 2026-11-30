// Lembretes que cobram: a cada 2 horas (das 6h à meia-noite; quietos da meia-noite às 6h) enquanto você não atualiza o dia.
// Cada atualização (lançar, pagar, receber, guardar, "nada hoje") diminui os lembretes;
// no dia seguinte tudo recomeça. Função pura (planejar) + execução (rodarLembretes).
import { addDays, addMonths, daysInMonth, hourIn, isoDate, parseISO, todayISO } from "./dates";
import type { Computed } from "./finance";
import { money } from "./money";
import { perfilDe } from "./perfil";
import { pushAll, type PushPayload } from "./push";
import { getComputed } from "./repo";
import { ADMIN, mutate, readDoc, trimTail, usuarioAtual, type Doc, type ModoLembrete } from "./store";

export const JANELAS = [6, 8, 10, 12, 14, 16, 18, 20, 22];
const POUCAS = [12, 18, 22];

/** Em quais janelas do dia cobrar, conforme o modo e quantas vezes você já atualizou hoje. */
export function janelasDoDia(modo: ModoLembrete, atualizacoes: number, nadaHoje: boolean): number[] {
  if (modo === "off" || nadaHoje) return [];
  const base = modo === "3x" ? POUCAS : JANELAS;
  if (atualizacoes <= 0) return base;
  if (atualizacoes === 1) return base.filter((h) => POUCAS.includes(h));
  if (atualizacoes === 2) return [22];
  return [];
}

/** Janela em que a hora cai (6 cobre 6h e 7h, 8 cobre 8h e 9h… 22 cobre 22h e 23h). Da meia-noite às 6h, nenhuma. */
export function janelaDaHora(hora: number): number | null {
  for (const h of JANELAS) if (hora >= h && hora < h + 2) return h;
  return null;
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
  tipo: "comecar" | "guardar" | "conta" | "receber" | "dia" | "mais";
  payload: PushPayload;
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
}

/** Conta ainda sem nada cadastrado (sem contas fixas e sem ganho fixo). */
export const contaNova = (d: Pick<Doc, "recurring" | "incomes">) => d.recurring.length === 0 && !d.incomes.some((i) => i.tipo === "Fixo" && !i.auto);

export function escolherLembrete(c: Computed, doc: Pick<Doc, "atividade" | "sent">, hoje: string, janela: number, opcoes: OpcoesLembrete = {}): Lembrete {
  const m = c.overview.atual;
  const ondeAnotar = opcoes.canal === "whatsapp" ? "no WhatsApp ou aqui no app" : "na conversa do app";

  // 0) Conta nova: de 2 em 2 horas até cadastrar as contas
  if (opcoes.novo) {
    const titulos: Record<number, string> = {
      6: "Bom dia! Vamos começar?",
      8: "Falta só um passo para começar",
      10: "Leva 1 minuto: cadastre suas contas",
      12: "Seu banqueiro está esperando",
      14: "Ainda dá tempo hoje",
      16: "1 minuto e está pronto",
      18: "Vamos deixar tudo pronto?",
      20: "Antes de descansar: 1 minuto",
      22: "Última chamada de hoje",
    };
    return {
      tipo: "comecar",
      payload: {
        title: titulos[janela] ?? "Vamos começar?",
        body: "Cole na conversa suas contas fixas e o salário, uma por linha. Eu cadastro tudo e passo a te avisar das contas.",
        url: "/?comecar=1",
        tag: "lembrete",
      },
    };
  }
  const n = doc.atividade.dias[hoje] ?? 0;
  const usados = (tipo: string) => doc.sent.filter((k) => k.startsWith(`lembtipo:${hoje}:${tipo}`)).length;
  const { y, m: mo, d } = parseISO(hoje);
  const ultimoDia = daysInMonth(y, mo);
  const gaste = m ? ` Gaste como quiser: ${money(m.gasteComoQuiser)}.` : "";

  // 1) Guardar: últimos 5 dias do mês sem o guardado, ou começo do mês com o anterior sem anotar
  if (m && usados("guardar") < 3) {
    if (ultimoDia - d <= 4 && !(m.guardado && m.guardado > 0) && m.guardadoPrevisto > 0) {
      const falta = ultimoDia - d;
      return {
        tipo: "guardar",
        payload: {
          title: falta === 0 ? "Último dia: quanto você guardou?" : falta === 1 ? "Falta 1 dia: quanto você guardou?" : `Faltam ${falta} dias: quanto você guardou?`,
          body: `A meta de ${MES(m.label)} é ${money(m.guardadoPrevisto)}. Mande "guardei 1000" ${ondeAnotar} ou toque para anotar.`,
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
          body: `Ainda não está anotado. A meta era ${money(ant.guardadoPrevisto)}. Toque para anotar.`,
          url: `/mes/${ant.key}`,
          tag: "lembrete",
        },
      };
    }
  }

  // 2) Contas vencendo hoje ou amanhã, ou vencidas
  if (m && usados("conta") < 2) {
    const venc = (dia: number) => isoDate(y, mo, Math.min(dia, ultimoDia));
    const abertas = [
      ...m.recorrentes.filter((r) => !r.pago && r.recurring.dia != null).map((r) => ({ nome: r.recurring.conta, valor: r.valor, dia: r.recurring.dia as number, ref: `rec:${r.recurring.id}:${m.key}` })),
      ...m.avulsas.filter((b) => !b.pago && b.dia != null).map((b) => ({ nome: b.conta, valor: b.valor, dia: b.dia as number, ref: b.fatura ? `fatura:${m.key}` : `bill:${b.id}` })),
    ];
    const urgente = abertas
      .map((a) => ({ ...a, data: venc(a.dia) }))
      .filter((a) => a.data <= addDays(hoje, 1))
      .sort((a, b) => a.data.localeCompare(b.data))[0];
    if (urgente) {
      const quando = urgente.data < hoje ? "está vencida" : urgente.data === hoje ? "vence hoje" : "vence amanhã";
      return {
        tipo: "conta",
        payload: {
          title: `${urgente.nome} ${quando}`,
          body: `${money(urgente.valor)}. Já pagou? Toque em "Paguei" aqui ou mande "paguei ${urgente.nome.toLowerCase()}".`,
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
  const sem = diasSemAtualizar(doc.atividade.dias, hoje);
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
export async function rodarLembretes(opts: { hoje?: string; hora?: number; simular?: boolean } = {}): Promise<ResultadoLembrete> {
  const hoje = opts.hoje ?? todayISO();
  const hora = opts.hora ?? hourIn();
  const doc = await readDoc();
  const n = doc.atividade.dias[hoje] ?? 0;
  const janelasHoje = janelasDoDia(doc.lembretes.modo, n, doc.atividade.nadaEm === hoje);
  const janela = janelaDaHora(hora);
  const base = { hoje, hora, janela, janelasHoje, atualizacoes: n, enviado: null, aparelhos: 0 };
  if (janela == null) return { ...base, motivo: "horário de silêncio (meia-noite às 6h)" };
  if (!janelasHoje.includes(janela)) return { ...base, motivo: janelasHoje.length ? "esta janela não precisa de lembrete" : "hoje não precisa mais cobrar" };
  const chave = `lembrete:${hoje}:${janela}`;
  if (doc.sent.includes(chave)) return { ...base, motivo: "já mandado nesta janela" };
  if (doc.atividade.ultima && Date.now() - Date.parse(doc.atividade.ultima) < 90 * 60_000 && !opts.simular)
    return { ...base, motivo: "atualizou há menos de 1h30" };

  const { c } = await getComputed(hoje);
  const admin = (await usuarioAtual()) === ADMIN;
  const l = escolherLembrete(c, doc, hoje, janela, { canal: admin ? "whatsapp" : "app", novo: contaNova(doc), clt: perfilDe(doc.settings, admin) === "clt" });
  if (opts.simular) return { ...base, enviado: `${l.payload.title} — ${l.payload.body}`, motivo: "simulação (nada enviado)" };
  const aparelhos = await pushAll(l.payload);
  if (aparelhos > 0)
    await mutate((d) => {
      d.sent = trimTail([...d.sent, chave, `lembtipo:${hoje}:${l.tipo}:${janela}`], 500);
    });
  return { ...base, enviado: l.payload.title, aparelhos, motivo: aparelhos ? "enviado" : "nenhum aparelho com notificação ligada" };
}

/** Para a tela de Ajustes: como está o dia. */
export function resumoDoDia(doc: Doc, hoje: string = todayISO(), hora: number = hourIn()) {
  const n = doc.atividade.dias[hoje] ?? 0;
  const janelas = janelasDoDia(doc.lembretes.modo, n, doc.atividade.nadaEm === hoje);
  const proximas = janelas.filter((h) => h + 2 > hora && !doc.sent.includes(`lembrete:${hoje}:${h}`));
  return { atualizacoes: n, proximas, sem: diasSemAtualizar(doc.atividade.dias, hoje), nadaHoje: doc.atividade.nadaEm === hoje };
}

