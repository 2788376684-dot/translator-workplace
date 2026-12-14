(()=>{
'use strict';
/* Lightweight shortcut surface. All work is delegated to existing workspace actions.
   No writes to project data and no substitute AI conversation. */
if(window.__thQuickActionsInstalled)return;
window.__thQuickActionsInstalled=true;
const D=document;
if(!D.body||!D.getElementById('stageContent'))return;
const dock=D.createElement('aside');dock.className='th-quick-dock';dock.id='thQuickDock';
dock.setAttribute('aria-label','工作台视图');
const menu=D.createElement('div');menu.id='thQuickMenu';menu.className='th-quick-menu';
menu.hidden=true;
const trigger=D.createElement('button');trigger.id='thQuickToggle';trigger.type='button';
trigger.className='th-quick-toggle';trigger.setAttribute('aria-controls','thQuickMenu');
trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label','展开视图选项');
trigger.title='视图';
trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span class="th-quick-toggle-label">视图</span>';
const message=D.createElement('div');message.className='th-quick-message';message.id='thQuickMessage';
message.setAttribute('role','status');message.hidden=true;
let messageHandle=0;
function notify(value){
 message.textContent=value;message.hidden=false;
 clearTimeout(messageHandle);messageHandle=setTimeout(()=>{message.hidden=true},4200);
}
function setOpen(open){
 collapseSizes();
 menu.hidden=!open;dock.classList.toggle('th-quick-open',open);
 trigger.setAttribute('aria-expanded',String(open));
 trigger.setAttribute('aria-label',open?'收起视图选项':'展开视图选项');
 trigger.title=open?'收起视图选项':'视图';
 if(open)menu.querySelector('button:not([hidden])')?.focus({preventScroll:true});
 else trigger.focus({preventScroll:true});
}
function action(name,icon,callback){
 const button=D.createElement('button');button.type='button';
 button.className='th-quick-action';button.setAttribute('data-quick-action',name);
 const symbol=D.createElement('span');symbol.className='th-quick-action-icon';
 symbol.setAttribute('aria-hidden','true');symbol.innerHTML=icon;
 const label=D.createElement('span');label.textContent=name;
 button.append(symbol,label);
 button.addEventListener('click',()=>{
  setOpen(false);
  try{callback();}catch(e){console.warn('Transhelper shortcut:',e);notify('操作未能打开，请使用原工作台入口。');}
 });
 menu.append(button);return button;
}
const svg=(paths)=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
action('返回顶部',svg('<path d="M12 20V5m0 0-6 6m6-6 6 6"/>'),()=>{
 const main=D.querySelector('main.main')||D.querySelector('.main');
 const scrollables=[main,D.scrollingElement,D.documentElement,D.body].filter(Boolean);
 for(const el of scrollables){
  if(typeof el.scrollTo==='function')el.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  else el.scrollTop=0;
 }
});
/* View preferences affect only the translation reading surface, never project data. */
const focus=action('进入专注编辑',svg('<path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4"/>'),()=>{
 const enabled=D.body.classList.toggle('th-focus-mode');
 focus.querySelector('span:last-child').textContent=enabled?'退出专注编辑':'进入专注编辑';
 notify(enabled?'已收起侧栏。再次点击可恢复。':'已恢复完整工作台。');
});
const reader=D.createElement('button');
reader.type='button';reader.className='th-quick-action';reader.id='readingSize';
reader.innerHTML='<span class="th-quick-action-icon" aria-hidden="true">'+svg('<path d="M2 5h13M8.5 5v14M14 10h8m-4 0v9"/>')+'</span><span>阅读字号</span><span class="current-size">标准</span>'+svg('<path d="m8 5 7 7-7 7"/>');
const choices=D.createElement('div');choices.id='readingChoices';choices.hidden=true;
choices.setAttribute('role','group');choices.setAttribute('aria-label','阅读字号');
reader.setAttribute('aria-controls',choices.id);
const siblings=[...menu.children];
function collapseSizes(){
 choices.hidden=true;reader.setAttribute('aria-expanded','false');
 siblings.forEach(el=>el.classList.remove('size-away'));
}
collapseSizes();
reader.onclick=()=>{
 if(!choices.hidden){collapseSizes();reader.focus();return}
 siblings.forEach(el=>el.classList.add('size-away'));
 choices.hidden=false;reader.setAttribute('aria-expanded','true');
 choices.querySelector('[aria-pressed=true]').focus({preventScroll:true});
};
for(const [name,px] of Object.entries({特大:25,大:21,标准:17,小:15,特小:13})){
 const item=D.createElement('button');item.type='button';item.className='th-quick-action';item.textContent=name;
 item.setAttribute('aria-pressed',String(name==='标准'));
 item.onclick=()=>{
  D.body.style.setProperty('--reading',px+'px');D.body.dataset.reading=name;
  reader.querySelector('.current-size').textContent=name;
  for(const el of choices.children)el.setAttribute('aria-pressed',String(el===item));
  setOpen(false);
 };
 choices.append(item);
}
menu.append(reader,choices);
D.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.repeat||!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey)return;
 if(e.code==='KeyF'){
  e.preventDefault();focus.click();
 }else if(e.code==='KeyR'){
  if(!reader.hidden){e.preventDefault();setOpen(true);reader.click()}
 }
});
function refresh(){
 const isParam=!!D.querySelector('.app.parameter-view');
 focus.hidden=isParam;
 reader.hidden=isParam;
 if(isParam)D.body.classList.remove('th-focus-mode','th-reading-large');
 focus.querySelector('span:last-child').textContent=D.body.classList.contains('th-focus-mode')?'退出专注编辑':'进入专注编辑';


}
trigger.addEventListener('click',()=>{refresh();setOpen(menu.hidden);});
D.addEventListener('pointerdown',e=>{
 if(!menu.hidden&&!dock.contains(e.target)){collapseSizes();menu.hidden=true;dock.classList.remove('th-quick-open');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label','展开视图选项');}
},true);
D.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();if(!choices.hidden){collapseSizes();reader.focus()}else setOpen(false);}});
dock.append(message,menu,trigger);D.body.append(dock);
D.documentElement.classList.add('th-quick-dock-ready');
const observer=new MutationObserver(refresh);
observer.observe(D.querySelector('.app'),{attributes:true,attributeFilter:['class']});
refresh();
})();