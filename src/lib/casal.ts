// Meta do casal: guardar juntos um valor até um mês (ex.: R$ 45 mil até agosto), metade para cada um.
// Fica no documento do administrador. Cada um vê o próprio valor e a parte do anel de cada um (em %),
// nunca o valor do outro. O resto dos dados continua separado.
// Conta = o que cada um já tinha guardado + o "guardado" que anota em cada mês, do início em diante.
import { computeAll } from "./finance";
import { monthDiff, monthKeyOf, todayISO } from "./dates";
import { r2 } from "./money";
import { datasetOf } from "./repo";
import { ADMIN, BLOQUEADO, listarUsuarios, mutateDe, readDocDe, usuarioAtual, type Doc, type MetaCasal } from "./store";

const SEMENTE = "2026-11-meta-casal";
/** Pedido em 30/11/2026 (depois de criada): a meta passa a R$ 45 mil e a previsão usa os 30% de cada mês. */
const AJUSTE_45 = "2026-11-meta-casal-45mil";

/** Você em verde, a outra pessoa em roxo (como no plano a dois da auditoria). */
export const CORES_CASAL = { eu: "var(--tint)", outro: "var(--purple)" };

/** O nome do administrador onde o app precisa dele (variável ADMIN_NOME). */
export const nomeDoAdmin = () => process.env.ADMIN_NOME?.trim() || "Administrador";

/** Pedido em 30/11/2026: R$ 45 mil até agosto de 2027, juntos (R$ 22.500 cada). O administrador já tem R$ 3.000. */
function semente(d: Doc): MetaCasal | null {
  const outros = (d.usuarios ?? []).filter((u) => u.ativo);
  if (outros.length !== 1) return null;
  return {
    nome: "Meta do casal",
    alvo: 45000,
    prazo: "2027-08",
    inicio: "2026-12",
    pessoas: [
      { uid: ADMIN, nome: null, inicial: 3000, ritmo: null },
      { uid: outros[0].id, nome: null, inicial: null, ritmo: null },
    ],
    criadaEm: new Date().toISOString(),
  };
}

function ajustar(x: Doc): void {
  const feitas = (x.migracoes ??= []);
  if (!x.metaCasal && !feitas.includes(SEMENTE)) {
    const s = semente(x);
    if (s) {
      x.metaCasal = s;
      feitas.push(SEMENTE, AJUSTE_45);
    }
  }
  if (x.metaCasal && !feitas.includes(AJUSTE_45)) {
    if (x.metaCasal.alvo === 50000) x.metaCasal.alvo = 45000;
    for (const p of x.metaCasal.pessoas) if (p.ritmo === 2750 || p.ritmo === 2200) p.ritmo = null;
    feitas.push(AJUSTE_45);
  }
}

/** A meta do casal (cria na primeira vez, quando já existe a outra pessoa). */
export async function lerMetaCasal(): Promise<MetaCasal | null> {
  const d = await readDocDe(ADMIN);
  const feitas = d.migracoes ?? [];
  const falta = (!d.metaCasal && !feitas.includes(SEMENTE) && semente(d)) || (d.metaCasal && !feitas.includes(AJUSTE_45));
  if (!falta) return d.metaCasal ?? null;
  return mutateDe(ADMIN, (x) => {
    ajustar(x);
    return x.metaCasal ?? null;
  });
}

/** Números de uma pessoa (só quem está vendo recebe os próprios). */
export interface MinhaParte {
  inicial: number | null;
  desdeInicio: number;
  total: number;
  alvo: number;
  /** quanto guardar por mês para a sua metade */
  porMes: number;
  /** previsão por mês: a que a pessoa escolheu ou os 30% do mês */
  ritmo: number | null;
  ritmoEscolhido: boolean;
  /** quanto terá no prazo, no ritmo */
  projecao: number | null;
}

export interface ParteNoAnel {
  uid: string;
  nome: string;
  eu: boolean;
  /** fatia do anel: parte da meta toda, arredondada a 1% (sem mostrar o valor) */
  pct: number;
}

/** A meta sem os números de cada pessoa (esses só vão para a própria pessoa, em "eu"). */
export type MetaVisivel = Omit<MetaCasal, "pessoas"> & { pessoas: { uid: string; nome: string | null }[] };

export interface VisaoCasal {
  meta: MetaVisivel;
  aneis: ParteNoAnel[];
  /** quanto da meta já foi juntado, arredondado a 1% */
  pct: number;
  eu: MinhaParte;
  meses: number;
  primeiroMes: string;
  /** previsão dos dois juntos no prazo, em % da meta (arredondado) */
  projecaoPct: number | null;
}

interface DadosPessoa {
  meses: { key: string; guardado: number | null }[];
  /** os 30% do mês (guardar previsto), para a previsão */
  previsto: number | null;
}

const pct1 = (x: number) => Math.round(x * 100) / 100;

/** Contas da meta (função pura). Só devolve valores de quem está vendo. */
export function calcularCasal(meta: MetaCasal, dados: Record<string, DadosPessoa>, nomes: Record<string, string>, eu: string, hoje: string): VisaoCasal {
  const atual = monthKeyOf(hoje);
  const primeiroMes = atual > meta.inicio ? atual : meta.inicio;
  const meses = primeiroMes > meta.prazo ? 0 : monthDiff(primeiroMes, meta.prazo) + 1;
  const alvoCada = r2(meta.alvo / Math.max(1, meta.pessoas.length));
  const todas = meta.pessoas.map((p) => {
    const lista = (dados[p.uid]?.meses ?? []).filter((m) => m.key >= meta.inicio && m.key <= meta.prazo);
    const desdeInicio = r2(lista.reduce((s, m) => s + (m.guardado ?? 0), 0));
    const total = r2((p.inicial ?? 0) + desdeInicio);
    const ritmo = p.ritmo ?? dados[p.uid]?.previsto ?? null;
    // o mês atual já com guardado anotado conta como feito na previsão
    const jaNoAtual = lista.some((m) => m.key === primeiroMes && (m.guardado ?? 0) > 0);
    const futuros = Math.max(0, meses - (jaNoAtual ? 1 : 0));
    return {
      p,
      parte: {
        inicial: p.inicial,
        desdeInicio,
        total,
        alvo: alvoCada,
        // o que falta dividido pelos meses que faltam (o mês de hoje, se já guardou nele, já foi feito)
        porMes: futuros > 0 ? r2(Math.max(0, alvoCada - total) / futuros) : 0,
        ritmo,
        ritmoEscolhido: p.ritmo != null,
        projecao: ritmo != null ? r2(total + ritmo * futuros) : null,
      } satisfies MinhaParte,
    };
  });
  const minha = todas.find((t) => t.p.uid === eu)!;
  const soma = todas.reduce((s, t) => s + t.parte.total, 0);
  const projecoes = todas.map((t) => t.parte.projecao);
  return {
    meta: { ...meta, pessoas: meta.pessoas.map((p) => ({ uid: p.uid, nome: p.nome })) },
    aneis: todas.map((t) => ({
      uid: t.p.uid,
      nome: t.p.nome || nomes[t.p.uid] || "A outra pessoa",
      eu: t.p.uid === eu,
      pct: meta.alvo > 0 ? pct1(Math.min(1, t.parte.total / meta.alvo)) : 0,
    })),
    pct: meta.alvo > 0 ? pct1(Math.min(1, soma / meta.alvo)) : 0,
    eu: minha.parte,
    meses,
    primeiroMes,
    projecaoPct: projecoes.every((x) => x != null) && meta.alvo > 0 ? pct1(projecoes.reduce((s, x) => s + (x ?? 0), 0) / meta.alvo) : null,
  };
}

/** A meta vista por quem está usando (null se não participa). */
export async function verMetaCasal(hoje: string = todayISO()): Promise<VisaoCasal | null> {
  const eu = await usuarioAtual();
  if (eu === BLOQUEADO) return null;
  const meta = await lerMetaCasal();
  if (!meta || !meta.pessoas.some((p) => p.uid === eu)) return null;
  const usuarios = await listarUsuarios();
  // quem não é o administrador nunca vê a palavra "Administrador": sem nome, aparece "A outra pessoa"
  const nomes: Record<string, string> = { [ADMIN]: eu === ADMIN || nomeDoAdmin() !== "Administrador" ? nomeDoAdmin() : "A outra pessoa" };
  for (const u of usuarios) nomes[u.id] = u.nome;
  const dados: Record<string, DadosPessoa> = {};
  for (const p of meta.pessoas) {
    const doc = await readDocDe(p.uid);
    const c = computeAll(datasetOf(doc), hoje);
    const prox = c.months.find((m) => m.key > monthKeyOf(hoje) && m.guardadoPrevisto > 0) ?? c.overview.atual;
    dados[p.uid] = { meses: doc.months.map((m) => ({ key: m.key, guardado: m.guardado })), previsto: prox && prox.guardadoPrevisto > 0 ? r2(prox.guardadoPrevisto) : null };
  }
  return calcularCasal(meta, dados, nomes, eu, hoje);
}
