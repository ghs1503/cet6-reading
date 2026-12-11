/* 六级阅读精练 — 档案馆 + 内置阅读器 + 词汇汇总 */
(function () {
  var WEEKDAYS = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  var state = { data: [], query: '', topic: '全部' };
  var contentCache = {};
  var vocabData = null;
  var vocabQuery = '';
  var vocabShown = 100;
  var reader = { date: null, idx: 0, tab: 'en', fontScale: 1 };

  var editionsEl = document.getElementById('editions');
  var emptyEl = document.getElementById('empty');
  var hintEl = document.getElementById('hint');
  var viewArchive = document.getElementById('view-archive');
  var viewVocab = document.getElementById('view-vocab');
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
    viewReader.hidden = which !== 'reader';
    document.getElementById('tab-archive').classList.toggle('active', which === 'archive');
    document.getElementById('tab-vocab').classList.toggle('active', which === 'vocab');
    window.scrollTo(0, 0);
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

      card.appendChild(el('p', 'card-meta',
        ed.n + ' 篇 · ' + ed.total_vocab + ' 个词汇 · ' + ed.pages + ' 页'));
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
    hint.textContent = vocabQuery.trim()
      ? ('找到 ' + found.length + ' 个词')
      : ('共 ' + vocabData.length + ' 个不重复单词，来自 14 期 82 篇文章 · 点出处理解出处');
    empty.hidden = found.length > 0;
    listEl.innerHTML = '';
    found.slice(0, vocabShown).forEach(function (v) {
      var row = el('div', 'vocab-row');
      var top = el('div', 'vocab-top');
      top.appendChild(el('span', 'vocab-word', v.word));
      if (v.ipa) top.appendChild(el('span', 'vocab-ipa', '/' + v.ipa + '/'));
      if (v.tag) top.appendChild(el('span', 'vocab-tag ' + tagClass(v.tag), v.tag));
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
    headEl.appendChild(el('div', 'reader-src', m.topic + ' · 来源 ' + m.source + ' · ' + m.sdate + ' · 约 ' + m.wc + ' 词'));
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
          tr.appendChild(td1);
          tr.appendChild(el('td', null, v.main));
          tr.appendChild(el('td', null, v.syn || '—'));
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

  /* ---------- wiring ---------- */

  document.getElementById('tab-archive').addEventListener('click', function () { showView('archive'); });
  document.getElementById('tab-vocab').addEventListener('click', function () { showView('vocab'); loadVocab(); });
  document.getElementById('reader-back').addEventListener('click', function () { showView('archive'); });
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
