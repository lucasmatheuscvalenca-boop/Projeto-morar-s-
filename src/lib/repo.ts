import type { PoolClient } from "pg";
import { q, tx } from "./db";
import { addMonths, isMonthKey, monthKeyOf, monthName, todayISO } from "./dates";
import {
  computeAll, DEFAULT_SETTINGS, type Bill, type Computed, type Dataset, type Income, type MonthRow,
  type Recurring, type RecurringPaid, type Settings,
} from "./finance";

// ───────────────────────── leitura ─────────────────────────

type Row = Record<string, any>;

const toIncome = (r: Row): Income => ({
  id: r.id, month: r.month, descricao: r.descricao, tipo: r.tipo, valorSistema: r.valor_sistema,
  ganhoManual: r.ganho_manual, status: r.status, valorRecebido: r.valor_recebido, obs: r.obs,
  auto: r.auto, ordem: r.ordem,
});
const toRecurring = (r: Row): Recurring => ({
  id: r.id, conta: r.conta, valor: r.valor, inicio: r.inicio, parcelas: r.parcelas, tipo: r.tipo, dia: r.dia, ordem: r.ordem,
});
const toBill = (r: Row): Bill => ({
  id: r.id, month: r.month, conta: r.conta, tipo: r.tipo, dia: r.dia, valor: r.valor, pago: r.pago,
  noCartao: r.no_cartao, origem: r.origem, createdAt: new Date(r.created_at).toISOString(),
});

export async function loadSettings(): Promise<Settings> {
  const rows = await q<{ value: Partial<Settings> }>("select value from settings where key = 'config'");
  return { ...DEFAULT_SETTINGS, ...(rows[0]?.value ?? {}) };
}

export async function saveSettings(s: Settings): Promise<void> {
  await q("insert into settings(key, value) values ('config', $1) on conflict (key) do update set value = excluded.value", [JSON.stringify(s)]);
}

export async function loadDataset(): Promise<Dataset> {
  const [months, incomes, recurring, paid, bills, holidays, settings] = await Promise.all([
    q("select key, guardado from months order by key"),
    q("select * from incomes order by month, ordem, id"),
    q("select * from recurring order by ordem, id"),
    q("select recurring_id, month, pago from recurring_paid"),
    q("select * from bills order by month, created_at, id"),
    q("select date, nome from holidays order by date"),
    loadSettings(),
  ]);
  return {
    months: months.map((m) => ({ key: m.key, guardado: m.guardado }) as MonthRow),
    incomes: incomes.map(toIncome),
    recurring: recurring.map(toRecurring),
    recurringPaid: paid.map((p) => ({ recurringId: p.recurring_id, month: p.month, pago: p.pago }) as RecurringPaid),
    bills: bills.map(toBill),
    holidays: holidays.map((h) => ({ date: h.date, nome: h.nome })),
    settings,
  };
}

/** Garante que o mês de hoje existe e devolve tudo calculado. */
export async function getComputed(today: string = todayISO()): Promise<{ ds: Dataset; c: Computed }> {
  await ensureMonth(monthKeyOf(today));
  const ds = await loadDataset();
  return { ds, c: computeAll(ds, today) };
}

// ───────────────────────── meses ─────────────────────────

async function createMonth(c: PoolClient, key: string): Promise<void> {
  const prev = await c.query("select key from months where key < $1 order by key desc limit 1", [key]);
  await c.query("insert into months(key) values ($1) on conflict do nothing", [key]);
  const prevKey = addMonths(key, -1);
  await c.query(
    `insert into incomes(month, descricao, tipo, status, obs, auto, ordem) values ($1, 'Saldo do mês anterior', 'Saldo anterior', 'Pendente', $2, true, 0)`,
    [key, `Automático: o que ficar a receber em ${monthName(prevKey).toLowerCase()} depois do dia 15.`],
  );
  if (prev.rows[0]) {
    // Repete os ganhos fixos do último mês, como "Pendente"
    await c.query(
      `insert into incomes(month, descricao, tipo, valor_sistema, ganho_manual, status, obs, auto, ordem)
       select $1, descricao, tipo, valor_sistema, ganho_manual, 'Pendente', null, false, ordem
       from incomes where month = $2 and tipo = 'Fixo' and not auto order by ordem, id`,
      [key, prev.rows[0].key],
    );
  }
}

/** Cria o mês (e os meses que faltam até ele) usando o último mês como modelo. */
export async function ensureMonth(key: string): Promise<void> {
  if (!isMonthKey(key)) throw new Error(`mês inválido: ${key}`);
  const exists = await q("select 1 from months where key = $1", [key]);
  if (exists.length) return;
  await tx(async (c) => {
    await c.query("lock table months in share row exclusive mode");
    const again = await c.query("select 1 from months where key = $1", [key]);
    if (again.rows.length) return;
    const last = await c.query("select max(key) as k from months where key < $1", [key]);
    const start = last.rows[0]?.k ? addMonths(last.rows[0].k, 1) : key;
    for (let k = start; k <= key; k = addMonths(k, 1)) {
      const has = await c.query("select 1 from months where key = $1", [k]);
      if (!has.rows.length) await createMonth(c, k);
    }
  });
}

// ───────────────────────── desfazer ─────────────────────────

export type UndoOp =
  | { op: "deleteBill"; id: number }
  | { op: "restoreBill"; row: Bill }
  | { op: "deleteIncome"; id: number }
  | { op: "restoreIncome"; row: Income }
  | { op: "setRecurringPaid"; recurringId: number; month: string; pago: boolean }
  | { op: "setGuardado"; month: string; value: number | null };

async function getBill(id: number): Promise<Bill | null> {
  const r = await q("select * from bills where id = $1", [id]);
  return r[0] ? toBill(r[0]) : null;
}
async function getIncome(id: number): Promise<Income | null> {
  const r = await q("select * from incomes where id = $1", [id]);
  return r[0] ? toIncome(r[0]) : null;
}

async function upsertBillRow(b: Bill) {
  await q(
    `insert into bills(id, month, conta, tipo, dia, valor, pago, no_cartao, origem, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (id) do update set month=excluded.month, conta=excluded.conta, tipo=excluded.tipo, dia=excluded.dia,
       valor=excluded.valor, pago=excluded.pago, no_cartao=excluded.no_cartao, origem=excluded.origem`,
    [b.id, b.month, b.conta, b.tipo, b.dia, b.valor, b.pago, b.noCartao, b.origem, b.createdAt],
  );
}
async function upsertIncomeRow(i: Income) {
  await q(
    `insert into incomes(id, month, descricao, tipo, valor_sistema, ganho_manual, status, valor_recebido, obs, auto, ordem)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     on conflict (id) do update set month=excluded.month, descricao=excluded.descricao, tipo=excluded.tipo,
       valor_sistema=excluded.valor_sistema, ganho_manual=excluded.ganho_manual, status=excluded.status,
       valor_recebido=excluded.valor_recebido, obs=excluded.obs, auto=excluded.auto, ordem=excluded.ordem`,
    [i.id, i.month, i.descricao, i.tipo, i.valorSistema, i.ganhoManual, i.status, i.valorRecebido, i.obs, i.auto, i.ordem],
  );
}

async function applyUndo(op: UndoOp) {
  switch (op.op) {
    case "deleteBill":
      return q("delete from bills where id = $1", [op.id]);
    case "restoreBill":
      return upsertBillRow(op.row);
    case "deleteIncome":
      return q("delete from incomes where id = $1", [op.id]);
    case "restoreIncome":
      return upsertIncomeRow(op.row);
    case "setRecurringPaid":
      return setRecurringPaid(op.recurringId, op.month, op.pago);
    case "setGuardado":
      return q("update months set guardado = $2 where key = $1", [op.month, op.value]);
  }
}

export async function logAction(source: string, summary: string, undo: UndoOp[]): Promise<void> {
  await q("insert into action_log(source, summary, undo) values ($1, $2, $3)", [source, summary, JSON.stringify(undo)]);
}

export async function undoLast(): Promise<string | null> {
  const rows = await q("select id, summary, undo from action_log where not undone and undo is not null order by id desc limit 1");
  if (!rows[0]) return null;
  const ops = (rows[0].undo as UndoOp[]) ?? [];
  for (const op of [...ops].reverse()) await applyUndo(op);
  await q("update action_log set undone = true where id = $1", [rows[0].id]);
  return rows[0].summary as string;
}

export async function recentActions(limit = 15) {
  return q<{ id: number; source: string; summary: string; undone: boolean; created_at: string }>(
    "select id, source, summary, undone, created_at from action_log order by id desc limit $1",
    [limit],
  );
}

// ───────────────────────── contas avulsas e gastos ─────────────────────────

export interface NewBill {
  month: string;
  conta: string;
  tipo?: "Fixa" | "Variável";
  dia?: number | null;
  valor: number;
  pago?: boolean;
  noCartao?: boolean;
  origem?: string;
}

export async function addBill(b: NewBill): Promise<{ id: number; undo: UndoOp[] }> {
  await ensureMonth(b.month);
  const r = await q<{ id: number }>(
    `insert into bills(month, conta, tipo, dia, valor, pago, no_cartao, origem) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [b.month, b.conta, b.tipo ?? "Variável", b.dia ?? null, b.valor, b.pago ?? false, b.noCartao ?? false, b.origem ?? "app"],
  );
  return { id: r[0].id, undo: [{ op: "deleteBill", id: r[0].id }] };
}

export async function updateBill(id: number, patch: Partial<Omit<Bill, "id" | "createdAt">>): Promise<UndoOp[]> {
  const prev = await getBill(id);
  if (!prev) return [];
  const next = { ...prev, ...patch };
  if (next.month !== prev.month) await ensureMonth(next.month);
  await upsertBillRow(next);
  return [{ op: "restoreBill", row: prev }];
}

export async function deleteBill(id: number): Promise<UndoOp[]> {
  const prev = await getBill(id);
  if (!prev) return [];
  await q("delete from bills where id = $1", [id]);
  return [{ op: "restoreBill", row: prev }];
}

// ───────────────────────── parcelas e contas fixas ─────────────────────────

export async function setRecurringPaid(recurringId: number, month: string, pago: boolean): Promise<UndoOp[]> {
  const prev = await q("select pago from recurring_paid where recurring_id = $1 and month = $2", [recurringId, month]);
  await q(
    `insert into recurring_paid(recurring_id, month, pago, paid_at) values ($1,$2,$3, case when $3 then now() end)
     on conflict (recurring_id, month) do update set pago = excluded.pago, paid_at = excluded.paid_at`,
    [recurringId, month, pago],
  );
  return [{ op: "setRecurringPaid", recurringId, month, pago: prev[0]?.pago ?? false }];
}

export async function saveRecurring(r: Omit<Recurring, "id" | "ordem"> & { id?: number }): Promise<void> {
  if (r.id) {
    await q("update recurring set conta=$2, valor=$3, inicio=$4, parcelas=$5, tipo=$6, dia=$7 where id=$1", [
      r.id, r.conta, r.valor, r.inicio, r.parcelas, r.tipo, r.dia,
    ]);
  } else {
    await q(
      "insert into recurring(conta, valor, inicio, parcelas, tipo, dia, ordem) values ($1,$2,$3,$4,$5,$6,(select coalesce(max(ordem),0)+1 from recurring))",
      [r.conta, r.valor, r.inicio, r.parcelas, r.tipo, r.dia],
    );
  }
}

export async function deleteRecurring(id: number): Promise<void> {
  await q("delete from recurring where id = $1", [id]);
}

// ───────────────────────── ganhos ─────────────────────────

export async function addIncome(i: Omit<Income, "id" | "ordem" | "auto"> & { auto?: boolean }): Promise<{ id: number; undo: UndoOp[] }> {
  await ensureMonth(i.month);
  const r = await q<{ id: number }>(
    `insert into incomes(month, descricao, tipo, valor_sistema, ganho_manual, status, valor_recebido, obs, auto, ordem)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,(select coalesce(max(ordem),0)+1 from incomes where month=$1)) returning id`,
    [i.month, i.descricao, i.tipo, i.valorSistema, i.ganhoManual, i.status, i.valorRecebido, i.obs, i.auto ?? false],
  );
  return { id: r[0].id, undo: [{ op: "deleteIncome", id: r[0].id }] };
}

export async function updateIncome(id: number, patch: Partial<Omit<Income, "id">>): Promise<UndoOp[]> {
  const prev = await getIncome(id);
  if (!prev) return [];
  await upsertIncomeRow({ ...prev, ...patch });
  return [{ op: "restoreIncome", row: prev }];
}

export async function deleteIncome(id: number): Promise<UndoOp[]> {
  const prev = await getIncome(id);
  if (!prev) return [];
  await q("delete from incomes where id = $1", [id]);
  return [{ op: "restoreIncome", row: prev }];
}

// ───────────────────────── guardado ─────────────────────────

export async function setGuardado(month: string, value: number | null): Promise<UndoOp[]> {
  await ensureMonth(month);
  const prev = await q("select guardado from months where key = $1", [month]);
  await q("update months set guardado = $2 where key = $1", [month, value]);
  return [{ op: "setGuardado", month, value: prev[0]?.guardado ?? null }];
}

// ───────────────────────── feriados ─────────────────────────

export async function addHoliday(date: string, nome: string) {
  await q("insert into holidays(date, nome) values ($1,$2) on conflict (date) do update set nome = excluded.nome", [date, nome]);
}
export async function deleteHoliday(date: string) {
  await q("delete from holidays where date = $1", [date]);
}

// ───────────────────────── backup ─────────────────────────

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
}

export async function exportBackup(): Promise<Backup> {
  const ds = await loadDataset();
  return { app: "controle-financeiro", versao: 1, exportadoEm: new Date().toISOString(), ...ds };
}

export async function importBackup(b: Backup): Promise<void> {
  if (b?.app !== "controle-financeiro" || !Array.isArray(b.months)) throw new Error("Arquivo de backup inválido");
  await tx(async (c) => {
    for (const t of ["recurring_paid", "bills", "incomes", "recurring", "months", "holidays"]) await c.query(`delete from ${t}`);
    for (const m of b.months) await c.query("insert into months(key, guardado) values ($1,$2)", [m.key, m.guardado]);
    for (const i of b.incomes)
      await c.query(
        `insert into incomes(id, month, descricao, tipo, valor_sistema, ganho_manual, status, valor_recebido, obs, auto, ordem)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [i.id, i.month, i.descricao, i.tipo, i.valorSistema, i.ganhoManual, i.status, i.valorRecebido, i.obs, i.auto, i.ordem],
      );
    for (const r of b.recurring)
      await c.query("insert into recurring(id, conta, valor, inicio, parcelas, tipo, dia, ordem) values ($1,$2,$3,$4,$5,$6,$7,$8)", [
        r.id, r.conta, r.valor, r.inicio, r.parcelas, r.tipo, r.dia, r.ordem,
      ]);
    for (const p of b.recurringPaid)
      await c.query("insert into recurring_paid(recurring_id, month, pago) values ($1,$2,$3)", [p.recurringId, p.month, p.pago]);
    for (const x of b.bills)
      await c.query(
        "insert into bills(id, month, conta, tipo, dia, valor, pago, no_cartao, origem, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [x.id, x.month, x.conta, x.tipo, x.dia, x.valor, x.pago, x.noCartao ?? false, x.origem ?? "planilha", x.createdAt ?? new Date().toISOString()],
      );
    for (const h of b.holidays ?? []) await c.query("insert into holidays(date, nome) values ($1,$2)", [h.date, h.nome]);
    if (b.settings)
      await c.query("insert into settings(key, value) values ('config', $1) on conflict (key) do update set value = excluded.value", [
        JSON.stringify({ ...DEFAULT_SETTINGS, ...b.settings }),
      ]);
    for (const t of ["incomes", "recurring", "bills"])
      await c.query(`select setval(pg_get_serial_sequence('${t}', 'id'), coalesce((select max(id) from ${t}), 0) + 1, false)`);
  });
}
