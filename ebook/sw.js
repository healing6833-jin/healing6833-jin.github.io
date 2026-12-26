/* 운세 다이어리 오프라인 캐시
   - 앱 화면(HTML·CSS·JS)·글꼴·로그인 라이브러리만 보관합니다.
   - 리포트 내용과 로그인 정보(Supabase API)는 여기에 저장하지 않습니다(앱이 회원별로 따로 보관). */
const CACHE = "fatemap-diary-v12";
const SHELL = ["./", "./index.html", "./reader.css", "./i18n.js", "./reader.js", "./app.js", "./manifest.webmanifest", "../auth-config.js", "../auth.js", "../img/logo-sm.png", "./img/seal.png", "./img/logo.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js"];
const CDN = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("fatemap-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;
  if (!same && !CDN.includes(url.hostname)) return;            // Supabase 등은 그대로 통과 (보관 안 함)
  if (same && !url.pathname.startsWith("/ebook/") && !/^\/(auth-config|auth)\.js$/.test(url.pathname) && url.pathname !== "/img/logo-sm.png") return;
  if (CDN.includes(url.hostname)) {                            // 글꼴·라이브러리: 보관본 우선
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok || r.type === "opaque") { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return r; })));
    return;
  }
  e.respondWith(                                              // 앱 파일: 새 버전 우선, 안 되면 보관본
    fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return r; })
      .catch(() => caches.match(req).then((r) => r || (req.mode === "navigate" ? caches.match("./index.html") : Response.error())))
  );
});
