// Calendário assinado: o iPhone, o Mac e o Google Agenda leem por um link pessoal as contas a pagar,
// as faturas, as contas de toda semana e os ganhos que vão cair. Só leitura: nada volta do calendário para o app.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { addDays, addMonths, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import type { Compromisso } from "./compromissos";
import { regraDoCalendario } from "./repeticao";
import { datasNoMes, quedasDaSemana, type Computed, type Dataset, type MonthView } from "./finance";
import { mesCalculado } from "./perguntas";
import { money } from "./money";
import { ADMIN, listarUsuarios, readDocDe, type Doc } from "./store";

/** O link pessoal: "cal_<pessoa>_<segredo>". Trocar o link invalida o antigo. */
export function novoTokenCalendario(uid: string): string {
  return `cal_${uid}_${randomBytes(24).toString("base64url")}`;
}

const igual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** De quem é este link de calendário (ou null). */
export async function donoDoCalendario(token: string): Promise<string | null> {
  const m = /^cal_([A-Za-z0-9]+)_[A-Za-z0-9_-]{20,}$/.exec(token.trim());
  if (!m) return null;
  const uid = m[1];
  const validos = [ADMIN, ...(await listarUsuarios()).filter((u) => u.ativo).map((u) => u.id)];
  if (!validos.includes(uid)) return null;
  const d: Doc = await readDocDe(uid);
  return d.calendario?.token && igual(d.calendario.token, token.trim()) ? uid : null;
}

export interface EventoCalendario {
  uid: string;
  data: string; // AAAA-MM-DD (dia inteiro)
  titulo: string;
  descricao: string;
  /** aviso às 9h do próprio dia */
  aviso: boolean;
  /** HH:MM em Recife (sem hora, o dia inteiro) */
  hora?: string | null;
  /** avisos próprios (ex.: "-P1D" na véspera); no lugar do aviso das 9h */
  alarmes?: string[];
  /** o que repete: a regra no formato do calendário */
  regra?: string;
}

/** Os eventos do mês de agora e dos dois seguintes (e os compromissos e lembretes da agenda). */
export function eventosDoCalendario(c: Computed, hoje: string, compromissos: Compromisso[] = [], ds?: Dataset | null): EventoCalendario[] {
  const atual = monthKeyOf(hoje);
  const meses = [atual, addMonths(atual, 1), addMonths(atual, 2)];
  // o mês que ainda não foi montado (no fim de dezembro, janeiro ainda não existe) é calculado como vai ficar, como
  // nos avisos: antes, o aluguel do dia 1 só aparecia no calendário depois da virada
  const views = meses
    .map((k) => c.months.find((v) => v.key === k) ?? (ds ? mesCalculado(c, ds, k, hoje) : null))
    .filter((v): v is MonthView => v != null);
  const out: EventoCalendario[] = [];
  for (const m of views) {
    const { y, m: mo } = parseISO(m.key);
    const dataDo = (dia: number) => isoDate(y, mo, Math.min(Math.max(1, dia), daysInMonth(y, mo)));
    for (const r of m.recorrentes) {
      const pago = r.pago ? " ✓" : "";
      if (r.recurring.semana != null) {
        const abertas = new Set(r.pago ? [] : quedasDaSemana(r, m.key).map((x) => x.data));
        for (const data of datasNoMes(r.recurring.semana, m.key, r.recurring.inicio))
          out.push({ uid: `rec-${r.recurring.id}-${data}`, data, titulo: `${r.recurring.conta} · ${money(r.recurring.valor)}${abertas.has(data) ? "" : " ✓"}`, descricao: "Conta de toda semana · Meu Banqueiro", aviso: abertas.has(data) });
      } else if (r.vence || r.recurring.dia != null) {
        out.push({ uid: `rec-${r.recurring.id}-${m.key}`, data: r.vence ?? dataDo(r.recurring.dia!), titulo: `${r.recurring.conta} · ${money(r.noCartao ?? r.valor)}${pago}`, descricao: `${r.parcela !== "—" ? `Parcela ${r.parcela} · ` : ""}Conta fixa · Meu Banqueiro`, aviso: !r.pago });
      }
    }
    for (const b of m.avulsas) {
      if ((b.dia == null && !b.vence) || b.pago) continue;
      if (b.fatura) {
        const f = b.cartaoId && b.cartaoId !== "principal" ? m.faturasExtras.find((x) => x.cartaoId === b.cartaoId) : m.fatura;
        out.push({ uid: `fatura-${m.key}${b.cartaoId && b.cartaoId !== "principal" ? `-${b.cartaoId}` : ""}`, data: b.vence ?? f?.vence ?? dataDo(b.dia!), titulo: `${b.conta} · ${money(b.valor - (b.pagoParcial ?? 0))}`, descricao: `${f?.itens.length ?? 0} compras${b.pagoParcial ? ` · ${money(b.pagoParcial)} já pago` : ""} · Meu Banqueiro`, aviso: true });
      }
      else out.push({ uid: `bill-${b.id}`, data: b.vence ?? dataDo(b.dia!), titulo: `${b.conta} · ${money(b.valor)}`, descricao: "Conta a pagar · Meu Banqueiro", aviso: true });
    }
    for (const i of m.incomes) {
      if (i.auto || i.falta < 0.005 || i.dia == null) continue;
      out.push({ uid: i.id < 0 ? `ganho-${m.key}${i.id}` : `ganho-${i.id}`, data: dataDo(i.dia), titulo: `Cai: ${i.descricao} · ${money(i.falta)}`, descricao: "Ganho a receber · Meu Banqueiro", aviso: false });
    }
  }
  // compromissos: aviso na véspera e uma hora antes; lembretes: na hora
  for (const x of compromissos) {
    if (!x.repete && (x.feito || x.data < addDays(hoje, -7))) continue;
    const umaHora = `-PT${x.antes ?? 60}M`;
    const alarmes = x.tipo === "lembrete" ? [x.hora ? "PT0M" : "PT8H"] : x.repete ? [x.hora ? umaHora : "PT8H"] : x.hora ? ["-P1D", umaHora] : ["-PT6H", "PT8H"];
    out.push({ uid: `agenda-${x.id}`, data: x.data, hora: x.hora ?? null, titulo: x.tipo === "lembrete" ? `Lembrete: ${x.titulo}` : x.titulo, descricao: `${x.tipo === "lembrete" ? "Lembrete" : "Compromisso"} · Meu Banqueiro`, aviso: true, alarmes, ...(x.repete ? { regra: regraDoCalendario(x.repete) } : {}) });
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}

/** Texto de uma propriedade do iCalendar: sem quebras e com , ; \ escapados. */
const txt = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Linhas de no máximo 75 bytes (as seguintes começam com espaço), como o formato pede. */
function dobrar(linha: string): string {
  const out: string[] = [];
  let atual = "";
  for (const ch of linha) {
    if (Buffer.byteLength(atual + ch) > (out.length ? 74 : 75)) {
      out.push(atual);
      atual = "";
    }
    atual += ch;
  }
  out.push(atual);
  return out.join("\r\n ");
}

const dataIcs = (iso: string) => iso.replace(/-/g, "");

/** O arquivo .ics que o calendário assina. */
export function gerarIcs(eventos: EventoCalendario[], nome: string, agora: Date = new Date()): string {
  const carimbo = agora.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const linhas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meu Banqueiro//Contas//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${txt(nome)}`,
    "X-WR-TIMEZONE:America/Recife",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const e of eventos) {
    linhas.push("BEGIN:VEVENT", `UID:${e.uid}@meubanqueiro`, `DTSTAMP:${carimbo}`);
    if (e.hora) {
      // Recife não tem horário de verão: UTC−3 o ano todo
      const ini = new Date(`${e.data}T${e.hora}:00-03:00`);
      const fim = new Date(ini.getTime() + 60 * 60_000);
      const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      linhas.push(`DTSTART:${utc(ini)}`, `DTEND:${utc(fim)}`);
    } else {
      const fim = new Date(`${e.data}T12:00:00Z`);
      fim.setUTCDate(fim.getUTCDate() + 1);
      linhas.push(`DTSTART;VALUE=DATE:${dataIcs(e.data)}`, `DTEND;VALUE=DATE:${dataIcs(fim.toISOString().slice(0, 10))}`);
    }
    if (e.regra) linhas.push(`RRULE:${e.regra}`);
    linhas.push(`SUMMARY:${txt(e.titulo)}`, `DESCRIPTION:${txt(e.descricao)}`, e.hora ? "TRANSP:OPAQUE" : "TRANSP:TRANSPARENT");
    if (e.aviso) for (const t of e.alarmes ?? ["PT9H"]) linhas.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${txt(e.titulo)}`, `TRIGGER:${t}`, "END:VALARM");
    linhas.push("END:VEVENT");
  }
  linhas.push("END:VCALENDAR");
  return linhas.map(dobrar).join("\r\n") + "\r\n";
}
