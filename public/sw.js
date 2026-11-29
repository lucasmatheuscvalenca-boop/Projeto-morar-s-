// Service worker: recebe as notificações, abre o app ao tocar e responde aos botões
// "Paguei" e "Amanhã" sem precisar abrir o app.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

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
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      actions,
      data: { url: data.url || "/", ref: data.ref || null },
    }),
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
        body: JSON.stringify({ acao: event.action, ref: dados.ref }),
      })
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((j) => self.registration.showNotification(j.titulo || "Meu Banqueiro", { body: j.texto || "", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: "confirmacao" }))
        .catch(() => abrir(url)),
    );
    return;
  }
  event.waitUntil(abrir(url));
});

// Sem cache offline de propósito: os números precisam estar sempre atualizados.
self.addEventListener("fetch", () => {});
