# -*- coding: utf-8 -*-
"""把「六级阅读精练 B 辑」合并进网站（guohs0824.cc.cd）。

B 辑原始数据字段保持原样（issue_date / articles[].title_en/topic/source_name/
source_date/word_count/kind/format/passage_en/translation_zh/vocab/sentences，
vocab[].word/phonetic/pos/meaning/other_meanings/collocation/synonym/tag），
网站侧 app.js 做适配读取。本脚本只做落盘与索引合并：

1. content-b/<date>.json：B 辑逐期内容（原样字段，仅去掉 source_url，
   该字段按合并说明仅供后台核对、不上公开站）。
2. editions.json：A 辑条目补 series:"A"，新增 B 辑条目 series:"B"，
   按日期倒序、同日 A 在前 B 紧随。重跑会先移除旧 B 条目，不重复。
3. vocab.json：B 辑词汇按单词原形（小写）去重并入，source 增加「B辑」，
   from 保留全部出处（B 出处带 series:"B"）。重跑不重复添加。
4. pdfs/<date>-b.pdf：从合并包复制到站点 pdfs/（二进制需另行经浏览器上传）。
5. ~/workspace/cet6-reading-archive/used-words.json：B 辑词原形并入
   不重复规则总表，by_edition 以 b-<date> 键记录，与 A 辑可区分。

用法：python3 tools/merge-b.py [合并包目录]
默认合并包目录：~/workspace/cet6-b-merge/liu-ji-yue-du-jing-lian-merge-b
"""
import json
import re
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
DEFAULT_PKG = Path.home() / 'workspace/cet6-b-merge/liu-ji-yue-du-jing-lian-merge-b'
USED_WORDS = Path.home() / 'workspace/cet6-reading-archive/used-words.json'

TAG_MAP = {
    'none': '',
    'high_freq': '六级高频',
    'familiar_uncommon': '熟词僻义',
    'beyond': '超纲词',
}


def pdf_pages(path):
    try:
        out = subprocess.run(['pdfinfo', str(path)], capture_output=True, text=True, timeout=20)
        m = re.search(r'^Pages:\s*(\d+)', out.stdout, re.M)
        if m:
            return int(m.group(1))
    except Exception:
        pass
    return 0


def load_issues(pkg):
    issues = []
    for f in sorted((pkg / 'data').glob('issue-*.json')):
        issues.append(json.loads(f.read_text(encoding='utf-8')))
    issues.sort(key=lambda d: d['issue_date'])
    return issues


def write_content_b(issues):
    out_dir = SITE / 'content-b'
    out_dir.mkdir(exist_ok=True)
    for issue in issues:
        data = json.loads(json.dumps(issue, ensure_ascii=False))  # deep copy
        for a in data['articles']:
            a.pop('source_url', None)  # 仅供后台核对，不上公开站
        path = out_dir / f"{issue['issue_date']}.json"
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    return len(issues)


def merge_editions(pkg, issues):
    path = SITE / 'editions.json'
    editions = json.loads(path.read_text(encoding='utf-8'))
    editions = [e for e in editions if e.get('series') != 'B']  # 重跑去旧
    for e in editions:
        e.setdefault('series', 'A')
    for issue in issues:
        date = issue['issue_date']
        pdf_name = f'{date}-b.pdf'
        editions.append({
            'date': date,
            'series': 'B',
            'issue_number': issue['issue_number'],
            'n': len(issue['articles']),
            'total_vocab': sum(len(a['vocab']) for a in issue['articles']),
            'pages': pdf_pages(pkg / 'pdfs' / pdf_name),
            'pdf': pdf_name,
            'trial': False,
            'articles': [{
                'topic': a['topic'],
                'title': a['title_en'],
                'wc': a['word_count'],
                'source': a['source_name'],
                'sdate': a['source_date'],
                'vocab': len(a['vocab']),
                'kind': a['kind'],
                'format': a['format'],
            } for a in issue['articles']],
        })
    # 日期倒序；同日 A 辑在前、B 辑紧随
    editions.sort(key=lambda e: (e['date'], 0 if e.get('series') == 'B' else 1), reverse=True)
    path.write_text(json.dumps(editions, ensure_ascii=False, indent=1), encoding='utf-8')
    return editions


def merge_vocab(issues):
    path = SITE / 'vocab.json'
    vocab = json.loads(path.read_text(encoding='utf-8'))
    by_word = {v['word'].lower(): v for v in vocab}
    before = len(vocab)
    new_words = 0
    for issue in issues:
        date = issue['issue_date']
        for a in issue['articles']:
            for w in a['vocab']:
                key = w['word'].lower()
                entry = by_word.get(key)
                if entry is None:
                    main = w['meaning']
                    if w.get('other_meanings'):
                        main = main + '；' + w['other_meanings']
                    entry = {
                        'word': w['word'],
                        'ipa': (w.get('phonetic') or '').strip('/'),
                        'tag': TAG_MAP.get(w.get('tag', 'none'), ''),
                        'main': main,
                        'syn': w.get('synonym') or '',
                        'from': [],
                        'source': [],
                    }
                    by_word[key] = entry
                    vocab.append(entry)
                    new_words += 1
                if 'B辑' not in entry.setdefault('source', []):
                    entry['source'].append('B辑')
                src = {'date': date, 'title': a['title_en'], 'series': 'B'}
                if src not in entry.setdefault('from', []):
                    entry['from'].append(src)
    vocab.sort(key=lambda v: v['word'].lower())
    path.write_text(json.dumps(vocab, ensure_ascii=False, indent=1), encoding='utf-8')
    return before, len(vocab), new_words


def copy_pdfs(pkg, issues):
    copied = []
    for issue in issues:
        name = f"{issue['issue_date']}-b.pdf"
        src = pkg / 'pdfs' / name
        dst = SITE / 'pdfs' / name
        shutil.copyfile(src, dst)
        copied.append(name)
    return copied


def merge_used_words(issues):
    data = json.loads(USED_WORDS.read_text(encoding='utf-8'))
    before = data['total_unique']
    by_edition = data.setdefault('by_edition', {})
    for issue in issues:
        words = sorted({w['word'].lower() for a in issue['articles'] for w in a['vocab']})
        by_edition[f"b-{issue['issue_date']}"] = words
    all_words = sorted({w for words in by_edition.values() for w in words})
    data['words'] = all_words
    data['total_unique'] = len(all_words)
    counts = Counter(w for words in by_edition.values() for w in words)
    data['repeated_across_editions'] = sorted(w for w, c in counts.items() if c >= 2)
    data['updated'] = '2026-12-13'
    note = data.get('note', '')
    if 'B辑' not in note:
        data['note'] = (note + ' B辑（b-<date> 键，2026-11-28 至 2026-12-12 共 11 期）'
                        '词汇已于 2026-12-13 并入：以后 A 辑新一期选词不得与 B 辑已有词重复。')
    USED_WORDS.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    return before, len(all_words)


def main():
    pkg = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PKG
    issues = load_issues(pkg)
    total_art = sum(len(i['articles']) for i in issues)
    total_vocab = sum(len(a['vocab']) for i in issues for a in i['articles'])
    print(f'B辑 {len(issues)} 期 {total_art} 篇 {total_vocab} 条词汇')

    n = write_content_b(issues)
    print(f'content-b/ 写入 {n} 个文件')

    editions = merge_editions(pkg, issues)
    a_n = sum(1 for e in editions if e.get('series') != 'B')
    b_n = sum(1 for e in editions if e.get('series') == 'B')
    print(f'editions.json: 共 {len(editions)} 期（A {a_n} + B {b_n}），'
          f"文章 {sum(e['n'] for e in editions)} 篇")

    before, after, new_words = merge_vocab(issues)
    print(f'vocab.json: {before} -> {after} 词（B辑新增不重复 {new_words}）')

    copied = copy_pdfs(pkg, issues)
    print(f'pdfs/ 复制 {len(copied)} 份: {", ".join(copied)}')

    ub, ua = merge_used_words(issues)
    print(f'used-words.json: {ub} -> {ua} 词（新增 {ua - ub}）')


if __name__ == '__main__':
    main()
