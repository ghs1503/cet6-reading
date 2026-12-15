/* 提建议：右下角悬浮按钮 + 弹窗表单。无后端，提交走 mailto 预填邮件，一键复制兜底。 */
(function () {
'use strict';
if (window.__appsSuggest) return;
window.__appsSuggest = true;
var MAIL = 'myloveher@guohs0824.cc.cd';

var css = [
'#suggestBtn{position:fixed;right:16px;bottom:16px;z-index:9998;background:#b07d3c;color:#fff;border:none;border-radius:999px;padding:12px 18px;font-size:15px;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(120,90,40,.35)}',
'#suggestBtn:hover{background:#9a6c31}',
'#suggestMask{position:fixed;inset:0;z-index:9999;background:rgba(43,33,24,.45);display:none;align-items:center;justify-content:center;padding:16px}',
'#suggestMask.open{display:flex}',
'#suggestBox{background:#fffdf7;border:2px solid #e7dcc6;border-radius:16px;max-width:440px;width:100%;max-height:90vh;overflow:auto;padding:20px;box-sizing:border-box;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#2b2118}',
'#suggestBox h3{margin:0 0 4px;font-size:19px}',
'#suggestBox.sg-sub{color:#8a7a63;font-size:13px;margin:0 0 14px;line-height:1.5}',
'#suggestBox label{display:block;font-size:14px;font-weight:600;margin:12px 0 6px}',
'#suggestBox select,#suggestBox textarea,#suggestBox input{width:100%;box-sizing:border-box;border:1px solid #e7dcc6;border-radius:8px;padding:9px 10px;font-size:15px;background:#fff;font-family:inherit}',
'#suggestBox textarea{min-height:110px;resize:vertical}',
'#suggestBox.sg-row{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}',
'#suggestBox.sg-row button{flex:1;min-width:110px;border-radius:8px;padding:11px 8px;font-size:15px;cursor:pointer;border:1px solid #e7dcc6;background:#fff}',
'#suggestBox.sg-send{background:#b07d3c!important;color:#fff;border-color:#b07d3c!important;font-weight:600}',
'#suggestMsg{font-size:13px;color:#8a7a63;margin-top:10px;min-height:18px;line-height:1.5}'
].join('\n');

function el(tag, attrs, text) {
var e = document.createElement(tag);
if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
if (text!= null) e.textContent = text;
return e;
}

function init() {
var style = el('style'); style.textContent = css; document.head.appendChild(style);

var btn = el('button', { id: 'suggestBtn', type: 'button'}, '💡 提建议');
document.body.appendChild(btn);

var mask = el('div', { id: 'suggestMask'});
var box = el('div', { id: 'suggestBox', role: 'dialog', 'aria-label': '提建议'});
box.appendChild(el('h3', null, '💡 提建议'));
box.appendChild(el('p', { 'class': 'sg-sub'}, '想加什么新功能、有什么想法、遇到什么问题，都可以告诉我们。点「发送建议」会打开你的邮件应用，内容已预填好，确认发送即可；没有邮件应用的话，用「复制建议」复制后发给我们也行。'));

box.appendChild(el('label', { 'for': 'sgCat'}, '类别'));
var cat = el('select', { id: 'sgCat'});
['新功能', '功能建议', '问题反馈', '其他'].forEach(function (c) {
cat.appendChild(el('option', { value: c}, c));
});
box.appendChild(cat);

box.appendChild(el('label', { 'for': 'sgText'}, '建议内容'));
var text = el('textarea', { id: 'sgText', placeholder: '写下你的建议…'});
box.appendChild(text);

box.appendChild(el('label', { 'for': 'sgContact'}, '联系方式（可选）'));
var contact = el('input', { id: 'sgContact', type: 'text', placeholder: '邮箱 / 微信号，方便回复你（可不填）'});
box.appendChild(contact);

var row = el('div', { 'class': 'sg-row'});
var send = el('button', { type: 'button', 'class': 'sg-send'}, '📧 发送建议');
var copy = el('button', { type: 'button'}, '📋 复制建议');
var close = el('button', { type: 'button'}, '关闭');
row.appendChild(send); row.appendChild(copy); row.appendChild(close);
box.appendChild(row);
var msg = el('div', { id: 'suggestMsg'});
box.appendChild(msg);
mask.appendChild(box);
document.body.appendChild(mask);

function buildText() {
var lines = ['', '类别：' + cat.value, '内容：' + text.value.trim()];
if (contact.value.trim()) lines.push('联系方式：' + contact.value.trim());
lines.push('页面：' + location.href);
return lines.join('\n');
}
function valid() {
if (!text.value.trim()) { msg.textContent = '先写一下建议内容吧。'; text.focus(); return false;}
return true;
}
btn.onclick = function () { mask.className = 'open'; msg.textContent = ''; text.focus();};
close.onclick = function () { mask.className = '';};
mask.onclick = function (e) { if (e.target === mask) mask.className = '';};
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') mask.className = '';});

send.onclick = function () {
if (!valid()) return;
var subject = '小柒应用中心建议';
location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent(subject) +
'&body=' + encodeURIComponent(buildText());
msg.textContent = '已打开邮件应用，确认发送即可。若没有弹出，请用「复制建议」。';
};
copy.onclick = function () {
if (!valid()) return;
var t = buildText();
function done() { msg.textContent = '已复制！粘贴发给我们即可（邮箱 ' + MAIL + '）。';}
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(t).then(done, function () { fallback();});
} else fallback();
function fallback() {
var ta = el('textarea'); ta.value = t;
ta.style.position = 'fixed'; ta.style.opacity = '0';
document.body.appendChild(ta); ta.select();
try { document.execCommand('copy'); done();}
catch (e) { msg.textContent = '复制失败，请手动选中文本复制。';}
document.body.removeChild(ta);
}
};
}

if (document.body) init();
else document.addEventListener('DOMContentLoaded', init);
})();
/* 页脚入口：window.openSuggest() */
(function(){function bind(){var b=document.getElementById('suggestBtn');if(b)window.openSuggest=function(){b.click()};else setTimeout(bind,100)}bind()})();
