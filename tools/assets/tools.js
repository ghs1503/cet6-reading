/* 实用在线工具站 - 公共函数与纯逻辑（全部本地运行，不发送任何数据） */
(function (global) {
  'use strict';

  /* ---------- 纯逻辑（可单测） ---------- */

  function formatBytes(n) {
    if (!isFinite(n) || n < 0) return '-';
    if (n < 1024) return n + ' B';
    var units = ['KB', 'MB', 'GB'];
    var v = n / 1024, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2) + ' ' + units[i];
  }

  function countText(text) {
    text = String(text == null ? '' : text);
    var chars = text.length;
    var noSpace = text.replace(/\s/g, '').length;
    var chinese = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    var words = (text.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) || []).length;
    var numbers = (text.match(/\d+(?:\.\d+)?/g) || []).length;
    var lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
    var paragraphs = text.trim() === '' ? 0 :
      text.split(/\r\n|\r|\n/).filter(function (l) { return l.trim() !== ''; }).length;
    var sentences = (text.match(/[^。！？.!?…]+[。！？.!?…]+/g) || []).length;
    return { chars: chars, noSpace: noSpace, chinese: chinese, words: words,
             numbers: numbers, lines: lines, paragraphs: paragraphs, sentences: sentences };
  }

  function parseJSONWithError(text) {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch (e) {
      var msg = e.message || String(e);
      var pos = null, line = null, col = null;
      var m = /position\s+(\d+)/i.exec(msg);
      if (m) {
        pos = parseInt(m[1], 10);
        var before = String(text).slice(0, pos);
        line = before.split('\n').length;
        col = pos - before.lastIndexOf('\n');
      }
      var lc = /line\s+(\d+)\s+column\s+(\d+)/i.exec(msg);
      if (lc) { line = parseInt(lc[1], 10); col = parseInt(lc[2], 10); }
      return { ok: false, error: msg, position: pos, line: line, column: col };
    }
  }
  function formatJSON(text, indent) {
    var r = parseJSONWithError(text);
    if (!r.ok) return r;
    return { ok: true, text: JSON.stringify(r.value, null, indent == null ? 2 : indent) };
  }
  function minifyJSON(text) {
    var r = parseJSONWithError(text);
    if (!r.ok) return r;
    return { ok: true, text: JSON.stringify(r.value) };
  }

  /* 时间戳：自动识别秒/毫秒（绝对值 < 1e12 视为秒） */
  function timestampToDate(ts) {
    var n = Number(ts);
    if (!isFinite(n)) return null;
    var ms = Math.abs(n) < 1e12 ? n * 1000 : n;
    var d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function formatDateTime(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function dateToTimestamp(d) {
    var t = d instanceof Date ? d.getTime() : new Date(d).getTime();
    if (isNaN(t)) return null;
    return { seconds: Math.floor(t / 1000), millis: t };
  }

  /* 颜色转换 */
  function clamp255(n) { return Math.max(0, Math.min(255, Math.round(n))); }
  function hexToRgb(hex) {
    var s = String(hex).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map(function (c) { return c + c; }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
  }
  function rgbToHex(r, g, b) {
    function h(n) { var s = clamp255(n).toString(16); return s.length < 2 ? '0' + s : s; }
    return '#' + h(r) + h(g) + h(b);
  }
  function parseRgbString(s) {
    var m = /(\d{1,3})\D+(\d{1,3})\D+(\d{1,3})/.exec(String(s));
    if (!m) return null;
    return { r: clamp255(+m[1]), g: clamp255(+m[2]), b: clamp255(+m[3]) };
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360; s /= 100; l /= 100;
    if (s === 0) { var v = clamp255(l * 255); return { r: v, g: v, b: v }; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    function f(t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    return { r: clamp255(f(h + 1 / 3) * 255), g: clamp255(f(h) * 255), b: clamp255(f(h - 1 / 3) * 255) };
  }
  function parseHslString(s) {
    var m = /(\d{1,3})\D+(\d{1,3})\D+(\d{1,3})/.exec(String(s));
    if (!m) return null;
    return { h: +m[1] % 360, s: Math.max(0, Math.min(100, +m[2])), l: Math.max(0, Math.min(100, +m[3])) };
  }

  /* 密码生成 */
  var CHARSETS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{}<>?'
  };
  function buildCharset(opts) {
    var s = '';
    if (opts.lower) s += CHARSETS.lower;
    if (opts.upper) s += CHARSETS.upper;
    if (opts.digits) s += CHARSETS.digits;
    if (opts.symbols) s += CHARSETS.symbols;
    if (opts.noAmbiguous) s = s.replace(/[0O1lI]/g, '');
    return s;
  }
  function randomInt(max) {
    if (global.crypto && global.crypto.getRandomValues) {
      var limit = Math.floor(4294967296 / max) * max;
      var buf = new Uint32Array(1);
      do { global.crypto.getRandomValues(buf); } while (buf[0] >= limit);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }
  function generatePassword(length, opts) {
    var charset = buildCharset(opts || {});
    if (!charset || length < 1) return '';
    var out = '';
    for (var i = 0; i < length; i++) out += charset[randomInt(charset.length)];
    return out;
  }
  function passwordStrength(length, charsetSize) {
    if (!charsetSize || length < 1) return { bits: 0, label: '无', level: 0 };
    var bits = Math.round(length * Math.log2(charsetSize));
    var level = bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : bits < 100 ? 4 : 5;
    var label = ['无', '弱', '一般', '较强', '强', '极强'][level];
    return { bits: bits, label: label, level: level };
  }

  /* PDF 页码范围解析，如 "1-3,5,8-10"（1 起），返回 0 起页码数组（去重保序） */
  function parsePageRanges(input, totalPages) {
    var s = String(input || '').trim();
    if (!s) return { ok: false, error: '请输入页码范围，如 1-3,5' };
    var seen = {}, pages = [];
    var parts = s.split(/[,，\s]+/).filter(Boolean);
    for (var i = 0; i < parts.length; i++) {
      var m = /^(\d+)(?:-(\d+))?$/.exec(parts[i]);
      if (!m) return { ok: false, error: '无法识别的页码：' + parts[i] };
      var a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
      if (a < 1 || b < a) return { ok: false, error: '页码范围不正确：' + parts[i] };
      if (totalPages && b > totalPages) return { ok: false, error: '页码超出总页数 ' + totalPages + '：' + parts[i] };
      for (var p = a; p <= b; p++) {
        if (!seen[p]) { seen[p] = true; pages.push(p - 1); }
      }
    }
    if (!pages.length) return { ok: false, error: '没有有效页码' };
    return { ok: true, pages: pages };
  }

  /* Symbol 字体私有区乱码修复：PDF 缺 ToUnicode 时 pdf.js 把 Symbol 字形
     编成 U+F0xx（xx 为 Symbol 原始编码），按 Adobe Symbol 编码表还原。
     无法映射的私有区字符（U+E000–U+F8FF）替换为 □ 并计数。 */
  var SYMBOL_MAP = (function () {
    var m = {}, i, c;
    for (i = 0x20; i <= 0x7e; i++) m[i] = String.fromCharCode(i); /* ASCII 区 */
    var special = {
      0x22: '∀', 0x24: '∃', 0x27: '∋', 0x2a: '∗',
      0x40: '≅', 0x5c: '∴', 0x5e: '⊥', 0x60: '‾', 0x7e: '∼',
      /* 大写希腊（键盘位）：A Α B Β C Χ D Δ E Ε F Φ G Γ H Η I Ι J ϑ K Κ L Λ
         M Μ N Ν O Ο P Π Q Θ R Ρ S Σ T Τ U Υ V ς W Ω X Ξ Y Ψ Z Ζ */
      0x41: 'Α', 0x42: 'Β', 0x43: 'Χ', 0x44: 'Δ', 0x45: 'Ε', 0x46: 'Φ',
      0x47: 'Γ', 0x48: 'Η', 0x49: 'Ι', 0x4a: 'ϑ', 0x4b: 'Κ', 0x4c: 'Λ',
      0x4d: 'Μ', 0x4e: 'Ν', 0x4f: 'Ο', 0x50: 'Π', 0x51: 'Θ', 0x52: 'Ρ',
      0x53: 'Σ', 0x54: 'Τ', 0x55: 'Υ', 0x56: 'ς', 0x57: 'Ω', 0x58: 'Ξ',
      0x59: 'Ψ', 0x5a: 'Ζ',
      /* 小写希腊（键盘位）：a α b β c χ d δ e ε f φ g γ h η i ι j ϕ k κ l λ
         m μ n ν o ο p π q θ r ρ s σ t τ u υ v ϖ w ω x ξ y ψ z ζ */
      0x61: 'α', 0x62: 'β', 0x63: 'χ', 0x64: 'δ', 0x65: 'ε', 0x66: 'φ',
      0x67: 'γ', 0x68: 'η', 0x69: 'ι', 0x6a: 'ϕ', 0x6b: 'κ', 0x6c: 'λ',
      0x6d: 'μ', 0x6e: 'ν', 0x6f: 'ο', 0x70: 'π', 0x71: 'θ', 0x72: 'ρ',
      0x73: 'σ', 0x74: 'τ', 0x75: 'υ', 0x76: 'ϖ', 0x77: 'ω', 0x78: 'ξ',
      0x79: 'ψ', 0x7a: 'ζ',
      0xa1: 'ϒ', 0xa2: '′', 0xa3: '≤', 0xa4: '⁄', 0xa5: '∞', 0xa6: 'ƒ',
      0xa7: '♣', 0xa8: '♦', 0xa9: '♥', 0xaa: '♠', 0xab: '↔', 0xac: '←',
      0xad: '↑', 0xae: '→', 0xaf: '↓',
      0xb0: '°', 0xb1: '±', 0xb2: '″', 0xb3: '≥', 0xb4: '×', 0xb5: '∝',
      0xb6: '∂', 0xb7: '•', 0xb8: '÷', 0xb9: '≠', 0xba: '≡', 0xbb: '≈',
      0xbc: '…', 0xbd: '⏐', 0xbe: '⎯', 0xbf: '↵',
      0xc0: 'ℵ', 0xc1: 'ℑ', 0xc2: 'ℜ', 0xc3: '℘', 0xc4: '⊗', 0xc5: '⊕',
      0xc6: '∅', 0xc7: '∩', 0xc8: '∪', 0xc9: '⊃', 0xca: '⊇', 0xcb: '⊄',
      0xcc: '⊂', 0xcd: '⊆', 0xce: '∈', 0xcf: '∉',
      0xd0: '∠', 0xd1: '∇', 0xd2: '®', 0xd3: '©', 0xd4: '™', 0xd5: '∏',
      0xd6: '√', 0xd7: '⋅', 0xd8: '¬', 0xd9: '∧', 0xda: '∨', 0xdb: '⇔',
      0xdc: '⇐', 0xdd: '⇑', 0xde: '⇒', 0xdf: '⇓',
      0xe0: '◊', 0xe1: '〈', 0xe2: '®', 0xe3: '©', 0xe4: '™', 0xe5: '∑',
      0xe6: '⎛', 0xe7: '⎜', 0xe8: '⎝', 0xe9: '⎡', 0xea: '⎢', 0xeb: '⎣',
      0xec: '⎧', 0xed: '⎨', 0xee: '⎩', 0xef: '⎪',
      0xf1: '〉', 0xf2: '∫', 0xf3: '⌠', 0xf4: '⎮', 0xf5: '⌡', 0xf6: '⎞',
      0xf7: '⎟', 0xf8: '⎠', 0xf9: '⎤', 0xfa: '⎥', 0xfb: '⎦', 0xfc: '⎫',
      0xfd: '⎬', 0xfe: '⎭'
    };
    for (c in special) m[c] = special[c];
    return m;
  })();
  function fixSymbolText(text) {
    var mapped = 0, unknown = 0;
    var out = String(text == null ? '' : text).replace(/[\uE000-\uF8FF]/g, function (ch) {
      var code = ch.charCodeAt(0);
      if (code >= 0xf020 && code <= 0xf0fe && SYMBOL_MAP[code - 0xf000]) {
        mapped++; return SYMBOL_MAP[code - 0xf000];
      }
      unknown++; return '□';
    });
    return { text: out, mapped: mapped, unknown: unknown };
  }

  /* ---------- 浏览器端工具 ---------- */

  function toast(text) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  function copyText(text, okMsg) {
    function done() { toast(okMsg || '已复制到剪贴板'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { toast('复制失败，请手动复制'); }
      document.body.removeChild(ta);
    }
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }
  function downloadText(text, filename, type) {
    downloadBlob(new Blob([text], { type: type || 'text/plain;charset=utf-8' }), filename);
  }

  /* 拖拽/点击选文件区：zone 元素 + input[type=file]，回调 files 数组 */
  function bindDropzone(zone, input, onFiles) {
    zone.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      if (input.files.length) onFiles(Array.prototype.slice.call(input.files));
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('drag'); });
    });
    zone.addEventListener('drop', function (e) {
      var files = Array.prototype.slice.call(e.dataTransfer.files || []);
      if (files.length) onFiles(files);
    });
  }

  function showMsg(el, text, kind) {
    el.textContent = text;
    el.className = 'msg show ' + (kind || 'info');
  }
  function hideMsg(el) { el.className = 'msg'; el.textContent = ''; }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var api = {
    formatBytes: formatBytes, countText: countText,
    parseJSONWithError: parseJSONWithError, formatJSON: formatJSON, minifyJSON: minifyJSON,
    timestampToDate: timestampToDate, formatDateTime: formatDateTime, dateToTimestamp: dateToTimestamp,
    hexToRgb: hexToRgb, rgbToHex: rgbToHex, parseRgbString: parseRgbString,
    rgbToHsl: rgbToHsl, hslToRgb: hslToRgb, parseHslString: parseHslString,
    CHARSETS: CHARSETS, buildCharset: buildCharset, generatePassword: generatePassword,
    passwordStrength: passwordStrength, parsePageRanges: parsePageRanges,
    fixSymbolText: fixSymbolText,
    toast: toast, copyText: copyText, downloadBlob: downloadBlob, downloadText: downloadText,
    bindDropzone: bindDropzone, showMsg: showMsg, hideMsg: hideMsg, escapeHtml: escapeHtml
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.Tools = api;
})(typeof window !== 'undefined' ? window : globalThis);
