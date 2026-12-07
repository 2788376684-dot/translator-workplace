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
function renderExecution(host,state,E){
 const {available,runs,job,active,blocked,stopping}=state;
 if(!available){host.textContent='任务执行模块暂未加载，请刷新重试。';return;}
 const items=(job?.items||[]).filter(item=>Array.isArray(item.issues));
 const resumable=job&&['running','paused','failed'].includes(job.status);
 const status=active?(stopping?'停止请求已收到':job?.phase==='review'?'正在审校':'正在准备或初译'):
  ({running:'任务已中断，可继续',paused:'已暂停',failed:'执行遇到问题',complete:'审校完成'}[job?.status]||'待开始');
 const ready=window.TWAgentEngine.ready(job);
 const brief=job?status+' · '+items.length+' / '+job.total+' 段已审校':status;
 const disabled=blocked?' disabled':'';
 const evidence=items.some(item=>item.evidence?.length);
 const currentRun=host.dataset.run===job?.id&&host.dataset.active===String(active);
 const openResults=new Map(currentRun?[...host.querySelectorAll('[data-result]')].map(node=>[node.dataset.result,node.open]):[]);
 const focusedStop=host.ownerDocument.activeElement?.id==='agentStop';
 host.dataset.run=job?.id||'';
 host.dataset.active=String(active);
 host.innerHTML=`<section class="agent-sheet" aria-labelledby="agentControlTitle">
  <header class="agent-sheet-head"><div><h2 id="agentControlTitle">执行监控</h2><p role="status">${brief}</p></div>
  <div class="agent-controls">${active?`<button class="btn" id="agentStop"${stopping?' disabled':''}>当前请求后停止</button>`:
    `${resumable?`<button class="btn primary" id="agentResume"${disabled}>继续任务</button>`:''}
    <button class="btn ${resumable?'':'primary'}" id="agentStart"${disabled}>${job?'开始新一轮':'开始 Agent 任务'}</button>`}</div></header>
  ${job?`<progress aria-label="已审校段落" value="${items.length}" max="${job.total}"></progress>`:''}
  ${job?.error&&!active?`<p class="agent-error">${E(job.error)}</p>`:''}
  ${runs.length>1?`<label class="agent-run-picker">执行记录 <select id="agentRun"${disabled}>${runs.slice().reverse().map((run,index)=>
   `<option value="${E(run.id)}"${run===job?' selected':''}>第 ${runs.length-index} 轮 · ${E(run.startedAt)}</option>`).join('')}</select></label>`:''}
  </section>
  ${items.length?`<section class="agent-sheet" aria-labelledby="agentDecisionTitle">
    <header class="agent-sheet-head"><h2 id="agentDecisionTitle">候选稿与待确认事项</h2><span id="agentIssueCount" role="status"></span></header>
    ${items.map((item,i)=>`<details class="agent-result" data-result="${E(item.id)}"${(openResults.get(item.id)??(!active&&!job.delivery&&item.issues.some(issue=>!issue.resolution.trim())))?' open':''}>
      <summary>段落 ${i+1}${item.issues.length?' · '+item.issues.length+' 项需核对':''}</summary>
      <div class="agent-review-grid"><div><h3>原文</h3><p>${E(item.source)}</p></div>
      <label>候选译文<textarea rows="5" data-candidate="${i}"${active||job.delivery?' readonly':''}>${E(item.translation)}</textarea></label></div>
      ${item.issues.map((issue,j)=>`<label class="agent-issue">${E(issue.question)}<input data-issue="${i}:${j}" placeholder="记录你的判断，并按需修订上方译文" value="${E(issue.resolution)}"${active||job.delivery?' readonly':''}></label>`).join('')}
      ${item.evidence?.length?`<details class="agent-evidence"><summary>AI 请求参考资料（${item.evidence.length}）</summary>
        ${item.evidence.map(row=>`<div><strong>${E(row.source)} · ${E(row.locator)}${state.stale.has(row)?' · 需重新核查':''}</strong><p>${E(row.excerpt)}</p></div>`).join('')}</details>`:''}
    </details>`).join('')}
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
 const updateDelivery=()=>{
  const unresolved=items.reduce((count,item)=>count+item.issues.filter(issue=>!issue.resolution.trim()).length,0);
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
 host.oninput=event=>{
  const {candidate,issue}=event.target.dataset;
  if(candidate!==undefined)items[candidate].translation=event.target.value;
  else if(issue!==undefined){
   const [index,position]=issue.split(':').map(Number);
   items[index].issues[position].resolution=event.target.value;
  }else return;
  updateDelivery();
  state.edit();
 };
}
root.TWAgentWorkspace={mount,renderExecution};
})(window);
