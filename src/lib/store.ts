// Armazenamento: um documento JSON só, privado.
// Na Vercel fica no Blob (privado, leitura sempre da origem e gravação com ETag para não perder nada).
// No computador (desenvolvimento e testes) fica num arquivo.

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Bill, Income, MonthRow, Recurring, RecurringPaid, Settings } from "./finance";
import { DEFAULT_SETTINGS } from "./finance";
import type { Meta } from "./plano";

export type UndoOp =
  | { op: "deleteBill"; id: number }
  | { op: "restoreBill"; row: Bill }
  | { op: "deleteIncome"; id: number }
  | { op: "restoreIncome"; row: Income }
  | { op: "setRecurringPaid"; recurringId: number; month: string; pago: boolean }
  | { op: "setGuardado"; month: string; value: number | null };

export interface ActionLog {
  id: number;
  source: string;
  summary: string;
  undo: UndoOp[] | null;
  undone: boolean;
  createdAt: string;
}

export interface PushSub {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: string;
}

export interface WhatsappConfig {
  phoneNumberId?: string;
  wabaId?: string;
  appId?: string;
  allowedNumber?: string;
  verifyToken?: string;
  displayNumber?: string;
  webhookOk?: boolean;
  checkedAt?: string;
  /** O número exato do seu WhatsApp como a Meta manda (no Brasil pode vir sem o 9). */
  waId?: string;
}

export interface AiConfig {
  model: string;
  limitUsd: number;
  periodo: "total" | "mensal";
}

export interface Doc {
  v: 1;
  seq: { income: number; recurring: number; bill: number; action: number; meta: number };
  months: (MonthRow & { createdAt?: string })[];
  incomes: Income[];
  recurring: Recurring[];
  recurringPaid: (RecurringPaid & { paidAt?: string | null })[];
  bills: Bill[];
  holidays: { date: string; nome: string }[];
  settings: Settings;
  push: PushSub[];
  actions: ActionLog[];
  waSeen: string[];
  sent: string[];
  secrets: Record<string, string>;
  whatsapp: WhatsappConfig;
  ai: AiConfig;
  aiUsage: { totalUsd: number; byMonth: Record<string, number>; calls: number; lastAt?: string; avisos: string[] };
  theme?: string;
  /** Metas do Plano (ex.: morar só). */
  metas: Meta[];
  /** Limite por mês de cada categoria de gasto. */
  limites: Record<string, number>;
  /** Quantas vezes você atualizou por dia (para os lembretes). */
  atividade: { dias: Record<string, number>; ultima?: string; /** dia em que mandou "nada hoje" */ nadaEm?: string };
  lembretes: { modo: ModoLembrete };
  /** Conversa com o banqueiro (botão + e WhatsApp), últimas mensagens. */
  conversa: MensagemConversa[];
  /** Tentativas de senha erradas por aparelho/rede (para bloquear chutes). */
  loginFalhas: Record<string, { n: number; desde: number; bloqueadoAte?: number }>;
}

export interface MensagemConversa {
  de: "voce" | "banqueiro";
  texto: string;
  at: string;
  via: "app" | "whatsapp";
  claude?: boolean;
}

export type ModoLembrete = "2h" | "3x" | "off";

export const DEFAULT_AI: AiConfig = { model: "claude-opus-5-5", limitUsd: 20, periodo: "total" };

export function emptyDoc(): Doc {
  return {
    v: 1,
    seq: { income: 0, recurring: 0, bill: 0, action: 0, meta: 0 },
    months: [],
    incomes: [],
    recurring: [],
    recurringPaid: [],
    bills: [],
    holidays: [],
    settings: { ...DEFAULT_SETTINGS },
    push: [],
    actions: [],
    waSeen: [],
    sent: [],
    secrets: {},
    whatsapp: {},
    ai: { ...DEFAULT_AI },
    aiUsage: { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] },
    metas: [],
    limites: {},
    atividade: { dias: {} },
    lembretes: { modo: "2h" },
    conversa: [],
    loginFalhas: {},
  };
}

/** Completa documentos antigos com os campos novos. */
function normalize(d: Partial<Doc> | null): Doc {
  const base = emptyDoc();
  if (!d) return base;
  return {
    ...base,
    ...d,
    seq: { ...base.seq, ...(d.seq ?? {}) },
    settings: { ...base.settings, ...(d.settings ?? {}) },
    whatsapp: { ...(d.whatsapp ?? {}) },
    ai: { ...base.ai, ...(d.ai ?? {}) },
    aiUsage: { ...base.aiUsage, ...(d.aiUsage ?? {}) },
    metas: Array.isArray(d.metas) ? d.metas : [],
    limites: { ...(d.limites ?? {}) },
    atividade: { dias: { ...(d.atividade?.dias ?? {}) }, ultima: d.atividade?.ultima, nadaEm: d.atividade?.nadaEm },
    lembretes: { ...base.lembretes, ...(d.lembretes ?? {}) },
    conversa: Array.isArray(d.conversa) ? d.conversa : [],
    loginFalhas: { ...(d.loginFalhas ?? {}) },
  } as Doc;
}

export class Conflict extends Error {}

interface Driver {
  name: string;
  read(): Promise<{ text: string | null; etag: string | null }>;
  write(text: string, etag: string | null): Promise<void>;
  backup?(name: string, text: string): Promise<void>;
}

const BLOB_PATH = "controle/dados.json";
let fileLock: Promise<unknown> = Promise.resolve();

function blobDriver(): Driver {
  return {
    name: "blob",
    async read() {
      const { get } = await import("@vercel/blob");
      const r = await get(BLOB_PATH, { access: "private", useCache: false });
      if (!r || r.statusCode !== 200 || !r.stream) return { text: null, etag: null };
      return { text: await new Response(r.stream).text(), etag: r.blob.etag };
    },
    async write(text, etag) {
      const { put, BlobPreconditionFailedError } = await import("@vercel/blob");
      try {
        await put(BLOB_PATH, text, {
          access: "private",
          contentType: "application/json",
          allowOverwrite: true,
          cacheControlMaxAge: 60,
          ...(etag ? { ifMatch: etag } : {}),
        });
      } catch (e) {
        if (e instanceof BlobPreconditionFailedError) throw new Conflict("alterado por outra requisição");
        throw e;
      }
    },
    async backup(name, text) {
      const { put } = await import("@vercel/blob");
      await put(`controle/backups/${name}.json`, text, { access: "private", contentType: "application/json", allowOverwrite: true, ttlDays: 120 });
    },
  };
}

function fileDriver(): Driver {
  const file = path.resolve(process.env.DATA_FILE || ".data/dados.json");
  const sha = (t: string) => crypto.createHash("sha1").update(t).digest("hex");
  return {
    name: "arquivo",
    async read() {
      try {
        const text = await fs.readFile(file, "utf8");
        return { text, etag: sha(text) };
      } catch {
        return { text: null, etag: null };
      }
    },
    async write(text, etag) {
      // trava simples dentro do processo: comparar e gravar sem ninguém no meio
      const run = fileLock.then(async () => {
        const cur = await this.read();
        if (cur.etag && etag !== cur.etag) throw new Conflict("arquivo alterado");
        await fs.mkdir(path.dirname(file), { recursive: true });
        const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
        await fs.writeFile(tmp, text);
        await fs.rename(tmp, file);
      });
      fileLock = run.catch(() => {});
      return run;
    },
    async backup(name, text) {
      const dir = path.join(path.dirname(file), "backups");
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, `${name}.json`), text);
    },
  };
}

function driver(): Driver {
  const useBlob = process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID;
  return useBlob && process.env.STORAGE !== "arquivo" ? blobDriver() : fileDriver();
}

export function storageName(): string {
  return driver().name;
}

async function seedIfEmpty(text: string | null): Promise<Doc | null> {
  if (text) return null;
  const seed = process.env.DADOS_INICIAIS;
  if (!seed) return null;
  try {
    const json = seed.trim().startsWith("{") ? seed : Buffer.from(seed, "base64").toString("utf8");
    const { docFromBackup } = await import("./backup");
    return docFromBackup(JSON.parse(json), emptyDoc());
  } catch (e) {
    console.error("[dados] DADOS_INICIAIS inválido:", e);
    return null;
  }
}

/** Lê o documento atual. */
export async function readDoc(): Promise<Doc> {
  const r = await driver().read();
  if (!r.text && process.env.DADOS_INICIAIS) return mutate((d) => d);
  return normalize(r.text ? (JSON.parse(r.text) as Doc) : null);
}

/**
 * Lê, altera e grava. Se outra requisição gravou no meio, lê de novo e repete
 * (por isso `fn` não pode ter efeitos fora do documento).
 */
export async function mutate<T>(fn: (doc: Doc) => T | Promise<T>): Promise<T> {
  const d = driver();
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const r = await d.read();
    let doc = normalize(r.text ? (JSON.parse(r.text) as Doc) : null);
    if (!r.text) doc = (await seedIfEmpty(null)) ?? doc;
    const out = await fn(doc);
    try {
      await d.write(JSON.stringify(doc), r.etag);
      return out;
    } catch (e) {
      if (e instanceof Conflict) {
        await new Promise((res) => setTimeout(res, 80 + Math.random() * 250));
        continue;
      }
      throw e;
    }
  }
  throw new Error("Não consegui salvar: muitas alterações ao mesmo tempo. Tente de novo.");
}

export async function backupDoc(name: string): Promise<void> {
  const d = driver();
  const r = await d.read();
  if (r.text && d.backup) await d.backup(name, r.text);
}

export function nextId(doc: Doc, k: keyof Doc["seq"]): number {
  doc.seq[k] += 1;
  return doc.seq[k];
}

export function trimTail<T>(arr: T[], max: number): T[] {
  return arr.length > max ? arr.slice(arr.length - max) : arr;
}
