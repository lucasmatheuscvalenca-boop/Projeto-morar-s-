import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

// numeric → number, date → "AAAA-MM-DD" (sem fuso), bigint → number
types.setTypeParser(1700, (v) => (v == null ? null : parseFloat(v)));
types.setTypeParser(1082, (v) => v);
types.setTypeParser(20, (v) => (v == null ? null : parseInt(v, 10)));

const g = globalThis as unknown as { __pool?: Pool; __ready?: Promise<void> };

function pool(): Pool {
  if (!g.__pool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("DATABASE_URL não configurada");
    const local = /localhost|127\.0\.0\.1|\/tmp|host=\//.test(url);
    g.__pool = new Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10_000,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
  }
  return g.__pool;
}

const SCHEMA = `
create table if not exists months (
  key text primary key,
  guardado numeric(12,2),
  created_at timestamptz not null default now()
);
create table if not exists incomes (
  id serial primary key,
  month text not null references months(key) on delete cascade,
  descricao text not null,
  tipo text not null,
  valor_sistema numeric(12,2),
  ganho_manual numeric(12,2),
  status text not null default 'Pendente',
  valor_recebido numeric(12,2),
  obs text,
  auto boolean not null default false,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists recurring (
  id serial primary key,
  conta text not null,
  valor numeric(12,2) not null,
  inicio date not null,
  parcelas int,
  tipo text not null default 'Parcela',
  dia int,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists recurring_paid (
  recurring_id int not null references recurring(id) on delete cascade,
  month text not null,
  pago boolean not null default false,
  paid_at timestamptz,
  primary key (recurring_id, month)
);
create table if not exists bills (
  id serial primary key,
  month text not null references months(key) on delete cascade,
  conta text not null,
  tipo text not null default 'Variável',
  dia int,
  valor numeric(12,2) not null,
  pago boolean not null default false,
  no_cartao boolean not null default false,
  origem text not null default 'app',
  created_at timestamptz not null default now()
);
create index if not exists bills_month_idx on bills(month);
create index if not exists incomes_month_idx on incomes(month);
create table if not exists holidays (
  date date primary key,
  nome text not null
);
create table if not exists settings (
  key text primary key,
  value jsonb not null
);
create table if not exists push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create table if not exists action_log (
  id serial primary key,
  source text not null,
  summary text not null,
  undo jsonb,
  undone boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists wa_messages (
  id text primary key,
  sender text,
  body text,
  created_at timestamptz not null default now()
);
create table if not exists notifications_sent (
  key text primary key,
  sent_at timestamptz not null default now()
);
`;

async function init(): Promise<void> {
  await pool().query(SCHEMA);
}

/** Cria as tabelas uma vez por instância. */
export function ready(): Promise<void> {
  if (!g.__ready) {
    g.__ready = init().catch((e) => {
      g.__ready = undefined;
      throw e;
    });
  }
  return g.__ready;
}

export async function q<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  await ready();
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const c = await pool().connect();
  try {
    await c.query("begin");
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}
