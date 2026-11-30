// WhatsApp Cloud API (Meta).
import crypto from "node:crypto";
import type { WaEffective } from "./config";
import { registrarErro } from "./erros";

const GRAPH = "https://graph.facebook.com";

/** Confere a assinatura X-Hub-Signature-256 que a Meta manda em cada webhook. */
export function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const got = header.slice(7);
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

const digits = (s: string) => s.replace(/\D/g, "");

/**
 * Compara números aceitando o "9" extra dos celulares brasileiros
 * (a Meta às vezes manda 55 81 9xxxx-xxxx e às vezes 55 81 xxxx-xxxx).
 */
export function sameNumber(a: string, b: string): boolean {
  const x = digits(a);
  const y = digits(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const br = (n: string) => (n.startsWith("55") && (n.length === 12 || n.length === 13) ? { ddd: n.slice(2, 4), tail: n.slice(-8) } : null);
  const bx = br(x);
  const by = br(y);
  return Boolean(bx && by && bx.ddd === by.ddd && bx.tail === by.tail);
}

export function normalizeBR(n: string): string {
  let d = digits(n);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d;
}

export interface IncomingMessage {
  id: string;
  /** Número de quem mandou; pode vir vazio quando a Meta manda só o ID (BSUID). */
  from: string;
  userId?: string;
  type: string;
  text: string;
  /** Foto, documento ou áudio: o id para baixar na Meta. */
  media?: { id: string; mime: string };
}

export function extractMessages(payload: any): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const m of change?.value?.messages ?? []) {
        let text = "";
        if (m.type === "text") text = m.text?.body ?? "";
        else if (m.type === "button") text = m.button?.text ?? "";
        else if (m.type === "interactive") text = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "";
        else if (m.type === "image" || m.type === "document") text = m[m.type]?.caption ?? "";
        const md = m.type === "image" || m.type === "document" || m.type === "audio" ? m[m.type] : null;
        const media = md?.id ? { id: String(md.id), mime: String(md.mime_type ?? "") } : undefined;
        out.push({ id: String(m.id), from: m.from ? String(m.from) : "", userId: m.user_id ? String(m.user_id) : undefined, type: String(m.type), text, ...(media ? { media } : {}) });
      }
    }
  }
  return out;
}

/** Situação das mensagens que o app mandou (entregue, lida, falhou), para o registro do servidor. */
export function extractStatuses(payload: any): { status: string; erro: string | null }[] {
  const out: { status: string; erro: string | null }[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const s of change?.value?.statuses ?? []) {
        const e = s?.errors?.[0];
        out.push({ status: String(s?.status ?? "?"), erro: e ? `(#${e.code}) ${e.title ?? ""} ${e.error_data?.details ?? e.message ?? ""}`.trim() : null });
      }
    }
  }
  return out;
}

async function graph(cfg: WaEffective, pathPart: string, init: { method?: string; body?: unknown; query?: Record<string, string>; token?: string } = {}) {
  const url = new URL(`${GRAPH}/${cfg.apiVersion}/${pathPart}`);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v);
  const token = init.token ?? cfg.token;
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.error_user_msg || json?.error?.message || `erro ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

/** Número brasileiro com e sem o 9 depois do DDD (a Meta às vezes usa um, às vezes o outro). */
export function variantesBR(n: string): string[] {
  const d = digits(n);
  if (d.startsWith("55") && d.length === 12) return [d, `${d.slice(0, 4)}9${d.slice(4)}`];
  if (d.startsWith("55") && d.length === 13 && d[4] === "9") return [d, `${d.slice(0, 4)}${d.slice(5)}`];
  return [d];
}

export async function sendText(cfg: WaEffective, to: string, text: string): Promise<void> {
  if (!cfg.token || !cfg.phoneNumberId) {
    console.log("[whatsapp] não configurado — mensagem não enviada:", text.slice(0, 200));
    return;
  }
  // Tenta o número como veio; se a Meta disser que não está na lista de permitidos
  // (#131030, comum no Brasil por causa do 9), tenta o outro formato e o número cadastrado.
  const candidatos = [...new Set([...variantesBR(to), ...(cfg.allowedNumber ? variantesBR(cfg.allowedNumber) : [])])];
  for (const [i, numero] of candidatos.entries()) {
    try {
      await graph(cfg, `${cfg.phoneNumberId}/messages`, {
        method: "POST",
        body: { messaging_product: "whatsapp", recipient_type: "individual", to: numero, type: "text", text: { preview_url: false, body: text.slice(0, 4000) } },
      });
      console.log(i > 0 ? `[whatsapp] enviado no formato alternativo (tentativa ${i + 1})` : "[whatsapp] enviado");
      return;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("131030") || i === candidatos.length - 1) {
        await registrarErro("whatsapp: enviar", msg);
        return;
      }
    }
  }
}

export async function markRead(cfg: WaEffective, messageId: string): Promise<void> {
  if (!cfg.token || !cfg.phoneNumberId) return;
  await graph(cfg, `${cfg.phoneNumberId}/messages`, { method: "POST", body: { messaging_product: "whatsapp", status: "read", message_id: messageId } }).catch(() => {});
}

// ───────── conexão automática ─────────

export interface SetupResult {
  ok: boolean;
  passos: string[];
  appId?: string;
  wabaId?: string;
  phoneNumberId?: string;
  displayNumber?: string;
  webhookOk?: boolean;
}

/**
 * Com o token e a chave secreta do app, descobre o resto sozinho
 * (app, conta do WhatsApp Business e número) e registra o webhook.
 */
export async function autoSetup(cfg: WaEffective, callbackUrl: string): Promise<SetupResult> {
  const passos: string[] = [];
  const r: SetupResult = { ok: false, passos };
  if (!cfg.token || !cfg.appSecret) {
    passos.push("Falta o token de acesso ou a chave secreta do app.");
    return r;
  }
  let appId = cfg.appId ?? undefined;
  let wabaIds: string[] = cfg.wabaId ? [cfg.wabaId] : [];
  try {
    const dbg = await graph(cfg, "debug_token", { query: { input_token: cfg.token, access_token: cfg.token }, token: "" });
    const data = dbg?.data ?? {};
    if (data.is_valid === false) throw new Error("token inválido ou expirado");
    appId = appId || (data.app_id ? String(data.app_id) : undefined);
    const scopes: any[] = data.granular_scopes ?? [];
    for (const sc of ["whatsapp_business_management", "whatsapp_business_messaging"])
      for (const id of scopes.find((s) => s.scope === sc)?.target_ids ?? []) if (!wabaIds.includes(String(id))) wabaIds.push(String(id));
    passos.push(`Token válido${data.expires_at === 0 ? " (permanente)" : data.expires_at ? ` (expira em ${new Date(data.expires_at * 1000).toLocaleDateString("pt-BR")})` : ""}.`);
  } catch (e) {
    passos.push(`Não consegui ler o token: ${e instanceof Error ? e.message : e}.`);
  }
  if (!appId || !wabaIds.length) {
    passos.push("Não achei o app ou a conta do WhatsApp Business pelo token. Preencha o App ID e o WABA ID em “Campos avançados”.");
    return { ...r, appId, wabaId: wabaIds[0] };
  }
  r.appId = appId;

  // Procura o número em todas as contas que o token alcança e prefere
  // um número do Brasil (+55): a Meta barra respostas de número estrangeiro para o Brasil.
  type Num = { id: string; display_phone_number: string; verified_name?: string; platform_type?: string; waba: string };
  const todos: Num[] = [];
  for (const w of wabaIds) {
    try {
      const nums = await graph(cfg, `${w}/phone_numbers`, { query: { fields: "id,display_phone_number,verified_name,platform_type" } });
      for (const x of nums?.data ?? []) todos.push({ ...x, id: String(x.id), waba: w });
    } catch (e) {
      passos.push(`Não consegui listar os números da conta ${w}: ${e instanceof Error ? e.message : e}.`);
    }
  }
  const br = (x: Num) => /^\+?55/.test(x.display_phone_number.replace(/\s/g, ""));
  const n = todos.find(br) || (cfg.phoneNumberId && todos.find((x) => x.id === cfg.phoneNumberId)) || todos[0];
  r.wabaId = n?.waba ?? wabaIds[0];
  const wabaId = r.wabaId;
  if (n) {
    r.phoneNumberId = n.id;
    r.displayNumber = n.display_phone_number;
    passos.push(`Número do app: ${n.display_phone_number}${n.verified_name ? ` (${n.verified_name})` : ""}.`);
    if (todos.length > 1) passos.push(`Números encontrados: ${todos.map((x) => x.display_phone_number).join(", ")}.`);
    // Número próprio recém-adicionado: precisa ser registrado na API de nuvem antes de mandar mensagens.
    if (n.platform_type && n.platform_type !== "CLOUD_API" && cfg.pin) {
      try {
        await graph(cfg, `${n.id}/register`, { method: "POST", body: { messaging_product: "whatsapp", pin: cfg.pin } });
        passos.push("Número registrado na API do WhatsApp.");
      } catch (e) {
        passos.push(`Não consegui registrar o número: ${e instanceof Error ? e.message : e}.`);
      }
    }
  } else passos.push("Nenhuma conta do WhatsApp Business tem número.");

  try {
    await graph(cfg, `${appId}/subscriptions`, {
      method: "POST",
      token: "",
      query: {
        object: "whatsapp_business_account",
        callback_url: callbackUrl,
        verify_token: cfg.verifyToken ?? "",
        fields: "messages",
        include_values: "true",
        access_token: `${appId}|${cfg.appSecret}`,
      },
    });
    passos.push("Webhook registrado na Meta.");
    r.webhookOk = true;
  } catch (e) {
    passos.push(`A Meta recusou o webhook: ${e instanceof Error ? e.message : e}.`);
    r.webhookOk = false;
  }

  try {
    await graph(cfg, `${wabaId}/subscribed_apps`, { method: "POST" });
    passos.push("App inscrito para receber as mensagens.");
  } catch (e) {
    passos.push(`Não consegui inscrever o app na conta: ${e instanceof Error ? e.message : e}.`);
    r.webhookOk = false;
  }
  r.ok = Boolean(r.phoneNumberId && r.webhookOk);
  return r;
}

/** Manda o modelo "hello_world" (funciona mesmo fora da janela de 24h) para abrir a conversa. */
export async function sendHello(cfg: WaEffective, to: string): Promise<string | null> {
  try {
    await graph(cfg, `${cfg.phoneNumberId}/messages`, {
      method: "POST",
      body: { messaging_product: "whatsapp", to: digits(to), type: "template", template: { name: "hello_world", language: { code: "en_US" } } },
    });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}


/** Baixa uma foto, documento ou áudio que você mandou (a Meta guarda por pouco tempo). */
export async function baixarMidia(cfg: WaEffective, mediaId: string): Promise<{ data: Buffer; mime: string }> {
  const info = await graph(cfg, mediaId);
  if (!info?.url) throw new Error("a Meta não devolveu o endereço do arquivo");
  if (info.file_size && Number(info.file_size) > 15 * 1024 * 1024) throw new Error("arquivo grande demais");
  const res = await fetch(String(info.url), { headers: { Authorization: `Bearer ${cfg.token}` } });
  if (!res.ok) throw new Error(`não consegui baixar o arquivo (${res.status})`);
  return { data: Buffer.from(await res.arrayBuffer()), mime: String(info.mime_type ?? res.headers.get("content-type") ?? "") };
}

export const NOME_MODELO = "meu_banqueiro_aviso";

/** Pede à Meta o modelo de mensagem que permite o app puxar conversa fora das 24 horas. */
export async function criarModelo(cfg: WaEffective): Promise<string> {
  if (!cfg.wabaId) throw new Error("falta o WABA ID (reconecte o WhatsApp)");
  try {
    const r = await graph(cfg, `${cfg.wabaId}/message_templates`, {
      method: "POST",
      body: {
        name: NOME_MODELO,
        language: "pt_BR",
        category: "UTILITY",
        components: [{ type: "BODY", text: "Aviso do seu Meu Banqueiro: {{1}}", example: { body_text: [["Telefone vence hoje, R$ 1.370,00. Gaste como quiser: R$ 1.132,10."]] } }],
      },
    });
    return String(r?.status ?? "PENDING");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/already exists|já existe/i.test(msg)) return statusModelo(cfg);
    throw e;
  }
}

export async function statusModelo(cfg: WaEffective): Promise<string> {
  if (!cfg.wabaId) return "SEM_CONTA";
  const r = await graph(cfg, `${cfg.wabaId}/message_templates`, { query: { name: NOME_MODELO, fields: "name,status" } });
  return String(r?.data?.[0]?.status ?? "NAO_EXISTE");
}

async function enviarModelo(cfg: WaEffective, to: string, texto: string): Promise<void> {
  // Variável de modelo não aceita quebra de linha nem espaços em sequência
  const param = texto.replace(/\*/g, "").replace(/\s*\n+\s*/g, " · ").replace(/\s{2,}/g, " ").slice(0, 900);
  for (const numero of [...new Set([...variantesBR(to)])]) {
    try {
      await graph(cfg, `${cfg.phoneNumberId}/messages`, {
        method: "POST",
        body: { messaging_product: "whatsapp", to: numero, type: "template", template: { name: NOME_MODELO, language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: param }] }] } },
      });
      console.log("[whatsapp] aviso enviado pelo modelo");
      return;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("131030")) {
        await registrarErro("whatsapp: enviar o modelo", msg);
        return;
      }
    }
  }
}

/**
 * O app puxa conversa no WhatsApp: dentro das 24 horas depois da sua última mensagem manda texto livre;
 * fora delas, só com o modelo aprovado pela Meta. Devolve se tentou mandar.
 */
export async function enviarProativo(
  cfg: WaEffective,
  w: { ultimaEntrada?: string; modelo?: { status: string }; waId?: string },
  texto: string,
): Promise<boolean> {
  if (!cfg.token || !cfg.phoneNumberId || !cfg.allowedNumber) return false;
  const to = w.waId || cfg.allowedNumber;
  const dentro = w.ultimaEntrada && Date.now() - Date.parse(w.ultimaEntrada) < 23.5 * 3600_000;
  if (dentro) {
    await sendText(cfg, to, texto);
    return true;
  }
  if (w.modelo?.status === "APPROVED") {
    await enviarModelo(cfg, to, texto);
    return true;
  }
  return false;
}
