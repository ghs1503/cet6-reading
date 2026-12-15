/* 小柒站点增强层（2026-12-16）
   B站前后端实战要点 -> 静态站落地：
   前端：结构-样式-交互闭环、语义化地标、键盘可达、原生 JS 不上框架
   后端思维：接口契约（统一超时/异常提示）、参数校验（表单统一校验提示）
   全栈：先上线再优化——本层渐进增强，任一环节失败不影响页面原有功能 */
(function () {
  'use strict';
  if (window.__xqEnhance) return; window.__xqEnhance = true;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  /* ---------- 统一提示 toast ---------- */
  var toastBox;
  function toast(msg, type) {
    try {
      if (!toastBox) {
        toastBox = document.createElement('div');
        toastBox.className = 'xq-toasts';
        toastBox.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastBox);
      }
      var t = document.createElement('div');
      t.className = 'xq-toast' + (type ? ' ' + type : '');
      t.textContent = msg;
      toastBox.appendChild(t);
      requestAnimationFrame(function () { t.classList.add('in'); });
      setTimeout(function () {
        t.classList.remove('in');
        setTimeout(function () { t.remove(); }, 300);
      }, 3400);
    } catch (e) { /* 提示失败不影响主流程 */ }
  }
  window.XQ = window.XQ || {}; window.XQ.toast = toast;

  /* alert 统一改 toast（非阻塞）；番茄钟等强提醒保留原生弹窗 */
  var nativeAlert = window.alert;
  window.alert = function (msg) {
    msg = String(msg == null ? '' : msg);
    if (/时间到|提醒/.test(msg)) return nativeAlert(msg);
    var err = /请|不能|必须|不对|失败|不支持|错误|小于|晚于|留空|没解析|未授权/.test(msg);
    toast(msg, err ? 'err' : 'ok');
  };

  /* ---------- 接口契约：统一加载状态 + 超时 + 异常提示 ---------- */
  var bar, pending = 0, lastErrAt = 0;
  function progress(delta) {
    pending = Math.max(0, pending + delta);
    if (!bar) { bar = document.createElement('div'); bar.className = 'xq-progress'; document.body.appendChild(bar); }
    if (pending > 0) { bar.className = 'xq-progress on'; document.body.setAttribute('aria-busy', 'true'); }
    else {
      bar.className = 'xq-progress done'; document.body.removeAttribute('aria-busy');
      setTimeout(function () { if (!pending) bar.className = 'xq-progress'; }, 350);
    }
  }
  if (window.fetch) {
    var nativeFetch = window.fetch;
    window.fetch = function (input, init) {
      init = init || {};
      var ctrl, timer;
      if (!init.signal && window.AbortController) {
        ctrl = new AbortController(); init.signal = ctrl.signal;
        timer = setTimeout(function () { ctrl.abort(); }, 20000); /* 统一 20s 超时 */
      }
      progress(1);
      return nativeFetch(input, init).then(function (r) {
        clearTimeout(timer); progress(-1); return r;
      }, function (e) {
        clearTimeout(timer); progress(-1);
        var now = Date.now();
        if (now - lastErrAt > 30000) { /* 轮询类页面失败不刷屏 */
          lastErrAt = now;
          toast(e && e.name === 'AbortError' ? '请求超时，请检查网络后重试' : '网络请求失败，请检查网络后重试', 'err');
        }
        throw e;
      });
    };
  }

  /* ---------- 语义化地标 + 跳过链接 ---------- */
  function landmarks() {
    var main = $('main') || $('.wrap') || $('.container') || $('body > div');
    if (main && !main.id) main.id = 'xq-main';
    if (main && main.tagName !== 'MAIN' && !main.getAttribute('role')) main.setAttribute('role', 'main');
    if (main && !$('.xq-skip')) {
      var skip = document.createElement('a');
      skip.className = 'xq-skip'; skip.href = '#' + main.id; skip.textContent = '跳到主要内容';
      document.body.insertBefore(skip, document.body.firstChild);
    }
    $$('section').forEach(function (sec, i) {
      var h = $('h2,h3', sec);
      if (h && !sec.getAttribute('aria-labelledby')) {
        if (!h.id) h.id = 'xq-sec-' + i;
        sec.setAttribute('aria-labelledby', h.id);
      }
    });
    $$('img:not([loading])').forEach(function (img) { /* 图片懒加载 */
      img.loading = 'lazy'; img.decoding = 'async';
      if (!img.alt) img.alt = '';
    });
  }

  /* ---------- 键盘可达：可点 div 卡片可聚焦、回车/空格触发 ---------- */
  function keyboardCards(root) {
    $$('.card', root).forEach(function (c) {
      if (c.tagName === 'A' || c.tagName === 'BUTTON' || c.dataset.xqKb) return;
      c.dataset.xqKb = '1';
      c.setAttribute('tabindex', '0');
      if (!c.getAttribute('role')) c.setAttribute('role', 'button');
      c.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); c.click(); }
      });
    });
  }

  /* ---------- 表单参数校验：统一行内提示 ---------- */
  function validateField(el) {
    var v = (el.value || '').trim(), msg = '';
    if (v && el.type === 'number') {
      var n = Number(v);
      if (isNaN(n)) msg = '请输入数字';
      else if (el.min !== '' && n < Number(el.min)) msg = '不能小于 ' + el.min;
      else if (el.max !== '' && n > Number(el.max)) msg = '不能大于 ' + el.max;
    } else if (v && el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) msg = '邮箱格式不正确';
    else if (v && el.type === 'tel' && !/^[+\d][\d\s-]{5,}$/.test(v)) msg = '电话格式不正确';
    var err = el.parentNode && el.parentNode.querySelector(':scope > .xq-field-err');
    if (msg) {
      el.setAttribute('aria-invalid', 'true');
      if (!err) {
        err = document.createElement('span');
        err.className = 'xq-field-err'; err.setAttribute('role', 'alert');
        el.parentNode.appendChild(err);
      }
      err.textContent = msg;
    } else {
      el.removeAttribute('aria-invalid');
      if (err) err.remove();
    }
    return !msg;
  }
  function forms() {
    $$('input[type="number"],input[type="email"],input[type="tel"]').forEach(function (el) {
      el.addEventListener('blur', function () { validateField(el); });
      el.addEventListener('input', function () {
        if (el.getAttribute('aria-invalid')) validateField(el);
      });
    });
  }

  /* ---------- 列表搜索：卡片多的首页注入搜索框 + 空状态 ---------- */
  function cardSearch() {
    var cards = $$('a.card, .cards .card');
    if (cards.length < 8 || $('.xq-search')) return;
    var header = $('header') || $('h1');
    if (!header) return;
    var box = document.createElement('div');
    box.className = 'xq-search';
    box.innerHTML = '<span aria-hidden="true">🔍</span>' +
      '<label class="xq-sr" for="xq-search-input">搜索功能</label>' +
      '<input id="xq-search-input" type="search" placeholder="搜索功能…（按 / 快速聚焦）" autocomplete="off">';
    header.parentNode.insertBefore(box, header.nextSibling);
    var empty = document.createElement('p');
    empty.className = 'xq-empty'; empty.style.display = 'none';
    empty.textContent = '没有找到匹配的功能，换个关键词试试。';
    box.parentNode.insertBefore(empty, box.nextSibling);
    var input = $('#xq-search-input', box);
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase(), shown = 0;
      cards.forEach(function (c) {
        var hit = !q || c.textContent.toLowerCase().indexOf(q) > -1;
        c.style.display = hit ? '' : 'none';
        if (hit) shown++;
      });
      $$('section').forEach(function (sec) { /* 整组无命中则隐藏组标题 */
        var any = $$('a.card', sec).some(function (c) { return c.style.display !== 'none'; });
        if ($$('a.card', sec).length) sec.style.display = any ? '' : 'none';
      });
      empty.style.display = shown ? 'none' : '';
    });
    document.addEventListener('keydown', function (ev) {
      var tag = (document.activeElement || {}).tagName;
      if (ev.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') { ev.preventDefault(); input.focus(); }
      if (ev.key === 'Escape' && document.activeElement === input) {
        input.value = ''; input.dispatchEvent(new Event('input')); input.blur();
      }
    });
  }

  function init() {
    try { landmarks(); } catch (e) {}
    try { keyboardCards(document); } catch (e) {}
    try { forms(); } catch (e) {}
    try { cardSearch(); } catch (e) {}
    /* 棋类卡片是 JS 后渲染的，监听补键盘支持 */
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { keyboardCards(document); });
      mo.observe(document.body, { childList: true, subtree: true });
      setTimeout(function () { mo.disconnect(); }, 15000);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
