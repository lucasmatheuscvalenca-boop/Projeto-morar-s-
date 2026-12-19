// Os passos de cada pessoa, para quem cuida do app ver na Gestão: criou a conta, contou como recebe, pôs o app na tela,
// ligou o WhatsApp, anotou e pagou. Tudo vem da conta da pessoa (nunca o que ela anotou, só se anotou e quantas vezes).
import { situacao } from "./acesso";
import { addDays, diaLocal, todayISO } from "./dates";
import type { Doc, PushSub, Usuario } from "./store";

export type ChaveDoPasso = "conta" | "renda" | "tela" | "whatsapp" | "anotou" | "pagou";
export interface Passo {
  chave: ChaveDoPasso;
  /** o nome curto, embaixo da bolinha */
  nome: string;
  feito: boolean;
  /** o dia (AAAA-MM-DD), quando se sabe */
  em?: string;
  /** não dá para saber ainda (o "Na tela" de quem entrou antes de o app anotar isso): nem feito nem faltando */
  incerto?: boolean;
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
  /** dias sem o app na tela (contando só desde que o app passou a anotar isso) */
  diasSemTela: number;
  /** o "Na tela" ainda não se sabe: a pessoa entrou antes de 19/12 e não abriu pelo ícone desde então */
  telaIncerta: boolean;
}

/** O dia (no fuso do app) de um carimbo de hora. */
const diaDe = (iso: string) => todayISO(new Date(iso));
/** Até quantos dias de conta o "Na tela" que falta conta como parada. */
const DIAS_DA_TELA = 30;
/** O dia em que o app começou a anotar o "Na tela": antes disso ninguém tinha a marca, então a conta começa aqui. */
export const TELA_DESDE = "2026-12-19";
/**
 * O dia em que o app já estava na tela, pelos avisos do aparelho: no iPhone e no iPad os avisos só funcionam com o app
 * na tela de início, então um aviso ligado num deles prova que o app está lá (vale também para quem ligou antes de
 * o app anotar o "Na tela"). Em Android e computador o aviso liga também no navegador, então não prova nada.
 */
export function telaPeloAviso(push: Pick<PushSub, "endpoint" | "userAgent" | "createdAt">[] | undefined): string | undefined {
  const dias = (push ?? [])
    .filter((s) => /(^|\.)push\.apple\.com$/.test(hostDe(s.endpoint)) && /iPhone|iPad|iPod/i.test(s.userAgent ?? ""))
    .map((s) => diaLocal(s.createdAt))
    .sort();
  return dias[0];
}
const hostDe = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};
const entre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export function passosDaPessoa(u: Usuario, atividade: Doc["atividade"] | undefined, hoje: string, telaVista?: string): Passos {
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
    telaDe(u, criada, telaVista),
    { chave: "whatsapp", nome: "WhatsApp", feito: Boolean(u.whatsapp), em: u.zapEm },
    { chave: "anotou", nome: "Anotou", feito: comAlgo.length > 0 || Boolean(atividade?.ultima), em: primeira },
    { chave: "pagou", nome: semCusto ? "Sem custo" : "Pagou", feito: pagou, em: (a?.pagou?.em ? diaLocal(a.pagou.em) : undefined) ?? a?.pagoEm },
  ];
  const bloqueado = Boolean(a) && situacao(u, hoje) !== "liberado";
  // com o acesso fechado, o resto não anda: o que espera é o acesso (pagar ou liberar)
  // o app na tela só segura quem chegou há pouco (até 30 dias): quem usa há tempo pelo navegador não está parado
  const diasDeConta = Math.max(0, entre(criada, hoje));
  const falta = bloqueado ? (pagou ? undefined : "pagou") : lista.find((p) => !p.feito && !p.incerto && (p.chave !== "tela" || diasDeConta <= DIAS_DA_TELA))?.chave;
  const diasSemTela = Math.max(0, entre(criada > TELA_DESDE ? criada : TELA_DESDE, hoje));
  const telaIncerta = lista.some((p) => p.chave === "tela" && p.incerto);
  return { lista, falta, bloqueado, semana, diasDeConta, diasSemTela, telaIncerta };
}

/**
 * O "Na tela": feito quando a pessoa abriu o app pelo ícone (o app anota desde 19/12) ou quando um aviso ligado no
 * iPhone ou iPad prova que o app está lá. Quem entrou antes de 19/12 sem nenhuma das duas provas fica "incerto": pode
 * ter o app na tela há tempo, então não aparece como faltando nem vai para "Precisa de você"; vira feito na primeira
 * vez que abrir pelo ícone.
 */
function telaDe(u: Pick<Usuario, "naTelaEm">, criada: string, telaVista: string | undefined): Passo {
  const em = u.naTelaEm ?? telaVista;
  if (em) return { chave: "tela", nome: "Na tela", feito: true, em };
  return { chave: "tela", nome: "Na tela", feito: false, ...(criada < TELA_DESDE ? { incerto: true } : {}) };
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
    case "tela":
      return { texto: `Falta pôr o app na tela · ${ha(p.diasSemTela)}`, tom: "falta" };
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


/** Os passos em que alguém pode parar (antes de pagar): é o que vai para "Precisa de você", com o Lembrar. */
const PARAVEIS: ChaveDoPasso[] = ["renda", "tela", "whatsapp", "anotou"];

/**
 * Quem entrou há mais de 1 dia, está liberado e parou num passo (contar como recebe, pôr o app na tela, ligar o
 * WhatsApp ou anotar o primeiro gasto): vai para "Precisa de você", com o Lembrar daquele passo. Some quando a
 * pessoa anda, ou por 3 dias depois que quem cuida do app tocou em Lembrar. `dias`: há quantos dias está parada
 * (desde o último passo feito).
 */
export function paradaNoPasso(u: Usuario, atividade: Doc["atividade"] | undefined, hoje: string, telaVista?: string): { chave: ChaveDoPasso; dias: number } | null {
  if (!u.ativo || !(u.whatsapp ?? u.zapPedido)) return null;
  if (situacao(u, hoje) !== "liberado") return null;
  // "mais de 1 dia": quem entrou ontem ainda tem tempo; a partir do 2º dia vira lembrete
  if (diaDe(u.criadoEm) > addDays(hoje, -2)) return null;
  if (u.lembradoZapEm && u.lembradoZapEm > addDays(hoje, -3)) return null;
  const ps = passosDaPessoa(u, atividade, hoje, telaVista);
  if (!ps.falta || !PARAVEIS.includes(ps.falta)) return null;
  const i = ps.lista.findIndex((p) => p.chave === ps.falta);
  let desde = ps.lista.slice(0, i).reduce((m, p) => (p.feito && p.em && p.em > m ? p.em : m), diaDe(u.criadoEm));
  // o "Na tela" só passou a ser anotado em TELA_DESDE: antes disso a falta dele não quer dizer nada
  if (ps.falta === "tela" && desde < TELA_DESDE) desde = TELA_DESDE;
  const dias = Math.max(0, entre(desde > hoje ? hoje : desde, hoje));
  // parada é quem não anda há 2 dias ou mais (quem fez um passo ontem ainda está andando)
  return dias >= 2 ? { chave: ps.falta, dias } : null;
}
