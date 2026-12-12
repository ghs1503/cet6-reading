/* 六级阅读精练 — 档案馆 + 内置阅读器 + 词汇汇总 + 生词本/打卡 */
(function () {
  var WEEKDAYS = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  var state = { data: [], query: '', topic: '全部' };
  var contentCache = {};
  var vocabData = null;
  var vocabQuery = '';
  var vocabSource = '全部';
  var vocabShown = 100;
  var reader = { date: null, series: 'A', idx: 0, tab: 'en', fontScale: 1 };

  /* 学习数据（localStorage） */
  var LS_WORDBOOK = 'cet6-wordbook-v1';
  var LS_READ = 'cet6-read-v1';
  var LS_CHECKIN = 'cet6-checkin-v1';
  var LS_SRS = 'cet6-srs-v1';
  var LS_THEME = 'cet6-theme-v1';
  var LS_ZHENTI = 'cet6-zhenti-v1';

  function lsLoad(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return [];
      var v = JSON.parse(raw);
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function lsLoadObj(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return {};
      var v = JSON.parse(raw);
      return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
    } catch (e) { return {}; }
  }
  function lsSave(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {}
  }

  var wordbook = lsLoad(LS_WORDBOOK);
  var readSet = lsLoad(LS_READ);
  var checkinDays = lsLoad(LS_CHECKIN);
  var srsData = lsLoadObj(LS_SRS);
  var zhentiRecords = lsLoadObj(LS_ZHENTI);
  var wordbookQuery = '';

  var editionsEl = document.getElementById('editions');
  var emptyEl = document.getElementById('empty');
  var hintEl = document.getElementById('hint');
  var viewArchive = document.getElementById('view-archive');
  var viewVocab = document.getElementById('view-vocab');
  var viewWordbook = document.getElementById('view-wordbook');
  var viewReader = document.getElementById('view-reader');
  var viewReview = document.getElementById('view-review');
  var viewQuiz = document.getElementById('view-quiz');
  var viewQuizSet = document.getElementById('view-quiz-set');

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

  /* A/B 两辑：editions 条目带 series 字段（旧数据无此字段时默认 A 辑） */
  function seriesOf(ed) { return ed && ed.series === 'B' ? 'B' : 'A'; }

  function showView(which) {
    viewArchive.hidden = which !== 'archive';
    viewVocab.hidden = which !== 'vocab';
    viewWordbook.hidden = which !== 'wordbook';
    viewReader.hidden = which !== 'reader';
    if (viewReview) viewReview.hidden = which !== 'review';
    if (viewQuiz) viewQuiz.hidden = which !== 'quiz';
    if (viewQuizSet) viewQuizSet.hidden = which !== 'quiz-set';
    var navView = which === 'reader' ? 'archive'
      : (which === 'review' ? 'wordbook' : (which === 'quiz-set' ? 'quiz' : which));
    var items = document.querySelectorAll('[data-nav-view]');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('active', items[i].getAttribute('data-nav-view') === navView);
    }
    window.scrollTo(0, 0);
  }

  /* ---------- 导航与首页门户 ----------
     导航项与模块卡片都由配置生成：以后加学科/新模块，
     只需在 NAV_ITEMS / MODULES 里加一项，顶栏、底部栏、首页同步出现。
     soon 项为占位入口：显示「即将上线」徽标，点击轻提示，不跳空白页。 */
  var NAV_ITEMS = [
    { view: 'archive', label: '档案馆', short: '档案馆', icon: '🏠' },
    { view: 'vocab', label: '词汇汇总', short: '词汇', icon: '🔤' },
    { view: 'wordbook', label: '生词本', short: '生词本', icon: '⭐', count: true },
    { view: 'quiz', label: '题库', short: '题库', icon: '📝' }
  ];

  var toastTimer = null;
  function showToast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    void t.offsetWidth; /* 触发过渡动画 */
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { t.hidden = true; }, 240);
    }, 2600);
  }

  function goView(view) {
    if (view === 'vocab') { showView('vocab'); loadVocab(); }
    else if (view === 'wordbook') { showView('wordbook'); renderWordbook(); }
    else if (view === 'quiz') { showView('quiz'); loadQuizList(); }
    else showView('archive');
  }

  function navBadges(item, parent) {
    if (item.badge) parent.appendChild(el('span', 'nav-badge', item.badge));
    if (item.count) {
      var c = el('span', 'nav-count', String(wordbook.length));
      c.setAttribute('data-nav-count', item.view);
      c.hidden = !wordbook.length;
      parent.appendChild(c);
    }
  }

  function buildNav() {
    var top = document.getElementById('top-nav');
    var bottom = document.getElementById('bottom-nav');
    NAV_ITEMS.forEach(function (item) {
      var onClick = function () {
        if (item.soon) { showToast(item.soon); return; }
        goView(item.view);
      };
      if (top) {
        var b = el('button', 'nav-item' + (item.view === 'archive' ? ' active' : ''));
        b.type = 'button';
        b.setAttribute('data-nav-view', item.view);
        b.appendChild(el('span', null, item.label));
        navBadges(item, b);
        b.addEventListener('click', onClick);
        top.appendChild(b);
      }
      if (bottom) {
        var bb = el('button', 'bottom-item' + (item.view === 'archive' ? ' active' : ''));
        bb.type = 'button';
        bb.setAttribute('data-nav-view', item.view);
        bb.appendChild(el('span', 'bottom-icon', item.icon));
        bb.appendChild(el('span', null, item.short));
        navBadges(item, bb);
        bb.addEventListener('click', onClick);
        bottom.appendChild(bb);
      }
    });
  }

  var MODULES = [
    { id: 'read', icon: '📖', name: '今日阅读', desc: '最新一期 6 篇外刊精读，点开接着读',
      numId: 'mod-read-num', num: '加载中…',
      action: function () {
        var ed = state.data.length ? state.data[0] : null;
        if (!ed) { showToast('内容加载中，稍等一下～'); return; }
        var idx = 0;
        for (var i = 0; i < ed.articles.length; i++) {
          if (!isRead(ed.date, i, seriesOf(ed))) { idx = i; break; }
        }
        openReader(ed.date, idx, seriesOf(ed));
      } },
    { id: 'quiz', icon: '📝', name: '真题题库',
      desc: '2023–2026 真题：阅读、听力判分，写作翻译附参考', num: '8 场 12 套 · 开始做题 →',
      action: function () { goView('quiz'); } },
    { id: 'vocab', icon: '🔤', name: '词汇汇总', desc: '阅读精练、B辑、Roy核心词与我的单词',
      numId: 'mod-vocab-num', num: '加载中…',
      action: function () { goView('vocab'); } },
    { id: 'review', icon: '⭐', name: '生词本复习', desc: '收藏的生词按遗忘曲线翻卡复习',
      numId: 'mod-review-num', num: '',
      action: function () { goView('wordbook'); } },
    { id: 'checkin', icon: '🔥', name: '学习打卡', desc: '读完打卡，看看连续坚持了几天',
      numId: 'mod-checkin-num', num: '',
      action: function () { goView('wordbook'); } },
    { id: 'more', icon: '✨', name: '更多学科', placeholder: true,
      desc: '数学、物理等学科正在规划中', num: '敬请期待',
      action: function () { showToast('更多学科正在规划中，以后会在这里出现～'); } }
  ];

  function buildModules() {
    var grid = document.getElementById('module-grid');
    if (!grid) return;
    MODULES.forEach(function (m) {
      var card = el('button', 'module-card mod-' + m.id +
        (m.soon ? ' is-soon' : '') + (m.placeholder ? ' is-placeholder' : ''));
      card.type = 'button';
      card.appendChild(el('span', 'module-icon', m.icon));
      var name = el('span', 'module-name');
      name.appendChild(el('span', null, m.name));
      if (m.badge) name.appendChild(el('span', 'nav-badge', m.badge));
      card.appendChild(name);
      card.appendChild(el('span', 'module-desc', m.desc));
      var num = el('span', 'module-num', m.num);
      if (m.numId) num.id = m.numId;
      card.appendChild(num);
      card.addEventListener('click', m.action);
      grid.appendChild(card);
    });
  }

  /* 首页门户数字：Hero 连续打卡 + 模块卡片关键数字，全部动态计算 */
  function renderPortal() {
    var streak = streakDays();
    var ss = document.getElementById('stat-streak');
    if (ss) ss.textContent = streak + ' 天';
    function setNum(id, text) {
      var n = document.getElementById(id);
      if (n) n.textContent = text;
    }
    var ed = state.data.length ? state.data[0] : null;
    if (ed) {
      setNum('mod-read-num',
        ed.date.slice(5).replace('-', '/') + ' 最新一期 · 已读 ' +
        readCountFor(ed.date, seriesOf(ed)) + '/' + ed.n + ' →');
    }
    if (vocabData) setNum('mod-vocab-num', '共 ' + vocabData.length + ' 词 →');
    var due = dueCountIn(wordbook);
    setNum('mod-review-num', wordbook.length
      ? ('收藏 ' + wordbook.length + ' 词' + (due ? ' · 今日到期 ' + due : '') + ' →')
      : '收藏生词后在这里复习 →');
    setNum('mod-checkin-num',
      '连续 ' + streak + ' 天 · 累计已读 ' + readSet.length + ' 篇 →');
  }

  /* ---------- 单词发音（Web Speech API） ---------- */

  var speechSupported = typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';
  var speechVoice = null;   /* 预加载并缓存的 voice，点击时同步使用，不等待 */
  var speechWarmed = false; /* 引擎是否已预热（只做一次） */

  function chooseSpeechVoice() {
    if (!speechSupported || typeof window.speechSynthesis.getVoices !== 'function') return null;
    var voices = window.speechSynthesis.getVoices() || [];
    function langOf(v) { return String(v && v.lang || '').replace(/_/g, '-').toLowerCase(); }
    function find(pred) {
      /* 同一语言档位内优先本地语音（localService），避免网络语音的加载延迟 */
      var fallback = null;
      for (var i = 0; i < voices.length; i++) {
        if (!pred(langOf(voices[i]))) continue;
        if (voices[i].localService) return voices[i];
        if (!fallback) fallback = voices[i];
      }
      return fallback;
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

  /* 首次用户交互时预热语音引擎：发一条音量 0 的极短 utterance，
     避免第一次点喇叭时引擎冷启动的停顿。只做一次；
     若当时正在朗读则跳过预热，不打断正常发音。 */
  function warmSpeech(e) {
    if (!speechSupported || speechWarmed) return;
    speechWarmed = true;
    /* 首次交互就是点喇叭时不预热：紧接着的真实朗读本身即完成引擎启动，
       避免预热 utterance 占住队列、迫使真实朗读先 cancel 造成停顿 */
    var t = e && e.target;
    if (t && typeof t.closest === 'function' && t.closest('.speak-btn')) return;
    try {
      var synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) return;
      var u = new window.SpeechSynthesisUtterance('a');
      if (speechVoice) { u.voice = speechVoice; u.lang = speechVoice.lang; }
      else u.lang = 'en-GB';
      u.volume = 0;
      u.rate = 1;
      synth.speak(u);
    } catch (e) {}
  }

  if (speechSupported) {
    /* 页面加载即预加载语音列表并缓存选定的 voice */
    chooseSpeechVoice();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', chooseSpeechVoice);
    } else {
      window.speechSynthesis.onvoiceschanged = chooseSpeechVoice;
    }
    /* 任意首次 pointerdown/click 触发预热（passive，不阻塞点击处理） */
    document.addEventListener('pointerdown', warmSpeech, { passive: true });
    document.addEventListener('click', warmSpeech, { passive: true });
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
      var synth = window.speechSynthesis;
      /* 全同步路径：不加 setTimeout/防抖，点下立即 speak。
         仅当正在朗读或队列中有待播时才 cancel——无条件 cancel 后立即 speak
         在部分浏览器（尤其安卓 Chrome）会引入明显停顿甚至吞音。 */
      if (synth.speaking || synth.pending) synth.cancel();
      if (synth.paused && typeof synth.resume === 'function') synth.resume();
      var utterance = new window.SpeechSynthesisUtterance(word);
      var voice = speechVoice || chooseSpeechVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = 'en-GB';
      }
      utterance.rate = 0.9;
      synth.speak(utterance);
      speechWarmed = true; /* 真实朗读已启动引擎，无需再预热 */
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

  function matches(a, ed) {
    var q = state.query.trim().toLowerCase();
    if (q && a.title.toLowerCase().indexOf(q) === -1 && a.topic.toLowerCase().indexOf(q) === -1) {
      /* 搜「B辑」/「A辑」时整辑匹配 */
      var label = seriesOf(ed) === 'B' ? 'b辑' : 'a辑';
      if (label.indexOf(q) === -1) return false;
    }
    if (state.topic !== '全部' && a.topic !== state.topic) return false;
    return true;
  }

  function render() {
    editionsEl.innerHTML = '';
    var shown = 0, shownArticles = 0;
    state.data.forEach(function (ed) {
      var series = seriesOf(ed);
      var arts = ed.articles.filter(function (a) { return matches(a, ed); });
      if (!arts.length) return;
      shown++;
      shownArticles += arts.length;

      var card = el('article', 'card' + (series === 'B' ? ' card-b' : ''));

      var head = el('div', 'card-head');
      head.appendChild(el('span', 'card-date', fmtDate(ed.date)));
      if (series === 'B') head.appendChild(el('span', 'badge badge-b', 'B 辑'));
      if (ed.trial) head.appendChild(el('span', 'badge', '试刊'));
      card.appendChild(head);

      var readN = readCountFor(ed.date, series);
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
        btn.addEventListener('click', function () { openReader(ed.date, idx, series); });
        var top = el('div', 'art-top');
        top.appendChild(el('span', 'tag', a.topic));
        if (a.format === 'long') top.appendChild(el('span', 'tag-long', '长篇快速阅读'));
        else if (a.wc >= 1000) top.appendChild(el('span', 'tag-long', '长文'));
        if (a.kind === 'original_inspired') top.appendChild(el('span', 'tag-original', '原创改编练习文'));
        if (isRead(ed.date, idx, series)) top.appendChild(el('span', 'tag-read', '✓ 已读'));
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

    /* 有关键词时由全文搜索区汇报结果，不再显示标题无匹配提示 */
    emptyEl.hidden = shown > 0 || !!state.query.trim();
    if (state.query.trim() || state.topic !== '全部') {
      hintEl.textContent = shown ? ('找到 ' + shown + ' 期，共 ' + shownArticles + ' 篇文章') : '';
    } else {
      var bCount = state.data.filter(function (ed) { return seriesOf(ed) === 'B'; }).length;
      hintEl.textContent = '共 ' + state.data.length + ' 期（A 辑 ' + (state.data.length - bCount) +
        ' 期 + B 辑 ' + bCount + ' 期），按日期倒序排列 · 点开文章看原文、词汇表和全文译文';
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

  var VOCAB_SOURCES = ['全部', '阅读精练', 'B辑', 'Roy核心词', '我的单词'];

  function vocabSources(v) {
    return (v.source && v.source.length) ? v.source : ['阅读精练'];
  }

  function vocabMatches(v) {
    if (vocabSource !== '全部' && vocabSources(v).indexOf(vocabSource) === -1) return false;
    var q = vocabQuery.trim().toLowerCase();
    if (!q) return true;
    return v.word.toLowerCase().indexOf(q) !== -1 ||
      v.main.toLowerCase().indexOf(q) !== -1 ||
      (v.syn && v.syn.toLowerCase().indexOf(q) !== -1);
  }

  function buildVocabChips() {
    var wrap = document.getElementById('vocab-chips');
    if (!wrap || !vocabData) return;
    wrap.innerHTML = '';
    VOCAB_SOURCES.forEach(function (s) {
      var n = s === '全部' ? vocabData.length
        : vocabData.filter(function (v) { return vocabSources(v).indexOf(s) !== -1; }).length;
      var b = el('button', 'chip' + (vocabSource === s ? ' active' : ''), s + ' ' + n);
      b.type = 'button';
      b.addEventListener('click', function () {
        vocabSource = s;
        vocabShown = 100;
        buildVocabChips();
        renderVocab();
      });
      wrap.appendChild(b);
    });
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
    hint.textContent = (vocabQuery.trim() || vocabSource !== '全部')
      ? ('找到 ' + found.length + ' 个词' + (vocabSource !== '全部' ? '（' + vocabSource + '）' : ''))
      : ('共 ' + vocabData.length + ' 个不重复单词（阅读精练 / B辑 / Roy核心词 / 我的单词）' +
        ' · 点 ☆ 收藏到生词本' + (speechSupported ? '，点喇叭听发音' : '') + '，点出处看原文');
    empty.hidden = found.length > 0;
    listEl.innerHTML = '';
    found.slice(0, vocabShown).forEach(function (v) {
      var row = el('div', 'vocab-row');
      var top = el('div', 'vocab-top');
      top.appendChild(el('span', 'vocab-word', v.word));
      if (v.ipa) top.appendChild(el('span', 'vocab-ipa', '/' + v.ipa + '/'));
      if (v.tag) top.appendChild(el('span', 'vocab-tag ' + tagClass(v.tag), v.tag));
      vocabSources(v).forEach(function (s) {
        top.appendChild(el('span', 'vocab-tag src-tag src-' +
          (s === 'Roy核心词' ? 'roy' : s === '我的单词' ? 'mine' : s === 'B辑' ? 'b' : 'reading'), s));
      });
      appendSpeakBtn(top, v.word);
      var firstFrom = (v.from && v.from.length) ? v.from[0] : null;
      top.appendChild(favBtn({
        word: v.word, ipa: v.ipa || '', meaning: v.main || '', synonym: v.syn || '',
        tag: v.tag || '',
        sourceDate: firstFrom ? firstFrom.date : '',
        sourceTitle: firstFrom ? firstFrom.title : vocabSources(v).join(' / '),
        sourceSeries: firstFrom && firstFrom.series === 'B' ? 'B' : 'A'
      }));
      row.appendChild(top);
      row.appendChild(el('div', 'vocab-main', v.main));
      if (v.syn) row.appendChild(el('div', 'vocab-syn', '同义：' + v.syn));
      if (firstFrom) {
        var src = el('div', 'vocab-src');
        var link = el('button', 'vocab-link',
          '出自 ' + firstFrom.date + (firstFrom.series === 'B' ? ' B辑' : '') +
          '《' + firstFrom.title + '》');
        link.type = 'button';
        link.addEventListener('click', function () {
          openReader(firstFrom.date,
            indexOfArticle(firstFrom.date, firstFrom.title, firstFrom.series),
            firstFrom.series === 'B' ? 'B' : 'A');
        });
        src.appendChild(link);
        if (v.from.length > 1) src.appendChild(el('span', 'vocab-more-src', ' 等 ' + v.from.length + ' 处'));
        row.appendChild(src);
      }
      listEl.appendChild(row);
    });
    moreBtn.hidden = found.length <= vocabShown;
  }

  function indexOfArticle(date, title, series) {
    var want = series === 'B' ? 'B' : 'A';
    for (var i = 0; i < state.data.length; i++) {
      if (state.data[i].date !== date || seriesOf(state.data[i]) !== want) continue;
      for (var j = 0; j < state.data[i].articles.length; j++) {
        if (state.data[i].articles[j].title === title) return j;
      }
    }
    return 0;
  }

  var vocabPromise = null;
  function ensureVocab() {
    if (vocabData) return Promise.resolve(vocabData);
    if (!vocabPromise) {
      vocabPromise = fetch('vocab.json')
        .then(function (r) { return r.json(); })
        .then(function (data) { vocabData = data; return data; })
        .catch(function (e) { vocabPromise = null; throw e; });
    }
    return vocabPromise;
  }

  function loadVocab() {
    if (vocabData) { buildVocabChips(); renderVocab(); return; }
    ensureVocab()
      .then(function () { buildVocabChips(); renderVocab(); })
      .catch(function () {
        document.getElementById('vocab-list').innerHTML = '<p class="empty">词汇加载失败，请刷新页面重试。</p>';
      });
  }

  /* ---------- 内置阅读器 ---------- */

  /* B 辑数据字段与 A 辑不同（title_en/passage_en/vocab[].phonetic 等），
     读取时在此适配成与 A 辑一致的内部结构，原始数据文件不改字段。 */
  var B_TAG_LABEL = { high_freq: '六级高频', familiar_uncommon: '熟词僻义', beyond: '超纲词' };
  function splitParas(text) {
    return String(text || '').split(/\n\s*\n/).map(function (p) { return p.trim(); })
      .filter(function (p) { return p.length > 0; });
  }
  function normalizeArticle(a, series) {
    if (series !== 'B') return a;
    return {
      topic: a.topic, title: a.title_en, source: a.source_name, sdate: a.source_date,
      wc: a.word_count, kind: a.kind, format: a.format,
      en: splitParas(a.passage_en),
      trans: splitParas(a.translation_zh),
      vocab: (a.vocab || []).map(function (v) {
        return {
          word: v.word,
          ipa: String(v.phonetic || '').replace(/^\/|\/$/g, ''),
          tag: B_TAG_LABEL[v.tag] || '',
          main: v.meaning || '',
          syn: v.synonym || '',
          other: v.other_meanings || '',
          collocation: v.collocation || '',
          pos: v.pos || ''
        };
      }),
      sentences: a.sentences || []
    };
  }

  function loadContent(date, series) {
    var s = series === 'B' ? 'B' : 'A';
    var key = s + ':' + date;
    if (contentCache[key]) return Promise.resolve(contentCache[key]);
    var path = (s === 'B' ? 'content-b/' : 'content/') + date + '.json';
    return fetch(path)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var norm = { articles: (data.articles || []).map(function (a) {
          return normalizeArticle(a, s);
        }) };
        contentCache[key] = norm;
        return norm;
      });
  }

  function openReader(date, idx, series) {
    reader.date = date;
    reader.series = series === 'B' ? 'B' : 'A';
    reader.idx = idx;
    reader.tab = 'en';
    reader.fontScale = 1;
    showView('reader');
    renderReader();
  }

  function editionMeta(date, series) {
    var want = series === 'B' ? 'B' : 'A';
    for (var i = 0; i < state.data.length; i++) {
      if (state.data[i].date === date && seriesOf(state.data[i]) === want) return state.data[i];
    }
    return null;
  }

  function renderReader() {
    var headEl = document.getElementById('reader-head');
    var tabsEl = document.getElementById('reader-tabs');
    var bodyEl = document.getElementById('reader-body');
    var navEl = document.getElementById('reader-nav');
    var meta = editionMeta(reader.date, reader.series);
    if (!meta) return;
    var m = meta.articles[reader.idx];
    headEl.innerHTML = '';
    var dateLine = el('div', 'reader-date',
      fmtDate(reader.date) + (reader.series === 'B' ? ' · B 辑' : '') +
      ' · 第 ' + (reader.idx + 1) + ' 篇');
    headEl.appendChild(dateLine);
    var h = el('h2', 'reader-title', m.title);
    headEl.appendChild(h);
    headEl.appendChild(el('div', 'reader-src', m.topic + ' · 来源 ' + m.source + ' · ' + m.sdate + ' · 约 ' + m.wc + ' 词' +
      (m.format === 'long' ? ' · 长篇快速阅读' : '') +
      (m.kind === 'original_inspired' ? ' · 原创改编练习文' : '') +
      (speechSupported ? ' · 双击英文单词可发音' : '')));
    renderCheckin();
    bodyEl.innerHTML = '<p class="empty">加载中…</p>';
    tabsEl.innerHTML = '';
    navEl.innerHTML = '';
    loadContent(reader.date, reader.series).then(function (data) {
      var a = data.articles[reader.idx];
      var hasTrans = a.trans && a.trans.length > 0;
      var hasSent = a.sentences && a.sentences.length > 0;
      if (reader.tab === 'trans' && !hasTrans) reader.tab = 'en';
      if (reader.tab === 'sent' && !hasSent) reader.tab = 'en';
      var tabs = [['en', '原文'], ['vocab', '词汇表 (' + a.vocab.length + ')']];
      if (hasTrans) tabs.push(['trans', '全文译文']);
      if (hasSent) tabs.push(['sent', '长难句 (' + a.sentences.length + ')']);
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
      } else if (reader.tab === 'sent') {
        a.sentences.forEach(function (s, i) {
          var item = el('div', 'sentence-item');
          item.appendChild(el('div', 'sentence-no', '长难句 ' + (i + 1)));
          item.appendChild(el('p', 'en-p sentence-en', s.sentence_en));
          var br = el('p', 'sentence-break');
          br.appendChild(el('span', 'sentence-label', '结构拆解'));
          br.appendChild(document.createTextNode(s.breakdown_zh || ''));
          item.appendChild(br);
          var tr = el('p', 'zh-p sentence-zh');
          tr.appendChild(el('span', 'sentence-label', '译文'));
          tr.appendChild(document.createTextNode(s.translation_zh || ''));
          item.appendChild(tr);
          bodyEl.appendChild(item);
        });
      } else {
        var table = el('table', 'vocab-table');
        a.vocab.forEach(function (v) {
          var tr = document.createElement('tr');
          var td1 = document.createElement('td');
          td1.appendChild(el('span', 'vocab-word', v.word));
          if (v.pos) td1.appendChild(el('span', 'vocab-pos', ' ' + v.pos));
          if (v.ipa) td1.appendChild(el('span', 'vocab-ipa', ' /' + v.ipa + '/'));
          if (v.tag) td1.appendChild(el('span', 'vocab-tag ' + tagClass(v.tag), v.tag));
          appendSpeakBtn(td1, v.word);
          tr.appendChild(td1);
          var tdMain = document.createElement('td');
          tdMain.appendChild(document.createTextNode(v.main));
          if (v.other) tdMain.appendChild(el('div', 'vocab-sub', '其他义：' + v.other));
          if (v.collocation) tdMain.appendChild(el('div', 'vocab-sub', '搭配：' + v.collocation));
          tr.appendChild(tdMain);
          tr.appendChild(el('td', null, v.syn || '—'));
          var tdFav = el('td', 'fav-cell');
          tdFav.appendChild(favBtn({
            word: v.word, ipa: v.ipa || '', meaning: v.main || '', synonym: v.syn || '',
            tag: v.tag || '', sourceDate: reader.date, sourceTitle: m.title,
            sourceSeries: reader.series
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
    renderPortal();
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
    var badges = document.querySelectorAll('[data-nav-count="wordbook"]');
    for (var i = 0; i < badges.length; i++) {
      badges[i].textContent = String(wordbook.length);
      badges[i].hidden = !wordbook.length;
    }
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
        var link = el('button', 'vocab-link',
          '出自 ' + e.sourceDate + (e.sourceSeries === 'B' ? ' B辑' : '') +
          '《' + (e.sourceTitle || '') + '》');
        link.type = 'button';
        link.addEventListener('click', function () {
          openReader(e.sourceDate,
            indexOfArticle(e.sourceDate, e.sourceTitle, e.sourceSeries),
            e.sourceSeries === 'B' ? 'B' : 'A');
        });
        src.appendChild(link);
        row.appendChild(src);
      }
      listEl.appendChild(row);
    });
    renderReviewButtons();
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
    renderPortal();
    updateWordbookTab();
  }

  /* ---------- 打卡 ---------- */

  /* 已读 key：A 辑沿用旧格式 date#idx（兼容已有用户数据），
     B 辑用 date-b#idx，与同日期 A 辑不冲突 */
  function readKey(date, idx, series) {
    return date + (series === 'B' ? '-b' : '') + '#' + idx;
  }
  function isRead(date, idx, series) {
    return readSet.indexOf(readKey(date, idx, series)) !== -1;
  }
  function readCountFor(date, series) {
    var n = 0, prefix = date + (series === 'B' ? '-b' : '') + '#';
    readSet.forEach(function (k) { if (k.indexOf(prefix) === 0) n++; });
    return n;
  }

  function toggleRead(date, idx, series) {
    var k = readKey(date, idx, series);
    var i = readSet.indexOf(k);
    if (i !== -1) readSet.splice(i, 1); else readSet.push(k);
    lsSave(LS_READ, readSet);
    // 打卡日同步：该日 A/B 任一辑有已读则记该日，两辑都取消完才移除
    var ci = checkinDays.indexOf(date);
    if (readCountFor(date, 'A') + readCountFor(date, 'B') > 0) {
      if (ci === -1) checkinDays.push(date);
    } else if (ci !== -1) {
      checkinDays.splice(ci, 1);
    }
    checkinDays.sort();
    lsSave(LS_CHECKIN, checkinDays);
    render();
    renderPortal();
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
    var done = isRead(reader.date, reader.idx, reader.series);
    var b = el('button', 'checkin-btn' + (done ? ' done' : ''),
      done ? '✓ 已打卡（点击取消）' : '读完打卡');
    b.type = 'button';
    b.addEventListener('click', function () {
      toggleRead(reader.date, reader.idx, reader.series);
      renderCheckin();
    });
    box.appendChild(b);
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

  /* ---------- 夜间模式 ---------- */

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  function applyTheme(t, save) {
    document.documentElement.setAttribute('data-theme', t);
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.textContent = t === 'dark' ? '☀️' : '🌙';
      btn.title = t === 'dark' ? '切换到浅色模式' : '切换到夜间模式';
      btn.setAttribute('aria-label', btn.title);
    }
    if (save) {
      try { localStorage.setItem(LS_THEME, t); } catch (e) {}
    }
  }
  function initTheme() {
    /* index.html 头部脚本已按用户选择/系统偏好预置 data-theme，这里只同步按钮图标 */
    applyTheme(currentTheme(), false);
    if (typeof window.matchMedia === 'function') {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function (e) {
        var saved = null;
        try { saved = localStorage.getItem(LS_THEME); } catch (err) {}
        if (saved !== 'dark' && saved !== 'light') applyTheme(e.matches ? 'dark' : 'light', false);
      };
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
      else if (typeof mq.addListener === 'function') mq.addListener(onChange);
    }
  }

  /* ---------- 单词卡片复习（间隔重复） ---------- */

  var SRS_INTERVALS = [1, 2, 4, 7, 15, 30]; /* 认识升一级后的间隔天数 */
  var SRS_MAX_LEVEL = SRS_INTERVALS.length;
  var REVIEW_ROUND_MAX = 20;
  var review = null; /* {source, queue, idx, flipped, answered, known, unknown, seen:{}, requeues:{}} */

  function addDaysStr(base, days) {
    var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
    return dateStr(d);
  }
  function srsKey(word) { return String(word || '').toLowerCase(); }
  function srsRecord(word) { return srsData[srsKey(word)] || null; }
  function isDueToday(word) {
    var r = srsRecord(word);
    return !!r && r.due <= dateStr(new Date());
  }
  function dueCountIn(entries) {
    var n = 0;
    entries.forEach(function (e) { if (isDueToday(e.word)) n++; });
    return n;
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* 一轮队列 = 到期词 + 未学新词，总数上限 REVIEW_ROUND_MAX */
  function buildReviewQueue(entries) {
    var today = dateStr(new Date());
    var due = [], fresh = [];
    entries.forEach(function (e) {
      var r = srsRecord(e.word);
      if (!r) fresh.push(e);
      else if (r.due <= today) due.push(e);
    });
    var queue = shuffle(due).slice(0, REVIEW_ROUND_MAX);
    if (queue.length < REVIEW_ROUND_MAX) {
      queue = queue.concat(shuffle(fresh).slice(0, REVIEW_ROUND_MAX - queue.length));
    }
    return queue;
  }

  function nextDueDate(entries) {
    var today = dateStr(new Date()), best = null;
    entries.forEach(function (e) {
      var r = srsRecord(e.word);
      if (r && r.due > today && (!best || r.due < best)) best = r.due;
    });
    return best;
  }

  function vocabToEntry(v) {
    return {
      word: v.word, ipa: v.ipa || '', meaning: v.main || '', synonym: v.syn || '',
      tag: v.tag || '',
      sourceDate: v.from && v.from[0] ? v.from[0].date : '',
      sourceTitle: v.from && v.from[0] ? v.from[0].title : '',
      sourceSeries: v.from && v.from[0] && v.from[0].series === 'B' ? 'B' : 'A'
    };
  }

  function renderReviewButtons() {
    var btn = document.getElementById('review-start');
    if (!btn) return;
    if (!wordbook.length) {
      btn.textContent = '开始复习（先收藏生词）';
    } else {
      var due = dueCountIn(wordbook);
      btn.textContent = '开始复习' + (due ? '（今日到期 ' + due + ' 词）' : '（生词本 ' + wordbook.length + ' 词）');
    }
  }

  function startReview(source) {
    if (source === 'all') {
      showView('review');
      var box = document.getElementById('review-box');
      box.innerHTML = '';
      box.appendChild(el('p', 'empty', '词汇加载中…'));
      ensureVocab().then(function (data) {
        beginReview('all', data.map(vocabToEntry));
      }).catch(function () {
        box.innerHTML = '';
        box.appendChild(el('p', 'empty', '词汇加载失败，请刷新页面重试。'));
      });
      return;
    }
    showView('review');
    beginReview('wordbook', wordbook.slice());
  }

  function beginReview(source, entries) {
    var box = document.getElementById('review-box');
    box.innerHTML = '';
    if (!entries.length) {
      var emptyBox = el('div', 'review-summary');
      emptyBox.appendChild(el('h3', null, '生词本还是空的'));
      emptyBox.appendChild(el('p', null, '先去阅读器的词汇表或词汇汇总里，点 ☆ 收藏几个生词，再回来复习。也可以直接用全部词汇复习。'));
      var btns = el('div', 'review-btns');
      var allBtn = el('button', 'review-answer review-known', '用全部词汇复习');
      allBtn.type = 'button';
      allBtn.addEventListener('click', function () { startReview('all'); });
      var backBtn = el('button', 'review-answer review-unknown', '回生词本');
      backBtn.type = 'button';
      backBtn.addEventListener('click', function () { showView('wordbook'); renderWordbook(); });
      btns.appendChild(allBtn);
      btns.appendChild(backBtn);
      emptyBox.appendChild(btns);
      box.appendChild(emptyBox);
      review = null;
      return;
    }
    var queue = buildReviewQueue(entries);
    if (!queue.length) {
      var doneBox = el('div', 'review-summary');
      doneBox.appendChild(el('h3', null, '🎉 今天的复习都完成啦'));
      var nd = nextDueDate(entries);
      doneBox.appendChild(el('p', null, nd
        ? ('这批词下次到期是 ' + nd + '，到时再来复习效果最好。')
        : '这批词都已经掌握了。'));
      var btns2 = el('div', 'review-btns');
      if (source === 'wordbook') {
        var allBtn2 = el('button', 'review-answer review-known', '用全部词汇复习');
        allBtn2.type = 'button';
        allBtn2.addEventListener('click', function () { startReview('all'); });
        btns2.appendChild(allBtn2);
      }
      var backBtn2 = el('button', 'review-answer review-unknown', '回生词本');
      backBtn2.type = 'button';
      backBtn2.addEventListener('click', function () { showView('wordbook'); renderWordbook(); });
      btns2.appendChild(backBtn2);
      doneBox.appendChild(btns2);
      box.appendChild(doneBox);
      review = null;
      return;
    }
    review = {
      source: source, entries: entries, queue: queue, idx: 0, flipped: false,
      answered: 0, known: 0, unknown: 0, seen: {}, requeues: {}
    };
    renderReviewCard();
  }

  function renderReviewCard() {
    var box = document.getElementById('review-box');
    if (!box || !review) return;
    box.innerHTML = '';
    var entry = review.queue[review.idx];
    var remain = review.queue.length - review.idx;
    box.appendChild(el('div', 'review-progress',
      '本轮已答 ' + review.answered + ' · 还剩 ' + remain + ' 张' +
      (review.source === 'all' ? ' · 全部词汇' : ' · 生词本')));
    var card = el('div', 'review-card');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', review.flipped ? '单词卡背面' : '点击翻面看释义');
    var wordLine = el('div', 'review-word', entry.word);
    card.appendChild(wordLine);
    var sub = el('div', 'review-ipa');
    if (entry.ipa) sub.appendChild(document.createTextNode('/' + entry.ipa + '/ '));
    if (entry.tag) sub.appendChild(el('span', 'vocab-tag ' + tagClass(entry.tag), entry.tag));
    appendSpeakBtn(sub, entry.word);
    card.appendChild(sub);
    if (!review.flipped) {
      card.appendChild(el('div', 'review-flip-hint', '想一想意思，点击卡片翻面'));
    } else {
      card.appendChild(el('div', 'review-meaning', entry.meaning || ''));
      if (entry.synonym) card.appendChild(el('div', 'review-syn', '同义：' + entry.synonym));
      if (entry.sourceDate) {
        card.appendChild(el('div', 'review-src',
          '出自 ' + entry.sourceDate + (entry.sourceSeries === 'B' ? ' B辑' : '') +
          '《' + (entry.sourceTitle || '') + '》'));
      }
    }
    card.addEventListener('click', function () {
      if (!review.flipped) { review.flipped = true; renderReviewCard(); }
    });
    box.appendChild(card);
    if (!review.flipped) {
      var flipBtn = el('button', 'review-flip-btn', '显示释义');
      flipBtn.type = 'button';
      flipBtn.addEventListener('click', function () {
        review.flipped = true;
        renderReviewCard();
      });
      box.appendChild(flipBtn);
    } else {
      var btns = el('div', 'review-btns');
      var noBtn = el('button', 'review-answer review-unknown', '不认识');
      noBtn.type = 'button';
      noBtn.addEventListener('click', function () { answerReview(false); });
      var yesBtn = el('button', 'review-answer review-known', '认识');
      yesBtn.type = 'button';
      yesBtn.addEventListener('click', function () { answerReview(true); });
      btns.appendChild(noBtn);
      btns.appendChild(yesBtn);
      box.appendChild(btns);
    }
  }

  function answerReview(known) {
    if (!review || !review.flipped) return;
    var entry = review.queue[review.idx];
    var key = srsKey(entry.word);
    var rec = srsData[key] || { level: 0, due: dateStr(new Date()) };
    if (known) {
      rec.level = Math.min((rec.level || 0) + 1, SRS_MAX_LEVEL);
      rec.due = addDaysStr(new Date(), SRS_INTERVALS[rec.level - 1]);
      review.known++;
    } else {
      rec.level = 0;
      rec.due = dateStr(new Date());
      review.unknown++;
      /* 不认识当天再现：排到本轮队尾，每词每轮最多重现 3 次防死循环 */
      review.requeues[key] = (review.requeues[key] || 0) + 1;
      if (review.requeues[key] <= 3) review.queue.push(entry);
    }
    srsData[key] = rec;
    lsSave(LS_SRS, srsData);
    review.seen[key] = true;
    review.answered++;
    review.idx++;
    review.flipped = false;
    if (review.idx >= review.queue.length) renderReviewSummary();
    else renderReviewCard();
  }

  function renderReviewSummary() {
    var box = document.getElementById('review-box');
    if (!box || !review) return;
    var source = review.source, entries = review.entries;
    var unique = Object.keys(review.seen).length;
    box.innerHTML = '';
    var sum = el('div', 'review-summary');
    sum.appendChild(el('h3', null, '本轮复习完成 🎉'));
    sum.appendChild(el('p', null,
      '复习了 ' + unique + ' 个词（共答 ' + review.answered + ' 次，含不认识的重现）'));
    sum.appendChild(el('p', null,
      '认识 ' + review.known + ' 次 · 不认识 ' + review.unknown + ' 次'));
    sum.appendChild(el('p', null, '认识的词已按 1/2/4/7/15/30 天间隔排好下次复习，不认识的明天还会出现。'));
    var btns = el('div', 'review-btns');
    var again = el('button', 'review-answer review-known', '再来一轮');
    again.type = 'button';
    again.addEventListener('click', function () { beginReview(source, entries); });
    var back = el('button', 'review-answer review-unknown', '回生词本');
    back.type = 'button';
    back.addEventListener('click', function () {
      review = null;
      showView('wordbook');
      renderWordbook();
    });
    btns.appendChild(again);
    btns.appendChild(back);
    sum.appendChild(btns);
    box.appendChild(sum);
    review = null;
    renderReviewButtons();
  }

  /* ---------- 全文搜索 ---------- */

  var fullIndex = null;      /* [{date, idx, title, topic, en, trans}] */
  var fullIndexPromise = null;
  var ftToken = 0;
  var ftTimer = null;

  function loadFullIndex() {
    if (fullIndex) return Promise.resolve(fullIndex);
    if (!fullIndexPromise) {
      fullIndexPromise = Promise.all(state.data.map(function (ed) {
        return loadContent(ed.date, seriesOf(ed)).then(function (data) {
          return data.articles.map(function (a, idx) {
            return {
              date: ed.date, series: seriesOf(ed), idx: idx, title: a.title, topic: a.topic,
              en: (a.en || []).join('\n'),
              trans: (a.trans || []).join('\n')
            };
          });
        }).catch(function () { return []; });
      })).then(function (parts) {
        fullIndex = [];
        parts.forEach(function (p) { fullIndex = fullIndex.concat(p); });
        return fullIndex;
      }).catch(function (e) { fullIndexPromise = null; throw e; });
    }
    return fullIndexPromise;
  }

  function snippetNode(text, q) {
    var lower = text.toLowerCase();
    var at = lower.indexOf(q);
    if (at === -1) return null;
    var start = Math.max(0, at - 40);
    var end = Math.min(text.length, at + q.length + 40);
    var span = el('span');
    if (start > 0) span.appendChild(document.createTextNode('…'));
    span.appendChild(document.createTextNode(text.slice(start, at)));
    span.appendChild(el('mark', null, text.slice(at, at + q.length)));
    span.appendChild(document.createTextNode(text.slice(at + q.length, end)));
    if (end < text.length) span.appendChild(document.createTextNode('…'));
    return span;
  }

  function runFulltextSearch(rawQuery) {
    var box = document.getElementById('fulltext-results');
    if (!box) return;
    var q = String(rawQuery || '').trim().toLowerCase();
    var token = ++ftToken;
    if (!q) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '';
    var wrap = el('div', 'ft-box');
    wrap.appendChild(el('p', 'ft-title', '全文匹配'));
    wrap.appendChild(el('div', 'ft-status',
      fullIndex ? '搜索中…' : '首次全文搜索，正在加载全部文章…'));
    box.appendChild(wrap);
    loadFullIndex().then(function (index) {
      if (token !== ftToken) return; /* 已有更新的搜索，丢弃旧结果 */
      var preferTrans = /[\u4e00-\u9fff]/.test(q);
      var hits = [];
      index.forEach(function (a) {
        var inEn = a.en.toLowerCase().indexOf(q) !== -1;
        var inTrans = a.trans.toLowerCase().indexOf(q) !== -1;
        if (!inEn && !inTrans) return;
        var useTrans = preferTrans ? inTrans : !inEn;
        hits.push({ a: a, inEn: inEn, inTrans: inTrans, useTrans: useTrans });
      });
      box.innerHTML = '';
      var wrap2 = el('div', 'ft-box');
      wrap2.appendChild(el('p', 'ft-title', '全文匹配 ' + hits.length + ' 篇'));
      if (!hits.length) {
        wrap2.appendChild(el('div', 'ft-status',
          '全文里没有找到「' + rawQuery.trim() + '」，换个关键词试试～'));
      }
      hits.slice(0, 30).forEach(function (h) {
        var item = el('button', 'ft-item');
        item.type = 'button';
        var top = el('div', 'ft-item-top');
        top.appendChild(el('span', 'ft-date', h.a.date));
        if (h.a.series === 'B') top.appendChild(el('span', 'badge badge-b', 'B 辑'));
        top.appendChild(el('span', 'tag', h.a.topic));
        top.appendChild(el('span', 'ft-art-title', h.a.title));
        top.appendChild(el('span', 'ft-where',
          h.inEn && h.inTrans ? '原文+译文' : (h.useTrans ? '译文' : '原文')));
        item.appendChild(top);
        var snip = el('div', 'ft-snippet');
        var node = snippetNode(h.useTrans ? h.a.trans : h.a.en, q);
        if (node) snip.appendChild(node);
        item.appendChild(snip);
        item.addEventListener('click', function () { openReader(h.a.date, h.a.idx, h.a.series); });
        wrap2.appendChild(item);
      });
      if (hits.length > 30) {
        wrap2.appendChild(el('div', 'ft-status', '只显示前 30 篇，关键词再具体一点能缩小范围。'));
      }
      box.appendChild(wrap2);
    }).catch(function () {
      if (token !== ftToken) return;
      box.innerHTML = '';
      var wrap3 = el('div', 'ft-box');
      wrap3.appendChild(el('p', 'ft-title', '全文匹配'));
      wrap3.appendChild(el('div', 'ft-status', '全文加载失败，请刷新页面重试。'));
      box.appendChild(wrap3);
    });
  }

  function scheduleFulltextSearch(q) {
    if (ftTimer) clearTimeout(ftTimer);
    ftTimer = setTimeout(function () { runFulltextSearch(q); }, 300);
  }

  /* ---------- 真题题库 ---------- */
  var zhentiIndex = null;
  var zhentiIndexPromise = null;
  var quizCurrent = null;
  var quizSection = 'writing';
  var quizAnswers = {};
  var quizSubmitted = {};
  var quizActiveBlank = null;
  var QUIZ_LABELS = {
    writing: '写作', listening: '听力', cloze: '选词填空',
    matching: '长篇阅读', careful: '仔细阅读', translation: '翻译'
  };

  function quizRecordText(setId) {
    var rec = zhentiRecords[setId] || {};
    var parts = [];
    ['listening', 'cloze', 'matching', 'careful'].forEach(function (sec) {
      if (rec[sec]) parts.push(QUIZ_LABELS[sec] + ' ' + rec[sec].score + '/' + rec[sec].total);
    });
    return parts.length ? ('已做 · ' + parts.join(' · ')) : '未做';
  }

  function loadQuizList() {
    var list = document.getElementById('quiz-list');
    if (!list) return;
    if (zhentiIndex) { renderQuizList(); return; }
    if (!zhentiIndexPromise) {
      zhentiIndexPromise = fetch('zhenti/index.json')
        .then(function (r) { if (!r.ok) throw new Error('load'); return r.json(); })
        .then(function (data) { zhentiIndex = data; return data; })
        .catch(function (e) { zhentiIndexPromise = null; throw e; });
    }
    zhentiIndexPromise.then(renderQuizList).catch(function () {
      list.innerHTML = '';
      list.appendChild(el('p', 'empty', '题库加载失败，请刷新页面重试。'));
    });
  }

  function renderQuizList() {
    var list = document.getElementById('quiz-list');
    if (!list || !zhentiIndex) return;
    list.innerHTML = '';
    zhentiIndex.exams.forEach(function (exam) {
      var card = el('article', 'card quiz-exam-card');
      var head = el('div', 'card-head');
      head.appendChild(el('span', 'card-date', exam.label));
      head.appendChild(el('span', 'badge', exam.sets.length + ' 套'));
      card.appendChild(head);
      var wrap = el('div', 'quiz-set-list');
      exam.sets.forEach(function (meta) {
        var btn = el('button', 'quiz-set-btn');
        btn.type = 'button';
        btn.setAttribute('data-quiz-set', meta.id);
        var top = el('span', 'quiz-set-top');
        top.appendChild(el('span', 'quiz-set-name', meta.label));
        top.appendChild(el('span', 'tag', meta.hasListening ? '含听力' : '阅读/写作/翻译'));
        btn.appendChild(top);
        btn.appendChild(el('span', 'quiz-set-note', meta.sourceNote || ''));
        var rec = el('span', 'quiz-record', quizRecordText(meta.id));
        if (quizRecordText(meta.id) !== '未做') rec.classList.add('done');
        btn.appendChild(rec);
        if (meta.answerGaps && meta.answerGaps.length) {
          btn.appendChild(el('span', 'quiz-gap', meta.answerGaps.join('；')));
        }
        btn.addEventListener('click', function () { openQuizSet(meta); });
        wrap.appendChild(btn);
      });
      card.appendChild(wrap);
      list.appendChild(card);
    });
  }

  function openQuizSet(meta) {
    showView('quiz-set');
    var head = document.getElementById('quiz-set-head');
    var tabs = document.getElementById('quiz-tabs');
    var body = document.getElementById('quiz-body');
    head.innerHTML = '';
    tabs.innerHTML = '';
    body.innerHTML = '';
    body.appendChild(el('p', 'empty', '试卷加载中…'));
    fetch(meta.file)
      .then(function (r) { if (!r.ok) throw new Error('load'); return r.json(); })
      .then(function (data) {
        quizCurrent = data;
        quizSection = 'writing';
        quizAnswers = { listening: {}, cloze: {}, matching: {}, careful: {} };
        quizSubmitted = {};
        quizActiveBlank = null;
        renderQuizSet();
      })
      .catch(function () {
        body.innerHTML = '';
        body.appendChild(el('p', 'empty', '试卷加载失败，请返回题库重试。'));
      });
  }

  function renderQuizSet() {
    if (!quizCurrent) return;
    var head = document.getElementById('quiz-set-head');
    head.innerHTML = '';
    head.appendChild(el('div', 'reader-date', '大学英语六级真题'));
    head.appendChild(el('h2', 'reader-title', quizCurrent.examLabel + ' · ' + quizCurrent.setLabel));
    if (quizCurrent.sourceNote) head.appendChild(el('p', 'reader-src', quizCurrent.sourceNote));
    if (quizCurrent.answerGaps && quizCurrent.answerGaps.length) {
      head.appendChild(el('p', 'quiz-gap', quizCurrent.answerGaps.join('；')));
    }
    var tabs = document.getElementById('quiz-tabs');
    tabs.innerHTML = '';
    quizCurrent.parts.forEach(function (part) {
      var b = el('button', 'rtab' + (part === quizSection ? ' active' : ''), QUIZ_LABELS[part]);
      b.type = 'button';
      b.setAttribute('data-quiz-section', part);
      b.addEventListener('click', function () {
        quizSection = part;
        renderQuizSet();
      });
      tabs.appendChild(b);
    });
    renderQuizBody(false);
  }

  function quizAppendParas(parent, text, cls) {
    splitParas(text).forEach(function (p) { parent.appendChild(el('p', cls || 'en-p', p)); });
  }

  function quizCorrectMap(section) {
    var map = {};
    if (!quizCurrent) return map;
    if (section === 'listening' && quizCurrent.listening) {
      quizCurrent.listening.questions.forEach(function (q) { map[q.no] = q.answer; });
    } else if (section === 'cloze') {
      map = quizCurrent.reading.cloze.answers || {};
    } else if (section === 'matching') {
      map = quizCurrent.reading.matching.answers || {};
    } else if (section === 'careful') {
      quizCurrent.reading.careful.forEach(function (passage) {
        passage.questions.forEach(function (q) { map[q.no] = q.answer; });
      });
    }
    return map;
  }

  function quizResult(section) {
    var correct = quizCorrectMap(section);
    var answers = quizAnswers[section] || {};
    var total = Object.keys(correct).length;
    var answered = 0, score = 0;
    Object.keys(correct).forEach(function (no) {
      if (answers[no]) answered++;
      if (correct[no] && answers[no] === correct[no]) score++;
    });
    return { score: score, total: total, answered: answered, correct: correct };
  }

  function quizSubmitBar(parent, section) {
    var bar = el('div', 'quiz-submit-bar');
    var result = quizResult(section);
    if (quizSubmitted[section]) {
      bar.appendChild(el('span', 'quiz-score', '本节得分 ' + result.score + '/' + result.total));
      var redo = el('button', 'wb-btn', '重做');
      redo.type = 'button';
      redo.addEventListener('click', function () {
        quizAnswers[section] = {};
        quizSubmitted[section] = false;
        quizActiveBlank = null;
        if (zhentiRecords[quizCurrent.id]) {
          delete zhentiRecords[quizCurrent.id][section];
          lsSave(LS_ZHENTI, zhentiRecords);
        }
        renderQuizBody(true);
      });
      bar.appendChild(redo);
    } else {
      var submit = el('button', 'checkin-btn quiz-submit', '提交判分');
      submit.type = 'button';
      submit.addEventListener('click', function () {
        var now = quizResult(section);
        var missing = now.total - now.answered;
        if (missing > 0 && typeof window.confirm === 'function' &&
            !window.confirm('还有 ' + missing + ' 题未答，确定提交吗？')) return;
        quizSubmitted[section] = true;
        if (!zhentiRecords[quizCurrent.id]) zhentiRecords[quizCurrent.id] = {};
        zhentiRecords[quizCurrent.id][section] = {
          score: now.score, total: now.total, at: new Date().toISOString()
        };
        lsSave(LS_ZHENTI, zhentiRecords);
        renderQuizBody(true);
      });
      bar.appendChild(submit);
      bar.appendChild(el('span', 'quiz-progress', '已答 ' + result.answered + '/' + result.total));
    }
    parent.appendChild(bar);
  }

  function quizFeedback(parent, section, no) {
    if (!quizSubmitted[section]) return;
    var correct = quizCorrectMap(section)[no];
    var mine = (quizAnswers[section] || {})[no];
    var text, cls;
    if (!correct) { text = '答案待补'; cls = 'quiz-feedback pending'; }
    else if (mine === correct) { text = '✓ 回答正确'; cls = 'quiz-feedback correct'; }
    else { text = '✗ 正确答案：' + correct; cls = 'quiz-feedback wrong'; }
    parent.appendChild(el('p', cls, text));
  }

  function renderQuizChoice(parent, section, q, stemText) {
    var box = el('div', 'quiz-question');
    box.appendChild(el('p', 'quiz-stem', q.no + '. ' + (stemText || '')));
    var opts = el('div', 'quiz-options');
    Object.keys(q.options).sort().forEach(function (letter) {
      var b = el('button', 'quiz-option');
      b.type = 'button';
      b.setAttribute('data-quiz-option', section + '-' + q.no + '-' + letter);
      b.appendChild(el('span', 'quiz-option-letter', letter));
      b.appendChild(el('span', null, q.options[letter]));
      var mine = (quizAnswers[section] || {})[q.no];
      if (mine === letter) b.classList.add('selected');
      if (quizSubmitted[section]) {
        b.disabled = true;
        if (q.answer === letter) b.classList.add('correct');
        else if (mine === letter) b.classList.add('wrong');
      }
      b.addEventListener('click', function () {
        if (quizSubmitted[section]) return;
        quizAnswers[section][q.no] = letter;
        renderQuizBody(true);
      });
      opts.appendChild(b);
    });
    box.appendChild(opts);
    quizFeedback(box, section, q.no);
    parent.appendChild(box);
  }

  function renderQuizReference(parent, item, kind) {
    var isWriting = kind === 'writing';
    var reference = isWriting ? item.sample : item.reference;
    var url = isWriting ? item.sampleUrl : item.referenceUrl;
    var label = isWriting ? '参考范文' : '参考译文';
    if (reference) {
      var box = el('div', 'quiz-reference');
      box.hidden = true;
      quizAppendParas(box, reference, isWriting ? 'en-p' : 'en-p');
      var btn = el('button', 'wb-btn quiz-ref-btn', '查看' + label);
      btn.type = 'button';
      btn.addEventListener('click', function () {
        box.hidden = !box.hidden;
        btn.textContent = box.hidden ? ('查看' + label) : ('收起' + label);
      });
      parent.appendChild(btn);
      parent.appendChild(box);
    } else if (url) {
      var link = el('a', 'wb-btn quiz-ref-link', '查看' + label + '（懒笔记）');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      parent.appendChild(link);
    } else {
      parent.appendChild(el('p', 'quiz-gap', label + '待补'));
    }
  }

  function renderQuizWriting(parent, kind) {
    var items = quizCurrent[kind].items || [];
    items.forEach(function (item, idx) {
      var card = el('article', 'card quiz-paper-card');
      card.appendChild(el('h3', 'quiz-card-title',
        item.label || (kind === 'writing' ? '写作题' : '翻译题') +
        (items.length > 1 ? ' ' + (idx + 1) : '')));
      quizAppendParas(card, item.prompt, kind === 'writing' ? 'en-p' : 'zh-p');
      renderQuizReference(card, item, kind);
      parent.appendChild(card);
    });
  }

  function renderQuizListening(parent) {
    var data = quizCurrent.listening;
    var card = el('article', 'card quiz-paper-card');
    card.appendChild(el('h3', 'quiz-card-title', '听力理解（25 题）'));
    if (data.sharedWithSet) {
      card.appendChild(el('p', 'hint', '本套听力与第' + data.sharedWithSet + '套共用。'));
    }
    if (data.audioUrl) {
      var link = el('a', 'pdf-btn quiz-audio-btn', '▶ 去懒笔记听听力音频');
      link.href = data.audioUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      card.appendChild(link);
      card.appendChild(el('p', 'hint', '音频在懒笔记外部站点播放，进站后按考期/套次选择；听完回到这里作答。'));
    }
    parent.appendChild(card);
    data.questions.forEach(function (q) { renderQuizChoice(parent, 'listening', q, ''); });
    quizSubmitBar(parent, 'listening');
  }

  function renderQuizCloze(parent) {
    var data = quizCurrent.reading.cloze;
    var submitted = !!quizSubmitted.cloze;
    parent.appendChild(el('p', 'hint quiz-instruction',
      '先点正文中的空号，再点下方词库选词填入；已用词会置灰，再点已填的词可取消。'));
    var card = el('article', 'card quiz-paper-card quiz-passage');
    splitParas(data.passage).forEach(function (para) {
      var p = el('p', 'en-p');
      var re = /__\((2[6-9]|3[0-5])\)__|\((2[6-9]|3[0-5])\)/g;
      var last = 0, m;
      while ((m = re.exec(para)) !== null) {
        if (m.index > last) p.appendChild(document.createTextNode(para.slice(last, m.index)));
        (function (no) {
          var mine = quizAnswers.cloze[no];
          var b = el('button', 'quiz-blank');
          b.type = 'button';
          b.setAttribute('data-quiz-blank', String(no));
          b.textContent = mine ? (no + ' ' + mine + '. ' + data.options[mine]) : ('(' + no + ') ______');
          if (quizActiveBlank === no) b.classList.add('active');
          if (submitted) {
            b.disabled = true;
            if (!data.answers[no]) b.classList.add('pending');
            else b.classList.add(mine === data.answers[no] ? 'correct' : 'wrong');
          }
          b.addEventListener('click', function () {
            quizActiveBlank = no;
            renderQuizBody(true);
          });
          p.appendChild(b);
        })(m[1] || m[2]);
        last = m.index + m[0].length;
      }
      if (last < para.length) p.appendChild(document.createTextNode(para.slice(last)));
      card.appendChild(p);
    });
    parent.appendChild(card);

    var bank = el('div', 'quiz-word-bank');
    var usedBy = {};
    Object.keys(quizAnswers.cloze).forEach(function (no) { usedBy[quizAnswers.cloze[no]] = no; });
    Object.keys(data.options).sort().forEach(function (letter) {
      var b = el('button', 'quiz-word');
      b.type = 'button';
      b.setAttribute('data-quiz-word', letter);
      b.appendChild(el('span', 'quiz-option-letter', letter));
      b.appendChild(el('span', null, data.options[letter]));
      var owner = usedBy[letter];
      if (owner) b.classList.add('used');
      if (submitted || (owner && owner !== quizActiveBlank)) b.disabled = true;
      b.addEventListener('click', function () {
        var target = quizActiveBlank;
        if (!target) {
          for (var no = 26; no <= 35; no++) {
            if (!quizAnswers.cloze[String(no)]) { target = String(no); break; }
          }
        }
        if (!target) return;
        if (quizAnswers.cloze[target] === letter) {
          delete quizAnswers.cloze[target];
          quizActiveBlank = target;
        } else {
          quizAnswers.cloze[target] = letter;
          quizActiveBlank = null;
          for (var n = 26; n <= 35; n++) {
            if (!quizAnswers.cloze[String(n)]) { quizActiveBlank = String(n); break; }
          }
        }
        renderQuizBody(true);
      });
      bank.appendChild(b);
    });
    parent.appendChild(bank);
    if (submitted) {
      var fb = el('div', 'quiz-answer-list');
      Object.keys(data.answers).sort().forEach(function (no) {
        var ans = data.answers[no];
        var line = el('p', 'quiz-feedback ' + (!ans ? 'pending' :
          (quizAnswers.cloze[no] === ans ? 'correct' : 'wrong')),
          no + '. ' + (ans ? (ans + '. ' + data.options[ans]) : '答案待补'));
        fb.appendChild(line);
      });
      parent.appendChild(fb);
    }
    quizSubmitBar(parent, 'cloze');
  }

  function renderQuizMatching(parent) {
    var data = quizCurrent.reading.matching;
    var card = el('article', 'card quiz-paper-card quiz-passage');
    quizAppendParas(card, data.passage, 'en-p');
    parent.appendChild(card);
    var letters = [];
    data.passage.split('\n').forEach(function (line) {
      var m = line.trim().match(/^\[?([A-O])[\]\)]/);
      if (m && letters.indexOf(m[1]) === -1) letters.push(m[1]);
    });
    if (!letters.length) letters = 'ABCDEFGHIJKLMNO'.split('');
    data.statements.forEach(function (s) {
      var box = el('div', 'quiz-question');
      box.appendChild(el('p', 'quiz-stem', s.no + '. ' + s.text));
      var row = el('div', 'quiz-match-row');
      row.appendChild(el('span', null, '所在段落：'));
      var select = el('select', 'quiz-select');
      select.setAttribute('aria-label', '第' + s.no + '题所在段落');
      select.setAttribute('data-quiz-match', String(s.no));
      var blank = el('option', null, '请选择');
      blank.value = '';
      select.appendChild(blank);
      letters.forEach(function (letter) {
        var opt = el('option', null, letter);
        opt.value = letter;
        select.appendChild(opt);
      });
      select.value = quizAnswers.matching[s.no] || '';
      select.disabled = !!quizSubmitted.matching;
      select.addEventListener('change', function () {
        if (select.value) quizAnswers.matching[s.no] = select.value;
        else delete quizAnswers.matching[s.no];
        renderQuizBody(true);
      });
      row.appendChild(select);
      box.appendChild(row);
      quizFeedback(box, 'matching', s.no);
      parent.appendChild(box);
    });
    quizSubmitBar(parent, 'matching');
  }

  function renderQuizCareful(parent) {
    quizCurrent.reading.careful.forEach(function (passage, idx) {
      var card = el('article', 'card quiz-paper-card quiz-passage');
      card.appendChild(el('h3', 'quiz-card-title', 'Passage ' + (idx + 1)));
      quizAppendParas(card, passage.passage, 'en-p');
      parent.appendChild(card);
      passage.questions.forEach(function (q) {
        renderQuizChoice(parent, 'careful', q, q.stem);
      });
    });
    quizSubmitBar(parent, 'careful');
  }

  function renderQuizBody(preserveScroll) {
    if (!quizCurrent) return;
    var y = preserveScroll && typeof window.scrollY === 'number' ? window.scrollY : 0;
    var body = document.getElementById('quiz-body');
    body.innerHTML = '';
    if (quizSection === 'writing') renderQuizWriting(body, 'writing');
    else if (quizSection === 'translation') renderQuizWriting(body, 'translation');
    else if (quizSection === 'listening') renderQuizListening(body);
    else if (quizSection === 'cloze') renderQuizCloze(body);
    else if (quizSection === 'matching') renderQuizMatching(body);
    else if (quizSection === 'careful') renderQuizCareful(body);
    if (preserveScroll && typeof window.scrollTo === 'function') window.scrollTo(0, y);
  }


  /* ---------- wiring ---------- */

  buildNav();
  buildModules();
  document.getElementById('brand').addEventListener('click', function () { showView('archive'); });
  document.getElementById('wordbook-search').addEventListener('input', function (e) {
    wordbookQuery = e.target.value;
    renderWordbook();
  });
  document.getElementById('wordbook-export').addEventListener('click', exportWordbook);
  document.getElementById('wordbook-clear').addEventListener('click', clearWordbook);
  renderPortal();
  updateWordbookTab();
  renderWordbook();
  document.getElementById('reader-back').addEventListener('click', function () { showView('archive'); });
  var quizBack = document.getElementById('quiz-back');
  if (quizBack) quizBack.addEventListener('click', function () { goView('quiz'); });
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
    scheduleFulltextSearch(state.query);
  });
  var themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
    });
  }
  initTheme();
  document.getElementById('review-start').addEventListener('click', function () { startReview('wordbook'); });
  document.getElementById('review-start-all').addEventListener('click', function () { startReview('all'); });
  document.getElementById('review-back').addEventListener('click', function () {
    review = null;
    showView('wordbook');
    renderWordbook();
  });
  document.addEventListener('keydown', function (e) {
    if (!review || !viewReview || viewReview.hidden) return;
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      if (!review.flipped) { review.flipped = true; renderReviewCard(); }
    } else if (e.key === 'ArrowRight') {
      if (review.flipped) answerReview(true);
    } else if (e.key === 'ArrowLeft') {
      if (review.flipped) answerReview(false);
    }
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
      /* 词汇总量以 vocab.json 不重复词数为准（含 Roy核心词 / 我的单词） */
      ensureVocab().then(function (vdata) {
        document.getElementById('stat-vocab').textContent = vdata.length;
        renderPortal();
      }).catch(function () {});
      buildChips();
      render();
      renderPortal();
    })
    .catch(function () {
      editionsEl.innerHTML = '<p class="empty">数据加载失败，请刷新页面重试。</p>';
    });
})();
