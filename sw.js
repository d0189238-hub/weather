// 推播通知＋離線備份：有網路時一律抓最新的（並順手存一份），沒網路時才拿上次存的
const CACHE = "sai-offline-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

// 收到通知就顯示；點通知打開 App（通知可指定頁面，例如 #week）
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  // 地震通知：一定要響（不靜音、同標籤也重新提醒）、震動，並停在畫面上直到使用者處理
  const eq = String(d.tag || "").startsWith("eq");
  e.waitUntil(self.registration.showNotification(d.title || "今天帶傘嗎", {
    body: d.body || "", tag: d.tag || "rain", icon: "icons/icon-192.png", badge: "icons/icon-192.png", data: { url: d.url || "./" },
    silent: false, renotify: true, requireInteraction: eq, vibrate: eq ? [400, 200, 400, 200, 800] : [200]
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if ("focus" in c) { if ("navigate" in c && c.url !== url) c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/\/data\/(radar\/|raw-|tmp-)/.test(url.pathname)) return;
  const scope = new URL("./", self.registration.scope).href;
  const key = req.mode === "navigate" ? scope : url.origin + url.pathname;
  // 訊號差時不要乾等：網路幾秒內沒回應，就先拿上次存的，網路回來後再默默存新的
  const wait = req.mode === "navigate" || /\/(index\.html)?$/.test(url.pathname) ? 2500 : /\/data\//.test(url.pathname) ? 4000 : 0;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const cached = () => c.match(key).then(h => h || (req.mode === "navigate" ? c.match(scope) : null));
    // 圖示、字型等不太會變的檔案：有存就直接用
    if (!wait) { const h = await cached(); if (h) { fetch(req).then(r => r.ok && r.type === "basic" && c.put(key, r)).catch(() => {}); return h; } }
    const net = fetch(req, req.mode === "navigate" || /\/(index\.html)?$/.test(url.pathname) ? { cache: "no-cache" } : {})
      .then(r => { if (r.ok && r.type === "basic") c.put(key, r.clone()).catch(() => {}); return r; });
    if (!wait) return net;
    const slow = new Promise(res => setTimeout(() => cached().then(res), wait));
    try {
      const first = await Promise.race([net, slow.then(h => h || net)]);
      net.catch(() => {});
      return first;
    } catch (err) {
      const h = await cached(); if (h) return h;
      throw err;
    }
  })());
});