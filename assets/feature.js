/* 每页特色图标：统一24网格描边SVG(icon-design规范:24px描边1.5,圆头) + 淡水印 */
(function(){
var M={'weather':[205,'<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 8.5 4.5 4.5 0 0 0 7 18Z"/>'],
'express':[28,'<path d="M4 8l8-4 8 4v8l-8 4-8-4Z"/><path d="M4 8l8 4 8-4M12 12v8"/>'],
'anniversary':[340,'<path d="M12 20s-7-4.3-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.7-9 9-9 9Z"/>'],
'health':[150,'<path d="M12 5v14M5 12h14"/>'],
'unit':[190,'<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>'],
'random':[275,'<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>'],
'datecalc':[220,'<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16M8 4v4M16 4v4"/>'],
'mbti':[265,'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none"/>'],
'snake':[130,'<path d="M4 16c4-8 8 0 12-6"/><circle cx="18" cy="8" r="2"/>'],
'sudoku':[230,'<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>'],
'2048':[35,'<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>'],
'minesweeper':[0,'<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'],
'brain':[290,'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/>'],
'schedule':[210,'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 10v10M15 10v10"/>'],
'gpa':[255,'<path d="M18 5H8l6 7-6 7h10"/>'],
'club':[320,'<circle cx="12" cy="12" r="2.5"/><path d="M12 4a3 3 0 0 1 3 3M12 20a3 3 0 0 1-3-3M4 12a3 3 0 0 1 3-3M20 12a3 3 0 0 1-3 3"/>'],
'study':[240,'<path d="M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18Z"/><path d="M14.5 6.5l3 3"/>'],
'typing':[200,'<rect x="3" y="7" width="18" height="11" rx="2"/><path d="M7 11h.01M11 11h.01M15 11h.01M7 15h10"/>'],
'math':[160,'<path d="M6 6l12 12M18 6L6 18"/>'],
'meeting':[215,'<path d="M5 6h14M5 12h14M5 18h9"/>'],
'resume':[225,'<rect x="6" y="4" width="12" height="17" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M8.5 17c1-1.6 6-1.6 7 0"/>'],
'invoice':[45,'<path d="M7 4h10v16l-2-1.5L12.5 20 10 18.5 7 20Z"/><path d="M10 9l2 3 2-3M12 12v4M10 13.5h4"/>'],
'qrcard':[180,'<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><path d="M14 14h3v3h3M14 20h.01"/>'],
'stocks':[145,'<path d="M4 17l5-6 4 3 6-7"/><path d="M15 7h4v4"/>'],
'fund':[170,'<circle cx="12" cy="12" r="8"/><path d="M12 4v8l6 4"/>'],
'fx':[195,'<circle cx="12" cy="12" r="8"/><path d="M8 9c1.5-1.5 6.5-1.5 8 0M8 15c1.5 1.5 6.5 1.5 8 0"/>'],
'mortgage':[25,'<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>'],
'ledger':[155,'<path d="M6 4h13v16H6Z"/><path d="M9 9h7M9 13h7M9 17h4"/>'],
'index':[262,'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/>'],
'board':[350,'<path d="M7 20h10M9 20v-3h6v3M10 17c-2-3 0-5 2-7l-1-4 4 2c2 1 2 4 0 5l-3 1"/>'],
'tarot':[275,'<path d="M19 15A8 8 0 1 1 9 5a6.5 6.5 0 0 0 10 10Z"/>'],
'chess':[350,'<circle cx="12" cy="7" r="3"/><path d="M8 20h8M10 20v-4h4v4M9 16h6"/>'],
'image-compress':[200,'<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M4 17l5-4 4 3 3-2 4 3"/>'],
'image-convert':[215,'<path d="M5 8h11M12 4l4 4-4 4M19 16H8M12 12l-4 4 4 4"/>'],
'qrcode':[180,'<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><path d="M14 14h3v3h3M14 20h.01"/>'],
'pdf-merge':[0,'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>'],
'pdf-split':[0,'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12h8"/>'],
'word-count':[240,'<path d="M8 5v14M8 5h5a3 3 0 0 1 0 6H8M13 11l4 8"/>'],
'json-format':[150,'<path d="M9 4c-2 0-2 2-2 4v2c0 1-1 2-2 2 1 0 2 1 2 2v2c0 2 0 4 2 4M15 4c2 0 2 2 2 4v2c0 1 1 2 2 2-1 0-2 1-2 2v2c0 2 0 4-2 4"/>'],
'timestamp':[205,'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'],
'color-convert':[300,'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none"/>'],
'password-generator':[45,'<circle cx="9" cy="14" r="5"/><path d="M13 10l7-7M17 6l3 3M14 9l2 2"/>'],
'pdf-to-word':[215,'<path d="M5 6l2 12 3-8 3 8 2-12"/>'],
'word-to-pdf':[0,'<path d="M8 20V5h4a5 5 0 0 1 0 10H8"/>'],
'text-tools':[230,'<path d="M5 6V5h14v1M12 5v14M9 19h6"/>'],
'image-edit':[320,'<circle cx="7" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><path d="M9.5 9.5L20 20M9.5 14.5L20 4"/>'],
'pdf-images':[10,'<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 9h16M8 5v14"/>']};
var key=(location.pathname.split('/').pop()||'index').replace('.html','')||'index';
var cfg=(location.pathname.indexOf('/chess')===0&&key==='index')?M['chess']:(M[key]||M['index']);
document.body.classList.add('feat');
document.body.style.setProperty('--feat-hue',cfg[0]);
var svg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+cfg[1]+'</svg>';
document.body.style.setProperty('--feat-svg','url("data:image/svg+xml,'+encodeURIComponent(svg.replace('currentColor','hsl('+cfg[0]+',70%,55%)'))+'")');
var h=document.querySelector('h1');
if(h&&!h.querySelector('.feat-badge')){
  var b=document.createElement('span');b.className='feat-badge';b.setAttribute('aria-hidden','true');b.innerHTML=svg;
  h.insertBefore(b,h.firstChild);
}
})();
