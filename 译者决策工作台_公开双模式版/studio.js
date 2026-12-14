(()=>{
'use strict';
const q=s=>document.querySelector(s),app=q('.app');
if(!app||q('.studio-head'))return;
const icons={
 openSettings:['项目设置','M4 7h16M4 17h16M9 4v6m6 4v6'],
 importBackup:['导入项目','M3 7V5h7l2 2h9v13H3V7M12 10v7m-3-3 3 3 3-3'],
 openKnowledge:['知识库','M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14'],
 quickOCR:['图片识别','M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 16l4-5 3 3 2-2 2 4ZM16 8h.1'],
 backupProject:['导出备份','M4 15v5h16v-5M12 3v12m-4-4 4 4 4-4'],
 recovery:['恢复记录','M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 2'],
 workspaceAccount:['账户与云端','M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21c0-9 16-9 16 0'],
};
function icon(el,key){
 if(!el||el.dataset.rail)return;
 const [name,d]=icons[key];
 el.dataset.rail=name;el.title=name;el.setAttribute('aria-label',name);
 el.style.setProperty('--icon','url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none" d="'+d+'"/></svg>')+'")');
}
function mount(){
 const flow=q('#th-top-flow'),side=q('.sidebar');
 if(!flow||!side)return;
 wait.disconnect();
 const head=document.createElement('header');head.className='studio-head';
 head.innerHTML='<div class="studio-project"></div><div class="studio-steps"></div><div class="studio-status"></div>';
 q('.content').prepend(head);
 const project=q('.project-control'),status=q('#th-ai-state-row');
 q('.studio-project').append(project);
 q('.studio-steps').append(flow,q('#specialWorkflow'));
 q('.studio-status').append(q('#saveIndicator'),q('#modeTop'),q('#workflowModeSwitch'));
 const cloud=q('#workspaceCloud');
 side.append(cloud);
 status.hidden=true;
 for(const [i,x] of [...flow.children].entries()){
  const label=x.querySelector('span:nth-child(2)');
  if(label){x.title=label.textContent;label.textContent=['准备','翻译','审校','交付'][i]}
 }
 const ribbon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 ribbon.setAttribute('aria-hidden','true');ribbon.setAttribute('viewBox','0 0 900 60');ribbon.setAttribute('preserveAspectRatio','none');
 ribbon.innerHTML='<defs><linearGradient id="silk"><stop stop-color="#90e0cd" stop-opacity="0"/><stop offset=".42" stop-color="#90e0cd"/><stop offset=".72" stop-color="#e5bd7d"/><stop offset="1" stop-color="#90e0cd" stop-opacity="0"/></linearGradient></defs>'+Array.from({length:17},(_,i)=>'<path d="M0 45 C260 '+(i*4-26)+' 330 '+(105-i*3)+' 505 35 S760 '+(i*5-48)+' 900 44" stroke="url(#silk)" fill="none" stroke-width=".65"/>').join('');
 head.prepend(ribbon);
 const toggle=document.createElement('button');
 toggle.className='prep-toggle btn';toggle.textContent='收起译前资料';toggle.setAttribute('aria-controls','translationPrep');
 toggle.setAttribute('aria-expanded','true');
 toggle.onclick=()=>{const off=app.classList.toggle('prep-off');toggle.setAttribute('aria-expanded',String(!off));toggle.textContent=off?'展开译前资料':'收起译前资料'};
 q('.stage-title').append(toggle);
 const tip=document.createElement('div');tip.className='rail-tip';tip.hidden=true;document.body.append(tip);
 function info(e){
  const el=e.target.closest('[data-rail]');if(!el)return;
  const box=el.getBoundingClientRect();tip.textContent=el.dataset.rail;
  if(el.closest('#workspaceCloud'))tip.textContent+=' · '+(q('#th-global-cloud-status')?.textContent||'查看账户');
  tip.style.top=Math.max(5,Math.min(innerHeight-42,box.top+4))+'px';tip.style.left=box.right+10+'px';tip.hidden=false;
 }
 for(const evt of ['pointerover','focusin'])side.addEventListener(evt,info);
 for(const evt of ['pointerout','focusout','click'])side.addEventListener(evt,()=>tip.hidden=true);
 function refresh(){
  for(const key of ['openSettings','importBackup','openKnowledge','backupProject','quickOCR'])icon(q('#'+key),key);
  icon(q('.tw-recovery-shortcut'),'recovery');icon(q('#workspaceCloud a'),'workspaceAccount');
  const active=q('#th-top-flow .active');
  if(active)flow.style.setProperty('--active',Array.from(flow.children).indexOf(active));
  // Work directly with the native editor.
  const editor=q('#sourceEditor');
  if(editor&&!editor.dataset.paper){
   editor.dataset.paper='1';
   editor.style.removeProperty('min-height');
   editor.style.removeProperty('max-height');
   const slot=editor.closest('.pane').querySelector('.meta');
   const count=document.createElement('span');count.className='paper-count';
   const measure=()=>count.textContent=editor.value.replace(/\s/g,'').length.toLocaleString()+' 字符';
   measure();slot?.append(count);
   if(!editor.readOnly){
    const plus=document.createElement('button');plus.type='button';plus.className='btn';
    plus.textContent='＋ 分段';plus.title='在光标处插入空行，确认原文时按空行分段';
    plus.onclick=()=>{editor.focus();editor.setRangeText('\n\n',editor.selectionStart,editor.selectionStart,'end');editor.dispatchEvent(new Event('input',{bubbles:true}))};
    slot?.append(plus);
   }
   editor.addEventListener('input',measure);
   if(!editor.readOnly){
    const empty=document.createElement('div');empty.className='paper-empty';
    const wave=ribbon.cloneNode(true);wave.setAttribute('viewBox','0 -80 900 220');wave.setAttribute('preserveAspectRatio','xMidYMid meet');
    wave.querySelector('linearGradient').id='paper-wave';
    wave.querySelectorAll('stop').forEach((x,i)=>x.setAttribute('stop-color',i===2?'#9e773c':'#34786d'));
    wave.querySelectorAll('path').forEach((x,i)=>{x.setAttribute('stroke','url(#paper-wave)');x.setAttribute('stroke-width','1');x.setAttribute('d','M0 35 C220 '+(i*12-110)+' 300 '+(178-i*10)+' 465 35 S740 '+(i*14-120)+' 900 32')});
    const upload=document.createElement('button');upload.type='button';upload.className='btn';upload.textContent='从文件导入原文';upload.onclick=()=>q('#importText')?.click();
    empty.append(wave,upload);editor.after(empty);
   }
  }
  const swift=q('#workflowModeSwitch');
  if(swift)swift.title=swift.textContent.includes('暂停')?'暂停 Agent':'Agent 模式 · 自动翻译与逐句审校，终稿由你确认';
  const frame=q('#paramFrame');
  if(frame&&!frame.dataset.styled){
   frame.dataset.styled='1';
   const style=()=>{const d=frame.contentDocument;if(!d?.head||d.getElementById('studio-ocr'))return;
    const link=d.createElement('link');link.id='studio-ocr';link.rel='stylesheet';link.href='/studio-ocr.css';d.head.append(link)};
   frame.addEventListener('load',style);style();
  }
 }
 document.addEventListener('th-ai-task-start',()=>app.classList.add('thinking'));
 document.addEventListener('th-ai-task-end',()=>app.classList.remove('thinking'));
 let pending=false;
 new MutationObserver(()=>{if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;refresh()})}}).observe(app,{childList:true,subtree:true});
 refresh();document.body.classList.add('atelier');
}
const wait=new MutationObserver(mount);wait.observe(app,{childList:true,subtree:true});mount();
})();
