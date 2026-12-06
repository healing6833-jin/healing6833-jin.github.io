#!/usr/bin/env python3
"""고객용 전자책을 '파일 하나(HTML)'로 묶습니다.

사용법:
  python3 build.py private/kim-2027.js            -> private/kim-2027.html
  python3 build.py private/kim-2027.js 결과.html

만든 HTML 파일 하나만 고객에게 보내면(카카오톡·이메일 첨부) 인터넷이 없어도
휴대폰·PC 브라우저에서 열리고, 형광펜·메모·책갈피가 그 기기에 저장됩니다.
"""
import base64
import pathlib
import re
import sys

here = pathlib.Path(__file__).resolve().parent


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = pathlib.Path(sys.argv[1])
    out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else src.with_suffix(".html")
    html = (here / "index.html").read_text(encoding="utf-8")
    css = (here / "reader.css").read_text(encoding="utf-8")
    js = (here / "i18n.js").read_text(encoding="utf-8") + "\n" + (here / "reader.js").read_text(encoding="utf-8")
    data = src.read_text(encoding="utf-8")
    # 직인·로고 이미지를 CSS 안에 넣어 파일 하나로도 보이게 합니다.
    css = re.sub(r"url\((img/[\w.-]+\.png)\)",
                 lambda m: "url(data:image/png;base64," + base64.b64encode((here / m.group(1)).read_bytes()).decode() + ")", css)

    html = html.replace('<link rel="stylesheet" href="reader.css">', "")
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">', "")
    html = html.replace('<link rel="icon" href="../img/logo-sm.png">', "")
    html = html.replace('<link rel="apple-touch-icon" href="../img/logo-sm.png">', "")
    html = html.replace("<!--INLINE_CSS-->", "<style>\n" + css + "\n</style>")
    html = html.replace('<script src="i18n.js"></script>', "").replace('<script src="reader.js"></script>', "")
    a, b = html.index("<!--MEMBER_JS-->"), html.index("<!--/MEMBER_JS-->") + len("<!--/MEMBER_JS-->")
    html = html[:a] + "<script>FateReader.init(window.FATEMAP_BOOK);</script>" + html[b:]
    safe = lambda s: s.replace("</script", "<\\/script")
    html = html.replace("<!--INLINE_JS-->", "<script>\n" + safe(js) + "\n</script>\n<script>\n" + safe(data) + "\n</script>")
    out.write_text(html, encoding="utf-8")
    print(f"완성: {out}  ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
