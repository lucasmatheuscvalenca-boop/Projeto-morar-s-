import { BLOCOS, FOCOS, type Bloco, type Foco, type Jeito } from "./meuJeito";
import { z } from "zod";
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
  recurringPaid: (RecurringPaid & { /** a hora em que ela marcou; a cópia antiga não tem */ paidAt?: string | null })[];
  bills: Bill[];
  holidays: { date: string; nome: string }[];
  settings: Settings;
  metas?: Meta[];
  limites?: Record<string, number>;
  /**
   * Só em arquivo acertado à mão (conferido com o extrato): quanto o banco mostrava quando os dados do arquivo
   * estavam completos. Ao restaurar, a conferência do saldo recomeça desse valor, com os dados do arquivo; sem isso
   * ela seguiria das conferências antigas, que contavam com os dados de antes.
   */
  saldoDoBanco?: { valor: number; em: string };
  /** os meses de antes do app, dos extratos, e como a pessoa quer vê-los */
  historico?: Doc["historico"];
  mesesAntigos?: Doc["mesesAntigos"];
  /** como a pessoa contou que recebe e o que mais contou sobre a vida dela */
  fontes?: Doc["fontes"];
  sobre?: Doc["sobre"];
  /** o app do jeito dela: o foco, o que vem primeiro, o que esconder (avisos e aparência são de cada aparelho e não vão) */
  jeito?: Pick<Jeito, "foco" | "primeiro" | "esconde" | "curto">;
  /** as categorias que ela criou, o que vai sempre para cada uma e como ela separa o dinheiro */
  categoriasProprias?: Doc["categoriasProprias"];
  regrasCategoria?: Doc["regrasCategoria"];
  separa?: Doc["separa"];
  /** as contas que ela disse que ainda não pagou, e o dia em que vai pagar */
  aindaDevo?: Doc["aindaDevo"];
}

const doJeito = (j: Jeito | undefined): Backup["jeito"] => {
  if (!j) return undefined;
  const r = { ...(j.foco ? { foco: j.foco } : {}), ...(j.primeiro ? { primeiro: j.primeiro } : {}), ...(j.esconde?.length ? { esconde: j.esconde } : {}), ...(j.curto ? { curto: true as const } : {}) };
  return Object.keys(r).length ? r : undefined;
};

export function docToBackup(d: Doc): Backup {
  return {
    app: "controle-financeiro",
    versao: 1,
    exportadoEm: new Date().toISOString(),
    months: d.months.map((m) => ({ key: m.key, guardado: m.guardado })),
    incomes: d.incomes,
    recurring: d.recurring,
    // (com a hora: o saldo do banco compara com ela. Sem isto, a conta paga depois do saldo voltava da cópia como se fosse de antes)
    recurringPaid: d.recurringPaid.map((p) => ({ recurringId: p.recurringId, month: p.month, pago: p.pago, paidAt: p.paidAt ?? null, ...(p.soubeEm ? { soubeEm: p.soubeEm } : {}), ...(p.valor != null ? { valor: p.valor } : {}), ...(p.cheia != null ? { cheia: p.cheia } : {}), ...(p.noCartao != null ? { noCartao: p.noCartao } : {}) })),
    bills: d.bills,
    holidays: d.holidays,
    settings: d.settings,
    metas: d.metas,
    limites: d.limites,
    ...(d.historico ? { historico: d.historico } : {}),
    ...(d.mesesAntigos ? { mesesAntigos: d.mesesAntigos } : {}),
    ...(d.fontes?.length ? { fontes: d.fontes } : {}),
    ...(d.sobre?.length ? { sobre: d.sobre } : {}),
    ...(doJeito(d.jeito) ? { jeito: doJeito(d.jeito) } : {}),
    ...(d.categoriasProprias?.length ? { categoriasProprias: d.categoriasProprias } : {}),
    ...(d.regrasCategoria?.length ? { regrasCategoria: d.regrasCategoria } : {}),
    ...(d.separa ? { separa: { ...d.separa, esperando: undefined } } : {}),
    ...(d.aindaDevo && Object.keys(d.aindaDevo).length ? { aindaDevo: d.aindaDevo } : {}),
  };
}

const num = z.number().finite();
const int = z.number().int();
const mes = z.string().regex(/^\d{4}-\d{2}$/);
const lista = <T extends z.ZodType>(t: T) => z.array(t).optional();

/** O que um arquivo de backup precisa ter para entrar sem estragar os dados (campos a mais passam). */
/** uma hora de verdade: com outra coisa no lugar, as contas do mês não abririam */
const hora = z.string().refine((t) => !Number.isNaN(Date.parse(t)));
const SchemaBackup = z.looseObject({
  app: z.literal("controle-financeiro"),
  months: z.array(z.looseObject({ key: mes, guardado: num.nullable().optional() })),
  incomes: lista(z.looseObject({ id: int, month: mes, descricao: z.string(), valorSistema: num.nullable().optional(), ganhoManual: num.nullable().optional(), valorRecebido: num.nullable().optional() })),
  recurring: lista(z.looseObject({ id: int, conta: z.string(), valor: num, inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), parcelas: int.nullable().optional() })),
  recurringPaid: lista(z.looseObject({ recurringId: int, month: mes, pago: z.boolean(), paidAt: hora.nullable().optional(), soubeEm: hora.optional(), valor: num.optional(), cheia: num.optional(), noCartao: int.optional() })),
  bills: lista(z.looseObject({ id: int, month: mes, conta: z.string(), valor: num, pago: z.boolean().optional(), daSemana: z.object({ rec: int, vezes: int, falta: num.optional() }).optional(), abateu: z.object({ divida: z.string(), valor: num, parcela: z.string().optional() }).optional() })),
  holidays: lista(z.looseObject({ date: z.string(), nome: z.string() })),
  settings: z.looseObject({}).optional(),
  metas: lista(z.looseObject({ id: int })),
  limites: z.record(z.string(), num).optional(),
  saldoDoBanco: z.looseObject({ valor: num, em: z.string().refine((x) => !Number.isNaN(Date.parse(x))) }).optional(),
  historico: z.looseObject({
    meses: z.record(z.string(), z.array(z.string())),
    saldos: z.record(z.string(), z.array(z.looseObject({ d: z.string(), v: num }))),
    periodos: z.record(z.string(), z.array(z.tuple([z.string(), z.string()]))),
    atualizadoEm: z.string(),
  }).optional(),
  mesesAntigos: z.enum(["todos", "media"]).optional(),
  fontes: lista(z.looseObject({ id: z.string(), nome: z.string(), dias: z.array(int), em: z.string() })),
  sobre: lista(z.string()),
  jeito: z.object({ foco: z.object({ tipo: z.enum(FOCOS as [Foco, ...Foco[]]), em: z.string() }).optional(), primeiro: z.enum(BLOCOS as [Bloco, ...Bloco[]]).optional(), esconde: z.array(z.enum(BLOCOS as [Bloco, ...Bloco[]])).optional(), curto: z.literal(true).optional() }).optional(),
  categoriasProprias: lista(z.string().max(40)),
  aindaDevo: z.record(z.string().max(60), z.string().regex(/^(?:\d{4}-\d{2}-\d{2})?$/)).optional(),
  regrasCategoria: lista(z.object({ termo: z.string().max(60), categoria: z.string().max(40), auto: z.literal(true).optional(), tudo: z.literal(true).optional(), nome: z.literal(true).optional() })),
  separa: z.object({ grupos: z.array(z.string().max(40)).max(20), ganhos: z.array(z.object({ nome: z.string().max(60), para: z.string().max(80) })).max(20).optional(), divisao: z.array(z.string().max(40)).max(20).optional(), perguntou: z.array(z.string()).optional(), em: z.string() }).optional(),
});

/** Confere o arquivo antes de importar; o erro diz onde está o problema. */
export function validarBackup(b: unknown): Backup {
  const r = SchemaBackup.safeParse(b);
  if (r.success) return r.data as unknown as Backup;
  const p = r.error.issues[0];
  if (!p?.path.length || p.path[0] === "app") throw new Error("Este arquivo não é um backup do app.");
  throw new Error(`Arquivo de backup inválido (${p.path.join(".")}). Nada foi alterado.`);
}

/** Troca os dados financeiros do documento pelos do backup (mantém notificações, chaves e conexões). */
export function docFromBackup(entrada: Backup, base: Doc): Doc {
  const b = validarBackup(entrada);
  const max = (xs: { id: number }[]) => xs.reduce((m, x) => Math.max(m, x.id), 0);
  const now = new Date().toISOString();
  base.months = b.months.map((m) => ({ key: m.key, guardado: m.guardado ?? null, createdAt: now })).sort((a, c) => a.key.localeCompare(c.key));
  base.incomes = (b.incomes ?? []).map((i) => ({ ...i, auto: Boolean(i.auto), ordem: i.ordem ?? i.id }));
  base.recurring = (b.recurring ?? []).map((r) => ({ ...r, ordem: r.ordem ?? r.id }));
  base.recurringPaid = (b.recurringPaid ?? []).map((p) => ({ ...p, paidAt: p.paidAt ?? null }));
  // a cópia antiga não diz a hora em que cada conta foi paga: não dá para saber o que é de antes do último saldo do banco, e ele segue a conta de sempre
  if (b.recurringPaid?.some((p) => p.pago && !("paidAt" in p))) base.saldos = base.saldos.map(({ jaEra: _, ...s }) => s);
  base.bills = (b.bills ?? []).map((x) => ({ ...x, noCartao: Boolean(x.noCartao), origem: x.origem ?? "planilha", createdAt: x.createdAt ?? now }));
  base.holidays = b.holidays ?? [];
  base.settings = { ...DEFAULT_SETTINGS, ...(b.settings ?? {}) };
  if (Array.isArray(b.metas)) base.metas = b.metas;
  if (b.limites && typeof b.limites === "object") base.limites = b.limites;
  // arquivo de antes dos meses antigos: os que já estão aqui ficam
  if (b.historico) base.historico = b.historico;
  if (b.mesesAntigos) base.mesesAntigos = b.mesesAntigos;
  if (b.fontes) base.fontes = b.fontes;
  if (b.sobre) base.sobre = b.sobre;
  if (b.jeito) base.jeito = { ...(base.jeito?.tema ? { tema: base.jeito.tema } : {}), ...doJeito(b.jeito) };
  // arquivo de antes disso: as que já estão aqui ficam
  if (b.categoriasProprias) base.categoriasProprias = b.categoriasProprias;
  if (b.regrasCategoria) base.regrasCategoria = b.regrasCategoria;
  if (b.separa) base.separa = b.separa;
  // (é das contas do arquivo: as de antes não existem mais)
  base.aindaDevo = b.aindaDevo;
  // o que estava pela metade na conversa era sobre os dados de antes
  base.revisaoExtrato = undefined;
  base.cartaoPendente = undefined;
  base.confirmarVR = undefined;
  base.retornos = undefined;
  base.esperando = undefined;
  // desfazer depois de importar mexeria em dados que já não existem
  for (const a of base.actions ?? []) a.undo = null;
  base.seq = { ...base.seq, income: max(base.incomes), recurring: max(base.recurring), bill: max(base.bills), meta: max(base.metas ?? []) };
  return base;
}
