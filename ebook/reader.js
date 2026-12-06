/* 훼이맵 전자책 리더 — 형광펜 · 메모 · 책갈피 · 목차 · 글자 크기 · 테마 · 듣기 · 큰 글씨
   기록은 이 기기(localStorage)에 저장되고, 회원 모드에서는 app.js가 서버와 동기화합니다. */
(function () {
  "use strict";

  const COLORS = ["yellow", "pink", "green", "blue"];
  const COLOR_NAME = { yellow: "노랑", pink: "분홍", green: "초록", blue: "파랑" };
  const BLOCK_SEL = "p, h3, h4, li, blockquote, tr, .box, .area, .month, .qa, .oil, .hcard, .point";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

  let book, KEY, state, cur = -1, opt = {}; // -1 = 표지
  let pendingRange = null, editingId = null, lastColor = "yellow";

  /* ---------- 저장 ---------- */
  function load() {
    const def = { pos: { ch: -1, y: 0 }, bookmarks: [], highlights: [], del: {}, settings: { fs: 19, theme: "hanji", font: "serif", big: false, rate: 1 } };
    try { const s = JSON.parse(localStorage.getItem(KEY)); return s ? Object.assign(def, s, { settings: Object.assign(def.settings, s.settings || {}) }) : def; }
    catch (e) { return def; }
  }
  function save() {
    stamp();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast("저장 공간이 부족합니다"); }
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
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = s.theme === "dark" ? "#0E1520" : "#1F3B5C";
  }

  /* ---------- 렌더링 ---------- */
  const SEASON_DEFAULT = [["1~5월", "봄 다지기"], ["6~7월", "여름 식히기"], ["8~10월", "가을 채우기"], ["11~12월", "겨울 충전"]];
  function sealChars(name) {
    const n = Array.from(String(name || "").replace(/\s/g, "")).slice(0, 3);
    if (n.length === 3) return [n[2], n[0], "님", n[1]];      // 오른쪽 세로줄부터: 홍길 / 동님
    if (n.length === 2) return ["님", n[0], "印", n[1]];
    return ["之", n[0] || "훼", "印", "맵"];
  }
  function currentSeason() {
    const m = new Date().getMonth() + 1;
    return m <= 5 ? 0 : m <= 7 ? 1 : m <= 10 ? 2 : 3;
  }
  function renderCover() {
    const seasons = book.seasons || SEASON_DEFAULT, now = currentSeason();
    const resumed = state.pos.ch >= 0;
    const pct = resumed ? Math.round(((state.pos.ch + (state.pos.y || 0)) / book.chapters.length) * 100) : 0;
    const year = book.year || (String(book.title).match(/20\d\d/) || [""])[0];
    return `<section class="cover">
      <div class="cover-top">
        ${opt.back ? `<a href="${esc(opt.back.href)}"><svg class="ico" style="width:18px;height:18px" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>${esc(opt.back.label)}</a>` : `<span class="brand">FATE MAP DIARY</span>`}
        <span>${opt.offlineLabel ? `<svg class="ico" style="width:14px;height:14px;stroke:#A9D4C2;stroke-width:2.4" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>${esc(opt.offlineLabel)}` : ""}</span>
      </div>
      <div class="cover-head">
        <p class="year">${esc(year)}</p>
        <div class="seal" role="img" aria-label="${esc(book.owner || "")} 님 낙관">${sealChars(book.owner).map((c) => `<span>${esc(c)}</span>`).join("")}</div>
      </div>
      <h1>${esc(book.owner ? book.owner + " 님의" : "")}<br>${esc(book.diaryTitle || book.title)}</h1>
      <p class="tagline">${esc(book.tagline || book.topic || "")}</p>
      <div class="seasons">${seasons.map((x, i) => `<div class="season s${i}${i === now ? " now" : ""}"><small>${esc(x[0])}</small><b>${esc(x[1])}</b></div>`).join("")}</div>
      <div class="spacer"></div>
      <button class="start-btn" data-resume="1"><span>${resumed ? "이어 읽기" : "읽기 시작"}</span><small>${resumed ? esc((book.chapters[state.pos.ch] || {}).label || "") + " · " + pct + "%" : book.chapters.length + "개의 장"}</small></button>
      <div class="cover-prog"><i style="width:${pct}%"></i></div>
      <div class="cover-btns"><button data-open="toc">목차 보기</button><button data-open="listen">소리로 듣기 ▶</button><button data-open="big" class="wide">${state.settings.big ? "큰 글씨 끄기" : "큰 글씨로 보기"} <b style="font-size:21px">가</b></button></div>
      <p class="foot">글자를 길게 눌러 형광펜·메모를 남겨 보세요<br>${esc(book.counselor || "훼이맵 FateMap")}</p>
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
          <button class="prev" data-go="${cur - 1}"><small>← 이전</small>${prev ? esc(prev.title) : "표지"}</button>
          <button class="next" data-go="${cur + 1}" ${next ? "" : "disabled"}><small>다음 →</small>${next ? esc(next.title) : ""}</button>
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
    const list = state.highlights.filter((h) => h.ch === book.chapters[cur].id).sort((a, b) => a.start - b.start);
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
    const h = { id: uid(), ch: book.chapters[cur].id, start: info.start, end: info.end, text: info.text, color, note: "", created: Date.now() };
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
      if (mode === "new" && pendingRange) { addHighlight(pendingRange, c); toast(`${COLOR_NAME[c]} 형광펜을 칠했어요`); }
      else if (mode === "edit") { const h = findH(editingId); if (h) { h.color = c; lastColor = c; save(); repaint(); } }
      hideToolbar();
    } else if (btn.id === "tb-note") {
      let h = mode === "edit" ? findH(editingId) : (pendingRange ? addHighlight(pendingRange, lastColor) : null);
      hideToolbar(); if (h) openNote(h.id);
    } else if (btn.id === "tb-del") {
      state.highlights = state.highlights.filter((x) => x.id !== editingId); save(); repaint(); hideToolbar(); toast("형광펜을 지웠어요");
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
    if (h) { h.note = $("textarea", sh).value.trim(); h.edited = Date.now(); save(); if (book.chapters[cur] && book.chapters[cur].id === h.ch) repaint(); toast(h.note ? "메모를 저장했어요" : "메모를 비웠어요"); }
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
  function chapterBookmark() { return cur >= 0 ? state.bookmarks.find((b) => b.ch === book.chapters[cur].id) : null; }
  function updateBookmarkBtn() { const b = $("#btn-bookmark"); b.classList.toggle("on", !!chapterBookmark()); b.style.visibility = cur < 0 ? "hidden" : "visible"; }
  function toggleBookmark() {
    if (cur < 0) return;
    const ex = chapterBookmark();
    if (ex) { state.bookmarks = state.bookmarks.filter((b) => b !== ex); toast("책갈피를 뺐어요"); }
    else {
      const i = currentBlockIndex(); const el = blocks()[i];
      state.bookmarks.push({ id: uid(), ch: book.chapters[cur].id, block: i, snippet: el ? el.textContent.trim().replace(/\s+/g, " ").slice(0, 60) : "", created: Date.now() });
      toast("🔖 책갈피를 끼웠어요");
    }
    save(); updateBookmarkBtn();
  }

  /* ---------- 서랍(목차·책갈피·형광펜) ---------- */
  let tab = "toc", hlFilter = "all";
  const chIndex = (id) => book.chapters.findIndex((c) => c.id === id);
  function renderDrawer() {
    $$(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    const body = $("#tab-body");
    $("#export-bar").hidden = tab === "toc";
    if (tab === "toc") {
      body.innerHTML = `<nav class="toc"><a href="#" data-go="-1" class="${cur === -1 ? "cur" : ""}"><small>COVER</small>표지</a>` +
        book.chapters.map((c, i) => {
          const nh = state.highlights.filter((h) => h.ch === c.id).length, bm = state.bookmarks.some((b) => b.ch === c.id);
          return `<a href="#" data-go="${i}" class="${i === cur ? "cur" : ""}"><span class="mk">${bm ? "🔖" : ""}${nh ? " ✎" + nh : ""}</span><small>${esc(c.label)}</small>${esc(c.title)}</a>`;
        }).join("") + `</nav>`;
    } else if (tab === "bm") {
      const list = state.bookmarks.slice().sort((a, b) => chIndex(a.ch) - chIndex(b.ch) || a.block - b.block);
      body.innerHTML = list.length ? list.map((b) => { const c = book.chapters[chIndex(b.ch)]; return c ? `<div class="item" data-bm="${b.id}"><button class="del" data-delbm="${b.id}" aria-label="삭제">✕</button><div class="meta">🔖 ${esc(c.label)} · ${fmtDate(b.created)}</div><div><b>${esc(c.title)}</b></div><div class="meta" style="margin-top:4px">${esc(b.snippet)}…</div></div>` : ""; }).join("")
        : `<p class="empty">아직 책갈피가 없어요.<br>읽던 곳에서 위쪽 🔖 버튼을 누르면<br>그 위치가 저장됩니다.</p>`;
    } else {
      let list = state.highlights.slice().sort((a, b) => chIndex(a.ch) - chIndex(b.ch) || a.start - b.start);
      if (hlFilter === "note") list = list.filter((h) => h.note); else if (hlFilter !== "all") list = list.filter((h) => h.color === hlFilter);
      const f = `<div class="filter">${[["all", "전체"], ["note", "메모만"], ...COLORS.map((c) => [c, COLOR_NAME[c]])].map(([v, l]) => `<button data-f="${v}" class="${hlFilter === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
      body.innerHTML = f + (list.length ? list.map((h) => { const c = book.chapters[chIndex(h.ch)]; return c ? `<div class="item" data-hl="${h.id}"><button class="del" data-delhl="${h.id}" aria-label="삭제">✕</button><div class="meta">${esc(c.label)} · ${fmtDate(h.created)}</div><div class="quote ${h.color}">${esc(h.text)}</div>${h.note ? `<div class="memo">✎ ${esc(h.note)}</div>` : ""}</div>` : ""; }).join("")
        : `<p class="empty">아직 형광펜·메모가 없어요.<br>본문 글자를 길게 눌러(또는 드래그해) 선택하면<br>색을 칠하고 메모를 남길 수 있어요.</p>`);
    }
  }
  function onDrawerClick(e) {
    const t = e.target;
    if (t.closest(".tabs button")) { tab = t.closest("button").dataset.tab; renderDrawer(); return; }
    if (t.dataset.f) { hlFilter = t.dataset.f; renderDrawer(); return; }
    if (t.dataset.delbm) { state.bookmarks = state.bookmarks.filter((b) => b.id !== t.dataset.delbm); save(); renderDrawer(); updateBookmarkBtn(); return; }
    if (t.dataset.delhl) { if (confirm("이 형광펜과 메모를 삭제할까요?")) { state.highlights = state.highlights.filter((h) => h.id !== t.dataset.delhl); save(); if (cur >= 0) repaint(); renderDrawer(); } return; }
    const go = t.closest("[data-go]"); if (go) { e.preventDefault(); closeLayers(); render(+go.dataset.go); return; }
    const bm = t.closest("[data-bm]"); if (bm) { const b = state.bookmarks.find((x) => x.id === bm.dataset.bm); closeLayers(); render(chIndex(b.ch), { block: b.block }); return; }
    const hl = t.closest("[data-hl]"); if (hl) { const h = findH(hl.dataset.hl); closeLayers(); render(chIndex(h.ch)); requestAnimationFrame(() => { const m = $(`mark[data-id="${h.id}"]`); if (m) { window.scrollTo(0, m.getBoundingClientRect().top + scrollY - innerHeight / 3); $$(`mark[data-id="${h.id}"]`).forEach((x) => x.classList.add("flash")); } }); }
  }

  /* ---------- 내보내기 / 백업 ---------- */
  function exportText() {
    const lines = [`[${book.title}] ${book.owner ? book.owner + " 님의 " : ""}독서 기록`, ""];
    book.chapters.forEach((c) => {
      const hs = state.highlights.filter((h) => h.ch === c.id).sort((a, b) => a.start - b.start);
      const bm = state.bookmarks.some((b) => b.ch === c.id);
      if (!hs.length && !bm) return;
      lines.push(`■ ${c.label} — ${c.title}${bm ? " 🔖" : ""}`);
      hs.forEach((h) => { lines.push(`  “${h.text}”`); if (h.note) lines.push(`    ✎ ${h.note}`); });
      lines.push("");
    });
    return lines.join("\n");
  }
  function copyText(t) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("복사했어요"), () => {
      const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast("복사했어요"); } catch (e) {} ta.remove();
    });
  }
  function shareNotes() {
    const t = exportText();
    if (navigator.share) navigator.share({ title: book.title + " 독서 기록", text: t }).catch(() => {});
    else copyText(t);
  }
  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function backup() { download(`fatemap-${book.id}-기록.json`, JSON.stringify({ book: book.id, at: Date.now(), bookmarks: state.bookmarks, highlights: state.highlights }, null, 1), "application/json"); toast("백업 파일을 저장했어요"); }
  function restore(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const d = JSON.parse(fr.result); if (d.book !== book.id) throw new Error("다른 책의 백업입니다");
        const ids = new Set(state.highlights.map((h) => h.id)); d.highlights.forEach((h) => ids.has(h.id) || state.highlights.push(h));
        const bids = new Set(state.bookmarks.map((b) => b.ch)); d.bookmarks.forEach((b) => bids.has(b.ch) || state.bookmarks.push(b));
        save(); if (cur >= 0) repaint(); renderDrawer(); updateBookmarkBtn(); toast("기록을 불러왔어요");
      } catch (e) { alert("불러오기 실패: " + e.message); }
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
  function koVoice() {
    const vs = synth.getVoices().filter((v) => /^ko/i.test(v.lang));
    return vs.find((v) => v.localService && /yuna|sora|google|female|여/i.test(v.name)) || vs.find((v) => v.localService) || vs[0] || null;
  }
  function sBlocks() { const all = blocks(); return all.filter((el) => !all.some((o) => o !== el && o.contains(el))); }   // 겹친 블록은 바깥 것만
  function sIndexOf(el) { const l = sBlocks(); const i = l.findIndex((b) => b === el || b.contains(el)); return i < 0 ? 0 : i; }
  function splitText(t) {
    const out = [];
    t.split(/\n+/).map((x) => x.replace(/[✓✔✎★☆●○◆◇■□▶►▷→←↑↓※•♥♡🔖]/gu, " ").replace(/\s+/g, " ").trim()).filter(Boolean).join("\n").split(/\n|(?<=[.!?。…”"’)])\s+/).forEach((s) => { while (s.length > 160) { let k = s.lastIndexOf(" ", 160); if (k < 60) k = 160; out.push(s.slice(0, k)); s = s.slice(k).trim(); } if (s) out.push(s); });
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
        stopSpeech(); toast("끝까지 읽었어요"); return;
      }
      const el = list[sp.block];
      sp.parts = el ? splitText(el.innerText || el.textContent) : []; sp.part = 0;
      if (sp.parts.length) markSpeaking();
      else { sp.parts = [""]; sp.part = 1; }
    }
    const u = new SpeechSynthesisUtterance(sp.parts[sp.part]);
    const v = koVoice(); if (v) u.voice = v;
    u.lang = "ko-KR"; u.rate = state.settings.rate || 1;
    u.onend = () => { if (my !== sp.token) return; sp.part++; speakNext(); };
    u.onerror = (e) => { if (my !== sp.token || e.error === "interrupted" || e.error === "canceled") return; stopSpeech(); toast("읽기를 멈췄어요"); };
    synth.speak(u);
  }
  function startSpeech(i) {
    if (!canSpeak()) { toast("이 기기에서는 소리로 듣기를 쓸 수 없어요"); return; }
    if (cur < 0) { const p = state.pos; render(p.ch >= 0 ? p.ch : 0, p.ch >= 0 ? { y: p.y, keepSpeech: true } : { keepSpeech: true }); return setTimeout(() => startSpeech(curSIndex()), 350); }
    synth.cancel(); sp.token++;
    if (synth.getVoices().length && !koVoice()) toast("한국어 음성이 없어 기본 음성으로 읽어요");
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
    $("#pl-play").innerHTML = sp.on ? "❚❚<small>멈춤</small>" : "▶<small>계속</small>";
    $("#pl-rate").innerHTML = `${state.settings.rate || 1}배<small>속도</small>`;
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
    toast(on ? "큰 글씨 모드를 켰어요" : "보통 글씨로 돌아왔어요");
  }

  /* ---------- 초기화 ---------- */
  function init(b, options) {
    book = b; opt = options || {}; KEY = opt.storageKey || "fatemap-ebook:" + book.id; state = load();
    takeSnap();
    if (state.settings.theme === "sepia") state.settings.theme = "hanji";
    document.title = `${book.title}${book.owner ? " · " + book.owner + " 님" : ""} | 훼이맵 전자책`;
    applySettings();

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
      if (op) { const w = op.dataset.open; if (w === "set") openLayer($("#settings")); else if (w === "big") setBig(!state.settings.big); else if (w === "listen") startSpeech(0); else { tab = "toc"; renderDrawer(); openLayer($("#drawer")); } return; }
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
