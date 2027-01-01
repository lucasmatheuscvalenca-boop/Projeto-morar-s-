// Duas contas com o mesmo nome em dias diferentes ("diarista 150 dia 8 e dia 22"): são duas, e o dia diz qual é qual.
// Antes a segunda entrava por cima da primeira, pelo nome, e um dos pagamentos sumia sem ninguém avisar.
import { daysBetween, daysInMonth, isoDate, parseISO } from "./dates";
import type { Recurring } from "./finance";
import type { Intent } from "./parser";
import { fold } from "./text";

const mesmo = (a: string, b: string) => fold(a).trim() === fold(b).trim();
/** "dia 8 e dia 22", "dia 5, dia 12 e dia 19" */
export const osDias = (dias: (number | null | undefined)[]) => { const l = dias.map((d) => (d ? `dia ${d}` : "sem dia")); return l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0] ?? ""; };

const VALOR = "(?:r\\$ ?)?\\d[\\d.,]*(?: reais)?", E = "(?:\\s*,\\s*(?:e )?|\\s+e\\s+)";
const UM_VALOR = new RegExp(`^(\\D{2,60}?) ?(${VALOR}),?( todo)?(?: no)? dias? (\\d{1,2})((?:${E}(?:(?:no |todo )?dia )?\\d{1,2}){1,4})[.! ]*$`, "i");
const CADA_UM = new RegExp(`^(\\D{2,60}?) ?(${VALOR}),?( todo)?(?: no)? dia (\\d{1,2})((?:${E}(?:(?:mais|outr[oa]) )?(?:de )?${VALOR},? (?:no |todo )?dia \\d{1,2}){1,4})[.! ]*$`, "i");
/** dinheiro que entra em duas datas, lembrete e fatura têm o caminho deles */
const NAO_E_CONTA = /\b(?:receb\w*|salario|ca[ií]\w*|ganh\w*|pagamento|vale|comiss\w*|entr\w*|lembr\w*|avis\w*|marca\w*|fatura|cartao|guard\w*|junt\w*|emprest\w*|dev\w+|entre|fech\w*|venc\w*)\b/;
/** "diarista 150 dia 8 e dia 22", "diarista 150 dia 8 e 170 dia 22": uma conta para cada dia. Se não é isso, a linha como veio. */
export function umaPorDia(linha: string): string[] {
  if (linha.length > 160) return [linha];
  const t = linha.trim(), a = t.match(UM_VALOR), b = a ? null : t.match(CADA_UM), m = a ?? b;
  if (!m || NAO_E_CONTA.test(fold(m[1]))) return [linha];
  const resto = a ? [...m[5].matchAll(/\d{1,2}/g)].map((x) => [m[2], x[0]]) : [...m[5].matchAll(new RegExp(`(${VALOR}),? (?:no |todo )?dia (\\d{1,2})`, "gi"))].map((x) => [x[1], x[2]]);
  const todos = [[m[2], m[4]], ...resto], dias = todos.map((x) => Number(x[1]));
  if (dias.some((d) => d < 1 || d > 31) || new Set(dias).size !== dias.length) return [linha];
  return todos.map(([v, d]) => `${m[1]} ${v}${m[3] ?? ""} dia ${d}`);
}
/** A mensagem com uma linha por conta, ou null quando não tem nenhuma em dois dias. */
export function emLinhas(pedacos: string[]): string | null {
  const l = pedacos.map(umaPorDia);
  return l.some((x) => x.length > 1) ? l.flat().join("\n") : null;
}

/** A conta que esta muda. Com duas do mesmo nome vale a do mesmo dia; `irmas` são os dias que vieram na mesma mensagem. Nenhuma: é nova. "qual": só ela sabe. */
export function contaQueMuda<T extends Pick<Recurring, "conta" | "dia">>(ativas: T[], conta: string, dia: number | null, irmas?: number[], outra?: boolean): T | undefined | "qual" {
  const iguais = ativas.filter((r) => mesmo(r.conta, conta)), certa = dia == null ? undefined : iguais.find((r) => r.dia === dia);
  if (certa) return certa;
  if (outra) return undefined;
  if (irmas) return iguais.find((r) => r.dia == null || !irmas.includes(r.dia));
  return iguais.length > 1 ? "qual" : iguais[0];
}
/** Na mesma mensagem, a diarista do dia 8 e a do dia 22: cada uma sabe da outra. "Mais uma diarista": é nova, e não a que já existe. */
export function comAsIrmas(intents: Intent[], texto: string): Intent[] {
  const f = texto.length > 4000 ? "" : fold(texto);
  return intents.map((i) => {
    if (i.kind !== "contaFixa" || i.dia == null || i.parcelas || i.irmas) return i;
    const dias = [...new Set(intents.flatMap((o) => (o.kind === "contaFixa" && !o.parcelas && o.dia != null && mesmo(o.conta, i.conta) ? [o.dia] : [])))];
    const outra = [...f.matchAll(/\b(?:outr[ao]|mais uma?) /g)].some((m) => f.slice(m.index! + m[0].length).replace(/^conta (?:d[aeo] )?/, "").startsWith(fold(i.conta).trim()));
    return dias.length > 1 ? { ...i, irmas: dias } : outra ? { ...i, outra: true as const } : i;
  });
}

/** "a diarista do dia 22": de qual das iguais ela fala. */
export interface DiaDaConta { nome: string; dias: number[]; /** a mensagem sem o dia, para o leitor do app: "muda a diarista para dia 23" */ texto: string }
const REGEX = /[.*+?^${}()|[\]\\]/g, NUMERO: Record<string, number> = { duas: 2, dois: 2, tres: 3, quatro: 4 };
export function diaDaConta(texto: string, contas: { conta: string; dia?: number | null; fim?: string | null; semana?: number | null }[]): DiaDaConta | null {
  if (texto.length > 200) return null;
  const f = fold(texto);
  if (f.length !== texto.length) return null;
  for (const c of contas) {
    const iguais = contas.filter((r) => !r.fim && r.dia != null && r.semana == null && mesmo(r.conta, c.conta)), n = fold(c.conta).trim().replace(REGEX, "\\$&");
    if (iguais.length < (/^(?:pode )?(?:muda|mude|passa|passe|troca|troque) /.test(f) ? 1 : 2) || iguais[0] !== c || !n) continue;
    const dita = f.match(new RegExp(`\\b${n},? \\(?(?:d[oe]|que (?:vence|cai)(?: no)?) dia (\\d{1,2})\\)?((?:(?:,| e)(?: tambem)?(?: [ao])?(?: d[oe])? dia \\d{1,2})*)(?!\\d|/)`)) ?? f.match(new RegExp(`\\b${n}s? dos dias (\\d{1,2})((?:(?:,| e) \\d{1,2})+)\\b`));
    const todas = dita ? null : f.match(new RegExp(`\\b(?:[ao]s )?(duas|dois|tres|quatro) (${n})s?\\b`));
    const m = dita ?? todas;
    if (!m) continue;
    const dias = dita ? [Number(dita[1]), ...[...dita[2].matchAll(/\d{1,2}/g)].map((x) => Number(x[0]))] : NUMERO[todas![1]] === iguais.length ? iguais.map((r) => r.dia!) : [];
    if (!dias.length || dias.some((d) => !iguais.some((r) => r.dia === d))) continue;
    const i = m.index!, nome = dita ? texto.slice(i, i + c.conta.trim().length) : `a ${texto.slice(i + m[0].indexOf(todas![2]), i + m[0].indexOf(todas![2]) + c.conta.trim().length)}`;
    return { nome: c.conta, dias: [...new Set(dias)].sort((x, y) => x - y), texto: `${texto.slice(0, i)}${nome}${texto.slice(i + m[0].length)}`.trim() };
  }
  return null;
}
/** Põe o dia da conta no pedido de quem leu ("Diarista", ou "Diarista do dia 22"). */
export function comODia(intents: Intent[], dita: DiaDaConta | null): Intent[] {
  if (!dita) return intents;
  const n = fold(dita.nome).trim(), ela = (x: string | null | undefined) => Boolean(x && (fold(x).trim() === n || fold(x).trim().replace(/,? \(?(?:d[oe] )?dias? .*$/, "").replace(/^(?:[ao]s? )?(?:(?:duas|dois|tres|quatro) )?/, "").replace(/s$/, "") === n.replace(/s$/, "")));
  const pagos = intents.filter((i) => i.kind === "pagar" && ela(i.descricao)).length, um = dita.dias.length === 1 ? dita.dias[0] : null;
  let k = 0;
  return intents.flatMap((i): Intent[] => {
    if (i.kind === "pagar" && ela(i.descricao)) return (pagos < dita.dias.length ? (k++ ? [] : dita.dias) : [dita.dias[Math.min(k++, dita.dias.length - 1)]]).map((daDia) => ({ ...i, descricao: dita.nome, daDia }));
    if (um == null) return [i];
    if (i.kind === "valorDaConta" && ela(i.conta)) return [{ ...i, conta: dita.nome, daDia: um }];
    if (i.kind === "contaStatus" && ela(i.conta)) return [{ ...i, conta: `${dita.nome} do dia ${um}` }];
    if (i.kind === "remarcar" && ela(i.titulo)) return [{ ...i, titulo: dita.nome, daDia: um }];
    if ((i.kind === "corrigir" || i.kind === "apagar") && ela(i.descricao)) return [{ ...i, descricao: dita.nome, dia: um }];
    return [i];
  });
}

/** Das contas em aberto com o mesmo nome, a que ela pagou: a do dia ou do valor que disse, a que vence por agora, ou a que vence primeiro. */
export function qualFoiPaga<T>(iguais: T[], de: (x: T) => { dia: number | null; valor: number }, mes: string, it: { data: string; valor: number | null; daDia?: number; diaDito?: boolean }): T | null {
  if (it.daDia != null) return iguais.find((x) => de(x).dia === it.daDia) ?? null;
  if (iguais.length < 2) return iguais[0] ?? null;
  const noValor = it.valor == null ? [] : iguais.filter((x) => Math.abs(de(x).valor - it.valor!) < 0.005);
  if (noValor.length === 1) return noValor[0];
  const { y, m } = parseISO(`${mes}-01`), longe = (x: T) => { const d = de(x).dia; return d == null ? 99 : Math.abs(daysBetween(isoDate(y, m, Math.min(d, daysInMonth(y, m))), it.data)); };
  const ordem = [...iguais].sort((a, b) => (de(a).dia ?? 32) - (de(b).dia ?? 32)), perto = [...ordem].sort((a, b) => longe(a) - longe(b))[0];
  return longe(perto) <= (it.diaDito ? 0 : 3) ? perto : ordem[0];
}
