// O CDI do Banco Central para a conta do consultor (série 4389 do SGS, ao ano). Sem resposta, a Selic meta (432)
// menos 0,10; sem nenhuma, fica o último guardado (ou o padrão do consultor). Roda uma vez por dia, no cron diário.
import { ADMIN, mutateDe, readDocDe } from "./store";

const SGS = (serie: number) => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados/ultimos/1?formato=json`;

async function ultimo(serie: number): Promise<{ valor: number; data: string } | null> {
  try {
    const r = await fetch(SGS(serie), { signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } });
    if (!r.ok) return null;
    const j = (await r.json()) as { data?: string; valor?: string }[];
    const x = j?.[0];
    const valor = Number(String(x?.valor ?? "").replace(",", "."));
    const m = String(x?.data ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!Number.isFinite(valor) || valor <= 0 || valor > 60 || !m) return null;
    return { valor, data: `${m[3]}-${m[2]}-${m[1]}` };
  } catch {
    return null;
  }
}

/** Busca o CDI do dia e guarda no documento do administrador. Devolve o que ficou guardado. */
export async function atualizarTaxas(hoje: string): Promise<{ cdi: number; em: string } | null> {
  const atual = (await readDocDe(ADMIN)).taxas ?? null;
  if (atual?.em === hoje) return atual;
  const cdi = await ultimo(4389);
  const selic = cdi ? null : await ultimo(432);
  const novo = cdi ? { cdi: Math.round(cdi.valor * 100) / 10000, em: cdi.data } : selic ? { cdi: Math.round((selic.valor - 0.1) * 100) / 10000, em: selic.data } : null;
  if (!novo) return atual;
  await mutateDe(ADMIN, (d) => {
    d.taxas = novo;
  });
  return novo;
}
