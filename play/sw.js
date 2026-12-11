// سَمَر — يحفظ ملفات لعبة صعاليك في الهاتف حتى تفتح بسرعة.
// الصور والخطوط: من الهاتف أولاً. الصفحة نفسها: من الإنترنت أولاً حتى يصل كل تحديث فوراً.
const V = "saalik-v23";
const CORE = ["/play/", "/img/logo.webp", "/img/logo-alpha.webp", "/img/c-back.webp?v=2", "/img/c-cit.webp?v=2", "/img/c-shsal.webp?v=2", "/img/c-asi.webp?v=2", "/img/c-assas.webp?v=2", "/img/c-saal.webp?v=2", "/img/c-shsaal.webp?v=2", "/play/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  // بيانات اللعبة لا تُحفظ أبداً
  if (u.hostname.endsWith("supabase.co")) return;
  const asset = /\.(webp|png|jpg|svg|woff2?)$/.test(u.pathname) || u.hostname.includes("fonts.g") || u.hostname.includes("jsdelivr");
  if (asset) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok || res.type === "opaque") { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
  } else if (u.origin === location.origin && u.pathname.startsWith("/play")) {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(h => h || caches.match("/play/"))));
  }
});
