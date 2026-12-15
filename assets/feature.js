/* 按页面注入特色图标：页眉图标砖 + 淡背景水印 */
(function(){
var M={
'weather':['☁',205],'express':['▣',28],'anniversary':['♥',340],'health':['✚',150],'unit':['⇄',190],'random':['⚄',275],'datecalc':['▦',220],
'mbti':['◐',265],'snake':['≋',130],'sudoku':['▩',230],'2048':['▦',35],'minesweeper':['✸',0],'brain':['◎',290],
'schedule':['▤',210],'gpa':['Σ',255],'club':['✿',320],'study':['✎',240],'typing':['⌨',200],'math':['×',160],
'meeting':['☰',215],'resume':['▭',225],'invoice':['¥',45],'qrcard':['▞',180],
'stocks':['↗',145],'fund':['◔',170],'fx':['¤',195],'mortgage':['⌂',25],'ledger':['≡',155],
'index':['✦',262],'board':['♞',350],'tarot':['☾',275],
'image-compress':['▧',200],'image-convert':['⇋',215],'qrcode':['▞',180],'pdf-merge':['⊞',0],'pdf-split':['⊟',0],
'word-count':['¶',240],'json-format':['{ }',150],'timestamp':['◷',205],'color-convert':['◑',300],'password-generator':['⚿',45],
'pdf-to-word':['W',215],'word-to-pdf':['P',0],'text-tools':['T',230],'image-edit':['✂',320],'pdf-images':['▨',10]};
var key=(location.pathname.split('/').pop()||'index').replace('.html','')||'index';
if(location.pathname.indexOf('/chess')===0&&key==='index')cfg=['♟',350];else var cfg=M[key]||['✦',262];
document.body.classList.add('feat');
document.body.style.setProperty('--feat-hue',cfg[1]);
document.body.style.setProperty('--feat-glyph','"'+cfg[0]+'"');
var h=document.querySelector('h1');
if(h&&!h.querySelector('.feat-badge')){
  var b=document.createElement('span');b.className='feat-badge';b.setAttribute('aria-hidden','true');b.textContent=cfg[0];
  h.insertBefore(b,h.firstChild);
}
})();
