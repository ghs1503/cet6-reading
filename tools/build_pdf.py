#!/usr/bin/env python3
"""Build the CET-6 reading print PDF (A4, black & white) from content JSON.

Usage:
    python3 tools/build_pdf.py 2026-12-13
    python3 tools/build_pdf.py 2026-12-13 --content content/2026-12-13.json \
        --out pdfs/2026-12-13.pdf

Reads content/<date>.json (articles with topic/title/source/sdate/wc/en/
trans/vocab) and writes pdfs/<date>.pdf with the established print layout:
title + date on page 1 followed directly by the articles, grey source line,
vocab table (word+IPA+tag / meaning / synonyms), translation directly after
the vocab table, articles flowing continuously without forced page breaks.
Every page carries the Xiaoqi watermark: faint diagonal "小柒 · Xiaoqi"
(30 degrees, near-white grey so it barely shows in B&W print) tiled three
times down the page, plus "Made by Xiaoqi" in the footer.

Fonts: Noto Sans SC for Chinese/English body, DejaVu Sans for IPA.
Paths are auto-detected for local runs (~/workspace/bili-words/fonts) and
GitHub Actions (workflow downloads the NotoSansSC variable TTF from
google/fonts, instantiates static Regular/Bold with fontTools into
~/.cache/cet6-fonts, and installs fonts-dejavu-core via apt; note the apt
fonts-noto-cjk .ttc uses CFF outlines that reportlab cannot embed).
Override with env vars CET6_FONT_REGULAR / CET6_FONT_BOLD / CET6_FONT_DEJAVU.
"""
import argparse
import glob
import html
import json
import os
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LPAREN = "\uff08"
RPAREN = "\uff09"
SEMI = "\uff1b"


def esc(s):
    return html.escape(str(s), quote=False)


def paren(s):
    return LPAREN + s + RPAREN


def find_font(env_var, candidates):
    override = os.environ.get(env_var)
    if override:
        return override
    for pat in candidates:
        for path in sorted(glob.glob(os.path.expanduser(pat))):
            if os.path.isfile(path):
                return path
    return None


def register_fonts():
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    regular = find_font("CET6_FONT_REGULAR", [
        "~/workspace/bili-words/fonts/NotoSansSC-Regular-tt.ttf",
        "~/workspace/bili-words/fonts/NotoSansSC-Regular.ttf",
        "~/.cache/cet6-fonts/NotoSansSC-Regular.ttf",
        "/usr/share/fonts/**/NotoSansSC-Regular*.ttf",
    ])
    bold = find_font("CET6_FONT_BOLD", [
        "~/workspace/bili-words/fonts/NotoSansSC-Bold-tt.ttf",
        "~/workspace/bili-words/fonts/NotoSansSC-Bold.ttf",
        "~/.cache/cet6-fonts/NotoSansSC-Bold.ttf",
        "/usr/share/fonts/**/NotoSansSC-Bold*.ttf",
    ])
    dejavu = find_font("CET6_FONT_DEJAVU", [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/**/DejaVuSans.ttf",
    ])
    missing = [n for n, p in (("regular", regular), ("bold", bold),
                              ("dejavu", dejavu)) if not p]
    if missing:
        sys.exit("font not found: %s (need NotoSansSC Regular/Bold TTF and "
                 "DejaVuSans.ttf; set CET6_FONT_* env vars to override)"
                 % ", ".join(missing))

    pdfmetrics.registerFont(TTFont("NotoSC", regular))
    pdfmetrics.registerFont(TTFont("NotoSC-Bold", bold))
    pdfmetrics.registerFont(TTFont("DejaVu", dejavu))
    pdfmetrics.registerFontFamily("NotoSC", normal="NotoSC", bold="NotoSC-Bold")


def build(date, content_path, out_path):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.colors import HexColor
    from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
    from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer,
                                    Table, TableStyle)
    from reportlab.pdfbase import pdfmetrics

    register_fonts()
    with open(content_path, encoding="utf-8") as f:
        data = json.load(f)
    arts = data["articles"]
    total_vocab = sum(len(a.get("vocab", [])) for a in arts)
    print("date:", date, "articles:", len(arts), "total vocab:", total_vocab,
          "word counts:", [a.get("wc") for a in arts])

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    doc = SimpleDocTemplate(out_path, pagesize=A4,
                            leftMargin=15 * mm, rightMargin=15 * mm,
                            topMargin=14 * mm, bottomMargin=14 * mm,
                            title="六级阅读精练 %s 打印版" % date,
                            author="整理：小柒")
    ink = HexColor("#1a1a1a")
    grey = HexColor("#555555")
    sTitle = ParagraphStyle("Title", fontName="NotoSC-Bold", fontSize=24,
                            leading=30, alignment=TA_CENTER, textColor=ink)
    sTopic = ParagraphStyle("Topic", fontName="NotoSC-Bold", fontSize=10,
                            leading=14, textColor=grey)
    sH2 = ParagraphStyle("H2", fontName="NotoSC-Bold", fontSize=15.5,
                         leading=20, textColor=ink, spaceAfter=2 * mm)
    sMeta = ParagraphStyle("Meta", fontName="NotoSC", fontSize=9.5,
                           leading=13, textColor=grey)
    sEn = ParagraphStyle("En", fontName="NotoSC", fontSize=10.5, leading=17,
                         textColor=ink, alignment=TA_JUSTIFY,
                         spaceAfter=3 * mm)
    sVocabH = ParagraphStyle("VocabH", fontName="NotoSC-Bold", fontSize=11.5,
                             leading=15, textColor=ink, spaceBefore=4 * mm,
                             spaceAfter=2 * mm)
    sCell = ParagraphStyle("Cell", fontName="NotoSC", fontSize=9.3,
                           leading=13.5, textColor=ink)
    sCellH = ParagraphStyle("CellH", fontName="NotoSC-Bold", fontSize=9,
                            leading=13, textColor=ink)
    sTransTitle = ParagraphStyle("TransTitle", fontName="NotoSC-Bold",
                                 fontSize=13.5, leading=18, textColor=ink,
                                 spaceBefore=5 * mm, spaceAfter=3 * mm)
    sZh = ParagraphStyle("Zh", fontName="NotoSC", fontSize=9.3, leading=15,
                         textColor=ink, alignment=TA_LEFT, spaceAfter=2 * mm)

    def vocab_row(r):
        w = "<font size=\"9\"><b>" + esc(r.get("word", "")) + "</b></font>"
        ipa = (r.get("ipa") or "").strip().strip("/")
        if ipa:
            w += (" <font name=\"DejaVu\" size=\"8\" color=\"#555555\">/"
                  + esc(ipa) + "/</font>")
        if r.get("tag"):
            w += (" <font size=\"7.5\" color=\"#444444\">"
                  + esc(paren(r["tag"])) + "</font>")
        # content JSON merges meanings as "文中义；其他义": underline the
        # in-context meaning, render the rest smaller and grey.
        main = r.get("main", "") or ""
        head, sep, rest = main.partition(SEMI)
        d = "<u>" + esc(head) + "</u>"
        if sep and rest.strip():
            d += (SEMI + "<font size=\"8.5\" color=\"#444444\">"
                  + esc(rest.strip()) + "</font>")
        return [Paragraph(w, sCell), Paragraph(d, sCell),
                Paragraph(esc(r.get("syn", "") or ""), sCell)]

    def vocab_table(a):
        vocab = a.get("vocab", [])
        core = [r for r in vocab if r.get("tag") != "超纲词"]
        extra = [r for r in vocab if r.get("tag") == "超纲词"]
        rows = [[Paragraph("单词", sCellH), Paragraph("释义", sCellH),
                 Paragraph("同义替换", sCellH)]]
        for r in core + extra:
            rows.append(vocab_row(r))
        tb = Table(rows, colWidths=[74 * mm, 50 * mm, 56 * mm])
        tb.setStyle(TableStyle([
            ("LINEBELOW", (0, 0), (-1, 0), 0.8, HexColor("#999999")),
            ("LINEBELOW", (0, 1), (-1, -2), 0.4, HexColor("#cccccc")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 2 * mm),
            ("RIGHTPADDING", (0, 0), (-1, -1), 2 * mm),
            ("TOPPADDING", (0, 0), (-1, -1), 0.9 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0.9 * mm),
        ]))
        return tb

    story = [Paragraph("六级阅读精练 · " + esc(date), sTitle),
             Spacer(1, 4 * mm)]
    avail = A4[0] - 30 * mm
    for i, a in enumerate(arts):
        is_long = (a.get("wc") or 0) >= 900
        topic_line = "第 %d 篇 · %s" % (i + 1, a.get("topic", ""))
        if is_long:
            topic_line += paren("长文 · 快速阅读")
        meta_parts = [a.get("source", ""), a.get("sdate", ""),
                      "约 %s 词" % a.get("wc", "")]
        meta = " · ".join(esc(p) for p in meta_parts if p)
        if is_long:
            meta += " · 长文快速阅读"
        if i > 0:
            story.append(Spacer(1, 6 * mm))
        width = (pdfmetrics.stringWidth(topic_line + "  ", "NotoSC-Bold", 10)
                 + pdfmetrics.stringWidth(a.get("title", ""),
                                          "NotoSC-Bold", 15.5))
        if width <= avail - 2:
            story.append(Paragraph(
                "<font name=\"NotoSC-Bold\" size=\"10\" color=\"#555555\">"
                + esc(topic_line) + "  </font>" + esc(a.get("title", "")),
                sH2))
        else:
            story.append(Paragraph(esc(topic_line), sTopic))
            story.append(Paragraph(esc(a.get("title", "")), sH2))
        story.append(Paragraph(meta, sMeta))
        story.append(Spacer(1, 3 * mm))
        for p in a.get("en", []):
            story.append(Paragraph(esc(p), sEn))
        story.append(Paragraph(
            "词汇表" + paren(str(len(a.get("vocab", []))) + " 个"), sVocabH))
        story.append(vocab_table(a))
        trans = a.get("trans") or []
        if trans:
            story.append(Paragraph(esc(a.get("title", "")), sTransTitle))
            for p in trans:
                story.append(Paragraph(esc(p), sZh))

    def footer(canvas, doc_):
        canvas.saveState()
        # Xiaoqi watermark: faint diagonal wordmark tiled down the page.
        # Drawn in the page-begin callback, so body text sits on top of it.
        wm_grey = HexColor("#ECECEC")  # ~92% white: visible, never in the way
        canvas.setFillColor(wm_grey)
        for frac in (0.25, 0.5, 0.75):
            canvas.saveState()
            canvas.translate(A4[0] / 2, A4[1] * frac)
            canvas.rotate(30)
            zh, en = "小柒", " · Xiaoqi"
            zh_w = pdfmetrics.stringWidth(zh, "NotoSC-Bold", 46)
            en_w = pdfmetrics.stringWidth(en, "NotoSC", 34)
            x = -(zh_w + en_w) / 2
            canvas.setFont("NotoSC-Bold", 46)
            canvas.drawString(x, -16, zh)
            canvas.setFont("NotoSC", 34)
            canvas.drawString(x + zh_w, -16, en)
            canvas.restoreState()
        canvas.setFont("NotoSC", 8)
        canvas.setFillColor(grey)
        canvas.drawCentredString(
            A4[0] / 2, 10 * mm,
            "六级阅读精练 · %s · 打印版 — 第 %d 页 · Made by Xiaoqi"
            % (date, doc_.page))
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    print("wrote", out_path, os.path.getsize(out_path), "bytes")
    return out_path


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("date", help="edition date, e.g. 2026-12-13")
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
