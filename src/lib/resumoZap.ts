// Os 3 resumos do dia no WhatsApp: às 8h30, ao meio-dia e às 22h30. Só com a janela de 24 horas aberta: aí a
// mensagem é grátis. Fora da janela não manda nada (a Meta cobraria). Na sexta, cada resumo traz a semana
// (de segunda até ali).
// Os outros avisos (contas, lembretes, agenda, limites) ficam só nas notificações do celular.
import { hojeTexto } from "./commands";
import { contasAbertasDoMes } from "./contasAbertas";
import { addDays, hourIn, monthKeyOf, TIMEZONE, todayISO, weekday } from "./dates";
import { hojeDoMes, livreDoMes } from "./diaADia";
import { diaDoGasto } from "./diaDoGasto";
import type { Computed, MonthView } from "./finance";
import { contaNova } from "./lembretes";
import { money } from "./money";
import { getComputed } from "./repo";
import { mutate, readDoc, trimTail } from "./store";
import { avisoNoZap, janelaAberta } from "./zapAvisos";

/** "semana" só vai quando alguém pede (o botão em Ajustes ou o agendamento com a senha). */
export type TipoResumo = "manha" | "meio" | "noite" | "semana";
export const TIPOS_RESUMO: TipoResumo[] = ["manha", "meio", "noite", "semana"];

const minutoIn = (agora: Date = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** A hora de cada resumo (Recife). */
export const HORAS_RESUMO: { tipo: TipoResumo; h: number; m: number }[] = [
  { tipo: "manha", h: 8, m: 30 },
  { tipo: "meio", h: 12, m: 0 },
  { tipo: "noite", h: 22, m: 30 },
];

/** Qual resumo cabe agora: da hora dele até 1h30 depois (se uma rodada falhar, a seguinte pega). */
export function resumoDaHora(hora: number, minuto: number): TipoResumo | null {
  const agora = hora * 60 + minuto;
  return HORAS_RESUMO.find((x) => agora >= x.h * 60 + x.m && agora < x.h * 60 + x.m + 90)?.tipo ?? null;
}

/** Os gastos do dia a dia (avulsos pagos e compras no cartão) entre duas datas, inclusive. */
function gastosEntre(c: Computed, ini: string, fim: string) {
  const meses = new Set([monthKeyOf(ini), monthKeyOf(fim)]);
  return c.months
    .filter((v) => meses.has(v.key))
    .flatMap((v) => [...v.avulsas.filter((b) => !b.fatura && b.pago && b.origem !== "planilha"), ...v.comprasCartao])
    .filter((b) => {
      const dia = diaDoGasto(b);
      return dia >= ini && dia <= fim;
    });
}

const segundaDe = (dia: string) => addDays(dia, -((weekday(dia) + 6) % 7));

/** A semana de segunda até o dia, comparada com o mesmo pedaço da semana passada. */
function semanaTexto(c: Computed, dia: string, comTitulo = true): string {
  const seg = segundaDe(dia);
  const semana = gastosEntre(c, seg, dia);
  const linhas = comTitulo ? [`*Semana* · ${dm(seg)} a ${dm(dia)}`] : [];
  if (!semana.length) return [...linhas, "Nada lançado nesta semana ainda."].join("\n");
  const total = semana.reduce((s, b) => s + b.valor, 0);
  const antes = gastosEntre(c, addDays(seg, -7), addDays(dia, -7)).reduce((s, b) => s + b.valor, 0);
  const porCat = new Map<string, number>();
  for (const b of semana) porCat.set(b.cat, (porCat.get(b.cat) ?? 0) + b.valor);
  const top = [...porCat.entries()].sort((p, q) => q[1] - p[1]).slice(0, 3);
  linhas.push(`${semana.length} ${semana.length === 1 ? "lançamento" : "lançamentos"}: *${money(total)}*`);
  if (top.length) linhas.push(`Mais em: ${top.map(([cat, v]) => `${cat} ${money(v)}`).join(" · ")}`);
  if (antes > 0.004) {
    const dif = total - antes;
    linhas.push(
      Math.abs(dif) < 0.005
        ? `Igual à semana passada no mesmo período (${money(antes)}).`
        : `Semana passada, no mesmo período: ${money(antes)} (${dif > 0 ? `${money(dif)} a mais` : `${money(-dif)} a menos`} agora).`,
    );
  }
  return linhas.join("\n");
}

/** De manhã: quanto dá para hoje. */
function manhaTexto(m: MonthView, dia: string): string {
  const h = hojeDoMes(m, dia);
  if (h.itens.length) return hojeTexto(m, dia);
  const { livre } = livreDoMes(m);
  if (h.limite <= 0.004) return `Hoje o ideal é não gastar: o mês está sem folga (livre ${money(livre)}).`;
  return `Para hoje dá *${money(h.limite)}*.\nLivre no mês: ${money(livre)} · ${money(h.porDia)} por dia até o fim`;
}

/** À noite: como foi o dia. */
function noiteTexto(m: MonthView, dia: string, semGastos: boolean): string {
  const h = hojeDoMes(m, dia);
  const { livre } = livreDoMes(m);
  const faltou = "Faltou algo? Mande agora (ex.: *gastei 30 no mercado*).";
  if (!h.itens.length)
    return semGastos ? `Dia sem gastos ✅\n\nLivre no mês: ${money(livre)}` : `Nada anotado hoje.\n${faltou} Se não gastou nada, mande *nada hoje*.\n\nLivre no mês: ${money(livre)}`;
  const semFolga = h.limite <= 0.004;
  const sobra = h.limite - h.gasto;
  const conta = semFolga ? "o mês está sem folga" : sobra >= -0.004 ? `sobraram ${money(sobra)}` : `passou ${money(-sobra)} do valor do dia`;
  const linhas = h.itens.map((b) => `${b.conta}: ${money(b.valor)}${b.previsto ? " (previsto)" : b.noCartao ? " (cartão)" : ""}`);
  const cartao = h.noCartaoDepois > 0.004 ? `\n${money(h.noCartaoDepois)} no cartão vão para a fatura do mês que vem.` : "";
  return `${linhas.join("\n")}\nSaiu *${money(h.gasto)}*${semFolga ? "" : ` de ${money(h.limite)}`}: ${conta}.${cartao}\n\nLivre no mês: ${money(livre)}\n${faltou}`;
}

/** As contas que vencem hoje e amanhã. */
function contasTexto(c: Computed, hoje: string): string {
  const m = c.months.find((v) => v.key === monthKeyOf(hoje));
  if (!m) return "";
  const abertas = contasAbertasDoMes(m);
  const vence = (data: string) => abertas.filter((a) => a.data === data).map((a) => `${a.nome} ${money(a.valor)}`);
  return [
    vence(hoje).length ? `*Vence hoje*: ${vence(hoje).join(" · ")}` : "",
    vence(addDays(hoje, 1)).length ? `*Amanhã*: ${vence(addDays(hoje, 1)).join(" · ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** O texto do resumo do dia. Se o dia é sexta, vem a semana junto. */
export function textoResumo(c: Computed, dia: string, tipo: TipoResumo, o: { semGastos?: boolean } = {}): string | null {
  const m = c.months.find((v) => v.key === monthKeyOf(dia));
  if (!m) return null;
  if (tipo === "semana") {
    const h = hojeDoMes(m, dia);
    const { livre } = livreDoMes(m);
    const contas = contasTexto(c, dia);
    return [
      `📅 *Resumo da semana* · ${dm(segundaDe(dia))} a ${dm(dia)}`,
      semanaTexto(c, dia, false),
      `Livre no mês: ${money(livre)}${livre > 0.004 ? ` · ${money(h.porDia)} por dia até o fim` : ""}`,
      ...(contas ? [contas] : []),
    ].join("\n\n");
  }
  const partes = [tipo === "manha" ? "☀️ *Bom dia!* Resumo para hoje" : tipo === "meio" ? "📊 *Resumo do dia até agora*" : "🌙 *Resumo da noite*"];
  if (weekday(dia) === 5) partes.push(semanaTexto(c, dia));
  partes.push(tipo === "manha" ? manhaTexto(m, dia) : tipo === "meio" ? hojeTexto(m, dia) : noiteTexto(m, dia, Boolean(o.semGastos)));
  const contas = contasTexto(c, dia);
  if (contas) partes.push(contas);
  return partes.join("\n\n");
}

/** O texto que iria agora para quem está usando (a prévia em Ajustes; não manda nada). */
export async function previaResumo(tipo: TipoResumo, hoje: string = todayISO()): Promise<string | null> {
  const doc = await readDoc();
  const { c } = await getComputed(hoje);
  return textoResumo(c, hoje, tipo, { semGastos: doc.atividade.nadaEm === hoje });
}

export interface ResultadoResumo {
  tipo: TipoResumo | null;
  enviado: boolean;
  motivo: string;
  texto?: string;
}

/**
 * Roda junto com os lembretes, para cada pessoa. Manda no máximo um de cada resumo por dia.
 * `forcar` manda aquele resumo agora, fora do horário (pedido pelo agendamento com a senha).
 */
export async function rodarResumoZap(opts: { hoje?: string; hora?: number; minuto?: number; simular?: boolean; forcar?: TipoResumo } = {}): Promise<ResultadoResumo> {
  const hoje = opts.hoje ?? todayISO();
  // com a hora dada (teste ou rodada simulada) e sem minuto, conta a partir da meia hora
  const tipo = opts.forcar ?? resumoDaHora(opts.hora ?? hourIn(), opts.minuto ?? (opts.hora != null ? 30 : minutoIn()));
  if (!tipo) return { tipo: null, enviado: false, motivo: "não é hora do resumo" };
  const doc = await readDoc();
  const dia = hoje;
  const chave = `resumozap:${dia}:${tipo}`;
  if (doc.sent.includes(chave)) return { tipo, enviado: false, motivo: "já mandado" };
  if (!doc.whatsapp?.waId || !janelaAberta(doc)) return { tipo, enviado: false, motivo: "janela do WhatsApp fechada" };
  if (contaNova(doc)) return { tipo, enviado: false, motivo: "conta nova" };
  const { c } = await getComputed(dia);
  const texto = textoResumo(c, dia, tipo, { semGastos: doc.atividade.nadaEm === dia });
  if (!texto) return { tipo, enviado: false, motivo: "sem o mês" };
  if (opts.simular) return { tipo, enviado: false, motivo: "simulação (nada enviado)", texto };
  const enviado = await avisoNoZap(texto);
  if (enviado)
    await mutate((d) => {
      d.sent = trimTail([...d.sent, chave], 500);
    });
  return { tipo, enviado, motivo: enviado ? "enviado" : "não foi (trava do mês ou WhatsApp fora do ar)" };
}
