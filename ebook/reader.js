/* 훼이맵 전자책 리더 — 형광펜 · 메모 · 책갈피 · 목차 · 글자 크기 · 테마 · 듣기 · 큰 글씨
   기록은 이 기기(localStorage)에 저장되고, 회원 모드에서는 app.js가 서버와 동기화합니다. */
(function () {
  "use strict";

  const COLORS = ["yellow", "pink", "green", "blue"];
  const T = (k, v) => (window.FateI18n ? FateI18n.t(k, v) : k);
  const L = () => (window.FateI18n ? FateI18n.lang : "ko");
  const BLOCK_SEL = "p, h3, h4, li, blockquote, tr, .box, .area, .month, .qa, .oil, .hcard, .point";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

  let base, book, KEY, state, cur = -1, opt = {}; // -1 = 표지
  let cLang = "ko";                                  // 지금 보이는 본문의 언어 (번역본이 없으면 ko)
  const ck = (c) => (cLang === "ko" ? c.id : cLang + ":" + c.id);   // 형광펜·책갈피는 언어별로 따로 보관
  let pendingRange = null, editingId = null, lastColor = "yellow";

  /* ---------- 저장 ---------- */
  function load() {
    const def = { pos: { ch: -1, y: 0 }, bookmarks: [], highlights: [], del: {}, settings: { fs: 19, theme: "hanji", font: "serif", big: false, rate: 1 } };
    try { const s = JSON.parse(localStorage.getItem(KEY)); return s ? Object.assign(def, s, { settings: Object.assign(def.settings, s.settings || {}) }) : def; }
    catch (e) { return def; }
  }
  function save() {
    stamp();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast(T("noSpace")); }
    if (opt.onSave) opt.onSave();
  }

  /* ---------- 기기 간 동기화용 표시 ----------
     형광펜·책갈피마다 마지막으로 바뀐 시각(u)을, 지운 것은 지운 시각(del)을 남겨
     여러 기기의 기록을 합칠 때 최신 것이 이기도록 합니다. */
  let snap = new Map(), snapPos = "";
  const body = (x) => { const { u, ...r } = x; return JSON.stringify(r); };
  function takeSnap() { snap = new Map([...state.highlights, ...state.bookmarks].map((x) => [x.id, body(x)])); snapPos = JSON.stringify({ ch: state.pos.ch, y: state.pos.y }); }
  function stamp() {
    const now = Date.now(), seen = new Set();
    [...state.highlights, ...state.bookmarks].forEach((x) => { seen.add(x.id); if (snap.get(x.id) !== body(x)) x.u = now; });
    snap.forEach((_, id) => { if (!seen.has(id)) state.del[id] = now; });
    const p = JSON.stringify({ ch: state.pos.ch, y: state.pos.y }); if (p !== snapPos) state.pos.t = now;
    const old = now - 400 * 864e5; Object.keys(state.del).forEach((k) => { if (state.del[k] < old) delete state.del[k]; });
    takeSnap();
  }
  function syncData() { return { v: 1, highlights: state.highlights, bookmarks: state.bookmarks, del: state.del, pos: state.pos }; }
  function merge(r) {
    if (!r || !Array.isArray(r.highlights)) return false;
    const before = JSON.stringify(syncData());
    const del = Object.assign({}, r.del || {});
    Object.keys(state.del).forEach((k) => { del[k] = Math.max(del[k] || 0, state.del[k]); });
    const pick = (a, b) => { const m = new Map(); [...a, ...b].forEach((x) => { if (!x || !x.id || del[x.id]) return; const o = m.get(x.id); if (!o || (x.u || x.created || 0) > (o.u || o.created || 0)) m.set(x.id, x); }); return [...m.values()]; };
    state.highlights = pick(state.highlights, r.highlights);
    const bm = new Map(); pick(state.bookmarks, r.bookmarks || []).forEach((b) => { const o = bm.get(b.ch); if (!o || (b.u || 0) > (o.u || 0)) bm.set(b.ch, b); });
    state.bookmarks = [...bm.values()];
    state.del = del;
    if (r.pos && (r.pos.t || 0) > (state.pos.t || 0)) state.pos = r.pos;
    takeSnap();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    const changed = JSON.stringify(syncData()) !== before;
    if (changed) { if (cur >= 0) { repaint(); updateBookmarkBtn(); } else render(-1); }
    return changed;
  }

  /* ---------- 공통 UI ---------- */
  let toastTimer;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1800); }
  function openLayer(el) { $("#scrim").classList.add("show"); el.classList.add("show"); }
  function closeLayers() { $$(".drawer.show, .sheet.show").forEach((e) => e.classList.remove("show")); $("#scrim").classList.remove("show"); }

  function applySettings() {
    const s = state.settings;
    document.documentElement.style.setProperty("--fs", s.fs + "px");
    document.documentElement.dataset.theme = s.theme;
    document.documentElement.dataset.font = s.font;
    document.documentElement.classList.toggle("big", !!s.big);
    $$("#set-big button").forEach((b) => b.classList.toggle("on", (b.dataset.v === "on") === !!s.big));
    $$("#set-rate button").forEach((b) => b.classList.toggle("on", +b.dataset.v === +s.rate));
    $$("#set-theme button").forEach((b) => b.classList.toggle("on", b.dataset.v === s.theme));
    $$("#set-font button").forEach((b) => b.classList.toggle("on", b.dataset.v === s.font));
    $("#fs-val").textContent = s.fs;
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = s.theme === "dark" ? "#0E0F24" : "#1D2147";
  }

  /* ---------- 렌더링 ---------- */
  const SEASON_DEFAULT = [["1~5월", "봄 다지기"], ["6~7월", "여름 식히기"], ["8~10월", "가을 채우기"], ["11~12월", "겨울 충전"]];
  function currentSeason() {
    const m = new Date().getMonth() + 1;
    return m <= 5 ? 0 : m <= 7 ? 1 : m <= 10 ? 2 : 3;
  }
  /* ---------- 운세 전광판 ----------
     월별 흐름은 '월별 흐름' 장(.month 12개)에서 자동으로 읽고, 핵심 이슈·행운 정보·흐르는 문구는 book.dashboard 에서 가져옵니다. */
  function monthData() {
    const c = book.chapters.find((x) => /class="month/.test(x.html)); if (!c) return null;
    const d = document.createElement("div"); d.innerHTML = c.html;
    const ms = Array.from(d.querySelectorAll(".month")).slice(0, 12).map((m) => {
      const em = m.querySelector("em.lv"); const ps = m.querySelectorAll("p");
      const lv = em ? (["best", "up", "warn", "mid"].find((k) => em.classList.contains(k)) || "mid") : "mid";
      const sp = m.querySelector("h4 span"); const last = ps.length ? ps[ps.length - 1].textContent.trim() : "";
      const first = (last.match(/^.*?[.!?。！？](\s|$)/) || [last])[0].trim();
      return { lv, gz: sp ? sp.textContent.trim() : "", tip: first };
    });
    return ms.length === 12 ? { ch: book.chapters.indexOf(c), list: ms } : null;
  }
  function boardMonth() {
    const y = parseInt(book.year || (String(book.title).match(/20\d\d/) || [0])[0], 10), now = new Date();
    if (!y || now.getFullYear() === y) return { i: now.getMonth(), soon: false };
    return now.getFullYear() < y ? { i: 0, soon: true } : { i: 11, soon: false };
  }
  function renderBoard() {
    const db = book.dashboard || {}, md = monthData();
    if (!md && !db.issues) return "";
    const bm = boardMonth(), m = md ? md.list[bm.i] : null;
    const go = (id) => { const i = book.chapters.findIndex((c) => c.id === id); return i >= 0 ? ` data-go="${i}"` : ""; };
    const months = T("months"), short = T("mShort");
    const ticker = (db.ticker || []).filter(Boolean);
    return `<section class="board" aria-label="${esc(T("board", { Y: book.year || "" }))}">
      <div class="board-head"><span class="led-dot"></span>${esc(T("board", { Y: book.year || "" }))}</div>
      ${ticker.length ? `<div class="ticker"><div class="ticker-track"><span>${ticker.map(esc).join(" ◆ ")}</span><span aria-hidden="true">${ticker.map(esc).join(" ◆ ")}</span></div></div>` : ""}
      ${m ? `<button class="now-card"${md ? ` data-go="${md.ch}"` : ""}>
        <span class="now-k">${T(bm.soon ? "nextUp" : "thisMonth")}</span>
        <span class="now-m">${esc(months[bm.i])}${m.gz ? ` <small>${esc(m.gz)}</small>` : ""}</span>
        <em class="lvb ${m.lv}">${T("lv_" + m.lv)}</em>
        <span class="now-tip">${esc(m.tip)}</span></button>` : ""}
      ${md ? `<div class="mbar" role="list" aria-label="${esc(T("yearFlow"))}">${md.list.map((x, i) => `<button role="listitem" class="mb ${x.lv}${i === bm.i ? " cur" : ""}" data-go="${md.ch}" aria-label="${esc(months[i] + " " + T("lv_" + x.lv))}"><i></i><span>${esc(short[i])}</span></button>`).join("")}</div>
        <div class="mlegend">${["best", "up", "mid", "warn"].map((k) => `<span><i class="${k}"></i>${T("lv_" + k)}</span>`).join("")}</div>` : ""}
      ${db.issues ? `<div class="issues">${db.issues.map((x) => `<button class="iss ${esc(x.tone || "mid")}"${go(x.ch)}><span class="iss-k">${esc(x.icon || "")} ${esc(x.label)}</span><b>${esc(x.value)}</b></button>`).join("")}</div>` : ""}
      ${db.lucky ? `<div class="lucky"${go(db.luckyCh || "key")}>${db.lucky.map((x) => `<span><small>${esc(x[0])}</small>${esc(x[1])}</span>`).join("")}</div>` : ""}
    </section>`;
  }

  function renderCover() {
    const seasons = book.seasons || SEASON_DEFAULT, now = currentSeason();
    const resumed = state.pos.ch >= 0;
    const pct = resumed ? Math.round(((state.pos.ch + (state.pos.y || 0)) / book.chapters.length) * 100) : 0;
    const year = book.year || (String(book.title).match(/20\d\d/) || [""])[0];
    return `<section class="cover">
      <div class="cover-top">
        ${opt.back ? `<a href="${esc(opt.back.href)}"><svg class="ico" style="width:18px;height:18px" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>${esc(opt.back.label)}</a>` : `<span class="brand"><i class="logo"></i>FATE MAP DIARY</span>`}
        <span>${opt.offlineLabel ? `<svg class="ico" style="width:14px;height:14px;stroke:#D6B66F;stroke-width:2.4" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>${esc(opt.offlineLabel)}` : ""}</span>
      </div>
      <div class="cover-head">
        <p class="year">${esc(year)}</p>
        <div class="seal" role="img" aria-label="${esc(T("sealLabel", { N: book.owner || "" }))}"></div>
      </div>
      <h1>${book.owner ? T("coverTitle", { N: esc(book.owner), T: esc(book.diaryTitle || book.title) }) : esc(book.diaryTitle || book.title)}</h1>
      <p class="tagline">${esc(book.tagline || book.topic || "")}</p>
      ${renderBoard() || `<div class="seasons">${seasons.map((x, i) => `<div class="season s${i}${i === now ? " now" : ""}"><small>${esc(x[0])}</small><b>${esc(x[1])}</b></div>`).join("")}</div>`}
      <div class="spacer"></div>
      <button class="start-btn" data-resume="1"><span>${T(resumed ? "resume" : "start")}</span><small>${resumed ? esc((book.chapters[state.pos.ch] || {}).label || "") + " · " + pct + "%" : T("chapters", { n: book.chapters.length })}</small></button>
      <div class="cover-prog"><i style="width:${pct}%"></i></div>
      <div class="cover-btns"><button data-open="toc">${T("tocBtn")}</button><button data-open="listen">${T("listenBtn")}</button><button data-open="big">${T(state.settings.big ? "bigOffBtn" : "bigBtn")} <b style="font-size:21px">${L() === "ko" ? "가" : "A"}</b></button><button data-open="lang" class="lang-btn">🌐 ${esc(window.FateI18n ? FateI18n.name(L()) : "")}</button></div>
      <p class="foot"><i class="logo"></i>${T("foot")}<br>${esc(book.counselor || "FateMap")}</p>
    </section>`;
  }

  function render(ch, opts = {}) {
    hideToolbar();
    if (!opts.keepSpeech) stopSpeech();
    cur = Math.max(-1, Math.min(ch, book.chapters.length - 1));
    const page = $("#page");
    if (cur === -1) {
      document.body.classList.add("on-cover");
      page.innerHTML = renderCover();
      $("#title").textContent = book.title;
    } else {
      document.body.classList.remove("on-cover");
      const c = book.chapters[cur];
      const prev = cur > 0 ? book.chapters[cur - 1] : null, next = book.chapters[cur + 1];
      page.innerHTML = `<article class="chapter" data-ch="${cur}">
          <span class="label">${esc(c.label)}</span><h2>${esc(c.title)}</h2>
          <div class="content">${c.html}</div>
        </article>
        <nav class="chapter-nav">
          <button class="prev" data-go="${cur - 1}"><small>${T("prev")}</small>${prev ? esc(prev.title) : T("cover")}</button>
          <button class="next" data-go="${cur + 1}" ${next ? "" : "disabled"}><small>${T("next")}</small>${next ? esc(next.title) : ""}</button>
        </nav>`;
      $("#title").textContent = c.label;
      paintHighlights();
    }
    updateBookmarkBtn();
    if (opts.block != null) scrollToBlock(opts.block);
    else if (opts.y != null) requestAnimationFrame(() => window.scrollTo(0, opts.y * (document.documentElement.scrollHeight - innerHeight)));
    else window.scrollTo(0, 0);
    if (cur >= 0) { state.pos = { ch: cur, y: opts.y || 0 }; save(); }
    updateProgress();
    showBars();
  }

  function contentEl() { return $("#page .content"); }

  /* ---------- 형광펜 ---------- */
  function textOffset(root, node, offset) {
    const r = document.createRange(); r.setStart(root, 0); r.setEnd(node, offset); return r.toString().length;
  }
  function paintHighlights() {
    const root = contentEl(); if (!root) return;
    const list = state.highlights.filter((h) => h.ch === ck(book.chapters[cur])).sort((a, b) => a.start - b.start);
    list.forEach((h) => wrapRange(root, h));
  }
  function wrapRange(root, h) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; let pos = 0, n;
    while ((n = walker.nextNode())) { const len = n.nodeValue.length; if (pos + len > h.start && pos < h.end) nodes.push([n, pos]); pos += len; if (pos >= h.end) break; }
    nodes.forEach(([node, p]) => {
      const s = Math.max(0, h.start - p), e = Math.min(node.nodeValue.length, h.end - p);
      if (e <= s || !node.nodeValue.slice(s, e).trim()) return;
      let target = node;
      if (s > 0) target = target.splitText(s);
      if (e - s < target.nodeValue.length) target.splitText(e - s);
      const m = document.createElement("mark");
      m.className = `hl ${h.color}${h.note ? " has-note" : ""}`; m.dataset.id = h.id;
      if (h.note) m.title = h.note;
      target.parentNode.insertBefore(m, target); m.appendChild(target);
    });
  }
  function repaint() { const y = scrollY; const root = contentEl(); if (!root) return; root.innerHTML = book.chapters[cur].html; paintHighlights(); window.scrollTo(0, y); }

  function selectionInfo() {
    const sel = getSelection(); const root = contentEl();
    if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    if (!root.contains(r.commonAncestorContainer)) return null;
    let start = textOffset(root, r.startContainer, r.startOffset), end = textOffset(root, r.endContainer, r.endOffset);
    const text = r.toString();
    // 앞뒤 공백 제거
    const lead = text.length - text.trimStart().length, trail = text.length - text.trimEnd().length;
    start += lead; end -= trail;
    if (end - start < 1) return null;
    return { start, end, text: text.trim().replace(/\s+/g, " "), rect: r.getBoundingClientRect() };
  }

  function addHighlight(info, color) {
    const h = { id: uid(), ch: ck(book.chapters[cur]), start: info.start, end: info.end, text: info.text, color, note: "", created: Date.now() };
    state.highlights.push(h); save(); lastColor = color;
    getSelection().removeAllRanges(); repaint(); return h;
  }

  /* 툴바 */
  function showToolbar(rect, mode, h) {
    const tb = $("#hl-toolbar");
    tb.dataset.mode = mode;
    $$(".swatch", tb).forEach((s) => s.classList.toggle("active", !!h && s.dataset.c === h.color));
    $("#tb-del").hidden = mode !== "edit";
    $("#tb-copy").hidden = mode !== "new";
    $("#tb-listen").hidden = mode !== "new" || !canSpeak();
    tb.classList.add("show");
    const w = tb.offsetWidth, hgt = tb.offsetHeight;
    const touch = matchMedia("(pointer:coarse)").matches;
    let top = touch ? rect.bottom + scrollY + 14 : rect.top + scrollY - hgt - 10;
    if (!touch && rect.top < hgt + 70) top = rect.bottom + scrollY + 10;
    let left = rect.left + scrollX + rect.width / 2 - w / 2;
    left = Math.max(8, Math.min(left, innerWidth - w - 8));
    tb.style.top = top + "px"; tb.style.left = left + "px";
  }
  function hideToolbar() { const tb = $("#hl-toolbar"); if (tb) tb.classList.remove("show"); editingId = null; pendingRange = null; }

  let selTimer;
  function onSelectionChange() {
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      const info = selectionInfo();
      if (info) { pendingRange = info; editingId = null; showToolbar(info.rect, "new"); }
      else if ($("#hl-toolbar").dataset.mode === "new") hideToolbar();
    }, 180);
  }

  function onToolbar(e) {
    const btn = e.target.closest("button"); if (!btn) return;
    const mode = $("#hl-toolbar").dataset.mode;
    if (btn.classList.contains("swatch")) {
      const c = btn.dataset.c;
      if (mode === "new" && pendingRange) { addHighlight(pendingRange, c); toast(T("hlAdded", { c: T(c) })); }
      else if (mode === "edit") { const h = findH(editingId); if (h) { h.color = c; lastColor = c; save(); repaint(); } }
      hideToolbar();
    } else if (btn.id === "tb-note") {
      let h = mode === "edit" ? findH(editingId) : (pendingRange ? addHighlight(pendingRange, lastColor) : null);
      hideToolbar(); if (h) openNote(h.id);
    } else if (btn.id === "tb-del") {
      state.highlights = state.highlights.filter((x) => x.id !== editingId); save(); repaint(); hideToolbar(); toast(T("hlDel"));
    } else if (btn.id === "tb-listen") {
      const node = getSelection().rangeCount ? getSelection().getRangeAt(0).startContainer : null;
      const el = node && (node.nodeType === 1 ? node : node.parentElement).closest(BLOCK_SEL);
      getSelection().removeAllRanges(); hideToolbar(); startSpeech(el ? sIndexOf(el) : curSIndex());
    } else if (btn.id === "tb-copy") {
      const t = pendingRange && pendingRange.text; if (t) copyText(t); getSelection().removeAllRanges(); hideToolbar();
    }
  }
  const findH = (id) => state.highlights.find((x) => x.id === id);

  /* 메모 시트 */
  function openNote(id) {
    const h = findH(id); if (!h) return;
    const sh = $("#note-sheet"); sh.dataset.id = id;
    $(".quote", sh).className = "quote " + h.color; $(".quote", sh).textContent = h.text;
    $("textarea", sh).value = h.note || "";
    openLayer(sh); setTimeout(() => $("textarea", sh).focus(), 250);
  }
  function saveNote() {
    const sh = $("#note-sheet"); const h = findH(sh.dataset.id);
    if (h) { h.note = $("textarea", sh).value.trim(); h.edited = Date.now(); save(); if (book.chapters[cur] && ck(book.chapters[cur]) === h.ch) repaint(); toast(T(h.note ? "noteSaved" : "noteCleared")); }
    closeLayers();
  }

  /* ---------- 책갈피 ---------- */
  function blocks() { const r = contentEl(); return r ? $$(BLOCK_SEL, r) : []; }
  function currentBlockIndex() {
    const list = blocks(); const top = 70;
    for (let i = 0; i < list.length; i++) { const b = list[i].getBoundingClientRect(); if (b.bottom > top) return i; }
    return 0;
  }
  function scrollToBlock(i) {
    requestAnimationFrame(() => { const el = blocks()[i]; if (el) { window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 80); el.style.transition = "background .6s"; el.style.background = "var(--gold-soft)"; setTimeout(() => (el.style.background = ""), 1200); } });
  }
  function chapterBookmark() { return cur >= 0 ? state.bookmarks.find((b) => b.ch === ck(book.chapters[cur])) : null; }
  function updateBookmarkBtn() { const b = $("#btn-bookmark"); b.classList.toggle("on", !!chapterBookmark()); b.style.visibility = cur < 0 ? "hidden" : "visible"; }
  function toggleBookmark() {
    if (cur < 0) return;
    const ex = chapterBookmark();
    if (ex) { state.bookmarks = state.bookmarks.filter((b) => b !== ex); toast(T("bmOff")); }
    else {
      const i = currentBlockIndex(); const el = blocks()[i];
      state.bookmarks.push({ id: uid(), ch: ck(book.chapters[cur]), block: i, snippet: el ? el.textContent.trim().replace(/\s+/g, " ").slice(0, 60) : "", created: Date.now() });
      toast(T("bmOn"));
    }
    save(); updateBookmarkBtn();
  }

  /* ---------- 서랍(목차·책갈피·형광펜) ---------- */
  let tab = "toc", hlFilter = "all";
  const chIndex = (id) => book.chapters.findIndex((c) => ck(c) === id);
  function renderDrawer() {
    $$(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    const body = $("#tab-body");
    $("#export-bar").hidden = tab === "toc";
    if (tab === "toc") {
      body.innerHTML = `<nav class="toc"><a href="#" data-go="-1" class="${cur === -1 ? "cur" : ""}"><small>COVER</small>${T("cover")}</a>` +
        book.chapters.map((c, i) => {
          const nh = state.highlights.filter((h) => h.ch === ck(c)).length, bm = state.bookmarks.some((b) => b.ch === ck(c));
          return `<a href="#" data-go="${i}" class="${i === cur ? "cur" : ""}"><span class="mk">${bm ? "🔖" : ""}${nh ? " ✎" + nh : ""}</span><small>${esc(c.label)}</small>${esc(c.title)}</a>`;
        }).join("") + `</nav>`;
    } else if (tab === "bm") {
      const list = state.bookmarks.slice().sort((a, b) => chIndex(a.ch) - chIndex(b.ch) || a.block - b.block);
      body.innerHTML = list.length ? list.map((b) => { const c = book.chapters[chIndex(b.ch)]; return c ? `<div class="item" data-bm="${b.id}"><button class="del" data-delbm="${b.id}" aria-label="${T("del")}">✕</button><div class="meta">🔖 ${esc(c.label)} · ${fmtDate(b.created)}</div><div><b>${esc(c.title)}</b></div><div class="meta" style="margin-top:4px">${esc(b.snippet)}…</div></div>` : ""; }).join("")
        : `<p class="empty">${T("bmEmpty")}</p>`;
    } else {
      let list = state.highlights.slice().sort((a, b) => chIndex(a.ch) - chIndex(b.ch) || a.start - b.start);
      if (hlFilter === "note") list = list.filter((h) => h.note); else if (hlFilter !== "all") list = list.filter((h) => h.color === hlFilter);
      const f = `<div class="filter">${[["all", T("all")], ["note", T("notesOnly")], ...COLORS.map((c) => [c, T(c)])].map(([v, l]) => `<button data-f="${v}" class="${hlFilter === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
      body.innerHTML = f + (list.length ? list.map((h) => { const c = book.chapters[chIndex(h.ch)]; return c ? `<div class="item" data-hl="${h.id}"><button class="del" data-delhl="${h.id}" aria-label="${T("del")}">✕</button><div class="meta">${esc(c.label)} · ${fmtDate(h.created)}</div><div class="quote ${h.color}">${esc(h.text)}</div>${h.note ? `<div class="memo">✎ ${esc(h.note)}</div>` : ""}</div>` : ""; }).join("")
        : `<p class="empty">${T("hlEmpty")}</p>`);
    }
  }
  function onDrawerClick(e) {
    const t = e.target;
    if (t.closest(".tabs button")) { tab = t.closest("button").dataset.tab; renderDrawer(); return; }
    if (t.dataset.f) { hlFilter = t.dataset.f; renderDrawer(); return; }
    if (t.dataset.delbm) { state.bookmarks = state.bookmarks.filter((b) => b.id !== t.dataset.delbm); save(); renderDrawer(); updateBookmarkBtn(); return; }
    if (t.dataset.delhl) { if (confirm(T("delHlQ"))) { state.highlights = state.highlights.filter((h) => h.id !== t.dataset.delhl); save(); if (cur >= 0) repaint(); renderDrawer(); } return; }
    const go = t.closest("[data-go]"); if (go) { e.preventDefault(); closeLayers(); render(+go.dataset.go); return; }
    const bm = t.closest("[data-bm]"); if (bm) { const b = state.bookmarks.find((x) => x.id === bm.dataset.bm); closeLayers(); render(chIndex(b.ch), { block: b.block }); return; }
    const hl = t.closest("[data-hl]"); if (hl) { const h = findH(hl.dataset.hl); closeLayers(); render(chIndex(h.ch)); requestAnimationFrame(() => { const m = $(`mark[data-id="${h.id}"]`); if (m) { window.scrollTo(0, m.getBoundingClientRect().top + scrollY - innerHeight / 3); $$(`mark[data-id="${h.id}"]`).forEach((x) => x.classList.add("flash")); } }); }
  }

  /* ---------- 내보내기 / 백업 ---------- */
  function exportText() {
    const lines = [book.owner ? T("logTitle", { T: book.title, N: book.owner }) : T("logTitleNoName", { T: book.title }), ""];
    book.chapters.forEach((c) => {
      const hs = state.highlights.filter((h) => h.ch === ck(c)).sort((a, b) => a.start - b.start);
      const bm = state.bookmarks.some((b) => b.ch === ck(c));
      if (!hs.length && !bm) return;
      lines.push(`■ ${c.label} — ${c.title}${bm ? " 🔖" : ""}`);
      hs.forEach((h) => { lines.push(`  “${h.text}”`); if (h.note) lines.push(`    ✎ ${h.note}`); });
      lines.push("");
    });
    return lines.join("\n");
  }
  function copyText(t) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(T("copied")), () => {
      const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast(T("copied")); } catch (e) {} ta.remove();
    });
  }
  function shareNotes() {
    const t = exportText();
    if (navigator.share) navigator.share({ title: book.title, text: t }).catch(() => {});
    else copyText(t);
  }
  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function backup() { download(`fatemap-${book.id}-기록.json`, JSON.stringify({ book: book.id, at: Date.now(), bookmarks: state.bookmarks, highlights: state.highlights }, null, 1), "application/json"); toast(T("backupSaved")); }
  function restore(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const d = JSON.parse(fr.result); if (d.book !== book.id) throw new Error(T("otherBook"));
        const ids = new Set(state.highlights.map((h) => h.id)); d.highlights.forEach((h) => ids.has(h.id) || state.highlights.push(h));
        const bids = new Set(state.bookmarks.map((b) => b.ch)); d.bookmarks.forEach((b) => bids.has(b.ch) || state.bookmarks.push(b));
        save(); if (cur >= 0) repaint(); renderDrawer(); updateBookmarkBtn(); toast(T("restored"));
      } catch (e) { alert(T("restoreFail") + e.message); }
    };
    fr.readAsText(file);
  }

  /* ---------- 스크롤 · 진행률 ---------- */
  function updateProgress() {
    const n = book.chapters.length + 1, max = document.documentElement.scrollHeight - innerHeight;
    const f = max > 0 ? Math.min(1, scrollY / max) : 1;
    $("#progress").style.width = ((cur + 1 + f) / n) * 100 + "%";
  }
  function showBars() { $(".topbar").classList.remove("hide"); $(".bottombar").classList.remove("hide"); }
  let lastY = 0, saveTimer;
  function onScroll() {
    const y = scrollY;
    if (y > lastY + 12 && y > 80 && !$("#hl-toolbar").classList.contains("show")) { $(".topbar").classList.add("hide"); $(".bottombar").classList.add("hide"); }
    else if (y < lastY - 12 || y + innerHeight >= document.documentElement.scrollHeight - 4) showBars();
    lastY = y; updateProgress();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { const max = document.documentElement.scrollHeight - innerHeight; state.pos = { ch: cur, y: max > 0 ? y / max : 0 }; save(); }, 300);
  }

  /* ---------- 소리로 듣기 (기기에 들어 있는 한국어 음성 사용 → 인터넷 없어도 됨) ---------- */
  const synth = window.speechSynthesis;
  const sp = { on: false, block: 0, parts: [], part: 0, token: 0 };
  function curSIndex() { const el = blocks()[currentBlockIndex()]; return el ? sIndexOf(el) : 0; }
  function canSpeak() { return !!(synth && window.SpeechSynthesisUtterance); }
  /* 카카오톡 등 앱 안의 화면에는 소리로 듣기가 없음 → 인터넷 앱으로 다시 열기 */
  const UA = navigator.userAgent, inKakao = /KAKAOTALK/i.test(UA), inAndroid = /Android/i.test(UA);
  const inApp = inKakao || /NAVER\(inapp|Instagram|FBAN|FBAV|DaumApps|; wv\)/i.test(UA);
  const canOpenExt = inKakao || (inApp && inAndroid);
  function openExternal() {
    const u = location.href.split("#")[0];
    if (inKakao) location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(u);
    else location.href = "intent://" + u.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;end";
  }
  async function copyAddress() {
    const u = location.href.split("#")[0]; let ok = false;
    try { await navigator.clipboard.writeText(u); ok = true; }
    catch (e) { const t = document.createElement("textarea"); t.value = u; document.body.appendChild(t); t.select(); try { ok = document.execCommand("copy"); } catch (x) {} t.remove(); }
    toast(ok ? T("extCopied") : u);
  }
  const PROV = { kakao: () => (L() === "ko" ? "카카오" : "Kakao"), google: () => "Google" };
  function showExt() {                                     // 지금 로그인한 방법을 알려 줘야 다른 계정으로 들어가 리포트가 안 보이는 일을 막음
    const ps = (window.FATE_PROVIDERS || []).filter((p) => PROV[p]);
    $("#ext-login").innerHTML = ps.length ? T("extLogin", { P: ps.map((p) => PROV[p]()).join(" / ") }) : T("extLoginAny");
    $("#ext-login").hidden = !!window.FATE_LINK;           // 개인 링크는 로그인이 필요 없음
    openLayer($("#ext-sheet"));
  }
  function setupExternal() {
    $("#ext-open").hidden = !canOpenExt;
    $("#ext-open").onclick = openExternal;
    $("#ext-bar-open").onclick = showExt;
    $("#ext-copy").onclick = copyAddress;
    $("#ext-close").onclick = closeLayers;
    const seen = () => { try { return sessionStorage.getItem("fm-ext-x"); } catch (e) { return null; } };
    $("#ext-bar").hidden = canSpeak() || !canOpenExt || !!seen();
    $("#ext-bar-x").onclick = () => { $("#ext-bar").hidden = true; try { sessionStorage.setItem("fm-ext-x", "1"); } catch (e) {} };
  }
  const ALT_VOICE = { mn: "ru" };                         // 몽골어 음성이 없는 기기가 많아 러시아어(키릴 문자) 음성으로 대신 읽기
  function voicesFor(l) { return synth.getVoices().filter((v) => String(v.lang).toLowerCase().replace("_", "-").startsWith(l)); }
  function hasVoice() { return voicesFor(cLang).length > 0; }
  function pickVoice() {
    let vs = voicesFor(cLang); if (!vs.length && ALT_VOICE[cLang]) vs = voicesFor(ALT_VOICE[cLang]);
    return vs.find((v) => v.localService && /yuna|sora|google|female|여/i.test(v.name)) || vs.find((v) => v.localService) || vs[0] || null;
  }
  function sBlocks() { const all = blocks(); return all.filter((el) => !all.some((o) => o !== el && o.contains(el))); }   // 겹친 블록은 바깥 것만
  function sIndexOf(el) { const l = sBlocks(); const i = l.findIndex((b) => b === el || b.contains(el)); return i < 0 ? 0 : i; }
  function splitText(t) {
    const out = [];
    t.split(/\n+/).map((x) => x.replace(/[✓✔✎★☆●○◆◇■□▶►▷→←↑↓※•♥♡🔖]/gu, " ").replace(/\s+/g, " ").trim()).filter(Boolean).join("\n").split(/\n|(?<=[.!?。…”"’)！？])\s+|(?<=[。！？])/).forEach((s) => { while (s.length > 160) { let k = s.lastIndexOf(" ", 160); if (k < 60) k = 160; out.push(s.slice(0, k)); s = s.slice(k).trim(); } if (s) out.push(s); });
    return out;
  }
  function markSpeaking() {
    $$(".speaking").forEach((e) => e.classList.remove("speaking"));
    const el = sBlocks()[sp.block]; if (!el) return;
    el.classList.add("speaking");
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight - 150) window.scrollTo({ top: r.top + scrollY - 110, behavior: "smooth" });
  }
  function speakNext() {
    const my = sp.token;
    if (!sp.on) return;
    const list = sBlocks();
    while (sp.part >= sp.parts.length) {
      if (sp.parts.length) sp.block++;
      if (sp.block >= list.length) {                                 // 장 끝 → 다음 장으로 이어서
        if (cur < book.chapters.length - 1) { render(cur + 1, { keepSpeech: true }); sp.block = 0; sp.parts = []; sp.part = 0; const t = sp.token; return setTimeout(() => { if (t === sp.token) speakNext(); }, 400); }
        stopSpeech(); toast(T("readDone")); return;
      }
      const el = list[sp.block];
      sp.parts = el ? splitText(el.innerText || el.textContent) : []; sp.part = 0;
      if (sp.parts.length) markSpeaking();
      else { sp.parts = [""]; sp.part = 1; }
    }
    const u = new SpeechSynthesisUtterance(sp.parts[sp.part]);
    const v = pickVoice(); if (v) u.voice = v;
    u.lang = v ? v.lang : (window.FateI18n ? FateI18n.tts(cLang) : "ko-KR"); u.rate = state.settings.rate || 1;
    u.onend = () => { if (my !== sp.token) return; sp.part++; speakNext(); };
    u.onerror = (e) => { if (my !== sp.token || e.error === "interrupted" || e.error === "canceled") return; stopSpeech(); toast(T("readStopped")); };
    synth.speak(u);
  }
  function startSpeech(i) {
    if (!canSpeak()) { showExt(); return; }
    if (cur < 0) { const p = state.pos; render(p.ch >= 0 ? p.ch : 0, p.ch >= 0 ? { y: p.y, keepSpeech: true } : { keepSpeech: true }); return setTimeout(() => startSpeech(curSIndex()), 350); }
    synth.cancel(); sp.token++;
    if (synth.getVoices().length && !hasVoice()) toast(T("noVoice", { L: window.FateI18n ? FateI18n.name(cLang) : cLang }));
    Object.assign(sp, { on: true, block: Math.max(0, i), parts: [], part: 0 });
    document.body.classList.add("listening"); $("#player").classList.add("show"); updatePlayer();
    speakNext();
  }
  function pauseSpeech() { sp.on = false; sp.token++; synth && synth.cancel(); sp.parts = []; sp.part = 0; updatePlayer(); }
  function stopSpeech() {
    if (!sp.on && !document.body.classList.contains("listening")) return;
    pauseSpeech(); document.body.classList.remove("listening");
    const pl = $("#player"); if (pl) pl.classList.remove("show");
    $$(".speaking").forEach((e) => e.classList.remove("speaking"));
  }
  function skip(d) { const was = sp.on; pauseSpeech(); sp.block = Math.max(0, Math.min(sBlocks().length - 1, sp.block + d)); markSpeaking(); if (was) { sp.on = true; sp.token++; speakNext(); } }
  function updatePlayer() {
    const pl = $("#player"); if (!pl) return;
    $("#pl-play").innerHTML = sp.on ? `❚❚<small>${T("plPause")}</small>` : `▶<small>${T("plResume")}</small>`;
    $("#pl-rate").innerHTML = `${T("rate", { r: state.settings.rate || 1 })}<small>${T("plSpeed")}</small>`;
  }
  const RATES = [0.8, 1, 1.2, 1.5];
  function onPlayer(e) {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "pl-play") { if (sp.on) pauseSpeech(); else { sp.on = true; sp.token++; sp.parts = []; sp.part = 0; markSpeaking(); speakNext(); updatePlayer(); } }
    else if (b.id === "pl-prev") skip(-1);
    else if (b.id === "pl-next") skip(1);
    else if (b.id === "pl-rate") { const r = state.settings.rate || 1; state.settings.rate = RATES[(RATES.indexOf(r) + 1) % RATES.length]; save(); applySettings(); updatePlayer(); if (sp.on) { pauseSpeech(); sp.on = true; sp.token++; speakNext(); updatePlayer(); } }
    else if (b.id === "pl-close") stopSpeech();
  }

  /* ---------- 큰 글씨 모드 ---------- */
  function setBig(on) {
    const s = state.settings;
    if (on && !s.big) { s.fsNormal = s.fs; s.fs = Math.max(s.fs, 25); }
    if (!on && s.big) s.fs = s.fsNormal || 19;
    s.big = on; applySettings(); save();
    if (cur < 0) render(-1);
    toast(T(on ? "bigOn" : "bigOff"));
  }

  /* ---------- 언어 ---------- */
  function viewFor(l) {
    const tr = l !== "ko" && base.i18n && base.i18n[l];
    if (!tr || !Array.isArray(tr.chapters) || !tr.chapters.length) return { b: base, lang: "ko" };
    return { b: Object.assign({}, base, tr, { chapters: tr.chapters }), lang: l };
  }
  function renderLangs() {
    const box = $("#set-lang"); if (!box || !window.FateI18n) return;
    const has = (l) => l === "ko" || !!(base.i18n && base.i18n[l]);
    box.innerHTML = FateI18n.LANGS.map(([c, n]) => `<button data-l="${c}" class="${c === L() ? "on" : ""}${has(c) ? "" : " nt"}" lang="${c}">${esc(n)}</button>`).join("");
  }
  function applyLang(silent) {
    const v = viewFor(L());
    book = v.b; cLang = v.lang;
    document.documentElement.dataset.clang = cLang;
    if (window.FateI18n) FateI18n.apply();
    renderLangs(); updatePlayer();
    document.title = `${book.title}${book.owner ? " · " + book.owner : ""} | FateMap`;
    if (!silent && L() !== cLang) toast(T("notTranslated", { L: FateI18n.name(L()) }));
  }
  function setLang(l) {
    if (!window.FateI18n || l === L()) return;
    stopSpeech(); FateI18n.setLang(l); applyLang(false); takeSnap();
    if (opt.onLang) opt.onLang(l);
    render(cur, cur >= 0 ? { y: state.pos.y } : {});
  }

  /* ---------- 초기화 ---------- */
  function init(b, options) {
    base = book = b; opt = options || {}; KEY = opt.storageKey || "fatemap-ebook:" + b.id; state = load();
    applyLang(true);
    takeSnap();
    if (state.settings.theme === "sepia") state.settings.theme = "hanji";
    applySettings();
    setupExternal();

    document.addEventListener("selectionchange", onSelectionChange);
    const tb = $("#hl-toolbar");
    tb.addEventListener("pointerdown", (e) => e.preventDefault());
    tb.addEventListener("mousedown", (e) => e.preventDefault());
    tb.addEventListener("click", onToolbar);

    document.addEventListener("click", (e) => {
      const t = e.target;
      const m = t.closest && t.closest("mark.hl");
      if (m && getSelection().isCollapsed) { editingId = m.dataset.id; const h = findH(editingId); showToolbar(m.getBoundingClientRect(), "edit", h); e.stopPropagation(); return; }
      const op = t.closest && t.closest("#page [data-open]");
      if (op) { const w = op.dataset.open; if (w === "set") openLayer($("#settings")); else if (w === "big") setBig(!state.settings.big); else if (w === "listen") startSpeech(0); else if (w === "lang") { openLayer($("#settings")); } else { tab = "toc"; renderDrawer(); openLayer($("#drawer")); } return; }
      if (t.closest && t.closest("#page [data-resume]")) { const p = state.pos; render(p.ch >= 0 ? p.ch : 0, p.ch >= 0 ? { y: p.y } : {}); return; }
      const go = t.closest && t.closest("#page [data-go]"); if (go) { render(+go.dataset.go); return; }
      if (!t.closest("#hl-toolbar") && getSelection().isCollapsed) {
        if ($("#hl-toolbar").classList.contains("show")) hideToolbar();
        else if (t.closest("#page") && !t.closest("button, a")) { $(".topbar").classList.toggle("hide"); $(".bottombar").classList.toggle("hide"); }
      }
    });

    $("#btn-menu").onclick = $("#bb-toc").onclick = () => { tab = "toc"; renderDrawer(); openLayer($("#drawer")); };
    $("#bb-notes").onclick = () => { tab = "hl"; renderDrawer(); openLayer($("#drawer")); };
    $("#bb-bm").onclick = () => { tab = "bm"; renderDrawer(); openLayer($("#drawer")); };
    $("#btn-bookmark").onclick = toggleBookmark;
    $("#btn-settings").onclick = $("#bb-set").onclick = () => openLayer($("#settings"));
    $("#scrim").onclick = closeLayers;
    $("#drawer").addEventListener("click", onDrawerClick);
    $("#ex-share").onclick = shareNotes;
    $("#ex-backup").onclick = backup;
    $("#ex-restore").onclick = () => $("#restore-file").click();
    $("#restore-file").onchange = (e) => { if (e.target.files[0]) restore(e.target.files[0]); e.target.value = ""; };
    $("#note-save").onclick = saveNote;
    $("#note-cancel").onclick = closeLayers;

    $("#fs-minus").onclick = () => { state.settings.fs = Math.max(13, state.settings.fs - 1); applySettings(); save(); };
    $("#fs-plus").onclick = () => { state.settings.fs = Math.min(34, state.settings.fs + 1); applySettings(); save(); };
    $("#set-big").onclick = (e) => { const v = e.target.dataset.v; if (v) setBig(v === "on"); };
    $("#set-lang").onclick = (e) => { const b = e.target.closest("[data-l]"); if (b) setLang(b.dataset.l); };
    $("#set-rate").onclick = (e) => { const v = e.target.dataset.v; if (v) { state.settings.rate = +v; applySettings(); save(); updatePlayer(); } };
    $("#bb-listen").onclick = () => { if (document.body.classList.contains("listening")) stopSpeech(); else startSpeech(curSIndex()); };
    $("#player").addEventListener("click", onPlayer);
    if (!canSpeak()) { $("#bb-listen").hidden = true; document.querySelector(".bottombar").classList.add("no-listen"); }
    else if (synth.onvoiceschanged !== undefined) synth.onvoiceschanged = () => {};
    addEventListener("pagehide", () => synth && synth.cancel());
    $("#set-theme").onclick = (e) => { const v = e.target.dataset.v; if (v) { state.settings.theme = v; applySettings(); save(); } };
    $("#set-font").onclick = (e) => { const v = e.target.dataset.v; if (v) { state.settings.font = v; applySettings(); save(); } };

    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("keydown", (e) => {
      if (e.target.matches("textarea, input")) return;
      if (e.key === "ArrowRight" && cur < book.chapters.length - 1) render(cur + 1);
      else if (e.key === "ArrowLeft" && cur > -1) render(cur - 1);
      else if (e.key === "Escape") { closeLayers(); hideToolbar(); stopSpeech(); }
    });
    addEventListener("resize", hideToolbar);

    // 마지막 읽던 곳 → 표지에서 "이어 읽기" 버튼 제공
    render(-1);
  }

  window.FateReader = { init, syncData, merge, toast: (m) => toast(m) };
})();
