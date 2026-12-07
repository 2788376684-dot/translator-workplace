/* The Agent view uses the same project and actions as the traditional workspace. */
(function(root){
'use strict';
function mount({host,project,source,libraries,model,escape,buffer,save,importSource,configure,traditional,newText,execution}){
 const p=project;
 const linked=libraries.filter(l=>p.knowledgeIds?.includes(l.id));
 const draftCount=p.segments.filter(s=>s.draft||s.draftInput).length;
 const reviewCount=p.segments.filter(s=>s.revision||s.revInput).length;
 const finalCount=p.segments.filter(s=>s.final).length;
 if(p.kind!=='text'||p.videoMode||p.localization){
  host.innerHTML='<section class="agent-sheet"><h2>为文本配置任务</h2><p>Agent 支持文本翻译。返回传统工作台可继续处理当前项目。</p><div class="agent-actions"><button class="btn primary" id="agentNewText">新建文本项目</button><button class="btn" id="agentOpenTraditional">打开传统工作台</button></div></section>';
  host.querySelector('#agentNewText').onclick=newText;
  host.querySelector('#agentOpenTraditional').onclick=traditional;
  return;
 }
 host.innerHTML=`<div class="agent-layout"><div class="agent-main"><section class="agent-sheet" aria-labelledby="agentConfigTitle">
  <header class="agent-sheet-head"><h2 id="agentConfigTitle">任务配置</h2><label class="btn agent-file">导入TXT/WORD<input id="agentFile" type="file" accept=".txt,.docx"></label></header>
  <label class="agent-source" for="agentSource">待译原文</label>
  <textarea id="agentSource" class="editor-text" spellcheck="false" placeholder="粘贴原文，段落间留一行空白">${escape(source)}</textarea>
  <div class="agent-actions"><button type="button" id="agentSave" class="btn primary">保存原文</button><button type="button" id="agentOpenTraditional" class="btn">打开传统工作台</button></div>
 </section><div id="agentExecution" class="agent-execution"></div></div><aside class="agent-context" aria-label="共享项目资料"><section class="agent-sheet">
  <header class="agent-sheet-head"><h2>共享项目资料</h2><button type="button" class="btn small" id="agentProjectSettings">项目设置</button></header>
  <dl><dt>项目</dt><dd>${escape(p.title)}</dd><dt>语言方向</dt><dd>${escape(p.sourceLang)} → ${escape(p.targetLang)}</dd>
  <dt>当前 AI</dt><dd>${escape(model)}</dd>
  <dt>翻译要求</dt><dd>${escape(p.instructions)||'未填写'}</dd>
  <dt>知识库</dt><dd>${linked.length?linked.map(l=>escape(l.name)).join('、'):'未关联'}</dd>
  <dt>术语</dt><dd>${p.terms.length} 条</dd></dl>
 </section><section class="agent-sheet"><h2>已有译稿</h2><dl class="agent-versions"><dt>初稿</dt><dd>${draftCount} 段</dd><dt>二稿</dt><dd>${reviewCount} 段</dd><dt>终稿</dt><dd>${finalCount} 段</dd></dl></section></aside></div>`;
 renderExecution(host.querySelector('#agentExecution'),execution,escape);
 const editor=host.querySelector('#agentSource');
 editor.oninput=()=>buffer(editor.value);
 host.querySelector('#agentSave').onclick=()=>save(editor.value);
 host.querySelector('#agentFile').onchange=async event=>{
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  const value=await importSource(file);
  if(value===null||!editor.isConnected)return;
  editor.value=value;
  buffer(value);
 };
 host.querySelector('#agentOpenTraditional').onclick=traditional;
 host.querySelector('#agentProjectSettings').onclick=configure;
}
function eventLabel(entry){
 const phase=entry.phase==='review'?'审校':'初译';
 const sentenceCount=entry.count+' 句';
 switch(entry.event){
  case 'start':return '开始翻译任务';
  case 'resume':return '从已保存进度继续';
  case 'retrieval':return phase+' · 检索项目知识库';
  case 'request':return phase+' · 请求已发送'+(entry.model?'（'+entry.model+'）':'')+' · '+entry.evidence+' 条参考摘录';
  case 'response':return phase+' · 收到模型响应';
  case 'draft-saved':return '初稿已保存';
  case 'reuse-draft':return '沿用已有初稿';
  case 'review-saved':return '已审校 '+sentenceCount+' · '+entry.pending+' 项待确认';
  case 'complete':return '全部段落审校完成';
  case 'paused':return '任务暂停 · '+entry.reason;
  case 'failed':return (entry.phase?phase+'失败':'任务遇到问题')+' · '+entry.reason;
  default:return '';
 }
}

function renderReview(host,{job,stale,edit},items,E,updateDelivery){
 const units=items.flatMap((item,paragraph)=>(item.units||[]).map((unit,sentence)=>({item,unit,paragraph,sentence})));
 const history=items.filter(item=>!item.units);
 const root=host.querySelector('#agentReview');
 if(!root)return;
 const readonly=job.delivery?' readonly':'';
 const unresolved=unit=>unit.issues.length>0&&!unit.confirmed;
 const evidence=item=>item.evidence?.length?`<details class="agent-evidence"><summary>该段参考出处（${item.evidence.length}）</summary>
  ${item.evidence.map(row=>`<div><strong>${E(row.source)} · ${E(row.locator)}${stale.has(row)?' · 需重新核查':''}</strong><p>${E(row.excerpt)}</p></div>`).join('')}</details>`:'';
 root.innerHTML=`<div id="agentSentence"></div>${history.length?`<details class="agent-legacy"><summary>旧版段落审校记录</summary>
  <p>旧任务未保存句子对应关系。开始新一轮可生成逐句结果。</p>
  ${history.map(item=>`<details class="agent-result"><summary>段落 ${items.indexOf(item)+1}</summary>
   <div class="agent-review-grid"><div><h3>段落原文</h3><p>${E(item.source)}</p></div><label>整段候选译文<textarea rows="4" data-legacy="${items.indexOf(item)}"${readonly}>${E(item.translation)}</textarea></label></div>
   ${item.issues.map((issue,i)=>`<label class="agent-issue">${E(issue.question)}<input data-legacy-issue="${items.indexOf(item)}:${i}" value="${E(issue.resolution)}" placeholder="记录核对结果"${readonly}></label>`).join('')}
   ${evidence(item)}</details>`).join('')}</details>`:''}`;
 const card=root.querySelector('#agentSentence');
 function open(index,focus=false){
  const row=units[index];
  if(!row)return;
  host.dataset.sentence=String(index);
  const {item,unit,paragraph,sentence}=row;
  card.innerHTML=`<div class="agent-sentence-nav">
   <button type="button" class="btn small" id="agentPrev"${index===0?' disabled':''}>上一句</button>
   <h3 tabindex="-1" id="agentSentenceHeading">第 ${paragraph+1} 段 · 第 ${sentence+1} 句 <small>（${index+1} / ${units.length}）</small></h3>
   <button type="button" class="btn small" id="agentNext"${index===units.length-1?' disabled':''}>下一句</button></div>
   <div class="agent-review-grid review-comparison"><div><h3>原句</h3><p>${E(unit.source)}</p></div>
   <label>候选译句<textarea rows="4" data-sentence-translation${readonly}>${E(unit.translation)}</textarea></label></div>
   ${unit.issues.map((issue,i)=>`<div class="agent-issue"><p>${E(issue.question)}</p>
    <label>核对备注<input data-sentence-issue="${i}" value="${E(issue.resolution)}" placeholder="可记录你的判断"${readonly}></label></div>`).join('')}
   ${!readonly&&(unit.issues.length||units.some(entry=>unresolved(entry.unit)))?`<div class="agent-actions">
    ${unit.issues.length?`<button type="button" class="btn primary" id="agentConfirm"${unresolved(unit)&&unit.translation.trim()?'':' disabled'}>${unit.confirmed?'本句已确认':'确认本句'}</button>`:''}
    <button type="button" class="btn" id="agentNextIssue">跳到下一处待确认</button></div>`:''}
   ${evidence(item)}`;
  const find=id=>card.querySelector('#'+id);
  if(focus)find('agentSentenceHeading').focus({preventScroll:true});
  find('agentPrev').onclick=()=>open(index-1,true);
  find('agentNext').onclick=()=>open(index+1,true);
  const confirm=find('agentConfirm');
  const nextIssue=()=>{
   const after=units.findIndex((entry,i)=>i>index&&unresolved(entry.unit));
   return after===-1?units.findIndex((entry,i)=>i<index&&unresolved(entry.unit)):after;
  };
  const jump=find('agentNextIssue');
  if(jump){
   jump.disabled=nextIssue()===-1;
   jump.onclick=()=>open(nextIssue(),true);
  }
  if(confirm)confirm.onclick=()=>{
   unit.confirmed=true;
   edit();updateDelivery();
   const next=nextIssue();
   open(next===-1?index:next,true);
  };
  card.oninput=event=>{
   const target=event.target;
   if(target.hasAttribute('data-sentence-translation')){
    unit.translation=target.value;
    unit.confirmed=false;
   }
   else if(target.dataset.sentenceIssue!==undefined)unit.issues[Number(target.dataset.sentenceIssue)].resolution=target.value;
   else return;
   if(confirm){
    confirm.disabled=!unresolved(unit)||!unit.translation.trim();
    confirm.textContent=unit.confirmed?'本句已确认':'确认本句';
   }
   updateDelivery();edit();
  };
 }
 const firstPending=units.findIndex(row=>unresolved(row.unit));
 open(Number(host.dataset.sentence??Math.max(0,firstPending)));
 root.oninput=event=>{
  const {legacy,legacyIssue}=event.target.dataset;
  if(legacy!==undefined)items[legacy].translation=event.target.value;
  else if(legacyIssue!==undefined){
   const [index,position]=legacyIssue.split(':').map(Number);
   items[index].issues[position].resolution=event.target.value;
  }else return;
  updateDelivery();edit();
 };
}

function renderExecution(host,state,E){
 const {available,runs,job,active,blocked,stopping}=state;
 if(!available){host.textContent='任务执行模块暂未加载，请刷新重试。';return;}
 const engine=window.TWAgentEngine;
 const items=(job?.items||[]).filter(engine.reviewed);
 const resumable=job&&['running','paused','failed'].includes(job.status);
 const status=active?(stopping?'停止请求已收到':job?.phase==='review'?'正在审校':'正在准备或初译'):
  ({running:'任务已中断，可继续',paused:'已暂停',failed:'执行遇到问题',complete:'审校完成'}[job?.status]||'待开始');
 const ready=window.TWAgentEngine.ready(job);
 const brief=job?status+' · '+items.length+' / '+job.total+' 段已审校':status;
 const disabled=blocked?' disabled':'';
 const evidence=items.some(item=>item.evidence?.length);
 const currentRun=host.dataset.run===job?.id;
 const oldLog=currentRun?host.querySelector('#agentLog'):null;
 const logOpen=oldLog?.open;
 const logScroll=oldLog?.querySelector('ol')?.scrollTop||0;
 const logFocused=oldLog?.querySelector('summary')===host.ownerDocument.activeElement;
 if(!currentRun)delete host.dataset.sentence;
 const focusedStop=host.ownerDocument.activeElement?.id==='agentStop';
 host.dataset.run=job?.id||'';

 host.innerHTML=`<section class="agent-sheet" aria-labelledby="agentControlTitle">
  <header class="agent-sheet-head"><div><h2 id="agentControlTitle">执行监控</h2><p role="status">${brief}</p></div>
  <div class="agent-controls">${active?`<button class="btn" id="agentStop"${stopping?' disabled':''}>当前请求后停止</button>`:
    `${resumable?`<button class="btn primary" id="agentResume"${disabled}>继续任务</button>`:''}
    <button class="btn ${resumable?'':'primary'}" id="agentStart"${disabled}>${job?'开始新一轮':'开始 Agent 任务'}</button>`}</div></header>
  ${job?`<progress aria-label="已审校段落" value="${items.length}" max="${job.total}"></progress>`:''}
  ${job?.error&&!active?`<p class="agent-error">${E(job.error)}</p>`:''}
  ${runs.length>1?`<label class="agent-run-picker">执行记录 <select id="agentRun"${disabled}>${runs.slice().reverse().map((run,index)=>
   `<option value="${E(run.id)}"${run===job?' selected':''}>第 ${runs.length-index} 轮 · ${E(run.startedAt)}</option>`).join('')}</select></label>`:''}
  ${job?`<details id="agentLog" class="agent-log"${logOpen?' open':''}><summary>AI 执行日志${job.log?.length?'（'+job.log.length+'）':''}</summary>
    ${job.log?.length?`<ol>${job.log.slice().reverse().map(entry=>`<li><time datetime="${E(entry.at)}">${E(new Date(entry.at).toLocaleTimeString('zh-CN',{hour12:false}))}</time><span>${entry.paragraph?'第 '+entry.paragraph+' 段 · ':''}${E(eventLabel(entry))}</span></li>`).join('')}</ol>`:'<p>这轮任务没有保存执行日志。</p>'}</details>`:''}
  </section>
  ${items.length&&!active?`<section class="agent-sheet" aria-labelledby="agentDecisionTitle">
    <header class="agent-sheet-head"><h2 id="agentDecisionTitle">逐句审校</h2><span id="agentIssueCount" role="status"></span></header>
    <div id="agentReview"></div>
  </section>`:''}
  ${job?.status==='complete'?`<section class="agent-sheet" aria-labelledby="agentDeliveryTitle">
    <header class="agent-sheet-head"><h2 id="agentDeliveryTitle">最终交付</h2></header>
    <p id="agentDeliveryHint"></p>
    <div class="agent-actions"><button class="btn primary" id="agentApply"${!ready||blocked||job.delivery?' disabled':''}>确认写入传统工作台</button>
    <button class="btn" id="agentExport"${!ready||blocked?' disabled':''}>导出 TXT</button>
    ${evidence?`<button class="btn" id="agentExportEvidence"${!ready||blocked?' disabled':''}>导出译文与参考出处</button>`:''}</div>
  </section>`:''}`;
 const find=id=>host.querySelector('#'+id);
 const bind=(id,handler)=>{const button=find(id);if(button)button.onclick=handler;};
 const logList=find('agentLog')?.querySelector('ol');
 if(logList&&logScroll)logList.scrollTop=logScroll;
 if(logFocused)find('agentLog')?.querySelector('summary')?.focus({preventScroll:true});
 const updateDelivery=()=>{
  const unresolved=items.reduce((count,item)=>count+engine.pending(item),0);
  if(find('agentIssueCount'))find('agentIssueCount').textContent=unresolved?unresolved+' 项待确认':'暂无待确认事项';
  if(!find('agentDeliveryHint'))return;
  const allowed=window.TWAgentEngine.ready(job)&&!blocked;
  find('agentDeliveryHint').textContent=job.delivery?'已写入 '+job.delivery.applied+' 段，跳过 '+job.delivery.skipped+' 段。':
   (allowed?'可导出候选稿，或将其写入传统工作台的空白版本。':'交付前请填写完整译文，并处理全部待确认事项。');
  find('agentApply').disabled=!allowed||!!job.delivery;
  find('agentExport').disabled=!allowed;
  if(evidence)find('agentExportEvidence').disabled=!allowed;
 };
 updateDelivery();
 bind('agentStart',()=>state.start(false));
 bind('agentResume',()=>state.start(true));
 bind('agentStop',state.stop);
 if(focusedStop&&!stopping)find('agentStop')?.focus({preventScroll:true});
 bind('agentApply',state.apply);
 bind('agentExport',()=>state.export(false));
 bind('agentExportEvidence',()=>state.export(true));
 if(find('agentRun'))find('agentRun').onchange=event=>state.select(event.target.value);
 renderReview(host,state,items,E,updateDelivery);
}
root.TWAgentWorkspace={mount,renderExecution};
})(window);
