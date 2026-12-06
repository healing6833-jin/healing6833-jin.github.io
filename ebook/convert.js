/* 훼이맵 리포트 원고(content_*.json, PDF 빌더용) → 전자책(book) 변환기.
   브라우저(admin.html)와 node(convert.js 명령) 양쪽에서 씁니다.

   사용법(node):  node convert.js content_조영진.json private/cho-2027.js
*/
(function (root) {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LV = { best: ["best", "최고"], good: ["up", "상승"], up: ["up", "상승"], mid: ["mid", "보통"], warn: ["warn", "주의"] };
  const COUNSELOR = "훼이맵 FateMap 대표 상담사 조영진";
  const OIL20 = `<h3>에센셜 오일 20 활용법</h3>
<p>‘데일리 에너지 솔루션 아로마테라피 20’의 싱글 오일은 아래 여섯 가지 방법으로 일상에 들입니다.</p>
<div class="table-wrap"><table>
<thead><tr><th>방법</th><th>용량</th><th>사용법</th></tr></thead>
<tbody>
<tr><th>흡입</th><td>1~2방울</td><td>손수건이나 티슈에 떨어뜨려 세 번 깊게 호흡. 중요한 미팅·결정 직전 기분 전환용.</td></tr>
<tr><th>디퓨저</th><td>물 100ml당 3~5방울</td><td>30분~1시간 발향. 공간의 분위기를 바꾸고 가족과 함께 쓰기 좋음.</td></tr>
<tr><th>향기 스프레이</th><td>물 50ml에 5~8방울</td><td>흔들어 공간·커튼·베개 커버에 가볍게 뿌리기. 하루의 장면 전환.</td></tr>
<tr><th>롤온·바디</th><td>캐리어오일 10ml에 2~4방울 (1~2% 희석)</td><td>반드시 희석해 손목·목 뒤·어깨에. 처음에는 팔 안쪽에 조금 발라 하루 동안 이상이 없는지 확인. 하루 2~3회.</td></tr>
<tr><th>목욕·족욕</th><td>소금·우유 1스푼에 3~5방울</td><td>오일을 먼저 소금·우유에 섞은 뒤 물에 풀기(물에 바로 떨어뜨리지 않기). 하루를 닫는 회복 의식.</td></tr>
<tr><th>향기카드 명상</th><td>카드 오일 1방울</td><td>향기카드 20에서 뽑은 카드의 오일을 맡으며 카드 메시지를 소리 내어 읽기.</td></tr>
</tbody></table></div>
<p class="note">※ 에센셜 오일은 원액을 피부에 바로 바르거나 먹지 마십시오. 피부에 쓸 때는 캐리어오일에 1~2%로 희석하고, 처음에는 팔 안쪽에 조금 발라 확인하십시오. 베르가못·레몬 등 일부 시트러스 오일을 바른 부위는 12시간 동안 강한 햇볕을 피하십시오. 어린이·반려동물이 있는 공간은 환기를 함께 하고, 임신 중이거나 진료 중이거나 피부가 예민한 경우 사용 전 상담해 주십시오. 향은 마음의 분위기를 바꾸는 생활 습관이며 의료를 대신하지 않습니다.</p>`;

  // PDF용 HTML을 휴대폰 화면에 맞게 다듬습니다: 인쇄 단위(pt·mm) 스타일 제거, 표는 가로 스크롤, 필기 줄은 점선.
  function tidy(html) {
    let h = String(html || "");
    h = h.replace(/<div style="[^"]*height:\s*\d+mm[^"]*"><\/div>/g, '<div class="write-line"></div>');
    h = h.replace(/\sstyle="[^"]*"/g, (m) => (/(pt|mm)\b/.test(m) ? "" : m));
    h = h.replace(/<table\b[^>]*>[\s\S]*?<\/table>/g, (t) => `<div class="table-wrap">${t}</div>`);
    h = h.replace(/<div class="quote">([\s\S]*?)<\/div>/g, "<blockquote>$1</blockquote>");
    h = h.replace(/<div class="two">/g, '<div class="twocol">');
    return h;
  }

  function highlightsHtml(h) {
    const cards = (h.cards || []).map((c, i) => `<div class="point"><div class="point-head"><span class="num">${i + 1}</span><span class="tag">${esc(c[0])}</span><span class="ok">✓ 사주·점성 일치</span></div>
<h3>${esc(c[1])}</h3><p>${c[2] || ""}</p>${c[3] ? `<p class="basis"><b>근거</b> ${esc(c[3])}</p>` : ""}</div>`).join("\n");
    const box = (cls, head, xs) => xs && xs.length ? `<div class="box ${cls}"><h4>${head}</h4>${xs.map((x) => `<p><b>${esc(x[0])}</b> ${esc(x[1])}</p>`).join("")}</div>` : "";
    return `<p>${h.lead || ""}</p>
${h.one_line ? `<div class="oneline"><small>ONE LINE</small><p>${esc(h.one_line)}</p></div>` : ""}
${cards}
<div class="twocol">${box("good", "★ 기회를 잡을 달", h.best)}${box("warn", "△ 속도를 늦출 달", h.warn)}</div>
${h.action ? `<div class="now"><b>지금 할 한 가지</b> ${esc(h.action)}</div>` : ""}`;
  }

  function fromContent(d) {
    if (!d || !Array.isArray(d.sections)) throw new Error("리포트 원고(sections)가 없는 파일이에요");
    const name = d.name || "", cover = d.cover || {}, hl = d.highlights || {}, ar = d.aroma || {}, rt = d.routine || {}, ft = d.fortune || {};
    const year = (String(d.year_label || cover.title || "").match(/20\d\d/) || [""])[0];
    const chapters = [];
    const add = (id, label, title, html) => chapters.push({ id, label: label || "", title: title || label || "", html: tidy(html) });
    let n = 0;
    for (const s of d.sections) {
      n++;
      switch (s.type) {
        case "highlights": add("highlights", "PROLOGUE · 먼저 보는 핵심", hl.title || `${name} 님, 먼저 보는 핵심`, highlightsHtml(hl)); break;
        case "letter": add("letter", "LETTER", `${name} 님께 드리는 편지`, `${d.letter_html || ""}<p class="sign">${COUNSELOR} 드림</p>`); break;
        case "chapter": add(`c${n}`, s.chap, s.title, s.html); break;
        case "houses": add(`c${n}`, s.chap, s.title, (s.items || []).map((x) => `<div class="area"><h4>${esc(x[0])} <small>${esc(x[1])}</small></h4><p>${x[2] || ""}</p></div>`).join("\n")); break;
        case "months": add(`c${n}`, s.chap, s.title, `${s.note ? `<p class="note">${s.note}</p>` : ""}<div class="months">${(s.items || []).map((x) => {
          const lv = LV[x[5]] || LV.mid;
          return `<div class="month${lv[0] === "best" ? " best" : ""}"><h4>${esc(x[0])} <span>${esc(x[1])}</span><em class="lv ${lv[0]}">${lv[1]}</em></h4><p class="astro">${esc([x[2], x[3]].filter(Boolean).join(" · "))}</p><p>${x[4] || ""}</p></div>`;
        }).join("\n")}</div>`); break;
        case "qa": add(`c${n}`, s.chap, s.title, (s.items || []).map((x) => `<div class="qa"><h4>${esc(x[0])}</h4><p>${x[1] || ""}</p></div>`).join("\n")); break;
        case "oils": add("aroma", "AROMA PRESCRIPTION", s.title, `${ar.intro ? `<p>${ar.intro}</p>` : ""}${(ar.oils || []).map((o) => `<div class="oil"><h4>${esc(o[0])} <small>${esc([o[1], o[2], o[4]].filter(Boolean).join(" · "))}</small></h4><p>${o[3] || ""}</p></div>`).join("\n")}${s.html || ""}`); break;
        case "cards": add("cards", "AROMA CARDS", s.title, `${ar.cards_intro ? `<p>${ar.cards_intro}</p>` : ""}<div class="cards">${(ar.cards || []).map((c) => `<div class="hcard"><h5>${esc(c[0])} <small>${esc(c[1])}</small></h5><p>${c[2] || ""}</p></div>`).join("\n")}</div>${OIL20}`); break;
        case "routine": add("routine", "AROMA ROUTINE", rt.title || "데일리 아로마 루틴", `${rt.intro ? `<p>${rt.intro}</p>` : ""}
${rt.daily ? `<h3>하루의 리듬</h3><ul class="timeline">${rt.daily.map((x) => `<li><b>${esc(x[0])}</b> — ${x[1] || ""}</li>`).join("")}</ul>` : ""}
${rt.calendar ? `<h3>시기별 아로마 캘린더</h3><div class="table-wrap"><table><thead><tr><th>시기</th><th>주력 오일</th><th>목적</th></tr></thead><tbody>${rt.calendar.map((x) => `<tr><th>${esc(x[0])}</th><td>${esc(x[1])}</td><td>${esc(x[2])}</td></tr>`).join("")}</tbody></table></div>` : ""}
${rt.blends ? `<h3>맞춤 블렌딩 레시피</h3><div class="twocol">${rt.blends.map((x) => `<div class="box"><h4>${esc(x[0])}</h4><p>${x[1] || ""}</p></div>`).join("")}</div>` : ""}
<p class="note">※ 향은 마음의 분위기를 바꾸는 생활 습관이며 의료를 대신하지 않습니다.</p>`); break;
        case "fortune_points": add("key", "FORTUNE KEY", s.title, `${ft.points_html || ""}${ft.cautions && ft.cautions.length ? `<div class="box warn"><h4>조심할 것들</h4>${ft.cautions.map((c) => `<p>${c}</p>`).join("")}</div>` : ""}`); break;
        case "fortune_close": add("affirm", "AFFIRMATION", s.title, `${s.html || ""}${ft.affirmations ? `<ul class="affirm">${ft.affirmations.map((a) => `<li>${a}</li>`).join("")}</ul>` : ""}${ft.closing ? `<div class="ending"><p>${ft.closing}</p><p class="sign">${COUNSELOR}</p></div>` : ""}`); break;
        default: if (s.html) add(`c${n}`, s.chap || s.title, s.title, s.html);
      }
    }
    const tones = [["▲", "up"], ["●", "good"], ["◆", "mid"], ["★", "up"]];
    const dashboard = {
      ticker: [hl.one_line, hl.action && "지금 할 일 — " + hl.action, ...(hl.best || []).map((b) => `★ ${b[0]} — ${b[1]}`), ...(hl.warn || []).map((w) => `△ ${w[0]} — ${w[1]}`)].filter(Boolean),
      issues: (hl.cards || []).slice(0, 4).map((c, i) => ({ icon: tones[i][0], tone: tones[i][1], label: c[0], value: c[1], ch: "highlights" })),
      lucky: [...(hl.best || []).map((b) => ["★ 기회", b[0]]), ...(hl.warn || []).map((w) => ["△ 주의", w[0]])],
      luckyCh: "highlights",
    };
    return {
      id: String(d.file_tag || name || "report").replace(/\s+/g, "-"),
      title: cover.title || `${year} 운명 지도`,
      year,
      diaryTitle: cover.title || "",
      tagline: hl.one_line || "",
      subtitle: cover.sub || "",
      owner: name,
      ownerLine: name ? `${name} 님${d.gender ? ` (${d.gender})` : ""}` : "",
      birthLine: d.birth_label || "",
      topic: cover.request ? "요청 주제 · " + cover.request : "",
      counselor: COUNSELOR,
      contact: "훼이맵 FateMap │ 010.5270.6833 │ kakao ID healing6833",
      dashboard,
      chapters,
    };
  }

  const api = { fromContent, isContent: (o) => !!o && Array.isArray(o.sections) && !Array.isArray(o.chapters) };
  root.FateConvert = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
    const fs = require("fs");
    const [src, out] = process.argv.slice(2);
    if (!src || !out) { console.log("사용법: node convert.js content_고객.json private/고객-연도.js"); process.exit(1); }
    const book = fromContent(JSON.parse(fs.readFileSync(src, "utf8")));
    fs.writeFileSync(out, `/* ${book.owner} 님 · ${book.title} — convert.js로 원고(JSON)에서 만든 전자책 */\nwindow.FATEMAP_BOOK = ${JSON.stringify(book, null, 1)};\n`);
    console.log(`완성: ${out} · ${book.chapters.length}개 장`);
  }
})(typeof window !== "undefined" ? window : globalThis);
