(()=>{
'use strict';
/* Passive, transport-observed AI activity feedback.
   Does not alter requests, their bodies, responses or core state. */
if(window.__thAiProgressInstalled)return;
window.__thAiProgressInstalled=true;
const D=document;
let panel=null,title=null,detail=null,bar=null,close=null;
let active=null,finishedTimer=0,launchTimer=0,hideTimer=0;
let serial=0;
const installed=new WeakSet();
const text=x=>String(x||'').replace(/\s+/g,' ').trim();
function ensure(){
 if(panel)return;
 panel=D.createElement('aside');
 panel.id='th-ai-progress';
 panel.setAttribute('role','status');
 panel.setAttribute('aria-live','polite');
 panel.setAttribute('aria-atomic','true');
 panel.hidden=true;
 const top=D.createElement('div');top.className='th-ai-progress-head';
 const dot=D.createElement('span');dot.className='th-ai-progress-dot';dot.setAttribute('aria-hidden','true');
 title=D.createElement('strong');title.textContent='AI 任务';
 close=D.createElement('button');close.type='button';close.className='th-ai-progress-close';
 close.textContent='收起';close.setAttribute('aria-label','收起 AI 状态');
 close.addEventListener('click',()=>{panel.hidden=true;if(active)active.dismissed=true;});
 top.append(dot,title,close);
 detail=D.createElement('p');detail.className='th-ai-progress-detail';
 bar=D.createElement('div');bar.className='th-ai-progress-track';
 const fill=D.createElement('div');fill.className='th-ai-progress-fill';bar.append(fill);
 panel.append(top,detail,bar);D.body.append(panel);
}
function labelFor(s){
 const name=text(s);
 if(/自动翻译/.test(name))return '自动翻译与审校';
 if(/译前准备/.test(name))return 'AI 译前准备';
 if(/审校/.test(name))return 'AI 逐句审校';
 if(/初稿|翻译|生成/.test(name))return 'AI 生成初稿';
 if(/追问|提问|发送问题|咨询|对话/.test(name))return 'AI 追问';
 return 'AI 请求';
}
function setPhase(phase,message){
 ensure();panel.hidden=!!active?.dismissed;
 panel.dataset.phase=phase;
 title.textContent=(active?.label||'AI 请求')+' · '+({starting:'准备中',running:'等待回复',checking:'整理结果',success:'回复已收到',error:'请求失败'}[phase]||phase);
 detail.textContent=message;
 close.hidden=phase==='starting'||phase==='running'||phase==='checking';
 bar.setAttribute('role','progressbar');
 bar.setAttribute('aria-label','AI 任务状态');
 if(phase==='starting'||phase==='running'||phase==='checking'){
  bar.removeAttribute('aria-valuenow');
  bar.setAttribute('aria-valuetext','运行中，进度无法按百分比计算');
 }else{
  bar.setAttribute('aria-valuenow',phase==='success'?'100':'0');
  bar.setAttribute('aria-valuetext',phase==='error'?'请求失败':'请求已结束');
 }
}
function clearTimers(){
 window.clearTimeout(finishedTimer);window.clearTimeout(launchTimer);window.clearTimeout(hideTimer);
}
function start(label,waiting=true){
 clearTimers();
 active={id:++serial,label:labelFor(label),targetSentences:D.querySelectorAll?.('[data-sentence-jump]')?.length||0,started:Date.now(),requests:0,replies:0,
  inflight:0,failures:0,networkSeen:false,latestError:''};
 setPhase('starting','正在准备请求……');
 if(waiting){
  const id=active.id;
  launchTimer=window.setTimeout(()=>{
   if(!active||active.id!==id||active.networkSeen)return;
   active.latestError='尚未发起模型请求，请检查输入内容、AI 模式及原页面的提示';
   finish(active,'failed');
  },5000);
 }
 return active;
}
function counts(){
 return '已收到 '+active.replies+' 次回复，等待 '+active.inflight+' 次。';
}
function updateRunning(){
 if(!active)return;
 setPhase('running',counts());
}
function finish(task,outcome){
 if(active!==task)return;
 clearTimers();
 if(outcome==='paused'){
  setPhase('success','任务已暂停，可从已保存的位置继续。');
 }else if(outcome==='failed'||!outcome&&task.failures){
  setPhase('error',task.latestError?'请求失败（'+task.latestError+'）。请查看原页面的提示。':'任务未完成，请查看原页面的提示。');
 }else setPhase('success','已收到 '+task.replies+' 次模型回复。请检查结果。');
 hideTimer=window.setTimeout(()=>{
  if(active===task){panel.hidden=true;active=null;}
 },3000);
}
function scheduleEnd(task){
 if(task.managed)return;
 window.clearTimeout(finishedTimer);
 finishedTimer=window.setTimeout(()=>{
  if(active===task&&!task.inflight)finish(task);
 },350);
}
D.addEventListener('th-ai-task-start',event=>{
 start(event.detail,false).managed=true;
});
D.addEventListener('th-ai-task-end',event=>{
 if(active?.managed)finish(active,event.detail);
});
function isAi(url,options){
 const u=String(url||'');
 if(/\/api\/chat(?:[?#]|$)|\/chat\/completions(?:[?#]|$)|\/responses(?:[?#]|$)/i.test(u))return true;
 if(!options||typeof options.body!=='string')return false;
 try{
  const data=JSON.parse(options.body);
  return Array.isArray(data.messages)&&typeof data.model==='string';
 }catch{return false}
}
function watch(win){
 if(!win||installed.has(win)||typeof win.fetch!=='function')return;
 installed.add(win);
 const original=win.fetch;
 win.fetch=function(input,options){
  const url=typeof input==='string'?input:input?.url;
  if(!isAi(url,options))return original.apply(this,arguments);
  const task=active&&!active.managed&&active.inflight===0&&
    (active.networkSeen&&Date.now()-active.started>120000)?start(active.label,false):active||start('AI 请求',false);
  task.networkSeen=true;
  window.clearTimeout(launchTimer);window.clearTimeout(finishedTimer);
  task.requests++;task.inflight++;
  updateRunning();
  let response;
  try{response=original.apply(this,arguments);}
  catch(err){
   task.inflight--;task.failures++;task.latestError='网络调用异常';
   if(active!==task)return result;
   if(task.inflight)updateRunning();else scheduleEnd(task);
   throw err;
  }
  return Promise.resolve(response).then(result=>{
   task.inflight--;
   if(result?.ok)task.replies++;
   else{task.failures++;task.latestError='HTTP '+(result?.status??'未知');}
   if(task.inflight)updateRunning();
   else if(result?.ok){setPhase('checking','已收到回复，正在整理结果……');scheduleEnd(task);}
   else scheduleEnd(task);
   return result;
  },err=>{
   task.inflight--;task.failures++;
   task.latestError=err?.name==='AbortError'?'请求超时或取消':'连接失败';
   if(active===task){if(task.inflight)updateRunning();else scheduleEnd(task);}
   throw err;
  });
 };
}
function attachNested(){
 const iframe=D.getElementById('paramFrame');
 if(!iframe)return;
 try{watch(iframe.contentWindow);}catch{}
 if(!iframe.dataset.thAiProgressBound){
  iframe.dataset.thAiProgressBound='1';
  iframe.addEventListener('load',()=>{try{watch(iframe.contentWindow);}catch{}});
 }
}
const triggerIds=new Set(['confirmReviewRun','askAI','sendStageAI','sentenceAskSend']);
function clicked(button){
 const id=button.id||'',label=text(button.textContent);
 if(triggerIds.has(id))return label;
 if(id==='runReview'||id==='openStageAI'||id==='openAISettings')return '';
 // Actions that actually submit an AI job, excluding setup and navigation.
 if(/^(?:开始|运行|重新|生成|使用|批量).*(?:AI|智能).*(?:审校|翻译|初稿|生成)/.test(label))return label;
 if(/^(?:AI|智能).*(?:生成初稿|开始审校|翻译|校对)/.test(label))return label;
 return '';
}
D.addEventListener('th-knowledge-request-review',()=>{
 if(active?.inflight)return;
 window.clearTimeout(launchTimer);
 window.clearTimeout(finishedTimer);
 if(panel)panel.hidden=true;
});
D.addEventListener('click',event=>{
 const button=event.target?.closest?.('button');
 if(!button||button.disabled)return;
 const label=clicked(button);
 if(label&&!active?.managed)start(label,true);
},true);
watch(window);
attachNested();
const scan=new MutationObserver(()=>attachNested());
scan.observe(D.body,{subtree:true,childList:true});
})();