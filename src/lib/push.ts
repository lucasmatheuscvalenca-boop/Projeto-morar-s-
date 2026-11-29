// Notificações no celular (Web Push). Funciona no Android (Samsung/Chrome) e no iPhone
// com o app adicionado à Tela de Início (iOS 16.4+).
import * as webpush from "web-push";
import { q } from "./db";

export function pushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function setup() {
  if (configured) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:controle@localhost",
    process.env.VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string,
  );
  configured = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function saveSubscription(s: Subscription, userAgent: string | null) {
  await q(
    `insert into push_subscriptions(endpoint, p256dh, auth, user_agent) values ($1,$2,$3,$4)
     on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`,
    [s.endpoint, s.keys.p256dh, s.keys.auth, userAgent],
  );
}

export async function removeSubscription(endpoint: string) {
  await q("delete from push_subscriptions where endpoint = $1", [endpoint]);
}

export async function countSubscriptions(): Promise<number> {
  const r = await q<{ n: number }>("select count(*)::int as n from push_subscriptions");
  return r[0]?.n ?? 0;
}

/** Manda para todos os aparelhos cadastrados. Devolve quantos receberam. */
export async function pushAll(p: PushPayload): Promise<number> {
  if (!pushConfigured()) return 0;
  setup();
  const subs = await q<{ endpoint: string; p256dh: string; auth: string }>("select endpoint, p256dh, auth from push_subscriptions");
  let ok = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: p.title, body: p.body, url: p.url ?? "/", tag: p.tag }),
          { TTL: 60 * 60 * 24, urgency: "normal" },
        );
        ok++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await removeSubscription(s.endpoint);
        else console.error("[push] falhou:", e?.statusCode, e?.body ?? e?.message);
      }
    }),
  );
  return ok;
}
