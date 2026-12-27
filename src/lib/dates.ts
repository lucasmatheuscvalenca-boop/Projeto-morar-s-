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

/** Até onde o app abre mês: 10 anos para trás e 10 para a frente. Fora disso, o ano foi digitado ou lido errado. */
export function mesNoAlcance(key: string, hoje: string = todayISO(), anos = 10): boolean {
  return isMonthKey(key) && Math.abs(monthDiff(monthKeyOf(hoje), key)) <= anos * 12;
}
/** O dia (AAAA-MM-DD) ou o mês (AAAA-MM) existe no calendário, de 1900 a 2100: "31/02" e "31/12/9999" não existem. */
export function diaExiste(iso: string): boolean {
  const [y, m, d = 1] = iso.split("-").map(Number);
  return /^\d{4}-\d{2}(-\d{2})?$/.test(iso) && y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** O dia que vem depois destas palavras é de outra coisa, e não o do lançamento: "a luz que venceu dia 31/11", "parcela 30/02". */
const DE_OUTRA_COISA = /\b(?:venc|nasc|anivers|contrat|combin|ate|desde|parcela|nota|boleto)\w*(?: (?:de|do|da|em|no|foi|era|e))*[ :]*$/;
/**
 * O dia escrito com o mês que não existe ("31/02", "30 de fevereiro", "31/12/9999"), do jeito que veio (AAAA-MM-DD). Null: a frase
 * não tem nenhum. "dia 45" sozinho não conta: em "bom dia 45 mercado" é o valor. `f`: a frase sem acento, em minúsculas. `queVem`: o
 * que ainda vem ou se repete, em que o 29/02 sem o ano sempre existe.
 */
export const diaImpossivel = (f: string, hoje: string, queVem = false): string | null => acharDiaImpossivel(f, hoje, queVem)?.dia ?? null;
/** O mesmo, e a frase sem ele (no lugar, espaços): "apto 31/2 amanhã" tem um dia bom, que é o que vale. */
export function acharDiaImpossivel(f: string, hoje: string, queVem = false): { dia: string; sem: string } | null {
  const este = parseISO(hoje).y, nomes = MESES.map((m) => m.toLowerCase().replace("ç", "c"));
  for (const x of f.matchAll(/\b(dia )?(\d{1,2})(?:\/(\d{1,2})(?:\/(\d{2,6}))?|[ºo°]? de ([a-z]+)\b)(?![\d/])/g)) {
    const d = Number(x[2]), m = x[5] ? nomes.indexOf(x[5]) + 1 : Number(x[3]), ano = x[4];
    if ((x[5] && !m) || DE_OUTRA_COISA.test(f.slice(0, x.index))) continue;
    // sem o ano, "3/24" é uma parcela (também em "bom dia 5/18 tv 100"), e "50 de março" pode ser o valor
    if (!ano && (m < 1 || m > 12 || (!x[1] && (d < 1 || d > 31)))) continue;
    const iso = (y: number) => `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
    const y = ano ? Number(ano.length === 2 ? `20${ano}` : ano) : este;
    if (!diaExiste(iso(!ano && queVem ? 2028 : y))) return { dia: iso(y), sem: f.slice(0, x.index) + " ".repeat(x[0].length) + f.slice(x.index + x[0].length) };
  }
  return null;
}
/** A data de um arquivo do banco. "0026" é o ano escrito com dois números, e o 30/02 dos juros é o último dia do mês. Null: não
 *  serve, porque não existe ou está a mais de `anos` para trás ou de um para a frente. */
export function dataDoBanco(dateISO: string, hoje: string, anos = 30): string | null {
  const t = dateISO.replace(/^00(?=\d\d-)/, "20"), [y, m, d] = t.split("-").map(Number), k = t.slice(0, 7);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && mesNoAlcance(k, hoje, k > hoje ? 1 : anos) && d >= 1 && d <= 31 ? isoDate(y, m, Math.min(d, daysInMonth(y, m))) : null;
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
