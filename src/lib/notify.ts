// Alertas diários (rodam pelo cron da Vercel às 8h de Recife).
import { q } from "./db";
import { addDays, addMonths, daysInMonth, isoDate, monthKeyOf, parseISO, weekday } from "./dates";
import { money } from "./money";
import { pushAll, type PushPayload } from "./push";
import { getComputed } from "./repo";

async function alreadySent(key: string): Promise<boolean> {
  const r = await q("select 1 from notifications_sent where key = $1", [key]);
  return r.length > 0;
}

async function markSent(key: string): Promise<void> {
  await q("insert into notifications_sent(key) values ($1) on conflict do nothing", [key]);
}

interface Pending {
  key: string;
  payload: PushPayload;
}

export async function buildDailyAlerts(today: string): Promise<Pending[]> {
  // Garante o mês que vem também, para as parcelas aparecerem cedo
  const { c } = await getComputed(today);
  const m = c.overview.atual;
  if (!m) return [];
  const { y, m: mo, d } = parseISO(today);
  const last = daysInMonth(y, mo);
  const out: Pending[] = [];
  const url = `/mes/${m.key}`;

  // Contas com dia de vencimento
  const abertas = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ id: `r${r.recurring.id}`, nome: r.recurring.conta, valor: r.valor, dia: r.recurring.dia })),
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({ id: `b${b.id}`, nome: b.conta, valor: b.valor, dia: b.dia })),
  ];
  const vencData = (dia: number) => isoDate(y, mo, Math.min(dia, last));
  const hoje = abertas.filter((a) => a.dia != null && vencData(a.dia) === today);
  const amanha = abertas.filter((a) => a.dia != null && vencData(a.dia) === addDays(today, 1));
  const vencidas = abertas.filter((a) => a.dia != null && vencData(a.dia) < today);

  if (hoje.length)
    out.push({
      key: `vence-hoje:${today}`,
      payload: { title: "📌 Vence hoje", body: hoje.map((a) => `${a.nome} ${money(a.valor)}`).join(" · "), url, tag: "contas" },
    });
  if (amanha.length)
    out.push({
      key: `vence-amanha:${today}`,
      payload: { title: "⏰ Vence amanhã", body: amanha.map((a) => `${a.nome} ${money(a.valor)}`).join(" · "), url, tag: "contas" },
    });
  for (const a of vencidas)
    out.push({ key: `vencida:${m.key}:${a.id}`, payload: { title: "⚠️ Conta vencida", body: `${a.nome} (${money(a.valor)}) ainda não foi paga.`, url, tag: `vencida-${a.id}` } });

  // Contas sem dia: lembrete 3 dias antes do fim do mês
  const semDia = abertas.filter((a) => a.dia == null);
  if (semDia.length && d === Math.max(1, last - 2))
    out.push({
      key: `fim-mes-contas:${m.key}`,
      payload: { title: "📌 Faltam 3 dias para o mês acabar", body: `${semDia.length} ${semDia.length === 1 ? "conta" : "contas"} em aberto: ${money(semDia.reduce((s, a) => s + a.valor, 0))}`, url, tag: "contas" },
    });

  // Dia 1: o mês novo
  if (d === 1)
    out.push({
      key: `mes-novo:${m.key}`,
      payload: { title: `🗓️ ${m.label} começou`, body: `Contas do mês: ${money(m.contas)}. Preciso ganhar ${money(m.precisoGanhar)} (${m.diasUteis} dias úteis).`, url, tag: "mes" },
    });

  // Saldo do mês anterior passou para este mês (dia 16)
  if (d === 16 && m.saldoRepassado > 0)
    out.push({
      key: `saldo-anterior:${m.key}`,
      payload: { title: "💰 Saldo do mês anterior", body: `${money(m.saldoRepassado)} que ficou a receber passou para ${m.label.toLowerCase()}.`, url, tag: "ganhos" },
    });

  // Último dia: lembrar de anotar quanto guardou
  if (d === last && !(m.guardado && m.guardado > 0))
    out.push({
      key: `guardar:${m.key}`,
      payload: { title: "🐷 Quanto você guardou este mês?", body: `A meta de 30% é ${money(m.guardadoPrevisto)}. Mande "guardei 1000" no WhatsApp.`, url, tag: "guardar" },
    });

  // Mês no vermelho: mesmo recebendo tudo, as contas + o que vai guardar passam dos ganhos
  const folgaPrevista = m.restantePrevisto - Math.max(m.guardado ?? 0, m.guardadoPrevisto);
  if (folgaPrevista < 0)
    out.push({
      key: `vermelho:${m.key}:${Math.floor(d / 7)}`,
      payload: { title: "🚨 Mês no vermelho", body: `Contas e a meta de guardar passam dos ganhos em ${money(-folgaPrevista)}. Preciso ganhar ${money(m.precisoGanhar)}.`, url, tag: "limite" },
    });
  else if (m.gasteComoQuiser < 0 && m.aReceber <= 0.004)
    out.push({
      key: `negativo:${m.key}:${Math.floor(d / 7)}`,
      payload: { title: "🚨 Passou do limite", body: `Já recebeu tudo e o "gaste como quiser" está em ${money(m.gasteComoQuiser)}.`, url, tag: "limite" },
    });

  // Segunda-feira: resumo da semana passada
  if (weekday(today) === 1) {
    const ini = addDays(today, -7);
    const meses = new Set([monthKeyOf(ini), m.key, addMonths(m.key, -1)]);
    const semana = c.months
      .filter((v) => meses.has(v.key))
      .flatMap((v) => [...v.avulsas, ...v.comprasCartao].filter((b) => b.dia != null && isoDate(...ymd(v.key), b.dia as number) >= ini && isoDate(...ymd(v.key), b.dia as number) < today));
    if (semana.length)
      out.push({
        key: `semana:${today}`,
        payload: { title: "🧾 Sua semana", body: `${semana.length} lançamentos, ${money(semana.reduce((s, b) => s + b.valor, 0))}. Gaste como quiser agora: ${money(m.gasteComoQuiser)}.`, url: "/", tag: "semana" },
      });
  }
  return out;
}

function ymd(key: string): [number, number] {
  const p = parseISO(key);
  return [p.y, p.m];
}

export async function runDaily(today: string): Promise<{ enviados: string[]; aparelhos: number }> {
  const pend = await buildDailyAlerts(today);
  const enviados: string[] = [];
  let aparelhos = 0;
  for (const p of pend.slice(0, 6)) {
    if (await alreadySent(p.key)) continue;
    const n = await pushAll(p.payload);
    // só marca como enviado se chegou em algum aparelho
    if (n > 0) {
      await markSent(p.key);
      enviados.push(p.payload.title);
      aparelhos = Math.max(aparelhos, n);
    }
  }
  return { enviados, aparelhos };
}

/** Para conferir sem enviar nada. */
export async function previewDaily(today: string) {
  return (await buildDailyAlerts(today)).map((p) => ({ key: p.key, ...p.payload }));
}
