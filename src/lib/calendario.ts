// Calendário assinado: o iPhone, o Mac e o Google Agenda leem por um link pessoal as contas a pagar,
// as faturas, as contas de toda semana e os ganhos que vão cair. Só leitura: nada volta do calendário para o app.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { addMonths, daysInMonth, isoDate, monthKeyOf, parseISO } from "./dates";
import { datasNoMes, type Computed } from "./finance";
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
}

/** Os eventos do mês de agora e dos dois seguintes. */
export function eventosDoCalendario(c: Computed, hoje: string): EventoCalendario[] {
  const atual = monthKeyOf(hoje);
  const meses = [atual, addMonths(atual, 1), addMonths(atual, 2)];
  const out: EventoCalendario[] = [];
  for (const m of c.months.filter((v) => meses.includes(v.key))) {
    const { y, m: mo } = parseISO(m.key);
    const dataDo = (dia: number) => isoDate(y, mo, Math.min(Math.max(1, dia), daysInMonth(y, mo)));
    for (const r of m.recorrentes) {
      const pago = r.pago ? " ✓" : "";
      if (r.recurring.semana != null) {
        for (const data of datasNoMes(r.recurring.semana, m.key, r.recurring.inicio))
          out.push({ uid: `rec-${r.recurring.id}-${data}`, data, titulo: `${r.recurring.conta} · ${money(r.recurring.valor)}${pago}`, descricao: "Conta de toda semana · Meu Banqueiro", aviso: !r.pago });
      } else if (r.recurring.dia != null) {
        out.push({ uid: `rec-${r.recurring.id}-${m.key}`, data: dataDo(r.recurring.dia), titulo: `${r.recurring.conta} · ${money(r.valor)}${pago}`, descricao: `${r.parcela !== "—" ? `Parcela ${r.parcela} · ` : ""}Conta fixa · Meu Banqueiro`, aviso: !r.pago });
      }
    }
    for (const b of m.avulsas) {
      if (b.dia == null || b.pago) continue;
      if (b.fatura) {
        const f = b.cartaoId && b.cartaoId !== "principal" ? m.faturasExtras.find((x) => x.cartaoId === b.cartaoId) : m.fatura;
        out.push({ uid: `fatura-${m.key}${b.cartaoId && b.cartaoId !== "principal" ? `-${b.cartaoId}` : ""}`, data: f?.vence ?? dataDo(b.dia), titulo: `${b.conta} · ${money(b.valor)}`, descricao: `${f?.itens.length ?? 0} compras · Meu Banqueiro`, aviso: true });
      }
      else out.push({ uid: `bill-${b.id}`, data: dataDo(b.dia), titulo: `${b.conta} · ${money(b.valor)}`, descricao: "Conta a pagar · Meu Banqueiro", aviso: true });
    }
    for (const i of m.incomes) {
      if (i.auto || i.falta < 0.005 || i.dia == null) continue;
      out.push({ uid: `ganho-${i.id}`, data: dataDo(i.dia), titulo: `Cai: ${i.descricao} · ${money(i.falta)}`, descricao: "Ganho a receber · Meu Banqueiro", aviso: false });
    }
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
    const fim = new Date(`${e.data}T12:00:00Z`);
    fim.setUTCDate(fim.getUTCDate() + 1);
    linhas.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}@meubanqueiro`,
      `DTSTAMP:${carimbo}`,
      `DTSTART;VALUE=DATE:${dataIcs(e.data)}`,
      `DTEND;VALUE=DATE:${dataIcs(fim.toISOString().slice(0, 10))}`,
      `SUMMARY:${txt(e.titulo)}`,
      `DESCRIPTION:${txt(e.descricao)}`,
      "TRANSP:TRANSPARENT",
    );
    if (e.aviso) linhas.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${txt(e.titulo)}`, "TRIGGER:PT9H", "END:VALARM");
    linhas.push("END:VEVENT");
  }
  linhas.push("END:VCALENDAR");
  return linhas.map(dobrar).join("\r\n") + "\r\n";
}
