// Alertas diários (rodam pelo cron da Vercel às 8h de Recife).
import { livreDoMes } from "./diaADia";
import { addDays, addMonths, daysInMonth, isoDate, monthKeyOf, parseISO, weekday } from "./dates";
import { money } from "./money";
import { pushAll, type PushPayload } from "./push";
import { getComputed } from "./repo";
import { waConfig } from "./config";
import { ADMIN, mutate, readDoc, trimTail, usuarioAtual } from "./store";
import { contaNova } from "./lembretes";
import { perfilDe } from "./perfil";
import { nomeCurto } from "./beneficio";
import { enviarProativo } from "./whatsapp";
import { registrarErro } from "./erros";
import { usaWhatsapp } from "./usuarios";
import { abertos, emAberto } from "./emprestimos";

async function alreadySent(key: string): Promise<boolean> {
  return (await readDoc()).sent.includes(key);
}

async function markSent(key: string): Promise<void> {
  await mutate((d) => {
    if (!d.sent.includes(key)) d.sent = trimTail([...d.sent, key], 500);
  });
}

interface Pending {
  key: string;
  payload: PushPayload;
  /** Texto para o WhatsApp, quando o da notificação fala de botões. */
  zap?: string;
}

export async function buildDailyAlerts(today: string): Promise<Pending[]> {
  // Garante o mês que vem também, para as parcelas aparecerem cedo
  const { c, ds, doc: docInicio } = await getComputed(today);
  const m = c.overview.atual;
  if (!m) return [];
  // Conta nova (sem contas fixas nem ganho fixo): números zerados não ajudam; quem cobra o começo são os lembretes de 2 em 2 horas
  if (contaNova(docInicio)) return [];
  const uid = await usuarioAtual();
  const admin = uid === ADMIN;
  const ondeAnotar = (await usaWhatsapp(uid)) ? "no WhatsApp ou aqui no app" : "na conversa do app";
  // quem é CLT recebe salário: os avisos falam de salário, não de meta de ganho nem comissão
  const clt = perfilDe(ds.settings, admin) === "clt";
  const { y, m: mo, d } = parseISO(today);
  const last = daysInMonth(y, mo);
  const out: Pending[] = [];
  const url = `/mes/${m.key}`;

  // Contas com dia de vencimento (cada uma sabe qual conta os botões "Paguei" e "Amanhã" mexem)
  const abertas = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ id: `r${r.recurring.id}`, ref: `rec:${r.recurring.id}:${m.key}`, nome: r.recurring.conta, valor: r.valor, dia: r.recurring.dia })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({ id: `b${b.id}`, ref: b.fatura ? `fatura:${m.key}${b.cartaoId && b.cartaoId !== "principal" ? `:${b.cartaoId}` : ""}` : `bill:${b.id}`, nome: b.conta, valor: b.valor, dia: b.dia })),
  ];
  const vencData = (dia: number) => isoDate(y, mo, Math.min(dia, last));
  const doc = await readDoc();
  const adiada = (ref: string) => doc.sent.some((k) => k.startsWith(`adiado:${ref}:`) && k.slice(-10) > today);
  const hoje = abertas.filter((a) => a.dia != null && vencData(a.dia) === today && !adiada(a.ref));
  const amanha = abertas.filter((a) => a.dia != null && vencData(a.dia) === addDays(today, 1));
  const em3 = abertas.filter((a) => a.dia != null && vencData(a.dia) === addDays(today, 3));
  const vencidas = abertas.filter((a) => a.dia != null && vencData(a.dia) < today && !adiada(a.ref));
  const lembrarDeNovo = abertas.filter((a) => doc.sent.includes(`adiado:${a.ref}:${today}`));
  const botoes = [{ acao: "paguei", titulo: "Paguei" }, { acao: "amanha", titulo: "Amanhã" }];

  if (hoje.length > 3)
    out.push({ key: `vence-hoje:${today}`, payload: { title: "Vence hoje", body: hoje.map((a) => `${a.nome} ${money(a.valor)}`).join(" · "), url: "/agenda", tag: "contas" } });
  else
    for (const a of hoje)
      out.push({ key: `vence-hoje:${today}:${a.id}`, payload: { title: `${a.nome} vence hoje`, body: `${money(a.valor)}. Já pagou? Toque em "Paguei".`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref }, zap: money(a.valor) });
  for (const a of lembrarDeNovo)
    out.push({ key: `lembrar-de-novo:${today}:${a.id}`, payload: { title: `Lembrete: ${a.nome}`, body: `${money(a.valor)}. Você pediu para eu lembrar hoje.`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref }, zap: money(a.valor) });
  if (amanha.length)
    out.push({
      key: `vence-amanha:${today}`,
      payload: amanha.length === 1
        ? { title: `${amanha[0].nome} vence amanhã`, body: `${money(amanha[0].valor)}. Se já pagou, toque em "Paguei".`, url: "/agenda", tag: "contas", acoes: botoes, ref: amanha[0].ref }
        : { title: "Vence amanhã", body: amanha.map((a) => `${a.nome} ${money(a.valor)}`).join(" · "), url: "/agenda", tag: "contas" },
      zap: amanha.length === 1 ? money(amanha[0].valor) : undefined,
    });
  if (em3.length)
    out.push({
      key: `vence-em-3:${today}`,
      payload: { title: em3.length === 1 ? `${em3[0].nome} vence em 3 dias` : "Daqui a 3 dias", body: em3.map((a) => `${a.nome} ${money(a.valor)}`).join(" · "), url: "/agenda", tag: "contas-3" },
    });
  for (const a of vencidas)
    out.push({ key: `vencida:${m.key}:${a.id}`, payload: { title: "Conta vencida", body: `${a.nome} (${money(a.valor)}) ainda não foi paga.`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref } });

  // Quem me deve: no dia combinado (e uma vez quando passa uma semana sem voltar)
  for (const e of abertos(doc)) {
    if (!e.vence) continue;
    if (e.vence === today)
      out.push({ key: `emprestimo:${e.id}:${today}`, payload: { title: `${e.pessoa} ficou de devolver hoje`, body: `${money(emAberto(e))}. Voltou? Mande "${e.pessoa} me devolveu" ${ondeAnotar}.`, url, tag: `emprestimo-${e.id}` } });
    else if (addDays(e.vence, 7) === today)
      out.push({ key: `emprestimo-atrasado:${e.id}`, payload: { title: `${e.pessoa} ainda te deve`, body: `${money(emAberto(e))}, combinado para ${e.vence.slice(8, 10)}/${e.vence.slice(5, 7)}.`, url, tag: `emprestimo-${e.id}` } });
  }

  // Contas sem dia: lembrete 3 dias antes do fim do mês
  const semDia = abertas.filter((a) => a.dia == null);
  if (semDia.length && d === Math.max(1, last - 2))
    out.push({
      key: `fim-mes-contas:${m.key}`,
      payload: { title: "Faltam 3 dias para o mês acabar", body: `${semDia.length} ${semDia.length === 1 ? "conta" : "contas"} em aberto: ${money(semDia.reduce((s, a) => s + a.valor, 0))}`, url, tag: "contas" },
    });

  // Dia 1: como foi o mês que fechou
  const ant = c.months.find((v) => v.key === addMonths(m.key, -1));
  if (d === 1 && ant && (ant.ganhos > 0.004 || ant.contas > 0.004)) {
    const gastos = ant.avulsas.filter((b) => !b.fatura).reduce((s2, b) => s2 + b.valor, 0) + ant.comprasCartao.reduce((s2, b) => s2 + b.valor, 0);
    const top = [...ant.porCategoria].sort((p, q) => q.total - p.total)[0];
    out.push({
      key: `mes-fechou:${ant.key}`,
      payload: {
        title: `Como foi ${ant.label.split(" ")[0].toLowerCase()}`,
        body: `Ganhou ${money(ant.ganhos)}, gastou ${money(gastos)} fora as fixas${ant.guardado ? ` e guardou ${money(ant.guardado)}` : ""}.${top ? ` Onde mais foi: ${top.categoria} (${money(top.total)}).` : ""}`,
        url: `/mes/${ant.key}`,
        tag: "resumo-mes",
      },
    });
  }

  // Dia do fixo e dia das comissões: lembrar de marcar o que caiu na conta
  const pendentes = (tipo: string) => m.incomes.filter((i) => i.tipo === tipo && i.falta > 0.004);
  const somaFalta = (l: { falta: number }[]) => money(l.reduce((a, i) => a + i.falta, 0));
  // cada ganho fixo no seu dia (o VR pode cair num dia e o salário em outro)
  const fixos = pendentes("Fixo").filter((i) => (i.dia ?? ds.settings.diaFixo ?? 1) === d);
  if (fixos.length) {
    const nomes = fixos.map((i) => nomeCurto(i.descricao));
    const quais = nomes.map((n) => `o ${n}`).join(" e ");
    out.push(
      clt
        ? { key: `dia-fixo:${m.key}:${d}`, payload: { title: `Hoje ${nomes.length > 1 ? "caem" : "cai"} ${quais}`, body: `${somaFalta(fixos)}. Caiu? Mande ${nomes.map((n) => `"recebi o ${n}"`).join(" e ")} ${ondeAnotar} ou toque para marcar.`, url, tag: "ganhos" } }
        : { key: `dia-fixo:${m.key}:${d}`, payload: { title: "Hoje cai o fixo", body: `${somaFalta(fixos)}. Caiu? Mande "recebi o fixo" ou toque para marcar.`, url, tag: "ganhos" }, zap: `${somaFalta(fixos)}. Quando cair, mande "recebi o fixo".` },
    );
  }
  const comissoes = pendentes("Comissão");
  if (!clt && d === (ds.settings.diaComissao ?? 15) && comissoes.length)
    out.push({
      key: `dia-comissao:${m.key}`,
      payload: { title: "Hoje caem as comissões", body: `${somaFalta(comissoes)} em ${comissoes.length} ${comissoes.length === 1 ? "comissão" : "comissões"}. Toque para marcar o que caiu.`, url, tag: "ganhos" },
      zap: `${somaFalta(comissoes)} em ${comissoes.length} ${comissoes.length === 1 ? "comissão" : "comissões"}. Mande "recebi" e o nome do cliente quando cair.`,
    });

  // Dia 1: o mês novo
  if (d === 1 && m.contas > 0.004)
    out.push({
      key: `mes-novo:${m.key}`,
      payload: {
        title: `${m.label} começou`,
        body: clt
          ? `Contas do mês: ${money(m.contas)}. Entradas previstas: ${money(m.ganhos)}.`
          : `Contas do mês: ${money(m.contas)}. Preciso ganhar ${money(m.precisoGanhar)} (${m.diasUteis} dias úteis).`,
        url,
        tag: "mes",
      },
    });

  // Saldo do mês anterior passou para este mês (dia 16)
  if (d === 16 && m.saldoRepassado > 0)
    out.push({
      key: `saldo-anterior:${m.key}`,
      payload: { title: "Saldo do mês anterior", body: `${money(m.saldoRepassado)} que ficou a receber passou para ${m.label.toLowerCase()}.`, url, tag: "ganhos" },
    });

  // Último dia: lembrar de anotar quanto guardou
  if (d === last && !(m.guardado && m.guardado > 0) && m.guardadoPrevisto > 0.004)
    out.push({
      key: `guardar:${m.key}`,
      payload: { title: "Quanto você guardou este mês?", body: `${m.comeco ? "No primeiro mês, conta o que você guardou de fato" : `A meta de 30% é ${money(m.guardadoPrevisto)}`}. Mande "guardei 1000" ${ondeAnotar}.`, url, tag: "guardar" },
    });

  // Mês no vermelho: mesmo recebendo tudo, as contas + o que vai guardar passam dos ganhos
  const folgaPrevista = livreDoMes(m).livre;
  if (folgaPrevista < 0)
    out.push({
      key: `vermelho:${m.key}:${Math.floor(d / 7)}`,
      payload: {
        title: "Mês no vermelho",
        body: clt
          ? `Contas e a meta de guardar passam do que entra em ${money(-folgaPrevista)}. Veja o que dá para cortar.`
          : `Contas e a meta de guardar passam dos ganhos em ${money(-folgaPrevista)}. Preciso ganhar ${money(m.precisoGanhar)}.`,
        url,
        tag: "limite",
      },
    });
  else if (m.gasteComoQuiser < 0 && m.aReceber <= 0.004)
    out.push({
      key: `negativo:${m.key}:${Math.floor(d / 7)}`,
      payload: { title: "Passou do limite", body: `Já recebeu tudo e o "gaste como quiser" está em ${money(m.gasteComoQuiser)}.`, url, tag: "limite" },
    });

  // Segunda-feira: resumo da semana passada
  if (weekday(today) === 1) {
    const ini = addDays(today, -7);
    const meses = new Set([monthKeyOf(ini), m.key, addMonths(m.key, -1)]);
    const semana = c.months
      .filter((v) => meses.has(v.key))
      .flatMap((v) => [...v.avulsas, ...v.comprasCartao].filter((b) => b.dia != null && isoDate(...ymd(v.key), b.dia as number) >= ini && isoDate(...ymd(v.key), b.dia as number) < today));
    if (semana.length) {
      const porCat = new Map<string, number>();
      for (const b of semana) porCat.set(b.cat, (porCat.get(b.cat) ?? 0) + b.valor);
      const top = [...porCat.entries()].sort((p, q) => q[1] - p[1])[0];
      out.push({
        key: `semana:${today}`,
        payload: {
          title: "Sua semana",
          body: `${semana.length} lançamentos, ${money(semana.reduce((s, b) => s + b.valor, 0))}.${top ? ` Mais em ${top[0]} (${money(top[1])}).` : ""} Livre no mês agora: ${money(livreDoMes(m).livre)}.`,
          url: "/resumo",
          tag: "semana",
        },
      });
    }
  }
  return out;
}

function ymd(key: string): [number, number] {
  const p = parseISO(key);
  return [p.y, p.m];
}

export async function runDaily(today: string): Promise<{ enviados: string[]; aparelhos: number; whatsapp: boolean }> {
  const pend = await buildDailyAlerts(today);
  const enviados: string[] = [];
  const novos: Pending[] = [];
  let aparelhos = 0;
  for (const p of pend.slice(0, 8)) {
    if (await alreadySent(p.key)) continue;
    novos.push(p);
    const n = await pushAll(p.payload);
    // só marca como enviado se chegou em algum aparelho
    if (n > 0) {
      await markSent(p.key);
      enviados.push(p.payload.title);
      aparelhos = Math.max(aparelhos, n);
    }
  }
  // Bom dia pelo WhatsApp com o mesmo conteúdo (se ligado em Ajustes)
  let whatsapp = false;
  const doc = await readDoc();
  const chave = `bomdia:${today}`;
  if ((await usuarioAtual()) === ADMIN && doc.lembretes.whatsapp && novos.length && !doc.sent.includes(chave)) {
    const texto = ["Bom dia! Seu banqueiro aqui.", ...novos.map((p) => `• ${p.payload.title}: ${p.zap ?? p.payload.body}`), 'Para marcar uma conta como paga, mande "paguei" e o nome dela.'].join("\n");
    whatsapp = await enviarProativo(waConfig(doc), doc.whatsapp, texto).catch((e) => {
      void registrarErro("whatsapp: bom dia", e);
      return false;
    });
    if (whatsapp) await markSent(chave);
  }
  return { enviados, aparelhos, whatsapp };
}

/** Para conferir sem enviar nada. */
export async function previewDaily(today: string) {
  return (await buildDailyAlerts(today)).map((p) => ({ key: p.key, ...p.payload }));
}
