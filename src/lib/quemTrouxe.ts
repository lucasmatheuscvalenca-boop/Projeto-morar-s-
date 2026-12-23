// Quem trouxe quem: cada pessoa que entrou por um presente, quem deu, e como cada uma está hoje.
// Só quem cuida do app vê os nomes. A própria pessoa vê só quantas entraram pelo presente dela.
import { addDays, diaLocal } from "./dates";
import { deQuemVeio, DO_INSTAGRAM, situacao } from "./acesso";
import { ADMIN, type Cupom, type Usuario } from "./store";

/** O dia em que o app começou a contar as aberturas dos links (quem entrou antes disso abriu sem ser contado). */
export const ABERTURAS_DESDE = "2026-12-19";

/** Como a pessoa trazida está hoje (uma situação só, a mais importante). */
export type Estado = "pagando" | "usando" | "nova" | "venceu" | "parou";

/** Quantos dias contam como "usando": anotou alguma coisa nesta semana. */
const DIAS_USANDO = 7;

const recente = (iso: string | undefined, hoje: string, dias: number) => Boolean(iso) && iso!.slice(0, 10) > addDays(hoje, -dias);

export function estadoDe(u: Pick<Usuario, "acesso" | "ativo" | "criadoEm">, ultima: string | undefined, hoje: string): Estado {
  const sit = situacao(u, hoje);
  if (u.acesso?.status === "ativa" && sit === "liberado") return "pagando";
  if (!u.ativo) return "parou";
  if (sit === "liberado" && recente(ultima, hoje, DIAS_USANDO)) return "usando";
  if (sit === "aguardando" || (sit === "liberado" && recente(u.criadoEm, hoje, DIAS_USANDO))) return "nova";
  if (sit === "vencido") return "venceu";
  return "parou";
}

/** "2 usando", "1 acabou de entrar", "3 pararam de usar". */
export function rotuloDoEstado(e: Estado, n: number): string {
  const um = n === 1;
  switch (e) {
    case "pagando": return `${n} pagando`;
    case "usando": return `${n} usando`;
    case "nova": return um ? "1 acabou de entrar" : `${n} acabaram de entrar`;
    case "venceu": return `${n} com o acesso vencido`;
    case "parou": return um ? "1 parou de usar" : `${n} pararam de usar`;
  }
}

/** O mesmo, para uma pessoa só (na lista de quem ela trouxe). */
export const ESTADO_DE_UMA: Record<Estado, string> = { pagando: "pagando", usando: "usando", nova: "acabou de entrar", venceu: "acesso vencido", parou: "parou de usar" };

export interface Trazida {
  u: Usuario;
  estado: Estado;
  /** Anotou alguma coisa nos últimos 7 dias. */
  ativa: boolean;
  /** Quantas pessoas ela mesma trouxe (a corrente). */
  trouxe: number;
}

/** O caminho do presente: quantos abriram o link, criaram a conta, seguem usando e pagam. */
export interface Caminho {
  abriram: number;
  criaram: number;
  usando: number;
  pagando: number;
  /** Alguém entrou antes de o app contar as aberturas: o número de quem abriu é o mínimo. */
  contadoDesde?: string;
}

export interface QuemTrouxe {
  id: string;
  nome: string;
  /** Quem trouxe esta pessoa (quando ela também veio por um presente). */
  veioDe?: string;
  trazidas: Trazida[];
  /** O cupom de mês grátis dela, se ainda existe. */
  cupom?: Cupom;
  caminho: Caminho;
  /** Quantas de cada situação, na ordem em que aparecem. */
  contas: { estado: Estado; n: number }[];
}

export interface Painel {
  quem: QuemTrouxe[];
  /** Quantas pessoas entraram por presente. */
  porCupom: number;
  /** De onde veio quem não entrou por presente. */
  semCupom: { total: number; site: number; convite: number; mao: number; apagado: number };
  /** Todos os presentes juntos. */
  todos: Caminho;
  nomeDe: (id: string) => string;
}

const ORDEM: Estado[] = ["pagando", "usando", "nova", "venceu", "parou"];

function caminhoDe(trazidas: Trazida[], abertos: number): Caminho {
  const criaram = trazidas.length;
  const antes = trazidas.some((t) => diaLocal(t.u.criadoEm) < ABERTURAS_DESDE);
  return {
    abriram: Math.max(abertos, criaram),
    criaram,
    usando: trazidas.filter((t) => t.ativa).length,
    pagando: trazidas.filter((t) => t.estado === "pagando").length,
    ...(antes ? { contadoDesde: ABERTURAS_DESDE } : {}),
  };
}

/**
 * O painel de quem trouxe quem. `ultimas` é a última anotação de cada pessoa (só das trazidas por presente):
 * vem do documento dela, e aqui vira só "usando ou não".
 */
export function quemTrouxeQuem(usuarios: Usuario[], cupons: Cupom[], ultimas: Record<string, string | undefined>, hoje: string, nomeAdmin = "Você"): Painel {
  const de = new Map<string, string>();
  for (const u of usuarios) {
    const g = deQuemVeio(u, cupons);
    if (g && g !== u.id) de.set(u.id, g);
  }
  const nomeDe = (id: string) => (id === ADMIN ? nomeAdmin : id === DO_INSTAGRAM ? "Instagram" : usuarios.find((u) => u.id === id)?.nome ?? "Conta apagada");
  const trouxe = (id: string) => [...de.values()].filter((g) => g === id).length;
  const trazida = (u: Usuario): Trazida => ({ u, estado: estadoDe(u, ultimas[u.id], hoje), ativa: u.ativo && recente(ultimas[u.id], hoje, DIAS_USANDO), trouxe: trouxe(u.id) });
  const doadores = [...new Set(de.values())];
  const quem = doadores
    .map((g): QuemTrouxe => {
      const trazidas = usuarios.filter((u) => de.get(u.id) === g).sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1)).map(trazida);
      const seus = cupons.filter((c) => c.de === g);
      const abertos = seus.reduce((s, c) => s + (c.abertos?.n ?? 0), 0);
      const contas = ORDEM.map((estado) => ({ estado, n: trazidas.filter((t) => t.estado === estado).length })).filter((x) => x.n > 0);
      return { id: g, nome: nomeDe(g), veioDe: de.get(g), trazidas, cupom: seus.find((c) => !c.semCusto && !c.insta), caminho: caminhoDe(trazidas, abertos), contas };
    })
    .sort((a, b) => b.trazidas.length - a.trazidas.length || a.nome.localeCompare(b.nome, "pt-BR"));
  const sem = usuarios.filter((u) => !de.has(u.id));
  const todas = usuarios.filter((u) => de.has(u.id)).map(trazida);
  return {
    quem,
    porCupom: de.size,
    semCupom: {
      total: sem.length,
      site: sem.filter((u) => u.acesso?.origem === "site").length,
      convite: sem.filter((u) => u.acesso?.origem === "convite").length,
      mao: sem.filter((u) => !u.acesso).length,
      apagado: sem.filter((u) => u.acesso?.origem === "cupom").length,
    },
    todos: caminhoDe(todas, cupons.reduce((s, c) => s + (c.abertos?.n ?? 0), 0)),
    nomeDe,
  };
}

/** "De 9 pessoas que abriram o link, 3 criaram a conta. 2 seguem usando, e 1 já paga." (o número nunca fica sozinho no fim da linha) */
export function fraseDoCaminho(c: Caminho): string {
  const n = (x: number, resto: string) => `${x}\u00a0${resto}`;
  if (c.abriram === 0) return "Ninguém abriu o link ainda.";
  const abriu = c.abriram === 1 ? "De 1\u00a0pessoa que abriu o link" : `De ${n(c.abriram, "pessoas")} que abriram o link`;
  const criou = c.criaram === 0 ? "ninguém criou a conta ainda" : c.criaram === 1 ? n(1, "criou a conta") : n(c.criaram, "criaram a conta");
  if (c.criaram === 0) return `${abriu}, ${criou}.`;
  const usa = c.usando === 0 ? "Ninguém anotou nada nesta semana" : c.usando === 1 ? n(1, "segue usando") : n(c.usando, "seguem usando");
  const paga = c.pagando === 0 ? "ninguém paga ainda" : c.pagando === 1 ? n(1, "já paga") : n(c.pagando, "já pagam");
  return `${abriu}, ${criou}. ${usa}, e ${paga}.`;
}

/** De onde veio quem não entrou por presente: "4 pelo site · 2 por convite seu · 1 criada à mão". */
export function fraseSemCupom(s: Painel["semCupom"]): string {
  const partes = [
    s.site ? `${s.site} pelo site` : "",
    s.convite ? `${s.convite} por convite seu` : "",
    s.mao ? `${s.mao} ${s.mao === 1 ? "criada" : "criadas"} à mão` : "",
    s.apagado ? `${s.apagado} por cupom já apagado` : "",
  ].filter(Boolean);
  return partes.length ? partes.join(" · ") : "Ninguém";
}

/** Quantas pessoas entraram pelo presente de alguém (o que a própria pessoa vê, sem nomes). */
export function quantosTrouxe(id: string, usuarios: Pick<Usuario, "id" | "cupom" | "veioDe">[], cupons: Cupom[]): number {
  return usuarios.filter((u) => u.id !== id && deQuemVeio(u, cupons) === id).length;
}
