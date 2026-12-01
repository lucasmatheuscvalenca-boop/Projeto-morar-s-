// Compromissos e lembretes: "marca consulta no dentista dia 15 às 14h", "me lembra de ligar pro João amanhã às 10h".
// Ficam na Agenda e no calendário assinado; o compromisso avisa na véspera (18h), de manhã no dia e um pouco antes
// da hora; o lembrete avisa na hora pedida (ou às 8h do dia, sem hora).
import { addDays, parseISO } from "./dates";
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
  criadoEm: string;
}

type ComCompromissos = { compromissos?: Compromisso[] };

export const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diaDaSemana = (iso: string) => DIAS_CURTOS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
export const horaBonita = (h: string) => (h.endsWith(":00") ? `${Number(h.slice(0, 2))}h` : `${Number(h.slice(0, 2))}h${h.slice(3)}`);

/** "hoje", "amanhã", "sex, 15/12" e a hora. */
export function quandoTexto(c: Pick<Compromisso, "data" | "hora">, hoje: string): string {
  const dia = c.data === hoje ? "hoje" : c.data === addDays(hoje, 1) ? "amanhã" : `${diaDaSemana(c.data)}, ${ddmm(c.data)}`;
  return `${dia}${c.hora ? ` às ${horaBonita(c.hora)}` : ""}`;
}

export function adicionarCompromisso(d: ComCompromissos, c: Omit<Compromisso, "id" | "criadoEm">): Compromisso {
  const id = Math.max(0, ...(d.compromissos ?? []).map((x) => x.id)) + 1;
  const novo: Compromisso = { id, criadoEm: new Date().toISOString(), ...c, titulo: c.titulo.slice(0, 80) };
  // os que já passaram há mais de 60 dias saem (a lista não cresce para sempre)
  const limite = addDays(c.data < new Date().toISOString().slice(0, 10) ? c.data : new Date().toISOString().slice(0, 10), -60);
  d.compromissos = [...(d.compromissos ?? []).filter((x) => x.data >= limite), novo].slice(-300);
  return novo;
}

/** Os que vêm (de hoje em diante, não feitos), em ordem. */
export function proximosCompromissos(d: ComCompromissos, hoje: string, dias = 60): Compromisso[] {
  const ate = addDays(hoje, dias);
  return (d.compromissos ?? [])
    .filter((c) => !c.feito && c.data >= hoje && c.data <= ate)
    .sort((a, b) => `${a.data} ${a.hora ?? "00:00"}`.localeCompare(`${b.data} ${b.hora ?? "00:00"}`));
}

export function acharCompromisso(d: ComCompromissos, titulo: string, hoje: string): Compromisso | null {
  return bestMatch(titulo, proximosCompromissos(d, hoje, 400), (c) => c.titulo);
}

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const VESPERA_MIN = 18 * 60;
const MANHA_MIN = 7 * 60;
const LEMBRETE_SEM_HORA_MIN = 8 * 60;
/** Quanto antes da hora vai o "daqui a pouco" (os avisos rodam de 1 em 1 ou de 2 em 2 horas). */
const ANTES_MIN = 150;

export interface AvisoCompromisso {
  chaves: string[];
  titulo: string;
  corpo: string;
}

/** Os avisos que já deviam ter saído agora (cada um uma vez: as chaves ficam em "sent"). */
export function avisosDevidos(c: Compromisso, hoje: string, agoraMin: number, enviados: string[]): AvisoCompromisso[] {
  if (c.feito) return [];
  const ja = (k: string) => enviados.includes(k);
  const out: AvisoCompromisso[] = [];
  const quando = quandoTexto(c, hoje);
  if (c.tipo === "lembrete") {
    const k = `lemb:${c.id}`;
    const hora = c.hora ? minutos(c.hora) : LEMBRETE_SEM_HORA_MIN;
    // na hora pedida (ou depois, se o aviso atrasou, mas não no dia seguinte)
    if (c.data === hoje && agoraMin >= hora && !ja(k)) out.push({ chaves: [k], titulo: `Lembrete: ${c.titulo}`, corpo: c.hora ? `Você pediu para eu lembrar às ${horaBonita(c.hora)}.` : "Você pediu para eu lembrar hoje." });
    return out;
  }
  const kV = `comp:${c.id}:vespera`, kD = `comp:${c.id}:dia`, kA = `comp:${c.id}:antes`;
  if (c.data === addDays(hoje, 1) && agoraMin >= VESPERA_MIN && !ja(kV))
    out.push({ chaves: [kV], titulo: `Amanhã: ${c.titulo}`, corpo: `${quando.charAt(0).toUpperCase()}${quando.slice(1)}. Te lembro de novo no dia.` });
  if (c.data === hoje) {
    const falta = c.hora ? minutos(c.hora) - agoraMin : null;
    if (falta != null && falta > 0 && falta <= ANTES_MIN && !ja(kA))
      out.push({ chaves: [kA, kD], titulo: `Daqui a pouco: ${c.titulo}`, corpo: `Hoje às ${horaBonita(c.hora!)}.` });
    else if (agoraMin >= MANHA_MIN && (falta == null || falta > 0) && !ja(kD) && !ja(kA))
      out.push({ chaves: [kD], titulo: `Hoje: ${c.titulo}`, corpo: c.hora ? `Às ${horaBonita(c.hora)}.` : "Está na sua agenda para hoje." });
  }
  return out;
}

/** "o que tenho na agenda?" */
export function agendaTexto(d: ComCompromissos, hoje: string, dia: string | null): string {
  const xs = dia ? proximosCompromissos(d, hoje, 400).filter((c) => c.data === dia) : proximosCompromissos(d, hoje, 14);
  if (!xs.length) return dia ? `Nada na sua agenda para ${quandoTexto({ data: dia }, hoje)}.` : "Nada na sua agenda nos próximos 14 dias. Para marcar: *marca consulta dia 15 às 14h*.";
  const titulo = dia ? `*Sua agenda · ${quandoTexto({ data: dia }, hoje)}*` : "*Sua agenda · próximos 14 dias*";
  return `${titulo}\n${xs.map((c) => `${quandoTexto(c, hoje)} · ${c.titulo}${c.tipo === "lembrete" ? " (lembrete)" : ""}`).join("\n")}`;
}

/** Dia da semana (0 = domingo) e data: o próximo a partir de hoje (o mesmo dia da semana conta como a semana que vem). */
export function proximoDiaDaSemana(hoje: string, semana: number): string {
  const { y, m, d } = parseISO(hoje);
  const atual = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dif = (semana - atual + 7) % 7 || 7;
  return addDays(hoje, dif);
}
