/* 六级阅读精练 — 档案馆 + 内置阅读器 + 词汇汇总 + 生词本/打卡 */
(function () {
  var WEEKDAYS = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  var state = { data: [], query: '', topic: '全部' };
  var contentCache = {};
  var vocabData = null;
  var vocabQuery = '';
  var vocabShown = 100;
  var reader = { date: null, idx: 0, tab: 'en', fontScale: 1 };

  /* 学习数据（localStorage） */
  var LS_WORDBOOK = 'cet6-wordbook-v1';
  var LS_READ = 'cet6-read-v1';
  var LS_CHECKIN = 'cet6-checkin-v1';

  function lsLoad(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return [];
      var v = JSON.parse(raw);
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function lsSave(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {}
  }

  var wordbook = lsLoad(LS_WORDBOOK);
  var readSet = lsLoad(LS_READ);
  var checkinDays = lsLoad(LS_CHECKIN);
  var wordbookQuery = '';

  var editionsEl = document.getElementById('editions');
  var emptyEl = document.getElementById('empty');
  var hintEl = document.getElementById('hint');
  var viewArchive = document.getElementById('view-archive');
  var viewVocab = document.getElementById('view-vocab');
  var viewWordbook = document.getElementById('view-wordbook');
  var viewReader = document.getElementById('view-reader');

  function fmtDate(iso) {
    var p = iso.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return p[0] + '年' + (+p[1]) + '月' + (+p[2]) + '日 ' + WEEKDAYS[d.getDay()];
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function showView(which) {
    viewArchive.hidden = which !== 'archive';
    viewVocab.hidden = which !== 'vocab';
    viewWordbook.hidden = which !== 'wordbook';
    viewReader.hidden = which !== 'reader';
    document.getElementById('tab-archive').classList.toggle('active', which === 'archive');
    document.getElementById('tab-vocab').classList.toggle('active', which === 'vocab');
    document.getElementById('tab-wordbook').classList.toggle('active', which === 'wordbook');
    window.scrollTo(0, 0);
  }

  /* ---------- 单词发音（Web Speech API） ---------- */

  var speechSupported = typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';
  var speechVoice = null;

  function chooseSpeechVoice() {
    if (!speechSupported || typeof window.speechSynthesis.getVoices !== 'function') return null;
    var voices = window.speechSynthesis.getVoices() || [];
    function langOf(v) { return String(v && v.lang || '').replace(/_/g, '-').toLowerCase(); }
    function find(pred) {
      for (var i = 0; i < voices.length; i++) if (pred(langOf(voices[i]))) return voices[i];
      return null;
    }
    speechVoice =
      find(function (lang) { return lang === 'en-gb'; }) ||
      find(function (lang) { return lang.indexOf('en-gb') === 0; }) ||
      find(function (lang) { return lang === 'en-us'; }) ||
      find(function (lang) { return lang.indexOf('en-us') === 0; }) ||
      find(function (lang) { return lang === 'en' || lang.indexOf('en-') === 0; }) ||
      null;
    return speechVoice;
  }

  if (speechSupported) {
    chooseSpeechVoice();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', chooseSpeechVoice);
    } else {
      window.speechSynthesis.onvoiceschanged = chooseSpeechVoice;
    }
  }

  function cleanSpokenWord(text) {
    var word = String(text || '').trim()
      .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
    return /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(word) ? word : '';
  }

  function speakWord(text) {
    var word = cleanSpokenWord(text);
    if (!speechSupported || !word) return false;
    try {
      window.speechSynthesis.cancel();
      var utterance = new window.SpeechSynthesisUtterance(word);
      var voice = speechVoice || chooseSpeechVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = 'en-GB';
      }
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
      return true;
    } catch (e) {
      return false;
    }
  }

  function speakBtn(word) {
    if (!speechSupported) return null;
    var b = el('button', 'speak-btn');
    b.type = 'button';
    b.title = '发音 ' + word;
    b.setAttribute('aria-label', '朗读单词 ' + word);
    b.setAttribute('data-speak-word', word);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M4 9v6h4l5 4V5L8 9H4z"></path>' +
      '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>' +
      '</svg>';
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      speakWord(word);
    });
    return b;
  }

  function appendSpeakBtn(parent, word) {
    var b = speakBtn(word);
    if (b) parent.appendChild(b);
    return b;
  }

  /* ---------- 档案馆 ---------- */

  function matches(a) {
    var q = state.query.trim().toLowerCase();
    if (q && a.title.toLowerCase().indexOf(q) === -1 && a.topic.toLowerCase().indexOf(q) === -1) return false;
    if (state.topic !== '全部' && a.topic !== state.topic) return false;
    return true;
  }

  function render() {
    editionsEl.innerHTML = '';
    var shown = 0, shownArticles = 0;
    state.data.forEach(function (ed) {
      var arts = ed.articles.filter(matches);
      if (!arts.length) return;
      shown++;
      shownArticles += arts.length;

      var card = el('article', 'card');

      var head = el('div', 'card-head');
      head.appendChild(el('span', 'card-date', fmtDate(ed.date)));
      if (ed.trial) head.appendChild(el('span', 'badge', '试刊'));
      card.appendChild(head);

      var readN = readCountFor(ed.date);
      var meta = el('p', 'card-meta');
      meta.appendChild(document.createTextNode(
        ed.n + ' 篇 · ' + ed.total_vocab + ' 个词汇 · ' + ed.pages + ' 页 · '));
      meta.appendChild(el('span', 'read-progress' + (readN >= ed.n ? ' full' : ''),
        '已读 ' + readN + '/' + ed.n));
      card.appendChild(meta);
      if (ed.trial) {
        card.appendChild(el('p', 'card-note', '试刊：附词汇表，无全文译文'));
      }

      var ul = el('ul', 'articles');
      arts.forEach(function (a) {
        var idx = ed.articles.indexOf(a);
        var li = document.createElement('li');
        var btn = el('button', 'art-btn');
        btn.type = 'button';
        btn.addEventListener('click', function () { openReader(ed.date, idx); });
        var top = el('div', 'art-top');
        top.appendChild(el('span', 'tag', a.topic));
        if (a.wc >= 1000) top.appendChild(el('span', 'tag-long', '长文'));
        if (isRead(ed.date, idx)) top.appendChild(el('span', 'tag-read', '✓ 已读'));
        top.appendChild(el('span', 'art-title', a.title));
        btn.appendChild(top);
        btn.appendChild(el('div', 'art-src', a.source + ' · ' + a.sdate + ' · 约 ' + a.wc + ' 词 · ' + a.vocab + ' 生词'));
        li.appendChild(btn);
        ul.appendChild(li);
      });
      card.appendChild(ul);

      var btn = el('a', 'pdf-btn', '打印版 PDF');
      btn.href = 'pdfs/' + ed.pdf;
      btn.target = '_blank';
      btn.rel = 'noopener';
      card.appendChild(btn);

      editionsEl.appendChild(card);
    });

    emptyEl.hidden = shown > 0;
    if (state.query.trim() || state.topic !== '全部') {
      hintEl.textContent = shown ? ('找到 ' + shown + ' 期，共 ' + shownArticles + ' 篇文章') : '';
    } else {
      hintEl.textContent = '共 ' + state.data.length + ' 期，按日期倒序排列 · 点开文章看原文、词汇表和全文译文';
    }
  }

  function buildChips() {
    var topics = [];
    state.data.forEach(function (ed) {
      ed.articles.forEach(function (a) {
        if (topics.indexOf(a.topic) === -1) topics.push(a.topic);
      });
    });
    var wrap = document.getElementById('chips');
    wrap.innerHTML = '';
    ['全部'].concat(topics).forEach(function (t) {
      var b = el('button', 'chip' + (t === state.topic ? ' active' : ''), t);
      b.type = 'button';
      b.addEventListener('click', function () {
        state.topic = t;
        var all = wrap.querySelectorAll('.chip');
        for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i].textContent === t);
        render();
      });
      wrap.appendChild(b);
    });
  }

  /* ---------- 词汇汇总 ---------- */

  function vocabMatches(v) {
    var q = vocabQuery.trim().toLowerCase();
    if (!q) return true;
    return v.word.toLowerCase().indexOf(q) !== -1 ||
      v.main.toLowerCase().indexOf(q) !== -1 ||
      (v.syn && v.syn.toLowerCase().indexOf(q) !== -1);
  }

  function tagClass(tag) {
    if (tag === '六级高频') return 'tag-hf';
    if (tag === '熟词僻义') return 'tag-fm';
    if (tag === '超纲词') return 'tag-cg';
    return '';
  }

  function renderVocab() {
    var listEl = document.getElementById('vocab-list');
    var hint = document.getElementById('vocab-hint');
    var moreBtn = document.getElementById('vocab-more');
    var empty = document.getElementById('vocab-empty');
    if (!vocabData) {
      listEl.innerHTML = '<p class="empty">词汇加载中…</p>';
      return;
    }
    var found = vocabData.filter(vocabMatches);
    var totalArts = 0;
    state.data.forEach(function (ed) { totalArts += ed.n; });
    hint.textContent = vocabQuery.trim()
      ? ('找到 ' + found.length + ' 个词')
      : ('共 ' + vocabData.length + ' 个不重复单词' +
        (state.data.length ? ('，来自 ' + state.data.length + ' 期 ' + totalArts + ' 篇文章') : '') +
        ' · 点 ☆ 收藏到生词本' + (speechSupported ? '，点喇叭听发音' : '') + '，点出处看原文');
    empty.hidden = found.length > 0;
    listEl.innerHTML = '';
    found.slice(0, vocabShown).forEach(function (v) {
      var row = el('div', 'vocab-row');
      var top = el('div', 'vocab-top');
      top.appendChild(el('span', 'vocab-word', v.word));
      if (v.ipa) top.appendChild(el('span', 'vocab-ipa', '/' + v.ipa + '/'));
      if (v.tag) top.appendChild(el('span', 'vocab-tag ' + tagClass(v.tag), v.tag));
      appendSpeakBtn(top, v.word);
      top.appendChild(favBtn({
        word: v.word, ipa: v.ipa || '', meaning: v.main || '', synonym: v.syn || '',
        tag: v.tag || '', sourceDate: v.from[0].date, sourceTitle: v.from[0].title
      }));
      row.appendChild(top);
      row.appendChild(el('div', 'vocab-main', v.main));
      if (v.syn) row.appendChild(el('div', 'vocab-syn', '同义：' + v.syn));
      var src = el('div', 'vocab-src');
      var first = v.from[0];
      var link = el('button', 'vocab-link', '出自 ' + first.date + '《' + first.title + '》');
      link.type = 'button';
      link.addEventListener('click', function () { openReader(first.date, indexOfArticle(first.date, first.title)); });
      src.appendChild(link);
      if (v.from.length > 1) src.appendChild(el('span', 'vocab-more-src', ' 等 ' + v.from.length + ' 处'));
      row.appendChild(src);
      listEl.appendChild(row);
    });
    moreBtn.hidden = found.length <= vocabShown;
  }

  function indexOfArticle(date, title) {
    for (var i = 0; i < state.data.length; i++) {
      if (state.data[i].date !== date) continue;
      for (var j = 0; j < state.data[i].articles.length; j++) {
        if (state.data[i].articles[j].title === title) return j;
      }
    }
    return 0;
  }

  function loadVocab() {
    if (vocabData) { renderVocab(); return; }
    fetch('vocab.json')
      .then(function (r) { return r.json(); })
      .then(function (data) { vocabData = data; renderVocab(); })
      .catch(function () {
        document.getElementById('vocab-list').innerHTML = '<p class="empty">词汇加载失败，请刷新页面重试。</p>';
      });
  }

  /* ---------- 内置阅读器 ---------- */

  function loadContent(date) {
    if (contentCache[date]) return Promise.resolve(contentCache[date]);
    return fetch('content/' + date + '.json')
      .then(function (r) { return r.json(); })
      .then(function (data) { contentCache[date] = data; return data; });
  }

  function openReader(date, idx) {
    reader.date = date;
    reader.idx = idx;
    reader.tab = 'en';
    reader.fontScale = 1;
    showView('reader');
    renderReader();
  }

  function editionMeta(date) {
    for (var i = 0; i < state.data.length; i++) {
      if (state.data[i].date === date) return state.data[i];
    }
    return null;
  }

  function renderReader() {
    var headEl = document.getElementById('reader-head');
    var tabsEl = document.getElementById('reader-tabs');
    var bodyEl = document.getElementById('reader-body');
    var navEl = document.getElementById('reader-nav');
    var meta = editionMeta(reader.date);
    if (!meta) return;
    var m = meta.articles[reader.idx];
    headEl.innerHTML = '';
    headEl.appendChild(el('div', 'reader-date', fmtDate(reader.date) + ' · 第 ' + (reader.idx + 1) + ' 篇'));
    var h = el('h2', 'reader-title', m.title);
    headEl.appendChild(h);
    headEl.appendChild(el('div', 'reader-src', m.topic + ' · 来源 ' + m.source + ' · ' + m.sdate + ' · 约 ' + m.wc + ' 词' +
      (speechSupported ? ' · 双击英文单词可发音' : '')));
    renderCheckin();
    bodyEl.innerHTML = '<p class="empty">加载中…</p>';
    tabsEl.innerHTML = '';
    navEl.innerHTML = '';
    loadContent(reader.date).then(function (data) {
      var a = data.articles[reader.idx];
      var hasTrans = a.trans && a.trans.length > 0;
      if (reader.tab === 'trans' && !hasTrans) reader.tab = 'en';
      var tabs = [['en', '原文'], ['vocab', '词汇表 (' + a.vocab.length + ')']];
      if (hasTrans) tabs.push(['trans', '全文译文']);
      tabs.forEach(function (t) {
        var b = el('button', 'rtab' + (reader.tab === t[0] ? ' active' : ''), t[1]);
        b.type = 'button';
        b.addEventListener('click', function () { reader.tab = t[0]; renderReader(); });
        tabsEl.appendChild(b);
      });
      bodyEl.innerHTML = '';
      bodyEl.style.fontSize = (16 * reader.fontScale) + 'px';
      if (reader.tab === 'en') {
        a.en.forEach(function (p) { bodyEl.appendChild(el('p', 'en-p', p)); });
      } else if (reader.tab === 'trans') {
        a.trans.forEach(function (p) { bodyEl.appendChild(el('p', 'zh-p', p)); });
      } else {
        var table = el('table', 'vocab-table');
        a.vocab.forEach(function (v) {
          var tr = document.createElement('tr');
          var td1 = document.createElement('td');
          td1.appendChild(el('span', 'vocab-word', v.word));
          if (v.ipa) td1.appendChild(el('span', 'vocab-ipa', ' /' + v.ipa + '/'));
          if (v.tag) td1.appendChild(el('span', 'vocab-tag ' + tagClass(v.tag), v.tag));
          appendSpeakBtn(td1, v.word);
          tr.appendChild(td1);
          tr.appendChild(el('td', null, v.main));
          tr.appendChild(el('td', null, v.syn || '—'));
          var tdFav = el('td', 'fav-cell');
          tdFav.appendChild(favBtn({
            word: v.word, ipa: v.ipa || '', meaning: v.main || '', synonym: v.syn || '',
            tag: v.tag || '', sourceDate: reader.date, sourceTitle: m.title
          }));
          tr.appendChild(tdFav);
          table.appendChild(tr);
        });
        bodyEl.appendChild(table);
        if (!hasTrans) {
          bodyEl.appendChild(el('p', 'reader-note', '试刊无全文译文'));
        }
      }
      // nav: prev / next / font / pdf
      var prev = el('button', 'nav-btn', '← 上一篇');
      prev.type = 'button';
      prev.disabled = reader.idx <= 0;
      prev.addEventListener('click', function () {
        if (reader.idx > 0) { reader.idx--; reader.tab = 'en'; renderReader(); }
      });
      var next = el('button', 'nav-btn', '下一篇 →');
      next.type = 'button';
      next.disabled = reader.idx >= meta.articles.length - 1;
      next.addEventListener('click', function () {
        if (reader.idx < meta.articles.length - 1) { reader.idx++; reader.tab = 'en'; renderReader(); }
      });
      var font = el('button', 'nav-btn', '字号 A+');
      font.type = 'button';
      font.addEventListener('click', function () {
        reader.fontScale = reader.fontScale >= 1.3 ? 1 : +(reader.fontScale + 0.15).toFixed(2);
        bodyEl.style.fontSize = (16 * reader.fontScale) + 'px';
      });
      var pdf = el('a', 'nav-btn nav-pdf', '本期打印版 PDF');
      pdf.href = 'pdfs/' + meta.pdf;
      pdf.target = '_blank';
      pdf.rel = 'noopener';
      navEl.appendChild(prev);
      navEl.appendChild(next);
      navEl.appendChild(font);
      navEl.appendChild(pdf);
    }).catch(function () {
      bodyEl.innerHTML = '<p class="empty">内容加载失败，请刷新页面重试。</p>';
    });
  }

  /* ---------- 生词本 ---------- */

  function favIndex(word) {
    var w = String(word || '').toLowerCase();
    for (var i = 0; i < wordbook.length; i++) {
      if (String(wordbook[i].word || '').toLowerCase() === w) return i;
    }
    return -1;
  }
  function isFav(word) { return favIndex(word) !== -1; }

  function toggleFav(entry) {
    var i = favIndex(entry.word);
    if (i !== -1) {
      wordbook.splice(i, 1);
    } else {
      entry.addedAt = new Date().toISOString();
      wordbook.push(entry);
    }
    lsSave(LS_WORDBOOK, wordbook);
    syncFavButtons(entry.word);
    renderWordbook();
    renderStudyStrip();
    updateWordbookTab();
  }

  function favBtn(entry) {
    var saved = isFav(entry.word);
    var b = el('button', 'fav-btn' + (saved ? ' saved' : ''), saved ? '★' : '☆');
    b.type = 'button';
    b.title = saved ? '取消收藏' : '收藏到生词本';
    b.setAttribute('aria-label', b.title + ' ' + entry.word);
    b.setAttribute('data-fav-word', String(entry.word).toLowerCase());
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleFav(entry);
    });
    return b;
  }

  function syncFavButtons(word) {
    var w = String(word || '').toLowerCase();
    var saved = isFav(word);
    var btns = document.querySelectorAll('[data-fav-word]');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-fav-word') !== w) continue;
      btns[i].classList.toggle('saved', saved);
      btns[i].textContent = saved ? '★' : '☆';
      btns[i].title = saved ? '取消收藏' : '收藏到生词本';
    }
  }

  function updateWordbookTab() {
    var t = document.getElementById('tab-wordbook');
    if (t) t.textContent = '生词本' + (wordbook.length ? ' (' + wordbook.length + ')' : '');
  }

  function renderWordbook() {
    var listEl = document.getElementById('wordbook-list');
    if (!listEl) return;
    renderWordbookSummary();
    var hint = document.getElementById('wordbook-hint');
    var empty = document.getElementById('wordbook-empty');
    var q = wordbookQuery.trim().toLowerCase();
    var items = wordbook.slice().reverse().filter(function (e) {
      if (!q) return true;
      return e.word.toLowerCase().indexOf(q) !== -1 ||
        (e.meaning || '').toLowerCase().indexOf(q) !== -1 ||
        (e.synonym || '').toLowerCase().indexOf(q) !== -1;
    });
    hint.textContent = wordbook.length
      ? ('共收藏 ' + wordbook.length + ' 个生词' + (q ? '，匹配 ' + items.length + ' 个' : ''))
      : '';
    empty.hidden = wordbook.length > 0;
    listEl.innerHTML = '';
    if (wordbook.length && !items.length) {
      listEl.appendChild(el('p', 'empty', '生词本里没有匹配的词，换个关键词试试～'));
    }
    items.forEach(function (e) {
      var row = el('div', 'vocab-row');
      var top = el('div', 'vocab-top');
      top.appendChild(el('span', 'vocab-word', e.word));
      if (e.ipa) top.appendChild(el('span', 'vocab-ipa', '/' + e.ipa + '/'));
      if (e.tag) top.appendChild(el('span', 'vocab-tag ' + tagClass(e.tag), e.tag));
      appendSpeakBtn(top, e.word);
      var rm = el('button', 'wb-remove', '移除');
      rm.type = 'button';
      rm.addEventListener('click', function () { toggleFav(e); });
      top.appendChild(rm);
      row.appendChild(top);
      row.appendChild(el('div', 'vocab-main', e.meaning || ''));
      if (e.synonym) row.appendChild(el('div', 'vocab-syn', '同义：' + e.synonym));
      if (e.sourceDate) {
        var src = el('div', 'vocab-src');
        var link = el('button', 'vocab-link', '出自 ' + e.sourceDate + '《' + (e.sourceTitle || '') + '》');
        link.type = 'button';
        link.addEventListener('click', function () {
          openReader(e.sourceDate, indexOfArticle(e.sourceDate, e.sourceTitle));
        });
        src.appendChild(link);
        row.appendChild(src);
      }
      listEl.appendChild(row);
    });
  }

  function exportWordbook() {
    if (!wordbook.length) return;
    var lines = wordbook.map(function (e) {
      var parts = [e.word];
      if (e.ipa) parts.push('/' + e.ipa + '/');
      if (e.meaning) parts.push(e.meaning);
      if (e.synonym) parts.push(e.synonym);
      return parts.join(' ');
    });
    var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = '生词本.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function clearWordbook() {
    if (!wordbook.length) return;
    if (!window.confirm('确定要清空生词本吗？共 ' + wordbook.length + ' 个生词，清空后不能恢复。')) return;
    wordbook = [];
    lsSave(LS_WORDBOOK, wordbook);
    var btns = document.querySelectorAll('[data-fav-word]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.remove('saved');
      btns[i].textContent = '☆';
      btns[i].title = '收藏到生词本';
    }
    renderWordbook();
    renderStudyStrip();
    updateWordbookTab();
  }

  /* ---------- 打卡 ---------- */

  function readKey(date, idx) { return date + '#' + idx; }
  function isRead(date, idx) { return readSet.indexOf(readKey(date, idx)) !== -1; }
  function readCountFor(date) {
    var n = 0, prefix = date + '#';
    readSet.forEach(function (k) { if (k.indexOf(prefix) === 0) n++; });
    return n;
  }

  function toggleRead(date, idx) {
    var k = readKey(date, idx);
    var i = readSet.indexOf(k);
    if (i !== -1) readSet.splice(i, 1); else readSet.push(k);
    lsSave(LS_READ, readSet);
    // 打卡日同步：该期有任意已读则记该日，取消到无已读则移除
    var ci = checkinDays.indexOf(date);
    if (readCountFor(date) > 0) {
      if (ci === -1) checkinDays.push(date);
    } else if (ci !== -1) {
      checkinDays.splice(ci, 1);
    }
    checkinDays.sort();
    lsSave(LS_CHECKIN, checkinDays);
    render();
    renderStudyStrip();
    renderWordbookSummary();
  }

  function dateStr(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function streakDays() {
    var set = {};
    checkinDays.forEach(function (d) { set[d] = true; });
    var cur = new Date();
    if (!set[dateStr(cur)]) cur.setDate(cur.getDate() - 1);
    var n = 0;
    while (set[dateStr(cur)]) { n++; cur.setDate(cur.getDate() - 1); }
    return n;
  }

  function renderCheckin() {
    var box = document.getElementById('reader-checkin');
    if (!box) return;
    box.innerHTML = '';
    var done = isRead(reader.date, reader.idx);
    var b = el('button', 'checkin-btn' + (done ? ' done' : ''),
      done ? '✓ 已打卡（点击取消）' : '读完打卡');
    b.type = 'button';
    b.addEventListener('click', function () {
      toggleRead(reader.date, reader.idx);
      renderCheckin();
    });
    box.appendChild(b);
  }

  function studyItem(label, num, unit) {
    var s = el('span', 'study-item');
    s.appendChild(document.createTextNode(label + ' '));
    s.appendChild(el('strong', null, String(num)));
    s.appendChild(document.createTextNode(' ' + unit));
    return s;
  }

  function renderStudyStrip() {
    var strip = document.getElementById('study-strip');
    if (!strip) return;
    strip.innerHTML = '';
    strip.appendChild(studyItem('连续打卡', streakDays(), '天'));
    strip.appendChild(studyItem('累计已读', readSet.length, '篇'));
    strip.appendChild(studyItem('生词本', wordbook.length, '词'));
  }

  function renderWordbookSummary() {
    var box = document.getElementById('wordbook-summary');
    if (!box) return;
    box.innerHTML = '';
    var stats = el('div', 'wb-stats');
    [['连续打卡', streakDays() + ' 天'],
     ['累计打卡', checkinDays.length + ' 天'],
     ['累计已读', readSet.length + ' 篇']].forEach(function (s) {
      var d = el('div', 'wb-stat');
      d.appendChild(el('span', 'wb-stat-num', s[1]));
      d.appendChild(el('span', 'wb-stat-label', s[0]));
      stats.appendChild(d);
    });
    box.appendChild(stats);
    box.appendChild(el('div', 'wb-dots-title', '最近 30 天打卡'));
    var set = {};
    checkinDays.forEach(function (d) { set[d] = true; });
    var dots = el('div', 'wb-dots');
    var today = new Date();
    for (var i = 29; i >= 0; i--) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      var ds = dateStr(d);
      var cell = el('div', 'wb-dot-cell' + (i === 0 ? ' today' : ''));
      cell.title = ds + (set[ds] ? ' 已打卡' : ' 未打卡');
      cell.appendChild(el('span', 'wb-dot' + (set[ds] ? ' on' : '')));
      cell.appendChild(el('span', 'wb-dot-label', (d.getMonth() + 1) + '/' + d.getDate()));
      dots.appendChild(cell);
    }
    box.appendChild(dots);
  }

  /* ---------- wiring ---------- */

  document.getElementById('tab-archive').addEventListener('click', function () { showView('archive'); });
  document.getElementById('tab-vocab').addEventListener('click', function () { showView('vocab'); loadVocab(); });
  document.getElementById('tab-wordbook').addEventListener('click', function () { showView('wordbook'); renderWordbook(); });
  document.getElementById('wordbook-search').addEventListener('input', function (e) {
    wordbookQuery = e.target.value;
    renderWordbook();
  });
  document.getElementById('wordbook-export').addEventListener('click', exportWordbook);
  document.getElementById('wordbook-clear').addEventListener('click', clearWordbook);
  renderStudyStrip();
  updateWordbookTab();
  renderWordbook();
  document.getElementById('reader-back').addEventListener('click', function () { showView('archive'); });
  document.getElementById('reader-body').addEventListener('dblclick', function (e) {
    if (!speechSupported || reader.tab !== 'en') return;
    var target = e && e.target;
    if (!target || typeof target.closest !== 'function' || !target.closest('.en-p')) return;
    var selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
    speakWord(selection ? selection.toString() : '');
  });
  document.getElementById('search').addEventListener('input', function (e) {
    state.query = e.target.value;
    render();
  });
  document.getElementById('vocab-search').addEventListener('input', function (e) {
    vocabQuery = e.target.value;
    vocabShown = 100;
    renderVocab();
  });
  document.getElementById('vocab-more').addEventListener('click', function () {
    vocabShown += 100;
    renderVocab();
  });

  fetch('editions.json')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      state.data = data;
      var totalArticles = 0, totalVocab = 0;
      data.forEach(function (ed) {
        totalArticles += ed.n;
        totalVocab += ed.total_vocab;
      });
      document.getElementById('stat-editions').textContent = data.length;
      document.getElementById('stat-articles').textContent = totalArticles;
      document.getElementById('stat-vocab').textContent = totalVocab;
      buildChips();
      render();
    })
    .catch(function () {
      editionsEl.innerHTML = '<p class="empty">数据加载失败，请刷新页面重试。</p>';
    });
})();
