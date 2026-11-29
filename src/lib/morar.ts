// Plano Morar Só: quanto custa morar sozinho, quanto guardar e quando fica pronto.
import { addMonths } from "./dates";
import type { Computed } from "./finance";
import { r2 } from "./money";
import type { Plano } from "./plano";
import type { MorarConfig } from "./store";

export interface MorarView {
  custoMensal: number;
  custoUnico: number;
  /** Custo de uma vez + N meses do custo novo. */
  alvo: number;
  guardado: number;
  pct: number;
  falta: number;
  /** Quanto você costuma guardar por mês. */
  ritmo: number;
  /** Mês em que a reserva fica pronta (null = sem ritmo para calcular). */
  prontoEm: string | null;
  jaDa: boolean;
  /** Sobra por mês depois de pagar o custo novo (média dos próximos meses do Plano). */
  sobraFixo: number | null;
  sobraMedia: number | null;
  vazio: boolean;
}

export function computeMorar(cfg: MorarConfig, c: Computed, p: Plano): MorarView {
  const custoMensal = r2(cfg.itens.filter((i) => i.tipo === "mensal").reduce((a, i) => a + i.valor, 0));
  const custoUnico = r2(cfg.itens.filter((i) => i.tipo === "unico").reduce((a, i) => a + i.valor, 0));
  const alvo = r2(custoUnico + Math.max(0, cfg.mesesFolga) * custoMensal);
  const guardado = c.overview.totalGuardado;
  const falta = r2(Math.max(0, alvo - guardado));
  const atual = c.overview.atual;
  const ritmo = r2(atual?.mediaGuardada ?? atual?.guardadoPrevisto ?? 0);
  let prontoEm: string | null = null;
  const base = atual?.key ?? p.atual;
  if (falta <= 0.004) prontoEm = base;
  else if (ritmo > 0) prontoEm = addMonths(base, Math.ceil(falta / ritmo));
  const media = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const sf = media(p.meses.map((m) => m.sobraFixo));
  const sm = media(p.meses.map((m) => m.sobraMedia));
  return {
    custoMensal, custoUnico, alvo, guardado, falta, ritmo, prontoEm,
    pct: alvo > 0 ? Math.min(1, guardado / alvo) : 0,
    jaDa: alvo > 0 && falta <= 0.004,
    sobraFixo: sf == null ? null : r2(sf - custoMensal),
    sobraMedia: sm == null ? null : r2(sm - custoMensal),
    vazio: cfg.itens.length === 0,
  };
}
