(()=>{
'use strict';
const $=id=>document.getElementById(id),app=document.querySelector('.app'),main=app.querySelector('.main');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let last='',lastSentence='',previousIndex=0,video=null,tick=0;
function color(media){
 if(!media)return '';
 try{
  const c=document.createElement('canvas');c.width=24;c.height=16;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(media,0,0,24,16);
  const px=g.getImageData(0,0,24,16).data,sums=[0,0,0];let total=0;
  for(let i=0;i<px.length;i+=4){
   const hi=Math.max(px[i],px[i+1],px[i+2]),lo=Math.min(px[i],px[i+1],px[i+2]);
   if(px[i+3]<100||hi<22||lo>240)continue;
   const weight=(hi-lo+16)**1.6;
   for(let k=0;k<3;k++)sums[k]+=px[i+k]*weight;
   total+=weight;
  }
  if(!total)return '';
  const rgb=sums.map(v=>v/total),min=Math.min(...rgb),range=Math.max(...rgb)-min;
  return 'rgb('+rgb.map(v=>Math.round(range<12?v:48+158*(v-min)/range)).join(',')+')';
 }catch{return ''}
}
function tint(value){
 document.documentElement.style.setProperty('--ambient',value||'#29887a');
}
function sample(){
 if(!video||!video.isConnected||video.ownerDocument.defaultView?.frameElement?.hidden)return;
 const now=performance.now();if(video.readyState<2||now-tick<1800)return;
 const v=color(video);if(!v)return;tick=now;tint(v);
 video.ownerDocument.documentElement.style.setProperty('--frame-tone',v||'#29887a');
}
function watch(v){
 if(video===v)return;
 for(const event of ['loadeddata','timeupdate','seeked','emptied'])video?.removeEventListener(event,onMedia);
 video=v;tick=-Infinity;tint('');
 for(const event of ['loadeddata','timeupdate','seeked','emptied'])video?.addEventListener(event,onMedia);
 sample();
}
function onMedia(e){
 if(e.type==='emptied'){tick=-Infinity;tint('');video.ownerDocument.documentElement.style.removeProperty('--frame-tone')}
 else {
  if(e.type==='seeked')tick=-Infinity;
  sample();
  if(e.type==='loadeddata'){
   const source=video;
   // A paused player can fire loadeddata before its first frame is drawable.
   source.requestVideoFrameCallback?.(()=>{if(source===video)sample()});
   setTimeout(()=>{if(source===video)sample()},180);
  }
 }
}
function mediaFrame(frame){
 const bind=()=>{if(!frame.hidden&&app.classList.contains('video-source'))watch(frame.contentDocument?.querySelector('video'))};
 frame.addEventListener('load',bind);new MutationObserver(bind).observe(frame,{attributes:true,attributeFilter:['hidden']});bind();
}
new MutationObserver(records=>{for(const r of records)for(const f of r.addedNodes)if(f.tagName==='IFRAME')mediaFrame(f)}).observe($('videoWorkspace'),{childList:true});
const dock=document.createElement('section');
dock.id='agentPlayer';dock.hidden=true;dock.setAttribute('aria-label','Agent 任务控制');
dock.innerHTML=`<div class="agentSheet" hidden><header><strong>Agent 工作记录</strong><button aria-label="收起工作记录">⌄</button></header>
 <div class="sheetSwitcher"><button aria-pressed="true">执行日志</button><button aria-pressed="false">待核实疑问</button></div>
 <details open id="liveLog"></details><div hidden id="liveIssues"></div></div>
 <div class="playerStrip"><button id="expandPlayer" aria-expanded="false" aria-label="展开任务记录"><span class="meters" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="jobInfo"><strong></strong><small></small><progress></progress></span></button>
 <button id="playerAction"></button><button id="playerMore" aria-label="展开任务记录">⌃</button></div>`;
app.querySelector('.content').append(dock);
const sheet=dock.querySelector('.agentSheet'),tabs=[...sheet.querySelectorAll('.sheetSwitcher button')];
let model,displayKey='',dismissed='';
function populate(){
 if(!model||sheet.hidden)return;
 const {project:p,active,escape}=model;
 window.TWAgentWorkspace.renderLog($('liveLog'),p,active,escape);
 const list=$('liveIssues');list.replaceChildren();let count=0;
 p.segments.forEach((s,i)=>(s.reviewDecisions||[]).forEach((x,j)=>(x.agentDecision?.issues||[]).forEach(issue=>{
  if(issue.resolution)return;
  const line=document.createElement('p');line.textContent='第 '+(i+1)+' 段 · 第 '+(j+1)+' 句　'+issue.question;list.append(line);count++;
 })));
 if(!count)list.textContent='暂无待核实疑问';
 tabs[1].textContent='待核实疑问 · '+count;
 $('liveLog').hidden=tabs[0].getAttribute('aria-pressed')!=='true';
 list.hidden=!$('liveLog').hidden;
}
tabs.forEach((btn,i)=>btn.onclick=()=>{tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));populate()});
function openSheet(show){
 sheet.hidden=!show;populate();
 $('expandPlayer').setAttribute('aria-expanded',String(show));
 $('playerMore').textContent=show?'⌄':'⌃';
 for(const id of ['expandPlayer','playerMore'])$(id).setAttribute('aria-label',show?'收起任务记录':'展开任务记录');
}
$('expandPlayer').onclick=$('playerMore').onclick=()=>openSheet(sheet.hidden);
sheet.querySelector('header button').onclick=()=>{openSheet(false);$('expandPlayer').focus()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.hidden&&!document.querySelector('dialog[open]')){openSheet(false);$('expandPlayer').focus()}});
function player(m){
 model=m;
 const {project:p,active,stopping,entry}=m,job=p.agentWork;
 const key=p.id+'-'+job?.state+'-'+job?.log?.length;
 if(entry||!job||!app.classList.contains('text-workspace')||job.state==='stale'||key===dismissed||(!active&&job.state==='complete'&&displayKey!==p.id)){
  dock.hidden=true;openSheet(false);displayKey='';return;
 }
 if(displayKey!==p.id){openSheet(false);tabs[0].setAttribute('aria-pressed','true');tabs[1].setAttribute('aria-pressed','false')}
 displayKey=p.id;dock.hidden=false;
 dock.classList.toggle('playing',active&&!stopping);
 const units=p.segments.filter(s=>s.source?.trim()),done=units.filter(s=>s.revision||s.final).length;
 const label=stopping?'正在暂停':active?'Agent 运行中':job.state==='complete'?'已移交终稿':job.state==='failed'?'任务中断':'已暂停';
 const progress=dock.querySelector('progress');progress.max=Math.max(1,units.length);progress.value=done;progress.setAttribute('aria-label','已完成段落');
 dock.querySelector('.jobInfo strong').textContent=label+'　'+done+' / '+units.length+' 段';
 dock.querySelector('.jobInfo small').textContent=job.log?.at(-1)?.message||p.title;
 const action=$('playerAction');action.disabled=!!stopping;
 action.textContent=active?'暂停':job.state==='complete'?'关闭':'继续';
 action.onclick=()=>{if(!active&&job.state==='complete'){dismissed=key;openSheet(false);dock.hidden=true;displayKey=''}else $('workflowModeSwitch').click()};
 populate();
}
function stage(p,step,entry){
 const id=entry?'entry':p.id+step;
 app.classList.toggle('immersive-review',!entry&&step==='revision'&&!p.picture&&!p.videoMode);
 if(!p.videoMode||entry)watch(null);
 if(id!==last){
  const same=last.startsWith(p.id);last=id;main.scrollTop=0;
  if(!p.picture||entry)tint('');
  if(!reduced.matches)$('stageContent').animate([{opacity:.28,transform:same?'translateY(7px)':'translateY(12px) scale(.978)'},{opacity:1,transform:'none'}],{duration:same?195:310,easing:'cubic-bezier(.2,.72,.24,1)'});
 }
 app.style.setProperty('--step',Math.max(0,['source','draft','revision','final'].indexOf(step)));
}
function sentence(s){
 const actions=document.querySelector('[data-sentence-action]')?.parentElement;
 if(!actions)return;
 const ds=s.reviewDecisions,i=s.reviewFocus||0;
 const pane=actions.parentElement;pane.classList.add('lyricBody');actions.classList.add('lyricActions');
 for(const offset of [-1,1]){
  const item=ds[i+offset];if(!item)continue;
  const btn=document.createElement('button');btn.className='nearLine';
  btn.textContent=(i+offset+1)+'　'+(item.choice==='custom'?item.custom:item.choice==='accept'?item.proposed:item.old).trim();
  btn.onclick=()=>$(offset<0?'sentencePrev':'sentenceNext')?.click();
  if(offset<0)actions.after(btn);else pane.querySelector('.review-comparison').after(btn);
 }
 const key=s.id+'-'+i;
 if(lastSentence!==key&&document.body.classList.contains('th-focus-mode')){
  main.scrollTop=0;
  if(!reduced.matches)for(const el of pane.querySelectorAll('.source-ref,.review-comparison,.nearLine'))el.animate([{opacity:.25,transform:'translateY('+(i>=previousIndex?16:-16)+'px)'},{opacity:1,transform:'none'}],{duration:255,easing:'cubic-bezier(.2,.75,.25,1)'});
 }
 lastSentence=key;previousIndex=i;
}
document.addEventListener('click',e=>{
 const card=e.target.closest('.entry-type');
 if(!card||reduced.matches)return;
 const from=card.getBoundingClientRect(),to=main.getBoundingClientRect();
 const overlay=document.createElement('div');
 Object.assign(overlay.style,{position:'fixed',pointerEvents:'none',zIndex:80,background:card.dataset.tint||"#176758",borderRadius:'20px',left:to.x+'px',top:to.y+'px',width:to.width+'px',height:to.height+'px',transformOrigin:'top left'});
 document.body.append(overlay);
 overlay.animate([{transform:'translate('+(from.x-to.x)+'px,'+(from.y-to.y)+'px) scale('+from.width/to.width+','+from.height/to.height+')',opacity:.98},{opacity:0,transform:'none'}],{duration:360,easing:'cubic-bezier(.2,.8,.3,1)'}).onfinish=()=>overlay.remove();
},true);
new MutationObserver(()=>{
 const btn=$('focusReview');if(btn)btn.textContent=document.body.classList.contains('th-focus-mode')?'退出专注':'专注审校';
}).observe(document.body,{attributes:true,attributeFilter:['class']});
document.addEventListener('keydown',e=>{
 if($('stageContent').inert||!document.body.classList.contains('th-focus-mode')||!document.querySelector('.lyricBody')||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.target.closest('textarea,input,select,[contenteditable],dialog')||document.querySelector('dialog[open]')||!sheet.hidden)return;
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();$(e.key==='ArrowUp'?'sentencePrev':'sentenceNext')?.click()}
});
function entryArt(){
 const tones=[['#196759','#72ac99'],['#a66738','#ddb378'],['#425f88','#7297b5']];
 document.querySelectorAll('.entry-type').forEach((card,k)=>{
  const [ink,soft]=tones[k];card.dataset.tint=ink;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 300 156');svg.setAttribute('aria-hidden','true');svg.classList.add('entryArt');
  let art='';
  for(let i=0;i<29;i++){
   const t=i/28;
   const path=k===0?'M4 '+(62+33*t)+' C66 '+(-35+74*t)+' 104 '+(185-84*t)+' 161 '+(83-11*t)+' S243 '+(-9+155*t)+' 296 '+(73+18*t):
    k===1?'M4 '+(105+13*t)+' Q46 '+(46+65*t)+' 85 '+(76+29*t)+' C122 '+(111+6*t)+' 174 '+(-39+129*t)+' 211 '+(52+45*t)+' Q243 '+(108+14*t)+' 296 '+(86+33*t):
    'M'+(12+i*9.85)+' '+(78-(8+Math.sin(t*9)**2*40)*Math.sin(Math.PI*t))+' v'+(2*(8+Math.sin(t*9)**2*40)*Math.sin(Math.PI*t));
   art+='<path d="'+path+'" stroke="'+(i<15?ink:soft)+'" stroke-width="'+(k===2?3.8:1.15)+'" opacity="'+(.42+.48*Math.sin(t*Math.PI))+'"/>';
  }
  if(k===1)art+='<circle cx="88" cy="39" r="15" fill="'+soft+'"/>';
  svg.innerHTML='<g fill="none" stroke-linecap="round">'+art+'</g>';card.prepend(svg);
 });
}
function tools(step){
 const area=$('stageActions');
 const ids=step==='source'?['importText','sourceOCR','importVideo']:['backSource','backDraft','backRevision','wordPreview'];
 const items=ids.map($).filter(el=>el&&area.contains(el)&&!el.hidden);
 if(items.length<2)return;
 const group=document.createElement('details');group.className='inlineTools';
 const label=document.createElement('summary');label.textContent=step==='source'?'导入':'更多';label.setAttribute('aria-label',step==='source'?'选择导入方式':'更多文稿操作');
 const list=document.createElement('div');
 area.insertBefore(group,items[0]);group.append(label,list);
 items.forEach(item=>{list.append(item);item.addEventListener('click',()=>{group.open=false})});
 group.onkeydown=e=>{if(e.key==='Escape'){group.open=false;label.focus()}};
 group.onfocusout=e=>{if(e.relatedTarget&&!group.contains(e.relatedTarget))group.open=false};
}
document.addEventListener('pointerdown',e=>{
 const menu=document.querySelector('.inlineTools[open]');
 if(menu&&!menu.contains(e.target))menu.open=false;
});
window.Atmosphere={entryArt,tools,stage,player,sentence,image:img=>tint(color(img))};
})();
