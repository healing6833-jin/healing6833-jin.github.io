/* 훼이맵 운세 다이어리 — 회원 로그인 · 내 서재 · 오프라인 보관
   - ?b=sample      : 로그인 없이 보는 샘플
   - (주소만)        : 내 서재 (내 리포트 목록)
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

  function shell(html) { document.body.classList.add("on-cover"); page.innerHTML = `<section class="shelf">${html}</section>`; }
  const TOP = `<p style="margin:0;font-size:12px;font-weight:700;letter-spacing:.2em;color:#A9D4C2">FATE MAP DIARY</p>`;

  /* 샘플 */
  function demo(name) {
    if (!/^[a-z0-9-]{1,64}$/.test(name)) name = "sample";
    const s = document.createElement("script");
    s.src = "books/" + name + ".js";
    s.onload = () => FateReader.init(window.FATEMAP_BOOK);
    s.onerror = () => shell(`${TOP}<h1>샘플을 찾을 수 없어요</h1>`);
    document.body.appendChild(s);
  }

  function loginScreen(msg) {
    const next = "/ebook/" + location.search;
    shell(`${TOP}<h1>나의 운세 다이어리</h1>
      <p class="lead">${esc(msg || "구매하신 프리미엄 리포트를 전자책으로 볼 수 있어요. 리포트를 받은 카카오·구글 계정으로 로그인해 주세요.")}</p>
      <a class="btn" href="/login.html?next=${encodeURIComponent(next)}">로그인하기</a>
      <a class="btn ghost" href="?b=sample">샘플 리포트 둘러보기</a>
      <p class="lead" style="margin-top:22px;font-size:13px">리포트는 회원 본인만 볼 수 있습니다. 한 번 열어 두면 인터넷이 없어도 다시 볼 수 있어요.</p>`);
  }

  function offlineMsg() {
    shell(`${TOP}<h1>인터넷 연결이 필요해요</h1><p class="lead">이 기기에서 아직 리포트를 받은 적이 없어요. 인터넷에 연결된 상태에서 한 번만 열어 주시면, 그다음부터는 연결 없이도 볼 수 있습니다.</p><button class="btn" onclick="location.reload()">다시 시도</button>`);
  }

  function shelf(uid, list, online) {
    const books = list.map((r) => {
      const cached = !!get(bookKey(uid, r.id));
      return `<a class="book" href="?r=${encodeURIComponent(r.id)}"><span class="mini">${esc(String(r.report_year || "").slice(0, 4))}<br>운명<br>지도</span>
        <span><b>${esc(r.title)}</b><small>${cached ? "✓ 이 기기에 저장됨" : online ? "누르면 받아서 엽니다" : "인터넷 연결 후 받을 수 있어요"}${r.expires_at ? " · " + new Date(r.expires_at).toLocaleDateString("ko-KR") + "까지" : ""}</small></span></a>`;
    }).join("");
    shell(`<div style="display:flex;justify-content:space-between;align-items:center;min-height:44px">${TOP}<a href="/mypage.html" style="color:#C9D6E6;font-size:13px;text-decoration:none">마이페이지</a></div>
      <h1>내 서재</h1>
      <p class="lead">${online ? "받은 리포트가 이 기기에 저장되어 인터넷 없이도 열립니다." : "지금은 오프라인이에요. 저장된 리포트를 볼 수 있습니다."}</p>
      ${books || `<div class="msg">아직 받은 프리미엄 리포트가 없어요.<br>리포트가 발급되면 이곳에 나타납니다. 상담·리포트 문의는 카카오톡 <b>healing6833</b>으로 연락 주세요.</div>`}
      <a class="btn ghost" href="?b=sample" style="margin-top:18px">샘플 리포트 둘러보기</a>`);
  }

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
      back: { href: "./", label: "내 서재" },
      offlineLabel: online ? "이 기기에 저장됨" : "오프라인으로 보는 중",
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
        if (data && FateReader.merge(data.data)) FateReader.toast("다른 기기의 기록을 합쳤어요");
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

  if (params.get("b")) demo(params.get("b"));
  else member().catch((e) => { console.error(e); offlineMsg(); });

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
