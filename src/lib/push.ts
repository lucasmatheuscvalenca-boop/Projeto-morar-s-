// Notificações no celular (Web Push). Funciona no Android (Samsung/Chrome) e no iPhone
// com o app adicionado à Tela de Início (iOS 16.4+).
import * as webpush from "web-push";
import { perguntaDeApagar, VALE_O_SIM } from "./cancelarApp";
import { ADMIN, listarUsuarios, mutate, mutateDe, readDoc, readDocDe, usuarioAtual } from "./store";

export function pushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function setup() {
  if (configured) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:controle@localhost", process.env.VAPID_PUBLIC_KEY as string, process.env.VAPID_PRIVATE_KEY as string);
  configured = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  /** Botões na notificação (Android): ex. "Paguei" e "Amanhã". */
  acoes?: { acao: string; titulo: string }[];
  /** Qual conta os botões mexem (ex.: "rec:3:2026-11", "bill:12", "fatura:2026-12"). */
  ref?: string;
  /** Número no ícone do app (contas de hoje e amanhã). Sem ele, o app calcula. */
  badge?: number;
}

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/**
 * Guarda o aparelho nos avisos de quem está usando agora. Um aparelho é de uma pessoa só:
 * se ele estava na conta de outra (alguém saiu e outra pessoa entrou no mesmo celular), sai de lá.
 */
export async function saveSubscription(s: Subscription, userAgent: string | null) {
  const dono = await usuarioAtual();
  const ja = (await readDoc()).push.some((p) => p.endpoint === s.endpoint && p.p256dh === s.keys.p256dh && p.auth === s.keys.auth);
  if (!ja) {
    await mutate((d) => {
      d.push = d.push.filter((p) => p.endpoint !== s.endpoint);
      d.push.push({ endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, userAgent, createdAt: new Date().toISOString() });
      // aparelhos demais: ficam os mais novos
      d.push = d.push.slice(-MAX_APARELHOS);
    });
    // só na primeira vez: a cada abertura do app, isto lia o documento de todas as pessoas à toa
    await tirarDasOutrasContas(s.endpoint, dono);
  }
}

/** Quantos aparelhos cada pessoa guarda (celular, iPad, computador e os que ela trocou). */
const MAX_APARELHOS = 10;

/** O endereço de aviso que o navegador deu é de verdade? (só https, sem endereço de dentro da rede) */
export function enderecoDeAviso(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.username && !u.port && u.hostname.includes(".") && !/^[\d.]+$|^\[|\.(?:local|internal|localhost|lan|home)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

async function tirarDasOutrasContas(endpoint: string, dono: string): Promise<void> {
  const outros = [ADMIN, ...(await listarUsuarios(true)).map((u) => u.id)].filter((id) => id !== dono);
  for (const id of outros) {
    const d = await readDocDe(id).catch(() => null);
    if (d?.push.some((p) => p.endpoint === endpoint)) {
      await mutateDe(id, (x) => {
        x.push = x.push.filter((p) => p.endpoint !== endpoint);
      });
    }
  }
}

export async function removeSubscription(endpoint: string) {
  await mutate((d) => {
    d.push = d.push.filter((p) => p.endpoint !== endpoint);
  });
}

export async function countSubscriptions(): Promise<number> {
  return (await readDoc()).push.length;
}

/** Manda para todos os aparelhos cadastrados. Devolve quantos receberam. */
export async function pushAll(p: PushPayload): Promise<number> {
  if (!pushConfigured()) return 0;
  setup();
  const doc = await readDoc();
  const subs = doc.push;
  // de quem é o aviso: o botão "Paguei" só vale na conta dessa pessoa
  const dono = await usuarioAtual().catch(() => null);
  // o "Cancelo a sua assinatura?" e o "Você quer apagar a sua conta?" esperam resposta: o "sim" depois deste aviso pode ser dele ("Já pagou?")
  const perguntou = [doc.cancelaRenovacao?.em, doc.apagaHoje?.em, perguntaDeApagar(doc.conversa)?.at].some((em) => em && Date.now() - Date.parse(em) < VALE_O_SIM);
  if (subs.length && perguntou) await mutateDe(ADMIN, (d) => {
    const u = d.usuarios?.find((x) => x.id === dono);
    if (u) u.disseEm = new Date().toISOString();
  }).catch((e) => console.error("[push] não anotei a hora:", e?.message));
  let badge = p.badge;
  if (badge == null) {
    try {
      const [{ datasetOf }, { computeAll }, { contasDoBadge }, { todayISO }] = await Promise.all([import("./repo"), import("./finance"), import("./badge"), import("./dates")]);
      const ds = datasetOf(doc);
      badge = contasDoBadge(computeAll(ds, todayISO()), todayISO(), ds);
    } catch {
      badge = undefined;
    }
  }
  const mortos: string[] = [];
  let ok = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: p.title, body: p.body, url: p.url ?? "/", tag: p.tag, acoes: p.acoes, ref: p.ref, dono, badge }),
          { TTL: 60 * 60 * 24, urgency: "normal", timeout: 8000 },
        );
        ok++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) mortos.push(s.endpoint);
        else console.error("[push] falhou:", e?.statusCode, e?.message);
      }
    }),
  );
  if (mortos.length) await mutate((d) => { d.push = d.push.filter((x) => !mortos.includes(x.endpoint)); });
  return ok;
}
