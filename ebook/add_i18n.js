#!/usr/bin/env node
/* 리포트 책 데이터에 번역본(언어팩)과 전광판 데이터를 합칩니다.
   사용법:
     node add_i18n.js books/sample.js i18n/2027-vitality
     node add_i18n.js private/kim-2027.js i18n/2027-vitality --names '{"en":"Kim Jong-yeol","ja":"キム・ジョンヨル"}'
   - 번역 파일의 {N} 은 언어별 이름(ownerNames)으로 바뀝니다. 이름이 없으면 한글 이름을 그대로 씁니다.
   - ko.js 의 dashboard 는 한국어 전광판(book.dashboard)이 됩니다.
   - 결과는 같은 책 파일에 덮어씁니다(관리자 페이지에서 그대로 업로드 가능). */
const fs = require("fs"), path = require("path"), vm = require("vm");
const [bookFile, dir, ...rest] = process.argv.slice(2);
if (!bookFile || !dir) { console.error("사용법: node add_i18n.js <책.js> <번역폴더> [--names JSON]"); process.exit(1); }
const ni = rest.indexOf("--names");
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(bookFile, "utf8"), ctx);
const book = ctx.window.FATEMAP_BOOK;
if (!book || !Array.isArray(book.chapters)) { console.error("책 데이터를 읽지 못했어요"); process.exit(1); }
if (ni >= 0) book.ownerNames = Object.assign({}, book.ownerNames || {}, JSON.parse(rest[ni + 1]));
const names = book.ownerNames || {};
const fill = (v, n) => typeof v === "string" ? v.split("{N}").join(n) : Array.isArray(v) ? v.map((x) => fill(x, n)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, n)])) : v;
const tctx = { window: {} }; vm.createContext(tctx);
fs.readdirSync(dir).filter((f) => f.endsWith(".js")).sort().forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), tctx));
const TR = tctx.window.FATEMAP_TR || {};
book.i18n = {};
for (const [lang, tr] of Object.entries(TR)) {
  if (lang === "ko") { if (tr.dashboard) book.dashboard = fill(tr.dashboard, book.owner || ""); continue; }
  const n = names[lang] || book.owner || "";
  const out = fill(tr, n);
  out.owner = n;
  const ids = book.chapters.map((c) => c.id), tids = (out.chapters || []).map((c) => c.id);
  const miss = ids.filter((id) => !tids.includes(id));
  if (miss.length) console.warn(`  ! ${lang}: 번역 안 된 장 ${miss.join(", ")}`);
  book.i18n[lang] = out;
}
const head = (fs.readFileSync(bookFile, "utf8").match(/^\/\*[\s\S]*?\*\//) || ["/* 훼이맵 프리미엄 리포트 — 전자책 데이터 */"])[0];
const json = JSON.stringify(book, null, 1).replace(/<\/script/gi, "<\\/script");
fs.writeFileSync(bookFile, `${head}\nwindow.FATEMAP_BOOK = ${json};\n`);
console.log(`완성: ${bookFile} · 언어 ${["ko", ...Object.keys(book.i18n)].join(", ")} · ${Math.round(fs.statSync(bookFile).size / 1024)} KB`);
