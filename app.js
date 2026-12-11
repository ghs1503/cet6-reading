/* 六级阅读精练 — renders edition cards from editions.json */
(function () {
  var WEEKDAYS = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  var state = { data: [], query: '', topic: '全部' };
  var editionsEl = document.getElementById('editions');
  var emptyEl = document.getElementById('empty');
  var hintEl = document.getElementById('hint');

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
        var li = document.createElement('li');
        var top = el('div', 'art-top');
        top.appendChild(el('span', 'tag', a.topic));
        if (a.wc >= 1000) top.appendChild(el('span', 'tag-long', '长文'));
        top.appendChild(el('span', 'art-title', a.title));
        li.appendChild(top);
        li.appendChild(el('div', 'art-src', a.source + ' · ' + a.sdate + ' · 约 ' + a.wc + ' 词'));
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
      hintEl.textContent = '共 ' + state.data.length + ' 期，按日期倒序排列';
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

  document.getElementById('search').addEventListener('input', function (e) {
    state.query = e.target.value;
    render();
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
