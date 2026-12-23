/* 훼이맵 운세 다이어리 — 회원 로그인 · 내 서재 · 오프라인 보관
   - ?b=sample      : 로그인 없이 보는 샘플
   - (주소만)        : 내 서재 (내 리포트 목록)
   - ?k=<개인 링크>   : 로그인 없이 내 리포트 바로 열기 (링크를 가진 사람만)
   - ?r=<리포트ID>   : 내 리포트 열기 (한 번 받으면 인터넷 없이도 열림)
   리포트 내용은 Supabase 보안 규칙으로 '본인 것만' 내려옵니다. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const params = new URLSearchParams(location.search);
  const LAST = "fatemap-book:lastUser";
  const idxKey = (u) => `fatemap-book:index:${u}`;
  const bookKey = (u, r) => `fatemap-book:${u}:${r}`;
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const page = $("#page");
  const T = (k, v) => (window.FateI18n ? FateI18n.t(k, v) : k);

  /* 로그인·서재 화면의 언어 고르기 */
  function langPick() {
    if (!window.FateI18n) return "";
    return `<div class="shelf-langs">${FateI18n.LANGS.map(([c, n]) => `<button data-l="${c}" class="${c === FateI18n.lang ? "on" : ""}" lang="${c}">${esc(n)}</button>`).join("")}</div>`;
  }
  page.addEventListener("click", (e) => { const b = e.target.closest(".shelf-langs [data-l]"); if (b) { FateI18n.setLang(b.dataset.l); location.reload(); } });
  function shell(html) { document.body.classList.add("on-cover"); page.innerHTML = `<section class="shelf">${html}</section>`; }
  const TOP = `<p class="brand-top"><i class="logo"></i>FATE MAP DIARY</p>`;

  /* 샘플 */
  function demo(name) {
    if (!/^[a-z0-9-]{1,64}$/.test(name)) name = "sample";
    const s = document.createElement("script");
    s.src = "books/" + name + ".js";
    s.onload = () => FateReader.init(window.FATEMAP_BOOK);
    s.onerror = () => shell(`${TOP}<h1>${T("sampleMissing")}</h1>`);
    document.body.appendChild(s);
  }

  function loginScreen(msg) {
    const next = "/ebook/" + location.search;
    shell(`${TOP}<h1>${T("appTitle")}</h1>
      <p class="lead">${esc(msg || T("loginLead"))}</p>
      <a class="btn" href="/login.html?next=${encodeURIComponent(next)}">${T("loginBtn")}</a>
      <a class="btn ghost" href="?b=sample">${T("sampleBtn")}</a>
      <p class="lead" style="margin-top:22px;font-size:13px">${T("loginNote")}</p>${langPick()}`);
  }

  function offlineMsg() {
    shell(`${TOP}<h1>${T("needNet")}</h1><p class="lead">${T("needNetLead")}</p><button class="btn" onclick="location.reload()">${T("retry")}</button>${langPick()}`);
  }

  function shelf(uid, list, online) {
    const books = list.map((r) => {
      const cached = !!get(bookKey(uid, r.id));
      return `<a class="book" href="?r=${encodeURIComponent(r.id)}"><span class="mini">${esc(String(r.report_year || "").slice(0, 4))}<br>${T("miniBook")}</span>
        <span><b>${esc(r.title)}</b><small>${cached ? "✓ " + T("savedHere") : online ? T("tapToGet") : T("getLater")}${r.expires_at ? " · " + T("until", { d: new Date(r.expires_at).toLocaleDateString(window.FateI18n ? FateI18n.lang : "ko") }) : ""}</small></span></a>`;
    }).join("");
    shell(`<div style="display:flex;justify-content:space-between;align-items:center;min-height:44px">${TOP}<a href="/mypage.html" style="color:#D4CEE3;font-size:13px;text-decoration:none">${T("mypage")}</a></div>
      <h1>${T("library")}</h1>
      <p class="lead">${T(online ? "shelfOnline" : "shelfOffline")}</p>
      ${books || whoami(online) + `<div class="msg">${T("shelfEmpty")}</div>`}
      <a class="btn ghost" href="?b=sample" style="margin-top:18px">${T("sampleBtn")}</a>${langPick()}`);
  }

  /* 리포트가 없을 때: 다른 방법(카카오/Google)으로 가입한 계정이 따로 있는지 알려 줌 */
  function whoami(online) {
    const ko = window.FateI18n && FateI18n.lang === "ko", name = { kakao: ko ? "카카오" : "Kakao", google: "Google" };
    const ps = (window.FATE_PROVIDERS || []).filter((p) => name[p]);
    if (!online || ps.length !== 1) return "";
    return `<div class="msg who">${T("shelfWho", { P: name[ps[0]], Q: name[ps[0] === "kakao" ? "google" : "kakao"] })}</div><button class="btn" data-switch>${T("switchBtn")}</button>`;
  }
  page.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-switch]"); if (!b) return;
    b.disabled = true;
    try { await FM.signOut(); } catch (x) {}
    location.href = "/login.html?next=" + encodeURIComponent("/ebook/" + location.search);
  });

  async function fetchIndex(sb) {
    const { data, error } = await sb.from("premium_reports").select("id,title,report_year,version,updated_at,expires_at").order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  }

  function openBook(uid, rid, cached, online, sb) {
    if (!cached || !cached.book || !Array.isArray(cached.book.chapters)) return false;
    const b = cached.book;
    b.id = b.id || rid;
    const sync = sb ? noteSync(sb, uid, rid) : null;
    FateReader.init(b, {
      storageKey: `fatemap-ebook:${uid}:${rid}`,
      back: { href: "./", label: T("library") },
      offlineLabel: T(online ? "savedHere" : "offlineNow"),
      onSave: sync ? sync.queue : null,
    });
    if (sync) sync.pull();
    return true;
  }

  /* 형광펜·메모·책갈피·읽던 곳을 서버에 보관 → 다른 기기에서도 이어 보기
     인터넷이 없을 때는 기기에만 저장했다가, 연결되면 합쳐서 올립니다. */
  function noteSync(sb, uid, rid) {
    let timer = null, busy = false, again = false, ready = false;
    async function push() {
      if (!ready || !navigator.onLine) return;
      if (busy) { again = true; return; }
      busy = true; clearTimeout(timer); timer = null;
      try {
        const { error } = await sb.from("ebook_notes").upsert({ user_id: uid, report_id: rid, data: FateReader.syncData() });
        if (error) console.warn("sync", error.message);
      } catch (e) { /* 다음 기회에 */ }
      busy = false;
      if (again) { again = false; queue(); }
    }
    function queue() { if (!ready) return; clearTimeout(timer); timer = setTimeout(push, 2500); }
    async function pull() {
      if (!navigator.onLine) { addEventListener("online", pull, { once: true }); return; }
      try {
        const { data, error } = await sb.from("ebook_notes").select("data").eq("report_id", rid).eq("user_id", uid).maybeSingle();
        if (error) throw error;
        ready = true;
        if (data && FateReader.merge(data.data)) FateReader.toast(T("merged"));
        push();
      } catch (e) { addEventListener("online", pull, { once: true }); }
    }
    addEventListener("online", () => { if (ready) push(); });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && timer) push(); });
    return { queue, pull };
  }

  async function member(openId) {
    const rid = openId || params.get("r");
    let sb = null, session = null, online = navigator.onLine;
    try { if (window.FM && FM.ok) { sb = FM.sb; await FM.ready; session = await FM.getSession(); } } catch (e) { online = false; }
    if (!sb) online = false;
    window.FATE_PROVIDERS = session ? [].concat((session.user.app_metadata || {}).providers || (session.user.app_metadata || {}).provider || []) : [];

    let uid = session ? session.user.id : null;
    if (uid) put(LAST, uid);
    else if (!online) uid = get(LAST);           // 오프라인: 이 기기에서 마지막으로 로그인한 회원의 보관본
    if (!uid) return online ? loginScreen() : offlineMsg();

    // 목록 (온라인이면 서버에서, 아니면 보관본)
    let list = get(idxKey(uid)) || [];
    if (session && online) {
      try {
        list = await fetchIndex(sb);
        const keep = new Set(list.map((r) => r.id));
        (get(idxKey(uid)) || []).forEach((r) => { if (!keep.has(r.id)) localStorage.removeItem(bookKey(uid, r.id)); }); // 기간 만료·회수된 리포트는 기기에서도 삭제
        put(idxKey(uid), list);
      } catch (e) { online = false; }
    }

    if (!rid) {
      if (list.length === 1 && !params.has("shelf")) { history.replaceState(null, "", "?r=" + encodeURIComponent(list[0].id)); return member(list[0].id); }
      shelf(uid, list, online);
      if (session && online) list.forEach((r) => download(sb, uid, r).catch(() => {}));   // 미리 받아 두기
      return;
    }

    const meta = list.find((r) => r.id === rid);
    let cached = get(bookKey(uid, rid));
    if (session && online && meta && (!cached || cached.version !== meta.version)) {
      try { cached = await download(sb, uid, meta); } catch (e) { online = false; }
    }
    if (session && online && !meta) { localStorage.removeItem(bookKey(uid, rid)); return shelf(uid, list, online); }
    if (!openBook(uid, rid, cached, online, session ? sb : null)) return online ? shelf(uid, list, online) : offlineMsg();
  }

  async function download(sb, uid, meta) {
    const { data, error } = await sb.from("premium_reports").select("id,version,book").eq("id", meta.id).maybeSingle();
    if (error || !data) throw error || new Error("not found");
    const v = { version: data.version, savedAt: Date.now(), book: data.book };
    put(bookKey(uid, meta.id), v);
    return v;
  }

  /* 개인 링크: 가입·로그인 없이 바로 열기. 메모와 읽던 곳은 이 기기에만 저장 */
  async function viaLink(k) {
    window.FATE_LINK = true;
    const key = "fatemap-link:" + k, cached = get(key), cfg = window.FM_AUTH_CONFIG;
    let v, reached = false;
    if (/^[A-Za-z0-9_-]{32}$/.test(k) && cfg) {
      try {
        const res = await fetch(cfg.url + "/rest/v1/rpc/open_report_link", { method: "POST", headers: { apikey: cfg.key, "Content-Type": "application/json" }, body: JSON.stringify({ p_token: k }) });
        if (res.ok) { v = await res.json(); reached = true; }
      } catch (e) { /* 인터넷 없음 → 보관본 */ }
    } else reached = true;
    if (reached && !v) {
      try { localStorage.removeItem(key); } catch (e) {}
      return shell(`${TOP}<h1>${T("linkBad")}</h1><p class="lead">${T("linkBadLead")}</p><a class="btn" href="tel:010-5270-6833">010-5270-6833</a>${langPick()}`);
    }
    if (reached) put(key, { version: v.version, expires_at: v.expires_at, book: v.book });
    const use = reached ? v : cached;
    if (!use || !use.book || !Array.isArray(use.book.chapters) || (!reached && use.expires_at && Date.parse(use.expires_at) < Date.now())) return offlineMsg();
    use.book.id = use.book.id || "link";
    FateReader.init(use.book, { storageKey: "fatemap-link-notes:" + k, offlineLabel: T(reached ? "savedHere" : "offlineNow") });
  }

  if (params.get("k")) viaLink(params.get("k")).catch((e) => { console.error(e); offlineMsg(); });
  else if (params.get("b")) demo(params.get("b"));
  else member().catch((e) => { console.error(e); offlineMsg(); });

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
