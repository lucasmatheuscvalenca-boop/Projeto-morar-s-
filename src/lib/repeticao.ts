// Lembretes e compromissos que se repetem: "me lembra de levar o lixo toda segunda às 8h", "todo dia 10", "de segunda a
// sexta", "a cada 15 dias". O item guarda a regra e o primeiro dia; os dias saem da conta na hora (nada é copiado).
import { addDays, daysInMonth, parseISO } from "./dates";

export type Repeticao =
  /** todo dia (n = 1) ou a cada n dias, contando do primeiro */
  | { a: "dia"; n: number }
  /** 0 = domingo … 6 = sábado */
  | { a: "semana"; dias: number[] }
  /** o dia 31 cai no último dia dos meses menores */
  | { a: "mes"; dia: number }
  | { a: "ano"; mes: number; dia: number };

const NOMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const SEMANA: Record<string, number> = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const distancia = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** Cai neste dia? (nunca antes do primeiro) */
export function ocorre(r: Repeticao, inicio: string, data: string): boolean {
  if (data < inicio) return false;
  if (r.a === "dia") return distancia(inicio, data) % Math.max(1, r.n) === 0;
  if (r.a === "semana") return r.dias.includes(diaSemana(data));
  const { y, m, d } = parseISO(data);
  if (r.a === "mes") return d === Math.min(r.dia, daysInMonth(y, m));
  return m === r.mes && d === Math.min(r.dia, daysInMonth(y, m));
}

/** Os dias em que cai, de "de" até "ate" (no máximo `max`). */
export function ocorrencias(r: Repeticao, inicio: string, de: string, ate: string, max = 500): string[] {
  const out: string[] = [];
  for (let x = de < inicio ? inicio : de; x <= ate && out.length < max; x = addDays(x, 1)) if (ocorre(r, inicio, x)) out.push(x);
  return out;
}

/** O primeiro dia em que cai, a partir de "desde" (a regra "a cada n dias" conta do próprio "desde"). */
export function primeiroDia(r: Repeticao, desde: string): string {
  return r.a === "dia" ? desde : (ocorrencias(r, desde, desde, addDays(desde, 800), 1)[0] ?? desde);
}

const lista = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** "todo dia", "toda segunda e quarta", "de segunda a sexta", "todo dia 10", "a cada 15 dias", "todo ano, 5/3". */
export function repeticaoTexto(r: Repeticao): string {
  if (r.a === "dia") return r.n <= 1 ? "todo dia" : `a cada ${r.n} dias`;
  if (r.a === "mes") return r.dia === 31 ? "todo último dia do mês" : `todo dia ${r.dia}`;
  if (r.a === "ano") return `todo ano, ${r.dia}/${r.mes}`;
  const dias = [...new Set(r.dias)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (dias.length === 7) return "todo dia";
  if (dias.join() === "1,2,3,4,5") return "de segunda a sexta";
  return `${dias[0] === 0 || dias[0] === 6 ? "todo" : "toda"} ${lista(dias.map((d) => NOMES[d]))}`;
}

/** A regra no formato do calendário (Apple, Google). */
export function regraDoCalendario(r: Repeticao): string {
  const mensal = (dia: number) => (dia <= 28 ? `BYMONTHDAY=${dia}` : `BYMONTHDAY=${Array.from({ length: dia - 27 }, (_, i) => 28 + i).join(",")};BYSETPOS=-1`);
  if (r.a === "dia") return `FREQ=DAILY;INTERVAL=${Math.max(1, r.n)}`;
  if (r.a === "semana") return `FREQ=WEEKLY;BYDAY=${[...new Set(r.dias)].map((d) => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][d]).join(",")}`;
  if (r.a === "mes") return `FREQ=MONTHLY;${mensal(r.dia)}`;
  return `FREQ=YEARLY;BYMONTH=${r.mes};${mensal(r.dia)}`;
}

/** O que falta para saber quando repetir: o dia da semana, o dia do mês, ou os horários ("de 8 em 8 horas"). */
export type FaltaRepeticao = "semana" | "mes" | "ano" | "horas" | "util";

export interface RepeticaoLida {
  /** pronta, ou null quando depende da data que a pessoa disser (ou do que falta) */
  regra: Repeticao | null;
  /** "toda semana", "todo mês", "todo ano": vira regra com a data dita no resto da frase */
  pede: FaltaRepeticao | null;
  /** "toda noite": entre 18h e 23h; "toda tarde": à tarde */
  periodo: "manha" | "tarde" | "noite" | null;
  usados: [number, number][];
}

const DIA_SEM = "(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)s?(?:[- ]feiras?)?";
const NUM: Record<string, number> = { dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, dez: 10, quinze: 15 };
const quantos = (s: string) => (/^\d/.test(s) ? Number(s) : (NUM[s] ?? 0));

/** Acha a repetição num texto sem acento e em minúsculas ("toda segunda", "de segunda a sexta", "todo dia 10"). */
export function lerRepeticao(t: string): RepeticaoLida | null {
  let m: RegExpMatchArray | null;
  const usou = (x: RegExpMatchArray): [number, number][] => [[x.index!, x.index! + x[0].length]];
  const pronto = (x: RegExpMatchArray, regra: Repeticao | null, pede: FaltaRepeticao | null = null, periodo: RepeticaoLida["periodo"] = null): RepeticaoLida => ({ regra, pede, periodo, usados: usou(x) });

  if ((m = t.match(/\b(?:de (\d{1,2}|\w+) em (?:\d{1,2}|\w+)|a cada (\d{1,2}|\w+)) (horas?|dias?|semanas?|mes(?:es)?)\b/))) {
    const n = quantos(m[1] ?? m[2]);
    if (/^hora/.test(m[3])) return pronto(m, null, "horas");
    if (n >= 1 && /^dia/.test(m[3])) return pronto(m, { a: "dia", n });
    if (n >= 1 && /^sem/.test(m[3])) return pronto(m, { a: "dia", n: 7 * n });
    if (n === 1) return pronto(m, null, "mes");
    return null; // "a cada 3 meses": ainda não
  }
  if ((m = t.match(/\bdia sim,? (?:e )?(?:outro|dia) nao\b/))) return pronto(m, { a: "dia", n: 2 });
  if ((m = t.match(/\bquinzenal(?:mente)?\b/))) return pronto(m, { a: "dia", n: 15 });
  // "todo quinto dia útil": não é de segunda a sexta (antes lembrava todo dia da semana)
  if ((m = t.match(/\b(?:n?o |todo )*(?:\d{1,2}(?:o|º|°)?|primeiro|segundo|terceiro|quarto|quinto|sexto|setimo|oitavo|nono|decimo|ultimo) dia util\b(?: (?:do|de cada|de todo) mes)?/))) return pronto(m, null, "util");
  if ((m = t.match(/\b(?:n?o |todo )*ultimo dia (?:do|de cada|de todo) mes\b/)) && /\b(todo|cada)\b/.test(m[0])) return pronto(m, { a: "mes", dia: 31 });
  if ((m = t.match(/\b(?:toda semana )?(?:de )?segunda(?:[- ]feira)? (?:a|ate|as) sexta(?:[- ]feira)?\b|\b(?:todos? (?:os )?|nos |em |todo )?dias? (?:de semana|util|uteis)\b/))) return pronto(m, { a: "semana", dias: [1, 2, 3, 4, 5] });
  if ((m = t.match(/\btodos? (?:os )?(?:fim|fins|final|finais) de semana\b/))) return pronto(m, { a: "semana", dias: [6] });
  // "todo dia 10", "todo mês no dia 10", "dia 10 de cada mês" (antes do "todo dia")
  m = t.match(/\b(?:todo dia|tod[oa]s? (?:os )?(?:mes|meses),? ?(?:n?o )?dia|mensalmente,? (?:n?o )?dia) (\d{1,2})(?! ?(?:h\b|:|\/|horas))(?: (?:de (?:todo|cada)|do) mes)?\b/)
    ?? t.match(/\b(?:no )?dia (\d{1,2}) de (?:todo|cada) mes\b/) ?? t.match(/\bdia (\d{1,2}),? todo mes\b/);
  if (m) {
    const dia = Number(m[1]);
    return dia >= 1 && dia <= 31 ? pronto(m, { a: "mes", dia }) : null;
  }
  const varios = `${DIA_SEM}(?:\\s*(?:,\\s*(?:e\\s+)?|e\\s+)(?:(?:n?[oa]s?|tod[oa]s?(?: [oa]s)?)\\s+)?${DIA_SEM})*`;
  m = t.match(new RegExp(`\\btod[oa]s?\\s+(?:[oa]s\\s+)?${varios}\\b`))
    ?? t.match(new RegExp(`\\b(?:as|aos|nas|nos)\\s+(?=(?:domingos|segundas|tercas|quartas|quintas|sextas|sabados)\\b)${varios}\\b`));
  if (m) {
    const dias = [...m[0].matchAll(/domingo|segunda|terca|quarta|quinta|sexta|sabado/g)].map((x) => SEMANA[x[0]]);
    return pronto(m, { a: "semana", dias: [...new Set(dias)] });
  }
  if ((m = t.match(/\btod[oa]s? (?:[oa]s )?(manha|tarde|noite)s?\b/))) return pronto(m, { a: "dia", n: 1 }, null, m[1] as "manha" | "tarde" | "noite");
  if ((m = t.match(/\btodos? (?:os )?dias?\b(?: d[ao] semana)?(?:,? de (manha)\b|,? [aà] (tarde|noite)\b)?|\bdiariamente\b|\bcada dia\b/))) return pronto(m, { a: "dia", n: 1 }, null, ((m[1] ?? m[2]) as "manha" | "tarde" | "noite") ?? null);
  if ((m = t.match(/\btodas? (?:as )?semanas?\b|\bsemanalmente\b/))) return pronto(m, null, "semana");
  if ((m = t.match(/\btodos? (?:os )?mes(?:es)?\b|\bmensalmente\b/))) return pronto(m, null, "mes");
  if ((m = t.match(/\btodos? (?:os )?anos?\b|\banualmente\b/))) return pronto(m, null, "ano");
  return null;
}

/** Com a data dita na mesma frase, "toda semana", "todo mês" e "todo ano" viram regra. */
export function completarRepeticao(l: RepeticaoLida, data: string | null): Repeticao | null {
  if (l.regra) return l.regra;
  if (!data || !l.pede || l.pede === "horas" || l.pede === "util") return null;
  const { m, d } = parseISO(data);
  return l.pede === "semana" ? { a: "semana", dias: [diaSemana(data)] } : l.pede === "mes" ? { a: "mes", dia: d } : { a: "ano", mes: m, dia: d };
}
