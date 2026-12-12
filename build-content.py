# -*- coding: utf-8 -*-
"""Extract full article content from CET-6 reading practice PDFs/source files
into per-edition JSON for the public site (guohs0824.cc.cd).

Sources:
- 2026-11-26 trial: .src/data.py (Python ARTICLES)
- 2026-11-28: .src/index.html (print HTML with tables)
- 2026-11-30, 2026-12-01: .src/data.json + long.json (ground truth)
- 2026-12-02..2026-12-11: print PDFs, parsed with pdftotext -layout
  (Format A1: 12-02/12-03 have explicit '第 X 篇 · 全文译文' markers;
   Format A2: 12-04..12-11 translation follows vocab with title repeated)

Output (~/workspace/cet6-reading-site/):
- content/<date>.json per edition
- vocab.json aggregated unique words with sources
"""
import json, re, subprocess, sys, os
from pathlib import Path

SITE = Path('/home/hatch/workspace/cet6-reading-site')
PDFS = SITE / 'pdfs'
OUT = SITE / 'content'
FILES = Path('/home/hatch/workspace/goals/cet6-exam-preparation/files')
TMP = Path('/tmp/cet6-extract')
TMP.mkdir(exist_ok=True)

FOOTER_RE = re.compile(r'六级阅读精练 · \d{4}-\d{2}-\d{2} · 打印版 — 第 \d+ 页')
ART_HDR_RE = re.compile(r'^第 ([1-6]) 篇 · (.+)$')
TRANS_HDR_RE = re.compile(r'^第 ([1-6]) 篇 · 全文译文$')
SRC_RE = re.compile(r'^(.+?) · (\d{4}年\d{1,2}月\d{1,2}日|\d{4}-\d{2}-\d{2}) · 约 (\d+) 词$')
VOCAB_HDR_RE = re.compile(r'^词汇表（(\d+) 个）$')
GROUP_HDR_RE = re.compile(r'^(六级核心词汇|熟词僻义|超纲词|超纲认知)（\d+ 个）$')
COL_HDR_RE = re.compile(r'单词.*释义.*同义替换')
WORD_RE = re.compile(r'^(.+?)\s*/([^/]+)/\s*(（[^）]+）)?\s*$')
ED_HDR_RE = re.compile(r'^六级阅读精练 · (\d{4}-\d{2}-\d{2})\s*$')

TOPICS = ['科技', '环境', '教育', '健康', '职场', '传统文化', '心理健康', '经济', '社会文化', '体育', '环境保护', '科技发展', '教育改革']

def clean_lines(text):
    out = []
    for raw in text.split('\n'):
        line = raw.replace('\x0c', '').rstrip()
        if FOOTER_RE.search(line):
            continue
        out.append(line)
    return out

def join_paras(lines):
    """Join wrapped lines into paragraphs; blank line = break."""
    paras, buf = [], []
    for line in lines:
        s = line.strip()
        if not s:
            if buf:
                paras.append(' '.join(buf))
                buf = []
            continue
        if buf and buf[-1].endswith('-'):
            buf[-1] = buf[-1][:-1] + s
        else:
            buf.append(s)
    if buf:
        paras.append(' '.join(buf))
    return paras

def join_zh_paras(lines):
    paras, buf = [], []
    for line in lines:
        s = line.strip()
        if not s:
            if buf:
                paras.append(''.join(buf))
                buf = []
            continue
        buf.append(s)
    if buf:
        paras.append(''.join(buf))
    return paras

def norm_sdate(s):
    m = re.match(r'^(\d{4})年(\d{1,2})月(\d{1,2})日$', s)
    if m:
        return f'{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}'
    return s

def match_source(lines, j, end):
    """Consume the source/byline line(s) after the title.
    Returns (source_tuple_or_None, next_index). The source line carries the
    date and '约 N 词'; it may wrap over 2 lines and may carry a trailing
    note such as '· 长文快速阅读'. Display metadata comes from editions.json,
    so here we only need to find where the English body starts."""
    for span in (1, 2, 3):
        if j + span > end:
            break
        joined = ' '.join(l.strip() for l in lines[j:j + span] if l.strip())
        m = re.search(r'约 (\d+) 词', joined)
        if m:
            dm = re.findall(r'(\d{4}年\d{1,2}月\d{1,2}日|\d{4}-\d{2}-\d{2})', joined)
            date = norm_sdate(dm[-1]) if dm else ''
            src = re.split(r' · ', joined)[0]
            return (src, date, int(m.group(1))), j + span
    return None, j + 1

def split_vocab_row(line):
    """Split a -layout vocab row into (col1, main, syn)."""
    parts = re.split(r'\s{2,}', line.strip())
    parts = [p for p in parts if p != '']
    if len(parts) >= 3:
        return parts[0], parts[1], ' '.join(parts[2:])
    if len(parts) == 2:
        return parts[0], parts[1], ''
    return parts[0] if parts else '', '', ''

def parse_vocab_cell(col1):
    m = WORD_RE.match(col1.strip())
    if m:
        word = m.group(1).strip()
        ipa = m.group(2).strip()
        tag = (m.group(3) or '').strip('（）')
        return word, ipa, tag
    tag_m = re.search(r'（([^）]+)）\s*$', col1)
    tag = tag_m.group(1) if tag_m else ''
    word = re.sub(r'（[^）]+）\s*$', '', col1).strip()
    return word, '', tag

def title_at(lines, i, title):
    """If the article title starts at lines[i] (possibly wrapped over
    2 lines), return the number of lines it spans; else 0."""
    if i >= len(lines):
        return 0
    s = lines[i].strip()
    if s == title:
        return 1
    if s and len(s) > 8 and title.startswith(s):
        j = i + 1
        while j < len(lines) and not lines[j].strip():
            j += 1
        if j < len(lines) and (s + ' ' + lines[j].strip()) == title:
            return j - i + 1
    return 0

def parse_vocab_section(lines, start_idx, title, warnings):
    """Parse vocab rows starting after the '词汇表（N 个）' line.
    Returns (vocab_list, end_idx) where end_idx is the index of the
    translation-start line (title or '第 X 篇 · 全文译文') or next article header."""
    vocab, cur = [], None
    syn_col = 70
    i = start_idx
    # find column positions from header row if present
    for j in range(start_idx, min(start_idx + 6, len(lines))):
        if COL_HDR_RE.search(lines[j]):
            syn_col = max(60, lines[j].find('同义替换'))
            break
    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if not s:
            i += 1
            continue
        if TRANS_HDR_RE.match(s) or ART_HDR_RE.match(s):
            break
        if title_at(lines, i, title):
            break
        if GROUP_HDR_RE.match(s) or COL_HDR_RE.search(s) or VOCAB_HDR_RE.match(s):
            i += 1
            continue
        indent = len(line) - len(line.lstrip())
        if indent == 0:
            # a lone tag line (e.g. '（超纲词）') belongs to the previous row:
            # the tag wrapped onto its own line
            tag_only = re.match(r'^（([^）]+)）$', s)
            if tag_only and cur is not None and not cur['tag']:
                cur['tag'] = tag_only.group(1)
                i += 1
                continue
            # new row
            if cur:
                vocab.append(cur)
            col1, main, syn = split_vocab_row(line)
            word, ipa, tag = parse_vocab_cell(col1)
            if not word or (not ipa and '/' not in col1):
                warnings.append(f'  row parse odd: {line!r}')
            cur = {'word': word, 'ipa': ipa, 'tag': tag, 'main': main, 'syn': syn}
        else:
            # continuation line: belongs to main (default) or syn (far right)
            if cur is None:
                warnings.append(f'  continuation without row: {line!r}')
            elif indent >= syn_col - 3:
                cur['syn'] = (cur['syn'] + ' ' + s).strip() if cur['syn'] else s
            else:
                # Chinese wrap: concat directly; latin wrap: join with space
                if cur['main'] and cur['main'][-1].isascii() and s[0].isascii():
                    cur['main'] = cur['main'] + ' ' + s
                else:
                    cur['main'] = cur['main'] + s
        i += 1
    if cur:
        vocab.append(cur)
    return vocab, i

def parse_pdf_formatA(pdf_path, date):
    txt_path = TMP / f'{date}.txt'
    subprocess.run(['pdftotext', '-layout', str(pdf_path), str(txt_path)], check=True)
    text = txt_path.read_text(encoding='utf-8', errors='replace')
    lines = clean_lines(text)
    warnings = []
    # locate article headers
    hdr_idx = []
    for i, line in enumerate(lines):
        m = ART_HDR_RE.match(line.strip())
        if m and line.strip() != f'第 {m.group(1)} 篇 · 全文译文':
            hdr_idx.append((i, m))
    articles = []
    for k, (hi, m) in enumerate(hdr_idx):
        rest = re.sub(r'（[^）]*）', '', m.group(2)).strip()
        end = hdr_idx[k + 1][0] if k + 1 < len(hdr_idx) else len(lines)
        # translation header belongs to previous article: extend end to include it
        # find translation marker within this article's span
        parts = rest.split(' ', 1)
        topic = parts[0]
        title_parts = [parts[1].strip()] if len(parts) > 1 and parts[1].strip() else []
        j = hi + 1
        # collect title lines (title may wrap over 2 lines); stop at the
        # source line, which always contains ' · ' (title lines never do)
        while j < end:
            s = lines[j].strip()
            if not s:
                j += 1
                continue
            if ' · ' in s:
                break
            title_parts.append(s)
            j += 1
        title = ' '.join(title_parts)
        src, j = match_source(lines, j, end)
        source, sdate, wc = '', '', 0
        if src:
            source, sdate, wc = src
        else:
            warnings.append(f'  art {k+1}: no source line at {j}: {lines[j] if j < end else "EOF"!r}')
        # EN body until vocab header
        en_lines = []
        v_idx = None
        while j < end:
            s = lines[j].strip()
            vm = VOCAB_HDR_RE.match(s)
            if vm:
                v_idx = j
                break
            en_lines.append(lines[j])
            j += 1
        en = join_paras(en_lines)
        vocab = []
        trans = []
        if v_idx is not None:
            expect_n = int(VOCAB_HDR_RE.match(lines[v_idx].strip()).group(1))
            vocab, ti = parse_vocab_section(lines, v_idx + 1, title, warnings)
            if len(vocab) != expect_n:
                warnings.append(f'  art {k+1} {title[:30]}: vocab {len(vocab)} != expected {expect_n}')
            # translation: skip marker/title/blank lines, collect ZH paras until end
            t = ti
            while t < end:
                s = lines[t].strip()
                if not s or TRANS_HDR_RE.match(s):
                    t += 1
                    continue
                n = title_at(lines, t, title)
                if n:
                    t += n
                    continue
                break
            trans = join_zh_paras(lines[t:end])
        articles.append({'topic': topic, 'title': title, 'source': source,
                         'sdate': sdate, 'wc': wc, 'en': en, 'trans': trans,
                         'vocab': vocab})
    return articles, warnings

# ---------- loaders for special editions ----------

def syn_from_collo(collo):
    if not collo:
        return ''
    m = re.search(r'同义：(.+)$', collo)
    if m:
        return m.group(1).strip().strip('；;。')
    return ''

def norm_vocab(v):
    return {'word': v['word'], 'ipa': v.get('ipa', ''), 'tag': v.get('tag', ''),
            'main': v['main'], 'syn': v.get('syn', '')}

def load_json_edition(date):
    """2026-11-30 / 2026-12-01: data.json (5 regular) + long.json (long article)."""
    base = FILES / f'liu-ji-yue-du-jing-lian-{date}-print' / '.src'
    data = json.loads((base / 'data.json').read_text(encoding='utf-8'))
    long_a = json.loads((base / 'long.json').read_text(encoding='utf-8'))
    arts = []
    for a in data + [long_a]:
        vocab = []
        for v in a['vocab']:
            main = v['main'] + ('；' + v['other'] if v.get('other') else '')
            vocab.append({'word': v['word'], 'ipa': v.get('ipa', ''),
                          'tag': v.get('tag', ''), 'main': main,
                          'syn': syn_from_collo(v.get('collo', ''))})
        arts.append({'topic': a['topic'], 'title': a['title'], 'source': a['source'],
                     'sdate': a['date'], 'wc': a['wc'], 'en': a['en'],
                     'trans': a['trans'], 'vocab': vocab})
    return arts

def load_1126():
    """2026-11-26 trial: .src/data.py ARTICLES (no translations)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location(
        'trial_data', str(FILES / 'cet6-reading-2026-11-26' / '.src' / 'data.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    arts = []
    for a in mod.ARTICLES:
        en = [p.strip() for p in a['text'].split('\n') if p.strip()]
        vocab = [{'word': v['w'], 'ipa': v.get('ipa', ''), 'tag': v.get('tag', ''),
                  'main': v['mean'], 'syn': ''} for v in a['vocab']]
        arts.append({'topic': a['topic'], 'title': a['title'], 'source': a['source'],
                     'sdate': a['date'], 'wc': a['orig_words'], 'en': en,
                     'trans': [], 'vocab': vocab})
    return arts

TAGMAP = {'六级高频': '六级高频', '熟词僻义考点': '熟词僻义', '熟词僻义': '熟词僻义',
          '超纲认知': '超纲词', '超纲词': '超纲词'}

def load_1128():
    """2026-11-28: .src/index.html (print HTML, structured tables)."""
    html = (FILES / 'liu-ji-yue-du-jing-lian-2026-11-28-print' / '.src' / 'index.html').read_text(encoding='utf-8')
    chunks = re.split(r"<h2[^>]*>", html)[1:]
    arts = []
    for ch in chunks:
        title_m = re.match(r'(.*?)</h2>', ch, re.S)
        title = re.sub(r'<[^>]+>', '', title_m.group(1)).strip() if title_m else ''
        en = [re.sub(r'<[^>]+>', '', p).strip()
              for p in re.findall(r"""<p class=["']en["'][^>]*>(.*?)</p>""", ch, re.S)]
        trans = [re.sub(r'<[^>]+>', '', p).strip()
                 for p in re.findall(r"""<p class=["']zh["'][^>]*>(.*?)</p>""", ch, re.S)]
        vocab = []
        for tr in re.findall(r'<tr>(.*?)</tr>', ch, re.S):
            tds = re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)
            if len(tds) < 3:
                continue
            wcell, dcell, ccell = tds[0], tds[1], tds[2]
            ipa_m = re.search(r"""<span class=["']ipa["']>(.*?)</span>""", wcell)
            ipa = (ipa_m.group(1).strip().strip('/') if ipa_m else '')
            tag_m = re.search(r"""<span class=["']wtags["']>(.*?)</span>""", wcell)
            tag_raw = re.sub(r'<[^>]+>', '', tag_m.group(1)).strip('（）') if tag_m else ''
            tag = TAGMAP.get(tag_raw, tag_raw)
            word = re.sub(r'<[^>]+>', '', re.split(r'<span', wcell)[0]).strip()
            main_m = re.search(r"""<span class=["']def-main["']>(.*?)</span>""", dcell)
            other_m = re.search(r"""<span class=["']def-other["']>(.*?)</span>""", dcell)
            main = re.sub(r'<[^>]+>', '', main_m.group(1)).strip() if main_m else re.sub(r'<[^>]+>', '', dcell).strip()
            if other_m:
                other = re.sub(r'<[^>]+>', '', other_m.group(1)).strip()
                if other:
                    main = main + '；' + other
            ctext = re.sub(r'<[^>]+>', '', ccell)
            syn = syn_from_collo(ctext)
            vocab.append({'word': word, 'ipa': ipa, 'tag': tag, 'main': main, 'syn': syn})
        arts.append({'title': title, 'en': en, 'trans': trans, 'vocab': vocab})
    return arts

# ---------- main ----------

def main():
    meta = json.loads((SITE / 'editions.json').read_text(encoding='utf-8'))
    OUT.mkdir(exist_ok=True)
    all_vocab = {}
    order = []
    for ed in meta:
        if ed.get('series') == 'B':
            # B 辑内容在 content-b/，由 tools/merge-b.py 维护；
            # 这里绝不能按同日期解析 B 的 PDF 去覆盖 A 辑 content/<date>.json
            continue
        date = ed['date']
        pdf_name = ed.get('pdf', f'{date}.pdf')
        if date == '2026-11-26':
            arts = load_1126()
        elif date == '2026-11-28':
            arts = load_1128()
        elif date in ('2026-11-30', '2026-12-01'):
            arts = load_json_edition(date)
        else:
            pdf = PDFS / pdf_name
            arts, warns = parse_pdf_formatA(pdf, date)
            for w in warns:
                print(f'WARN {date}:{w}')
        # checks
        if len(arts) != ed['n']:
            print(f'WARN {date}: article count {len(arts)} != meta {ed["n"]}')
        tot_v = sum(len(a['vocab']) for a in arts)
        if tot_v != ed['total_vocab']:
            print(f'WARN {date}: vocab total {tot_v} != meta {ed["total_vocab"]}')
        for a, m in zip(arts, ed['articles']):
            if a['title'] != m['title']:
                print(f'WARN {date}: title mismatch {a["title"][:40]!r} vs {m["title"][:40]!r}')
        # canonical display metadata comes from editions.json; keep only
        # parsed en/trans/vocab from the extractors
        for a, m in zip(arts, ed['articles']):
            a['topic'] = m['topic']; a['title'] = m['title']
            a['source'] = m['source']; a['sdate'] = m['sdate']; a['wc'] = m['wc']
        out = {'date': date, 'n': ed['n'], 'total_vocab': tot_v,
               'pages': ed.get('pages', 0), 'pdf': pdf_name,
               'trial': ed.get('trial', False), 'articles': arts}
        (OUT / f'{date}.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
        print(f'{date}: {len(arts)} articles, {tot_v} vocab, '
              f'en paras {[len(a["en"]) for a in arts]}, trans paras {[len(a["trans"]) for a in arts]}')
        for a in arts:
            key = a['title']
            for v in a['vocab']:
                wk = v['word'].lower()
                if wk not in all_vocab:
                    all_vocab[wk] = {'word': v['word'], 'ipa': v['ipa'], 'tag': v['tag'],
                                     'main': v['main'], 'syn': v['syn'], 'from': []}
                    order.append(wk)
                all_vocab[wk]['from'].append({'date': date, 'title': key})
    # 保留既有 vocab.json 里非 A 辑来源（B辑 / Roy核心词 / 我的单词）的词条与出处，
    # 避免重跑本脚本时把合并进来的词汇冲掉
    vocab_path = SITE / 'vocab.json'
    if vocab_path.exists():
        for old in json.loads(vocab_path.read_text(encoding='utf-8')):
            wk = old['word'].lower()
            if wk not in all_vocab:
                all_vocab[wk] = old
                order.append(wk)
                continue
            cur = all_vocab[wk]
            sources = list(old.get('source') or [])
            if '阅读精练' not in sources:
                sources.insert(0, '阅读精练')
            cur['source'] = sources
            for src in old.get('from') or []:
                if src not in cur['from']:
                    cur['from'].append(src)
    for wk in order:
        all_vocab[wk].setdefault('source', ['阅读精练'])
    vocab_list = sorted([all_vocab[k] for k in order], key=lambda x: x['word'].lower())
    (SITE / 'vocab.json').write_text(json.dumps(vocab_list, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'vocab.json: {len(vocab_list)} unique words')

def validate_1130():
    """Parse the 11-30 PDF and compare against ground-truth data.json+long.json."""
    truth = load_json_edition('2026-11-30')
    parsed, warns = parse_pdf_formatA(PDFS / '2026-11-30.pdf', '2026-11-30')
    print(f'parsed {len(parsed)} articles, truth {len(truth)}')
    for w in warns:
        print('WARN 1130:', w)
    for t, p in zip(truth, parsed):
        tw = sorted([v['word'] for v in t['vocab']])
        pw = sorted([v['word'] for v in p['vocab']])
        match = tw == pw
        print(f"{t['title'][:34]:36s} title={'OK' if t['title']==p['title'] else 'DIFF'} "
              f"vocab={'OK' if match else f'DIFF truth{len(tw)} parsed{len(pw)}'} "
              f"en {len(t['en'])}v{len(p['en'])} trans {len(t['trans'])}v{len(p['trans'])}")
        if not match:
            print('  truth-only:', [w for w in tw if w not in pw][:8])
            print('  parsed-only:', [w for w in pw if w not in tw][:8])

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'validate':
        validate_1130()
    else:
        main()
