// Service worker: recebe as notificações, abre o app ao tocar, responde aos botões
// "Paguei" e "Amanhã" sem precisar abrir o app, põe o número no ícone e deixa o app abrir sem internet.
// Mudou um ícone ou um desenho guardado? Suba a versão aqui e no endereço deles (?v=): o aparelho joga fora o que tinha guardado.
const CACHE = "mb-v5";
// O comprovante que chega pelo Compartilhar (Android) espera aqui até a tela /compartilhado pegar.
const COMPARTILHADO = "mb-compartilhado";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    Promise.all([
      // abrir o app: o pedido da tela sai junto com o acordar deste arquivo (sem esperar um pelo outro)
      self.registration.navigationPreload ? self.registration.navigationPreload.enable().catch(() => {}) : null,
      caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== COMPARTILHADO).map((k) => caches.delete(k)))),
    ]).then(() => self.clients.claim()),
  ),
);

/** A tela pedida: a que já saiu junto com o acordar (quando o aparelho faz isso) ou um pedido novo. */
async function daRede(event) {
  let r;
  try {
    r = await event.preloadResponse;
  } catch {}
  if (!r) r = await fetch(event.request);
  return inteira(r);
}

/**
 * Entrega a tela inteira de uma vez. Com internet lenta, os arquivos do app (guardados aqui) chegavam antes do
 * fim da tela, e o app começava a montá-la sem o resto: não batia, e o aparelho redesenhava a tela toda
 * (o que a pessoa tinha começado a digitar ou tocar se perdia). Redirecionamentos e erros passam como vieram.
 */
async function inteira(r) {
  if (r.type === "opaqueredirect" || r.redirected || !r.ok || !(r.headers.get("Content-Type") || "").includes("text/html")) return r;
  // se a conexão cair no meio, o erro segue adiante (a tela Início abre a última cópia guardada)
  const corpo = await r.arrayBuffer();
  const h = new Headers(r.headers);
  // o corpo já vem aberto (descompactado) e com outro tamanho
  h.delete("Content-Encoding");
  h.delete("Content-Length");
  return new Response(corpo, { status: r.status, statusText: r.statusText, headers: h });
}

/**
 * Cada versão nova traz arquivos com outro nome, e os velhos ficavam no aparelho para sempre. Passando de 300, saem
 * os mais antigos, menos os que a última tela guardada (a que abre sem internet) ainda usa.
 */
async function enxugar(c) {
  const velhos = (await c.keys()).filter((r) => new URL(r.url).pathname.startsWith("/_next/static/"));
  if (velhos.length <= 300) return;
  const tela = await c.match("/");
  const html = tela ? await tela.text() : "";
  await Promise.all(velhos.slice(0, velhos.length - 200).filter((r) => !html.includes(new URL(r.url).pathname)).map((r) => c.delete(r)));
}

/** Número no ícone (contas de hoje e amanhã), quando o aparelho deixa. */
function badge(n) {
  const nav = self.navigator;
  if (typeof n !== "number" || !nav || !nav.setAppBadge) return Promise.resolve();
  return (n > 0 ? nav.setAppBadge(n) : nav.clearAppBadge()).catch(() => {});
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Meu Banqueiro", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Meu Banqueiro";
  const actions = Array.isArray(data.acoes) ? data.acoes.slice(0, 2).map((a) => ({ action: a.acao, title: a.titulo })) : [];
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: data.body || "",
        icon: "/icons/icon-192.png?v=6",
        badge: "/icons/badge-96.png?v=6",
        tag: data.tag || undefined,
        renotify: Boolean(data.tag),
        // vibração própria (Android): dois toques curtos e um longo para dinheiro e gente nova; dois toques para o resto
        vibrate: ["pagamento", "cadastro", "assinatura", "acesso", "pix-auto"].includes(data.tag) ? [90, 60, 90, 60, 260] : [120, 80, 120],
        actions,
        data: { url: data.url || "/", ref: data.ref || null, dono: data.dono || null },
      }),
      badge(data.badge),
    ]),
  );
});

function abrir(url) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.location.origin)) {
        c.navigate(url);
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const dados = event.notification.data || {};
  const url = new URL(dados.url || "/", self.location.origin).href;
  if (event.action && dados.ref) {
    event.waitUntil(
      fetch("/api/notificacao", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: event.action, ref: dados.ref, dono: dados.dono }),
      })
        // 409: o aviso era de outra conta neste aparelho (a resposta explica)
        .then((r) => (r.ok || r.status === 409 ? r.json() : Promise.reject(r.status)))
        .then((j) => self.registration.showNotification(j.titulo || "Meu Banqueiro", { body: j.texto || "", icon: "/icons/icon-192.png?v=6", badge: "/icons/badge-96.png?v=6", tag: "confirmacao" }))
        .catch(() => abrir(url)),
    );
    return;
  }
  event.waitUntil(abrir(url));
});

// O app limpa o que guardou quando a pessoa sai da conta.
self.addEventListener("message", (event) => {
  if (event.data && event.data.tipo === "limpar") event.waitUntil(Promise.all([caches.delete(CACHE), caches.delete(COMPARTILHADO)]));
});

// Sem internet: os números vêm sempre da rede; só quando ela falta o app abre a última tela do Mês
// (com o aviso de que pode estar desatualizada) e o que for anotado fica guardado até voltar.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Compartilhar (Android): o comprovante fica guardado no aparelho e a tela /compartilhado anota (com o Desfazer)
  // (só o que vem do Compartilhar: as ações da própria tela /compartilhado vão direto para o servidor)
  if (req.method === "POST" && url.origin === self.location.origin && url.pathname === "/compartilhado" && !req.headers.has("next-action")) {
    event.respondWith(
      (async () => {
        try {
          const f = await req.formData();
          const a = f.get("arquivo");
          const nota = [f.get("titulo"), f.get("texto")].filter((x) => typeof x === "string" && x.trim()).join(" ").slice(0, 300);
          const c = await caches.open(COMPARTILHADO);
          if (a && typeof a !== "string" && a.size > 0) {
            await c.put("/compartilhado/arquivo", new Response(a, { headers: { "Content-Type": a.type || "application/octet-stream", "X-Nome": encodeURIComponent(a.name || ""), "X-Nota": encodeURIComponent(nota) } }));
          } else if (nota) {
            await c.put("/compartilhado/arquivo", new Response("", { headers: { "Content-Type": "text/plain", "X-Nota": encodeURIComponent(nota) } }));
          }
        } catch {}
        return Response.redirect("/compartilhado?r=" + Date.now(), 303);
      })(),
    );
    return;
  }
  if (req.method !== "GET") return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/marca/") || url.pathname === "/favicon.svg") {
    event.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const r = await fetch(req);
        if (r.ok) event.waitUntil(c.put(req, r.clone()).then(() => enxugar(c)).catch(() => {}));
        return r;
      }),
    );
    return;
  }
  if (req.mode === "navigate" && url.pathname === "/") {
    event.respondWith(
      daRede(event)
        .then((r) => {
          // só guarda a tela de quem entrou (não a página de entrada)
          if (r.ok && !r.redirected) {
            const copia = r.clone();
            caches.open(CACHE).then((c) => c.put("/", copia));
          }
          return r;
        })
        .catch(async () => (await caches.match("/")) || new Response("<p style='font-family:sans-serif;padding:24px'>Sem internet. Abra o app de novo quando a conexão voltar.</p>", { headers: { "Content-Type": "text/html; charset=utf-8" } })),
    );
    return;
  }
  // as outras telas: usa o pedido que já saiu (senão o aparelho pediria a mesma tela duas vezes)
  if (req.mode === "navigate") event.respondWith(daRede(event));
});
