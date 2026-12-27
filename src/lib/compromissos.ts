// Compromissos e lembretes: "marca consulta no dentista dia 15 às 14h", "me lembra de ligar pro João amanhã às 10h".
// Ficam na Agenda e no calendário assinado; o compromisso avisa 2 dias antes e na véspera (18h), de manhã no dia
// (6h se for de manhã, 9h se for de tarde ou de noite) e 1 hora antes (ou o tempo que a pessoa pedir); o lembrete avisa
// na hora pedida (ou às 8h do dia, sem hora). Quem acorda o app no minuto certo é a fila (naHora.ts); a rodada de hora em
// hora fica de reserva.
import type { ContaNaAgenda } from "./agendaDoMes";
import { addDays, hourIn, parseISO, TIMEZONE, todayISO } from "./dates";
import { money } from "./money";
import { ocorrencias, repeticaoTexto, type Repeticao } from "./repeticao";
import { bestMatch } from "./text";

export interface Compromisso {
  id: number;
  titulo: string;
  /** AAAA-MM-DD */
  data: string;
  /** HH:MM (vazio = o dia todo) */
  hora?: string | null;
  tipo: "compromisso" | "lembrete";
  feito?: boolean;
  /** repete ("toda segunda", "todo dia 10"): "data" é o primeiro dia; os outros saem da regra */
  repete?: Repeticao | null;
  /** quantos minutos antes a pessoa quer o aviso ("me lembra 30 minutos antes"); sem isso, 1 hora */
  antes?: number;
  /** nos que repetem: os dias já marcados como feitos */
  feitos?: string[];
  criadoEm: string;
}

type ComCompromissos = { compromissos?: Compromisso[]; seqCompromisso?: number };

export const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diaDaSemana = (iso: string) => DIAS_CURTOS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
export const horaBonita = (h: string) => (h.endsWith(":00") ? `${Number(h.slice(0, 2))}h` : `${Number(h.slice(0, 2))}h${h.slice(3)}`);

/** "hoje", "amanhã", "sex, 15/12" e a hora. */
export function quandoTexto(c: Pick<Compromisso, "data" | "hora">, hoje: string): string {
  const dia = c.data === hoje ? "hoje" : c.data === addDays(hoje, 1) ? "amanhã" : `${diaDaSemana(c.data)}, ${ddmm(c.data)}`;
  return `${dia}${c.hora ? ` às ${horaBonita(c.hora)}` : ""}`;
}

/** "toda segunda às 8h" (nos que repetem) ou o dia e a hora. */
export function quandoOuRepete(c: Pick<Compromisso, "data" | "hora" | "repete">, hoje: string): string {
  return c.repete ? `${repeticaoTexto(c.repete)}${c.hora ? ` às ${horaBonita(c.hora)}` : ""}` : quandoTexto(c, hoje);
}

/** O que repete vira um item por dia em que cai (de "de" até "ate"); o resto fica como está. */
export function emCadaDia(c: Compromisso, de: string, ate: string, max = 500): Compromisso[] {
  if (!c.repete) return [c];
  return ocorrencias(c.repete, c.data, de, ate, max).map((data) => ({ ...c, data, feito: c.feitos?.includes(data) ?? false }));
}

export function adicionarCompromisso(d: ComCompromissos, c: Omit<Compromisso, "id" | "criadoEm">): Compromisso {
  // um contador que só cresce: com o "maior + 1", apagar o último e criar outro dava o mesmo número, e as chaves
  // de aviso (lemb:N, comp:N:dia...) já estavam marcadas como mandadas: o lembrete novo nunca tocava (19/12)
  const id = Math.max(d.seqCompromisso ?? 0, 0, ...(d.compromissos ?? []).map((x) => x.id)) + 1;
  d.seqCompromisso = id;
  const novo: Compromisso = { id, criadoEm: new Date().toISOString(), ...c, titulo: c.titulo.slice(0, 80) };
  // os que já passaram há mais de 60 dias saem (a lista não cresce para sempre)
  const limite = addDays(c.data < todayISO() ? c.data : todayISO(), -60);
  d.compromissos = [...(d.compromissos ?? []).filter((x) => x.repete || x.data >= limite), novo].slice(-300);
  return novo;
}

/** Os que vêm (de hoje em diante, não feitos), em ordem. O que repete aparece uma vez, no próximo dia (ou em todos, com "todos"). */
export function proximosCompromissos(d: ComCompromissos, hoje: string, dias = 60, todos = false): Compromisso[] {
  const ate = addDays(hoje, dias);
  return (d.compromissos ?? [])
    .flatMap((c) => {
      if (!c.repete) return [c];
      const xs = emCadaDia(c, hoje, ate, todos ? 500 : 60).filter((x) => !x.feito);
      return todos ? xs : xs.slice(0, 1);
    })
    .filter((c) => !c.feito && c.data >= hoje && c.data <= ate)
    .sort((a, b) => `${a.data} ${a.hora ?? "00:00"}`.localeCompare(`${b.data} ${b.hora ?? "00:00"}`));
}

export function acharCompromisso(d: ComCompromissos, titulo: string, hoje: string): Compromisso | null {
  return bestMatch(titulo, proximosCompromissos(d, hoje, 400), (c) => c.titulo);
}

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const VESPERA_MIN = 18 * 60;
const CEDO_VESPERA_MIN = 21 * 60;
/** O dia em que foi marcado, no horário daqui (o guardado é o de Londres: às 22h já seria "amanhã"). Sem data válida, vazio. */
const diaDaCriacao = (criadoEm?: string) => {
  const t = criadoEm ? new Date(criadoEm) : null;
  return t && !Number.isNaN(t.getTime()) ? todayISO(t) : "";
};
/** O aviso do dia: bem cedo quando o compromisso é de manhã; às 9h quando é de tarde ou de noite; às 7h sem hora. */
const manhaDe = (hora?: string | null) => (!hora ? 7 * 60 : minutos(hora) < 12 * 60 ? PRIMEIRA_RODADA_MIN : 9 * 60);
const LEMBRETE_SEM_HORA_MIN = 8 * 60;
/** Quanto antes da hora vai o "daqui a pouco" (os avisos rodam de hora em hora: sai entre 30 e 90 minutos antes). */
const ANTES_MIN = 90;
/** "30 minutos antes", "1 hora antes", "1h30 antes" */
export const antesTexto = (antes?: number) => {
  const min = antes ?? 60;
  const h = Math.floor(min / 60), m = min % 60;
  return `${!h ? `${m} ${m === 1 ? "minuto" : "minutos"}` : m ? `${h}h${String(m).padStart(2, "0")}` : `${h} ${h === 1 ? "hora" : "horas"}`} antes`;
};
/** Os avisos rodam das 6h05 às 23h05 (e a reserva do GitHub até 23h37): de madrugada não sai nada. */
export const ULTIMA_RODADA_MIN = 23 * 60;
export const PRIMEIRA_RODADA_MIN = 6 * 60;

/** O minuto do dia agora, no horário daqui. */
export function minutoDoDia(agora: Date = new Date()): number {
  return hourIn(agora) * 60 + Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, minute: "2-digit" }).format(agora));
}

/**
 * Quando o lembrete sai de fato, se não for na hora pedida (null quando sai na hora): depois das 23h vai na última
 * rodada do dia (um pouco antes); de madrugada, na última rodada da noite anterior (ou às 6h, se ela já passou).
 */
export function avisoDoLembrete(c: Pick<Compromisso, "data" | "hora">, hoje: string, agoraMin: number): string | null {
  if (!c.hora) return null;
  const h = minutos(c.hora);
  if (h > ULTIMA_RODADA_MIN) {
    if (c.data === hoje && agoraMin >= ULTIMA_RODADA_MIN) return "Já passou do último aviso de hoje (às 23h): ele sai na próxima rodada, no mais tardar amanhã às 6h.";
    return "Os avisos vão até as 23h, então este sai por volta das 23h, um pouco antes da hora.";
  }
  if (h < PRIMEIRA_RODADA_MIN) {
    if (c.data === hoje || (c.data === addDays(hoje, 1) && agoraMin >= ULTIMA_RODADA_MIN))
      return "De madrugada eu não mando avisos: este sai na primeira rodada da manhã, por volta das 6h (ou ainda hoje, se der).";
    return "De madrugada eu não mando avisos: este sai na noite anterior, por volta das 23h.";
  }
  return null;
}

export interface AvisoCompromisso {
  chaves: string[];
  titulo: string;
  corpo: string;
}

/** Os itens que podem ter aviso agora: os de um dia só e, dos que repetem, o de ontem (que atrasou) até depois de amanhã. */
export function comAvisoPerto(xs: Compromisso[], hoje: string): Compromisso[] {
  return xs.flatMap((c) => emCadaDia(c, addDays(hoje, -1), addDays(hoje, 2)));
}

/** Os avisos que já deviam ter saído agora (cada um uma vez: as chaves ficam em "sent"). */
export function avisosDevidos(c: Compromisso, hoje: string, agoraMin: number, enviados: string[]): AvisoCompromisso[] {
  if (c.feito) return [];
  const ja = (k: string) => enviados.includes(k);
  const out: AvisoCompromisso[] = [];
  const quando = quandoTexto(c, hoje);
  // o que repete tem uma chave por dia: o aviso desta segunda não cala o da outra
  const id = c.repete ? `${c.id}@${c.data}` : `${c.id}`;
  if (c.tipo === "lembrete") {
    const k = `lemb:${id}`;
    const hora = c.hora ? minutos(c.hora) : LEMBRETE_SEM_HORA_MIN;
    if (ja(k)) return out;
    // na hora pedida (ou depois, se o aviso atrasou, mas não no dia seguinte). Depois das 23h não roda mais nada:
    // o das 23h50 sai na última rodada do dia, e o de madrugada (0h a 6h), na última da noite anterior; antes, o
    // "31/12 às 23h50" se perdia e o "amanhã às 0h" só saía às 6h
    const pedido = c.hora ? `Você pediu para eu lembrar ${c.data === hoje ? "" : `${quando.replace(/ às .*$/, "")} `}às ${horaBonita(c.hora)}` : "";
    if (c.data === hoje && agoraMin >= Math.min(hora, ULTIMA_RODADA_MIN))
      out.push({ chaves: [k], titulo: `Lembrete: ${c.titulo}`, corpo: c.hora ? `${pedido}${agoraMin < hora ? " (depois das 23h não mando avisos, então vai agora)" : ""}.` : "Você pediu para eu lembrar hoje." });
    else if (c.hora && hora < PRIMEIRA_RODADA_MIN && c.data === addDays(hoje, 1) && agoraMin >= ULTIMA_RODADA_MIN)
      out.push({ chaves: [k], titulo: `Lembrete: ${c.titulo}`, corpo: `${pedido} (de madrugada não mando avisos, então vai agora).` });
    // passou da última rodada do dia sem sair: vai na primeira da manhã seguinte, em vez de se perder
    else if (c.hora && hora > ULTIMA_RODADA_MIN && c.data === addDays(hoje, -1))
      out.push({ chaves: [k], titulo: `Lembrete: ${c.titulo}`, corpo: `Era para ontem às ${horaBonita(c.hora)}: depois das 23h não mando avisos.` });
    return out;
  }
  const kV = `comp:${id}:vespera`, kD = `comp:${id}:dia`, kA = `comp:${id}:antes`, k2 = `comp:${id}:2dias`;
  // o que repete avisa só no dia (e na véspera, se for uma vez por mês ou por ano): "aula toda terça" com 4 avisos por semana cansa
  const semVespera = c.repete != null && (c.repete.a === "dia" || c.repete.a === "semana");
  const Quando = `${quando.charAt(0).toUpperCase()}${quando.slice(1)}`;
  // 2 dias antes (não para o que foi marcado hoje mesmo: a pessoa acabou de falar dele)
  if (!c.repete && c.data === addDays(hoje, 2) && agoraMin >= VESPERA_MIN && !ja(k2) && diaDaCriacao(c.criadoEm) !== hoje)
    out.push({ chaves: [k2], titulo: `Depois de amanhã: ${c.titulo}`, corpo: `${Quando}. Te lembro amanhã e no dia.` });
  // antes da primeira rodada da manhã (6h05) não sai aviso: o de "no dia" do compromisso bem cedo vai às 21h da
  // véspera; antes, o das 5h prometia "te lembro de novo no dia" e não lembrava
  const cedo = c.hora != null && minutos(c.hora) <= PRIMEIRA_RODADA_MIN + 10;
  if (c.data === addDays(hoje, 1) && cedo && agoraMin >= CEDO_VESPERA_MIN && !ja(kD))
    // a chave do dia vem primeiro: é a que diz se este aviso já saiu (a da véspera já foi usada às 18h)
    out.push({ chaves: [kD, kV, kA], titulo: `Amanhã cedo: ${c.titulo}`, corpo: `Às ${horaBonita(c.hora!)}. De madrugada eu não mando avisos, então este é o último.` });
  else if (!semVespera && c.data === addDays(hoje, 1) && agoraMin >= VESPERA_MIN && !ja(kV))
    out.push({ chaves: [kV], titulo: `Amanhã: ${c.titulo}`, corpo: `${Quando}. ${cedo ? "Te lembro de novo hoje às 21h." : "Te lembro de novo no dia."}` });
  if (c.data === hoje) {
    const falta = c.hora ? minutos(c.hora) - agoraMin : null;
    if (falta != null && falta > 0 && falta <= (c.antes ?? ANTES_MIN) && !ja(kA))
      out.push({ chaves: [kA, kD], titulo: `Daqui a pouco: ${c.titulo}`, corpo: `Hoje às ${horaBonita(c.hora!)}.` });
    else if (agoraMin >= manhaDe(c.hora) && (falta == null || falta > 0) && !ja(kD) && !ja(kA))
      out.push({ chaves: [kD], titulo: `Hoje: ${c.titulo}`, corpo: c.hora ? `Às ${horaBonita(c.hora)}. Te aviso de novo ${antesTexto(c.antes)}.` : "Está na sua agenda para hoje." });
  }
  return out;
}

/**
 * Os minutos (a partir da meia-noite de hoje) em que um aviso com hora certa precisa sair, daqui até "ate" minutos à
 * frente: o lembrete na hora pedida e o compromisso 1 hora antes (ou o tempo pedido). O que cai antes das 6h ou depois das
 * 23h fica com a rodada de hora em hora, que já sabe adiantar.
 */
export function minutosDosAvisos(xs: Compromisso[], hoje: string, agoraMin: number, ate: number): number[] {
  const out = new Set<number>();
  for (const c of comAvisoPerto(xs, hoje)) {
    const dia = c.data === hoje ? 0 : c.data === addDays(hoje, 1) ? 1440 : null;
    if (dia == null || c.feito) continue;
    const h = c.hora ? minutos(c.hora) : c.tipo === "lembrete" ? LEMBRETE_SEM_HORA_MIN : null;
    if (h == null) continue;
    let quando = c.tipo === "lembrete" ? h : h - (c.antes ?? 60);
    // marcado em cima da hora: 15 minutos antes
    if (c.tipo === "compromisso" && dia + quando <= agoraMin) quando = h - 15;
    if (quando < PRIMEIRA_RODADA_MIN || quando > ULTIMA_RODADA_MIN) continue;
    if (dia + quando > agoraMin && dia + quando <= agoraMin + ate) out.add(dia + quando);
  }
  return [...out].sort((a, b) => a - b);
}

/** Quantos dias à frente a agenda mostra na conversa. */
export const DIAS_DA_AGENDA = 14;
/** Uma conta na lista da conversa: "sex, 08/01 · Matrícula, R$ 800,00 (a pagar)". */
export const linhaDaConta = (x: ContaNaAgenda & { data: string }, hoje: string) => `${quandoTexto({ data: x.data, hora: null }, hoje)} · ${x.nome}, ${money(x.valor)} (${x.previsto ? `gasto previsto${x.noCartao ? ", no cartão" : ""}` : "a pagar"})`;
/** "o que tenho na agenda?": os compromissos, os lembretes e as contas a pagar (as mesmas da tela, agendaDoMes.ts), em ordem. */
export function agendaTexto(d: ComCompromissos, hoje: string, dia: string | null, contas: (ContaNaAgenda & { data: string })[] = []): string {
  const linha = (c: Compromisso) => ({ data: c.data, texto: `${dia ? quandoTexto(c, hoje) : quandoOuRepete(c, hoje)} · ${c.titulo}${c.tipo === "lembrete" ? " (lembrete)" : ""}` });
  const juntar = (comps: Compromisso[], cs: typeof contas) => [...comps.map(linha), ...cs.map((x) => ({ data: x.data, texto: linhaDaConta(x, hoje) }))].sort((a, b) => a.data.localeCompare(b.data));
  const ate = addDays(hoje, DIAS_DA_AGENDA);
  const xs = dia ? juntar(proximosCompromissos(d, hoje, 400, true).filter((c) => c.data === dia), contas.filter((x) => x.data === dia)) : juntar(proximosCompromissos(d, hoje, DIAS_DA_AGENDA), contas.filter((x) => x.data <= ate));
  if (!xs.length && dia) return `Nada na sua agenda para ${quandoTexto({ data: dia }, hoje)}.`;
  if (!xs.length) {
    const depois = juntar(proximosCompromissos(d, hoje, 400), contas);
    if (depois.length) return `Nada na sua agenda nos próximos ${DIAS_DA_AGENDA} dias. Depois disso:\n${depois.filter((x) => x.data === depois[0].data).map((x) => x.texto).join("\n")}`;
    return `Nada na sua agenda nos próximos ${DIAS_DA_AGENDA} dias. Para marcar: *marca consulta dia 15 às 14h*.`;
  }
  const titulo = dia ? `*Sua agenda · ${quandoTexto({ data: dia }, hoje)}*` : `*Sua agenda · próximos ${DIAS_DA_AGENDA} dias*`;
  return `${titulo}\n${xs.map((x) => x.texto).join("\n")}`;
}

/** Dia da semana (0 = domingo) e data: o próximo a partir de hoje (o mesmo dia da semana conta como a semana que vem). */
export function proximoDiaDaSemana(hoje: string, semana: number): string {
  const { y, m, d } = parseISO(hoje);
  const atual = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dif = (semana - atual + 7) % 7 || 7;
  return addDays(hoje, dif);
}
