// Meta do casal: guardar juntos um valor até um mês (ex.: R$ 50 mil até agosto), metade para cada um.
// Fica no documento do administrador. Cada um vê só o que o outro guardou para a meta: o resto continua separado.
// Conta = o que cada um já tinha guardado + o "guardado" que anota em cada mês, do início em diante.
import { monthDiff, monthKeyOf, todayISO } from "./dates";
import { r2 } from "./money";
import { ADMIN, BLOQUEADO, listarUsuarios, mutateDe, readDocDe, usuarioAtual, type Doc, type MetaCasal } from "./store";

const SEMENTE = "2026-11-meta-casal";

/** Pedido em 30/11/2026: R$ 50 mil até agosto de 2027, juntos (R$ 25 mil cada). O administrador já tem R$ 3.000. */
function semente(d: Doc): MetaCasal | null {
  const outros = (d.usuarios ?? []).filter((u) => u.ativo);
  if (outros.length !== 1) return null;
  return {
    nome: "Meta do casal",
    alvo: 50000,
    prazo: "2027-08",
    inicio: "2026-12",
    pessoas: [
      { uid: ADMIN, nome: null, inicial: 3000, ritmo: 2750 },
      { uid: outros[0].id, nome: null, inicial: null, ritmo: 2200 },
    ],
    criadaEm: new Date().toISOString(),
  };
}

/** A meta do casal (cria na primeira vez, quando já existe a outra pessoa). */
export async function lerMetaCasal(): Promise<MetaCasal | null> {
  const d = await readDocDe(ADMIN);
  if (d.metaCasal || (d.migracoes ?? []).includes(SEMENTE) || !semente(d)) return d.metaCasal ?? null;
  return mutateDe(ADMIN, (x) => {
    if (!x.metaCasal && !(x.migracoes ?? []).includes(SEMENTE)) {
      const s = semente(x);
      if (s) {
        x.metaCasal = s;
        (x.migracoes ??= []).push(SEMENTE);
      }
    }
    return x.metaCasal ?? null;
  });
}

export interface ParteCasal {
  uid: string;
  nome: string;
  eu: boolean;
  inicial: number | null;
  /** soma do "guardado" de cada mês, do início em diante */
  desdeInicio: number;
  total: number;
  alvo: number;
  ritmo: number | null;
  /** quanto falta guardar por mês para a sua metade */
  porMes: number;
  /** quanto terá no prazo, guardando o ritmo */
  projecao: number | null;
}

export interface VisaoCasal {
  meta: MetaCasal;
  partes: ParteCasal[];
  total: number;
  pct: number;
  /** meses que ainda dá para guardar (contando o atual) */
  meses: number;
  primeiroMes: string;
  porMesJuntos: number;
  projecao: number | null;
}

/** Contas da meta (função pura: recebe o que cada um guardou por mês). */
export function calcularCasal(meta: MetaCasal, guardados: Record<string, { key: string; guardado: number | null }[]>, nomes: Record<string, string>, eu: string, hoje: string): VisaoCasal {
  const atual = monthKeyOf(hoje);
  const primeiroMes = atual > meta.inicio ? atual : meta.inicio;
  const meses = primeiroMes > meta.prazo ? 0 : monthDiff(primeiroMes, meta.prazo) + 1;
  const alvoCada = r2(meta.alvo / Math.max(1, meta.pessoas.length));
  const partes = meta.pessoas.map((p) => {
    const lista = (guardados[p.uid] ?? []).filter((m) => m.key >= meta.inicio && m.key <= meta.prazo);
    const desdeInicio = r2(lista.reduce((s, m) => s + (m.guardado ?? 0), 0));
    const total = r2((p.inicial ?? 0) + desdeInicio);
    // o mês atual já com guardado anotado conta como feito na previsão
    const jaNoAtual = lista.some((m) => m.key === primeiroMes && (m.guardado ?? 0) > 0);
    const futuros = Math.max(0, meses - (jaNoAtual ? 1 : 0));
    return {
      uid: p.uid,
      nome: p.nome || nomes[p.uid] || "Pessoa",
      eu: p.uid === eu,
      inicial: p.inicial,
      desdeInicio,
      total,
      alvo: alvoCada,
      ritmo: p.ritmo,
      porMes: meses > 0 ? r2(Math.max(0, alvoCada - total) / meses) : 0,
      projecao: p.ritmo != null ? r2(total + p.ritmo * futuros) : null,
    };
  });
  const total = r2(partes.reduce((s, p) => s + p.total, 0));
  return {
    meta,
    partes,
    total,
    pct: meta.alvo > 0 ? Math.min(1, total / meta.alvo) : 0,
    meses,
    primeiroMes,
    porMesJuntos: meses > 0 ? r2(Math.max(0, meta.alvo - total) / meses) : 0,
    projecao: partes.every((p) => p.projecao != null) ? r2(partes.reduce((s, p) => s + (p.projecao ?? 0), 0)) : null,
  };
}

/** A meta vista por quem está usando (null se não participa). */
export async function verMetaCasal(hoje: string = todayISO()): Promise<VisaoCasal | null> {
  const eu = await usuarioAtual();
  if (eu === BLOQUEADO) return null;
  const meta = await lerMetaCasal();
  if (!meta || !meta.pessoas.some((p) => p.uid === eu)) return null;
  const usuarios = await listarUsuarios();
  const guardados: Record<string, { key: string; guardado: number | null }[]> = {};
  const nomes: Record<string, string> = { [ADMIN]: "Administrador" };
  for (const u of usuarios) nomes[u.id] = u.nome;
  for (const p of meta.pessoas) guardados[p.uid] = (await readDocDe(p.uid)).months.map((m) => ({ key: m.key, guardado: m.guardado }));
  return calcularCasal(meta, guardados, nomes, eu, hoje);
}
