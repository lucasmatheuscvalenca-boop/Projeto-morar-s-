// Gera as chaves para as notificações (VAPID) e os segredos do app.
// Uso: npm run vapid
import crypto from "node:crypto";
import * as webpush from "web-push";

const v = webpush.generateVAPIDKeys();
const rnd = (n = 32) => crypto.randomBytes(n).toString("base64url");
console.log(`VAPID_PUBLIC_KEY=${v.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${v.privateKey}`);
console.log(`AUTH_SECRET=${rnd()}`);
console.log(`CRON_SECRET=${rnd(24)}`);
console.log(`WHATSAPP_VERIFY_TOKEN=${rnd(18)}`);
