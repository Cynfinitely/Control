// Only the public, data-free notebook document and its immutable assets.
// Never intercept actions, authenticated reads or React Server Components.
const version =
  "control-pocket-v1-" +
  (new URL(self.location.href).searchParams.get("v") || "local");
async function install() {
  const cache = await caches.open(version);
  const page = await fetch("/pocket", { credentials: "omit", cache: "reload" });
  if (
    !page.ok ||
    page.redirected ||
    !page.headers.get("content-type")?.includes("text/html")
  )
    throw Error("Notebook unavailable");
  const html = await page.clone().text();
  const assets = new Set(["/control-192.png", "/control-512.png"]);
  for (const m of html.matchAll(/(?:href|src)="(\/_next\/static\/[^"]+)"/g)) {
    const path = m[1].replaceAll("&amp;", "&");
    if (/\.(css|js|woff2)(\?|$)/.test(path)) assets.add(path);
  }
  await cache.addAll([...assets]);
  await cache.put("/pocket", page);
}
self.addEventListener("install", event => event.waitUntil(install()));
self.addEventListener("message", event => {
  if (event.data === "update") event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", event =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("control-pocket-") && key !== version)
          await caches.delete(key);
      await self.clients.claim();
    })()
  )
);
self.addEventListener("fetch", event => {
  const r = event.request,
    u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  if (u.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches
        .open(version)
        .then(async cache => (await cache.match(r)) || fetch(r))
    );
  } else if (
    r.mode === "navigate" &&
    (u.pathname === "/pocket" ||
      u.pathname === "/dashboard" ||
      u.pathname.startsWith("/dashboard/"))
  ) {
    event.respondWith(
      fetch(r).catch(async () =>
        u.pathname === "/pocket"
          ? (await (
              await caches.open(version)
            ).match("/pocket", { ignoreVary: true })) || Response.error()
          : Response.redirect(new URL("/pocket", self.location.origin))
      )
    );
  }
});
self.addEventListener("push", event =>
  event.waitUntil(
    (async () => {
      let body = "Open Control to review your day.",
        href = "/dashboard";
      try {
        const sub = await self.registration.pushManager.getSubscription();
        if (sub) {
          const res = await fetch("/api/mobile/device", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "message", endpoint: sub.endpoint }),
            signal: AbortSignal.timeout(3000),
          });
          if (res.ok) {
            const msg = await res.json();
            if (msg.body && /^\/dashboard(\/[a-z]+)?$/.test(msg.href)) {
              body = msg.body;
              href = msg.href;
            }
          }
        }
      } catch {
        /* Always show a visible, private fallback. */
      }
      await self.registration.showNotification("Control", {
        body,
        icon: "/control-192.png",
        data: { href },
      });
    })()
  )
);
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.href));
});
