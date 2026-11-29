import { DEFAULT_SETTINGS, type Bill, type Income, type MonthRow, type Recurring, type RecurringPaid, type Settings } from "./finance";
import type { Meta } from "./plano";
import type { Doc } from "./store";

/** Formato do arquivo de backup (o mesmo da importação da planilha). */
export interface Backup {
  app: "controle-financeiro";
  versao: 1;
  exportadoEm?: string;
  months: MonthRow[];
  incomes: Income[];
  recurring: Recurring[];
  recurringPaid: RecurringPaid[];
  bills: Bill[];
  holidays: { date: string; nome: string }[];
  settings: Settings;
  metas?: Meta[];
  limites?: Record<string, number>;
}

export function docToBackup(d: Doc): Backup {
  return {
    app: "controle-financeiro",
    versao: 1,
    exportadoEm: new Date().toISOString(),
    months: d.months.map((m) => ({ key: m.key, guardado: m.guardado })),
    incomes: d.incomes,
    recurring: d.recurring,
    recurringPaid: d.recurringPaid.map((p) => ({ recurringId: p.recurringId, month: p.month, pago: p.pago })),
    bills: d.bills,
    holidays: d.holidays,
    settings: d.settings,
    metas: d.metas,
    limites: d.limites,
  };
}

/** Troca os dados financeiros do documento pelos do backup (mantém notificações, chaves e conexões). */
export function docFromBackup(b: Backup, base: Doc): Doc {
  if (b?.app !== "controle-financeiro" || !Array.isArray(b.months)) throw new Error("Arquivo de backup inválido");
  const max = (xs: { id: number }[]) => xs.reduce((m, x) => Math.max(m, x.id), 0);
  const now = new Date().toISOString();
  base.months = b.months.map((m) => ({ key: m.key, guardado: m.guardado ?? null, createdAt: now })).sort((a, c) => a.key.localeCompare(c.key));
  base.incomes = (b.incomes ?? []).map((i) => ({ ...i, auto: Boolean(i.auto), ordem: i.ordem ?? i.id }));
  base.recurring = (b.recurring ?? []).map((r) => ({ ...r, ordem: r.ordem ?? r.id }));
  base.recurringPaid = (b.recurringPaid ?? []).map((p) => ({ ...p, paidAt: null }));
  base.bills = (b.bills ?? []).map((x) => ({ ...x, noCartao: Boolean(x.noCartao), origem: x.origem ?? "planilha", createdAt: x.createdAt ?? now }));
  base.holidays = b.holidays ?? [];
  base.settings = { ...DEFAULT_SETTINGS, ...(b.settings ?? {}) };
  if (Array.isArray(b.metas)) base.metas = b.metas;
  if (b.limites && typeof b.limites === "object") base.limites = b.limites;
  base.seq = { ...base.seq, income: max(base.incomes), recurring: max(base.recurring), bill: max(base.bills), meta: max(base.metas ?? []) };
  return base;
}
