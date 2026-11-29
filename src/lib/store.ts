// Armazenamento: um documento JSON só, privado.
// Na Vercel fica no Blob (privado, leitura sempre da origem e gravação com ETag para não perder nada).
// No computador (desenvolvimento e testes) fica num arquivo.

import type { AjusteMesesInfo } from "./ajusteMeses";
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
  | { op: "setGuardado"; month: string; value: number | null }
  | { op: "setMetaAtual"; id: number; value: number };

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

/** Chave de acesso (passkey) de um aparelho: entrar com Face ID ou digital. */
export interface Passkey {
  /** ID da credencial (base64url). */
  id: string;
  /** Chave pública COSE (base64url). */
  publicKey: string;
  counter: number;
  transports?: string[];
  /** Nome amigável do aparelho (iPhone, iPad, Android, Mac, Computador). */
  nome: string;
  criadoEm: string;
  usadoEm?: string;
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
  /** ID do seu WhatsApp nesta empresa (BSUID). A Meta pode mandar só ele, sem o número, se você usar nome de usuário. */
  userId?: string;
  /** PIN de 6 dígitos usado para registrar um número próprio na API da Meta. */
  pin?: string;
  /** Quando você mandou a última mensagem (a Meta deixa o app responder à vontade por 24 horas). */
  ultimaEntrada?: string;
  /** Modelo de mensagem aprovado pela Meta para o app puxar conversa fora das 24 horas. */
  modelo?: { nome: string; status: string; checadoEm?: string };
}

export interface AiConfig {
  model: string;
  limitUsd: number;
  periodo: "total" | "mensal";
}

export interface Doc {
  v: 1;
  /** Sobe a cada gravação: serve para nunca trabalhar em cima de uma leitura velha. */
  rev?: number;
  seq: { income: number; recurring: number; bill: number; action: number; meta: number; morar?: number };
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
  lembretes: { modo: ModoLembrete; /** resumos e avisos de contas também pelo WhatsApp */ whatsapp?: boolean };
  /** Conversa com o banqueiro (botão + e WhatsApp), últimas mensagens. */
  conversa: MensagemConversa[];
  /** Tentativas de senha erradas por aparelho/rede (para bloquear chutes). */
  loginFalhas: Record<string, { n: number; desde: number; bloqueadoAte?: number }>;
  /** Faturas do cartão já pagas, pelo mês do vencimento. */
  faturasPagas: Record<string, boolean>;
  /** Plano Morar Só: custos por mês e de uma vez só. */
  morar: MorarConfig;
  /** Conferências com o saldo do banco (as últimas). */
  saldos: ConferenciaSaldo[];
  /** Sugestões que você dispensou (para não aparecerem de novo). */
  sugestoesIgnoradas: string[];
  /** Transcrição de áudio (serviço externo, chave em secrets.sttKey). */
  stt: { provedor: "groq" | "openai" };
  /** Aparelhos que entram com Face ID ou digital. */
  passkeys: Passkey[];
  /** Ajuste único dos meses (o dinheiro conta no mês em que cai na conta). */
  ajusteMeses?: AjusteMesesInfo;
  /** O antigo Morar Só já virou um plano. */
  morarVirouPlano?: boolean;
}

export interface MorarItem {
  id: number;
  nome: string;
  valor: number;
  tipo: "mensal" | "unico";
}

export interface MorarConfig {
  itens: MorarItem[];
  /** Quantos meses do custo novo guardar antes de mudar (além do custo de uma vez). */
  mesesFolga: number;
}

export interface ConferenciaSaldo {
  em: string;
  saldo: number;
  /** Totais do app no momento da conferência (para comparar com a próxima). */
  recebido: number;
  pago: number;
  guardado: number;
  /** Diferença encontrada nesta conferência (null na primeira) e se já foi lançada. */
  diferenca?: number | null;
  lancada?: boolean;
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
    faturasPagas: {},
    morar: { itens: [], mesesFolga: 6 },
    saldos: [],
    sugestoesIgnoradas: [],
    stt: { provedor: "groq" },
    passkeys: [],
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
    faturasPagas: { ...(d.faturasPagas ?? {}) },
    morar: { ...base.morar, ...(d.morar ?? {}), itens: Array.isArray(d.morar?.itens) ? d.morar!.itens : [] },
    saldos: Array.isArray(d.saldos) ? d.saldos : [],
    sugestoesIgnoradas: Array.isArray(d.sugestoesIgnoradas) ? d.sugestoesIgnoradas : [],
    stt: { ...base.stt, ...(d.stt ?? {}) },
    passkeys: Array.isArray(d.passkeys) ? d.passkeys : [],
  } as Doc;
}

export class Conflict extends Error {}

interface Driver {
  name: string;
  read(): Promise<{ text: string | null; etag: string | null }>;
  /** Grava e devolve a etag nova (quando o driver souber). */
  write(text: string, etag: string | null): Promise<string | null>;
  backup?(name: string, text: string): Promise<void>;
}

const BLOB_PATH = "controle/dados.json";
/** Última gravação feita por esta instância (para não confiar numa leitura atrasada). */
let ultimaGravacao: { rev: number; text: string; etag: string } | null = null;
let fileLock: Promise<unknown> = Promise.resolve();

function blobDriver(): Driver {
  return {
    name: "blob",
    async read() {
      const { get, head, BlobNotFoundError } = await import("@vercel/blob");
      // A etag vem do head() (a mesma que o put() entende); o conteúdo vem do get() direto da origem.
      // Se o conteúdo vier mais velho que a etag, lê de novo.
      for (let i = 0; i < 4; i++) {
        let meta;
        try {
          meta = await head(BLOB_PATH);
        } catch (e) {
          if (e instanceof BlobNotFoundError) return { text: null, etag: null };
          throw e;
        }
        const r = await get(BLOB_PATH, {
          access: "private",
          useCache: false,
          abortSignal: new AbortController().signal,
          headers: { "x-leitura": crypto.randomUUID() },
        });
        if (!r || r.statusCode !== 200 || !r.stream) return { text: null, etag: null };
        const text = await new Response(r.stream).text();
        const atrasado = r.blob.uploadedAt.getTime() + 1000 < meta.uploadedAt.getTime();
        if (!atrasado) return { text, etag: meta.etag };
        await new Promise((res) => setTimeout(res, 300 * (i + 1)));
      }
      throw new Conflict("leitura atrasada");
    },
    async write(text, etag) {
      const { put, BlobPreconditionFailedError } = await import("@vercel/blob");
      try {
        const res = await put(BLOB_PATH, text, {
          access: "private",
          contentType: "application/json",
          allowOverwrite: true,
          cacheControlMaxAge: 60,
          ...(etag ? { ifMatch: etag } : {}),
        });
        return res.etag || null;
      } catch (e) {
        if (!(e instanceof BlobPreconditionFailedError) || !etag) throw e;
        // Conflito de verdade só se a etag mudou desde a leitura. Se não mudou, a recusa foi
        // da comparação (formato da etag): grava sem a condição, o app tem um usuário só.
        const { head } = await import("@vercel/blob");
        const agora = await head(BLOB_PATH).catch(() => null);
        if (!agora || agora.etag !== etag) throw new Conflict("alterado por outra requisição");
        console.warn("[dados] ifMatch recusado com a etag atual; gravando sem condição");
        const res = await put(BLOB_PATH, text, { access: "private", contentType: "application/json", allowOverwrite: true, cacheControlMaxAge: 60 });
        return res.etag || null;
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
        return sha(text);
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
  const doc = normalize(r.text ? (JSON.parse(r.text) as Doc) : null);
  // leitura mais velha do que a última gravação desta instância: usa a gravação
  if (ultimaGravacao && ultimaGravacao.rev > (doc.rev ?? 0)) return normalize(JSON.parse(ultimaGravacao.text) as Doc);
  return doc;
}

/**
 * Lê, altera e grava. Se outra requisição gravou no meio, lê de novo e repete
 * (por isso `fn` não pode ter efeitos fora do documento).
 */
export async function mutate<T>(fn: (doc: Doc) => T | Promise<T>): Promise<T> {
  const d = driver();
  for (let tentativa = 0; tentativa < 8; tentativa++) {
    let r = await d.read();
    let doc = normalize(r.text ? (JSON.parse(r.text) as Doc) : null);
    // Se a leitura veio mais velha do que o que esta instância acabou de gravar, usa a gravação
    if (ultimaGravacao && ultimaGravacao.rev > (doc.rev ?? 0)) {
      r = { text: ultimaGravacao.text, etag: ultimaGravacao.etag };
      doc = normalize(JSON.parse(ultimaGravacao.text) as Doc);
    }
    if (!r.text) doc = (await seedIfEmpty(null)) ?? doc;
    const out = await fn(doc);
    doc.rev = (doc.rev ?? 0) + 1;
    const text = JSON.stringify(doc);
    try {
      const etag = await d.write(text, r.etag);
      ultimaGravacao = etag ? { rev: doc.rev, text, etag } : null;
      return out;
    } catch (e) {
      if (e instanceof Conflict) {
        ultimaGravacao = null;
        await new Promise((res) => setTimeout(res, 150 * (tentativa + 1) + Math.random() * 250));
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
  doc.seq[k] = (doc.seq[k] ?? 0) + 1;
  return doc.seq[k] as number;
}

export function trimTail<T>(arr: T[], max: number): T[] {
  return arr.length > max ? arr.slice(arr.length - max) : arr;
}
