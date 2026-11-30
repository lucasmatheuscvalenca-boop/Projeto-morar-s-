// Notificações no celular (Web Push). Funciona no Android (Samsung/Chrome) e no iPhone
// com o app adicionado à Tela de Início (iOS 16.4+).
import * as webpush from "web-push";
import { mutate, readDoc } from "./store";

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

export async function saveSubscription(s: Subscription, userAgent: string | null) {
  await mutate((d) => {
    d.push = d.push.filter((p) => p.endpoint !== s.endpoint);
    d.push.push({ endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, userAgent, createdAt: new Date().toISOString() });
  });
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
  let badge = p.badge;
  if (badge == null) {
    try {
      const [{ datasetOf }, { computeAll }, { contasDoBadge }, { todayISO }] = await Promise.all([import("./repo"), import("./finance"), import("./badge"), import("./dates")]);
      badge = contasDoBadge(computeAll(datasetOf(doc), todayISO()), todayISO());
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
          JSON.stringify({ title: p.title, body: p.body, url: p.url ?? "/", tag: p.tag, acoes: p.acoes, ref: p.ref, badge }),
          { TTL: 60 * 60 * 24, urgency: "normal" },
        );
        ok++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) mortos.push(s.endpoint);
        else console.error("[push] falhou:", e?.statusCode, e?.body ?? e?.message);
      }
    }),
  );
  if (mortos.length) await mutate((d) => { d.push = d.push.filter((x) => !mortos.includes(x.endpoint)); });
  return ok;
}
