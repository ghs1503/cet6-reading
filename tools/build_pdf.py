#!/usr/bin/env python3
"""Build CET-6 reading print PDF (A4) from content/<date>.json via WeasyPrint.

Layout follows the user's 2026-12-14 final spec: title+date then articles
flowing continuously; vocab table 30%/48%/22%, 8.5pt, line-height 1.0,
cell padding 0.4mm x 1.2mm, word bold 10.5pt Liberation Serif (IPA falls
back to DejaVu Serif), level tag 7.5pt (六级词汇 grey / 超纲词 dark red),
core words before beyond-syllabus words; 中文译文 heading after the table,
translation 9.3pt/15pt, paragraph space 2mm. Hand-lettered Xiaoqi image
watermark, faint, rotated, tiled; footer "Made by Xiaoqi".
"""
import argparse
import glob
import html
import json
import os
import sys
import tempfile

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def esc(s):
    return html.escape(str(s), quote=False)


def find_font(env_var, candidates):
    override = os.environ.get(env_var)
    if override and os.path.isfile(override):
        return override
    for pat in candidates:
        for path in sorted(glob.glob(os.path.expanduser(pat))):
            if os.path.isfile(path):
                return path
    return None


def font_faces():
    regular = find_font("CET6_FONT_REGULAR", [
        "~/workspace/bili-words/fonts/NotoSansSC-Regular-tt.ttf",
        "~/workspace/bili-words/fonts/NotoSansSC-Regular.ttf",
        "~/.cache/cet6-fonts/NotoSansSC-Regular.ttf",
    ])
    bold = find_font("CET6_FONT_BOLD", [
        "~/workspace/bili-words/fonts/NotoSansSC-Bold-tt.ttf",
        "~/workspace/bili-words/fonts/NotoSansSC-Bold.ttf",
        "~/.cache/cet6-fonts/NotoSansSC-Bold.ttf",
    ])
    faces = ""
    if regular:
        faces += ("@font-face{font-family:'Noto Sans SC';src:url('file://%s');"
                  "font-weight:400;}" % regular)
    if bold:
        faces += ("@font-face{font-family:'Noto Sans SC';src:url('file://%s');"
                  "font-weight:700;}" % bold)
    return faces


def faint_watermark():
    src = os.path.join(REPO_ROOT, "assets", "xiaoqi-watermark.png")
    if not os.path.isfile(src):
        return None
    try:
        from PIL import Image
        im = Image.open(src).convert("RGBA")
        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)
        im.putalpha(im.getchannel("A").point(lambda v: int(v * 0.12)))
        fd, tmp = tempfile.mkstemp(suffix=".png")
        os.close(fd)
        im.save(tmp)
        return tmp
    except Exception:
        return src


def build(date, content_path, out_path):
    try:
        from weasyprint import HTML
    except ImportError:
        # GitHub Actions image lacks weasyprint (workflow installs reportlab
        # only); bootstrap it once, then re-exec this script.
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install",
                               "--quiet", "weasyprint", "pillow"])
        os.execv(sys.executable, [sys.executable, os.path.abspath(__file__)]
                 + sys.argv[1:])

    with open(content_path, encoding="utf-8") as f:
        data = json.load(f)
    arts = data["articles"]
    total_vocab = sum(len(a.get("vocab", [])) for a in arts)
    print("date:", date, "articles:", len(arts), "total vocab:", total_vocab,
          "word counts:", [a.get("wc") for a in arts])

    wm = faint_watermark()
    wm_html = ""
    if wm:
        for top in ("18%", "45%", "72%"):
            wm_html += ('<img class="wm" style="top:%s" src="file://%s">'
                        % (top, wm))

    body = ['<h1>六级阅读精练 · %s</h1>' % esc(date)]
    for i, a in enumerate(arts):
        is_long = (a.get("wc") or 0) >= 900
        topic_line = "第 %d 篇 · %s" % (i + 1, a.get("topic", ""))
        if is_long:
            topic_line += "（长文 · 快速阅读）"
        meta_parts = [a.get("source", ""), a.get("sdate", ""),
                      "约 %s 词" % a.get("wc", "")]
        meta = " · ".join(esc(p) for p in meta_parts if p)
        if is_long:
            meta += " · 长文快速阅读"
        body.append('<section class="article">')
        body.append('<h2><span class="topic">%s</span> %s</h2>'
                    % (esc(topic_line), esc(a.get("title", ""))))
        body.append('<p class="meta">%s</p>' % meta)
        for p in a.get("en", []):
            body.append('<p class="en">%s</p>' % esc(p))
        vocab = a.get("vocab", [])
        core = [r for r in vocab if r.get("tag") != "超纲词"]
        extra = [r for r in vocab if r.get("tag") == "超纲词"]
        heading = ("核心词汇（%d 词）" % len(vocab)) if len(vocab) >= 15 \
            else ("生词注释（%d 词）" % len(vocab))
        body.append('<h3>%s</h3>' % heading)
        rows = []
        for r in core + extra:
            is_extra = r.get("tag") == "超纲词"
            tag = "超纲词" if is_extra else "六级词汇"
            tag_cls = "tag extra" if is_extra else "tag"
            ipa = (r.get("ipa") or "").strip().strip("/")
            ipa_html = (' <span class="ipa">/%s/</span>' % esc(ipa)) if ipa else ""
            rows.append(
                '<tr><td class="w"><span class="word">%s</span>%s '
                '<span class="%s">%s</span></td>'
                '<td>%s</td><td class="syn">%s</td></tr>'
                % (esc(r.get("word", "")), ipa_html, tag_cls, tag,
                   esc(r.get("main", "")), esc(r.get("syn", ""))))
        body.append(
            '<table><thead><tr><th>单词（原形）· 音标</th><th>释义</th>'
            '<th>同义替换</th></tr></thead><tbody>%s</tbody></table>'
            % "".join(rows))
        trans = a.get("trans") or []
        if trans:
            body.append('<h3 class="trans-title">中文译文</h3>')
            for p in trans:
                body.append('<p class="zh">%s</p>' % esc(p))
        body.append('</section>')

    css = font_faces() + """
    @page { size: A4; margin: 14mm 15mm 14mm 15mm;
      @bottom-center { content: "六级阅读精练 · DATE · 打印版 — 第 " counter(page)
        " 页 · Made by Xiaoqi"; font-family: 'Noto Sans SC','Noto Sans CJK SC',sans-serif;
        font-size: 8pt; color: #555; } }
    body { font-family: 'Noto Sans SC','Noto Sans CJK SC',sans-serif; color:#1a1a1a; margin:0; }
    .wm { position: fixed; left: 50%; width: 125mm; margin-left: -62.5mm;
          transform: rotate(-30deg); z-index: -1; }
    h1 { font-size: 24pt; text-align: center; margin: 0 0 4mm 0; }
    .article { margin-top: 6mm; }
    .article:first-of-type { margin-top: 0; }
    h2 { font-size: 15.5pt; line-height: 1.3; margin: 0 0 2mm 0; }
    h2 .topic { font-size: 10pt; color: #555; }
    .meta { font-size: 9.5pt; color: #555; margin: 0 0 3mm 0; }
    .en { font-size: 10.5pt; line-height: 17pt; text-align: justify; margin: 0 0 3mm 0; }
    h3 { font-size: 11.5pt; margin: 4mm 0 2mm 0; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed;
            font-size: 8.5pt; line-height: 1.0; }
    th, td { border: 0.4pt solid #bbb; padding: 0.4mm 1.2mm; vertical-align: top;
             line-height: 1.0; word-wrap: break-word; }
    th { background: #e8e8e8; text-align: left; font-weight: 700; }
    th:nth-child(1), td:nth-child(1) { width: 30%; }
    th:nth-child(2), td:nth-child(2) { width: 48%; }
    th:nth-child(3), td:nth-child(3) { width: 22%; }
    tbody tr:nth-child(even) { background: #f4f4f4; }
    .word { font-family: 'Liberation Serif','DejaVu Serif',serif;
            font-weight: 700; font-size: 10.5pt; }
    .ipa { font-family: 'Liberation Serif','DejaVu Serif',serif; color: #444; }
    .syn { font-family: 'Liberation Serif','DejaVu Serif',serif; }
    .tag { font-size: 7.5pt; color: #777; white-space: nowrap; }
    .tag.extra { color: #8b0000; }
    .trans-title { font-size: 13.5pt; margin: 5mm 0 3mm 0; }
    .zh { font-size: 9.3pt; line-height: 15pt; text-align: left; margin: 0 0 2mm 0; }
    """.replace("DATE", date)

    doc = ("<!DOCTYPE html><html><head><meta charset='utf-8'>"
           "<title>六级阅读精练 %s 打印版</title><style>%s</style></head>"
           "<body>%s%s</body></html>" % (esc(date), css, wm_html, "".join(body)))
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    HTML(string=doc, base_url=REPO_ROOT).write_pdf(out_path)
    print("wrote", out_path, os.path.getsize(out_path), "bytes")
    return out_path


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("date", help="edition date, e.g. 2026-12-15")
    ap.add_argument("--content", help="content JSON path "
                    "(default: content/<date>.json in repo root)")
    ap.add_argument("--out", help="output PDF path "
                    "(default: pdfs/<date>.pdf in repo root)")
    args = ap.parse_args()
    content = args.content or os.path.join(REPO_ROOT, "content",
                                           args.date + ".json")
    out = args.out or os.path.join(REPO_ROOT, "pdfs", args.date + ".pdf")
    if not os.path.isfile(content):
        sys.exit("content file not found: " + content)
    build(args.date, content, out)


if __name__ == "__main__":
    main()
