// Datas sempre como texto "AAAA-MM-DD" e meses como "AAAA-MM".
// Toda a conta é feita em UTC para não sofrer com fuso; o "hoje" usa o fuso do app.

export const TIMEZONE = process.env.APP_TIMEZONE || "America/Recife";

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function todayISO(now: Date = new Date(), timeZone: string = TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** O dia (no fuso do app) de um horário gravado em UTC: "2026-12-21T01:00Z" ainda é 20/12 em São Paulo. Um dia puro volta igual. */
export const diaLocal = (iso: string): string => {
  if (iso.length <= 10) return iso;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso.slice(0, 10) : todayISO(new Date(t));
};

export function hourIn(now: Date = new Date(), timeZone: string = TIMEZONE): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
}

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDate(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseISO(s: string): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d: d || 1 };
}

export function monthKeyOf(dateISO: string): string {
  return dateISO.slice(0, 7);
}

export function isMonthKey(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthFirst(key: string): string {
  return `${key}-01`;
}

export function monthLast(key: string): string {
  const { y, m } = parseISO(key);
  return isoDate(y, m, daysInMonth(y, m));
}

export function addMonths(key: string, n: number): string {
  const { y, m } = parseISO(key);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

/** Diferença em meses (b − a), como na planilha: (ANO(b)−ANO(a))*12 + MÊS(b) − MÊS(a). */
export function monthDiff(a: string, b: string): number {
  const pa = parseISO(a);
  const pb = parseISO(b);
  return (pb.y - pa.y) * 12 + pb.m - pa.m;
}

export function addDays(dateISO: string, n: number): string {
  const { y, m, d } = parseISO(dateISO);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return isoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Quantos dias de `a` até `b` (AAAA-MM-DD). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

export function weekday(dateISO: string): number {
  const { y, m, d } = parseISO(dateISO);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
}

export function monthName(key: string): string {
  return MESES[parseISO(key).m - 1];
}

export function monthLabel(key: string): string {
  const { y, m } = parseISO(key);
  return `${MESES[m - 1]} ${y}`;
}

export function monthShort(key: string): string {
  const { y, m } = parseISO(key);
  return `${MESES_CURTOS[m - 1]}/${String(y).slice(2)}`;
}

export function formatDay(dateISO: string): string {
  const { m, d } = parseISO(dateISO);
  return `${pad(d)}/${pad(m)}`;
}

/** Dia e mês; o ano só aparece quando não é o deste ano ("até 12/12" no dia 12/12 parecia hoje, e era o ano que vem). */
export function diaComAno(dateISO: string, hoje: string): string {
  return dateISO.slice(0, 4) === hoje.slice(0, 4) ? formatDay(dateISO) : formatDate(dateISO);
}

/** "sexta, 2/1": o dia da semana e a data curta. */
export function diaEData(dateISO: string): string {
  const { m, d } = parseISO(dateISO);
  return `${["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][weekday(dateISO)]}, ${d}/${m}`;
}

export function formatDate(dateISO: string): string {
  const { y, m, d } = parseISO(dateISO);
  return `${pad(d)}/${pad(m)}/${y}`;
}

/** Igual ao DIATRABALHOTOTAL (NETWORKDAYS): seg a sex, sem feriados, incluindo as pontas. */
export function networkDays(startISO: string, endISO: string, holidays: Set<string>): number {
  if (startISO > endISO) return 0;
  let count = 0;
  let cur = startISO;
  while (cur <= endISO) {
    const wd = weekday(cur);
    if (wd !== 0 && wd !== 6 && !holidays.has(cur)) count++;
    cur = addDays(cur, 1);
  }
  return count;
}

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoDate(year, month, day);
}

/** Feriados nacionais usados nos dias úteis (mesma lista da planilha: inclui Carnaval, não inclui Corpus Christi). */
export function nationalHolidays(year: number): { date: string; nome: string }[] {
  const p = easter(year);
  return [
    { date: isoDate(year, 1, 1), nome: "Confraternização Universal" },
    { date: addDays(p, -48), nome: "Carnaval (folga)" },
    { date: addDays(p, -47), nome: "Carnaval (folga)" },
    { date: addDays(p, -2), nome: "Sexta-feira Santa" },
    { date: isoDate(year, 4, 21), nome: "Tiradentes" },
    { date: isoDate(year, 5, 1), nome: "Dia do Trabalho" },
    { date: isoDate(year, 9, 7), nome: "Independência" },
    { date: isoDate(year, 10, 12), nome: "Nossa Senhora Aparecida" },
    { date: isoDate(year, 11, 2), nome: "Finados" },
    { date: isoDate(year, 11, 15), nome: "Proclamação da República" },
    { date: isoDate(year, 11, 20), nome: "Consciência Negra" },
    { date: isoDate(year, 12, 25), nome: "Natal" },
  ];
}
