// Os passos de cada pessoa, para quem cuida do app ver na Gestão: criou a conta, contou como recebe, ligou o
// WhatsApp, anotou e pagou. Tudo vem da conta da pessoa (nunca o que ela anotou, só se anotou e quantas vezes).
import { situacao } from "./acesso";
import { addDays, todayISO } from "./dates";
import type { Doc, Usuario } from "./store";

export type ChaveDoPasso = "conta" | "renda" | "whatsapp" | "anotou" | "pagou";
export interface Passo {
  chave: ChaveDoPasso;
  /** o nome curto, embaixo da bolinha */
  nome: string;
  feito: boolean;
  /** o dia (AAAA-MM-DD), quando se sabe */
  em?: string;
}
export interface Passos {
  lista: Passo[];
  /** o passo que está esperando (a bolinha com "!"); nenhum: tudo feito */
  falta?: ChaveDoPasso;
  /** o acesso está fechado (esperando liberar, sem pagar ou vencido): é isso que segura a pessoa */
  bloqueado: boolean;
  /** quantas vezes anotou nos últimos 7 dias (hoje incluído) */
  semana: number;
  /** dias desde que a conta foi criada */
  diasDeConta: number;
}

/** O dia (no fuso do app) de um carimbo de hora. */
const diaDe = (iso: string) => todayISO(new Date(iso));
const entre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export function passosDaPessoa(u: Usuario, atividade: Doc["atividade"] | undefined, hoje: string): Passos {
  const criada = diaDe(u.criadoEm);
  const dias = atividade?.dias ?? {};
  const comAlgo = Object.keys(dias).filter((k) => (dias[k] ?? 0) > 0).sort();
  // a conta guarda só os 60 últimos dias com anotação: com menos que isso, o primeiro é mesmo o primeiro
  const primeira = comAlgo.length > 0 && comAlgo.length < 60 ? comAlgo[0] : undefined;
  const desde = addDays(hoje, -6);
  const semana = comAlgo.filter((k) => k >= desde && k <= hoje).reduce((s, k) => s + (dias[k] ?? 0), 0);
  const a = u.acesso;
  // sem prazo (criada à mão ou cortesia): não há o que pagar
  const semCusto = !a || a.status === "cortesia";
  const pagou = semCusto || a.status === "ativa" || a.status === "cancelada" || Boolean(a.pagoEm) || Boolean(a.pagou);
  const lista: Passo[] = [
    { chave: "conta", nome: "Conta", feito: true, em: criada },
    { chave: "renda", nome: "Renda", feito: !u.perguntarRenda, em: u.rendaEm },
    { chave: "whatsapp", nome: "WhatsApp", feito: Boolean(u.whatsapp), em: u.zapEm },
    { chave: "anotou", nome: "Anotou", feito: comAlgo.length > 0 || Boolean(atividade?.ultima), em: primeira },
    { chave: "pagou", nome: semCusto ? "Sem custo" : "Pagou", feito: pagou, em: a?.pagou?.em?.slice(0, 10) ?? a?.pagoEm },
  ];
  const bloqueado = Boolean(a) && situacao(u, hoje) !== "liberado";
  // com o acesso fechado, o resto não anda: o que espera é o acesso (pagar ou liberar)
  const falta = bloqueado ? (pagou ? undefined : "pagou") : lista.find((p) => !p.feito)?.chave;
  return { lista, falta, bloqueado, semana, diasDeConta: Math.max(0, entre(criada, hoje)) };
}

const ha = (n: number) => (n <= 0 ? "desde hoje" : n === 1 ? "há 1 dia" : `há ${n} dias`);
const vezes = (n: number) => (n === 1 ? "1 vez" : `${n} vezes`);
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** A frase embaixo das bolinhas: o que falta (com há quanto tempo) ou, com tudo feito, se está usando. */
export function fraseDosPassos(p: Passos, u: Pick<Usuario, "acesso">): { texto: string; tom: "falta" | "bom" | "calmo" } {
  const a = u.acesso;
  const usando = p.semana > 0 ? `Usando: anotou ${vezes(p.semana)} nesta semana` : "";
  if (p.bloqueado && a) {
    if (a.status === "aguardando") return { texto: "Esperando você liberar", tom: "falta" };
    if (a.status === "pagar") return { texto: a.pagou ? "Pagou, falta você conferir" : `Falta pagar · ${ha(p.diasDeConta)}`, tom: "falta" };
    if (a.status === "teste") return { texto: a.ate ? `O grátis acabou em ${dm(a.ate)}` : "O grátis acabou", tom: "falta" };
    return { texto: a.ate ? `Venceu em ${dm(a.ate)}` : "Venceu", tom: "falta" };
  }
  switch (p.falta) {
    case "renda":
      return { texto: `Falta contar como recebe · ${ha(p.diasDeConta)}`, tom: "falta" };
    case "whatsapp":
      return { texto: `Falta ligar o WhatsApp · ${ha(p.diasDeConta)}`, tom: "falta" };
    case "anotou":
      return { texto: `Ainda não anotou nada · ${ha(p.diasDeConta)}`, tom: "falta" };
    case "pagou":
      // no período grátis, pagar ainda não é atraso: o que conta é se está usando
      return { texto: [usando, a?.ate ? `grátis até ${dm(a.ate)}` : ""].filter(Boolean).join(" · ") || "No período grátis", tom: usando ? "bom" : "calmo" };
    default:
      return usando ? { texto: usando, tom: "bom" } : { texto: "Tudo feito · nada anotado nesta semana", tom: "calmo" };
  }
}

/**
 * Quem entrou há mais de 1 dia, está liberado e ainda não ligou o WhatsApp: vai para "Precisa de você", com o
 * Lembrar. Some quando a pessoa liga, ou por 3 dias depois que quem cuida do app tocou em Lembrar.
 */
export function faltaLigarZap(u: Usuario, hoje: string): boolean {
  if (!u.ativo || u.whatsapp || !u.zapPedido) return false;
  if (situacao(u, hoje) !== "liberado") return false;
  // "mais de 1 dia": quem entrou ontem ainda tem tempo; a partir do 2º dia vira lembrete
  if (diaDe(u.criadoEm) > addDays(hoje, -2)) return false;
  if (u.lembradoZapEm && u.lembradoZapEm > addDays(hoje, -3)) return false;
  return true;
}
